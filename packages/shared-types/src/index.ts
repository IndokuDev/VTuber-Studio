export type FaceData = {
  yaw: number;
  pitch: number;
  roll: number;
  jawOpen: number;
  eyeBlinkL: number;
  eyeBlinkR: number;
  mouthSmile: number;
};
export type RigMapping = BoneMapping;

export type PhysicsConfig = {
  delay: number;
  stiffness: number;
  damping: number;
};

export type RigPart = {
  id: string;
  label: string;
  imageUrl: string;
  anchor: { x: number; y: number };
  offset: { x: number; y: number };
  scale: { x: number; y: number };
  zIndex: number;
  parentId: string | null;
  mappings: RigMapping[];
  physics: PhysicsConfig | null;
};

export type Region = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type RigConfig = {
  id: string;
  name: string;
  textureAtlasUrl: string; // base64 of texture atlas PNG
  parts: MeshPart[];
  layout: OverlayLayout;
  selectedCameraId?: string;
  selectedMicId?: string;
  createdAt: string;
  updatedAt: string;
};

export type StreamConfig = {
  title: string;
  description: string;
  thumbnail: string | null;
  scheduledAt: string | null;
  madeForKids: boolean;
  ageRestricted: boolean;
  visibility: "public" | "unlisted" | "private";
  selectedCameraId: string;
  selectedMicId: string;
};

export type ServerToClientEvents = {
  "face:data": (data: FaceData) => void;
  "rig:update": (config: RigConfig) => void;
  "overlay:ready": () => void;
  "overlay:disconnected": () => void;
  "stream:start": (data: { overlayUrl: string }) => void;
  "stream:stop": () => void;
};

export type ClientToServerEvents = {
  "face:data": (data: FaceData) => void;
  "rig:update": (config: RigConfig) => void;
  "overlay:ready": () => void;
  "stream:start": (data: { overlayUrl: string }) => void;
  "stream:stop": () => void;
};

export type LayoutElementType = "avatar" | "background" | "chat" | "screen";

export type LayoutElement = {
  id: string;
  type: LayoutElementType;
  x: number;
  y: number;
  width: number;
  height: number;
  locked: boolean;
  aspectRatio: number | null;
  zIndex: number;
  backgroundImageBase64?: string;
  screenSourceLabel?: string;
  chatBroadcastId?: string;
};

export type OverlayLayout = {
  templateId: string;
  elements: LayoutElement[];
  backgroundColor: string;
};

// Vertex dalam mesh
export type MeshVertex = {
  x: number; // local position X
  y: number; // local position Y
  u: number; // UV coordinate U (0-1 dalam texture atlas)
  v: number; // UV coordinate V (0-1 dalam texture atlas)
};

// Triangle = 3 index ke vertex array
export type MeshTriangle = [number, number, number];

// Bone
export type Bone = {
  id: string;
  label: string;
  headX: number; // local position, tip of bone
  headY: number;
  tailX: number; // local position, base/root of bone
  tailY: number;
  parentId: string | null;
  length: number;
};

// Weight: seberapa kuat vertex ngikut bone
export type VertexWeight = {
  vertexIndex: number;
  boneId: string;
  weight: number; // 0-1
};

// UV Region = area di texture atlas yang define 1 part
export type UVRegion = {
  x: number; // pixel coords di texture atlas
  y: number;
  width: number;
  height: number;
};

// Mesh Part — replaces RigPart
export type MeshPart = {
  id: string;
  label: string;
  uvRegion: UVRegion;
  vertices: MeshVertex[];
  triangles: MeshTriangle[];
  bones: Bone[];
  weights: VertexWeight[];
  // Transform
  offsetX: number;
  offsetY: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
  zIndex: number;
  parentId: string | null;
  visible: boolean;
  // Mappings ke MediaPipe (bone-based)
  boneMappings: BoneMapping[];
};

// Mapping bone ke MediaPipe landmark
export type BoneMapping = {
  boneId: string;
  landmark: keyof FaceData;
  property: "rotation" | "scaleX" | "scaleY" | "translateX" | "translateY";
  sensitivity: number;
  lerp: number;
  clamp: { min: number; max: number };
};
