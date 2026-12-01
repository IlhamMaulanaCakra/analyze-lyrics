# LyricFlow Studio (Kapwing-Style Local Auto-Subtitle & Karaoke Editor)

A local Node.js web studio modeled after Kapwing's subtitle and lyric-video editor. Turn audio or video into word-timed captions, style them with dynamic karaoke animations, edit on a visual waveform timeline, and export burned-in MP4 videos or `.lrc` / `.srt` / `.vtt` / `.txt` files — 100% locally.

## Features
- **AI Auto-Subtitles & Forced Lyrics Sync**: Powered by Whisper (`_timestamped` ONNX models via `@huggingface/transformers`) with word-level timestamps and Needleman-Wunsch alignment for pasted lyrics.
- **Kapwing-Style 3-Panel Studio + Multitrack Timeline**:
  - Aspect ratio switcher (`16:9`, `9:16`, `1:1`, `4:5`) and TikTok/Reels/Shorts safe-zone guides.
  - Draggable on-canvas captions.
  - Interactive bottom timeline with real Web Audio waveform, scrubbing ruler, and draggable/resizable subtitle blocks.
  - Line-by-line transcript editor with **Split**, **Merge**, **Re-wrap density**, and **Snap to Playhead**.
- **Presets & Word-by-Word Animations**: Karaoke Sweep, Hormozi Pop, TikTok Highlight Box, Neon Glow, Netflix CC, Minimalist, and Typewriter Reveal.
- **Multi-Format Export**: Burned-in `.mp4` (via local FFmpeg + ASS karaoke), Enhanced Karaoke `.lrc`, Standard `.lrc`, `.srt`, `.vtt`, and `.txt`.

## Prerequisites
1. **Node.js** (v18+)
2. **FFmpeg** (and `ffprobe`) on your system `PATH`

## Setup & Run
```bash
npm install
npm start
```
*(On Windows PowerShell if `npm` script execution is restricted, run `npm.cmd install` and `node server.js`.)*

Open **http://localhost:3000** in your browser.
