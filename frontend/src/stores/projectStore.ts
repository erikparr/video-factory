import { create } from "zustand";
import type { Asset, Clip, Track, Composition, Job } from "../api/client";

const generateId = () => Math.random().toString(36).substring(2, 10);

interface ProjectState {
  // Project settings
  projectName: string;
  width: number;
  height: number;
  fps: number;

  // Data
  tracks: Track[];
  assets: Asset[];

  // Current job
  currentJob: Job | null;

  // Actions
  setAssets: (assets: Asset[]) => void;
  addAsset: (asset: Asset) => void;
  removeAsset: (filename: string) => void;

  addTrack: (type: string) => void;
  removeTrack: (trackId: string) => void;

  addClip: (trackId: string, clip: Omit<Clip, "id">) => void;
  updateClip: (clipId: string, updates: Partial<Clip>) => void;
  removeClip: (clipId: string) => void;

  setCurrentJob: (job: Job | null) => void;
  updateJob: (updates: Partial<Job>) => void;

  getComposition: () => Composition;
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  projectName: "Untitled",
  width: 1920,
  height: 1080,
  fps: 30,
  tracks: [],
  assets: [],
  currentJob: null,

  setAssets: (assets) => set({ assets }),

  addAsset: (asset) =>
    set((state) => ({
      assets: [...state.assets, asset],
    })),

  removeAsset: (filename) =>
    set((state) => ({
      assets: state.assets.filter((a) => a.filename !== filename),
    })),

  addTrack: (type) =>
    set((state) => ({
      tracks: [
        ...state.tracks,
        {
          id: generateId(),
          type,
          clips: [],
        },
      ],
    })),

  removeTrack: (trackId) =>
    set((state) => ({
      tracks: state.tracks.filter((t) => t.id !== trackId),
    })),

  addClip: (trackId, clip) =>
    set((state) => ({
      tracks: state.tracks.map((track) =>
        track.id === trackId
          ? { ...track, clips: [...track.clips, { ...clip, id: generateId() } as Clip] }
          : track
      ),
    })),

  updateClip: (clipId, updates) =>
    set((state) => ({
      tracks: state.tracks.map((track) => ({
        ...track,
        clips: track.clips.map((clip) =>
          clip.id === clipId ? { ...clip, ...updates } : clip
        ),
      })),
    })),

  removeClip: (clipId) =>
    set((state) => ({
      tracks: state.tracks.map((track) => ({
        ...track,
        clips: track.clips.filter((c) => c.id !== clipId),
      })),
    })),

  setCurrentJob: (job) => set({ currentJob: job }),

  updateJob: (updates) =>
    set((state) => ({
      currentJob: state.currentJob ? { ...state.currentJob, ...updates } : null,
    })),

  getComposition: () => {
    const state = get();
    return {
      name: state.projectName,
      width: state.width,
      height: state.height,
      fps: state.fps,
      tracks: state.tracks,
    };
  },
}));
