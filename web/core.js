"use strict";
const Harbor = (() => {
  const validSize = (n) => Number.isInteger(n) && n >= 2 && n <= 2048 && (n & (n - 1)) === 0;
  const intersects = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  function parse(meta, W, H) {
    if (!validSize(W) || !validSize(H)) throw Error("图集宽高须为 2–2048 之间的 2 的幂。");
    if (!meta?.frames || typeof meta.frames !== "object") throw Error("请选择包含 frames 的图集 JSON。");
    if (meta.meta?.size && (meta.meta.size.w !== W || meta.meta.size.h !== H))
      throw Error("元数据尺寸和 PNG 不匹配。");
    const rows = Object.entries(meta.frames);
    if (!rows.length || rows.length > 64) throw Error("每张图集支持 1–64 个矩形图块。");
    const frames = [];
    for (const [name, entry] of rows) {
      const key = Array.isArray(meta.frames) ? (entry?.filename ?? name) : name;
      if (typeof key !== "string" || !key || key.length > 180 || frames.some((q) => q.name === key))
        throw Error("图块名称缺失或重复。");
      const { x, y, w, h } = entry?.frame || {};
      if (
        ![x, y, w, h].every(Number.isInteger) ||
        x < 0 ||
        y < 0 ||
        w <= 0 ||
        h <= 0 ||
        x + w > W ||
        y + h > H
      )
        throw Error("存在无效或越界矩形。");
      const rect = { name: key, x, y, w, h, rotated: !!entry.rotated };
      if (frames.some((q) => intersects(q, rect))) throw Error("源矩形有重叠，无法确定像素所有权。");
      frames.push(rect);
    }
    return { W, H, frames };
  }
  // Coordinates are texel edges. At mip L, the sample coordinate relative
  // to texel centers is x / 2^L - 0.5. Lift its full bilinear support back
  // through aligned 2x2 box filters to base-level half-open rectangles.
  function guard(f, W, H, lod) {
    const s = 2 ** lod;
    function axis(x, n, M) {
      const start = Math.max(0, Math.floor(x / s - 0.5) * s);
      const end = Math.min(M, (Math.ceil((x + n) / s - 0.5) + 1) * s);
      return [start, end - start];
    }
    const [x, w] = axis(f.x, f.w, W),
      [y, h] = axis(f.y, f.h, H);
    return { x, y, w, h };
  }
  function graph(rects) {
    const edges = rects.map(() => []);
    let count = 0;
    for (let i = 0; i < rects.length; i++)
      for (let j = 0; j < i; j++)
        if (intersects(rects[i], rects[j])) {
          edges[i].push(j);
          edges[j].push(i);
          count++;
        }
    // Axis-aligned rectangles in a clique share a point. The largest lower
    // bounds of their two axes give one witness for that clique.
    let clique = [],
      at = null;
    for (const { x } of rects)
      for (const { y } of rects) {
        const hit = [];
        for (let i = 0; i < rects.length; i++) {
          const f = rects[i];
          if (x >= f.x && x < f.x + f.w && y >= f.y && y < f.y + f.h) hit.push(i);
        }
        if (hit.length > clique.length) {
          clique = hit;
          at = [x, y];
        }
      }
    return { edges, clique, at, count };
  }
  function color(g, limit = 45000) {
    const n = g.edges.length,
      labels = new Int16Array(n).fill(-1);
    g.clique.forEach((v, i) => (labels[v] = i));
    const stamp = new Int32Array(n);
    let counter = 0,
      visited = 0;
    function pick() {
      let best = -1,
        score = -1;
      for (let i = 0; i < n; i++) {
        if (labels[i] !== -1) continue;
        const mark = ++counter;
        let weight = g.edges[i].length;
        for (const j of g.edges[i]) {
          const k = labels[j];
          if (k !== -1 && stamp[k] !== mark) {
            stamp[k] = mark;
            weight += n + 1;
          }
        }
        if (weight > score) {
          score = weight;
          best = i;
        }
      }
      return best;
    }
    function available(i, k) {
      for (const j of g.edges[i]) if (labels[j] === k) return false;
      return true;
    }
    let i;
    while ((i = pick()) >= 0) {
      let c = 0;
      while (!available(i, c)) c++;
      labels[i] = c;
    }
    let best = [...labels],
      upper = Math.max(...best) + 1,
      lower = g.clique.length;
    function feasible(max, used) {
      if (++visited > limit) return null;
      const v = pick();
      if (v < 0) return [...labels];
      for (let c = 0; c < Math.min(max, used + 1); c++)
        if (available(v, c)) {
          labels[v] = c;
          const result = feasible(max, Math.max(c + 1, used));
          labels[v] = -1;
          if (result !== false) return result;
        }
      return false;
    }
    while (upper > lower) {
      labels.fill(-1);
      g.clique.forEach((v, i) => (labels[v] = i));
      const solution = feasible(upper - 1, g.clique.length);
      if (solution === null) break;
      if (!solution) {
        lower = upper;
        break;
      }
      best = solution;
      upper = Math.max(...best) + 1;
    }
    return { layers: best, pages: upper, lower, optimal: upper === lower, visited };
  }
  function analyze(atlas, lod, limit) {
    const { W, H, frames } = atlas;
    if (!Number.isInteger(lod) || lod < 0 || lod > Math.log2(Math.min(W, H)))
      throw Error("缩小级别超出范围。");
    const guards = frames.map((f) => guard(f, W, H, lod));
    const g = graph(guards),
      c = color(g, limit);
    const levels = [];
    let offset = 0;
    for (let l = 0; l <= lod; l++) {
      const width = W >> l,
        height = H >> l,
        size = width * height * 4 * c.pages;
      levels.push({ level: l, width, height, size, offset });
      offset += size;
    }
    return { ...c, guards, levels, lod, bytes: offset, conflicts: g };
  }
  function base(input, atlas, plan, page) {
    const { W, H, frames } = atlas;
    if (input.length !== W * H * 4) throw Error("RGBA 长度与图集尺寸不一致。");
    const pixels = new Uint8Array(W * H * 4);
    for (let j = 0; j < frames.length; j++)
      if (plan.layers[j] === page) {
        const f = frames[j],
          g = plan.guards[j];
        for (let y = g.y; y < g.y + g.h; y++) {
          const row = Math.max(f.y, Math.min(y, f.y + f.h - 1)) * W;
          for (let x = g.x; x < g.x + g.w; x++) {
            const i = 4 * (row + Math.max(f.x, Math.min(x, f.x + f.w - 1))),
              out = 4 * (y * W + x);
            pixels[out] = input[i];
            pixels[out + 1] = input[i + 1];
            pixels[out + 2] = input[i + 2];
            pixels[out + 3] = input[i + 3];
          }
        }
      }
    return pixels;
  }
  function down(input, W, H) {
    const dst = new Uint8Array(W * H);
    let k = 0;
    for (let y = 0; y < H; y += 2)
      for (let x = 0; x < W; x += 2) {
        const i = 4 * (y * W + x),
          j = i + 4 * W;
        for (let c = 0; c < 4; c++)
          dst[k++] = (input[i + c] + input[i + c + 4] + input[j + c] + input[j + c + 4] + 2) >> 2;
      }
    return dst;
  }
  function pyramid(data, W, H, lod) {
    const levels = [data];
    for (let i = 0; i < lod; i++) levels.push(down(levels[i], W >> i, H >> i));
    return levels;
  }
  function payload(input, atlas, plan) {
    const out = new Uint8Array(plan.bytes);
    for (let i = 0; i < plan.pages; i++) {
      let block = base(input, atlas, plan, i);
      for (const q of plan.levels) {
        if (q.level) block = down(block, 2 * q.width, 2 * q.height);
        out.set(block, q.offset + i * q.width * q.height * 4);
      }
    }
    return out;
  }
  function sample(data, W, H, x, y, c) {
    const ax = Math.floor(x - 0.5),
      ay = Math.floor(y - 0.5),
      dx = x - 0.5 - ax,
      dy = y - 0.5 - ay;
    const x0 = Math.max(0, Math.min(W - 1, ax)),
      x1 = Math.min(W - 1, Math.max(0, ax + 1));
    const y0 = Math.max(0, Math.min(H - 1, ay)),
      y1 = Math.min(H - 1, Math.max(0, ay + 1));
    const a = data[4 * (y0 * W + x0) + c] * (1 - dx) + data[4 * (y0 * W + x1) + c] * dx;
    const b = data[4 * (y1 * W + x0) + c] * (1 - dx) + data[4 * (y1 * W + x1) + c] * dx;
    return a * (1 - dy) + b * dy;
  }
  function manifest(atlas, plan) {
    return {
      version: 1,
      texture: "layers.rgba",
      format: "RGBA8",
      origin: "top-left",
      layout: "level-layer-row-column-channel",
      width: atlas.W,
      height: atlas.H,
      bytes: plan.bytes,
      layers: plan.pages,
      maximumLevel: plan.lod,
      levels: plan.levels,
      optimal: plan.optimal,
      lower: plan.lower,
      clique: plan.conflicts.clique,
      point: plan.conflicts.at,
      frames: atlas.frames.map((f, i) => ({
        ...f,
        layer: plan.layers[i],
        guard: plan.guards[i],
        uv: [f.x / atlas.W, f.y / atlas.H, (f.x + f.w) / atlas.W, (f.y + f.h) / atlas.H],
      })),
    };
  }
  return {
    parse,
    guard,
    intersects,
    graph,
    color,
    analyze,
    base,
    down,
    pyramid,
    payload,
    sample,
    manifest,
  };
})();
if (typeof module !== "undefined") module.exports = Harbor;
