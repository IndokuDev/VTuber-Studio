import { useEffect, useRef, useState, useCallback } from "react";
import { useRigStore } from "../../store/useRigStore";
import { initMediaPipe, processFrame } from "../../lib/mediapipe";
import { getCameraStream } from "../../lib/devices";
import { emitFaceData } from "../../lib/socket";
import { buildWorldTransforms } from "../../lib/parentTransform";
import type { RigPart } from "@vtuber/shared-types";
import type { PartState } from "../../lib/parentTransform";
import { cn } from "@/lib/utils";

type ViewTransform = { x: number; y: number; scale: number };

// Context menu state
type ContextMenu = { x: number; y: number; partId: string | null } | null;

export default function CanvasPreview() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const animRef = useRef<number>(0);
  const stateRef = useRef<Record<string, PartState>>({});
  const viewRef = useRef<ViewTransform>({ x: 0, y: 0, scale: 1 });

  // Interaction refs
  const draggingPartRef = useRef<{
    id: string;
    startMouseX: number;
    startMouseY: number;
    startOffsetX: number;
    startOffsetY: number;
  } | null>(null);
  const panningRef = useRef(false);
  const lastMouseRef = useRef({ x: 0, y: 0 });
  const spaceHeldRef = useRef(false);

  const {
    activeRig,
    selectedPartId,
    setSelectedPartId,
    isTracking,
    setIsTracking,
    setFaceData,
    selectedCameraId,
    faceData,
    updatePart,
    removePart,
    duplicatePart,
    canvasMode,
    setCanvasMode,
    showBones,
    setShowBones,
  } = useRigStore();

  const [mpReady, setMpReady] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [contextMenu, setContextMenu] = useState<ContextMenu>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Init MediaPipe
  useEffect(() => {
    initMediaPipe().then(() => setMpReady(true));
  }, []);

  // Camera tracking
  useEffect(() => {
    if (!isTracking || !mpReady || !selectedCameraId) return;
    let stream: MediaStream;
    let active = true;

    async function start() {
      try {
        stream = await getCameraStream(selectedCameraId!);
        if (videoRef.current && active) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        loop();
      } catch (e) {
        console.error("Camera error:", e);
        setIsTracking(false);
      }
    }

    function loop() {
      if (!active) return;
      const video = videoRef.current;
      if (video && video.readyState >= 2) {
        const data = processFrame(video, performance.now());
        if (data) {
          setFaceData(data);
          emitFaceData(data);
        }
      }
      animRef.current = requestAnimationFrame(loop);
    }

    start();
    return () => {
      active = false;
      cancelAnimationFrame(animRef.current);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [isTracking, mpReady, selectedCameraId]);

  // Space key for pan mode
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === "Space" && !e.repeat) {
        spaceHeldRef.current = true;
        e.preventDefault();
      }
      if (e.code === "KeyA" && !e.repeat)
        setCanvasMode(canvasMode === "anchor" ? "select" : "anchor");
      if (e.code === "KeyB" && !e.repeat) setShowBones(!showBones);
      if (e.code === "Escape") {
        setContextMenu(null);
        setCanvasMode("select");
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space") spaceHeldRef.current = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [canvasMode, showBones]);

  // Wheel: zoom OR scale selected part
  const handleWheel = useCallback(
    (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? 0.95 : 1.05;

      if (selectedPartId && !e.altKey) {
        // Scale selected part
        const part = activeRig?.parts.find((p) => p.id === selectedPartId);
        if (part) {
          const cur = (part as any).scale ?? { x: 1, y: 1 };
          const newScale = Math.max(0.05, Math.min(10, cur.x * delta));
          updatePart(selectedPartId, {
            scale: { x: newScale, y: newScale },
          } as any);
        }
      } else {
        // Zoom viewport
        viewRef.current.scale = Math.max(
          0.1,
          Math.min(8, viewRef.current.scale * delta),
        );
        setZoom(viewRef.current.scale);
      }
    },
    [selectedPartId, activeRig, updatePart],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.addEventListener("wheel", handleWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", handleWheel);
  }, [handleWheel]);

  // Screen → world coordinate
  function screenToWorld(screenX: number, screenY: number) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const { x: panX, y: panY, scale } = viewRef.current;
    const mouseX = (screenX - rect.left) * scaleX;
    const mouseY = (screenY - rect.top) * scaleY;
    return {
      x: (mouseX - canvas.width / 2 - panX) / scale,
      y: (mouseY - canvas.height / 2 - panY) / scale,
    };
  }

  // Hit test using world transforms
  function hitTestPart(worldX: number, worldY: number): RigPart | null {
    const parts = activeRig?.parts ?? [];
    const partScales = Object.fromEntries(
      parts.map((p) => [p.id, (p as any).scale ?? { x: 1, y: 1 }]),
    );
    const transforms = buildWorldTransforms(
      parts,
      stateRef.current,
      partScales,
    );
    const sorted = [...parts].sort((a, b) => b.zIndex - a.zIndex);

    for (const part of sorted) {
      const img = getImage(part.imageUrl);
      if (!img || !img.complete) continue;
      const wt = transforms[part.id];
      if (!wt) continue;

      const w = img.naturalWidth * wt.scaleX;
      const h = img.naturalHeight * wt.scaleY;
      // Translate test point to part local space
      const dx = worldX - wt.x;
      const dy = worldY - wt.y;
      const cos = Math.cos(-wt.rotation);
      const sin = Math.sin(-wt.rotation);
      const localX = dx * cos - dy * sin;
      const localY = dx * sin + dy * cos;
      const ax = -img.naturalWidth * part.anchor.x * wt.scaleX;
      const ay = -img.naturalHeight * part.anchor.y * wt.scaleY;

      if (
        localX >= ax &&
        localX <= ax + w &&
        localY >= ay &&
        localY <= ay + h
      ) {
        return part;
      }
    }
    return null;
  }

  const handleMouseDown = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      setContextMenu(null);
      const world = screenToWorld(e.clientX, e.clientY);

      // Pan: space+drag or middle click
      if (spaceHeldRef.current || e.button === 1) {
        panningRef.current = true;
        lastMouseRef.current = { x: e.clientX, y: e.clientY };
        return;
      }

      if (e.button !== 0) return;
      const hit = hitTestPart(world.x, world.y);

      // Anchor mode: click to set anchor point on the hit part
      if (canvasMode === "anchor" && hit) {
        const img = getImage(hit.imageUrl);
        if (img) {
          const wt = buildWorldTransforms(
            activeRig?.parts ?? [],
            stateRef.current,
            Object.fromEntries(
              (activeRig?.parts ?? []).map((p) => [
                p.id,
                (p as any).scale ?? { x: 1, y: 1 },
              ]),
            ),
          )[hit.id];
          if (wt) {
            const dx = world.x - wt.x;
            const dy = world.y - wt.y;
            const cos = Math.cos(-wt.rotation);
            const sin = Math.sin(-wt.rotation);
            const localX = dx * cos - dy * sin;
            const localY = dx * sin + dy * cos;
            const anchorX = Math.max(
              0,
              Math.min(
                1,
                (localX + img.naturalWidth * hit.anchor.x * wt.scaleX) /
                (img.naturalWidth * wt.scaleX),
              ),
            );
            const anchorY = Math.max(
              0,
              Math.min(
                1,
                (localY + img.naturalHeight * hit.anchor.y * wt.scaleY) /
                (img.naturalHeight * wt.scaleY),
              ),
            );
            updatePart(hit.id, { anchor: { x: anchorX, y: anchorY } });
          }
        }
        return;
      }

      // Select mode
      if (hit) {
        setSelectedPartId(hit.id);
        setIsDragging(true);
        draggingPartRef.current = {
          id: hit.id,
          startMouseX: e.clientX,
          startMouseY: e.clientY,
          startOffsetX: hit.offset.x,
          startOffsetY: hit.offset.y,
        };
      } else {
        setSelectedPartId(null);
      }
    },
    [canvasMode, activeRig],
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (panningRef.current) {
        viewRef.current.x += e.clientX - lastMouseRef.current.x;
        viewRef.current.y += e.clientY - lastMouseRef.current.y;
        lastMouseRef.current = { x: e.clientX, y: e.clientY };
        return;
      }

      if (draggingPartRef.current) {
        const { id, startMouseX, startMouseY, startOffsetX, startOffsetY } =
          draggingPartRef.current;
        const canvas = canvasRef.current!;
        const rect = canvas.getBoundingClientRect();
        const dxScreen =
          ((e.clientX - startMouseX) * (canvas.width / rect.width)) /
          viewRef.current.scale;
        const dyScreen =
          ((e.clientY - startMouseY) * (canvas.height / rect.height)) /
          viewRef.current.scale;
        updatePart(id, {
          offset: {
            x: Math.round(startOffsetX + dxScreen),
            y: Math.round(startOffsetY + dyScreen),
          },
        });
      }
    },
    [updatePart],
  );

  const handleMouseUp = useCallback(() => {
    panningRef.current = false;
    draggingPartRef.current = null;
    setIsDragging(false);
  }, []);

  const handleContextMenu = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      e.preventDefault();
      const world = screenToWorld(e.clientX, e.clientY);
      const hit = hitTestPart(world.x, world.y);
      if (hit) setSelectedPartId(hit.id);
      setContextMenu({ x: e.clientX, y: e.clientY, partId: hit?.id ?? null });
    },
    [activeRig],
  );

  // Render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    let rafId: number;

    function render() {
      const { x: panX, y: panY, scale } = viewRef.current;
      ctx.clearRect(0, 0, canvas!.width, canvas!.height);
      drawCheckerboard(ctx, canvas!.width, canvas!.height);

      ctx.save();
      ctx.translate(canvas!.width / 2 + panX, canvas!.height / 2 + panY);
      ctx.scale(scale, scale);

      const parts = activeRig?.parts ?? [];
      const partScales = Object.fromEntries(
        parts.map((p) => [p.id, (p as any).scale ?? { x: 1, y: 1 }]),
      );
      const sorted = [...parts].sort((a, b) => a.zIndex - b.zIndex);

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

      // Apply face mappings
      if (faceData) {
        for (const part of parts) {
          const cur = stateRef.current[part.id];
          for (const m of part.mappings) {
            const raw = faceData[m.landmark] * m.sensitivity;
            const clamped = Math.max(m.clamp.min, Math.min(m.clamp.max, raw));
            cur[m.property as keyof PartState] =
              (cur[m.property as keyof PartState] as number) +
              (clamped - (cur[m.property as keyof PartState] as number)) *
              m.lerp;
          }
          // Physics
          if (part.physics) {
            const ph = part.physics;
            const parentPart = parts.find((p) => p.id === part.parentId);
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

      // Build world transforms
      const worldTransforms = buildWorldTransforms(
        parts,
        stateRef.current,
        partScales,
      );

      // Draw bones first (behind everything)
      if (showBones) {
        for (const part of parts) {
          if (!part.parentId) continue;
          const child = worldTransforms[part.id];
          const parent = worldTransforms[part.parentId];
          if (!child || !parent) continue;

          ctx.beginPath();
          ctx.moveTo(parent.x, parent.y);
          ctx.lineTo(child.x, child.y);
          ctx.strokeStyle = "rgba(255, 200, 0, 0.4)";
          ctx.lineWidth = 1 / scale;
          ctx.setLineDash([4 / scale, 4 / scale]);
          ctx.stroke();
          ctx.setLineDash([]);

          // Bone node
          ctx.beginPath();
          ctx.arc(parent.x, parent.y, 4 / scale, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(255, 200, 0, 0.6)";
          ctx.fill();
        }
      }

      // Draw parts
      for (const part of sorted) {
        const img = getImage(part.imageUrl);
        if (!img || !img.complete) continue;
        const wt = worldTransforms[part.id];
        if (!wt) continue;

        ctx.save();
        ctx.translate(wt.x, wt.y);
        ctx.rotate(wt.rotation);
        ctx.scale(wt.scaleX, wt.scaleY);

        const w = img.naturalWidth;
        const h = img.naturalHeight;
        const ax = -w * part.anchor.x;
        const ay = -h * part.anchor.y;

        ctx.drawImage(img, ax, ay, w, h);

        if (selectedPartId === part.id) {
          // Selection box
          ctx.strokeStyle = "#7c6dff";
          ctx.lineWidth = 2 / scale;
          ctx.strokeRect(ax, ay, w, h);

          // Anchor point
          ctx.beginPath();
          ctx.arc(0, 0, 6 / scale, 0, Math.PI * 2);
          ctx.fillStyle = canvasMode === "anchor" ? "#00ff88" : "#ff4d6d";
          ctx.fill();
          ctx.strokeStyle = "#fff";
          ctx.lineWidth = 1.5 / scale;
          ctx.stroke();

          // Crosshair
          ctx.beginPath();
          ctx.moveTo(-12 / scale, 0);
          ctx.lineTo(12 / scale, 0);
          ctx.moveTo(0, -12 / scale);
          ctx.lineTo(0, 12 / scale);
          ctx.strokeStyle = canvasMode === "anchor" ? "#00ff88" : "#ff4d6d";
          ctx.lineWidth = 1 / scale;
          ctx.stroke();

          // Part label
          ctx.fillStyle = "rgba(124, 109, 255, 0.9)";
          ctx.fillRect(
            ax,
            ay - 16 / scale,
            (part.label.length * 6) / scale + 8 / scale,
            14 / scale,
          );
          ctx.fillStyle = "#fff";
          ctx.font = `${10 / scale}px monospace`;
          ctx.fillText(part.label, ax + 4 / scale, ay - 5 / scale);
        }

        ctx.restore();
      }

      // Mode indicator
      if (canvasMode === "anchor") {
        ctx.fillStyle = "rgba(0,255,136,0.15)";
        ctx.fillRect(
          -canvas!.width / 2 / scale,
          -canvas!.height / 2 / scale,
          canvas!.width / scale,
          canvas!.height / scale,
        );
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    }

    render();
    return () => cancelAnimationFrame(rafId);
  }, [activeRig, faceData, selectedPartId, showBones, canvasMode]);

  function resetView() {
    viewRef.current = { x: 0, y: 0, scale: 1 };
    setZoom(1);
  }

  const getCursor = () => {
    if (spaceHeldRef.current || panningRef.current) return "grab";
    if (canvasMode === "anchor") return "crosshair";
    if (isDragging) return "move";
    return "default";
  };

  return (
    <div className="relative items-center gap-2 w-full h-full">
      {/* Toolbar */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 z-50">
        <div className="flex items-center gap-2 px-3 py-1.5 bg-card border border-border rounded-lg z-50">
          <button
            onClick={() => setCanvasMode("select")}
            title="Select & Move (click)"
            className={cn(
              "text-[10px] px-2 py-1 rounded transition-colors",
              canvasMode === "select"
                ? "bg-primary text-white"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            ▶ Select
          </button>
          <button
            onClick={() => setCanvasMode("anchor")}
            title="Edit Anchor (A key)"
            className={cn(
              "text-[10px] px-2 py-1 rounded transition-colors",
              canvasMode === "anchor"
                ? "bg-green-500 text-white"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            ⊕ Anchor
          </button>
          <div className="w-px h-4 bg-border" />
          <button
            onClick={() => setShowBones(!showBones)}
            title="Toggle bones (B key)"
            className={cn(
              "text-[10px] px-2 py-1 rounded transition-colors",
              showBones
                ? "bg-yellow-500/20 text-yellow-400"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            🦴 Bones
          </button>
          <div className="w-px h-4 bg-border" />
          <span className="text-[10px] text-muted-foreground">
            {Math.round(zoom * 100)}%
          </span>
          <button
            onClick={resetView}
            className="text-[10px] text-muted-foreground hover:text-foreground transition-colors"
          >
            Reset
          </button>
          <div className="w-px h-4 bg-border" />
          <span className="text-[10px] text-muted-foreground/50">
            Space+drag=pan · Scroll=scale/zoom · A=anchor · B=bones
          </span>
        </div>
      </div>

      <div className="relative">
        <canvas
          ref={canvasRef}
          width={838}
          height={550}
          className="rounded-lg border border-border"
          style={{ cursor: getCursor() }}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onContextMenu={handleContextMenu}
        />
        <video ref={videoRef} className="hidden" muted playsInline />

        {/* Tracking button fixed bottom right */}
        <div className="absolute bottom-3 right-3">
          <button
            onClick={() => setIsTracking(!isTracking)}
            className={cn(
              "px-3 py-1.5 rounded text-xs font-medium transition-colors",
              isTracking
                ? "bg-red-500/20 text-red-400 border border-red-500/30 hover:bg-red-500/30"
                : "bg-primary/20 text-primary border border-primary/30 hover:bg-primary/30",
            )}
          >
            {isTracking ? "⏹ Stop" : "▶ Track"}
          </button>
        </div>
      </div>

      {/* Context Menu */}
      {contextMenu && (
        <ContextMenuPanel
          x={contextMenu.x}
          y={contextMenu.y}
          partId={contextMenu.partId}
          onClose={() => setContextMenu(null)}
        />
      )}
    </div>
  );
}

function ContextMenuPanel({
  x,
  y,
  partId,
  onClose,
}: {
  x: number;
  y: number;
  partId: string | null;
  onClose: () => void;
}) {
  const {
    removePart,
    duplicatePart,
    updatePart,
    activeRig,
    setSelectedPartId,
  } = useRigStore();

  const part = activeRig?.parts.find((p) => p.id === partId);

  const items = [
    ...(part
      ? [
        {
          label: "⬆ Bring to Front",
          action: () =>
            updatePart(partId!, {
              zIndex:
                (activeRig?.parts.reduce(
                  (m, p) => Math.max(m, p.zIndex),
                  0,
                ) ?? 0) + 1,
            }),
        },
        {
          label: "⬇ Send to Back",
          action: () => updatePart(partId!, { zIndex: 0 }),
        },
        { label: "📋 Duplicate", action: () => duplicatePart(partId!) },
        {
          label: "🔄 Reset Transform",
          action: () =>
            updatePart(partId!, {
              offset: { x: 0, y: 0 },
              anchor: { x: 0.5, y: 0.5 },
              scale: { x: 1, y: 1 },
            } as any),
        },
        {
          label: "🗑 Delete",
          action: () => {
            removePart(partId!);
            setSelectedPartId(null);
          },
          danger: true,
        },
      ]
      : []),
    ...(!part
      ? [{ label: "No part selected", action: () => { }, disabled: true }]
      : []),
  ];

  return (
    <div
      className="fixed z-50 bg-card border border-border rounded-lg shadow-xl py-1 min-w-40"
      style={{ left: x, top: y }}
      onMouseLeave={onClose}
    >
      {items.map((item, i) => (
        <button
          key={i}
          onClick={() => {
            if (!item.disabled) {
              item.action();
              onClose();
            }
          }}
          className={cn(
            "w-full text-left text-xs px-3 py-1.5 transition-colors",
            item.disabled
              ? "text-muted-foreground cursor-default"
              : (item as any).danger
                ? "text-destructive hover:bg-destructive/10"
                : "text-foreground hover:bg-muted/50",
          )}
        >
          {item.label}
        </button>
      ))}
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

function drawCheckerboard(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const size = 16;
  for (let x = 0; x < w; x += size) {
    for (let y = 0; y < h; y += size) {
      ctx.fillStyle = (x / size + y / size) % 2 === 0 ? "#1a1a21" : "#222230";
      ctx.fillRect(x, y, size, size);
    }
  }
}
