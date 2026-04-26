import { create } from "zustand";
import type { RigConfig, FaceData, LayoutElement } from "@vtuber/shared-types";

type OverlayStore = {
  rigConfig: RigConfig | null;
  faceData: FaceData | null;
  isConnected: boolean;
  setRigConfig: (config: RigConfig) => void;
  setFaceData: (data: FaceData) => void;
  setIsConnected: (v: boolean) => void;
};

export const useOverlayStore = create<OverlayStore>((set) => ({
  rigConfig: null,
  faceData: null,
  isConnected: false,
  setRigConfig: (config) => set({ rigConfig: config }),
  setFaceData: (data) => set({ faceData: data }),
  setIsConnected: (v) => set({ isConnected: v }),
}));
