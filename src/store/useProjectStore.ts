import { create } from 'zustand';
import type {
  AppearanceSettings,
  AudioResponseSettings,
  BackgroundSettings,
  CustomFontAsset,
  Layer,
  Project,
  ThumbnailSettings,
  Transform,
  VisualizerLayer,
  VisualizerStyleId,
} from '../types/project';
import {
  createDefaultProject,
  createId,
  createImageLayer,
  createTextLayer,
  createVisualizerLayer,
} from '../core/defaults';
import type { PcmAudioData } from '../core/fft';
import { getStyle } from '../styles';

const AUTOSAVE_KEY = 'waveforge_autosave_v1';
const SAVED_PRESETS_KEY = 'waveforge_saved_presets_v1';
const MAX_HISTORY = 40;

export interface SavedUserPreset {
  id: string;
  name: string;
  createdAt: number;
  project: Project;
}

function cloneProject(p: Project): Project {
  return JSON.parse(JSON.stringify(p)) as Project;
}

function loadAutosavedProject(): Project {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (!raw) return createDefaultProject();
    const parsed = JSON.parse(raw) as Project;
    if (parsed && parsed.version === 1 && Array.isArray(parsed.layers) && parsed.width > 0 && parsed.height > 0) {
      return parsed;
    }
  } catch {
    // ignore corrupted storage
  }
  return createDefaultProject();
}

function loadSavedPresets(): SavedUserPreset[] {
  try {
    const raw = localStorage.getItem(SAVED_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedUserPreset[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

let autosaveTimer: number | null = null;
function scheduleAutosave(project: Project) {
  if (typeof window === 'undefined') return;
  if (autosaveTimer !== null) window.clearTimeout(autosaveTimer);
  autosaveTimer = window.setTimeout(() => {
    try {
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(project));
    } catch {
      // ignore quota exceeded (e.g. very large embedded images)
    }
  }, 450);
}

interface ProjectStore {
  project: Project;
  past: Project[];
  future: Project[];
  selectedLayerId: string | null;
  savedPresets: SavedUserPreset[];

  // Audio runtime state (not serialized into project JSON)
  audioFile: File | null;
  audioBuffer: AudioBuffer | null;
  pcmData: PcmAudioData | null;
  isPlaying: boolean;
  currentTime: number;
  volume: number;

  // UI state
  activeModal: 'none' | 'presets' | 'export';
  snapEnabled: boolean;
  mobileTab: 'canvas' | 'layers' | 'controls';
  toast: string | null;

  // Actions
  showToast: (msg: string) => void;
  setActiveModal: (modal: 'none' | 'presets' | 'export') => void;
  setSnapEnabled: (enabled: boolean) => void;
  setMobileTab: (tab: 'canvas' | 'layers' | 'controls') => void;
  selectLayer: (id: string | null) => void;

  // History
  pushHistory: () => void;
  undo: () => void;
  redo: () => void;

  // Project mutations
  setProject: (project: Project, pushToHistory?: boolean) => void;
  updateProjectMeta: (patch: Partial<Pick<Project, 'name' | 'width' | 'height' | 'fps'>>) => void;
  updateBackground: (patch: Partial<BackgroundSettings>) => void;
  updateThumbnail: (patch: Partial<ThumbnailSettings>) => void;
  addCustomFont: (font: CustomFontAsset) => void;

  // Layer actions
  addVisualizerLayer: (styleId: VisualizerStyleId) => void;
  addTextLayer: (role: 'title' | 'artist' | 'custom') => void;
  addImageLayer: (src?: string, name?: string) => void;
  removeLayer: (id: string) => void;
  duplicateLayer: (id: string) => void;
  moveLayer: (id: string, direction: 'up' | 'down') => void;
  updateLayer: <T extends Layer>(id: string, updater: (layer: T) => T, recordHistory?: boolean) => void;
  updateLayerTransform: (id: string, patch: Partial<Transform>, recordHistory?: boolean) => void;
  updateVisualizerStyle: (id: string, styleId: VisualizerStyleId) => void;
  updateVisualizerAppearance: (id: string, patch: Partial<AppearanceSettings>) => void;
  updateVisualizerAudio: (id: string, patch: Partial<AudioResponseSettings>) => void;
  updateVisualizerParam: (id: string, key: string, value: number | string | boolean) => void;

  // Audio actions
  setAudioData: (file: File | null, buffer: AudioBuffer | null, pcm: PcmAudioData | null) => void;
  setTrim: (start: number, end: number) => void;
  setIsPlaying: (playing: boolean) => void;
  setCurrentTime: (time: number) => void;
  setVolume: (vol: number) => void;

  // Presets
  saveUserPreset: (name: string) => void;
  deleteUserPreset: (id: string) => void;
  resetProject: () => void;
}

const initialProject = loadAutosavedProject();

export const useProjectStore = create<ProjectStore>((set, get) => ({
  project: initialProject,
  past: [],
  future: [],
  selectedLayerId: initialProject.layers[0]?.id ?? null,
  savedPresets: loadSavedPresets(),

  audioFile: null,
  audioBuffer: null,
  pcmData: null,
  isPlaying: false,
  currentTime: 0,
  volume: 0.85,

  activeModal: 'none',
  snapEnabled: true,
  mobileTab: 'canvas',
  toast: null,

  showToast: (msg) => {
    set({ toast: msg });
    window.setTimeout(() => {
      if (get().toast === msg) set({ toast: null });
    }, 2600);
  },

  setActiveModal: (activeModal) => set({ activeModal }),
  setSnapEnabled: (snapEnabled) => set({ snapEnabled }),
  setMobileTab: (mobileTab) => set({ mobileTab }),
  selectLayer: (selectedLayerId) => set({ selectedLayerId }),

  pushHistory: () => {
    const { project, past } = get();
    const nextPast = [...past, cloneProject(project)];
    if (nextPast.length > MAX_HISTORY) nextPast.shift();
    set({ past: nextPast, future: [] });
  },

  undo: () => {
    const { past, future, project } = get();
    if (past.length === 0) return;
    const prev = past[past.length - 1];
    const nextPast = past.slice(0, -1);
    const nextFuture = [cloneProject(project), ...future].slice(0, MAX_HISTORY);
    scheduleAutosave(prev);
    set({
      project: prev,
      past: nextPast,
      future: nextFuture,
      selectedLayerId: prev.layers.some((l) => l.id === get().selectedLayerId)
        ? get().selectedLayerId
        : prev.layers[0]?.id ?? null,
    });
  },

  redo: () => {
    const { past, future, project } = get();
    if (future.length === 0) return;
    const next = future[0];
    const nextFuture = future.slice(1);
    const nextPast = [...past, cloneProject(project)].slice(-MAX_HISTORY);
    scheduleAutosave(next);
    set({
      project: next,
      past: nextPast,
      future: nextFuture,
      selectedLayerId: next.layers.some((l) => l.id === get().selectedLayerId)
        ? get().selectedLayerId
        : next.layers[0]?.id ?? null,
    });
  },

  setProject: (next, pushToHistory = true) => {
    if (pushToHistory) get().pushHistory();
    const stamped = { ...cloneProject(next), updatedAt: Date.now() };
    scheduleAutosave(stamped);
    set({
      project: stamped,
      selectedLayerId: stamped.layers[0]?.id ?? null,
    });
  },

  updateProjectMeta: (patch) => {
    get().pushHistory();
    set((state) => {
      const next = { ...state.project, ...patch, updatedAt: Date.now() };
      scheduleAutosave(next);
      return { project: next };
    });
  },

  updateBackground: (patch) => {
    get().pushHistory();
    set((state) => {
      const next = {
        ...state.project,
        background: { ...state.project.background, ...patch },
        updatedAt: Date.now(),
      };
      scheduleAutosave(next);
      return { project: next };
    });
  },

  updateThumbnail: (patch) => {
    set((state) => {
      const next = {
        ...state.project,
        thumbnail: { ...state.project.thumbnail, ...patch },
        updatedAt: Date.now(),
      };
      scheduleAutosave(next);
      return { project: next };
    });
  },

  addCustomFont: (font) => {
    set((state) => {
      const existing = state.project.customFonts.filter((f) => f.family !== font.family);
      const next = {
        ...state.project,
        customFonts: [...existing, font],
        updatedAt: Date.now(),
      };
      scheduleAutosave(next);
      return { project: next };
    });
  },

  addVisualizerLayer: (styleId) => {
    get().pushHistory();
    set((state) => {
      const layer = createVisualizerLayer(styleId, state.project.width, state.project.height);
      const next = {
        ...state.project,
        layers: [...state.project.layers, layer],
        updatedAt: Date.now(),
      };
      scheduleAutosave(next);
      return { project: next, selectedLayerId: layer.id };
    });
  },

  addTextLayer: (role) => {
    get().pushHistory();
    set((state) => {
      const layer = createTextLayer(role, state.project.width, state.project.height);
      const next = {
        ...state.project,
        layers: [...state.project.layers, layer],
        updatedAt: Date.now(),
      };
      scheduleAutosave(next);
      return { project: next, selectedLayerId: layer.id };
    });
  },

  addImageLayer: (src = '', name = 'Logo / Image') => {
    get().pushHistory();
    set((state) => {
      const layer = createImageLayer(state.project.width, state.project.height, src, name);
      const next = {
        ...state.project,
        layers: [...state.project.layers, layer],
        updatedAt: Date.now(),
      };
      scheduleAutosave(next);
      return { project: next, selectedLayerId: layer.id };
    });
  },

  removeLayer: (id) => {
    get().pushHistory();
    set((state) => {
      const layers = state.project.layers.filter((l) => l.id !== id);
      const next = { ...state.project, layers, updatedAt: Date.now() };
      scheduleAutosave(next);
      return {
        project: next,
        selectedLayerId:
          state.selectedLayerId === id ? layers[layers.length - 1]?.id ?? null : state.selectedLayerId,
      };
    });
  },

  duplicateLayer: (id) => {
    get().pushHistory();
    set((state) => {
      const idx = state.project.layers.findIndex((l) => l.id === id);
      if (idx === -1) return state;
      const orig = state.project.layers[idx];
      const copy = JSON.parse(JSON.stringify(orig)) as Layer;
      copy.id = createId(orig.kind === 'visualizer' ? 'viz' : orig.kind === 'text' ? 'txt' : 'img');
      copy.name = `${orig.name} Copy`;
      copy.transform.x += 24;
      copy.transform.y += 24;
      if (copy.kind === 'visualizer') copy.seed = Math.floor(Math.random() * 100000) + 1;
      const layers = [...state.project.layers];
      layers.splice(idx + 1, 0, copy);
      const next = { ...state.project, layers, updatedAt: Date.now() };
      scheduleAutosave(next);
      return { project: next, selectedLayerId: copy.id };
    });
  },

  moveLayer: (id, direction) => {
    get().pushHistory();
    set((state) => {
      const layers = [...state.project.layers];
      const idx = layers.findIndex((l) => l.id === id);
      if (idx === -1) return state;
      const target = direction === 'up' ? idx + 1 : idx - 1;
      if (target < 0 || target >= layers.length) return state;
      const [item] = layers.splice(idx, 1);
      layers.splice(target, 0, item);
      const next = { ...state.project, layers, updatedAt: Date.now() };
      scheduleAutosave(next);
      return { project: next };
    });
  },

  updateLayer: (id, updater, recordHistory = true) => {
    if (recordHistory) get().pushHistory();
    set((state) => {
      const layers = state.project.layers.map((l) => (l.id === id ? updater(l as never) : l));
      const next = { ...state.project, layers, updatedAt: Date.now() };
      scheduleAutosave(next);
      return { project: next };
    });
  },

  updateLayerTransform: (id, patch, recordHistory = false) => {
    if (recordHistory) get().pushHistory();
    set((state) => {
      const layers = state.project.layers.map((l) =>
        l.id === id ? { ...l, transform: { ...l.transform, ...patch } } : l,
      );
      const next = { ...state.project, layers, updatedAt: Date.now() };
      scheduleAutosave(next);
      return { project: next };
    });
  },

  updateVisualizerStyle: (id, styleId) => {
    get().pushHistory();
    const style = getStyle(styleId);
    set((state) => {
      const layers = state.project.layers.map((l) => {
        if (l.id !== id || l.kind !== 'visualizer') return l;
        return {
          ...l,
          styleId,
          params: { ...style.defaultParams },
          transform: {
            ...l.transform,
            ...(style.defaultTransform?.width ? { width: Math.min(state.project.width, style.defaultTransform.width) } : {}),
            ...(style.defaultTransform?.height ? { height: Math.min(state.project.height, style.defaultTransform.height) } : {}),
          },
        } satisfies VisualizerLayer;
      });
      const next = { ...state.project, layers, updatedAt: Date.now() };
      scheduleAutosave(next);
      return { project: next };
    });
  },

  updateVisualizerAppearance: (id, patch) => {
    set((state) => {
      const layers = state.project.layers.map((l) =>
        l.id === id && l.kind === 'visualizer'
          ? { ...l, appearance: { ...l.appearance, ...patch } }
          : l,
      );
      const next = { ...state.project, layers, updatedAt: Date.now() };
      scheduleAutosave(next);
      return { project: next };
    });
  },

  updateVisualizerAudio: (id, patch) => {
    set((state) => {
      const layers = state.project.layers.map((l) =>
        l.id === id && l.kind === 'visualizer'
          ? { ...l, audio: { ...l.audio, ...patch } }
          : l,
      );
      const next = { ...state.project, layers, updatedAt: Date.now() };
      scheduleAutosave(next);
      return { project: next };
    });
  },

  updateVisualizerParam: (id, key, value) => {
    set((state) => {
      const layers = state.project.layers.map((l) =>
        l.id === id && l.kind === 'visualizer'
          ? { ...l, params: { ...l.params, [key]: value } }
          : l,
      );
      const next = { ...state.project, layers, updatedAt: Date.now() };
      scheduleAutosave(next);
      return { project: next };
    });
  },

  setAudioData: (audioFile, audioBuffer, pcmData) => {
    set((state) => {
      const audioMeta = audioBuffer
        ? {
            name: audioFile?.name ?? 'Audio',
            duration: audioBuffer.duration,
            sampleRate: audioBuffer.sampleRate,
            channels: audioBuffer.numberOfChannels,
            trimStart: 0,
            trimEnd: audioBuffer.duration,
          }
        : null;
      const next = { ...state.project, audioMeta, updatedAt: Date.now() };
      scheduleAutosave(next);
      return {
        audioFile,
        audioBuffer,
        pcmData,
        currentTime: 0,
        isPlaying: false,
        project: next,
      };
    });
  },

  setTrim: (start, end) => {
    set((state) => {
      if (!state.project.audioMeta) return state;
      const dur = state.project.audioMeta.duration;
      const trimStart = Math.max(0, Math.min(start, dur - 0.1));
      const trimEnd = Math.max(trimStart + 0.1, Math.min(end, dur));
      const next = {
        ...state.project,
        audioMeta: { ...state.project.audioMeta, trimStart, trimEnd },
      };
      scheduleAutosave(next);
      return { project: next };
    });
  },

  setIsPlaying: (isPlaying) => set({ isPlaying }),
  setCurrentTime: (currentTime) => set({ currentTime }),
  setVolume: (volume) => set({ volume }),

  saveUserPreset: (name) => {
    const preset: SavedUserPreset = {
      id: createId('preset'),
      name: name.trim() || 'My Preset',
      createdAt: Date.now(),
      project: cloneProject(get().project),
    };
    const savedPresets = [preset, ...get().savedPresets];
    try {
      localStorage.setItem(SAVED_PRESETS_KEY, JSON.stringify(savedPresets));
    } catch {
      // ignore quota error
    }
    set({ savedPresets });
    get().showToast(`Saved preset "${preset.name}"`);
  },

  deleteUserPreset: (id) => {
    const savedPresets = get().savedPresets.filter((p) => p.id !== id);
    try {
      localStorage.setItem(SAVED_PRESETS_KEY, JSON.stringify(savedPresets));
    } catch {
      // ignore
    }
    set({ savedPresets });
  },

  resetProject: () => {
    const fresh = createDefaultProject();
    get().setProject(fresh, true);
  },
}));
