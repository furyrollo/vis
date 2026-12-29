import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { audioPlayer } from '../audio/player';
import { getCachedAssetsSync } from '../core/assets';
import { computeAudioFrameAt, generateSampleAudioFrame } from '../core/fft';
import { render } from '../core/renderer';
import { useProjectStore } from '../store/useProjectStore';
import type { AudioFrame, Layer } from '../types/project';

type DragMode = 'move' | 'resize' | 'rotate';

interface DragState {
  mode: DragMode;
  layerId: string;
  startX: number;
  startY: number;
  origX: number;
  origY: number;
  origW: number;
  origH: number;
  origRot: number;
  startAngle: number;
  startDist: number;
  historyPushed: boolean;
}

export function CanvasViewport() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const idleTimeRef = useRef(0);
  const dragRef = useRef<DragState | null>(null);

  const project = useProjectStore((s) => s.project);
  const selectedLayerId = useProjectStore((s) => s.selectedLayerId);
  const selectLayer = useProjectStore((s) => s.selectLayer);
  const snapEnabled = useProjectStore((s) => s.snapEnabled);
  const updateLayerTransform = useProjectStore((s) => s.updateLayerTransform);
  const pushHistory = useProjectStore((s) => s.pushHistory);

  const [snapGuides, setSnapGuides] = useState<{ x: number | null; y: number | null }>({
    x: null,
    y: null,
  });

  // Live pure render loop using the exact same FFT and render() function as export
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;

      const state = useProjectStore.getState();
      const proj = state.project;
      const canvas = canvasRef.current;

      if (canvas) {
        if (canvas.width !== proj.width || canvas.height !== proj.height) {
          canvas.width = proj.width;
          canvas.height = proj.height;
        }
        const ctx = canvas.getContext('2d', { alpha: true });
        if (ctx) {
          let t = state.currentTime;
          if (state.isPlaying && state.audioBuffer) {
            t = audioPlayer.getCurrentTime();
            // Update store currentTime smoothly (~20fps to avoid excessive React re-renders)
            if (Math.abs(t - state.currentTime) > 0.04) {
              state.setCurrentTime(t);
            }
          } else if (proj.thumbnail.enabled) {
            t = proj.thumbnail.frozenTime;
          } else if (!state.pcmData) {
            idleTimeRef.current += dt;
            t = idleTimeRef.current;
          }

          const primaryViz = proj.layers.find((l) => l.kind === 'visualizer');
          const smoothing =
            primaryViz && primaryViz.kind === 'visualizer' ? primaryViz.audio.smoothing : 0.65;
          const useSample = !state.pcmData || (proj.thumbnail.enabled && proj.thumbnail.useSampleShape);
          const frame: AudioFrame = useSample
            ? generateSampleAudioFrame(t, proj.thumbnail.sampleShape)
            : computeAudioFrameAt(state.pcmData, t, smoothing);

          const needsTrails = proj.layers.some(
            (l) => l.kind === 'visualizer' && l.visible && l.appearance.trails > 0.02,
          );
          const pastFrames: AudioFrame[] = [];
          if (needsTrails) {
            const stepDt = 1 / proj.fps;
            for (let k = 1; k <= 4; k++) {
              const pt = Math.max(0, t - k * stepDt);
              pastFrames.push(
                useSample
                  ? generateSampleAudioFrame(pt, proj.thumbnail.sampleShape)
                  : computeAudioFrameAt(state.pcmData, pt, smoothing),
              );
            }
          }

          const assets = getCachedAssetsSync(proj);
          render(ctx, proj, frame, t, assets, { pastFrames });
        }
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Convert client coordinates into project canvas coordinates
  const clientToCanvas = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = project.width / Math.max(1, rect.width);
    const scaleY = project.height / Math.max(1, rect.height);
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  };

  const selectedLayer: Layer | undefined = project.layers.find((l) => l.id === selectedLayerId);

  const hitTestLayer = (px: number, py: number): Layer | null => {
    for (let i = project.layers.length - 1; i >= 0; i--) {
      const l = project.layers[i];
      if (!l.visible || l.locked) continue;
      const dx = px - l.transform.x;
      const dy = py - l.transform.y;
      const rad = (-l.transform.rotation * Math.PI) / 180;
      const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
      const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
      const hw = Math.max(40, l.transform.width * 0.5);
      const hh = Math.max(30, l.transform.height * 0.5);
      if (Math.abs(lx) <= hw && Math.abs(ly) <= hh) {
        return l;
      }
    }
    return null;
  };

  const beginDrag = (e: ReactPointerEvent, mode: DragMode, layer: Layer) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const pt = clientToCanvas(e.clientX, e.clientY);
    dragRef.current = {
      mode,
      layerId: layer.id,
      startX: pt.x,
      startY: pt.y,
      origX: layer.transform.x,
      origY: layer.transform.y,
      origW: layer.transform.width,
      origH: layer.transform.height,
      origRot: layer.transform.rotation,
      startAngle: Math.atan2(pt.y - layer.transform.y, pt.x - layer.transform.x),
      startDist: Math.max(10, Math.hypot(pt.x - layer.transform.x, pt.y - layer.transform.y)),
      historyPushed: false,
    };
  };

  const onCanvasPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const pt = clientToCanvas(e.clientX, e.clientY);
    const hit = hitTestLayer(pt.x, pt.y);
    if (hit) {
      selectLayer(hit.id);
      beginDrag(e, 'move', hit);
    } else {
      selectLayer(null);
    }
  };

  const onPointerMove = (e: ReactPointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    if (!drag.historyPushed) {
      pushHistory();
      drag.historyPushed = true;
    }
    const pt = clientToCanvas(e.clientX, e.clientY);

    if (drag.mode === 'move') {
      let nx = drag.origX + (pt.x - drag.startX);
      let ny = drag.origY + (pt.y - drag.startY);
      let gx: number | null = null;
      let gy: number | null = null;

      if (snapEnabled) {
        const threshold = Math.max(12, project.width * 0.012);
        const snapXs = [0, project.width * 0.25, project.width * 0.5, project.width * 0.75, project.width];
        const snapYs = [0, project.height * 0.25, project.height * 0.5, project.height * 0.75, project.height];
        for (const sx of snapXs) {
          if (Math.abs(nx - sx) < threshold) {
            nx = sx;
            gx = sx;
            break;
          }
        }
        for (const sy of snapYs) {
          if (Math.abs(ny - sy) < threshold) {
            ny = sy;
            gy = sy;
            break;
          }
        }
      }
      setSnapGuides({ x: gx, y: gy });
      updateLayerTransform(drag.layerId, { x: Math.round(nx), y: Math.round(ny) });
    } else if (drag.mode === 'resize') {
      const dist = Math.max(20, Math.hypot(pt.x - drag.origX, pt.y - drag.origY));
      const scale = Math.max(0.15, Math.min(4, dist / drag.startDist));
      updateLayerTransform(drag.layerId, {
        width: Math.max(40, Math.round(drag.origW * scale)),
        height: Math.max(24, Math.round(drag.origH * scale)),
      });
    } else if (drag.mode === 'rotate') {
      const angle = Math.atan2(pt.y - drag.origY, pt.x - drag.origX);
      let deg = drag.origRot + ((angle - drag.startAngle) * 180) / Math.PI;
      if (snapEnabled) {
        const snapped = Math.round(deg / 15) * 15;
        if (Math.abs(deg - snapped) < 4) deg = snapped;
      }
      updateLayerTransform(drag.layerId, { rotation: Math.round(deg) });
    }
  };

  const onPointerUp = () => {
    dragRef.current = null;
    setSnapGuides({ x: null, y: null });
  };

  const aspectRatio = `${project.width} / ${project.height}`;

  return (
    <main
      className="viewport"
      ref={containerRef}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <div className="canvas-stage" style={{ aspectRatio }}>
        <div
          className={`canvas-frame ${project.background.type === 'transparent' ? 'is-checkerboard' : ''}`}
          style={{ aspectRatio }}
        >
          <canvas
            ref={canvasRef}
            className="preview-canvas"
            onPointerDown={onCanvasPointerDown}
          />

          {/* Snap guide lines */}
          {snapGuides.x !== null && (
            <div
              className="snap-guide-v"
              style={{ left: `${(snapGuides.x / project.width) * 100}%` }}
            />
          )}
          {snapGuides.y !== null && (
            <div
              className="snap-guide-h"
              style={{ top: `${(snapGuides.y / project.height) * 100}%` }}
            />
          )}

          {/* Selection gizmo (percentage-based so it always scales with canvas) */}
          {selectedLayer && selectedLayer.visible && !selectedLayer.locked && (
            <div
              className="gizmo-box"
              style={{
                left: `${(selectedLayer.transform.x / project.width) * 100}%`,
                top: `${(selectedLayer.transform.y / project.height) * 100}%`,
                width: `${(selectedLayer.transform.width / project.width) * 100}%`,
                height: `${(selectedLayer.transform.height / project.height) * 100}%`,
                transform: `translate(-50%, -50%) rotate(${selectedLayer.transform.rotation}deg)`,
              }}
              onPointerDown={(e) => beginDrag(e, 'move', selectedLayer)}
            >
              <div
                className="gizmo-handle gizmo-rotate"
                title="Drag to rotate"
                onPointerDown={(e) => beginDrag(e, 'rotate', selectedLayer)}
              />
              <div
                className="gizmo-handle gizmo-resize"
                title="Drag to resize"
                onPointerDown={(e) => beginDrag(e, 'resize', selectedLayer)}
              />
            </div>
          )}
        </div>

        <div className="canvas-badge">
          {project.width} × {project.height} · {project.fps}fps
          {project.thumbnail.enabled && ' · Thumbnail Mode'}
          {project.background.type === 'transparent' && ' · Alpha'}
        </div>
      </div>
    </main>
  );
}
