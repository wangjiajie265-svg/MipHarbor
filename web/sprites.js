"use strict";
// Original 16-unit travel stamps. Each uses integer rectangles to keep the sample deterministic.
function island() {
  const W = 256,
    H = 256,
    data = new Uint8Array(W * H * 4),
    frames = [];
  const palettes = [
    ["Beacon", "20478c", "f85c42", "ffa76d"],
    ["Orange", "8354c6", "ff823e", "ffd477"],
    ["Sail", "159dbc", "ff7148", "ffda81"],
    ["Pines", "ffc477", "227960", "6ab363"],
    ["Shell", "f58f94", "be5884", "ffccb8"],
    ["Moon", "51458d", "ffcf52", "ffed9a"],
    ["Gull", "39bba1", "ed9b39", "ffcf78"],
    ["Peaks", "f29654", "5362a7", "ac99de"],
    ["Float", "23a8c1", "ef553c", "ff9169"],
    ["Cabin", "a3d875", "cf4355", "fc8865"],
    ["Kite", "75b9ef", "ea5184", "ffd254"],
    ["Berry", "aa79d3", "db314f", "ff6561"],
    ["Fish", "2e5ea6", "ff803e", "ffdb66"],
    ["Bloom", "188477", "ef6683", "ffafaf"],
    ["Crab", "f8c566", "dc3a49", "ff7151"],
    ["Dusk", "7a65c3", "fd6658", "ffbe72"],
  ];
  for (let id = 0; id < 16; id++) {
    const [name, B, A, D] = palettes[id],
      I = "182943",
      F = "fff4da",
      G = "1d8259",
      L = "89d658",
      S = "6edde2";
    const dx = [2, 6, 5, 4][id % 4],
      dy = [5, 3, 5, 5][id >> 2];
    const f = {
      x: (id % 4) * 64 + dx,
      y: (id >> 2) * 64 + dy,
      w: 64 - dx - (id % 4 === 2 ? 3 : 6),
      h: 64 - dy - (id >> 2 === 2 ? 2 : 6),
    };
    frames.push({ filename: name, frame: f });
    const tile = Array(256).fill(B);
    function r(x, y, w, h, color) {
      for (let j = y; j < y + h; j++)
        for (let i = x; i < x + w; i++) if (i >= 0 && j >= 0 && i < 16 && j < 16) tile[16 * j + i] = color;
    }
    function disc(x, y, n, c) {
      for (let j = -n; j <= n; j++) {
        let a = Math.floor(Math.sqrt((n + 0.27) ** 2 - j * j));
        r(x - a, y + j, a * 2 + 1, 1, c);
      }
    }
    function spark(x, y, c = F) {
      r(x - 1, y, 3, 1, c);
      r(x, y - 1, 1, 3, c);
    }
    function sea(y = 12) {
      r(0, y, 16, 5, I);
      r(0, y + 1, 5, 1, S);
      r(10, y, 5, 1, S);
      r(7, y + 2, 4, 1, F);
    }
    function pine(x, y, n) {
      r(x - 1, y - 1, 2, 3, I);
      for (let j = 0; j < n; j++) {
        let w = 1 + Math.floor(j * 0.51);
        r(x - w, y - n + j, 2 * w, 1, A);
        r(x - w, y - n + j, w, 1, D);
      }
    }
    function peak(x, y, h) {
      for (let j = 0; j < h; j++) {
        r(x - j, y + j, 2 * j + 1, 1, A);
        r(x - j, y + j, j, 1, D);
        if (j < 3) r(x - j, y + j, 2 * j + 1, 1, F);
      }
    }
    switch (id) {
      case 0:
        disc(11, 6, 4, D);
        r(6, 4, 4, 9, F);
        r(5, 10, 6, 3, F);
        r(6, 7, 4, 2, A);
        r(5, 10, 6, 2, A);
        r(5, 3, 6, 3, I);
        r(6, 4, 4, 1, "ffd352");
        r(6, 2, 4, 1, A);
        r(7, 1, 2, 1, F);
        spark(2, 6);
        sea(13);
        break;
      case 1:
        disc(8, 9, 5, A);
        disc(7, 8, 4, D);
        r(4, 8, 1, 2, F);
        r(5, 6, 2, 1, F);
        r(8, 2, 1, 4, I);
        r(9, 1, 4, 2, G);
        r(9, 2, 2, 2, L);
        spark(3, 3);
        break;
      case 2:
        r(8, 2, 1, 10, I);
        r(9, 2, 3, 1, A);
        for (let j = 0; j < 7; j++) {
          r(7 - Math.floor(j * 0.77), 4 + j, 1 + Math.floor(j * 0.77), 1, F);
          r(9, 4 + j, 1 + Math.floor(j * 0.6), 1, D);
        }
        r(2, 11, 12, 1, A);
        r(3, 12, 10, 1, A);
        sea(13);
        break;
      case 3:
        disc(11, 4, 3, F);
        pine(12, 12, 6);
        pine(6, 12, 10);
        r(0, 14, 16, 2, G);
        break;
      case 4:
        for (let j = 0; j < 10; j++) {
          let w = [4, 6, 7, 7, 7, 6, 5, 4, 3, 3][j];
          r(8 - w, j + 3, w * 2, 1, A);
          r(9 - w, j + 3, w * 2 - 2, 1, D);
          for (let n of [-1.5, -0.5, 0.5, 1.5]) r(Math.round(7.5 + (n * (10 - j)) / 3), j + 3, 1, 1, F);
        }
        r(5, 13, 6, 1, A);
        break;
      case 5:
        disc(7, 8, 5, D);
        disc(10, 6, 4, B);
        spark(12, 9);
        spark(4, 2);
        r(10, 5, 1, 1, F);
        break;
      case 6:
        r(3, 8, 9, 5, F);
        r(2, 7, 3, 3, F);
        r(8, 4, 5, 7, F);
        r(9, 3, 3, 1, F);
        r(11, 5, 1, 1, I);
        r(12, 7, 3, 1, D);
        r(4, 9, 4, 2, S);
        r(6, 13, 1, 2, A);
        r(10, 13, 1, 2, A);
        break;
      case 7:
        disc(12, 4, 2, "ffd673");
        peak(11, 5, 10);
        peak(5, 3, 12);
        r(0, 14, 16, 2, I);
        break;
      case 8:
        disc(8, 8, 6, F);
        disc(8, 8, 5, "ffdfbe");
        r(6, 2, 5, 13, A);
        r(2, 6, 13, 5, A);
        disc(8, 8, 3, I);
        disc(8, 9, 2, B);
        break;
      case 9:
        r(3, 7, 10, 7, F);
        r(10, 3, 2, 4, I);
        for (let j = 0; j < 6; j++) {
          r(7 - j, 2 + j, 2 + 2 * j, 1, A);
          r(7 - j, 2 + j, j + 1, 1, D);
        }
        r(5, 10, 3, 4, I);
        r(10, 9, 2, 2, S);
        r(0, 14, 16, 2, G);
        break;
      case 10:
        for (let j = 0; j < 10; j++) {
          let w = 5 - Math.abs(4 - j);
          r(8 - w, j + 1, w * 2, 1, j < 4 ? D : A);
          r(8, j + 1, w, 1, j < 4 ? F : D);
        }
        for (let i = 0; i < 5; i++) r(7 + Math.round(1.5 * Math.sin(i)), i + 10, 2, 1, F);
        spark(3, 11);
        break;
      case 11:
        disc(8, 8, 5, A);
        disc(7, 8, 4, D);
        r(6, 12, 5, 2, A);
        r(7, 14, 3, 1, A);
        r(5, 3, 7, 2, G);
        r(8, 1, 2, 4, L);
        for (let i = 0; i < 5; i++) r(5 + ((i * 3) % 7), 7 + (i % 2) * 3, 1, 1, F);
        break;
      case 12:
        disc(9, 8, 4, A);
        r(6, 6, 7, 5, D);
        r(11, 7, 1, 1, I);
        r(7, 5, 1, 7, F);
        for (let j = 0; j < 8; j++) r(2, 4 + j, 5 - Math.abs(4 - j), 1, A);
        r(13, 3, 2, 2, S);
        r(11, 1, 1, 1, F);
        break;
      case 13:
        r(8, 7, 1, 9, L);
        r(4, 11, 4, 2, "6cc5a1");
        r(9, 12, 4, 2, L);
        for (let i = 0; i < 6; i++)
          disc(
            8 + Math.round(Math.cos(i * 1.047) * 4),
            6 + Math.round(Math.sin(i * 1.047) * 4),
            2,
            i % 2 ? A : D,
          );
        disc(8, 6, 2, "ffda56");
        break;
      case 14:
        r(3, 7, 10, 5, A);
        r(4, 7, 8, 3, D);
        for (let x of [1, 11]) {
          r(x, 4, 4, 3, A);
          r(x + 1, 4, 2, 1, B);
          r(x + 1, 7, 1, 2, A);
          r(x, 11, 3, 2, A);
        }
        for (let x of [5, 10]) {
          r(x, 5, 2, 3, F);
          r(x, 6, 1, 1, I);
          r(x, 12, 1, 2, A);
        }
        break;
      case 15:
        disc(8, 8, 5, D);
        r(2, 8, 13, 1, A);
        r(0, 10, 16, 2, A);
        sea(11);
        spark(2, 3);
        break;
    }
    const rgb = tile.map((c) => parseInt(c, 16));
    for (let y = 0; y < f.h; y++)
      for (let x = 0; x < f.w; x++) {
        const v = rgb[Math.floor((y * 16) / f.h) * 16 + Math.floor((x * 16) / f.w)],
          i = 4 * ((f.y + y) * W + f.x + x);
        data.set([v >> 16, (v >> 8) & 255, v & 255, 255], i);
      }
  }
  return { atlas: Harbor.parse({ frames }, W, H), data };
}
