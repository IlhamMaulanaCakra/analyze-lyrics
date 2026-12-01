const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');
const { promisify } = require('util');
const wavefile = require('wavefile');

const execFileAsync = promisify(execFile);
const app = express();
const PORT = process.env.PORT || 3000;

// Load .env file if present (zero dependencies)
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf8');
  for (const line of envContent.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
    if (key && !(key in process.env)) {
      process.env[key] = val;
    }
  }
}

const uploadDir = path.join(__dirname, 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const upload = multer({
  dest: uploadDir,
  limits: { fileSize: 500 * 1024 * 1024 }
});

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json({ limit: '20mb' }));

let transcriberPromise = null;
let loadedModelName = null;
let isTranscribing = false;

const GROQ_LANG_MAP = {
  english: 'en',
  indonesian: 'id',
  japanese: 'ja',
  korean: 'ko',
  spanish: 'es',
  french: 'fr',
  mandarin: 'zh',
  chinese: 'zh'
};

const VOCAL_BOOST_FILTER = 'highpass=f=150,lowpass=f=4200,equalizer=f=2400:t=q:w=1.4:g=4,dynaudnorm=f=150:g=15';

function extractAudioMp3ForCloud(inputPath, outputPath, vocalBoost = true) {
  const args = ['-y', '-i', inputPath, '-vn'];
  if (vocalBoost) {
    args.push('-af', VOCAL_BOOST_FILTER);
  }
  args.push('-ar', '16000', '-ac', '1', '-b:a', '64k', outputPath);
  return execFileAsync('ffmpeg', args);
}

const HALLUCINATION_PATTERNS = [
  /^thank(s| you)( so much| very much)?( for watching)?[.!]*$/i,
  /^please subscribe[.!]*$/i,
  /^subtitles? by .*$/i,
  /^transcribed by .*$/i,
  /^amara\.org$/i,
  /^[♪♫•.\s]+$/,
  // Common Japanese / CJK YouTube & MV intro/outro hallucinations
  /ご視聴ありがとう/,
  /チャンネル登録/,
  /高評価.*お願い/,
  /^(字幕|翻訳|音楽|bgm)[：:・\s]*/i,
  /^(作詞|作曲|編曲|歌|ボーカル)[・／/：:\s]+/
];

function stripInlineCreditPrefix(words) {
  if (!Array.isArray(words) || words.length === 0) return words;
  const compact = words.map(w => w.word).join('');
  if (!/^(?:作詞|作曲|編曲|歌[：:]|ボーカル[：:]|字幕[：:])/.test(compact)) {
    return words;
  }

  // Strip leading credit keyword / punctuation / Vocaloid hallucination tokens
  const creditTokenRe = /^(?:作|詞|曲|編|作詞|作曲|編曲|歌|ボーカル|字幕|音楽|・|／|\/|：|:|、|初|音|ミ|ク|初音|初音ミク|VOCALOID)$/i;
  let i = 0;
  while (i < words.length && creditTokenRe.test(words[i].word.trim())) {
    i++;
  }
  return words.slice(i);
}

function isHallucinatedSegment(seg) {
  const txt = (seg.text || '').trim();
  if (!txt) return true;
  if (typeof seg.no_speech_prob === 'number' && seg.no_speech_prob > 0.78) return true;
  if (typeof seg.avg_logprob === 'number' && seg.avg_logprob < -1.35) return true;
  // Don't drop a segment via credit prefix if it ALSO has real lyrics after the credit prefix
  const pureCreditOnly = /^(?:(?:作詞|作曲|編曲|歌|ボーカル)[・／/：:\s]*)+(?:初音ミク|\S{1,6})?$/.test(txt.replace(/\s+/g, ''));
  if (pureCreditOnly) return true;
  return HALLUCINATION_PATTERNS.slice(0, 10).some(rx => rx.test(txt));
}

async function probeDurationSeconds(filePath) {
  try {
    const { stdout } = await execFileAsync('ffprobe', [
      '-v', 'error',
      '-show_entries', 'format=duration',
      '-of', 'csv=p=0',
      filePath
    ]);
    return Math.max(0, parseFloat(stdout.trim()) || 0);
  } catch {
    return 0;
  }
}

async function transcribeWithGroq(mp3Path, { apiKey, model = 'whisper-large-v3', language = null, prompt = '' }) {
  const fileBuffer = fs.readFileSync(mp3Path);
  const formData = new FormData();
  formData.append('file', new Blob([fileBuffer], { type: 'audio/mpeg' }), 'audio.mp3');
  formData.append('model', model);
  formData.append('response_format', 'verbose_json');
  formData.append('temperature', '0');
  formData.append('timestamp_granularities[]', 'word');
  formData.append('timestamp_granularities[]', 'segment');

  if (language && language !== 'auto') {
    const iso = GROQ_LANG_MAP[language.toLowerCase()] || language.toLowerCase();
    formData.append('language', iso);
  }

  const cleanPrompt = (prompt || '').trim().slice(0, 750);
  if (cleanPrompt) {
    formData.append('prompt', cleanPrompt);
  }

  const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`
    },
    body: formData
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Groq API error (${response.status}): ${errText || response.statusText}`);
  }

  const data = await response.json();

  // Identify bad/hallucinated instrumental segments so we can exclude ghost words
  const badRanges = [];
  if (Array.isArray(data.segments)) {
    for (const seg of data.segments) {
      if (isHallucinatedSegment(seg)) {
        badRanges.push([Number(seg.start) || 0, Number(seg.end) || 0]);
      }
    }
  }
  const inBadRange = (start, end) => {
    const mid = (start + end) / 2;
    return badRanges.some(([bs, be]) => mid >= bs - 0.05 && mid <= be + 0.05);
  };

  let chunks = [];

  if (Array.isArray(data.words) && data.words.length > 0) {
    chunks = data.words
      .map(w => {
        const start = Number(w.start) || 0;
        const end = Math.max(start + 0.08, Number(w.end) || start + 0.25);
        return { text: (w.word || '').trim(), timestamp: [start, end] };
      })
      .filter(c => c.text.length > 0 && !inBadRange(c.timestamp[0], c.timestamp[1]));
  } else if (Array.isArray(data.segments) && data.segments.length > 0) {
    for (const seg of data.segments) {
      if (isHallucinatedSegment(seg)) continue;
      const words = (seg.text || '').trim().split(/\s+/).filter(Boolean);
      if (words.length === 0) continue;
      const segStart = Number(seg.start) || 0;
      const segEnd = Math.max(segStart + 0.2, Number(seg.end) || segStart + 1);
      const step = (segEnd - segStart) / words.length;
      words.forEach((word, idx) => {
        chunks.push({
          text: word,
          timestamp: [segStart + idx * step, segStart + (idx + 1) * step]
        });
      });
    }
  }

  // Build natural sentence lines directly from Groq Whisper segments + word timestamps
  const validSegments = Array.isArray(data.segments)
    ? data.segments.filter(seg => !isHallucinatedSegment(seg))
    : [];

  const segmentLines = [];
  if (validSegments.length > 0) {
    const allWords = chunks.map(c => ({
      word: c.text,
      start: Number(c.timestamp[0].toFixed(2)),
      end: Number(c.timestamp[1].toFixed(2))
    }));

    for (const seg of validSegments) {
      const segStart = Number(seg.start) || 0;
      const segEnd = Math.max(segStart + 0.15, Number(seg.end) || segStart + 1);
      const segWords = allWords.filter(w => {
        const mid = (w.start + w.end) / 2;
        return mid >= segStart - 0.08 && mid <= segEnd + 0.08;
      });

      if (segWords.length > 0) {
        segmentLines.push({
          start: segWords[0].start,
          end: segWords[segWords.length - 1].end,
          words: segWords
        });
      } else {
        const rawWords = (seg.text || '').trim().split(/\s+/).filter(Boolean);
        if (rawWords.length > 0) {
          const step = (segEnd - segStart) / rawWords.length;
          const words = rawWords.map((word, idx) => ({
            word,
            start: Number((segStart + idx * step).toFixed(2)),
            end: Number((segStart + (idx + 1) * step).toFixed(2))
          }));
          segmentLines.push({ start: words[0].start, end: words[words.length - 1].end, words });
        }
      }
    }
  }

  return {
    chunks,
    segmentLines,
    duration: Number(data.duration) || 0
  };
}

function ensureTimestampedModel(modelName) {
  const raw = (modelName || 'onnx-community/whisper-small_timestamped').trim();
  const baseModels = new Set([
    'onnx-community/whisper-tiny',
    'onnx-community/whisper-base',
    'onnx-community/whisper-small',
    'onnx-community/whisper-medium',
    'onnx-community/whisper-large-v3-turbo'
  ]);
  if (baseModels.has(raw)) {
    return `${raw}_timestamped`;
  }
  return raw;
}

async function getTranscriber(requestedModel = 'onnx-community/whisper-small_timestamped') {
  const modelName = ensureTimestampedModel(requestedModel);
  if (transcriberPromise && loadedModelName === modelName) {
    return transcriberPromise;
  }
  loadedModelName = modelName;
  transcriberPromise = (async () => {
    const { pipeline } = await import('@huggingface/transformers');
    console.log(`[AI] Loading Whisper timestamped model: ${modelName}...`);
    try {
      const pipe = await pipeline('automatic-speech-recognition', modelName, {
        dtype: 'q8',
      });
      console.log(`[AI] Model ${modelName} (q8) ready.`);
      return pipe;
    } catch (q8Err) {
      console.warn(`[AI] q8 load failed for ${modelName}, falling back to default dtype:`, q8Err.message);
      const pipe = await pipeline('automatic-speech-recognition', modelName);
      console.log(`[AI] Model ${modelName} (default) ready.`);
      return pipe;
    }
  })().catch((err) => {
    transcriberPromise = null;
    loadedModelName = null;
    throw err;
  });
  return transcriberPromise;
}

function extractAudioWithFfmpeg(inputPath, outputPath, vocalBoost = true) {
  const args = ['-y', '-i', inputPath, '-vn'];
  if (vocalBoost) {
    args.push('-af', VOCAL_BOOST_FILTER);
  }
  args.push('-acodec', 'pcm_s16le', '-ar', '16000', '-ac', '1', outputPath);
  return execFileAsync('ffmpeg', args);
}

function readWavAsFloat32(wavPath) {
  const buffer = fs.readFileSync(wavPath);
  const wav = new wavefile.WaveFile(buffer);
  wav.toBitDepth('32f');
  wav.toSampleRate(16000);
  let audioData = wav.getSamples();
  if (Array.isArray(audioData)) {
    if (audioData.length > 1) {
      const SCALING_FACTOR = Math.sqrt(2);
      for (let i = 0; i < audioData[0].length; ++i) {
        audioData[0][i] = (SCALING_FACTOR * (audioData[0][i] + audioData[1][i])) / 2;
      }
    }
    audioData = audioData[0];
  }
  return audioData;
}

function formatLrcTimestamp(seconds) {
  const safeSec = Math.max(0, Number(seconds) || 0);
  const mins = Math.floor(safeSec / 60);
  const secs = Math.floor(safeSec % 60);
  const hundredths = Math.floor((safeSec - Math.floor(safeSec)) * 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

function normalizeToken(str) {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9faf\uac00-\ud7af]/g, '');
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i++) dp[i][0] = i;
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[a.length][b.length];
}

function tokenSimilarity(a, b) {
  const na = normalizeToken(a);
  const nb = normalizeToken(b);
  if (!na && !nb) return 1;
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const maxLen = Math.max(na.length, nb.length);
  return 1 - levenshtein(na, nb) / maxLen;
}

// Needleman-Wunsch sequence alignment between pasted user lyrics and Whisper word timestamps
function alignKnownLyricsToWhisper(knownLyricsText, whisperChunks, totalAudioDuration) {
  const rawLines = knownLyricsText
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(l => l.length > 0 && !/^\[[a-z]{2}:.*\]$/i.test(l));

  const targetWords = [];
  rawLines.forEach((lineText, lineIdx) => {
    const cleanLine = lineText.replace(/^\[\d+:\d+(?:\.\d+)?\]/g, '').replace(/<\d+:\d+(?:\.\d+)?>/g, '').trim();
    const parts = cleanLine.split(/\s+/).filter(Boolean);
    parts.forEach((w, wordIdxInLine) => {
      targetWords.push({
        word: w,
        lineIdx,
        wordIdxInLine,
        matchedStart: null,
        matchedEnd: null
      });
    });
  });

  if (targetWords.length === 0) return [];

  const asrWords = (whisperChunks || [])
    .map(c => ({
      word: (c.text || '').trim(),
      start: Array.isArray(c.timestamp) ? (c.timestamp[0] ?? 0) : 0,
      end: Array.isArray(c.timestamp) ? (c.timestamp[1] ?? 0) : 0
    }))
    .filter(w => w.word.length > 0);

  if (asrWords.length > 0) {
    const N = targetWords.length;
    const M = asrWords.length;
    const GAP_TARGET = -0.35;
    const GAP_ASR = -0.25;

    const score = Array.from({ length: N + 1 }, () => new Float32Array(M + 1));
    const trace = Array.from({ length: N + 1 }, () => new Uint8Array(M + 1));

    for (let i = 1; i <= N; i++) {
      score[i][0] = i * GAP_TARGET;
      trace[i][0] = 2;
    }
    for (let j = 1; j <= M; j++) {
      score[0][j] = j * GAP_ASR;
      trace[0][j] = 3;
    }

    for (let i = 1; i <= N; i++) {
      for (let j = 1; j <= M; j++) {
        const sim = tokenSimilarity(targetWords[i - 1].word, asrWords[j - 1].word);
        const matchScore = sim >= 0.45 ? (sim * 2.0) : -0.6;

        const diag = score[i - 1][j - 1] + matchScore;
        const up = score[i - 1][j] + GAP_TARGET;
        const left = score[i][j - 1] + GAP_ASR;

        if (diag >= up && diag >= left) {
          score[i][j] = diag;
          trace[i][j] = 1;
        } else if (up >= left) {
          score[i][j] = up;
          trace[i][j] = 2;
        } else {
          score[i][j] = left;
          trace[i][j] = 3;
        }
      }
    }

    let i = N;
    let j = M;
    while (i > 0 || j > 0) {
      const dir = trace[i][j];
      if (dir === 1) {
        const aw = asrWords[j - 1];
        targetWords[i - 1].matchedStart = aw.start;
        targetWords[i - 1].matchedEnd = Math.max(aw.end, aw.start + 0.12);
        i--;
        j--;
      } else if (dir === 2) {
        i--;
      } else {
        j--;
      }
    }
  }

  let idx = 0;
  while (idx < targetWords.length) {
    if (targetWords[idx].matchedStart !== null) {
      idx++;
      continue;
    }

    let endGap = idx;
    while (endGap < targetWords.length && targetWords[endGap].matchedStart === null) {
      endGap++;
    }

    const prevEnd = idx > 0 ? targetWords[idx - 1].matchedEnd : 0.5;
    const nextStart = endGap < targetWords.length
      ? targetWords[endGap].matchedStart
      : Math.max(prevEnd + (endGap - idx) * 0.45, totalAudioDuration - 0.5);

    const span = Math.max(0.15 * (endGap - idx), nextStart - prevEnd);
    const step = span / (endGap - idx);

    for (let k = idx; k < endGap; k++) {
      const s = prevEnd + (k - idx) * step;
      targetWords[k].matchedStart = s;
      targetWords[k].matchedEnd = s + Math.max(0.12, step * 0.92);
    }
    idx = endGap;
  }

  const linesMap = new Map();
  for (const tw of targetWords) {
    if (!linesMap.has(tw.lineIdx)) {
      linesMap.set(tw.lineIdx, []);
    }
    linesMap.get(tw.lineIdx).push({
      word: tw.word,
      start: Number(tw.matchedStart.toFixed(2)),
      end: Number(Math.max(tw.matchedEnd, tw.matchedStart + 0.1).toFixed(2))
    });
  }

  const lines = [];
  for (const [, words] of [...linesMap.entries()].sort((a, b) => a[0] - b[0])) {
    for (let w = 0; w < words.length - 1; w++) {
      if (words[w].end > words[w + 1].start) {
        words[w].end = words[w + 1].start;
      }
    }
    lines.push({
      start: words[0].start,
      end: words[words.length - 1].end,
      words
    });
  }

  return lines;
}

function groupWordsIntoLines(chunks, pauseThreshold = 1.0) {
  if (!chunks || chunks.length === 0) return [];

  const lines = [];
  let currentWords = [];

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const wordText = (chunk.text || '').trim();
    if (!wordText) continue;

    const start = Array.isArray(chunk.timestamp) ? (chunk.timestamp[0] ?? 0) : 0;
    const end = Array.isArray(chunk.timestamp) ? (chunk.timestamp[1] ?? start + 0.4) : start + 0.4;

    const prevWord = currentWords[currentWords.length - 1];
    const gap = prevWord ? start - prevWord.end : 0;
    const endsWithSentencePunct = prevWord && /[.!?。！？]$/.test(prevWord.word);

    if (currentWords.length > 0 && (gap > pauseThreshold || endsWithSentencePunct)) {
      lines.push({
        start: currentWords[0].start,
        end: currentWords[currentWords.length - 1].end,
        words: currentWords
      });
      currentWords = [];
    }

    currentWords.push({
      word: wordText,
      start: Number(start.toFixed(2)),
      end: Number(Math.max(end, start + 0.08).toFixed(2))
    });
  }

  if (currentWords.length > 0) {
    lines.push({
      start: currentWords[0].start,
      end: currentWords[currentWords.length - 1].end,
      words: currentWords
    });
  }

  return lines;
}

// Fix Whisper's classic music bug where the first word/line is anchored to 0.00s
// across an instrumental intro even though singing starts much later.
function fixWhisperIntroDrift(lines) {
  if (!Array.isArray(lines) || lines.length === 0) return lines;

  return lines.map((line, lineIdx) => {
    if (!line.words || line.words.length === 0) return null;
    let words = line.words.map(w => ({ ...w }));

    // 0. Strip hallucinated Japanese/MV credit prefixes (e.g. "作詞・作曲・編曲 初音ミク ...")
    if (lineIdx <= 1) {
      words = stripInlineCreditPrefix(words);
      if (words.length === 0) return null;
    }

    // 1. If the first word of a line is stretched across silence/intro (> 2.2s), pull its start forward
    if (words[0].end - words[0].start > 2.2) {
      words[0].start = Number(Math.max(0, words[0].end - 0.55).toFixed(2));
    }

    // 2. If leading word(s) are stranded way before the rest of the sentence (gap > 2.2s), pull them forward
    for (let i = words.length - 2; i >= 0; i--) {
      const gap = words[i + 1].start - words[i].end;
      if (gap > 2.2 && (lineIdx === 0 || i === 0)) {
        const dur = Math.min(0.55, Math.max(0.18, words[i].end - words[i].start));
        words[i].end = Number(words[i + 1].start.toFixed(2));
        words[i].start = Number(Math.max(0, words[i].end - dur).toFixed(2));
      }
    }

    // 3. If the entire first line still spans an unrealistically long intro (e.g. 0.0s -> 18.0s for 4 words),
    //    anchor it to the tail where vocals actually finish.
    const span = words[words.length - 1].end - words[0].start;
    if (lineIdx === 0 && words[0].start < 1.5 && span > Math.max(5.5, words.length * 1.3)) {
      const lineEnd = words[words.length - 1].end;
      const targetDur = Math.min(lineEnd, Math.max(1.2, words.length * 0.42));
      const newStart = Math.max(0, lineEnd - targetDur);
      const step = targetDur / words.length;
      for (let i = 0; i < words.length; i++) {
        words[i].start = Number((newStart + i * step).toFixed(2));
        words[i].end = Number((newStart + (i + 1) * step).toFixed(2));
      }
    }

    return {
      start: words[0].start,
      end: words[words.length - 1].end,
      words
    };
  }).filter(Boolean);
}

function buildEnhancedLrc(lines, metadata = {}) {
  const header = [];
  if (metadata.title) header.push(`[ti:${metadata.title}]`);
  header.push(`[by:LyricFlow Studio]`);

  const body = lines.map(line => {
    const lineStartTag = `[${formatLrcTimestamp(line.start)}]`;
    const wordTokens = line.words
      .map(w => `<${formatLrcTimestamp(w.start)}>${w.word}`)
      .join(' ');
    return `${lineStartTag}${wordTokens}`;
  });

  return [...header, '', ...body].join('\n');
}

function buildStandardLrc(lines, metadata = {}) {
  const header = [];
  if (metadata.title) header.push(`[ti:${metadata.title}]`);
  header.push(`[by:LyricFlow Studio]`);

  const body = lines.map(line => {
    const lineStartTag = `[${formatLrcTimestamp(line.start)}]`;
    const text = line.words.map(w => w.word).join(' ');
    return `${lineStartTag}${text}`;
  });

  return [...header, '', ...body].join('\n');
}

// Convert #RRGGBB + alpha(0..1) to ASS &HAABBGGRR format (AA: 00 opaque, FF transparent)
function hexToAssColor(hex, opacity = 1) {
  const clean = (hex || '#ffffff').replace('#', '');
  const r = clean.slice(0, 2) || 'ff';
  const g = clean.slice(2, 4) || 'ff';
  const b = clean.slice(4, 6) || 'ff';
  const alphaByte = Math.round((1 - Math.max(0, Math.min(1, opacity))) * 255);
  const a = alphaByte.toString(16).padStart(2, '0').toUpperCase();
  return `&H${a}${b}${g}${r}`.toUpperCase();
}

function formatAssTime(seconds) {
  const s = Math.max(0, Number(seconds) || 0);
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = Math.floor(s % 60);
  const cs = Math.floor((s - Math.floor(s)) * 100);
  return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

function escapeAssText(text) {
  return String(text || '').replace(/\\/g, '\\\\').replace(/\{/g, '\\{').replace(/\}/g, '\\}');
}

function buildAssContent(lines, style = {}, resolution = { width: 1280, height: 720 }) {
  const {
    fontFamily = 'Arial',
    fontSize = 32,
    bold = true,
    uppercase = false,
    baseColor = '#ffffff',
    highlightColor = '#00f5d4',
    outlineColor = '#000000',
    outlineWidth = 2,
    bgColor = '#000000',
    bgOpacity = 0.72,
    posY = 82, // 0..100 percentage from top
    animation = 'sweep',
    offset = 0
  } = style;

  const scaleFactor = resolution.height / 480;
  const assFontSize = Math.max(18, Math.round(Number(fontSize) * scaleFactor));
  const primaryColor = hexToAssColor(highlightColor, 1);
  const secondaryColor = hexToAssColor(baseColor, 1);
  const assOutlineColor = hexToAssColor(outlineColor, 1);
  const assBackColor = hexToAssColor(bgColor, Number(bgOpacity));
  const borderStyle = Number(bgOpacity) > 0.05 ? 3 : 1;
  const marginV = Math.max(20, Math.round(((100 - Number(posY)) / 100) * resolution.height));
  const cleanFont = String(fontFamily).split(',')[0].replace(/['"]/g, '').trim() || 'Arial';

  const header = [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${resolution.width}`,
    `PlayResY: ${resolution.height}`,
    'WrapStyle: 0',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Default,${cleanFont},${assFontSize},${primaryColor},${secondaryColor},${assOutlineColor},${assBackColor},${bold ? -1 : 0},0,0,0,100,100,0,0,${borderStyle},${Number(outlineWidth) || 2},0,2,40,40,${marginV},1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'
  ];

  const events = [];
  for (const line of lines || []) {
    if (!line.words || line.words.length === 0) continue;
    const startSec = Math.max(0, Number(line.start) + Number(offset));
    const endSec = Math.max(startSec + 0.2, Number(line.end) + Number(offset));

    let textStr = '';
    if (animation === 'none') {
      const rawText = line.words.map(w => w.word).join(' ');
      textStr = escapeAssText(uppercase ? rawText.toUpperCase() : rawText);
    } else {
      const tag = animation === 'sweep' ? '\\kf' : '\\k';
      textStr = line.words.map((w, idx) => {
        const wText = escapeAssText(uppercase ? w.word.toUpperCase() : w.word);
        const durCs = Math.max(5, Math.round((Number(w.end) - Number(w.start)) * 100));
        return `{${tag}${durCs}}${wText}${idx < line.words.length - 1 ? ' ' : ''}`;
      }).join('');
    }

    events.push(`Dialogue: 0,${formatAssTime(startSec)},${formatAssTime(endSec)},Default,,0,0,0,,${textStr}`);
  }

  return [...header, ...events].join('\n');
}

async function probeHasVideoStream(filePath) {
  try {
    const { stdout } = await execFileAsync('ffprobe', [
      '-v', 'error',
      '-select_streams', 'v:0',
      '-show_entries', 'stream=codec_type',
      '-of', 'csv=p=0',
      filePath
    ]);
    return stdout.trim().includes('video');
  } catch {
    return false;
  }
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    hasGroqKey: Boolean(process.env.GROQ_API_KEY),
    loadedModel: loadedModelName,
    busy: isTranscribing
  });
});

app.post('/api/transcribe', upload.single('media'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No audio or video file uploaded.' });
  }

  if (isTranscribing) {
    fs.unlink(req.file.path, () => {});
    return res.status(409).json({ error: 'Another transcription is already running. Please wait for it to finish.' });
  }

  isTranscribing = true;
  const inputPath = req.file.path;
  const wavPath = `${inputPath}.wav`;
  const mp3Path = `${inputPath}.mp3`;
  const engine = (req.body.engine || (process.env.GROQ_API_KEY ? 'groq' : 'local')).toLowerCase();
  const language = req.body.language && req.body.language !== 'auto' ? req.body.language : null;
  const knownLyrics = (req.body.knownLyrics || '').trim();
  const vocalBoost = req.body.vocalBoost !== 'false';
  const startedAt = Date.now();

  try {
    let chunks = [];
    let segmentLines = [];
    let totalDuration = 0;
    let modelUsed = '';

    if (engine === 'groq') {
      const apiKey = (req.body.groqApiKey || process.env.GROQ_API_KEY || '').trim();
      if (!apiKey) {
        return res.status(400).json({ error: 'No Groq API key found. Add GROQ_API_KEY to .env or paste your key in the Studio.' });
      }
      const groqModel = (req.body.groqModel || 'whisper-large-v3').trim();
      modelUsed = `groq/${groqModel}`;

      console.log(`[Audio] Compressing mono MP3 (vocalBoost=${vocalBoost}) from ${req.file.originalname}...`);
      await extractAudioMp3ForCloud(inputPath, mp3Path, vocalBoost);
      const probedDur = await probeDurationSeconds(mp3Path);

      console.log(`[Groq] Transcribing with ${groqModel} (${language || 'auto'}) • Mode: ${knownLyrics ? 'Forced Lyrics Sync' : 'Auto-Transcribe'}...`);
      const groqResult = await transcribeWithGroq(mp3Path, {
        apiKey,
        model: groqModel,
        language,
        prompt: knownLyrics
      });
      chunks = groqResult.chunks;
      segmentLines = groqResult.segmentLines || [];
      totalDuration = groqResult.duration || probedDur;
    } else {
      const modelName = ensureTimestampedModel(req.body.model);
      modelUsed = modelName;

      console.log(`[Audio] Extracting 16kHz mono WAV (vocalBoost=${vocalBoost}) from ${req.file.originalname}...`);
      await extractAudioWithFfmpeg(inputPath, wavPath, vocalBoost);
      const audioFloat32 = readWavAsFloat32(wavPath);
      totalDuration = audioFloat32.length / 16000;

      const transcriber = await getTranscriber(modelName);
      console.log(`[AI] Running Local Whisper (${language || 'auto'}) • Model: ${modelName} • Mode: ${knownLyrics ? 'Forced Lyrics Sync' : 'Auto-Transcribe'}...`);

      const options = {
        chunk_length_s: 30,
        stride_length_s: 5,
        return_timestamps: 'word',
      };
      if (language) {
        options.language = language;
      }

      const result = await transcriber(audioFloat32, options);
      chunks = result.chunks || [];
    }

    const rawLines = knownLyrics
      ? alignKnownLyricsToWhisper(knownLyrics, chunks, totalDuration)
      : (segmentLines.length > 0 ? segmentLines : groupWordsIntoLines(chunks));
    const lines = fixWhisperIntroDrift(rawLines);

    const elapsedSec = Number(((Date.now() - startedAt) / 1000).toFixed(2));
    console.log(`[Done] Generated ${lines.length} lines via ${modelUsed} in ${elapsedSec}s.`);

    const title = path.parse(req.file.originalname).name;
    const enhancedLrc = buildEnhancedLrc(lines, { title });
    const standardLrc = buildStandardLrc(lines, { title });

    res.json({
      title,
      engine,
      modelUsed,
      elapsedSec,
      mode: knownLyrics ? 'aligned' : 'transcribed',
      lines,
      enhancedLrc,
      standardLrc
    });
  } catch (err) {
    console.error('[Error]', err);
    const isFfmpegMissing = err.code === 'ENOENT';
    res.status(500).json({
      error: isFfmpegMissing
        ? 'FFmpeg was not found on your system PATH. Please install FFmpeg and restart the server.'
        : (err.message || 'Analysis failed.')
    });
  } finally {
    isTranscribing = false;
    fs.unlink(inputPath, () => {});
    fs.unlink(wavPath, () => {});
    fs.unlink(mp3Path, () => {});
  }
});

app.post('/api/export-video', upload.single('media'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No media file provided for video export.' });
  }

  const inputFileName = path.basename(req.file.path);
  const assFileName = `${inputFileName}.ass`;
  const outputFileName = `${inputFileName}_karaoke.mp4`;
  const inputPath = req.file.path;
  const assPath = path.join(uploadDir, assFileName);
  const outputPath = path.join(uploadDir, outputFileName);

  try {
    const lines = JSON.parse(req.body.lines || '[]');
    const style = JSON.parse(req.body.style || '{}');
    const aspectRatio = req.body.aspectRatio || '16:9';
    const title = (req.body.title || path.parse(req.file.originalname).name || 'karaoke').replace(/[^\w\- ]+/g, '_');

    const resolutions = {
      '16:9': { width: 1280, height: 720 },
      '9:16': { width: 720, height: 1280 },
      '1:1': { width: 1080, height: 1080 },
      '4:5': { width: 864, height: 1080 }
    };
    const resDim = resolutions[aspectRatio] || resolutions['16:9'];

    const assContent = buildAssContent(lines, style, resDim);
    fs.writeFileSync(assPath, assContent, 'utf8');

    const hasVideo = await probeHasVideoStream(inputPath);
    console.log(`[Export] Rendering ${aspectRatio} (${resDim.width}x${resDim.height}) MP4 with burned-in captions (hasVideo=${hasVideo})...`);

    let ffmpegArgs;
    if (hasVideo) {
      const vf = `scale=${resDim.width}:${resDim.height}:force_original_aspect_ratio=decrease,pad=${resDim.width}:${resDim.height}:(ow-iw)/2:(oh-ih)/2:color=#0b0d12,ass=${assFileName}`;
      ffmpegArgs = [
        '-y',
        '-i', inputFileName,
        '-vf', vf,
        '-c:v', 'libx264',
        '-preset', 'fast',
        '-crf', '22',
        '-c:a', 'aac',
        '-b:a', '192k',
        '-movflags', '+faststart',
        outputFileName
      ];
    } else {
      ffmpegArgs = [
        '-y',
        '-f', 'lavfi',
        '-i', `color=c=#111420:s=${resDim.width}x${resDim.height}:r=30`,
        '-i', inputFileName,
        '-vf', `ass=${assFileName}`,
        '-c:v', 'libx264',
        '-preset', 'fast',
        '-crf', '22',
        '-c:a', 'aac',
        '-b:a', '192k',
        '-shortest',
        '-movflags', '+faststart',
        outputFileName
      ];
    }

    await execFileAsync('ffmpeg', ffmpegArgs, { cwd: uploadDir, maxBuffer: 50 * 1024 * 1024 });

    res.download(outputPath, `${title}_subtitled.mp4`, () => {
      fs.unlink(inputPath, () => {});
      fs.unlink(assPath, () => {});
      fs.unlink(outputPath, () => {});
    });
  } catch (err) {
    console.error('[Export Error]', err);
    fs.unlink(inputPath, () => {});
    fs.unlink(assPath, () => {});
    fs.unlink(outputPath, () => {});
    res.status(500).json({ error: err.message || 'Video export failed.' });
  }
});

app.listen(PORT, () => {
  console.log(`\n====================================================`);
  console.log(`  LyricFlow Studio (Kapwing-style) at http://localhost:${PORT}`);
  console.log(`====================================================\n`);
});
