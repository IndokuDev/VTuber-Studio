import { create } from "zustand";
import { persist } from "zustand/middleware";
import { v4 as uuid } from "uuid";
import type { RigConfig, MeshPart, FaceData } from "@vtuber/shared-types";

type CanvasMode = "select" | "uv" | "mesh" | "bone" | "weight";

// History entry untuk undo/redo
type HistoryEntry = {
  parts: MeshPart[];
  textureAtlasUrl: string;
};

type RigStore = {
  rigs: RigConfig[];
  activeRig: RigConfig | null;
  selectedPartId: string | null;
  selectedBoneId: string | null;
  faceData: FaceData | null;
  isTracking: boolean;
  cameras: MediaDeviceInfo[];
  mics: MediaDeviceInfo[];
  selectedCameraId: string | null;
  selectedMicId: string | null;
  canvasMode: CanvasMode;
  showBones: boolean;
  showMesh: boolean;
  canvasPartIds: string[];
  // Undo/redo
  history: HistoryEntry[];
  historyIndex: number;

  setRigs: (rigs: RigConfig[]) => void;
  setActiveRig: (rig: RigConfig) => void;
  updateRigName: (name: string) => void;
  setTextureAtlas: (base64: string) => void;
  addPart: (part: MeshPart) => void;
  updatePart: (partId: string, updates: Partial<MeshPart>) => void;
  removePart: (partId: string) => void;
  duplicatePart: (partId: string) => void;
  setSelectedPartId: (id: string | null) => void;
  setSelectedBoneId: (id: string | null) => void;
  setFaceData: (data: FaceData) => void;
  setIsTracking: (v: boolean) => void;
  setCameras: (devices: MediaDeviceInfo[]) => void;
  setMics: (devices: MediaDeviceInfo[]) => void;
  setSelectedCameraId: (id: string) => void;
  setSelectedMicId: (id: string) => void;
  setCanvasMode: (mode: CanvasMode) => void;
  setShowBones: (v: boolean) => void;
  setShowMesh: (v: boolean) => void;
  addToCanvas: (partId: string) => void;
  removeFromCanvas: (partId: string) => void;
  togglePartVisible: (partId: string) => void;
  // Auto-save
  saveActiveRig: () => Promise<void>;
  // Undo/redo
  pushHistory: () => void;
  undo: () => void;
  redo: () => void;
};

// Debounce auto-save
let saveTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleSave(fn: () => void) {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(fn, 1000);
}

export const useRigStore = create<RigStore>()(
  persist(
    (set, get) => ({
      rigs: [],
      activeRig: null,
      selectedPartId: null,
      selectedBoneId: null,
      faceData: null,
      isTracking: false,
      cameras: [],
      mics: [],
      selectedCameraId: null,
      selectedMicId: null,
      canvasMode: "select",
      showBones: true,
      showMesh: true,
      canvasPartIds: [],
      history: [],
      historyIndex: -1,

      setRigs: (rigs) => set({ rigs }),

      setActiveRig: (rig) =>
        set({
          activeRig: rig,
          canvasPartIds: [],
          history: [{ parts: rig.parts, textureAtlasUrl: rig.textureAtlasUrl }],
          historyIndex: 0,
          selectedPartId: null,
          selectedBoneId: null,
        }),

      updateRigName: (name) => {
        set((s) => ({
          activeRig: s.activeRig ? { ...s.activeRig, name } : null,
        }));
        scheduleSave(() => get().saveActiveRig());
      },

      setTextureAtlas: (base64) => {
        get().pushHistory();
        set((s) => ({
          activeRig: s.activeRig
            ? { ...s.activeRig, textureAtlasUrl: base64 }
            : null,
        }));
        scheduleSave(() => get().saveActiveRig());
      },

      addPart: (part) => {
        get().pushHistory();
        set((s) => ({
          activeRig: s.activeRig
            ? { ...s.activeRig, parts: [...s.activeRig.parts, part] }
            : null,
        }));
        scheduleSave(() => get().saveActiveRig());
      },

      updatePart: (partId, updates) => {
        set((s) => ({
          activeRig: s.activeRig
            ? {
                ...s.activeRig,
                parts: s.activeRig.parts.map((p) =>
                  p.id === partId ? { ...p, ...updates } : p,
                ),
              }
            : null,
        }));
        scheduleSave(() => get().saveActiveRig());
      },

      removePart: (partId) => {
        get().pushHistory();
        set((s) => ({
          activeRig: s.activeRig
            ? {
                ...s.activeRig,
                parts: s.activeRig.parts.filter((p) => p.id !== partId),
              }
            : null,
          canvasPartIds: s.canvasPartIds.filter((id) => id !== partId),
        }));
        scheduleSave(() => get().saveActiveRig());
      },

      duplicatePart: (partId) => {
        get().pushHistory();
        set((s) => {
          if (!s.activeRig) return {};
          const part = s.activeRig.parts.find((p) => p.id === partId);
          if (!part) return {};
          const dup: MeshPart = {
            ...part,
            id: uuid(),
            label: `${part.label}_copy`,
            offsetX: part.offsetX + 20,
            offsetY: part.offsetY + 20,
          };
          return {
            activeRig: { ...s.activeRig, parts: [...s.activeRig.parts, dup] },
          };
        });
        scheduleSave(() => get().saveActiveRig());
      },

      setSelectedPartId: (id) => set({ selectedPartId: id }),
      setSelectedBoneId: (id) => set({ selectedBoneId: id }),
      setFaceData: (data) => set({ faceData: data }),
      setIsTracking: (v) => set({ isTracking: v }),
      setCameras: (devices) => set({ cameras: devices }),
      setMics: (devices) => set({ mics: devices }),

      setSelectedCameraId: (id) => {
        set((s) => ({
          selectedCameraId: id,
          activeRig: s.activeRig
            ? { ...s.activeRig, selectedCameraId: id }
            : null,
        }));
        scheduleSave(() => get().saveActiveRig());
      },

      setSelectedMicId: (id) => {
        set((s) => ({
          selectedMicId: id,
          activeRig: s.activeRig ? { ...s.activeRig, selectedMicId: id } : null,
        }));
        scheduleSave(() => get().saveActiveRig());
      },

      setCanvasMode: (mode) => set({ canvasMode: mode }),
      setShowBones: (v) => set({ showBones: v }),
      setShowMesh: (v) => set({ showMesh: v }),

      addToCanvas: (partId) =>
        set((s) => ({
          canvasPartIds: s.canvasPartIds.includes(partId)
            ? s.canvasPartIds
            : [...s.canvasPartIds, partId],
        })),

      removeFromCanvas: (partId) =>
        set((s) => ({
          canvasPartIds: s.canvasPartIds.filter((id) => id !== partId),
        })),

      togglePartVisible: (partId) => {
        set((s) => ({
          activeRig: s.activeRig
            ? {
                ...s.activeRig,
                parts: s.activeRig.parts.map((p) =>
                  p.id === partId ? { ...p, visible: !p.visible } : p,
                ),
              }
            : null,
        }));
        scheduleSave(() => get().saveActiveRig());
      },

      saveActiveRig: async () => {
        const { activeRig } = get();
        if (!activeRig) return;
        try {
          const res = await fetch(`/api/rigs/${activeRig.id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(activeRig),
          });
          const updated = await res.json();
          set((s) => ({
            activeRig:
              s.activeRig?.id === updated.id
                ? { ...s.activeRig, updatedAt: updated.updatedAt }
                : s.activeRig,
            rigs: s.rigs.map((r) => (r.id === updated.id ? updated : r)),
          }));
        } catch (e) {
          console.error("Auto-save failed:", e);
        }
      },

      pushHistory: () => {
        const { activeRig, history, historyIndex } = get();
        if (!activeRig) return;
        const entry: HistoryEntry = {
          parts: JSON.parse(JSON.stringify(activeRig.parts)),
          textureAtlasUrl: activeRig.textureAtlasUrl,
        };
        const newHistory = history.slice(0, historyIndex + 1);
        newHistory.push(entry);
        // Max 50 history entries
        if (newHistory.length > 50) newHistory.shift();
        set({ history: newHistory, historyIndex: newHistory.length - 1 });
      },

      undo: () => {
        const { historyIndex, history, activeRig } = get();
        if (historyIndex <= 0 || !activeRig) return;
        const prev = history[historyIndex - 1];
        set({
          historyIndex: historyIndex - 1,
          activeRig: {
            ...activeRig,
            parts: prev.parts,
            textureAtlasUrl: prev.textureAtlasUrl,
          },
        });
        scheduleSave(() => get().saveActiveRig());
      },

      redo: () => {
        const { historyIndex, history, activeRig } = get();
        if (historyIndex >= history.length - 1 || !activeRig) return;
        const next = history[historyIndex + 1];
        set({
          historyIndex: historyIndex + 1,
          activeRig: {
            ...activeRig,
            parts: next.parts,
            textureAtlasUrl: next.textureAtlasUrl,
          },
        });
        scheduleSave(() => get().saveActiveRig());
      },
    }),
    {
      name: "vtuber-studio-store",
      partialize: (state) => ({
        activeRig: state.activeRig
          ? {
              ...state.activeRig,
              textureAtlasUrl: state.activeRig.textureAtlasUrl?.startsWith(
                "data:",
              )
                ? ""
                : state.activeRig.textureAtlasUrl,
            }
          : null,
        selectedCameraId: state.selectedCameraId,
        selectedMicId: state.selectedMicId,
        canvasPartIds: state.canvasPartIds,
        showBones: state.showBones,
        showMesh: state.showMesh,
      }),
    },
  ),
);
