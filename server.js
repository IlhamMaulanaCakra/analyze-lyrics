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

const uploadDir = path.join(__dirname, 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const upload = multer({
  dest: uploadDir,
  limits: { fileSize: 500 * 1024 * 1024 }
});

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json({ limit: '10mb' }));

let transcriberPromise = null;
let loadedModelName = null;

async function getTranscriber(modelName = 'onnx-community/whisper-small') {
  if (transcriberPromise && loadedModelName === modelName) {
    return transcriberPromise;
  }
  loadedModelName = modelName;
  transcriberPromise = (async () => {
    const { pipeline } = await import('@huggingface/transformers');
    console.log(`[AI] Loading Whisper model: ${modelName}...`);
    const pipe = await pipeline('automatic-speech-recognition', modelName, {
      dtype: 'q8',
    });
    console.log(`[AI] Model ${modelName} ready.`);
    return pipe;
  })();
  return transcriberPromise;
}

function extractAudioWithFfmpeg(inputPath, outputPath) {
  return execFileAsync('ffmpeg', [
    '-y',
    '-i', inputPath,
    '-vn',
    '-acodec', 'pcm_s16le',
    '-ar', '16000',
    '-ac', '1',
    outputPath
  ]);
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
    // Strip any accidental LRC timestamps if user pasted an existing LRC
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
    const GAP_TARGET = -0.35; // Penalty for Whisper missing a sung word
    const GAP_ASR = -0.25;    // Penalty for Whisper hallucinating an extra word

    const score = Array.from({ length: N + 1 }, () => new Float32Array(M + 1));
    const trace = Array.from({ length: N + 1 }, () => new Uint8Array(M + 1)); // 1=diag, 2=up(skip target), 3=left(skip asr)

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

    // Backtrack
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

  // Interpolate timestamps for any target words Whisper missed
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

  // Reconstruct exact user lines with synchronized word timings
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
    // Ensure monotonic non-overlapping words inside line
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

function groupWordsIntoLines(chunks, maxChars = 48, pauseThreshold = 1.1) {
  if (!chunks || chunks.length === 0) return [];

  const lines = [];
  let currentWords = [];
  let currentLength = 0;

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const wordText = chunk.text.trim();
    if (!wordText) continue;

    const start = Array.isArray(chunk.timestamp) ? (chunk.timestamp[0] ?? 0) : 0;
    const end = Array.isArray(chunk.timestamp) ? (chunk.timestamp[1] ?? start + 0.4) : start + 0.4;

    const prevWord = currentWords[currentWords.length - 1];
    const gap = prevWord ? start - prevWord.end : 0;
    const endsWithSentencePunct = prevWord && /[.!?。！？]$/.test(prevWord.word);

    if (
      currentWords.length > 0 &&
      (gap > pauseThreshold || currentLength + wordText.length > maxChars || endsWithSentencePunct)
    ) {
      lines.push({
        start: currentWords[0].start,
        end: currentWords[currentWords.length - 1].end,
        words: currentWords
      });
      currentWords = [];
      currentLength = 0;
    }

    currentWords.push({
      word: wordText,
      start: Number(start.toFixed(2)),
      end: Number(Math.max(end, start + 0.08).toFixed(2))
    });
    currentLength += wordText.length + 1;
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

function buildEnhancedLrc(lines, metadata = {}) {
  const header = [];
  if (metadata.title) header.push(`[ti:${metadata.title}]`);
  header.push(`[by:Karaoke LRC Studio]`);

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
  header.push(`[by:Karaoke LRC Studio]`);

  const body = lines.map(line => {
    const lineStartTag = `[${formatLrcTimestamp(line.start)}]`;
    const text = line.words.map(w => w.word).join(' ');
    return `${lineStartTag}${text}`;
  });

  return [...header, '', ...body].join('\n');
}

app.post('/api/transcribe', upload.single('media'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No audio or video file uploaded.' });
  }

  const inputPath = req.file.path;
  const wavPath = `${inputPath}.wav`;
  const language = req.body.language && req.body.language !== 'auto' ? req.body.language : null;
  const modelName = req.body.model || 'onnx-community/whisper-small';
  const knownLyrics = (req.body.knownLyrics || '').trim();

  try {
    console.log(`[Audio] Extracting 16kHz mono WAV from ${req.file.originalname}...`);
    await extractAudioWithFfmpeg(inputPath, wavPath);
    const audioFloat32 = readWavAsFloat32(wavPath);
    const totalDuration = audioFloat32.length / 16000;

    const transcriber = await getTranscriber(modelName);
    console.log(`[AI] Running Whisper (${language || 'auto'}) • Mode: ${knownLyrics ? 'Forced Lyrics Sync' : 'Auto-Transcribe'}...`);

    const options = {
      chunk_length_s: 30,
      stride_length_s: 5,
      return_timestamps: 'word',
    };
    if (language) {
      options.language = language;
    }

    const result = await transcriber(audioFloat32, options);
    const chunks = result.chunks || [];

    const lines = knownLyrics
      ? alignKnownLyricsToWhisper(knownLyrics, chunks, totalDuration)
      : groupWordsIntoLines(chunks);

    const title = path.parse(req.file.originalname).name;
    const enhancedLrc = buildEnhancedLrc(lines, { title });
    const standardLrc = buildStandardLrc(lines, { title });

    res.json({
      title,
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
    fs.unlink(inputPath, () => {});
    fs.unlink(wavPath, () => {});
  }
});

app.listen(PORT, () => {
  console.log(`\n====================================================`);
  console.log(`  Karaoke LRC Studio running at http://localhost:${PORT}`);
  console.log(`====================================================\n`);
});
