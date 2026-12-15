# MipHarbor

**Move conflicting atlas sprites to different texture layers while keeping their UV coordinates.** A small offline WebGL 2 asset compiler, with a Chinese UI and an original set of 16 pixel-art stamps.

[Download MipHarbor.html](https://github.com/wangjiajie265-svg/MipHarbor/releases/download/v0.1.0/MipHarbor.html) · [Mobile view](docs/mobile.png) · [Readback test](tools/gpu.js)

![Atlas, layer picker and before/after samples](docs/preview.png)

## When to use it

A packed sheet already has animation data, tile maps or meshes that refer to fixed rectangles. At small sizes the reconstruction filter reaches other sprites or transparent gutters. [MipFence](https://spinxix.itch.io/mipfence) examines mip-level bleeding and [ExtrudeGuard](https://spinxix.itch.io/extrudeguard) works with existing space. MipHarbor asks a different question. If rectangles must stay put and the renderer can accept a layer index, how many layers will let each sprite own its entire sampling footprint?

The cost is extra texture memory and a change to the shader. A single layer can be enough even with nonzero mip levels. Lower the maximum level to see the cost change.

## 用法

1. 下载 HTML 后直接打开。用海岛邮票试试 L2 和 L3，图块位置没有移动，纹理层数从 1 变为 4。
2. 选择「导入图集」，同时选一张 PNG 和对应的 TexturePacker JSON。点选图块查看保护区和冲突对象，按层检查扩边结果。原图预览包含未经扩边的透明沟槽。
3. 下载 ZIP。清单列出每帧的层、矩形、归一化 UV、保护区和各级字节偏移。加载模块只负责创建纹理数组，原工程仍负责旋转、裁剪和动画。
4. 当独占保护区约束下的最少层数已经证实，界面会明确标记。搜索达到预算时只给可行层数和下界。文件只在浏览器中处理。

## Data and integration

Use a power-of-two PNG with axes between 2 and 2048. Supply up to 64 disjoint integer rectangles, either a frames array with filenames or an object keyed by name. Coordinates are stored pixels, top left origin. PNG ≤ 24 MiB, JSON ≤ 1 MiB. The UI caps L at the smaller of 6 and log2 of the short side. Raw texture output above 96 MiB is limited to the manifest. Texture byte counts exclude driver overhead.

```json
{"frames":{"flag":{"frame":{"x":4,"y":8,"w":16,"h":20},"rotated":false}}}
```

Extract the archive into your application. Use a fresh WebGL 2 context with default unpack state and no unpack buffer. For example, in a module served alongside the files

```js
import { uploadMipHarbor } from "./load.mjs"
const m = await fetch("./manifest.json").then(r => r.json())
const bytes = await fetch("./layers.rgba").then(r => r.arrayBuffer())
gl.activeTexture(gl.TEXTURE0)
const texture = uploadMipHarbor(gl, m, bytes)
const sprite = m.frames.find(f => f.name === "Sail")
```

Bind a highp sampler2DArray, use a uniform or flat integer layer and keep the existing normalized coordinates. The example above selects a stamp in the demo. A fragment shader can sample with `texture(sheet, vec3(uv, float(layer)))`. Set the sampler uniform to texture unit 0. Retain all supplied mip levels, their maximum and clamp-to-edge settings. The payload stores uncompressed RGBA8 ordered by level, layer, row, column, channel.

## Sampling contract

For a horizontal interval **[a,b]** of texel edges and s = 2^L, bilinear interpolation uses texel-center coordinates x/s − ½. Contributors of positive weight span indices floor(a/s − ½) through ceil(b/s − ½) inclusive, clamped to the image. Lift each index i to the base interval [is,(i+1)s) and repeat vertically. This gives a half-open rectangle. Aligned 2×2 box footprints at earlier levels are nested inside it. The closed UV domain includes all four corners.

* Two overlapping footprints need separate layers under the exclusive ownership rule, even when their colors coincide. A clique of axis-aligned rectangles contains a common pixel. Enumerating pairs of lower endpoints finds a maximum clique and a witness pixel. Its indices in the manifest are zero-based.
* A saturation-degree greedy coloring sets an upper bound. A symmetry-reduced search fixing the clique tries smaller colorings, with a budget of 45,000 recursive visits. Infeasibility at the next smaller count can strengthen the bound beyond clique size.
* Each occupied guard gets the nearest edge color of its own sprite. Repeated per-channel box averages round halves up. Every bilinear contributor then agrees with extending that sprite over its own full page. Trilinear interpolation between protected levels shares this property.

This argument assumes exact coordinates inside the stored frame, isotropic filters and the supplied mip chain. UV overshoot, anisotropic footprints, recompressed textures, other mip filters and out-of-range coordinates need separate analysis. Canvas decoding can change hidden RGB under transparency. Averaging operates on independent byte channels without linear-light or alpha weighting. Halos already inside the sprite remain. The layer count claim applies only to disjoint footprints at fixed UVs.

## Validation

```sh
python build.py
node --test tests/core.test.js
python -m pip install playwright
python -m playwright install chromium
python tests/browser.py
python tools/gpu.py
```

The last command is optional and needs WebGL 2. On Windows, add `--channel msedge` for installed Edge. The test downloads the app's demo ZIP, imports its loader and samples the packed array, a raw sheet and a separate reference page per sprite. The reference code extends each sprite across the entire atlas and independently accumulates its mip levels. The grid includes both edges of each axis.

| Island stamps, L0 to L3 in 0.5 steps | Observed |
| --- | ---: |
| Samples (16 × 7 × 65 × 65) | 473,200 |
| Raw samples different from reference | 126,202 |
| Compiled samples different from reference | 0 |
| Largest compiled RGBA byte error | 0 |

One run on Edge, ANGLE D3D11, NVIDIA GeForce RTX 5090 Laptop GPU. Counts include transparent gutter effects. Device and precision differences are possible. Other tests enumerate axis support, cross-check 640 small graphs against an independent color search, compare randomized RGBA footprints to isolated sprites and exercise import, export, CRC and mobile layout offline.

MIT. All demo stamps are drawn in [web/sprites.js](web/sprites.js).
