import {
  FaceLandmarker,
  FilesetResolver,
  type FaceLandmarkerResult,
} from "@mediapipe/tasks-vision";
import type { FaceData } from "@vtuber/shared-types";

let faceLandmarker: FaceLandmarker | null = null;

export async function initMediaPipe() {
  const filesetResolver = await FilesetResolver.forVisionTasks(
    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm",
  );
  faceLandmarker = await FaceLandmarker.createFromOptions(filesetResolver, {
    baseOptions: {
      modelAssetPath:
        "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
      delegate: "GPU",
    },
    outputFaceBlendshapes: true,
    outputFacialTransformationMatrixes: true,
    runningMode: "VIDEO",
    numFaces: 1,
  });
  return faceLandmarker;
}

export function processFrame(
  video: HTMLVideoElement,
  timestamp: number,
): FaceData | null {
  if (!faceLandmarker) return null;
  const result: FaceLandmarkerResult = faceLandmarker.detectForVideo(
    video,
    timestamp,
  );
  if (!result.faceLandmarks?.length) return null;

  const bs = result.faceBlendshapes?.[0]?.categories ?? [];
  const get = (name: string) =>
    bs.find((b) => b.categoryName === name)?.score ?? 0;

  const matrix = result.facialTransformationMatrixes?.[0]?.data;
  let yaw = 0,
    pitch = 0,
    roll = 0;
  if (matrix) {
    pitch = Math.asin(-matrix[6]);
    yaw = Math.atan2(matrix[2], matrix[10]);
    roll = Math.atan2(matrix[4], matrix[5]);
    const maxAngle = Math.PI / 4;
    yaw = Math.max(-1, Math.min(1, yaw / maxAngle));
    pitch = Math.max(-1, Math.min(1, pitch / maxAngle));
    roll = Math.max(-1, Math.min(1, roll / maxAngle));
  }

  return {
    yaw,
    pitch,
    roll,
    jawOpen: get("jawOpen"),
    eyeBlinkL: get("eyeBlinkLeft"),
    eyeBlinkR: get("eyeBlinkRight"),
    mouthSmile: get("mouthSmileLeft"),
  };
}
