const test = require("node:test"),
  assert = require("node:assert/strict");
const h = require("../web/core"),
  Bundle = require("../web/pack");
let state = 861;
function rand(n) {
  state = (1664525 * state + 1013904223) >>> 0;
  return Math.floor((state * n) / 4294967296);
}

test("Reject ambiguous rectangles, mismatched sizes and non-power-of-two images", () => {
  const frame = { x: 0, y: 2, w: 2, h: 2 };
  const meta = { frames: { bird: { frame, rotated: true } } };
  assert.equal(h.parse(meta, 4, 8).frames[0].rotated, true);
  assert.throws(() => h.parse(meta, 3, 8));
  assert.throws(() => h.parse(meta, 4096, 8));
  assert.throws(() => h.parse({ ...meta, meta: { size: { w: 4, h: 4 } } }, 4, 8));
  assert.throws(() => h.parse({ frames: [{ frame }, { frame }] }, 4, 8));
  assert.throws(() => h.parse({ frames: [{ frame: { ...frame, x: 4 } }] }, 4, 8));
  assert.throws(() => h.parse({ frames: [] }, 4, 8));
});
test("Exhaustive axis support: every integer interval of 32 texels, every level", () => {
  const M = 32;
  for (let a = 0; a < M; a++)
    for (let b = a + 1; b <= M; b++) {
      let prev;
      for (let lod = 0; lod <= 5; lod++) {
        const s = 2 ** lod;
        const q = h.guard({ x: a, y: 0, w: b - a, h: 1 }, M, M, lod);
        // An impulse contributes if its tent has positive value anywhere
        // inside the closed interval. Test every source position separately.
        for (let k = 0; k < M; k++) {
          const center = (Math.floor(k / s) + 0.5) * s,
            near = Math.min(b, Math.max(a, center));
          assert.equal(Math.abs(near - center) < s, q.x <= k && k < q.x + q.w);
        }
        if (prev) assert.ok(q.x <= prev.x && q.x + q.w >= prev.x + prev.w);
        prev = q;
      }
    }
});
function exact(g) {
  const colors = [];
  function search(k) {
    if (colors.length === g.edges.length) return true;
    for (let c = 0; c < k; c++) {
      if (g.edges[colors.length].some((j) => colors[j] === c)) continue;
      colors.push(c);
      if (search(k)) return true;
      colors.pop();
    }
    return false;
  }
  for (let k = 1; ; k++) if (search(k)) return k;
}
test("Independent chromatic number search on 640 small rectangle graphs", () => {
  for (let t = 0; t < 640; t++) {
    const rects = Array.from({ length: 2 + rand(7) }, () => ({
      x: rand(11),
      y: rand(11),
      w: 1 + rand(9),
      h: 1 + rand(9),
    }));
    const g = h.graph(rects),
      best = h.color(g),
      n = exact(g);
    assert.equal(best.pages, n);
    assert.equal(best.lower, n);
    const quick = h.color(g, 0);
    assert.ok(quick.lower <= n && quick.pages >= n);
    for (const [i, adj] of g.edges.entries())
      for (const j of adj) assert.notEqual(quick.layers[i], quick.layers[j]);
  }
});
test("A 5-cycle cannot be certified with the clique alone", () => {
  const g = {
    edges: [
      [4, 1],
      [0, 2],
      [1, 3],
      [2, 4],
      [3, 0],
    ],
    clique: [0, 1],
  };
  assert.equal(h.color(g, 0).optimal, false);
  assert.equal(h.color(g).lower, 3);
});
test("Packed byte offsets and bilinear taps agree with isolated frames including boundaries", () => {
  const W = 32,
    H = 16;
  for (let t = 0; t < 28; t++) {
    const data = Uint8Array.from({ length: W * H * 4 }, () => rand(256));
    const frames = Array.from({ length: 8 }, (_, i) => ({
      x: 8 * (i % 4) + rand(3),
      y: 8 * (i >> 2) + rand(3),
      w: 1 + rand(6),
      h: 1 + rand(6),
    }));
    const atlas = { W, H, frames },
      plan = h.analyze(atlas, t % 5),
      buf = h.payload(data, atlas, plan);
    assert.equal(buf.length, plan.bytes);
    for (const [k, f] of frames.entries()) {
      const ref = Uint8Array.from(data, (_, i) => {
        const x = Math.max(f.x, Math.min(f.x + f.w - 1, (i >> 2) % W));
        const y = Math.max(f.y, Math.min(f.y + f.h - 1, Math.floor(i / (4 * W))));
        return data[4 * (y * W + x) + (i % 4)];
      });
      const pyramid = h.pyramid(ref, W, H, plan.lod);
      for (const { level, width, height, offset } of plan.levels) {
        const start = offset + plan.layers[k] * width * height * 4,
          layer = buf.subarray(start, start + width * height * 4);
        for (const u of [0, 0.1, 0.5, 0.93, 1])
          for (const v of [0, 0.17, 0.5, 0.89, 1])
            for (let c = 0; c < 4; c++) {
              const args = [width, height, (f.x + u * f.w) / 2 ** level, (f.y + v * f.h) / 2 ** level, c];
              assert.equal(h.sample(layer, ...args), h.sample(pyramid[level], ...args));
            }
      }
    }
  }
});
test("ZIP checksum on standard vector", () =>
  assert.equal(Bundle.crc(new TextEncoder().encode("123456789")), 0xcbf43926));
