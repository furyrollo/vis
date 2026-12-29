import { useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, Image as ImageIcon, RefreshCw, Upload } from 'lucide-react';
import { STYLES, getStyle } from '../styles';
import { useProjectStore } from '../store/useProjectStore';
import { fileToDataUrl, loadCustomFont } from '../core/assets';
import { SchemaField } from './SchemaField';
import { ThumbnailPanel } from './ThumbnailPanel';
import type {
  BlendMode,
  ColorMode,
  FrequencyPalette,
  GradientConfig,
  ImageLayer,
  TextLayer,
  VisualizerLayer,
  VisualizerStyleId,
} from '../types/project';

const BLEND_MODES: BlendMode[] = [
  'source-over',
  'lighter',
  'screen',
  'multiply',
  'overlay',
  'hard-light',
  'soft-light',
  'color-dodge',
];

const FREQ_PALETTES: Array<{ value: FrequencyPalette; label: string }> = [
  { value: 'neon', label: 'Neon' },
  { value: 'rainbow', label: 'Rainbow' },
  { value: 'sunset', label: 'Sunset' },
  { value: 'ocean', label: 'Ocean' },
  { value: 'fire', label: 'Fire' },
  { value: 'cyberpunk', label: 'Cyberpunk' },
  { value: 'mint', label: 'Mint' },
];

const BASE_FONTS = [
  'Inter',
  'system-ui',
  'Arial Black',
  'Georgia',
  'Trebuchet MS',
  'Courier New',
  'Impact',
];

function Section({
  title,
  defaultOpen = true,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="ctrl-section">
      <button className="ctrl-section-header" onClick={() => setOpen((o) => !o)} type="button">
        <span>{title}</span>
        {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
      </button>
      {open && <div className="ctrl-section-body">{children}</div>}
    </section>
  );
}

function GradientEditor({
  gradient,
  onChange,
}: {
  gradient: GradientConfig;
  onChange: (next: GradientConfig) => void;
}) {
  const updateStop = (idx: number, patch: Partial<{ offset: number; color: string }>) => {
    const stops = gradient.stops.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    onChange({ ...gradient, stops });
  };
  const addStop = () => {
    onChange({
      ...gradient,
      stops: [...gradient.stops, { offset: 0.5, color: '#a855f7' }].sort(
        (a, b) => a.offset - b.offset,
      ),
    });
  };
  const removeStop = (idx: number) => {
    if (gradient.stops.length <= 2) return;
    onChange({ ...gradient, stops: gradient.stops.filter((_, i) => i !== idx) });
  };

  return (
    <div className="gradient-editor">
      <div className="field-row">
        <span className="field-label">Type</span>
        <select
          className="select-input compact"
          value={gradient.type}
          onChange={(e) => onChange({ ...gradient, type: e.target.value as 'linear' | 'radial' })}
        >
          <option value="linear">Linear</option>
          <option value="radial">Radial</option>
        </select>
      </div>
      {gradient.type === 'linear' && (
        <div className="field-stack">
          <div className="field-header">
            <span className="field-label">Angle</span>
            <span className="field-value mono">{Math.round(gradient.angle)}°</span>
          </div>
          <input
            type="range"
            min={0}
            max={360}
            step={1}
            value={gradient.angle}
            onChange={(e) => onChange({ ...gradient, angle: Number(e.target.value) })}
          />
        </div>
      )}
      <div className="stops-list">
        {gradient.stops.map((stop, idx) => (
          <div key={idx} className="stop-row">
            <input
              type="color"
              value={stop.color}
              onChange={(e) => updateStop(idx, { color: e.target.value })}
            />
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={stop.offset}
              onChange={(e) => updateStop(idx, { offset: Number(e.target.value) })}
            />
            <span className="mono tiny">{Math.round(stop.offset * 100)}%</span>
            {gradient.stops.length > 2 && (
              <button className="icon-btn danger" onClick={() => removeStop(idx)} title="Remove stop">
                ×
              </button>
            )}
          </div>
        ))}
        <button className="btn btn-ghost btn-xs" onClick={addStop} type="button">
          + Add Color Stop
        </button>
      </div>
    </div>
  );
}

export function ControlPanel() {
  const project = useProjectStore((s) => s.project);
  const selectedLayerId = useProjectStore((s) => s.selectedLayerId);
  const updateLayer = useProjectStore((s) => s.updateLayer);
  const updateLayerTransform = useProjectStore((s) => s.updateLayerTransform);
  const updateVisualizerStyle = useProjectStore((s) => s.updateVisualizerStyle);
  const updateVisualizerAppearance = useProjectStore((s) => s.updateVisualizerAppearance);
  const updateVisualizerAudio = useProjectStore((s) => s.updateVisualizerAudio);
  const updateVisualizerParam = useProjectStore((s) => s.updateVisualizerParam);
  const updateBackground = useProjectStore((s) => s.updateBackground);
  const addCustomFont = useProjectStore((s) => s.addCustomFont);
  const showToast = useProjectStore((s) => s.showToast);

  const [panelTab, setPanelTab] = useState<'layer' | 'background' | 'thumbnail'>('layer');

  const layer = project.layers.find((l) => l.id === selectedLayerId);

  const handleFontUpload = async (file: File) => {
    try {
      const dataUrl = await fileToDataUrl(file);
      const family = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9 _-]/g, '').trim() || 'CustomFont';
      const ok = await loadCustomFont({ family, dataUrl });
      if (!ok) {
        showToast('Could not parse font file (try TTF, OTF, or WOFF2)');
        return;
      }
      addCustomFont({ family, dataUrl });
      if (layer && layer.kind === 'text') {
        updateLayer<TextLayer>(layer.id, (l) => ({ ...l, fontFamily: family }), true);
      }
      showToast(`Loaded font "${family}"`);
    } catch {
      showToast('Failed to read font file');
    }
  };

  const handleBgImageUpload = async (file: File) => {
    try {
      const dataUrl = await fileToDataUrl(file);
      updateBackground({ type: 'image', imageSrc: dataUrl });
      showToast('Background image loaded');
    } catch {
      showToast('Could not load background image');
    }
  };

  const handleLayerImageUpload = async (layerId: string, file: File) => {
    try {
      const dataUrl = await fileToDataUrl(file);
      updateLayer<ImageLayer>(layerId, (l) => ({ ...l, src: dataUrl }), true);
    } catch {
      showToast('Could not load image');
    }
  };

  const allFonts = [...BASE_FONTS, ...project.customFonts.map((f) => f.family)];

  return (
    <aside className="panel panel-right">
      <div className="panel-tabs">
        <button
          className={panelTab === 'layer' ? 'is-active' : ''}
          onClick={() => setPanelTab('layer')}
        >
          Layer
        </button>
        <button
          className={panelTab === 'background' ? 'is-active' : ''}
          onClick={() => setPanelTab('background')}
        >
          Background
        </button>
        <button
          className={panelTab === 'thumbnail' ? 'is-active' : ''}
          onClick={() => setPanelTab('thumbnail')}
        >
          Thumbnail
        </button>
      </div>

      <div className="panel-scroll">
        {panelTab === 'thumbnail' && <ThumbnailPanel />}

        {panelTab === 'background' && (
          <div className="ctrl-group">
            <Section title="Background Fill" defaultOpen>
              <div className="field-stack">
                <span className="field-label">Mode</span>
                <select
                  className="select-input"
                  value={project.background.type}
                  onChange={(e) =>
                    updateBackground({
                      type: e.target.value as 'transparent' | 'color' | 'gradient' | 'image',
                    })
                  }
                >
                  <option value="transparent">Transparent (Alpha)</option>
                  <option value="color">Solid Color</option>
                  <option value="gradient">Gradient</option>
                  <option value="image">Image</option>
                </select>
              </div>

              {project.background.type === 'transparent' && (
                <div className="info-banner">
                  Checkerboard indicates real transparent pixels. Export as <strong>WebM (VP9 Alpha)</strong>, <strong>PNG Sequence + WAV</strong>, or <strong>Transparent PNG</strong> to preserve alpha.
                </div>
              )}

              {project.background.type === 'color' && (
                <label className="field-row">
                  <span className="field-label">Color</span>
                  <div className="color-input-wrap">
                    <input
                      type="color"
                      value={project.background.color}
                      onChange={(e) => updateBackground({ color: e.target.value })}
                    />
                    <input
                      type="text"
                      className="text-input compact mono"
                      value={project.background.color}
                      onChange={(e) => updateBackground({ color: e.target.value })}
                    />
                  </div>
                </label>
              )}

              {project.background.type === 'gradient' && (
                <GradientEditor
                  gradient={project.background.gradient}
                  onChange={(g) => updateBackground({ gradient: g })}
                />
              )}

              {project.background.type === 'image' && (
                <>
                  <label className="btn btn-secondary btn-sm full-width" style={{ cursor: 'pointer' }}>
                    <ImageIcon size={14} /> Upload Background Image
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleBgImageUpload(f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <div className="field-row">
                    <span className="field-label">Fit</span>
                    <select
                      className="select-input compact"
                      value={project.background.imageFit}
                      onChange={(e) =>
                        updateBackground({ imageFit: e.target.value as 'cover' | 'contain' })
                      }
                    >
                      <option value="cover">Fill (Cover)</option>
                      <option value="contain">Fit (Contain)</option>
                    </select>
                  </div>
                  <div className="field-stack">
                    <div className="field-header">
                      <span className="field-label">Blur</span>
                      <span className="field-value mono">{project.background.blur}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={40}
                      step={1}
                      value={project.background.blur}
                      onChange={(e) => updateBackground({ blur: Number(e.target.value) })}
                    />
                  </div>
                  <div className="field-stack">
                    <div className="field-header">
                      <span className="field-label">Darken</span>
                      <span className="field-value mono">
                        {Math.round(project.background.darken * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={0.95}
                      step={0.02}
                      value={project.background.darken}
                      onChange={(e) => updateBackground({ darken: Number(e.target.value) })}
                    />
                  </div>
                  <div className="field-stack">
                    <div className="field-header">
                      <span className="field-label">Zoom on Beat</span>
                      <span className="field-value mono">
                        {Math.round(project.background.zoomOnBeat * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={0.25}
                      step={0.01}
                      value={project.background.zoomOnBeat}
                      onChange={(e) => updateBackground({ zoomOnBeat: Number(e.target.value) })}
                    />
                  </div>
                </>
              )}
            </Section>
          </div>
        )}

        {panelTab === 'layer' && !layer && (
          <div className="empty-state">Select a layer on the canvas or in the Layers panel to edit its settings.</div>
        )}

        {panelTab === 'layer' && layer && (
          <div className="ctrl-group">
            {/* Layer Name & Opacity */}
            <div className="ctrl-top">
              <input
                className="text-input"
                value={layer.name}
                onChange={(e) =>
                  updateLayer(layer.id, (l) => ({ ...l, name: e.target.value }), false)
                }
              />
            </div>

            {/* Visualizer Layer Controls */}
            {layer.kind === 'visualizer' && (() => {
              const vLayer = layer as VisualizerLayer;
              const style = getStyle(vLayer.styleId);
              const basicSettings = style.settings.filter((s) => s.group === 'basic');
              const advancedSettings = style.settings.filter((s) => s.group === 'advanced');

              return (
                <>
                  <Section title="Visualizer Style" defaultOpen>
                    <select
                      className="select-input"
                      value={vLayer.styleId}
                      onChange={(e) =>
                        updateVisualizerStyle(vLayer.id, e.target.value as VisualizerStyleId)
                      }
                    >
                      {STYLES.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.name}
                        </option>
                      ))}
                    </select>
                    <p className="field-hint">{style.description}</p>

                    {basicSettings.map((desc) => (
                      <SchemaField
                        key={desc.key}
                        descriptor={desc}
                        value={(vLayer.params[desc.key] as number | string | boolean) ?? desc.defaultValue}
                        onChange={(val) => updateVisualizerParam(vLayer.id, desc.key, val)}
                      />
                    ))}

                    {vLayer.styleId === 'particles' && (
                      <div className="field-row">
                        <span className="field-label">Seed #{vLayer.seed}</span>
                        <button
                          className="btn btn-ghost btn-xs"
                          onClick={() =>
                            updateLayer<VisualizerLayer>(
                              vLayer.id,
                              (l) => ({ ...l, seed: Math.floor(Math.random() * 100000) + 1 }),
                              true,
                            )
                          }
                        >
                          <RefreshCw size={12} /> Reseed
                        </button>
                      </div>
                    )}
                  </Section>

                  <Section title="Appearance" defaultOpen>
                    <div className="field-row">
                      <span className="field-label">Color Mode</span>
                      <select
                        className="select-input compact"
                        value={vLayer.appearance.colorMode}
                        onChange={(e) =>
                          updateVisualizerAppearance(vLayer.id, {
                            colorMode: e.target.value as ColorMode,
                          })
                        }
                      >
                        <option value="solid">Solid Color</option>
                        <option value="gradient">Gradient</option>
                        <option value="frequency">Per-Frequency</option>
                      </select>
                    </div>

                    {vLayer.appearance.colorMode === 'solid' && (
                      <label className="field-row">
                        <span className="field-label">Color</span>
                        <div className="color-input-wrap">
                          <input
                            type="color"
                            value={vLayer.appearance.color}
                            onChange={(e) =>
                              updateVisualizerAppearance(vLayer.id, { color: e.target.value })
                            }
                          />
                          <input
                            type="text"
                            className="text-input compact mono"
                            value={vLayer.appearance.color}
                            onChange={(e) =>
                              updateVisualizerAppearance(vLayer.id, { color: e.target.value })
                            }
                          />
                        </div>
                      </label>
                    )}

                    {vLayer.appearance.colorMode === 'gradient' && (
                      <GradientEditor
                        gradient={vLayer.appearance.gradient}
                        onChange={(gradient) => updateVisualizerAppearance(vLayer.id, { gradient })}
                      />
                    )}

                    {vLayer.appearance.colorMode === 'frequency' && (
                      <div className="field-row">
                        <span className="field-label">Palette</span>
                        <select
                          className="select-input compact"
                          value={vLayer.appearance.frequencyPalette}
                          onChange={(e) =>
                            updateVisualizerAppearance(vLayer.id, {
                              frequencyPalette: e.target.value as FrequencyPalette,
                            })
                          }
                        >
                          {FREQ_PALETTES.map((p) => (
                            <option key={p.value} value={p.value}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="field-stack">
                      <div className="field-header">
                        <span className="field-label">Opacity</span>
                        <span className="field-value mono">
                          {Math.round(vLayer.appearance.opacity * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.05}
                        max={1}
                        step={0.02}
                        value={vLayer.appearance.opacity}
                        onChange={(e) =>
                          updateVisualizerAppearance(vLayer.id, { opacity: Number(e.target.value) })
                        }
                      />
                    </div>

                    <div className="field-stack">
                      <div className="field-header">
                        <span className="field-label">Glow</span>
                        <span className="field-value mono">{vLayer.appearance.glow}px</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={60}
                        step={1}
                        value={vLayer.appearance.glow}
                        onChange={(e) =>
                          updateVisualizerAppearance(vLayer.id, { glow: Number(e.target.value) })
                        }
                      />
                    </div>

                    {vLayer.appearance.glow > 0 && (
                      <label className="field-row">
                        <span className="field-label">Glow Color</span>
                        <input
                          type="color"
                          value={vLayer.appearance.glowColor}
                          onChange={(e) =>
                            updateVisualizerAppearance(vLayer.id, { glowColor: e.target.value })
                          }
                        />
                      </label>
                    )}
                  </Section>

                  <Section title="Audio Response" defaultOpen>
                    <div className="field-stack">
                      <div className="field-header">
                        <span className="field-label">Sensitivity</span>
                        <span className="field-value mono">
                          {vLayer.audio.sensitivity.toFixed(2)}×
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.2}
                        max={3.5}
                        step={0.05}
                        value={vLayer.audio.sensitivity}
                        onChange={(e) =>
                          updateVisualizerAudio(vLayer.id, { sensitivity: Number(e.target.value) })
                        }
                      />
                    </div>

                    <div className="field-stack">
                      <div className="field-header">
                        <span className="field-label">Smoothing</span>
                        <span className="field-value mono">
                          {Math.round(vLayer.audio.smoothing * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={0.95}
                        step={0.02}
                        value={vLayer.audio.smoothing}
                        onChange={(e) =>
                          updateVisualizerAudio(vLayer.id, { smoothing: Number(e.target.value) })
                        }
                      />
                    </div>

                    <div className="field-stack">
                      <div className="field-header">
                        <span className="field-label">Bass Pulse</span>
                        <span className="field-value mono">
                          {Math.round(vLayer.audio.bassPulse * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={vLayer.audio.bassPulse}
                        onChange={(e) =>
                          updateVisualizerAudio(vLayer.id, { bassPulse: Number(e.target.value) })
                        }
                      />
                    </div>
                  </Section>

                  <Section title="Advanced Settings" defaultOpen={false}>
                    {advancedSettings.map((desc) => (
                      <SchemaField
                        key={desc.key}
                        descriptor={desc}
                        value={(vLayer.params[desc.key] as number | string | boolean) ?? desc.defaultValue}
                        onChange={(val) => updateVisualizerParam(vLayer.id, desc.key, val)}
                      />
                    ))}

                    <div className="field-grid-2">
                      <label className="field-stack">
                        <span className="field-label">Min Freq (Hz)</span>
                        <input
                          type="number"
                          className="number-input"
                          min={20}
                          max={4000}
                          value={vLayer.audio.minFreq}
                          onChange={(e) =>
                            updateVisualizerAudio(vLayer.id, { minFreq: Number(e.target.value) || 20 })
                          }
                        />
                      </label>
                      <label className="field-stack">
                        <span className="field-label">Max Freq (Hz)</span>
                        <input
                          type="number"
                          className="number-input"
                          min={200}
                          max={20000}
                          value={vLayer.audio.maxFreq}
                          onChange={(e) =>
                            updateVisualizerAudio(vLayer.id, { maxFreq: Number(e.target.value) || 14000 })
                          }
                        />
                      </label>
                    </div>

                    <div className="field-stack">
                      <div className="field-header">
                        <span className="field-label">Trails</span>
                        <span className="field-value mono">
                          {Math.round(vLayer.appearance.trails * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={0.95}
                        step={0.05}
                        value={vLayer.appearance.trails}
                        onChange={(e) =>
                          updateVisualizerAppearance(vLayer.id, { trails: Number(e.target.value) })
                        }
                      />
                    </div>

                    <div className="field-row">
                      <span className="field-label">Blend Mode</span>
                      <select
                        className="select-input compact"
                        value={vLayer.appearance.blendMode}
                        onChange={(e) =>
                          updateVisualizerAppearance(vLayer.id, {
                            blendMode: e.target.value as BlendMode,
                          })
                        }
                      >
                        {BLEND_MODES.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="field-grid-2">
                      <label className="field-row field-toggle">
                        <span className="field-label">Mirror X</span>
                        <input
                          type="checkbox"
                          checked={vLayer.appearance.mirrorX}
                          onChange={(e) =>
                            updateVisualizerAppearance(vLayer.id, { mirrorX: e.target.checked })
                          }
                        />
                      </label>
                      <label className="field-row field-toggle">
                        <span className="field-label">Mirror Y</span>
                        <input
                          type="checkbox"
                          checked={vLayer.appearance.mirrorY}
                          onChange={(e) =>
                            updateVisualizerAppearance(vLayer.id, { mirrorY: e.target.checked })
                          }
                        />
                      </label>
                    </div>

                    <div className="field-stack">
                      <div className="field-header">
                        <span className="field-label">Shadow Blur</span>
                        <span className="field-value mono">{vLayer.appearance.shadowBlur}px</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={50}
                        step={1}
                        value={vLayer.appearance.shadowBlur}
                        onChange={(e) =>
                          updateVisualizerAppearance(vLayer.id, {
                            shadowBlur: Number(e.target.value),
                          })
                        }
                      />
                    </div>
                  </Section>
                </>
              );
            })()}

            {/* Text Layer Controls */}
            {layer.kind === 'text' && (() => {
              const tLayer = layer as TextLayer;
              return (
                <>
                  <Section title="Text Content" defaultOpen>
                    <textarea
                      className="text-area"
                      rows={2}
                      value={tLayer.text}
                      onChange={(e) =>
                        updateLayer<TextLayer>(tLayer.id, (l) => ({ ...l, text: e.target.value }), false)
                      }
                    />
                    <div className="field-row">
                      <span className="field-label">Font</span>
                      <select
                        className="select-input compact"
                        value={tLayer.fontFamily}
                        onChange={(e) =>
                          updateLayer<TextLayer>(
                            tLayer.id,
                            (l) => ({ ...l, fontFamily: e.target.value }),
                            true,
                          )
                        }
                      >
                        {allFonts.map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                    </div>
                    <label className="btn btn-secondary btn-xs full-width" style={{ cursor: 'pointer' }}>
                      <Upload size={13} /> Upload Font (.ttf/.otf/.woff2)
                      <input
                        type="file"
                        accept=".ttf,.otf,.woff,.woff2"
                        hidden
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleFontUpload(f);
                          e.target.value = '';
                        }}
                      />
                    </label>

                    <div className="field-grid-2">
                      <label className="field-stack">
                        <span className="field-label">Size</span>
                        <input
                          type="number"
                          className="number-input"
                          min={10}
                          max={300}
                          value={tLayer.fontSize}
                          onChange={(e) =>
                            updateLayer<TextLayer>(
                              tLayer.id,
                              (l) => ({ ...l, fontSize: Number(e.target.value) || 40 }),
                              false,
                            )
                          }
                        />
                      </label>
                      <label className="field-stack">
                        <span className="field-label">Weight</span>
                        <select
                          className="select-input"
                          value={tLayer.fontWeight}
                          onChange={(e) =>
                            updateLayer<TextLayer>(
                              tLayer.id,
                              (l) => ({ ...l, fontWeight: e.target.value as TextLayer['fontWeight'] }),
                              false,
                            )
                          }
                        >
                          <option value="400">Regular</option>
                          <option value="600">SemiBold</option>
                          <option value="700">Bold</option>
                          <option value="800">ExtraBold</option>
                          <option value="900">Black</option>
                        </select>
                      </label>
                    </div>

                    <label className="field-row">
                      <span className="field-label">Color</span>
                      <input
                        type="color"
                        value={tLayer.color}
                        onChange={(e) =>
                          updateLayer<TextLayer>(tLayer.id, (l) => ({ ...l, color: e.target.value }), false)
                        }
                      />
                    </label>
                  </Section>

                  <Section title="Outline, Shadow & Motion" defaultOpen={false}>
                    <div className="field-stack">
                      <div className="field-header">
                        <span className="field-label">Outline Width</span>
                        <span className="field-value mono">{tLayer.outlineWidth}px</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={16}
                        step={0.5}
                        value={tLayer.outlineWidth}
                        onChange={(e) =>
                          updateLayer<TextLayer>(
                            tLayer.id,
                            (l) => ({ ...l, outlineWidth: Number(e.target.value) }),
                            false,
                          )
                        }
                      />
                    </div>
                    <label className="field-row">
                      <span className="field-label">Outline Color</span>
                      <input
                        type="color"
                        value={tLayer.outlineColor}
                        onChange={(e) =>
                          updateLayer<TextLayer>(
                            tLayer.id,
                            (l) => ({ ...l, outlineColor: e.target.value }),
                            false,
                          )
                        }
                      />
                    </label>
                    <div className="field-stack">
                      <div className="field-header">
                        <span className="field-label">Shadow Blur</span>
                        <span className="field-value mono">{tLayer.shadowBlur}px</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={50}
                        step={1}
                        value={tLayer.shadowBlur}
                        onChange={(e) =>
                          updateLayer<TextLayer>(
                            tLayer.id,
                            (l) => ({ ...l, shadowBlur: Number(e.target.value) }),
                            false,
                          )
                        }
                      />
                    </div>
                    <div className="field-stack">
                      <div className="field-header">
                        <span className="field-label">Letter Spacing</span>
                        <span className="field-value mono">{tLayer.letterSpacing}px</span>
                      </div>
                      <input
                        type="range"
                        min={-8}
                        max={30}
                        step={0.5}
                        value={tLayer.letterSpacing}
                        onChange={(e) =>
                          updateLayer<TextLayer>(
                            tLayer.id,
                            (l) => ({ ...l, letterSpacing: Number(e.target.value) }),
                            false,
                          )
                        }
                      />
                    </div>
                    <div className="field-stack">
                      <div className="field-header">
                        <span className="field-label">Bass Pulse</span>
                        <span className="field-value mono">{Math.round(tLayer.bassPulse * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={tLayer.bassPulse}
                        onChange={(e) =>
                          updateLayer<TextLayer>(
                            tLayer.id,
                            (l) => ({ ...l, bassPulse: Number(e.target.value) }),
                            false,
                          )
                        }
                      />
                    </div>
                  </Section>
                </>
              );
            })()}

            {/* Image Layer Controls */}
            {layer.kind === 'image' && (() => {
              const iLayer = layer as ImageLayer;
              return (
                <Section title="Image / Logo" defaultOpen>
                  <label className="btn btn-secondary btn-sm full-width" style={{ cursor: 'pointer' }}>
                    <Upload size={14} /> {iLayer.src ? 'Replace Image' : 'Upload Image'}
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleLayerImageUpload(iLayer.id, f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <div className="field-row">
                    <span className="field-label">Fit</span>
                    <select
                      className="select-input compact"
                      value={iLayer.fit}
                      onChange={(e) =>
                        updateLayer<ImageLayer>(
                          iLayer.id,
                          (l) => ({ ...l, fit: e.target.value as 'contain' | 'cover' }),
                          false,
                        )
                      }
                    >
                      <option value="contain">Contain</option>
                      <option value="cover">Cover</option>
                    </select>
                  </div>
                  <div className="field-stack">
                    <div className="field-header">
                      <span className="field-label">Corner Radius</span>
                      <span className="field-value mono">{iLayer.borderRadius}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={300}
                      step={2}
                      value={iLayer.borderRadius}
                      onChange={(e) =>
                        updateLayer<ImageLayer>(
                          iLayer.id,
                          (l) => ({ ...l, borderRadius: Number(e.target.value) }),
                          false,
                        )
                      }
                    />
                  </div>
                  <div className="field-stack">
                    <div className="field-header">
                      <span className="field-label">Bass Pulse</span>
                      <span className="field-value mono">{Math.round(iLayer.bassPulse * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={iLayer.bassPulse}
                      onChange={(e) =>
                        updateLayer<ImageLayer>(
                          iLayer.id,
                          (l) => ({ ...l, bassPulse: Number(e.target.value) }),
                          false,
                        )
                      }
                    />
                  </div>
                </Section>
              );
            })()}

            {/* Exact Numeric Transform (all layer types) */}
            <Section title="Position & Size" defaultOpen={false}>
              <div className="field-grid-2">
                <label className="field-stack">
                  <span className="field-label">X (px)</span>
                  <input
                    type="number"
                    className="number-input"
                    value={Math.round(layer.transform.x)}
                    onChange={(e) => updateLayerTransform(layer.id, { x: Number(e.target.value) || 0 })}
                  />
                </label>
                <label className="field-stack">
                  <span className="field-label">Y (px)</span>
                  <input
                    type="number"
                    className="number-input"
                    value={Math.round(layer.transform.y)}
                    onChange={(e) => updateLayerTransform(layer.id, { y: Number(e.target.value) || 0 })}
                  />
                </label>
                <label className="field-stack">
                  <span className="field-label">Width</span>
                  <input
                    type="number"
                    className="number-input"
                    min={20}
                    value={Math.round(layer.transform.width)}
                    onChange={(e) =>
                      updateLayerTransform(layer.id, { width: Math.max(20, Number(e.target.value) || 100) })
                    }
                  />
                </label>
                <label className="field-stack">
                  <span className="field-label">Height</span>
                  <input
                    type="number"
                    className="number-input"
                    min={20}
                    value={Math.round(layer.transform.height)}
                    onChange={(e) =>
                      updateLayerTransform(layer.id, { height: Math.max(20, Number(e.target.value) || 100) })
                    }
                  />
                </label>
              </div>
              <div className="field-stack">
                <div className="field-header">
                  <span className="field-label">Rotation</span>
                  <span className="field-value mono">{Math.round(layer.transform.rotation)}°</span>
                </div>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  step={1}
                  value={layer.transform.rotation}
                  onChange={(e) => updateLayerTransform(layer.id, { rotation: Number(e.target.value) })}
                />
              </div>
              <button
                className="btn btn-ghost btn-xs full-width"
                onClick={() =>
                  updateLayerTransform(
                    layer.id,
                    { x: Math.round(project.width * 0.5), y: Math.round(project.height * 0.5) },
                    true,
                  )
                }
              >
                Center on Canvas
              </button>
            </Section>
          </div>
        )}
      </div>
    </aside>
  );
}
