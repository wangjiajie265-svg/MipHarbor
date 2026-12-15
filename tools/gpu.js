"use strict";
// Run after loading the offline app. Supply the downloaded archive's loader, manifest and bytes.
function checkArray(loader, m, bytes) {
  const { atlas, data } = island(),
    { W, H, frames } = atlas;
  const N = 65,
    canvas = document.createElement("canvas");
  canvas.width = 3 * N;
  canvas.height = N;
  const gl = canvas.getContext("webgl2", {
    antialias: false,
    premultipliedAlpha: false,
    powerPreference: "high-performance",
  });
  if (!gl) throw Error("WebGL 2 unavailable");
  gl.disable(gl.DITHER);
  const ext = gl.getExtension("WEBGL_debug_renderer_info");
  const renderer = ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
  const prog = gl.createProgram();
  function attach(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh));
    gl.attachShader(prog, sh);
  }
  attach(
    gl.VERTEX_SHADER,
    `#version 300 es
 void main(){
   vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
   gl_Position=vec4(p,0.,1.);
 }`,
  );
  attach(
    gl.FRAGMENT_SHADER,
    `#version 300 es
 precision highp float;
 precision highp sampler2DArray;
 uniform sampler2DArray original,packedSheet,reference;
 uniform float side,level,pageNo,frame;
 uniform vec4 rect;
 out vec4 color;
 void main(){
   vec2 p=gl_FragCoord.xy-.5;
   int col=int(p.x/side);
   p.x-=side*float(col);
   vec2 uv=rect.xy+(rect.zw-rect.xy)*(p/(side-1.));
   if(col==0)color=textureLod(original,vec3(uv,0.),level);
   else if(col==1)color=textureLod(packedSheet,vec3(uv,pageNo),level);
   else color=textureLod(reference,vec3(uv,frame),level);
 }`,
  );
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  const loc = (s) => gl.getUniformLocation(prog, s);
  const set = (s, v) => gl.uniform1f(loc(s), v);
  function bind(name, index) {
    gl.uniform1i(loc(name), index);
    gl.activeTexture(gl.TEXTURE0 + index);
  }
  bind("packedSheet", 0);
  loader(gl, m, bytes);
  // Independent oracle. Extend each sprite over an entire page. Average all
  // four channels explicitly, independent of the production guard and mip code.
  function uploadOracle(name, index, images) {
    bind(name, index);
    const t = gl.TEXTURE_2D_ARRAY;
    gl.bindTexture(t, gl.createTexture());
    gl.texStorage3D(t, m.maximumLevel + 1, gl.RGBA8, W, H, images.length);
    gl.texParameteri(t, gl.TEXTURE_MAX_LEVEL, m.maximumLevel);
    gl.texParameteri(t, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(t, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(t, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(t, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    for (let [i, img] of images.entries()) {
      let w = W,
        h = H;
      for (let l = 0; l <= m.maximumLevel; l++) {
        gl.texSubImage3D(t, l, 0, 0, i, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, img);
        if (l === m.maximumLevel) break;
        const sums = new Uint16Array(w * h);
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++)
            for (let c = 0; c < 4; c++)
              sums[4 * (Math.floor(y / 2) * (w / 2) + Math.floor(x / 2)) + c] += img[4 * (y * w + x) + c];
        img = Uint8Array.from(sums, (n) => Math.round(n / 4));
        w /= 2;
        h /= 2;
      }
    }
  }
  uploadOracle("original", 1, [data]);
  uploadOracle(
    "reference",
    2,
    frames.map((f) => {
      const pixel = new Uint32Array(W * H),
        src = new Uint32Array(data.buffer);
      for (let i = 0; i < W * H; i++) {
        const x = Math.min(f.x + f.w - 1, Math.max(f.x, i % W));
        const y = Math.min(f.y + f.h - 1, Math.max(f.y, Math.floor(i / W)));
        pixel[i] = src[y * W + x];
      }
      return new Uint8Array(pixel.buffer);
    }),
  );
  let total = 0,
    rawDiff = 0,
    layerDiff = 0,
    maxError = 0;
  const block = new Uint8Array(3 * N * N * 4);
  set("side", N);
  for (const [i, f] of m.frames.entries()) {
    set("pageNo", f.layer);
    set("frame", i);
    gl.uniform4fv(loc("rect"), f.uv);
    for (let l = 0; l <= m.maximumLevel; l += 0.5) {
      set("level", l);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.readPixels(0, 0, N * 3, N, gl.RGBA, gl.UNSIGNED_BYTE, block);
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          let a = 0,
            b = 0;
          for (let c = 0; c < 4; c++) {
            const k = 4 * (3 * N * y + x) + c,
              ref = block[k + 8 * N];
            a = Math.max(a, Math.abs(block[k] - ref));
            b = Math.max(b, Math.abs(block[k + 4 * N] - ref));
          }
          maxError = Math.max(maxError, b);
          rawDiff += a > 0;
          layerDiff += b > 0;
          total++;
        }
    }
  }
  if (gl.getError() !== gl.NO_ERROR) throw Error("WebGL error");
  return { renderer, grid: N, maximumLevel: m.maximumLevel, total, rawDiff, layerDiff, maxError };
}
