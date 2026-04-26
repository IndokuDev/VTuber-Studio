import type { RigPart, RigMapping } from "@vtuber/shared-types";

// Naming conventions yang didetect otomatis
const PRESET_RULES: Array<{
  keywords: string[];
  mappings: Omit<RigMapping, never>[];
}> = [
  {
    keywords: ["head", "face", "kepala"],
    mappings: [
      {
        landmark: "yaw",
        property: "x",
        sensitivity: 80,
        lerp: 0.1,
        clamp: { min: -80, max: 80 },
      },
      {
        landmark: "pitch",
        property: "y",
        sensitivity: 50,
        lerp: 0.1,
        clamp: { min: -50, max: 50 },
      },
      {
        landmark: "roll",
        property: "rotation",
        sensitivity: 0.3,
        lerp: 0.08,
        clamp: { min: -0.3, max: 0.3 },
      },
    ],
  },
  {
    keywords: ["eye_l", "eye_left", "mata_kiri", "left_eye"],
    mappings: [
      {
        landmark: "eyeBlinkL",
        property: "scaleY",
        sensitivity: -1,
        lerp: 0.2,
        clamp: { min: 0, max: 1 },
      },
      {
        landmark: "yaw",
        property: "x",
        sensitivity: 85,
        lerp: 0.1,
        clamp: { min: -85, max: 85 },
      },
      {
        landmark: "pitch",
        property: "y",
        sensitivity: 55,
        lerp: 0.1,
        clamp: { min: -55, max: 55 },
      },
    ],
  },
  {
    keywords: ["eye_r", "eye_right", "mata_kanan", "right_eye"],
    mappings: [
      {
        landmark: "eyeBlinkR",
        property: "scaleY",
        sensitivity: -1,
        lerp: 0.2,
        clamp: { min: 0, max: 1 },
      },
      {
        landmark: "yaw",
        property: "x",
        sensitivity: 85,
        lerp: 0.1,
        clamp: { min: -85, max: 85 },
      },
      {
        landmark: "pitch",
        property: "y",
        sensitivity: 55,
        lerp: 0.1,
        clamp: { min: -55, max: 55 },
      },
    ],
  },
  {
    keywords: ["mouth", "mulut", "lips"],
    mappings: [
      {
        landmark: "jawOpen",
        property: "scaleY",
        sensitivity: 1.5,
        lerp: 0.2,
        clamp: { min: 1, max: 2.5 },
      },
      {
        landmark: "mouthSmile",
        property: "scaleX",
        sensitivity: 1.2,
        lerp: 0.15,
        clamp: { min: 1, max: 1.5 },
      },
      {
        landmark: "yaw",
        property: "x",
        sensitivity: 80,
        lerp: 0.1,
        clamp: { min: -80, max: 80 },
      },
      {
        landmark: "pitch",
        property: "y",
        sensitivity: 50,
        lerp: 0.1,
        clamp: { min: -50, max: 50 },
      },
    ],
  },
  {
    keywords: ["eyebrow_l", "brow_l", "alis_kiri", "left_brow"],
    mappings: [
      {
        landmark: "pitch",
        property: "y",
        sensitivity: 35,
        lerp: 0.1,
        clamp: { min: -35, max: 35 },
      },
      {
        landmark: "yaw",
        property: "x",
        sensitivity: 80,
        lerp: 0.1,
        clamp: { min: -80, max: 80 },
      },
    ],
  },
  {
    keywords: ["eyebrow_r", "brow_r", "alis_kanan", "right_brow"],
    mappings: [
      {
        landmark: "pitch",
        property: "y",
        sensitivity: 35,
        lerp: 0.1,
        clamp: { min: -35, max: 35 },
      },
      {
        landmark: "yaw",
        property: "x",
        sensitivity: 80,
        lerp: 0.1,
        clamp: { min: -80, max: 80 },
      },
    ],
  },
  {
    keywords: ["hair_front", "rambut_depan", "front_hair", "fringe"],
    mappings: [
      {
        landmark: "yaw",
        property: "x",
        sensitivity: 95,
        lerp: 0.06,
        clamp: { min: -95, max: 95 },
      },
      {
        landmark: "pitch",
        property: "y",
        sensitivity: 55,
        lerp: 0.06,
        clamp: { min: -55, max: 55 },
      },
      {
        landmark: "roll",
        property: "rotation",
        sensitivity: 0.32,
        lerp: 0.06,
        clamp: { min: -0.3, max: 0.3 },
      },
    ],
  },
  {
    keywords: ["hair_back", "rambut_belakang", "back_hair"],
    mappings: [
      {
        landmark: "yaw",
        property: "x",
        sensitivity: 60,
        lerp: 0.05,
        clamp: { min: -60, max: 60 },
      },
      {
        landmark: "roll",
        property: "rotation",
        sensitivity: 0.2,
        lerp: 0.05,
        clamp: { min: -0.2, max: 0.2 },
      },
    ],
  },
  {
    keywords: ["body", "badan", "torso", "chest"],
    mappings: [
      {
        landmark: "yaw",
        property: "x",
        sensitivity: 20,
        lerp: 0.05,
        clamp: { min: -20, max: 20 },
      },
      {
        landmark: "pitch",
        property: "y",
        sensitivity: 10,
        lerp: 0.05,
        clamp: { min: -10, max: 10 },
      },
      {
        landmark: "roll",
        property: "rotation",
        sensitivity: 0.1,
        lerp: 0.05,
        clamp: { min: -0.1, max: 0.1 },
      },
    ],
  },
  {
    keywords: [
      "accessory",
      "aksesoris",
      "ribbon",
      "hat",
      "topi",
      "glasses",
      "kacamata",
    ],
    mappings: [
      {
        landmark: "yaw",
        property: "x",
        sensitivity: 85,
        lerp: 0.1,
        clamp: { min: -85, max: 85 },
      },
      {
        landmark: "pitch",
        property: "y",
        sensitivity: 52,
        lerp: 0.1,
        clamp: { min: -52, max: 52 },
      },
      {
        landmark: "roll",
        property: "rotation",
        sensitivity: 0.3,
        lerp: 0.08,
        clamp: { min: -0.3, max: 0.3 },
      },
    ],
  },
];

export function detectPreset(label: string): RigMapping[] | null {
  const lower = label.toLowerCase();
  const rule = PRESET_RULES.find((r) =>
    r.keywords.some((k) => lower.includes(k)),
  );
  return rule ? rule.mappings : null;
}

export function applyPresetsToAllParts(parts: RigPart[]): RigPart[] {
  return parts.map((part) => {
    const preset = detectPreset(part.label);
    if (!preset) return part;
    return { ...part, mappings: preset };
  });
}

export const PRESET_RULES_PUBLIC = PRESET_RULES;
