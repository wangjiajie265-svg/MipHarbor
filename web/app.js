"use strict";
const $ = (id) => document.getElementById(id);
const say = (id, s) => ($(id).textContent = s);
const cap = 96 * 1024 ** 2;
const num = (i) => String(i).padStart(2, "0");
let atlas,
  data,
  plan,
  chosen = 2,
  page = -1,
  show = true,
  revision = 0;
function mount(content, name) {
  atlas = content.atlas;
  data = content.data;
  page = -1;
  const { W, H, frames } = atlas;
  chosen = Math.min(2, frames.length - 1);
  $("lod").max = Math.min(6, Math.log2(Math.min(W, H)));
  $("lod").value = Math.min(3, +$("lod").max);
  $("ticks").replaceChildren(
    ...Array.from({ length: +$("lod").max + 1 }, (_, i) => {
      const d = document.createElement("span");
      d.textContent = i;
      return d;
    }),
  );
  say("notice", "");
  say("source", name);
  say("dims", `${W} × ${H}　/　${frames.length} 帧`);
  $("frame").replaceChildren(...frames.map((f, i) => new Option(f.name, i)));
  solve();
}
function solve() {
  plan = Harbor.analyze(atlas, +$("lod").value);
  if (page >= 0) page = plan.layers[chosen];
  const { pages, lower, optimal, lod, bytes, conflicts } = plan;
  say("current", "L" + lod);
  say("scale", "1 / " + 2 ** lod);
  say("pairs", conflicts.count);
  say("n", pages);
  say(
    "proof",
    optimal
      ? `已证最少 ${pages} 层。${pages > 1 ? "每层保护区互不重叠。" : "所有图块可共用同一层。"}`
      : `下界为 ${lower} 层，当前找到 ${pages} 层可行解。`,
  );
  say(
    "weight",
    bytes >= 1024 ** 2 ? (bytes / 1024 ** 2).toFixed(2) + " MiB" : (bytes / 1024).toFixed(1) + " KiB",
  );
  say("info", bytes > cap ? "超过 96 MiB，仅可导出清单。" : "RGBA8 · 含所有缩小级别");
  $("save").disabled = bytes > cap;
  $("layers").replaceChildren(
    ...Array.from({ length: pages + 1 }, (_, i) => {
      const b = document.createElement("button");
      b.textContent = i === 0 ? "原图" : "#" + num(i - 1);
      b.onclick = () => {
        page = i - 1;
        if (page !== -1 && plan.layers[chosen] !== page) chosen = plan.layers.indexOf(page);
        render();
      };
      return b;
    }),
  );
  render();
}
function compare(id, input) {
  const { W, H, frames } = atlas,
    f = frames[chosen],
    lod = plan.lod,
    s = 2 ** lod;
  const mip = Harbor.pyramid(input, W, H, lod)[lod],
    c = $(id);
  const step = 184 / Math.max(f.w, f.h);
  const w = (c.width = Math.max(2, Math.round(f.w * step))),
    h = (c.height = Math.max(2, Math.round(f.h * step)));
  const ctx = c.getContext("2d"),
    dst = ctx.createImageData(w, h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++)
      for (let k = 0; k < 4; k++) {
        dst.data[4 * (j * w + i) + k] = Harbor.sample(
          mip,
          W / s,
          H / s,
          (f.x + (i * f.w) / (w - 1)) / s,
          (f.y + (j * f.h) / (h - 1)) / s,
          k,
        );
      }
  ctx.putImageData(dst, 0, 0);
}
function render() {
  const { W, H, frames } = atlas;
  const a = $("atlas"),
    f = frames[chosen],
    layer = plan.layers[chosen],
    g = plan.guards[chosen];
  const extended = Harbor.base(data, atlas, plan, layer),
    hits = plan.conflicts.edges[chosen];
  $("frame").value = chosen;
  for (let b of $("layers").children) b.setAttribute("aria-pressed", b === $("layers").children[page + 1]);
  $("show").setAttribute("aria-pressed", show);
  a.width = W;
  a.height = H;
  $("tex").style.width = Math.min(100, (100 * W) / H) + "%";
  a.getContext("2d").putImageData(
    new ImageData(new Uint8ClampedArray((page < 0 ? data : extended).buffer), W, H),
    0,
    0,
  );
  const c = $("ink"),
    k = 1400 / Math.max(W, H);
  c.width = Math.round(k * W);
  c.height = Math.round(k * H);
  const ctx = c.getContext("2d");
  function outline(box, color, width, dash = []) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.strokeRect(box.x * k, box.y * k, box.w * k, box.h * k);
  }
  if (show) {
    if (page === -1)
      for (const j of hits) {
        outline(frames[j], "#fff5e6", 9);
        outline(frames[j], "#ed5140", 6, [17, 10]);
      }
    outline(g, "#2541ce", 8, [12, 6]);
  }
  outline(f, "#1737c9", 15);
  outline(f, "#a3fde1", 7);
  compare("raw", data);
  compare("fixed", extended);
  say("explain", `L${plan.lod} 双线性采样，放大显示整个图块。棋盘格表示透明区域。`);
  const rect = (q) => `(${q.x},${q.y})  ${q.w}×${q.h}`;
  say("bounds", rect(f));
  say("area", rect(g));
  say("where", "#" + num(layer));
  say("conflicts", hits.length ? `与 ${hits.length} 个图块冲突` : "这个图块没有分层冲突");
  $("neighbors").replaceChildren(
    ...hits.map((j) => {
      const b = document.createElement("button");
      b.textContent = frames[j].name;
      b.onclick = () => select(j);
      return b;
    }),
  );
}
function select(j) {
  chosen = (j + atlas.frames.length) % atlas.frames.length;
  if (page >= 0) page = plan.layers[chosen];
  render();
}
$("ink").onclick = (e) => {
  const b = e.target.getBoundingClientRect(),
    x = ((e.clientX - b.left) / b.width) * atlas.W,
    y = ((e.clientY - b.top) / b.height) * atlas.H;
  const j = atlas.frames.findIndex(
    (f, i) =>
      (page === -1 || page === plan.layers[i]) && f.x <= x && x < f.x + f.w && f.y <= y && y < f.y + f.h,
  );
  if (j >= 0) select(j);
};
$("show").onclick = () => {
  show = !show;
  render();
};
$("next").onclick = () => select(chosen + 1);
$("prev").onclick = () => select(chosen - 1);
$("frame").onchange = (e) => select(+e.target.value);
$("lod").oninput = () => {
  say("notice", "");
  solve();
};
function download(blob, name) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
$("manifest").onclick = () =>
  download(
    new Blob([JSON.stringify(Harbor.manifest(atlas, plan), null, 2)], { type: "application/json" }),
    "manifest.json",
  );
$("save").onclick = () => {
  if (plan.bytes > cap) return;
  try {
    const zip = Bundle.pack(Harbor.payload(data, atlas, plan), Harbor.manifest(atlas, plan));
    download(zip, "MipHarbor-L" + plan.lod + ".zip");
    say("notice", "已生成纹理包。请保留清单中的最大级别和原始 UV 坐标。");
  } catch {
    say("notice", "无法生成纹理包。请尝试降低缩小级别。");
  }
};
$("open").onclick = () => {
  say("notice", "请同时选择一份 PNG 图集和配套的 JSON 文件。");
  $("files").click();
};
$("files").onchange = async (e) => {
  const list = Array.from(e.target.files),
    id = ++revision;
  e.target.value = "";
  try {
    const png = list.find((f) => /\.png$/i.test(f.name)),
      meta = list.find((f) => /\.json$/i.test(f.name));
    if (list.length !== 2 || !png || !meta) throw Error("请同时选择一张 PNG 和对应的 JSON。");
    if (meta.size > 1024 ** 2 || png.size > 24 * 1024 ** 2)
      throw Error("PNG 限制为 24 MiB，JSON 限制为 1 MiB。");
    const hdr = new DataView(await png.slice(0, 24).arrayBuffer());
    if (
      hdr.byteLength < 24 ||
      hdr.getUint32(0) !== 0x89504e47 ||
      hdr.getUint32(4) !== 0x0d0a1a0a ||
      hdr.getUint32(12) !== 0x49484452
    )
      throw Error("无法识别 PNG。");
    const W = hdr.getUint32(16),
      H = hdr.getUint32(20);
    let json;
    try {
      json = JSON.parse(await meta.text());
    } catch {
      throw Error("JSON 格式有误。");
    }
    const parsed = Harbor.parse(json, W, H);
    const img = await createImageBitmap(png);
    try {
      if (id !== revision) return;
      if (img.width !== W || img.height !== H) throw Error("PNG 解码尺寸与文件头不一致。");
      const c = document.createElement("canvas");
      c.width = W;
      c.height = H;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0);
      mount({ atlas: parsed, data: new Uint8Array(ctx.getImageData(0, 0, W, H).data.buffer) }, png.name);
    } finally {
      img.close();
    }
  } catch (err) {
    if (id === revision) say("notice", err.message);
  }
};
function reset() {
  revision++;
  show = true;
  mount(island(), "Island Stamps.png");
}
$("reset").onclick = reset;
reset();
