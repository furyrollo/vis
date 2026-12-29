# WaveForge — Browser-Only Audio Visualizer Maker

Free, open, zero-backend audio visualizer studio running 100% locally in your browser. No accounts, no paid APIs, no ads, no watermarks — your audio and image files never leave your device.

## Features

- **Audio**: Upload MP3, WAV, M4A, or OGG with play, pause, seek, waveform scrubber, volume, and export trim range.
- **8 Modular Visualizer Styles**: Bars, Mirrored Bars, Line, Filled Wave, Circular Bars, Circular Line, Dots (LED Matrix / Floating Beads / Ring), and Seeded Particles (Radial / Rising / Starfield).
- **Schema-Driven Controls**: Every style declares its own settings schema; the control panel is generated dynamically with basic settings first and advanced settings collapsed.
- **Exact Preview/Export Parity**: Both preview and export compute FFT frames from the decoded audio buffer at exact timestamps using a pure radix-2 Cooley-Tukey FFT (`src/core/fft.ts`) and a single pure renderer `render(ctx, project, audioFrame, time, assets, options)` (`src/core/renderer.ts`).
- **Deterministic Randomness**: Seeded Mulberry32 PRNG (`src/core/random.ts`) guarantees repeatable particles across preview, seek, and export.
- **Rich Appearance**: Solid color, multi-stop linear/radial gradients with angle control, per-frequency palettes, opacity, glow, shadow, deterministic trails, X/Y mirroring, and blend modes.
- **Audio Response**: Sensitivity, causal smoothing, min/max frequency range, and bass pulse.
- **Canvas Layout**: Drag, resize, and rotate layers directly on the canvas with snap guides and exact numeric inputs. Supports multiple visualizer, text, and image/logo layers.
- **Backgrounds**: Transparent (checkerboard preview), solid color, gradient, or image (cover/contain, blur, darken, zoom on beat).
- **Text & Images**: Song title, artist, custom text, and logo/image layers with font upload (`.ttf`/`.otf`/`.woff`/`.woff2`), outline, shadow, letter spacing, and bass pulse.
- **Sizes**: 1920×1080, 1080×1920, 1080×1080, 1280×720, or custom.
- **YouTube Thumbnail Mode**: Upload a thumbnail, place visualizers and text over it, freeze an audio moment (or use a generated sample shape), preview live file size, and export 1280×720 PNG/JPG (with quality slider) or video.
- **Presets & History**: 14 built-in presets, save/load local presets, JSON import/export, localStorage autosave, and Undo/Redo (`Ctrl+Z` / `Ctrl+Y`).

## Export Formats (Web Worker + Mediabunny)

All encoding runs inside a Web Worker (`src/export/exportWorker.ts`) with progress and cancel support:

- **MP4 (H.264 + AAC)** at 30 or 60 fps
- **Transparent WebM (VP9 with `alpha: "keep"`)** with real alpha verification readout
- **Transparent PNG Sequence + WAV** streamed directly to a local folder (File System Access API, zero RAM buildup) or streamed into a ZIP via `fflate`
- **Green / Blue Screen MP4** chroma-key fallback
- **Transparent PNG Still** at the current timestamp

Codec support is probed via Mediabunny's `canEncodeVideo` / `canEncodeAudio`. Unavailable codecs are clearly explained with fallbacks.

## Browser Support

- **Latest Chrome / Edge**: Full support (H.264 MP4, AAC, VP9 Alpha WebM, folder streaming for PNG sequences).
- **Firefox / Safari / older browsers**: Clear codec warnings and fallbacks (PNG sequence + WAV via ZIP and PNG/JPG stills remain available).

## Development

```bash
npm install
npm run dev
npm test
npm run build
```

## Static Deployment

WaveForge builds to a pure static bundle in `dist/` (`base: './'` in `vite.config.ts`).

### GitHub Pages
1. Run `npm run build`
2. Publish the `dist/` directory via GitHub Actions (`actions/upload-pages-artifact` + `actions/deploy-pages`) or push `dist/` to a `gh-pages` branch.

### Netlify
- Build command: `npm run build`
- Publish directory: `dist`

### Cloudflare Pages
- Build command: `npm run build`
- Build output directory: `dist`

No server, environment variables, or backend configuration is required.
