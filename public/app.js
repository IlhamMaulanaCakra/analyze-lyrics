// ============================================================
// LyricFlow Studio — Kapwing-Style Local Subtitle & Karaoke App
// ============================================================

// DOM References
const projectTitleInput = document.getElementById('projectTitleInput');
const mediaInput = document.getElementById('mediaInput');
const canvasUploadBtn = document.getElementById('canvasUploadBtn');
const mediaDropzone = document.getElementById('mediaDropzone');
const mediaMetaCard = document.getElementById('mediaMetaCard');
const metaFileName = document.getElementById('metaFileName');
const metaFileType = document.getElementById('metaFileType');
const metaFileSize = document.getElementById('metaFileSize');
const metaFileDuration = document.getElementById('metaFileDuration');

const statusPill = document.getElementById('statusPill');
const statusSpinner = document.getElementById('statusSpinner');
const statusText = document.getElementById('statusText');

const engineSelect = document.getElementById('engineSelect');
const groqOptionsBox = document.getElementById('groqOptionsBox');
const localOptionsBox = document.getElementById('localOptionsBox');
const groqModelSelect = document.getElementById('groqModelSelect');
const groqEnvBadge = document.getElementById('groqEnvBadge');
const groqKeyField = document.getElementById('groqKeyField');
const groqApiKeyInput = document.getElementById('groqApiKeyInput');
const vocalBoostToggle = document.getElementById('vocalBoostToggle');
const languageSelect = document.getElementById('languageSelect');
const modelSelect = document.getElementById('modelSelect');
const densityRange = document.getElementById('densityRange');
const densityVal = document.getElementById('densityVal');
const analyzeBtn = document.getElementById('analyzeBtn');
const syncPastedBtn = document.getElementById('syncPastedBtn');
const clearLyricsBtn = document.getElementById('clearLyricsBtn');
const knownLyricsTextarea = document.getElementById('knownLyricsTextarea');
const lineCountBadge = document.getElementById('lineCountBadge');
const linesContainer = document.getElementById('linesContainer');
const addLineBtn = document.getElementById('addLineBtn');
const rewrapBtn = document.getElementById('rewrapBtn');
const clearAllLinesBtn = document.getElementById('clearAllLinesBtn');
const rawLrcTextarea = document.getElementById('rawLrcTextarea');
const applyRawLrcBtn = document.getElementById('applyRawLrcBtn');

const canvasFrame = document.getElementById('canvasFrame');
const mediaPlayer = document.getElementById('mediaPlayer');
const audioPlaceholder = document.getElementById('audioPlaceholder');
const loadedFileName = document.getElementById('loadedFileName');
const safeZoneBtn = document.getElementById('safeZoneBtn');
const safeZoneOverlay = document.getElementById('safeZoneOverlay');
const karaokeOverlay = document.getElementById('karaokeOverlay');
const karaokeActiveLine = document.getElementById('karaokeActiveLine');
const karaokeNextLine = document.getElementById('karaokeNextLine');

const playPauseBtn = document.getElementById('playPauseBtn');
const skipBackBtn = document.getElementById('skipBackBtn');
const skipFwdBtn = document.getElementById('skipFwdBtn');
const currentTimeLabel = document.getElementById('currentTimeLabel');
const durationLabel = document.getElementById('durationLabel');
const speedSelect = document.getElementById('speedSelect');
const volumeRange = document.getElementById('volumeRange');
const toggleCcBtn = document.getElementById('toggleCcBtn');

// Inspector Controls
const presetGrid = document.getElementById('presetGrid');
const animationSelect = document.getElementById('animationSelect');
const fontFamilySelect = document.getElementById('fontFamilySelect');
const fontSizeRange = document.getElementById('fontSizeRange');
const fontSizeVal = document.getElementById('fontSizeVal');
const boldToggle = document.getElementById('boldToggle');
const uppercaseToggle = document.getElementById('uppercaseToggle');
const nextLineToggle = document.getElementById('nextLineToggle');
const highlightColorInput = document.getElementById('highlightColor');
const baseColorInput = document.getElementById('baseColor');
const outlineColorInput = document.getElementById('outlineColor');
const bgColorInput = document.getElementById('bgColor');
const ccBgOpacityInput = document.getElementById('ccBgOpacity');
const ccBgOpacityVal = document.getElementById('ccBgOpacityVal');
const outlineWidthRange = document.getElementById('outlineWidthRange');
const outlineWidthVal = document.getElementById('outlineWidthVal');
const posYRange = document.getElementById('posYRange');
const posYVal = document.getElementById('posYVal');
const offsetInput = document.getElementById('offsetInput');

// Timeline Controls
const setLineTimeBtn = document.getElementById('setLineTimeBtn');
const splitAtPlayheadBtn = document.getElementById('splitAtPlayheadBtn');
const mergeNextBtn = document.getElementById('mergeNextBtn');
const timelineZoom = document.getElementById('timelineZoom');
const timelineScroll = document.getElementById('timelineScroll');
const timelineContent = document.getElementById('timelineContent');
const timelineRuler = document.getElementById('timelineRuler');
const subtitleTrack = document.getElementById('subtitleTrack');
const waveformCanvas = document.getElementById('waveformCanvas');
const timelinePlayhead = document.getElementById('timelinePlayhead');

// Export Modal Controls
const openExportBtn = document.getElementById('openExportBtn');
const exportModal = document.getElementById('exportModal');
const closeExportBtn = document.getElementById('closeExportBtn');
const exportMp4Btn = document.getElementById('exportMp4Btn');
const downloadEnhancedBtn = document.getElementById('downloadEnhancedBtn');
const downloadStandardBtn = document.getElementById('downloadStandardBtn');
const downloadSrtBtn = document.getElementById('downloadSrtBtn');
const downloadVttBtn = document.getElementById('downloadVttBtn');
const downloadTxtBtn = document.getElementById('downloadTxtBtn');

// App State
let currentFile = null;
let currentAspect = '16:9';
let lyricLines = []; // [{ start, end, words: [{ word, start, end }] }]
let selectedLineIndex = -1;
let renderedActiveLineIdx = -2;
let ccVisible = true;
let audioPeaks = null;
let mediaDuration = 60;
let captionPosX = 50;
let captionPosY = 82;

const BASE_PX_PER_SEC = 36;
function getPxPerSec() {
  return BASE_PX_PER_SEC * (parseFloat(timelineZoom.value) || 2);
}

// ============================================================
// Kapwing-Style Presets
// ============================================================
const PRESETS = {
  'karaoke-sweep': {
    animation: 'sweep',
    fontFamily: "'Inter', 'Segoe UI', sans-serif",
    fontSize: 28,
    bold: true,
    uppercase: false,
    nextLine: true,
    highlightColor: '#00f5d4',
    baseColor: '#ffffff',
    outlineColor: '#000000',
    outlineWidth: 2,
    bgColor: '#000000',
    bgOpacity: 0.72,
    neon: false
  },
  'hormozi-pop': {
    animation: 'pop',
    fontFamily: "'Impact', 'Arial Black', sans-serif",
    fontSize: 38,
    bold: true,
    uppercase: true,
    nextLine: false,
    highlightColor: '#facc15',
    baseColor: '#ffffff',
    outlineColor: '#000000',
    outlineWidth: 3.5,
    bgColor: '#000000',
    bgOpacity: 0,
    neon: false
  },
  'tiktok-box': {
    animation: 'box',
    fontFamily: "'Trebuchet MS', sans-serif",
    fontSize: 30,
    bold: true,
    uppercase: false,
    nextLine: false,
    highlightColor: '#ec4899',
    baseColor: '#ffffff',
    outlineColor: '#000000',
    outlineWidth: 1.5,
    bgColor: '#000000',
    bgOpacity: 0.45,
    neon: false
  },
  'neon-glow': {
    animation: 'pop',
    fontFamily: "'Inter', 'Segoe UI', sans-serif",
    fontSize: 32,
    bold: true,
    uppercase: true,
    nextLine: true,
    highlightColor: '#38bdf8',
    baseColor: '#e0f2fe',
    outlineColor: '#0c4a6e',
    outlineWidth: 1.5,
    bgColor: '#020617',
    bgOpacity: 0.55,
    neon: true
  },
  'netflix': {
    animation: 'none',
    fontFamily: "'Trebuchet MS', sans-serif",
    fontSize: 24,
    bold: false,
    uppercase: false,
    nextLine: false,
    highlightColor: '#ffffff',
    baseColor: '#ffffff',
    outlineColor: '#000000',
    outlineWidth: 1,
    bgColor: '#000000',
    bgOpacity: 0.82,
    neon: false
  },
  'minimal': {
    animation: 'typewriter',
    fontFamily: "Georgia, serif",
    fontSize: 26,
    bold: false,
    uppercase: false,
    nextLine: true,
    highlightColor: '#a5b4fc',
    baseColor: '#f8fafc',
    outlineColor: '#000000',
    outlineWidth: 0.5,
    bgColor: '#0f172a',
    bgOpacity: 0.35,
    neon: false
  }
};

function hexToRgbStr(hex) {
  const clean = (hex || '#000000').replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  return `${r}, ${g}, ${b}`;
}

function applyStyleToDOM() {
  const root = document.documentElement.style;
  root.setProperty('--karaoke-highlight', highlightColorInput.value);
  root.setProperty('--karaoke-base', baseColorInput.value);
  root.setProperty('--karaoke-outline', outlineColorInput.value);
  root.setProperty('--karaoke-outline-width', `${outlineWidthRange.value}px`);
  root.setProperty('--karaoke-size', `${fontSizeRange.value}px`);
  root.setProperty('--karaoke-font', fontFamilySelect.value);
  root.setProperty('--karaoke-weight', boldToggle.checked ? '800' : '500');
  root.setProperty('--karaoke-transform', uppercaseToggle.checked ? 'uppercase' : 'none');
  root.setProperty('--cc-bg-rgb', hexToRgbStr(bgColorInput.value));
  root.setProperty('--cc-bg-opacity', ccBgOpacityInput.value);
  root.setProperty('--caption-pos-y', `${captionPosY}%`);
  root.setProperty('--caption-pos-x', `${captionPosX}%`);

  fontSizeVal.textContent = `${fontSizeRange.value}px`;
  ccBgOpacityVal.textContent = `${Math.round(parseFloat(ccBgOpacityInput.value) * 100)}%`;
  outlineWidthVal.textContent = `${outlineWidthRange.value}px`;
  posYVal.textContent = `${Math.round(captionPosY)}%`;

  karaokeNextLine.style.display = nextLineToggle.checked ? 'block' : 'none';

  karaokeOverlay.classList.remove('anim-sweep', 'anim-pop', 'anim-box', 'anim-typewriter', 'anim-none');
  karaokeOverlay.classList.add(`anim-${animationSelect.value}`);
}

function applyPreset(presetId) {
  const p = PRESETS[presetId];
  if (!p) return;
  animationSelect.value = p.animation;
  fontFamilySelect.value = p.fontFamily;
  fontSizeRange.value = p.fontSize;
  boldToggle.checked = p.bold;
  uppercaseToggle.checked = p.uppercase;
  nextLineToggle.checked = p.nextLine;
  highlightColorInput.value = p.highlightColor;
  baseColorInput.value = p.baseColor;
  outlineColorInput.value = p.outlineColor;
  outlineWidthRange.value = p.outlineWidth;
  bgColorInput.value = p.bgColor;
  ccBgOpacityInput.value = p.bgOpacity;
  karaokeOverlay.classList.toggle('preset-neon', Boolean(p.neon));

  document.querySelectorAll('.preset-card').forEach(c => {
    c.classList.toggle('active', c.dataset.preset === presetId);
  });
  applyStyleToDOM();
}

presetGrid.addEventListener('click', (e) => {
  const card = e.target.closest('.preset-card');
  if (card) applyPreset(card.dataset.preset);
});

[
  animationSelect, fontFamilySelect, fontSizeRange, boldToggle,
  uppercaseToggle, nextLineToggle, highlightColorInput, baseColorInput,
  outlineColorInput, bgColorInput, ccBgOpacityInput, outlineWidthRange
].forEach(el => el.addEventListener('input', applyStyleToDOM));

posYRange.addEventListener('input', () => {
  captionPosY = parseFloat(posYRange.value);
  applyStyleToDOM();
});

// ============================================================
// Navigation, Aspect Ratio, Safe Zones & Draggable Captions
// ============================================================
function switchPanel(panelId) {
  document.querySelectorAll('.rail-btn').forEach(b => b.classList.toggle('active', b.dataset.panel === panelId));
  document.querySelectorAll('.drawer-panel').forEach(p => p.classList.toggle('active', p.id === panelId));
}

document.querySelectorAll('.rail-btn').forEach(btn => {
  btn.addEventListener('click', () => switchPanel(btn.dataset.panel));
});

document.querySelectorAll('.aspect-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    currentAspect = btn.dataset.aspect;
    document.querySelectorAll('.aspect-btn').forEach(b => b.classList.toggle('active', b === btn));
    canvasFrame.className = `canvas-frame aspect-${currentAspect.replace(':', '-')}`;
  });
});

safeZoneBtn.addEventListener('click', () => {
  const showing = safeZoneOverlay.classList.toggle('hidden');
  safeZoneBtn.classList.toggle('active-toggle', !showing);
});

toggleCcBtn.addEventListener('click', () => {
  ccVisible = !ccVisible;
  karaokeOverlay.classList.toggle('cc-hidden', !ccVisible);
  toggleCcBtn.textContent = ccVisible ? 'CC: ON' : 'CC: OFF';
  toggleCcBtn.classList.toggle('active-toggle', ccVisible);
});

// Draggable Caption Overlay on Canvas
let draggingCaption = false;
karaokeOverlay.addEventListener('mousedown', (e) => {
  e.preventDefault();
  draggingCaption = true;
  karaokeOverlay.classList.add('dragging');
});

window.addEventListener('mousemove', (e) => {
  if (!draggingCaption) return;
  const rect = canvasFrame.getBoundingClientRect();
  const relX = ((e.clientX - rect.left) / rect.width) * 100;
  const relY = ((e.clientY - rect.top) / rect.height) * 100;
  captionPosX = Math.max(15, Math.min(85, Math.abs(relX - 50) < 4 ? 50 : relX));
  captionPosY = Math.max(10, Math.min(92, relY));
  posYRange.value = Math.round(captionPosY);
  applyStyleToDOM();
});

window.addEventListener('mouseup', () => {
  if (draggingCaption) {
    draggingCaption = false;
    karaokeOverlay.classList.remove('dragging');
  }
});

karaokeOverlay.addEventListener('dblclick', () => {
  captionPosX = 50;
  captionPosY = 82;
  posYRange.value = 82;
  applyStyleToDOM();
});

// ============================================================
// Media Ingestion, Waveform Decoding & Transport Controls
// ============================================================
function showStatus(msg, loading = false) {
  statusPill.classList.remove('hidden');
  statusText.textContent = msg;
  statusSpinner.style.display = loading ? 'inline-block' : 'none';
}

function updateActionButtonsState() {
  const hasMedia = Boolean(currentFile);
  const hasPasted = knownLyricsTextarea.value.trim().length > 0;
  analyzeBtn.disabled = !hasMedia;
  syncPastedBtn.disabled = !(hasMedia && hasPasted);
}

function formatClock(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(2).padStart(5, '0')}`;
}

async function decodeWaveform(file) {
  try {
    const arrayBuf = await file.arrayBuffer();
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    const decoded = await ctx.decodeAudioData(arrayBuf);
    const channelData = decoded.getChannelData(0);
    const numBars = Math.min(2400, Math.max(300, Math.floor(decoded.duration * 18)));
    const blockSize = Math.floor(channelData.length / numBars);
    const peaks = new Float32Array(numBars);
    for (let i = 0; i < numBars; i++) {
      let max = 0;
      const start = i * blockSize;
      const step = Math.max(1, Math.floor(blockSize / 64));
      for (let j = 0; j < blockSize; j += step) {
        const v = Math.abs(channelData[start + j] || 0);
        if (v > max) max = v;
      }
      peaks[i] = max;
    }
    audioPeaks = peaks;
    ctx.close().catch(() => {});
    renderTimeline();
  } catch (err) {
    console.warn('Waveform decode skipped:', err);
    audioPeaks = null;
  }
}

function loadMediaFile(file) {
  if (!file) return;
  currentFile = file;
  const cleanTitle = file.name.replace(/\.[^/.]+$/, '');
  projectTitleInput.value = cleanTitle;

  const objectUrl = URL.createObjectURL(file);
  mediaPlayer.src = objectUrl;
  mediaPlayer.style.display = 'block';

  if (file.type.startsWith('audio/')) {
    audioPlaceholder.style.display = 'flex';
    loadedFileName.textContent = file.name;
    canvasUploadBtn.style.display = 'none';
  } else {
    audioPlaceholder.style.display = 'none';
  }

  mediaMetaCard.classList.remove('hidden');
  metaFileName.textContent = file.name;
  metaFileType.textContent = file.type || 'media';
  metaFileSize.textContent = `${(file.size / (1024 * 1024)).toFixed(2)} MB`;

  updateActionButtonsState();
  showStatus(`Loaded "${file.name}"`, false);
  decodeWaveform(file);
}

mediaInput.addEventListener('change', (e) => loadMediaFile(e.target.files[0]));
canvasUploadBtn.addEventListener('click', () => mediaInput.click());
mediaDropzone.addEventListener('click', () => mediaInput.click());

[mediaDropzone, canvasFrame].forEach(zone => {
  zone.addEventListener('dragover', (e) => {
    e.preventDefault();
    mediaDropzone.classList.add('dragover');
  });
  zone.addEventListener('dragleave', () => mediaDropzone.classList.remove('dragover'));
  zone.addEventListener('drop', (e) => {
    e.preventDefault();
    mediaDropzone.classList.remove('dragover');
    const file = e.dataTransfer.files[0];
    if (file) loadMediaFile(file);
  });
});

mediaPlayer.addEventListener('loadedmetadata', () => {
  mediaDuration = Math.max(5, mediaPlayer.duration || 60);
  durationLabel.textContent = formatClock(mediaDuration);
  metaFileDuration.textContent = formatClock(mediaDuration);
  renderTimeline();
});

mediaPlayer.addEventListener('play', () => { playPauseBtn.textContent = '❚❚'; });
mediaPlayer.addEventListener('pause', () => { playPauseBtn.textContent = '▶'; });

function togglePlay() {
  if (!currentFile) return;
  if (mediaPlayer.paused) mediaPlayer.play();
  else mediaPlayer.pause();
}

playPauseBtn.addEventListener('click', togglePlay);
skipBackBtn.addEventListener('click', () => { mediaPlayer.currentTime = Math.max(0, mediaPlayer.currentTime - 5); });
skipFwdBtn.addEventListener('click', () => { mediaPlayer.currentTime = Math.min(mediaDuration, mediaPlayer.currentTime + 5); });
speedSelect.addEventListener('change', () => { mediaPlayer.playbackRate = parseFloat(speedSelect.value) || 1; });
volumeRange.addEventListener('input', () => { mediaPlayer.volume = parseFloat(volumeRange.value); });

document.addEventListener('keydown', (e) => {
  const tag = (e.target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
  if (e.code === 'Space') {
    e.preventDefault();
    togglePlay();
  }
});

// ============================================================
// AI Transcription & Forced Lyrics Alignment
// ============================================================
let serverHasGroqKey = false;

function updateEngineUI() {
  const isGroq = engineSelect.value === 'groq';
  groqOptionsBox.classList.toggle('hidden', !isGroq);
  localOptionsBox.classList.toggle('hidden', isGroq);
  if (isGroq) {
    groqEnvBadge.classList.toggle('hidden', !serverHasGroqKey);
    groqKeyField.classList.toggle('hidden', serverHasGroqKey);
  }
}

engineSelect.addEventListener('change', updateEngineUI);

const savedGroqKey = localStorage.getItem('lyricflow_groq_key') || '';
if (savedGroqKey) groqApiKeyInput.value = savedGroqKey;
groqApiKeyInput.addEventListener('input', () => {
  localStorage.setItem('lyricflow_groq_key', groqApiKeyInput.value.trim());
});

fetch('/api/health')
  .then(r => r.json())
  .then(info => {
    serverHasGroqKey = Boolean(info.hasGroqKey);
    if (!serverHasGroqKey && !groqApiKeyInput.value.trim()) {
      engineSelect.value = 'local';
    } else {
      engineSelect.value = 'groq';
    }
    updateEngineUI();
  })
  .catch(() => updateEngineUI());

densityRange.addEventListener('input', () => {
  densityVal.textContent = densityRange.value;
});

knownLyricsTextarea.addEventListener('input', updateActionButtonsState);
clearLyricsBtn.addEventListener('click', () => {
  knownLyricsTextarea.value = '';
  updateActionButtonsState();
});

async function runAnalysis(usePastedLyrics = false) {
  if (!currentFile) return;
  const knownLyrics = usePastedLyrics ? knownLyricsTextarea.value.trim() : '';
  const engine = engineSelect.value;

  analyzeBtn.disabled = true;
  syncPastedBtn.disabled = true;
  showStatus(
    engine === 'groq'
      ? (knownLyrics ? '⚡ Groq Cloud aligning your lyrics (~2s)...' : '⚡ Groq Cloud transcribing with word timestamps (~2s)...')
      : (knownLyrics ? 'Aligning pasted lyrics locally (CPU)...' : 'Running Local Whisper (CPU)...'),
    true
  );

  const formData = new FormData();
  formData.append('media', currentFile);
  formData.append('engine', engine);
  formData.append('language', languageSelect.value);
  formData.append('maxChars', densityRange.value);
  formData.append('vocalBoost', vocalBoostToggle.checked ? 'true' : 'false');

  if (engine === 'groq') {
    formData.append('groqModel', groqModelSelect.value);
    const manualKey = groqApiKeyInput.value.trim();
    if (manualKey) formData.append('groqApiKey', manualKey);
  } else {
    formData.append('model', modelSelect.value);
  }

  if (knownLyrics) {
    formData.append('knownLyrics', knownLyrics);
  }

  try {
    const response = await fetch('/api/transcribe', { method: 'POST', body: formData });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Failed to analyze media.');

    lyricLines = data.lines || [];
    if (data.title && projectTitleInput.value === 'Untitled Project') {
      projectTitleInput.value = data.title;
    }
    selectedLineIndex = lyricLines.length > 0 ? 0 : -1;
    renderedActiveLineIdx = -2;

    refreshAllEditors();
    switchPanel('subtitlesPanel');
    const secLabel = data.elapsedSec ? ` in ${data.elapsedSec}s` : '';
    showStatus(`Done${secLabel} • ${lyricLines.length} lines (${data.mode === 'aligned' ? 'Synced' : 'Auto-Subtitled'})`, false);
  } catch (err) {
    showStatus(`Error: ${err.message}`, false);
  } finally {
    updateActionButtonsState();
  }
}

analyzeBtn.addEventListener('click', () => runAnalysis(false));
syncPastedBtn.addEventListener('click', () => runAnalysis(true));

// Client-side Re-wrap using Chars-per-line slider (Kapwing density control)
rewrapBtn.addEventListener('click', () => {
  if (lyricLines.length === 0) return;
  const maxChars = parseInt(densityRange.value, 10) || 32;
  const allWords = lyricLines.flatMap(l => l.words);
  const newLines = [];
  let cur = [];
  let len = 0;

  for (const w of allWords) {
    const prev = cur[cur.length - 1];
    const gap = prev ? w.start - prev.end : 0;
    if (cur.length > 0 && (len + w.word.length > maxChars || gap > 1.0)) {
      newLines.push({ start: cur[0].start, end: cur[cur.length - 1].end, words: cur });
      cur = [];
      len = 0;
    }
    cur.push(w);
    len += w.word.length + 1;
  }
  if (cur.length > 0) {
    newLines.push({ start: cur[0].start, end: cur[cur.length - 1].end, words: cur });
  }
  lyricLines = newLines;
  renderedActiveLineIdx = -2;
  refreshAllEditors();
  showStatus(`Re-wrapped into ${lyricLines.length} lines (${maxChars} chars max)`, false);
});

clearAllLinesBtn.addEventListener('click', () => {
  lyricLines = [];
  selectedLineIndex = -1;
  renderedActiveLineIdx = -2;
  refreshAllEditors();
});

// ============================================================
// Transcript List Editor (Split, Merge, Edit, Add, Delete)
// ============================================================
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

function splitLine(idx, atTime = null) {
  if (idx < 0 || idx >= lyricLines.length) return;
  const line = lyricLines[idx];
  if (line.words.length < 2) return;

  let splitIdx = Math.ceil(line.words.length / 2);
  if (atTime !== null) {
    const found = line.words.findIndex(w => w.start >= atTime);
    if (found > 0 && found < line.words.length) splitIdx = found;
  }

  const firstWords = line.words.slice(0, splitIdx);
  const secondWords = line.words.slice(splitIdx);
  const lineA = { start: firstWords[0].start, end: firstWords[firstWords.length - 1].end, words: firstWords };
  const lineB = { start: secondWords[0].start, end: secondWords[secondWords.length - 1].end, words: secondWords };

  lyricLines.splice(idx, 1, lineA, lineB);
  selectedLineIndex = idx;
  renderedActiveLineIdx = -2;
  refreshAllEditors();
}

function mergeWithNext(idx) {
  if (idx < 0 || idx >= lyricLines.length - 1) return;
  const a = lyricLines[idx];
  const b = lyricLines[idx + 1];
  const merged = {
    start: a.start,
    end: Math.max(a.end, b.end),
    words: [...a.words, ...b.words]
  };
  lyricLines.splice(idx, 2, merged);
  selectedLineIndex = idx;
  renderedActiveLineIdx = -2;
  refreshAllEditors();
}

function renderVisualEditor() {
  lineCountBadge.textContent = `${lyricLines.length} lines`;
  linesContainer.innerHTML = '';

  if (lyricLines.length === 0) {
    linesContainer.innerHTML = `
      <div class="empty-state">
        <p>No subtitles yet.</p>
        <span>Upload an audio or video file, then click <strong>Auto-Generate Subtitles</strong> or paste lyrics in <strong>Sync Lyrics</strong>.</span>
      </div>`;
    return;
  }

  lyricLines.forEach((line, idx) => {
    const row = document.createElement('div');
    row.className = 'lyric-row' + (idx === selectedLineIndex ? ' selected' : '');
    row.dataset.index = idx;

    const top = document.createElement('div');
    top.className = 'lyric-row-top';

    const timePair = document.createElement('div');
    timePair.className = 'time-pair';

    const startInput = document.createElement('input');
    startInput.type = 'number';
    startInput.step = '0.05';
    startInput.className = 'time-input';
    startInput.value = line.start.toFixed(2);
    startInput.title = 'Start (s)';

    const arrow = document.createElement('span');
    arrow.textContent = '→';

    const endInput = document.createElement('input');
    endInput.type = 'number';
    endInput.step = '0.05';
    endInput.className = 'time-input';
    endInput.value = line.end.toFixed(2);
    endInput.title = 'End (s)';

    timePair.append(startInput, arrow, endInput);

    const actions = document.createElement('div');
    actions.className = 'row-actions';

    const splitBtn = document.createElement('button');
    splitBtn.className = 'row-icon-btn';
    splitBtn.textContent = '✂';
    splitBtn.title = 'Split line';
    splitBtn.addEventListener('click', (e) => { e.stopPropagation(); splitLine(idx); });

    const mergeBtn = document.createElement('button');
    mergeBtn.className = 'row-icon-btn';
    mergeBtn.textContent = '⫴';
    mergeBtn.title = 'Merge with next line';
    mergeBtn.disabled = idx === lyricLines.length - 1;
    mergeBtn.addEventListener('click', (e) => { e.stopPropagation(); mergeWithNext(idx); });

    const delBtn = document.createElement('button');
    delBtn.className = 'row-icon-btn del';
    delBtn.textContent = '×';
    delBtn.title = 'Delete line';
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      lyricLines.splice(idx, 1);
      if (selectedLineIndex >= lyricLines.length) selectedLineIndex = lyricLines.length - 1;
      renderedActiveLineIdx = -2;
      refreshAllEditors();
    });

    actions.append(splitBtn, mergeBtn, delBtn);
    top.append(timePair, actions);

    const textInput = document.createElement('input');
    textInput.type = 'text';
    textInput.className = 'lyric-text-input';
    textInput.value = line.words.map(w => w.word).join(' ');

    row.addEventListener('click', (e) => {
      selectedLineIndex = idx;
      document.querySelectorAll('.lyric-row').forEach(r => r.classList.remove('selected'));
      row.classList.add('selected');
      renderTimelineBlocks();
      if (e.target === row || e.target === top || e.target === timePair) {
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
      renderTimelineBlocks();
    });

    endInput.addEventListener('change', () => {
      line.end = Math.max(line.start + 0.1, parseFloat(endInput.value) || line.start + 1);
      redistributeWordsInLine(line, textInput.value);
      renderedActiveLineIdx = -2;
      syncRawLrcFromLines();
      renderTimelineBlocks();
    });

    textInput.addEventListener('input', () => {
      redistributeWordsInLine(line, textInput.value);
      renderedActiveLineIdx = -2;
      syncRawLrcFromLines();
      renderTimelineBlocks();
    });

    row.append(top, textInput);
    linesContainer.appendChild(row);
  });
}

addLineBtn.addEventListener('click', () => {
  const now = Number((mediaPlayer.currentTime || 0).toFixed(2));
  const newLine = {
    start: now,
    end: Number((now + 2.5).toFixed(2)),
    words: [
      { word: 'New', start: now, end: Number((now + 1.2).toFixed(2)) },
      { word: 'subtitle', start: Number((now + 1.2).toFixed(2)), end: Number((now + 2.5).toFixed(2)) }
    ]
  };
  lyricLines.push(newLine);
  lyricLines.sort((a, b) => a.start - b.start);
  selectedLineIndex = lyricLines.indexOf(newLine);
  renderedActiveLineIdx = -2;
  refreshAllEditors();
});

setLineTimeBtn.addEventListener('click', () => {
  if (selectedLineIndex < 0 || selectedLineIndex >= lyricLines.length) return;
  const line = lyricLines[selectedLineIndex];
  const duration = Math.max(0.5, line.end - line.start);
  const newStart = Number((mediaPlayer.currentTime || 0).toFixed(2));
  const delta = newStart - line.start;
  line.start = newStart;
  line.end = Number((newStart + duration).toFixed(2));
  line.words.forEach(w => {
    w.start = Number(Math.max(0, w.start + delta).toFixed(2));
    w.end = Number(Math.max(w.start + 0.05, w.end + delta).toFixed(2));
  });
  renderedActiveLineIdx = -2;
  refreshAllEditors();
});

splitAtPlayheadBtn.addEventListener('click', () => {
  if (selectedLineIndex < 0) return;
  splitLine(selectedLineIndex, mediaPlayer.currentTime);
});

mergeNextBtn.addEventListener('click', () => {
  if (selectedLineIndex < 0) return;
  mergeWithNext(selectedLineIndex);
});

// ============================================================
// Bottom Multitrack Timeline (Ruler, Waveform & Draggable Blocks)
// ============================================================
function renderTimeline() {
  const pxPerSec = getPxPerSec();
  const totalWidth = Math.max(timelineScroll.clientWidth || 800, Math.ceil(mediaDuration * pxPerSec) + 80);
  timelineContent.style.width = `${totalWidth}px`;

  // Draw Ruler
  timelineRuler.width = totalWidth;
  timelineRuler.height = 26;
  const rctx = timelineRuler.getContext('2d');
  rctx.clearRect(0, 0, totalWidth, 26);
  rctx.fillStyle = '#8f97b0';
  rctx.strokeStyle = '#2a3045';
  rctx.font = '10px ui-monospace, monospace';

  const stepSec = pxPerSec >= 120 ? 1 : pxPerSec >= 60 ? 2 : 5;
  for (let s = 0; s <= mediaDuration + stepSec; s += stepSec) {
    const x = Math.round(s * pxPerSec);
    rctx.beginPath();
    rctx.moveTo(x, 14);
    rctx.lineTo(x, 26);
    rctx.stroke();
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    rctx.fillText(`${mins}:${String(secs).padStart(2, '0')}`, x + 3, 12);
  }

  // Draw Waveform
  waveformCanvas.width = totalWidth;
  waveformCanvas.height = 44;
  const wctx = waveformCanvas.getContext('2d');
  wctx.clearRect(0, 0, totalWidth, 44);

  if (audioPeaks && audioPeaks.length > 0) {
    const usableW = Math.max(1, mediaDuration * pxPerSec);
    const barW = usableW / audioPeaks.length;
    wctx.fillStyle = 'rgba(0, 245, 212, 0.45)';
    for (let i = 0; i < audioPeaks.length; i++) {
      const h = Math.max(2, audioPeaks[i] * 38);
      const x = i * barW;
      const y = (44 - h) / 2;
      wctx.fillRect(x, y, Math.max(1, barW - 0.5), h);
    }
  } else {
    wctx.fillStyle = 'rgba(143, 151, 176, 0.25)';
    wctx.fillRect(0, 21, totalWidth, 2);
  }

  renderTimelineBlocks();
}

function renderTimelineBlocks() {
  const pxPerSec = getPxPerSec();
  subtitleTrack.innerHTML = '';

  lyricLines.forEach((line, idx) => {
    const block = document.createElement('div');
    block.className = 'timeline-block' + (idx === selectedLineIndex ? ' selected' : '');
    const left = Math.max(0, line.start * pxPerSec);
    const width = Math.max(18, (line.end - line.start) * pxPerSec);
    block.style.left = `${left}px`;
    block.style.width = `${width}px`;
    block.textContent = line.words.map(w => w.word).join(' ');
    block.title = `${line.start.toFixed(2)}s – ${line.end.toFixed(2)}s`;

    const leftHandle = document.createElement('div');
    leftHandle.className = 'block-handle left';
    const rightHandle = document.createElement('div');
    rightHandle.className = 'block-handle right';
    block.append(leftHandle, rightHandle);

    let mode = null; // 'move' | 'left' | 'right'
    let startX = 0;
    let origStart = 0;
    let origEnd = 0;

    block.addEventListener('mousedown', (e) => {
      e.stopPropagation();
      selectedLineIndex = idx;
      document.querySelectorAll('.timeline-block').forEach(b => b.classList.remove('selected'));
      block.classList.add('selected');

      if (e.target === leftHandle) mode = 'left';
      else if (e.target === rightHandle) mode = 'right';
      else mode = 'move';

      startX = e.clientX;
      origStart = line.start;
      origEnd = line.end;

      const onMove = (me) => {
        const dxSec = (me.clientX - startX) / getPxPerSec();
        if (mode === 'move') {
          const newStart = Math.max(0, Number((origStart + dxSec).toFixed(2)));
          const delta = newStart - line.start;
          line.start = newStart;
          line.end = Number((newStart + (origEnd - origStart)).toFixed(2));
          line.words.forEach(w => {
            w.start = Number(Math.max(0, w.start + delta).toFixed(2));
            w.end = Number(Math.max(w.start + 0.05, w.end + delta).toFixed(2));
          });
        } else if (mode === 'left') {
          line.start = Math.max(0, Math.min(origEnd - 0.15, Number((origStart + dxSec).toFixed(2))));
          redistributeWordsInLine(line, line.words.map(w => w.word).join(' '));
        } else if (mode === 'right') {
          line.end = Math.max(origStart + 0.15, Number((origEnd + dxSec).toFixed(2)));
          redistributeWordsInLine(line, line.words.map(w => w.word).join(' '));
        }
        block.style.left = `${line.start * getPxPerSec()}px`;
        block.style.width = `${Math.max(18, (line.end - line.start) * getPxPerSec())}px`;
        renderedActiveLineIdx = -2;
      };

      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        renderVisualEditor();
        syncRawLrcFromLines();
      };

      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });

    block.addEventListener('dblclick', () => {
      mediaPlayer.currentTime = Math.max(0, line.start + (parseFloat(offsetInput.value) || 0));
    });

    subtitleTrack.appendChild(block);
  });
}

// Scrub Playhead by clicking/dragging on Ruler
let scrubbingRuler = false;
function seekFromRulerEvent(e) {
  const rect = timelineRuler.getBoundingClientRect();
  const x = Math.max(0, e.clientX - rect.left);
  const t = Math.max(0, Math.min(mediaDuration, x / getPxPerSec()));
  mediaPlayer.currentTime = t;
}

timelineRuler.addEventListener('mousedown', (e) => {
  scrubbingRuler = true;
  seekFromRulerEvent(e);
});
window.addEventListener('mousemove', (e) => { if (scrubbingRuler) seekFromRulerEvent(e); });
window.addEventListener('mouseup', () => { scrubbingRuler = false; });

timelineZoom.addEventListener('input', renderTimeline);
window.addEventListener('resize', renderTimeline);

// ============================================================
// LRC / SRT / VTT / TXT & Burned-In MP4 Export
// ============================================================
function formatLrcTimestamp(seconds) {
  const safeSec = Math.max(0, Number(seconds) || 0);
  const mins = Math.floor(safeSec / 60);
  const secs = Math.floor(safeSec % 60);
  const hundredths = Math.floor((safeSec - Math.floor(safeSec)) * 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

function formatSrtTimestamp(seconds, sep = ',') {
  const s = Math.max(0, Number(seconds) || 0);
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = Math.floor(s % 60);
  const ms = Math.floor((s - Math.floor(s)) * 1000);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}${sep}${String(ms).padStart(3, '0')}`;
}

function parseLrcTimestamp(tag) {
  const match = tag.match(/(\d+):(\d+(?:\.\d+)?)/);
  if (!match) return 0;
  return parseInt(match[1], 10) * 60 + parseFloat(match[2]);
}

function generateLrcString(enhanced = true) {
  const offset = parseFloat(offsetInput.value) || 0;
  const title = projectTitleInput.value.trim() || 'lyrics';
  const header = [`[ti:${title}]`, `[by:LyricFlow Studio]`, ''];

  const body = lyricLines.map(line => {
    const startTag = `[${formatLrcTimestamp(line.start + offset)}]`;
    if (enhanced) {
      const wordsStr = line.words.map(w => `<${formatLrcTimestamp(w.start + offset)}>${w.word}`).join(' ');
      return `${startTag}${wordsStr}`;
    }
    return `${startTag}${line.words.map(w => w.word).join(' ')}`;
  });
  return [...header, ...body].join('\n');
}

function generateSrtString() {
  const offset = parseFloat(offsetInput.value) || 0;
  return lyricLines.map((line, i) => {
    const start = formatSrtTimestamp(line.start + offset, ',');
    const end = formatSrtTimestamp(line.end + offset, ',');
    const text = line.words.map(w => w.word).join(' ');
    return `${i + 1}\n${start} --> ${end}\n${text}\n`;
  }).join('\n');
}

function generateVttString() {
  const offset = parseFloat(offsetInput.value) || 0;
  const blocks = lyricLines.map(line => {
    const start = formatSrtTimestamp(line.start + offset, '.');
    const end = formatSrtTimestamp(line.end + offset, '.');
    const text = line.words.map(w => w.word).join(' ');
    return `${start} --> ${end}\n${text}`;
  });
  return `WEBVTT\n\n${blocks.join('\n\n')}\n`;
}

function generateTxtString() {
  return lyricLines.map(line => line.words.map(w => w.word).join(' ')).join('\n');
}

function syncRawLrcFromLines() {
  rawLrcTextarea.value = generateLrcString(true);
}

function refreshAllEditors() {
  renderVisualEditor();
  syncRawLrcFromLines();
  renderTimeline();
}

applyRawLrcBtn.addEventListener('click', () => {
  const rawLines = rawLrcTextarea.value.split(/\r?\n/);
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
      if (wText) words.push({ word: wText, start: wStart, end: wStart + 0.4 });
    }

    if (words.length > 0) {
      for (let i = 0; i < words.length - 1; i++) {
        words[i].end = Math.max(words[i].start + 0.08, words[i + 1].start);
      }
      parsed.push({ start: lineStart, end: words[words.length - 1].end, words });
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
  refreshAllEditors();
  showStatus(`Applied ${lyricLines.length} lines from Raw .LRC`, false);
});

function downloadTextFile(content, filename) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

openExportBtn.addEventListener('click', () => {
  const hasLines = lyricLines.length > 0;
  exportMp4Btn.disabled = !(currentFile && hasLines);
  downloadEnhancedBtn.disabled = !hasLines;
  downloadStandardBtn.disabled = !hasLines;
  downloadSrtBtn.disabled = !hasLines;
  downloadVttBtn.disabled = !hasLines;
  downloadTxtBtn.disabled = !hasLines;
  exportModal.classList.remove('hidden');
});

closeExportBtn.addEventListener('click', () => exportModal.classList.add('hidden'));
exportModal.addEventListener('click', (e) => { if (e.target === exportModal) exportModal.classList.add('hidden'); });

const safeBaseName = () => (projectTitleInput.value.trim() || 'lyrics').replace(/[^\w\- ]+/g, '_');

downloadEnhancedBtn.addEventListener('click', () => downloadTextFile(generateLrcString(true), `${safeBaseName()}.lrc`));
downloadStandardBtn.addEventListener('click', () => downloadTextFile(generateLrcString(false), `${safeBaseName()}_standard.lrc`));
downloadSrtBtn.addEventListener('click', () => downloadTextFile(generateSrtString(), `${safeBaseName()}.srt`));
downloadVttBtn.addEventListener('click', () => downloadTextFile(generateVttString(), `${safeBaseName()}.vtt`));
downloadTxtBtn.addEventListener('click', () => downloadTextFile(generateTxtString(), `${safeBaseName()}.txt`));

exportMp4Btn.addEventListener('click', async () => {
  if (!currentFile || lyricLines.length === 0) return;
  exportMp4Btn.disabled = true;
  exportModal.classList.add('hidden');
  showStatus('Rendering MP4 with burned-in karaoke captions (FFmpeg)...', true);

  const formData = new FormData();
  formData.append('media', currentFile);
  formData.append('title', safeBaseName());
  formData.append('aspectRatio', currentAspect);
  formData.append('lines', JSON.stringify(lyricLines));
  formData.append('style', JSON.stringify({
    fontFamily: fontFamilySelect.value,
    fontSize: parseInt(fontSizeRange.value, 10),
    bold: boldToggle.checked,
    uppercase: uppercaseToggle.checked,
    baseColor: baseColorInput.value,
    highlightColor: highlightColorInput.value,
    outlineColor: outlineColorInput.value,
    outlineWidth: parseFloat(outlineWidthRange.value),
    bgColor: bgColorInput.value,
    bgOpacity: parseFloat(ccBgOpacityInput.value),
    posY: captionPosY,
    animation: animationSelect.value,
    offset: parseFloat(offsetInput.value) || 0
  }));

  try {
    const res = await fetch('/api/export-video', { method: 'POST', body: formData });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Video render failed.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeBaseName()}_subtitled.mp4`;
    a.click();
    URL.revokeObjectURL(url);
    showStatus('MP4 video exported successfully!', false);
  } catch (err) {
    showStatus(`Export Error: ${err.message}`, false);
  } finally {
    exportMp4Btn.disabled = false;
  }
});

// ============================================================
// 60fps Live Karaoke Preview & Timeline Playhead Loop
// ============================================================
function escapeHtml(str) {
  return str.replace(/[&<>"']/g, m => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

function updateStudioLoop() {
  const rawTime = mediaPlayer.currentTime || 0;
  currentTimeLabel.textContent = formatClock(rawTime);
  timelinePlayhead.style.left = `${rawTime * getPxPerSec()}px`;

  const offset = parseFloat(offsetInput.value) || 0;
  const t = rawTime - offset;

  if (lyricLines.length > 0) {
    let activeIdx = -1;
    for (let i = 0; i < lyricLines.length; i++) {
      const line = lyricLines[i];
      const nextLine = lyricLines[i + 1];
      const lineDisplayEnd = nextLine ? Math.min(line.end + 0.5, nextLine.start) : line.end + 1.5;
      if (t >= line.start - 0.12 && t <= lineDisplayEnd) {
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
          el.classList.add('sung');
        } else if (t <= w.start) {
          pct = 0;
          el.classList.remove('singing', 'sung');
        } else {
          pct = ((t - w.start) / Math.max(0.05, w.end - w.start)) * 100;
          el.classList.add('singing');
          el.classList.remove('sung');
        }
        el.style.setProperty('--fill', `${pct.toFixed(1)}%`);
      });
    }
  }

  requestAnimationFrame(updateStudioLoop);
}

// Initialize
applyPreset('karaoke-sweep');
renderTimeline();
requestAnimationFrame(updateStudioLoop);
