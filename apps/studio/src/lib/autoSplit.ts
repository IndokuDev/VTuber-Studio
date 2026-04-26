import type { UVRegion } from "@vtuber/shared-types";

export type DetectedRegion = UVRegion & {
  suggestedLabel: string;
};

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${url}`));
    img.src = url;
  });
}

export async function autoSplitAtlas(
  imageUrl: string,
  minSize = 10,
  padding = 2,
): Promise<DetectedRegion[]> {
  const img = await loadImage(imageUrl);
  const W = img.naturalWidth;
  const H = img.naturalHeight;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);

  const { data } = ctx.getImageData(0, 0, W, H);

  // Alpha mask: 1 = has content (alpha > 10)
  const mask = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    mask[i] = data[i * 4 + 3] > 10 ? 1 : 0;
  }

  // Connected components labeling (BFS)
  const labels = new Int32Array(W * H).fill(-1);
  const bounds: { x1: number; y1: number; x2: number; y2: number }[] = [];
  let labelCount = 0;

  for (let startY = 0; startY < H; startY++) {
    for (let startX = 0; startX < W; startX++) {
      const startIdx = startY * W + startX;
      if (mask[startIdx] === 0 || labels[startIdx] !== -1) continue;

      // BFS
      const queue: number[] = [startIdx];
      labels[startIdx] = labelCount;
      let x1 = startX,
        y1 = startY,
        x2 = startX,
        y2 = startY;
      let head = 0;

      while (head < queue.length) {
        const cur = queue[head++];
        const cx = cur % W;
        const cy = Math.floor(cur / W);

        if (cx < x1) x1 = cx;
        if (cy < y1) y1 = cy;
        if (cx > x2) x2 = cx;
        if (cy > y2) y2 = cy;

        // 4-connected
        const neighbors = [
          cur - W, // up
          cur + W, // down
          cx > 0 ? cur - 1 : -1, // left
          cx < W - 1 ? cur + 1 : -1, // right
        ];

        for (const n of neighbors) {
          if (n < 0 || n >= W * H) continue;
          if (mask[n] === 1 && labels[n] === -1) {
            labels[n] = labelCount;
            queue.push(n);
          }
        }
      }

      bounds.push({ x1, y1, x2, y2 });
      labelCount++;
    }
  }

  // Convert to regions with padding, filter noise
  const regions: DetectedRegion[] = bounds
    .map((b, i) => ({
      x: Math.max(0, b.x1 - padding),
      y: Math.max(0, b.y1 - padding),
      width: Math.min(
        W - Math.max(0, b.x1 - padding),
        b.x2 - b.x1 + 1 + padding * 2,
      ),
      height: Math.min(
        H - Math.max(0, b.y1 - padding),
        b.y2 - b.y1 + 1 + padding * 2,
      ),
      suggestedLabel: `part_${i + 1}`,
    }))
    .filter((r) => r.width >= minSize && r.height >= minSize);

  // Sort by position (top-left to bottom-right)
  regions.sort((a, b) => a.y - b.y || a.x - b.x);

  // Relabel after sort
  regions.forEach((r, i) => {
    r.suggestedLabel = `part_${i + 1}`;
  });

  // Merge overlapping regions
  return mergeOverlapping(regions, 0.2);
}

function mergeOverlapping(
  regions: DetectedRegion[],
  threshold = 0.2,
): DetectedRegion[] {
  const result: DetectedRegion[] = [];

  outer: for (const r of regions) {
    for (const existing of result) {
      const ix1 = Math.max(r.x, existing.x);
      const iy1 = Math.max(r.y, existing.y);
      const ix2 = Math.min(r.x + r.width, existing.x + existing.width);
      const iy2 = Math.min(r.y + r.height, existing.y + existing.height);

      if (ix2 <= ix1 || iy2 <= iy1) continue;

      const overlapArea = (ix2 - ix1) * (iy2 - iy1);
      const minArea = Math.min(
        r.width * r.height,
        existing.width * existing.height,
      );

      if (overlapArea > minArea * threshold) {
        // Expand existing to encompass r
        const newX = Math.min(existing.x, r.x);
        const newY = Math.min(existing.y, r.y);
        existing.width =
          Math.max(existing.x + existing.width, r.x + r.width) - newX;
        existing.height =
          Math.max(existing.y + existing.height, r.y + r.height) - newY;
        existing.x = newX;
        existing.y = newY;
        continue outer;
      }
    }
    result.push({ ...r });
  }

  return result;
}

export async function generateOutlineMesh(
  imageUrl: string,
  region: UVRegion,
  atlasW: number,
  atlasH: number,
): Promise<{
  vertices: { x: number; y: number; u: number; v: number }[];
  triangles: [number, number, number][];
}> {
  // Adaptive grid: denser for larger regions
  const aspect = region.width / region.height;
  let cols = Math.max(2, Math.min(10, Math.round(Math.sqrt(24 * aspect))));
  let rows = Math.max(2, Math.min(10, Math.round(Math.sqrt(24 / aspect))));

  const vertices: { x: number; y: number; u: number; v: number }[] = [];
  const triangles: [number, number, number][] = [];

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

export async function uploadTexture(
  rigId: string,
  file: File,
): Promise<string> {
  const form = new FormData();
  form.append("texture", file, file.name);
  const res = await fetch(`/api/rigs/${rigId}/texture`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) throw new Error(`Upload failed: ${res.status}`);
  const data = await res.json();
  return data.textureUrl;
}
