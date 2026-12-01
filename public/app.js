const mediaInput = document.getElementById('mediaInput');
const analyzeBtn = document.getElementById('analyzeBtn');
const syncPastedBtn = document.getElementById('syncPastedBtn');
const clearLyricsBtn = document.getElementById('clearLyricsBtn');
const knownLyricsTextarea = document.getElementById('knownLyricsTextarea');

const languageSelect = document.getElementById('languageSelect');
const modelSelect = document.getElementById('modelSelect');
const statusBanner = document.getElementById('statusBanner');
const statusSpinner = document.getElementById('statusSpinner');
const statusText = document.getElementById('statusText');

const mediaPlayer = document.getElementById('mediaPlayer');
const audioPlaceholder = document.getElementById('audioPlaceholder');
const loadedFileName = document.getElementById('loadedFileName');
const karaokeOverlay = document.getElementById('karaokeOverlay');
const karaokeActiveLine = document.getElementById('karaokeActiveLine');
const karaokeNextLine = document.getElementById('karaokeNextLine');

const highlightColorInput = document.getElementById('highlightColor');
const baseColorInput = document.getElementById('baseColor');
const ccBgOpacityInput = document.getElementById('ccBgOpacity');
const fontSizeRange = document.getElementById('fontSizeRange');
const offsetInput = document.getElementById('offsetInput');
const toggleCcBtn = document.getElementById('toggleCcBtn');
const setLineTimeBtn = document.getElementById('setLineTimeBtn');

const linesContainer = document.getElementById('linesContainer');
const addLineBtn = document.getElementById('addLineBtn');
const rawLrcTextarea = document.getElementById('rawLrcTextarea');
const applyRawLrcBtn = document.getElementById('applyRawLrcBtn');
const downloadEnhancedBtn = document.getElementById('downloadEnhancedBtn');
const downloadStandardBtn = document.getElementById('downloadStandardBtn');

let currentFile = null;
let songTitle = 'lyrics';
let lyricLines = []; // [{ start, end, words: [{ word, start, end }] }]
let selectedLineIndex = -1;
let renderedActiveLineIdx = -2;
let ccVisible = true;

// Styling Controls
highlightColorInput.addEventListener('input', (e) => {
  document.documentElement.style.setProperty('--karaoke-highlight', e.target.value);
});

baseColorInput.addEventListener('input', (e) => {
  document.documentElement.style.setProperty('--karaoke-base', e.target.value);
});

ccBgOpacityInput.addEventListener('input', (e) => {
  document.documentElement.style.setProperty('--cc-bg-opacity', e.target.value);
});

fontSizeRange.addEventListener('input', (e) => {
  document.documentElement.style.setProperty('--karaoke-size', `${e.target.value}px`);
});

toggleCcBtn.addEventListener('click', () => {
  ccVisible = !ccVisible;
  karaokeOverlay.classList.toggle('cc-hidden', !ccVisible);
  toggleCcBtn.textContent = ccVisible ? 'CC: ON' : 'CC: OFF';
});

// Tabs
function switchTab(tabId) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tabId));
  document.querySelectorAll('.tab-content').forEach(c => c.classList.toggle('active', c.id === tabId));
}

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

function updateActionButtonsState() {
  const hasMedia = Boolean(currentFile);
  const hasPasted = knownLyricsTextarea.value.trim().length > 0;
  analyzeBtn.disabled = !hasMedia;
  syncPastedBtn.disabled = !(hasMedia && hasPasted);
  analyzeBtn.textContent = hasPasted ? 'Sync Pasted Lyrics & Generate LRC' : 'Auto-Time & Generate LRC';
}

knownLyricsTextarea.addEventListener('input', updateActionButtonsState);
clearLyricsBtn.addEventListener('click', () => {
  knownLyricsTextarea.value = '';
  updateActionButtonsState();
});

// Load Local Media File
mediaInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;

  currentFile = file;
  songTitle = file.name.replace(/\.[^/.]+$/, '');
  const objectUrl = URL.createObjectURL(file);

  mediaPlayer.src = objectUrl;
  mediaPlayer.style.display = 'block';

  if (file.type.startsWith('audio/')) {
    audioPlaceholder.style.display = 'block';
    loadedFileName.textContent = `Audio Loaded: ${file.name}`;
  } else {
    audioPlaceholder.style.display = 'none';
  }

  updateActionButtonsState();
  showStatus(`Loaded "${file.name}". Paste lyrics to force-sync, or click Auto-Time to transcribe & sync automatically.`, false);
});

function showStatus(msg, loading = false) {
  statusBanner.classList.remove('hidden');
  statusText.textContent = msg;
  statusSpinner.style.display = loading ? 'block' : 'none';
}

async function runAnalysis() {
  if (!currentFile) return;

  const knownLyrics = knownLyricsTextarea.value.trim();
  analyzeBtn.disabled = true;
  syncPastedBtn.disabled = true;

  showStatus(
    knownLyrics
      ? 'Analyzing audio & aligning your pasted lyrics word-by-word...'
      : 'Transcribing lyrics & generating automatic word-level timing...',
    true
  );

  const formData = new FormData();
  formData.append('media', currentFile);
  formData.append('language', languageSelect.value);
  formData.append('model', modelSelect.value);
  if (knownLyrics) {
    formData.append('knownLyrics', knownLyrics);
  }

  try {
    const response = await fetch('/api/transcribe', {
      method: 'POST',
      body: formData
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Failed to analyze file.');
    }

    lyricLines = data.lines || [];
    songTitle = data.title || songTitle;
    renderedActiveLineIdx = -2;

    renderVisualEditor();
    syncRawLrcFromLines();
    enableDownloads();
    switchTab('visualEditor');

    const modeLabel = data.mode === 'aligned' ? 'Synchronized your pasted lyrics' : 'Auto-transcribed & timed';
    showStatus(`Done! ${modeLabel} (${lyricLines.length} lines). Play the video to preview the karaoke CC sweep.`, false);
  } catch (err) {
    showStatus(`Error: ${err.message}`, false);
  } finally {
    updateActionButtonsState();
  }
}

analyzeBtn.addEventListener('click', runAnalysis);
syncPastedBtn.addEventListener('click', runAnalysis);

function enableDownloads() {
  const hasLines = lyricLines.length > 0;
  downloadEnhancedBtn.disabled = !hasLines;
  downloadStandardBtn.disabled = !hasLines;
}

function formatLrcTimestamp(seconds) {
  const safeSec = Math.max(0, Number(seconds) || 0);
  const mins = Math.floor(safeSec / 60);
  const secs = Math.floor(safeSec % 60);
  const hundredths = Math.floor((safeSec - Math.floor(safeSec)) * 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

function parseLrcTimestamp(tag) {
  const match = tag.match(/(\d+):(\d+(?:\.\d+)?)/);
  if (!match) return 0;
  return parseInt(match[1], 10) * 60 + parseFloat(match[2]);
}

function redistributeWordsInLine(line, newText) {
  const rawWords = newText.trim().split(/\s+/).filter(Boolean);
  if (rawWords.length === 0) {
    line.words = [];
    return;
  }
  const duration = Math.max(0.2, line.end - line.start);
  const totalChars = rawWords.reduce((sum, w) => sum + w.length, 0) || rawWords.length;

  let cursor = line.start;
  line.words = rawWords.map((w) => {
    const slice = (w.length / totalChars) * duration;
    const wStart = Number(cursor.toFixed(2));
    const wEnd = Number((cursor + slice).toFixed(2));
    cursor += slice;
    return { word: w, start: wStart, end: wEnd };
  });
}

function renderVisualEditor() {
  linesContainer.innerHTML = '';
  if (lyricLines.length === 0) {
    linesContainer.innerHTML = '<div class="empty-state">No lyric lines yet.</div>';
    return;
  }

  lyricLines.forEach((line, idx) => {
    const row = document.createElement('div');
    row.className = 'lyric-row' + (idx === selectedLineIndex ? ' selected' : '');
    row.dataset.index = idx;

    const startInput = document.createElement('input');
    startInput.type = 'number';
    startInput.step = '0.05';
    startInput.className = 'time-input';
    startInput.value = line.start.toFixed(2);
    startInput.title = 'Line start (seconds)';

    const endInput = document.createElement('input');
    endInput.type = 'number';
    endInput.step = '0.05';
    endInput.className = 'time-input';
    endInput.value = line.end.toFixed(2);
    endInput.title = 'Line end (seconds)';

    const textInput = document.createElement('input');
    textInput.type = 'text';
    textInput.value = line.words.map(w => w.word).join(' ');

    const delBtn = document.createElement('button');
    delBtn.className = 'delete-line-btn';
    delBtn.textContent = '×';
    delBtn.title = 'Delete line';

    row.addEventListener('click', (e) => {
      selectedLineIndex = idx;
      document.querySelectorAll('.lyric-row').forEach(r => r.classList.remove('selected'));
      row.classList.add('selected');
      if (e.target === row) {
        mediaPlayer.currentTime = Math.max(0, line.start + (parseFloat(offsetInput.value) || 0));
      }
    });

    startInput.addEventListener('change', () => {
      const oldStart = line.start;
      const newStart = Math.max(0, parseFloat(startInput.value) || 0);
      const delta = newStart - oldStart;
      line.start = newStart;
      if (line.end <= line.start) line.end = Number((line.start + 1.0).toFixed(2));
      line.words.forEach(w => {
        w.start = Number(Math.max(0, w.start + delta).toFixed(2));
        w.end = Number(Math.max(w.start + 0.05, w.end + delta).toFixed(2));
      });
      endInput.value = line.end.toFixed(2);
      renderedActiveLineIdx = -2;
      syncRawLrcFromLines();
    });

    endInput.addEventListener('change', () => {
      line.end = Math.max(line.start + 0.1, parseFloat(endInput.value) || line.start + 1);
      redistributeWordsInLine(line, textInput.value);
      renderedActiveLineIdx = -2;
      syncRawLrcFromLines();
    });

    textInput.addEventListener('input', () => {
      redistributeWordsInLine(line, textInput.value);
      renderedActiveLineIdx = -2;
      syncRawLrcFromLines();
    });

    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      lyricLines.splice(idx, 1);
      renderedActiveLineIdx = -2;
      renderVisualEditor();
      syncRawLrcFromLines();
      enableDownloads();
    });

    row.appendChild(startInput);
    row.appendChild(endInput);
    row.appendChild(textInput);
    row.appendChild(delBtn);
    linesContainer.appendChild(row);
  });
}

addLineBtn.addEventListener('click', () => {
  const now = Number(mediaPlayer.currentTime.toFixed(2));
  const newLine = {
    start: now,
    end: Number((now + 2.5).toFixed(2)),
    words: [{ word: 'New', start: now, end: now + 1.2 }, { word: 'lyric', start: now + 1.2, end: now + 2.5 }]
  };
  lyricLines.push(newLine);
  lyricLines.sort((a, b) => a.start - b.start);
  renderedActiveLineIdx = -2;
  renderVisualEditor();
  syncRawLrcFromLines();
  enableDownloads();
});

setLineTimeBtn.addEventListener('click', () => {
  if (selectedLineIndex < 0 || selectedLineIndex >= lyricLines.length) return;
  const line = lyricLines[selectedLineIndex];
  const duration = Math.max(0.5, line.end - line.start);
  const newStart = Number(mediaPlayer.currentTime.toFixed(2));
  const delta = newStart - line.start;
  line.start = newStart;
  line.end = Number((newStart + duration).toFixed(2));
  line.words.forEach(w => {
    w.start = Number(Math.max(0, w.start + delta).toFixed(2));
    w.end = Number(Math.max(w.start + 0.05, w.end + delta).toFixed(2));
  });
  renderedActiveLineIdx = -2;
  renderVisualEditor();
  syncRawLrcFromLines();
});

function generateLrcString(enhanced = true) {
  const offset = parseFloat(offsetInput.value) || 0;
  const header = [`[ti:${songTitle}]`, `[by:Karaoke LRC Studio]`, ''];

  const body = lyricLines.map(line => {
    const startTag = `[${formatLrcTimestamp(line.start + offset)}]`;
    if (enhanced) {
      const wordsStr = line.words
        .map(w => `<${formatLrcTimestamp(w.start + offset)}>${w.word}`)
        .join(' ');
      return `${startTag}${wordsStr}`;
    } else {
      return `${startTag}${line.words.map(w => w.word).join(' ')}`;
    }
  });

  return [...header, ...body].join('\n');
}

function syncRawLrcFromLines() {
  rawLrcTextarea.value = generateLrcString(true);
}

applyRawLrcBtn.addEventListener('click', () => {
  const raw = rawLrcTextarea.value;
  const rawLines = raw.split(/\r?\n/);
  const parsed = [];

  for (const rLine of rawLines) {
    const lineMatch = rLine.match(/^\[(\d+:\d+(?:\.\d+)?)\](.*)$/);
    if (!lineMatch) continue;

    const lineStart = parseLrcTimestamp(lineMatch[1]);
    const content = lineMatch[2].trim();
    if (!content) continue;

    const wordRegex = /<(\d+:\d+(?:\.\d+)?)>([^<]+)/g;
    const words = [];
    let wMatch;
    while ((wMatch = wordRegex.exec(content)) !== null) {
      const wStart = parseLrcTimestamp(wMatch[1]);
      const wText = wMatch[2].trim();
      if (wText) {
        words.push({ word: wText, start: wStart, end: wStart + 0.4 });
      }
    }

    if (words.length > 0) {
      for (let i = 0; i < words.length - 1; i++) {
        words[i].end = Math.max(words[i].start + 0.08, words[i + 1].start);
      }
      parsed.push({
        start: lineStart,
        end: words[words.length - 1].end,
        words
      });
    } else {
      const lineObj = { start: lineStart, end: lineStart + 2.5, words: [] };
      redistributeWordsInLine(lineObj, content);
      parsed.push(lineObj);
    }
  }

  for (let i = 0; i < parsed.length - 1; i++) {
    if (parsed[i].end > parsed[i + 1].start) {
      parsed[i].end = parsed[i + 1].start;
      const lastW = parsed[i].words[parsed[i].words.length - 1];
      if (lastW) lastW.end = parsed[i].end;
    }
  }

  lyricLines = parsed;
  renderedActiveLineIdx = -2;
  renderVisualEditor();
  enableDownloads();
  showStatus(`Applied ${lyricLines.length} lines from Raw .LRC editor.`, false);
});

function downloadFile(content, filename) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

downloadEnhancedBtn.addEventListener('click', () => {
  downloadFile(generateLrcString(true), `${songTitle}.lrc`);
});

downloadStandardBtn.addEventListener('click', () => {
  downloadFile(generateLrcString(false), `${songTitle}_standard.lrc`);
});

// 60fps Live YouTube-Style CC Karaoke Sweep Loop
function updateKaraokeOverlay() {
  const offset = parseFloat(offsetInput.value) || 0;
  const t = mediaPlayer.currentTime - offset;

  if (lyricLines.length > 0) {
    let activeIdx = -1;
    for (let i = 0; i < lyricLines.length; i++) {
      const line = lyricLines[i];
      const nextLine = lyricLines[i + 1];
      const lineDisplayEnd = nextLine ? Math.min(line.end + 0.6, nextLine.start) : line.end + 1.5;
      if (t >= line.start - 0.15 && t <= lineDisplayEnd) {
        activeIdx = i;
        break;
      }
    }

    if (activeIdx !== renderedActiveLineIdx) {
      renderedActiveLineIdx = activeIdx;

      document.querySelectorAll('.lyric-row').forEach((row, idx) => {
        row.classList.toggle('playing', idx === activeIdx);
      });

      if (activeIdx === -1) {
        karaokeActiveLine.innerHTML = '<span style="opacity:0.45">♪ • • •</span>';
        const upcoming = lyricLines.find(l => l.start > t);
        karaokeNextLine.textContent = upcoming ? upcoming.words.map(w => w.word).join(' ') : '';
      } else {
        const line = lyricLines[activeIdx];
        karaokeActiveLine.innerHTML = line.words
          .map((w, wIdx) => `<span class="k-word" data-widx="${wIdx}">${escapeHtml(w.word)}</span>`)
          .join('');
        const nextLine = lyricLines[activeIdx + 1];
        karaokeNextLine.textContent = nextLine ? nextLine.words.map(w => w.word).join(' ') : '';
      }
    }

    if (activeIdx !== -1) {
      const line = lyricLines[activeIdx];
      const wordEls = karaokeActiveLine.querySelectorAll('.k-word');
      line.words.forEach((w, wIdx) => {
        const el = wordEls[wIdx];
        if (!el) return;
        let pct = 0;
        if (t >= w.end) {
          pct = 100;
          el.classList.remove('singing');
        } else if (t <= w.start) {
          pct = 0;
          el.classList.remove('singing');
        } else {
          pct = ((t - w.start) / Math.max(0.05, w.end - w.start)) * 100;
          el.classList.add('singing');
        }
        el.style.setProperty('--fill', `${pct.toFixed(1)}%`);
      });
    }
  }

  requestAnimationFrame(updateKaraokeOverlay);
}

function escapeHtml(str) {
  return str.replace(/[&<>"']/g, m => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

requestAnimationFrame(updateKaraokeOverlay);
