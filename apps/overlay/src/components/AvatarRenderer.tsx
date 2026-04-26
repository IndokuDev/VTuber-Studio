import { useEffect, useRef, useState } from "react";
import { useOverlayStore } from "../store/useOverlayStore";
import { initMediaPipe, processFrame } from "../lib/mediapipe";
import { buildWorldTransforms } from "@/lib/parentTransform";
import type { RigPart, FaceData } from "@vtuber/shared-types";
import type { PartState } from "@/lib/parentTransform";

export default function AvatarRenderer() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const stateRef = useRef<Record<string, PartState>>({});
  const faceRef = useRef<FaceData | null>(null);
  const rafRef = useRef<number>(0);
  const trackingRafRef = useRef<number>(0);
  const [mpReady, setMpReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const { rigConfig } = useOverlayStore();

  // Init MediaPipe
  useEffect(() => {
    initMediaPipe()
      .then(() => setMpReady(true))
      .catch(console.error);
  }, []);

  // Auto-start camera when MP ready + rig loaded
  useEffect(() => {
    if (!mpReady || !rigConfig) return;
    let stream: MediaStream;
    let active = true;

    async function startCamera() {
      try {
        const cameraId = rigConfig!.selectedCameraId;
        const constraints = cameraId
          ? {
            video: {
              deviceId: { exact: cameraId },
              width: { ideal: 1280 },
              height: { ideal: 720 },
              frameRate: { ideal: 60 },
            },
          }
          : { video: { width: { ideal: 1280 }, height: { ideal: 720 } } };

        stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        // Tracking loop
        function trackLoop() {
          if (!active) return;
          const video = videoRef.current;
          if (video && video.readyState >= 2) {
            const data = processFrame(video, performance.now());
            if (data) faceRef.current = data;
          }
          trackingRafRef.current = requestAnimationFrame(trackLoop);
        }
        trackLoop();
        setCameraError(null);
      } catch (err: any) {
        setCameraError(err.message || "Camera failed");
        console.error("Overlay camera error:", err);
      }
    }

    startCamera();
    return () => {
      active = false;
      cancelAnimationFrame(trackingRafRef.current);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [mpReady, rigConfig?.selectedCameraId]);

  // Render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true })!;

    function tick() {
      const parts = rigConfig?.parts ?? [];
      const W = canvas!.width;
      const H = canvas!.height;
      ctx.clearRect(0, 0, W, H);

      const face = faceRef.current;
      const partScales = Object.fromEntries(
        parts.map((p) => [p.id, (p as any).scale ?? { x: 1, y: 1 }]),
      );

      // Init states
      for (const part of parts) {
        if (!stateRef.current[part.id]) {
          stateRef.current[part.id] = {
            rotation: 0,
            x: 0,
            y: 0,
            scaleX: 1,
            scaleY: 1,
            physX: 0,
            physY: 0,
            physVX: 0,
            physVY: 0,
          };
        }
      }

      // Apply mappings
      if (face) {
        for (const part of parts) {
          const cur = stateRef.current[part.id];
          for (const m of part.mappings) {
            const raw = face[m.landmark] * m.sensitivity;
            const clamped = Math.max(m.clamp.min, Math.min(m.clamp.max, raw));
            cur[m.property as keyof PartState] =
              (cur[m.property as keyof PartState] as number) +
              (clamped - (cur[m.property as keyof PartState] as number)) *
              m.lerp;
          }
          // Physics
          if (part.physics) {
            const ph = part.physics;
            const targetX = part.offset.x + (cur.x ?? 0);
            const targetY = part.offset.y + (cur.y ?? 0);
            cur.physVX =
              (cur.physVX + (targetX - cur.physX) * ph.stiffness) * ph.damping;
            cur.physVY =
              (cur.physVY + (targetY - cur.physY) * ph.stiffness) * ph.damping;
            cur.physX += cur.physVX;
            cur.physY += cur.physVY;
          }
        }
      }

      const worldTransforms = buildWorldTransforms(
        parts,
        stateRef.current,
        partScales,
      );
      const sorted = [...parts].sort((a, b) => a.zIndex - b.zIndex);

      ctx.save();
      ctx.translate(W / 2, H / 2);

      for (const part of sorted) {
        const img = getImage(part.imageUrl);
        if (!img || !img.complete) continue;
        const wt = worldTransforms[part.id];
        if (!wt) continue;

        ctx.save();
        ctx.translate(wt.x, wt.y);
        ctx.rotate(wt.rotation);
        ctx.scale(wt.scaleX, wt.scaleY);
        ctx.drawImage(
          img,
          -img.naturalWidth * part.anchor.x,
          -img.naturalHeight * part.anchor.y,
          img.naturalWidth,
          img.naturalHeight,
        );
        ctx.restore();
      }

      ctx.restore();
      rafRef.current = requestAnimationFrame(tick);
    }

    tick();
    return () => cancelAnimationFrame(rafRef.current);
  }, [rigConfig]);

  // Resize observer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ro = new ResizeObserver(() => {
      canvas.width = canvas.offsetWidth;
      canvas.height = canvas.offsetHeight;
    });
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);

  return (
    <div className="relative w-full h-full">
      <canvas
        ref={canvasRef}
        className="w-full h-full"
        style={{ background: "transparent" }}
      />
      <video ref={videoRef} className="hidden" muted playsInline autoPlay />
      {cameraError && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="bg-black/60 text-red-400 text-xs px-3 py-2 rounded">
            📷 {cameraError}
          </div>
        </div>
      )}
    </div>
  );
}

const imageCache = new Map<string, HTMLImageElement>();
function getImage(url: string): HTMLImageElement | null {
  if (imageCache.has(url)) return imageCache.get(url)!;
  const img = new Image();
  img.src = url;
  img.onload = () => imageCache.set(url, img);
  return img.complete ? img : null;
}
