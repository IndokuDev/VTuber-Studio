import earcut from "earcut";
import type { MeshVertex, MeshTriangle, UVRegion } from "@vtuber/shared-types";

// Generate grid mesh dari UV region
// cols x rows subdivisions untuk deformation quality
export function generateGridMesh(
  region: UVRegion,
  atlasW: number,
  atlasH: number,
  cols = 6,
  rows = 8,
): { vertices: MeshVertex[]; triangles: MeshTriangle[] } {
  const vertices: MeshVertex[] = [];
  const triangles: MeshTriangle[] = [];

  for (let row = 0; row <= rows; row++) {
    for (let col = 0; col <= cols; col++) {
      const tx = col / cols;
      const ty = row / rows;

      vertices.push({
        x: tx * region.width - region.width / 2,
        y: ty * region.height - region.height / 2,
        u: (region.x + tx * region.width) / atlasW,
        v: (region.y + ty * region.height) / atlasH,
      });
    }
  }

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const tl = row * (cols + 1) + col;
      const tr = tl + 1;
      const bl = tl + (cols + 1);
      const br = bl + 1;
      triangles.push([tl, tr, bl]);
      triangles.push([tr, br, bl]);
    }
  }

  return { vertices, triangles };
}

// Auto weight painting — distance-based
export function autoWeightPaint(
  vertices: MeshVertex[],
  bones: {
    id: string;
    headX: number;
    headY: number;
    tailX: number;
    tailY: number;
  }[],
) {
  const weights: { vertexIndex: number; boneId: string; weight: number }[] = [];

  if (bones.length === 0) return weights;

  for (let vi = 0; vi < vertices.length; vi++) {
    const v = vertices[vi];
    const dists = bones.map((b) => {
      // Distance from vertex to bone segment
      const dist = distToSegment(v.x, v.y, b.headX, b.headY, b.tailX, b.tailY);
      return { boneId: b.id, dist };
    });

    const totalInv = dists.reduce((sum, d) => sum + 1 / (d.dist + 0.001), 0);

    dists.forEach(({ boneId, dist }) => {
      const w = 1 / (dist + 0.001) / totalInv;
      if (w > 0.01) {
        weights.push({ vertexIndex: vi, boneId, weight: w });
      }
    });
  }

  return weights;
}

function distToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

// Apply bone transforms to vertices (Linear Blend Skinning)
export function applySkinning(
  baseVertices: MeshVertex[],
  bones: {
    id: string;
    headX: number;
    headY: number;
    rotation: number;
    scaleX: number;
    scaleY: number;
  }[],
  weights: { vertexIndex: number; boneId: string; weight: number }[],
): { x: number; y: number }[] {
  const result = baseVertices.map((v) => ({ x: v.x, y: v.y }));
  const boneMap = new Map(bones.map((b) => [b.id, b]));

  // Group weights by vertex
  const vWeights: Map<number, { boneId: string; weight: number }[]> = new Map();
  for (const w of weights) {
    if (!vWeights.has(w.vertexIndex)) vWeights.set(w.vertexIndex, []);
    vWeights.get(w.vertexIndex)!.push({ boneId: w.boneId, weight: w.weight });
  }

  for (const [vi, ws] of vWeights) {
    const base = baseVertices[vi];
    let nx = 0,
      ny = 0;

    for (const { boneId, weight } of ws) {
      const bone = boneMap.get(boneId);
      if (!bone) continue;
      // Rotate around bone head
      const cos = Math.cos(bone.rotation);
      const sin = Math.sin(bone.rotation);
      const dx = base.x - bone.headX;
      const dy = base.y - bone.headY;
      nx += weight * (bone.headX + dx * cos - dy * sin);
      ny += weight * (bone.headY + dx * sin + dy * cos);
    }

    result[vi] = { x: nx, y: ny };
  }

  return result;
}
