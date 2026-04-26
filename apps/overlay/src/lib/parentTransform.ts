import type { RigPart } from "@vtuber/shared-types";

export type PartState = {
  rotation: number;
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  physX: number;
  physY: number;
  physVX: number;
  physVY: number;
};

export type WorldTransform = {
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
};

// Build a map of partId → world transform, respecting parent hierarchy
export function buildWorldTransforms(
  parts: RigPart[],
  states: Record<string, PartState>,
  partScales: Record<string, { x: number; y: number }>,
): Record<string, WorldTransform> {
  const result: Record<string, WorldTransform> = {};
  const partMap = new Map(parts.map((p) => [p.id, p]));

  function getWorld(id: string, visited = new Set<string>()): WorldTransform {
    if (result[id]) return result[id];
    if (visited.has(id)) {
      // Circular reference guard
      return { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 };
    }
    visited.add(id);

    const part = partMap.get(id);
    if (!part) return { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 };

    const state = states[id] ?? {
      x: 0,
      y: 0,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
    };
    const pScale = partScales[id] ?? { x: 1, y: 1 };

    const localX = part.offset.x + (state.x ?? 0);
    const localY = part.offset.y + (state.y ?? 0);
    const localRot = state.rotation ?? 0;
    const localSX = pScale.x * (state.scaleX || 1);
    const localSY = pScale.y * (state.scaleY || 1);

    if (!part.parentId) {
      result[id] = {
        x: localX,
        y: localY,
        rotation: localRot,
        scaleX: localSX,
        scaleY: localSY,
      };
      return result[id];
    }

    const parent = getWorld(part.parentId, visited);

    // Apply parent transform to local position
    const cos = Math.cos(parent.rotation);
    const sin = Math.sin(parent.rotation);
    const worldX = parent.x + (localX * cos - localY * sin) * parent.scaleX;
    const worldY = parent.y + (localX * sin + localY * cos) * parent.scaleY;

    result[id] = {
      x: worldX,
      y: worldY,
      rotation: parent.rotation + localRot,
      scaleX: parent.scaleX * localSX,
      scaleY: parent.scaleY * localSY,
    };
    return result[id];
  }

  for (const part of parts) {
    getWorld(part.id);
  }

  return result;
}
