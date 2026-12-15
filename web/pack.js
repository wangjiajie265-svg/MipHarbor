"use strict";
function uploadMipHarbor(gl, manifest, bytes) {
  if (bytes.byteLength !== manifest.bytes) throw Error("Size mismatch");
  if (manifest.layers > gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS))
    throw Error("Too many texture layers");
  const target = gl.TEXTURE_2D_ARRAY,
    texture = gl.createTexture();
  gl.bindTexture(target, texture);
  gl.texStorage3D(
    target,
    manifest.maximumLevel + 1,
    gl.RGBA8,
    manifest.width,
    manifest.height,
    manifest.layers,
  );
  gl.texParameteri(target, gl.TEXTURE_MAX_LEVEL, manifest.maximumLevel);
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  for (const q of manifest.levels) {
    const block = new Uint8Array(bytes, q.offset, q.size);
    gl.texSubImage3D(
      target,
      q.level,
      0,
      0,
      0,
      q.width,
      q.height,
      manifest.layers,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      block,
    );
  }
  return texture;
}
const Bundle = (() => {
  const encoder = new TextEncoder();
  const table = Uint32Array.from({ length: 256 }, (_, i) => {
    for (let j = 0; j < 8; j++) i = i & 1 ? (i >>> 1) ^ 0xedb88320 : i >>> 1;
    return i >>> 0;
  });
  function crc(data) {
    let v = 0xffffffff;
    for (let i = 0; i < data.length; i++) v = (v >>> 8) ^ table[(v ^ data[i]) & 255];
    return (v ^ 0xffffffff) >>> 0;
  }
  function zip(files) {
    const parts = [],
      center = [];
    let size = 0,
      tail = 0;
    for (const [name, input] of files) {
      const path = encoder.encode(name);
      const data = typeof input === "string" ? encoder.encode(input) : input;
      const sum = crc(data);
      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true);
      local.setUint16(4, 20, true);
      local.setUint16(12, 0x21, true);
      local.setUint32(14, sum, true);
      local.setUint32(18, data.length, true);
      local.setUint32(22, data.length, true);
      local.setUint16(26, path.length, true);
      const record = new DataView(new ArrayBuffer(46));
      record.setUint32(0, 0x02014b50, true);
      record.setUint16(4, 20, true);
      new Uint8Array(record.buffer).set(new Uint8Array(local.buffer, 4, 26), 6);
      record.setUint32(42, size, true);
      parts.push(local.buffer, path, data);
      center.push(record.buffer, path);
      size += 30 + path.length + data.length;
      tail += 46 + path.length;
    }
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, tail, true);
    end.setUint32(16, size, true);
    return new Blob([...parts, ...center, end.buffer], { type: "application/zip" });
  }
  function pack(bytes, manifest) {
    const note = [
      "MipHarbor | WebGL 2 texture array",
      "Use load.mjs as an ES module. Pass a fresh WebGL 2 context, parsed manifest and the layers.rgba ArrayBuffer to uploadMipHarbor.",
      "The caller should use default pixel unpack state and no PIXEL_UNPACK_BUFFER.",
      "Look up a frame by its name and pass its integer layer as a flat varying or uniform.",
      "Use highp sampler2DArray and texture(sheet, vec3(uv, float(layer))).",
      "UVs are unchanged, with the top edge at v = 0. Frame rotation is recorded as stored. Reuse existing trim and rotation transforms.",
      "Keep the supplied levels and maximum level. Use clamp-to-edge, isotropic linear or trilinear filtering, and coordinates inside each frame.",
      "Bytes are decoded RGBA8 with independent byte-channel box averaging. No gamma conversion or runtime compression.",
      "manifest.json lists every guard footprint, indexed from zero. Original atlas metadata stays with your project.",
    ].join("\n");
    return zip([
      ["manifest.json", JSON.stringify(manifest, null, 2)],
      ["layers.rgba", bytes],
      ["load.mjs", "export " + uploadMipHarbor.toString() + "\n"],
      ["README.txt", note],
    ]);
  }
  return { pack, zip, crc };
})();
if (typeof module !== "undefined") module.exports = Bundle;
