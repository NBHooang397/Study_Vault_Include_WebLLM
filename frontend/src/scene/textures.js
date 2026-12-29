// frontend/src/scene/textures.js
// Procedural vintage science textbook & papercraft CanvasTextures
import * as THREE from 'three';

export const ROMANS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

export const BOOK_PALETTES = [
  { cloth: '#9a7026', dark: '#6d4e16', foil: '#f3d997', label: 'Ochre' },
  { cloth: '#4c624d', dark: '#334234', foil: '#e6d9b5', label: 'Sage' },
  { cloth: '#b07d1b', dark: '#7e570e', foil: '#f5dc99', label: 'Mustard' },
  { cloth: '#8b4335', dark: '#5e2b21', foil: '#f0d7b5', label: 'Terracotta' },
  { cloth: '#395064', dark: '#243442', foil: '#dde5ed', label: 'Slate' },
];

export function getBookPalette(index) {
  return BOOK_PALETTES[index % BOOK_PALETTES.length];
}

export function cleanBookTitle(raw) {
  return String(raw || '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim();
}

export function shortBookTitle(raw) {
  const s = cleanBookTitle(raw);
  const parts = s.split(/\s*-\s*/);
  if (parts.length > 1 && parts[parts.length - 1].length >= 6) {
    return parts[parts.length - 1].trim();
  }
  return s;
}

export function cleanDeckTitle(raw) {
  return String(raw || '')
    .normalize('NFC')
    .replace(/\[Autosaved\]/gi, '')
    .replace(/\.\./g, '.')
    .replace(/\s+/g, ' ')
    .replace(/^\d+\.\s*\./, (m) => m.replace(/\.\s*\./, '. '))
    .trim();
}

function seededRand(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return [canvas, canvas.getContext('2d')];
}

function toTexture(canvas, { colorSpace = THREE.SRGBColorSpace, repeat = null } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = colorSpace;
  tex.anisotropy = 8;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  tex.needsUpdate = true;
  return tex;
}

function wrapText(ctx, text, maxWidth) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawClothGrain(ctx, w, h, seed, alpha = 0.08) {
  const rand = seededRand(seed);
  ctx.save();
  for (let y = 0; y < h; y += 3) {
    ctx.fillStyle = rand() > 0.5 ? `rgba(255,245,220,${alpha * 0.45})` : `rgba(20,12,4,${alpha * 0.55})`;
    ctx.fillRect(0, y, w, 1);
  }
  for (let x = 0; x < w; x += 4) {
    ctx.fillStyle = rand() > 0.5 ? `rgba(255,245,220,${alpha * 0.35})` : `rgba(20,12,4,${alpha * 0.45})`;
    ctx.fillRect(x, 0, 1, h);
  }
  ctx.restore();
}

function drawParchmentBase(ctx, w, h, side = 'right', seed = 42) {
  const rand = seededRand(seed);
  // Warm aged parchment base matching Every Reaction reference
  ctx.fillStyle = '#f2e5c9';
  ctx.fillRect(0, 0, w, h);

  // Soft warm radial center highlight
  const rad = ctx.createRadialGradient(w * 0.5, h * 0.48, w * 0.08, w * 0.5, h * 0.5, w * 0.78);
  rad.addColorStop(0, 'rgba(252, 245, 228, 0.75)');
  rad.addColorStop(0.55, 'rgba(241, 226, 194, 0.25)');
  rad.addColorStop(1, 'rgba(181, 145, 92, 0.38)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, w, h);

  // Subtle organic cloud patches (tea/age staining)
  for (let i = 0; i < 18; i++) {
    const cx = rand() * w;
    const cy = rand() * h;
    const r = (0.08 + rand() * 0.16) * Math.max(w, h);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    const tone = rand() > 0.35 ? 'rgba(176, 134, 72, 0.075)' : 'rgba(255, 250, 238, 0.09)';
    g.addColorStop(0, tone);
    g.addColorStop(1, 'rgba(176, 134, 72, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }

  // Edge yellowing / gentle border darkening
  const edge = Math.round(w * 0.06);
  const topG = ctx.createLinearGradient(0, 0, 0, edge);
  topG.addColorStop(0, 'rgba(148, 108, 56, 0.28)');
  topG.addColorStop(1, 'rgba(148, 108, 56, 0)');
  ctx.fillStyle = topG;
  ctx.fillRect(0, 0, w, edge);

  const botG = ctx.createLinearGradient(0, h, 0, h - edge);
  botG.addColorStop(0, 'rgba(140, 100, 50, 0.32)');
  botG.addColorStop(1, 'rgba(140, 100, 50, 0)');
  ctx.fillStyle = botG;
  ctx.fillRect(0, h - edge, w, edge);

  // Outer edge vignette
  if (side === 'left') {
    const outG = ctx.createLinearGradient(0, 0, edge * 1.1, 0);
    outG.addColorStop(0, 'rgba(140, 100, 50, 0.30)');
    outG.addColorStop(1, 'rgba(140, 100, 50, 0)');
    ctx.fillStyle = outG;
    ctx.fillRect(0, 0, edge * 1.1, h);

    // Inner gutter shadow on right side
    const spG = ctx.createLinearGradient(w, 0, w - w * 0.14, 0);
    spG.addColorStop(0, 'rgba(66, 44, 20, 0.34)');
    spG.addColorStop(0.35, 'rgba(84, 58, 28, 0.13)');
    spG.addColorStop(1, 'rgba(84, 58, 28, 0)');
    ctx.fillStyle = spG;
    ctx.fillRect(w - w * 0.14, 0, w * 0.14, h);
  } else {
    const outG = ctx.createLinearGradient(w, 0, w - edge * 1.1, 0);
    outG.addColorStop(0, 'rgba(140, 100, 50, 0.30)');
    outG.addColorStop(1, 'rgba(140, 100, 50, 0)');
    ctx.fillStyle = outG;
    ctx.fillRect(w - edge * 1.1, 0, edge * 1.1, h);

    // Inner gutter shadow on left side
    const spG = ctx.createLinearGradient(0, 0, w * 0.14, 0);
    spG.addColorStop(0, 'rgba(66, 44, 20, 0.34)');
    spG.addColorStop(0.35, 'rgba(84, 58, 28, 0.13)');
    spG.addColorStop(1, 'rgba(84, 58, 28, 0)');
    ctx.fillStyle = spG;
    ctx.fillRect(0, 0, w * 0.14, h);
  }

  // Delicate foxing specks
  for (let i = 0; i < 65; i++) {
    const fx = rand() * w;
    const fy = rand() * h;
    const fr = 1 + rand() * 3.8;
    ctx.fillStyle = `rgba(148, 104, 46, ${0.06 + rand() * 0.16})`;
    ctx.beginPath();
    ctx.arc(fx, fy, fr, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function createSageDeskTexture() {
  const [canvas, ctx] = makeCanvas(512, 512);
  const rand = seededRand(101);
  ctx.fillStyle = '#809183';
  ctx.fillRect(0, 0, 512, 512);

  // Soft matte variation
  for (let i = 0; i < 30; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 40 + rand() * 110;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const col = rand() > 0.5 ? 'rgba(155, 172, 156, 0.08)' : 'rgba(92, 108, 95, 0.09)';
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(128, 145, 131, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Fine matte linen weave
  ctx.fillStyle = 'rgba(255, 255, 250, 0.028)';
  for (let y = 0; y < 512; y += 2) {
    ctx.fillRect(0, y, 512, 1);
  }
  ctx.fillStyle = 'rgba(20, 30, 22, 0.025)';
  for (let x = 0; x < 512; x += 3) {
    ctx.fillRect(x, 0, 1, 512);
  }

  return toTexture(canvas, { repeat: [4, 3] });
}

export function createWoodTexture(base = '#6d4c32', dark = '#4b321f', seed = 202) {
  const [canvas, ctx] = makeCanvas(512, 512);
  const rand = seededRand(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y += 2) {
    const wave = Math.sin(y * 0.032) * 0.5 + Math.sin(y * 0.09 + rand() * 0.5) * 0.25;
    const a = 0.06 + (wave * 0.5 + 0.5) * 0.14;
    ctx.fillStyle = dark;
    ctx.globalAlpha = a;
    ctx.fillRect(0, y, 512, 1.5 + rand() * 1.5);
  }
  ctx.globalAlpha = 1;
  return toTexture(canvas, { repeat: [1, 1] });
}

export function createLabTileTexture() {
  const [canvas, ctx] = makeCanvas(512, 512);
  const half = 256;
  // Subtle warm-sage stone checkerboard lab floor tiles
  ctx.fillStyle = '#c5c9be';
  ctx.fillRect(0, 0, 512, 512);
  ctx.fillStyle = '#b1b7ac';
  ctx.fillRect(0, 0, half, half);
  ctx.fillRect(half, half, half, half);

  const rand = seededRand(404);
  for (let i = 0; i < 42; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,252,244,0.06)' : 'rgba(54,62,56,0.05)';
    ctx.beginPath();
    ctx.arc(rand() * 512, rand() * 512, 18 + rand() * 44, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine grout lines
  ctx.strokeStyle = 'rgba(72, 76, 68, 0.34)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 508, 508);
  ctx.beginPath();
  ctx.moveTo(half, 0);
  ctx.lineTo(half, 512);
  ctx.moveTo(0, half);
  ctx.lineTo(512, half);
  ctx.stroke();

  return toTexture(canvas, { repeat: [10, 8] });
}

export function createLabWallTexture() {
  const [canvas, ctx] = makeCanvas(512, 512);
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#e3ddce');
  g.addColorStop(0.55, '#d9d2c0');
  g.addColorStop(1, '#c8c0ac');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  const rand = seededRand(505);
  for (let i = 0; i < 30; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 40 + rand() * 120;
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, rand() > 0.5 ? 'rgba(255,250,238,0.08)' : 'rgba(130,118,96,0.07)');
    rg.addColorStop(1, 'rgba(220,212,194,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  return toTexture(canvas, { repeat: [3, 1] });
}

export function createPageEdgeTexture() {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = seededRand(303);
  ctx.fillStyle = '#e7dcc2';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    ctx.fillStyle = rand() > 0.45 ? 'rgba(138, 108, 66, 0.22)' : 'rgba(255, 250, 236, 0.42)';
    ctx.fillRect(0, y, 256, 1);
  }
  return toTexture(canvas);
}

export function createWindowGoboTexture() {
  const [canvas, ctx] = makeCanvas(1024, 1024);
  ctx.clearRect(0, 0, 1024, 1024);

  // Soft afternoon diagonal window mullion bars (matching Every Reaction reference)
  ctx.save();
  ctx.filter = 'blur(8px)';
  ctx.fillStyle = 'rgba(28, 36, 28, 0.46)';

  // Outer frame edge shadows
  ctx.fillRect(0, 0, 1024, 46);
  ctx.fillRect(0, 978, 1024, 46);

  // Diagonal sunlight bars (shadow strips)
  ctx.translate(512, 512);
  ctx.rotate(-0.46);
  ctx.fillRect(-750, -340, 1500, 54);
  ctx.fillRect(-750, -40, 1500, 38);
  ctx.fillRect(-750, 290, 1500, 58);

  ctx.fillRect(-460, -750, 48, 1500);
  ctx.fillRect(10, -750, 34, 1500);
  ctx.fillRect(420, -750, 52, 1500);
  ctx.restore();

  // Organic botanical branch & leaf silhouette on right edge (like Every Reaction!)
  ctx.save();
  ctx.filter = 'blur(11px)';
  ctx.fillStyle = 'rgba(24, 34, 24, 0.42)';

  // Main stem curve
  ctx.lineWidth = 22;
  ctx.strokeStyle = 'rgba(24, 34, 24, 0.42)';
  ctx.beginPath();
  ctx.moveTo(980, 160);
  ctx.quadraticCurveTo(850, 420, 740, 680);
  ctx.quadraticCurveTo(690, 810, 650, 990);
  ctx.stroke();

  const leaves = [
    [910, 210, 78, 28, -0.5],
    [955, 290, 70, 26, 0.3],
    [835, 360, 86, 30, -0.7],
    [890, 450, 78, 29, 0.25],
    [775, 515, 92, 34, -0.55],
    [835, 620, 86, 32, 0.15],
    [710, 675, 95, 36, -0.6],
    [775, 780, 82, 30, 0.2],
    [665, 845, 90, 32, -0.4],
  ];
  for (const [lx, ly, rx, ry, rot] of leaves) {
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  return toTexture(canvas);
}

export function createBookCoverTexture(book, palette, roman) {
  const [canvas, ctx] = makeCanvas(512, 680);
  const title = shortBookTitle(book?.title || 'Tập tài liệu');
  const count = book?.decks?.length || 0;

  ctx.fillStyle = palette.cloth;
  ctx.fillRect(0, 0, 512, 680);

  // Subtle top-to-bottom cloth shading
  const shade = ctx.createLinearGradient(0, 0, 512, 680);
  shade.addColorStop(0, 'rgba(255, 244, 214, 0.14)');
  shade.addColorStop(0.55, 'rgba(0, 0, 0, 0)');
  shade.addColorStop(1, 'rgba(20, 12, 4, 0.28)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 512, 680);

  drawClothGrain(ctx, 512, 680, roman.charCodeAt(0) * 17, 0.1);

  // Spine crease line on left
  ctx.fillStyle = 'rgba(20, 12, 4, 0.28)';
  ctx.fillRect(28, 0, 4, 680);

  // Gold foil double border
  ctx.strokeStyle = palette.foil;
  ctx.lineWidth = 3;
  ctx.strokeRect(50, 42, 424, 596);
  ctx.lineWidth = 1.2;
  ctx.strokeRect(60, 52, 404, 576);

  // Ornamental corner dots
  ctx.fillStyle = palette.foil;
  for (const [cx, cy] of [[60, 52], [464, 52], [60, 628], [464, 628]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Volume Roman numeral
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = palette.foil;
  ctx.font = '500 26px "Newsreader", Georgia, serif';
  ctx.fillText(`TẬP ${roman}`, 262, 132);

  // Small ink rule
  ctx.fillRect(202, 160, 120, 1.5);

  // Title
  ctx.font = '600 40px "Newsreader", Georgia, serif';
  const lines = wrapText(ctx, title, 340).slice(0, 4);
  const startY = 300 - ((lines.length - 1) * 50) / 2;
  lines.forEach((ln, i) => {
    ctx.fillText(ln, 262, startY + i * 50);
  });

  // Minimal geometric science emblem (fine foil rings)
  ctx.strokeStyle = palette.foil;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(262, 468, 28, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(262, 468, 12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillRect(262 - 42, 468, 12, 1.5);
  ctx.fillRect(262 + 30, 468, 12, 1.5);

  // Deck count caption
  ctx.font = '400 18px "IBM Plex Mono", monospace';
  ctx.fillText(`${count} chương tài liệu`, 262, 565);

  return toTexture(canvas);
}

export function createBookSpineTexture(book, palette, roman) {
  const [canvas, ctx] = makeCanvas(256, 1024);
  const title = shortBookTitle(book?.title || 'Tài liệu');

  ctx.fillStyle = palette.dark;
  ctx.fillRect(0, 0, 256, 1024);

  // Cylindrical spine lighting shading
  const curve = ctx.createLinearGradient(0, 0, 256, 0);
  curve.addColorStop(0, 'rgba(0,0,0,0.38)');
  curve.addColorStop(0.24, 'rgba(255,246,222,0.16)');
  curve.addColorStop(0.76, 'rgba(255,246,222,0.06)');
  curve.addColorStop(1, 'rgba(0,0,0,0.40)');
  ctx.fillStyle = curve;
  ctx.fillRect(0, 0, 256, 1024);

  drawClothGrain(ctx, 256, 1024, roman.charCodeAt(0) * 31, 0.08);

  // Raised gold horizontal spine bands
  ctx.fillStyle = palette.foil;
  for (const y of [58, 74, 178, 846, 932, 948]) {
    ctx.fillRect(16, y, 224, y === 58 || y === 948 ? 6 : 3);
  }

  // Bold luminous Roman numeral at top
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.font = '600 60px "Newsreader", Georgia, serif';
  ctx.fillText(roman, 129, 130);
  ctx.fillStyle = '#fff2cc';
  ctx.fillText(roman, 128, 128);
  ctx.restore();

  // High-contrast vintage parchment spine label plaque
  const labelX = 28;
  const labelY = 212;
  const labelW = 200;
  const labelH = 600;
  ctx.fillStyle = '#f4ead2';
  ctx.fillRect(labelX, labelY, labelW, labelH);

  // Subtle parchment shading on label
  const lShade = ctx.createLinearGradient(labelX, 0, labelX + labelW, 0);
  lShade.addColorStop(0, 'rgba(130, 96, 52, 0.22)');
  lShade.addColorStop(0.18, 'rgba(255,255,255,0)');
  lShade.addColorStop(0.82, 'rgba(255,255,255,0)');
  lShade.addColorStop(1, 'rgba(130, 96, 52, 0.22)');
  ctx.fillStyle = lShade;
  ctx.fillRect(labelX, labelY, labelW, labelH);

  // Double dark-ink border on parchment plaque
  ctx.strokeStyle = '#3a2918';
  ctx.lineWidth = 4;
  ctx.strokeRect(labelX + 8, labelY + 8, labelW - 16, labelH - 16);
  ctx.strokeStyle = palette.cloth;
  ctx.lineWidth = 2;
  ctx.strokeRect(labelX + 16, labelY + 16, labelW - 32, labelH - 32);

  // Crisp dark-ink rotated Vietnamese title centered inside plaque (supports 2 lines!)
  ctx.save();
  ctx.translate(128, labelY + labelH / 2);
  ctx.rotate(Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1b1209';
  ctx.font = '600 38px "Plus Jakarta Sans", sans-serif';
  const lines = wrapText(ctx, title, labelH - 76).slice(0, 2);
  if (lines.length === 1) {
    ctx.fillText(lines[0], 0, 0);
  } else {
    ctx.fillText(lines[0], 0, -24);
    ctx.fillText(lines[1], 0, 24);
  }
  ctx.restore();

  // Bottom foil dot ornament
  ctx.fillStyle = palette.foil;
  ctx.beginPath();
  ctx.arc(128, 890, 9, 0, Math.PI * 2);
  ctx.fill();

  const tex = toTexture(canvas);
  tex.anisotropy = 16;
  return tex;
}

function drawInkScienceIcon(ctx, type, cx, cy, size = 24) {
  ctx.save();
  ctx.strokeStyle = '#2d2217';
  ctx.fillStyle = '#2d2217';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (type === 'petri') {
    ctx.beginPath();
    ctx.arc(cx, cy, size, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx - 7, cy - 5, 3, 0, Math.PI * 2);
    ctx.arc(cx + 8, cy + 4, 4, 0, Math.PI * 2);
    ctx.arc(cx + 3, cy - 9, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'bacterium') {
    ctx.beginPath();
    ctx.roundRect(cx - size * 0.9, cy - size * 0.42, size * 1.8, size * 0.84, size * 0.42);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + size * 0.9, cy);
    ctx.quadraticCurveTo(cx + size * 1.25, cy - 8, cx + size * 1.45, cy + 4);
    ctx.stroke();
  } else if (type === 'virus') {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 - Math.PI / 6;
      const x = cx + Math.cos(a) * size * 0.72;
      const y = cy + Math.sin(a) * size * 0.72;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * size * 0.65, cy + Math.sin(a) * size * 0.65);
      ctx.lineTo(cx + Math.cos(a) * size * 1.05, cy + Math.sin(a) * size * 1.05);
      ctx.stroke();
    }
  } else if (type === 'lens') {
    ctx.beginPath();
    ctx.arc(cx - 4, cy - 4, size * 0.66, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + size * 0.3, cy + size * 0.3);
    ctx.lineTo(cx + size * 0.95, cy + size * 0.95);
    ctx.stroke();
  }
  ctx.restore();
}

export function createGuidePageTexture(book, palette, roman) {
  const w = 768;
  const h = 1024;
  const [canvas, ctx] = makeCanvas(w, h);
  drawParchmentBase(ctx, w, h, 'left', 11 + roman.charCodeAt(0));

  // Faint vintage coffee-ring stain in upper-left (just like Every Reaction reference!)
  ctx.save();
  ctx.strokeStyle = 'rgba(146, 102, 48, 0.14)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(145, 165, 62, 0.2, Math.PI * 1.9);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(146, 102, 48, 0.08)';
  ctx.beginPath();
  ctx.arc(147, 164, 54, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Top running header
  ctx.fillStyle = '#6f5b43';
  ctx.font = '400 18px "Newsreader", Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(shortBookTitle(book?.title || 'Study Vault').toUpperCase(), 74, 78);

  // Kicker
  ctx.fillStyle = '#7b5f3d';
  ctx.font = '500 16px "IBM Plex Mono", monospace';
  ctx.fillText('TRƯỚC KHI ĐỌC', 74, 158);

  // Heading
  ctx.fillStyle = '#251a11';
  ctx.font = '600 46px "Newsreader", Georgia, serif';
  ctx.fillText('Cách dùng cuốn sách này', 74, 212);

  // Numbered steps
  const steps = [
    'Lật từng chương để dựng trang chiếu Pop-up 3D ngay giữa bàn đọc.',
    'Bấm trực tiếp vào tấm Pop-up để mở toàn bộ slide, tóm tắt và hỏi đáp.',
    'Khung ảnh bên cạnh hiển thị hình trích xuất thật từ file bài giảng.',
    'Dùng thanh tìm kiếm phía trên để tra cứu chéo cả 5 bộ sách.',
  ];
  let y = 292;
  steps.forEach((text, i) => {
    ctx.strokeStyle = '#6e4e2a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(98, y - 4, 20, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#553a1c';
    ctx.font = '500 20px "Newsreader", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(i + 1), 98, y - 3);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#2e2217';
    ctx.font = '400 25px "Newsreader", Georgia, serif';
    const lines = wrapText(ctx, text, 535);
    lines.forEach((ln, li) => {
      ctx.fillText(ln, 138, y + li * 33 + 3);
    });
    y += Math.max(lines.length * 33 + 28, 72);
  });

  // Row of 4 hand-drawn ink science icons
  ctx.fillStyle = '#7b5f3d';
  ctx.font = '500 15px "IBM Plex Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('BIỂU TƯỢNG TIÊU BẢN', 74, 652);

  const iconDefs = [
    ['petri', 'Nuôi cấy'],
    ['bacterium', 'Vi khuẩn'],
    ['virus', 'Virus'],
    ['lens', 'Trích dẫn'],
  ];
  iconDefs.forEach(([kind, label], idx) => {
    const cx = 136 + idx * 160;
    drawInkScienceIcon(ctx, kind, cx, 718, 26);
    ctx.fillStyle = '#3a2b1d';
    ctx.font = '400 20px "Newsreader", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, 774);
  });

  // Framed overview note box (matches Safety box in Every Reaction!)
  ctx.strokeStyle = 'rgba(110, 74, 38, 0.5)';
  ctx.lineWidth = 1.8;
  ctx.strokeRect(74, 822, w - 166, 118);
  ctx.fillStyle = '#7b4322';
  ctx.font = '500 14px "IBM Plex Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('TỔNG QUAN TẬP ' + roman, 100, 854);

  const hasLocal = book?.decks?.some((d) => !d.external);
  const noteText = hasLocal
    ? `${book.decks.length} chương đã sẵn sàng slide nội bộ. Mọi trích dẫn đều đối chiếu trực tiếp tới trang gốc.`
    : `${book?.decks?.length || 0} chương liên kết trực tiếp tới bộ slide gốc trên Google Drive.`;
  ctx.fillStyle = '#3a2c1e';
  ctx.font = '400 21px "Newsreader", Georgia, serif';
  wrapText(ctx, noteText, w - 216).slice(0, 2).forEach((ln, li) => {
    ctx.fillText(ln, 100, 888 + li * 28);
  });

  // Page numeral
  ctx.fillStyle = '#7b6346';
  ctx.font = '400 18px "Newsreader", Georgia, serif';
  ctx.fillText('ii', 74, h - 42);

  // Subtle top color tab accent
  ctx.fillStyle = palette.cloth;
  ctx.fillRect(0, 0, w, 6);

  return toTexture(canvas);
}

export function createContentsPageTexture(book, palette, roman) {
  const w = 768;
  const h = 1024;
  const [canvas, ctx] = makeCanvas(w, h);
  drawParchmentBase(ctx, w, h, 'right', 29 + roman.charCodeAt(0));

  const title = shortBookTitle(book?.title || 'Tập tài liệu');
  const decks = book?.decks || [];
  const hasLocal = decks.some((d) => !d.external);

  // Centered serif book title
  ctx.textAlign = 'center';
  ctx.fillStyle = '#241910';
  ctx.font = '600 48px "Newsreader", Georgia, serif';
  const tLines = wrapText(ctx, title, 580).slice(0, 2);
  tLines.forEach((ln, i) => {
    ctx.fillText(ln, w / 2 + 12, 138 + i * 54);
  });

  const subY = 138 + tLines.length * 54 + 4;
  ctx.fillStyle = '#5e4933';
  ctx.font = '400 22px "Newsreader", Georgia, serif';
  ctx.fillText(
    `Tập ${roman} · ${decks.length} chương · ${hasLocal ? 'Có slide & hỏi đáp nội bộ' : 'Liên kết Google Drive'}`,
    w / 2 + 12,
    subY
  );

  // Contents label
  const listTop = subY + 74;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#7b5f3d';
  ctx.font = '500 16px "IBM Plex Mono", monospace';
  ctx.fillText('MỤC LỤC', 94, listTop);

  // Chapter rows with dot leaders
  const maxRows = 13;
  const shown = decks.slice(0, maxRows);
  const availH = h - 135 - (listTop + 34);
  const rowStep = Math.min(50, Math.max(38, Math.floor(availH / Math.max(shown.length, 1))));

  shown.forEach((d, idx) => {
    const ry = listTop + 44 + idx * rowStep;
    const isFirst = idx === 0;
    const label = cleanDeckTitle(d.title);
    const short = label.length > 38 ? `${label.slice(0, 37)}…` : label;

    ctx.fillStyle = isFirst ? '#20160d' : '#6c5a44';
    ctx.font = `${isFirst ? '600' : '400'} 21px "Newsreader", Georgia, serif`;
    ctx.textAlign = 'right';
    ctx.fillText(String(idx + 1), 116, ry);

    ctx.textAlign = 'left';
    ctx.fillText(short, 136, ry);

    // Dot leader
    const textW = ctx.measureText(short).width;
    const rightCol = w - 92;
    const meta = d.external ? 'Drive ↗' : `${d.pages} tr.`;
    ctx.font = '400 16px "IBM Plex Mono", monospace';
    const metaW = ctx.measureText(meta).width;
    ctx.textAlign = 'right';
    ctx.fillStyle = isFirst ? '#2b1e12' : '#7f6c54';
    ctx.fillText(meta, rightCol, ry);

    const dotsStart = 136 + textW + 14;
    const dotsEnd = rightCol - metaW - 14;
    if (dotsEnd > dotsStart + 20) {
      ctx.save();
      ctx.strokeStyle = 'rgba(92, 68, 42, 0.35)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([2, 6]);
      ctx.beginPath();
      ctx.moveTo(dotsStart, ry - 4);
      ctx.lineTo(dotsEnd, ry - 4);
      ctx.stroke();
      ctx.restore();
    }

    // Signature ink arrow pointing to chapter 1 (clear of "98 tr." column)
    if (isFirst) {
      ctx.save();
      ctx.fillStyle = '#334d39';
      ctx.strokeStyle = '#334d39';
      ctx.lineWidth = 2;
      ctx.font = '500 17px "Newsreader", Georgia, serif';
      ctx.textAlign = 'right';
      ctx.fillText('bắt đầu tại đây', rightCol - 64, ry - 28);
      ctx.beginPath();
      ctx.moveTo(rightCol - 170, ry - 24);
      ctx.quadraticCurveTo(rightCol - 190, ry - 15, rightCol - 200, ry - 6);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(rightCol - 200, ry - 6);
      ctx.lineTo(rightCol - 189, ry - 10);
      ctx.moveTo(rightCol - 200, ry - 6);
      ctx.lineTo(rightCol - 196, ry - 17);
      ctx.stroke();
      ctx.restore();
    }
  });

  // Footer caption
  ctx.textAlign = 'center';
  ctx.fillStyle = '#755e42';
  ctx.font = '400 16px "IBM Plex Mono", monospace';
  ctx.fillText('BẤM TRANG NÀY HOẶC "TRANG SAU" ĐỂ MỞ CHƯƠNG 1', w / 2 + 12, h - 76);

  // Page numeral
  ctx.textAlign = 'right';
  ctx.fillStyle = '#7b6346';
  ctx.font = '400 18px "Newsreader", Georgia, serif';
  ctx.fillText('iii', w - 74, h - 42);

  ctx.fillStyle = palette.cloth;
  ctx.fillRect(0, 0, w, 6);

  return toTexture(canvas);
}

export function createChapterPageTexture(book, deck, chapterIndex, totalChapters, palette, side) {
  const w = 768;
  const h = 1024;
  const [canvas, ctx] = makeCanvas(w, h);
  drawParchmentBase(ctx, w, h, side, 71 + chapterIndex * 19 + (side === 'left' ? 3 : 7));

  const title = cleanDeckTitle(deck?.title || `Chương ${chapterIndex + 1}`);
  const pageNumLeft = chapterIndex * 2 + 4;
  const pageNumRight = pageNumLeft + 1;

  // Running head
  ctx.fillStyle = '#755e44';
  ctx.font = '400 16px "Newsreader", Georgia, serif';
  ctx.textAlign = side === 'left' ? 'left' : 'right';
  ctx.fillText(
    shortBookTitle(book?.title || 'Study Vault').toUpperCase(),
    side === 'left' ? 74 : w - 74,
    72
  );

  if (side === 'left') {
    const cleanSummary = (t) =>
      String(t || '')
        .replace(/\*\*/g, '')
        .replace(/\*/g, '')
        .replace(/\[(Slide|Trang)[^\]]*\]?/gi, '')
        .replace(/\s+/g, ' ')
        .trim();

    const trimWord = (text, maxLen) => {
      if (text.length <= maxLen) return text;
      const cut = text.slice(0, maxLen);
      const lastSpace = cut.lastIndexOf(' ');
      return `${(lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trim()}…`;
    };

    ctx.textAlign = 'left';
    ctx.fillStyle = palette.dark;
    ctx.font = '500 16px "IBM Plex Mono", monospace';
    ctx.fillText(`CHƯƠNG ${chapterIndex + 1} / ${totalChapters}`, 72, 136);

    ctx.fillStyle = '#241910';
    ctx.font = '600 36px "Newsreader", Georgia, serif';
    const lines = wrapText(ctx, title, w - 160).slice(0, 3);
    lines.forEach((ln, i) => {
      ctx.fillText(ln, 72, 186 + i * 44);
    });

    const ruleY = 186 + lines.length * 44 + 12;
    ctx.fillStyle = palette.cloth;
    ctx.fillRect(72, ruleY, 118, 3);

    // Compact metadata pill row
    const metaY = ruleY + 34;
    ctx.fillStyle = '#6f5434';
    ctx.font = '500 16px "IBM Plex Mono", monospace';
    ctx.fillText(
      deck?.external
        ? 'Liên kết Google Drive / Slides'
        : `${deck?.pages || 0} trang slide · Có tóm tắt & hỏi đáp`,
      72,
      metaY
    );

    // Real concise chapter summary (fills left page nicely so it never looks empty!)
    const overviewText = cleanSummary(deck?.overview);
    const keyPoints = (deck?.key_points || []).map(cleanSummary).filter(Boolean).slice(0, 3);

    let cursorY = metaY + 46;
    ctx.fillStyle = '#7b5f3d';
    ctx.font = '500 14px "IBM Plex Mono", monospace';
    ctx.fillText('TÓM TẮT CHƯƠNG', 72, cursorY);
    cursorY += 32;

    if (overviewText) {
      ctx.fillStyle = '#2d2116';
      ctx.font = '400 21px "Newsreader", Georgia, serif';
      const ovLines = wrapText(ctx, trimWord(overviewText, 240), w - 156).slice(0, 6);
      ovLines.forEach((ln, i) => {
        ctx.fillText(ln, 72, cursorY + i * 30);
      });
      cursorY += ovLines.length * 30 + 26;
    } else {
      ctx.fillStyle = '#3a2c1e';
      ctx.font = '400 22px "Newsreader", Georgia, serif';
      const fallback = deck?.external
        ? `Chương thuộc bộ ${shortBookTitle(book?.title || '')}. Bấm vào thẻ dựng đứng trên trang phải để mở bản slide gốc trên Google Drive.`
        : `Chương gồm ${deck?.pages || 0} trang bài giảng đã được số hóa và lập chỉ mục tìm kiếm lai BM25 + E5. Bấm vào slide dựng đứng bên phải để đọc toàn bộ.`;
      const fbLines = wrapText(ctx, fallback, w - 156).slice(0, 5);
      fbLines.forEach((ln, i) => {
        ctx.fillText(ln, 72, cursorY + i * 31);
      });
      cursorY += fbLines.length * 31 + 28;
    }

    if (keyPoints.length > 0 && cursorY < h - 220) {
      ctx.fillStyle = '#7b5f3d';
      ctx.font = '500 14px "IBM Plex Mono", monospace';
      ctx.fillText('Ý CHÍNH CẦN NHỚ', 72, cursorY);
      cursorY += 30;

      ctx.font = '400 19px "Newsreader", Georgia, serif';
      for (const kp of keyPoints) {
        if (cursorY > h - 120) break;
        const shortKp = trimWord(kp, 130);
        ctx.fillStyle = palette.cloth;
        ctx.beginPath();
        ctx.arc(82, cursorY - 6, 4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#382a1c';
        const kpLines = wrapText(ctx, shortKp, w - 180).slice(0, 3);
        kpLines.forEach((ln, i) => {
          ctx.fillText(ln, 98, cursorY + i * 26);
        });
        cursorY += kpLines.length * 26 + 14;
      }
    }

    // Bottom subtle divider + science ink mark
    drawInkScienceIcon(ctx, chapterIndex % 2 === 0 ? 'bacterium' : 'virus', 112, h - 94, 20);
    ctx.fillStyle = '#7b6346';
    ctx.font = '400 16px "IBM Plex Mono", monospace';
    ctx.fillText('BẤM "PHÓNG TO" ĐỂ ĐỌC RÕ HƠN', 150, h - 88);

    // Subtle fold crease marker near spine
    ctx.strokeStyle = 'rgba(92, 66, 36, 0.25)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(w - 18, 220);
    ctx.lineTo(w - 18, h - 220);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#7b6346';
    ctx.font = '400 18px "Newsreader", Georgia, serif';
    ctx.fillText(String(pageNumLeft), 72, h - 42);
  } else {
    // Right page hosts the multi-layer 3D papercraft diorama (Slide + 2 specimen cutouts)
    ctx.strokeStyle = 'rgba(104, 76, 44, 0.24)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 7]);
    ctx.strokeRect(66, 130, w - 132, 620);
    ctx.setLineDash([]);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#6c563d';
    ctx.font = '500 15px "IBM Plex Mono", monospace';
    ctx.fillText('DIORAMA POP-UP ĐA LỚP', w / 2, 804);

    ctx.fillStyle = '#2d2116';
    ctx.font = '400 22px "Newsreader", Georgia, serif';
    ctx.fillText(
      deck?.external
        ? 'Bấm thẻ dựng đứng để mở trên Google Drive'
        : 'Bấm Slide hoặc Tiêu bản nhỏ để mở đúng trang',
      w / 2,
      844
    );

    ctx.textAlign = 'right';
    ctx.fillStyle = '#7b6346';
    ctx.font = '400 18px "Newsreader", Georgia, serif';
    ctx.fillText(String(pageNumRight), w - 74, h - 42);
  }

  ctx.fillStyle = palette.cloth;
  ctx.fillRect(0, 0, w, 6);

  return toTexture(canvas);
}

export function createExternalPopupCardTexture(book, deck, chapterIndex, palette) {
  const w = 800;
  const h = 450;
  const [canvas, ctx] = makeCanvas(w, h);

  ctx.fillStyle = '#f6eedb';
  ctx.fillRect(0, 0, w, h);

  // Inner ink frame
  ctx.strokeStyle = palette.dark;
  ctx.lineWidth = 3;
  ctx.strokeRect(22, 22, w - 44, h - 44);
  ctx.strokeStyle = 'rgba(92, 66, 36, 0.35)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(32, 32, w - 64, h - 64);

  // Top strip
  ctx.fillStyle = palette.cloth;
  ctx.fillRect(32, 32, w - 64, 10);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#70583c';
  ctx.font = '500 17px "IBM Plex Mono", monospace';
  ctx.fillText(
    `${shortBookTitle(book?.title || '').toUpperCase()} · CHƯƠNG ${chapterIndex + 1}`,
    w / 2,
    92
  );

  // Ink icon
  drawInkScienceIcon(ctx, chapterIndex % 2 === 0 ? 'petri' : 'lens', w / 2, 162, 30);

  // Title
  ctx.fillStyle = '#241910';
  ctx.font = '600 34px "Newsreader", Georgia, serif';
  const lines = wrapText(ctx, cleanDeckTitle(deck?.title || ''), 660).slice(0, 2);
  lines.forEach((ln, i) => {
    ctx.fillText(ln, w / 2, 242 + i * 44);
  });

  // Action stamp
  ctx.strokeStyle = '#334d39';
  ctx.fillStyle = '#edf3ee';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(w / 2 - 190, 336, 380, 56, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#27402d';
  ctx.font = '500 21px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Mở tài liệu trên Google Drive ↗', w / 2, 371);

  return toTexture(canvas);
}

export function createParchmentTexture(side = 'right', seed = 55) {
  const [canvas, ctx] = makeCanvas(512, 680);
  drawParchmentBase(ctx, 512, 680, side, seed);
  return toTexture(canvas);
}

export function createFrameFallbackTexture(label = 'Tiêu bản bài giảng') {
  const [canvas, ctx] = makeCanvas(480, 320);
  drawParchmentBase(ctx, 480, 320, 'right', 91);
  drawInkScienceIcon(ctx, 'petri', 240, 126, 34);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#3b2c1d';
  ctx.font = '500 22px "Newsreader", Georgia, serif';
  wrapText(ctx, label, 380).slice(0, 2).forEach((ln, i) => {
    ctx.fillText(ln, 240, 206 + i * 30);
  });
  return toTexture(canvas);
}

export function loadImageAsCanvasTexture(url, targetW = 640, targetH = 440, fit = 'cover') {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      try {
        const [canvas, ctx] = makeCanvas(targetW, targetH);
        ctx.fillStyle = '#f6efe0';
        ctx.fillRect(0, 0, targetW, targetH);

        const iw = img.naturalWidth || img.width;
        const ih = img.naturalHeight || img.height;
        if (!iw || !ih) {
          reject(new Error('empty image'));
          return;
        }
        const scale =
          fit === 'contain'
            ? Math.min(targetW / iw, targetH / ih)
            : Math.max(targetW / iw, targetH / ih);
        const dw = iw * scale;
        const dh = ih * scale;
        const dx = (targetW - dw) / 2;
        const dy = (targetH - dh) / 2;
        ctx.drawImage(img, dx, dy, dw, dh);

        // Subtle warm print edge tone for photo frames
        if (fit === 'cover') {
          ctx.strokeStyle = 'rgba(72, 52, 28, 0.16)';
          ctx.lineWidth = 4;
          ctx.strokeRect(0, 0, targetW, targetH);
        }
        resolve(toTexture(canvas));
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error(`failed to load ${url}`));
    img.src = url;
  });
}

export function createSciPosterTexture() {
  const [canvas, ctx] = makeCanvas(512, 680);
  drawParchmentBase(ctx, 512, 680, 'right', 77);

  ctx.strokeStyle = '#3b2b1a';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, 464, 632);
  ctx.strokeStyle = 'rgba(110, 80, 42, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(34, 34, 444, 612);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#6f5536';
  ctx.font = '500 16px "IBM Plex Mono", monospace';
  ctx.fillText('BẢNG MINH HỌA · SỐ 04', 256, 76);

  ctx.fillStyle = '#24180f';
  ctx.font = '600 32px "Newsreader", Georgia, serif';
  ctx.fillText('Hình thái Vi sinh vật', 256, 120);

  ctx.fillStyle = '#8b6830';
  ctx.fillRect(166, 138, 180, 2);

  // 2x2 vintage scientific specimen plates
  const cells = [
    { x: 148, y: 266, label: 'Cầu khuẩn (Cocci)', kind: 'cocci' },
    { x: 364, y: 266, label: 'Trực khuẩn (Bacilli)', kind: 'bacilli' },
    { x: 148, y: 472, label: 'Xoắn khuẩn (Spirilla)', kind: 'spirilla' },
    { x: 364, y: 472, label: 'Thực khuẩn thể', kind: 'phage' },
  ];

  for (const c of cells) {
    ctx.strokeStyle = 'rgba(84, 62, 36, 0.35)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(c.x - 90, c.y - 84, 180, 168);

    ctx.save();
    ctx.strokeStyle = '#2c2015';
    ctx.fillStyle = 'rgba(51, 77, 57, 0.16)';
    ctx.lineWidth = 2.6;
    if (c.kind === 'cocci') {
      for (const [dx, dy] of [[-24, -18], [0, -24], [24, -10], [-10, 8], [16, 14]]) {
        ctx.beginPath();
        ctx.arc(c.x + dx, c.y - 10 + dy, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else if (c.kind === 'bacilli') {
      for (const [dx, dy, r] of [[-22, -24, -0.35], [16, -6, 0.28], [-12, 18, 0.1]]) {
        ctx.save();
        ctx.translate(c.x + dx, c.y - 8 + dy);
        ctx.rotate(r);
        ctx.beginPath();
        ctx.roundRect(-30, -10, 60, 20, 10);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    } else if (c.kind === 'spirilla') {
      ctx.beginPath();
      for (let t = -48; t <= 48; t += 4) {
        const y = c.y - 10 + Math.sin(t * 0.14) * 16;
        if (t === -48) ctx.moveTo(c.x + t, y);
        else ctx.lineTo(c.x + t, y);
      }
      ctx.stroke();
      ctx.beginPath();
      for (let t = -42; t <= 42; t += 4) {
        const y = c.y + 18 + Math.sin(t * 0.16 + 1.2) * 10;
        if (t === -42) ctx.moveTo(c.x + t, y);
        else ctx.lineTo(c.x + t, y);
      }
      ctx.stroke();
    } else if (c.kind === 'phage') {
      // Icosahedral head
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 - Math.PI / 2;
        const px = c.x + Math.cos(a) * 24;
        const py = c.y - 34 + Math.sin(a) * 24;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Sheath & tail fibers
      ctx.beginPath();
      ctx.moveTo(c.x, c.y - 10);
      ctx.lineTo(c.x, c.y + 22);
      ctx.moveTo(c.x - 14, c.y + 22);
      ctx.lineTo(c.x + 14, c.y + 22);
      for (const s of [-1, 1]) {
        ctx.moveTo(c.x + s * 6, c.y + 22);
        ctx.lineTo(c.x + s * 30, c.y + 38);
        ctx.moveTo(c.x + s * 10, c.y + 16);
        ctx.lineTo(c.x + s * 34, c.y + 24);
      }
      ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = '#362719';
    ctx.font = '500 16px "Newsreader", Georgia, serif';
    ctx.fillText(c.label, c.x, c.y + 66);
  }

  ctx.fillStyle = '#6f5536';
  ctx.font = '400 14px "IBM Plex Mono", monospace';
  ctx.fillText('TƯ LIỆU PHÒNG THÍ NGHIỆM THÚ Y', 256, 616);

  return toTexture(canvas);
}

const VI_WEEKDAYS = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];

export function computeDaysUntil(dateStr, now = new Date()) {
  if (!dateStr) return null;
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const target = new Date(parts[0], parts[1] - 1, parts[2]);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / 86400000);
}

export function drawCalendarCanvas(ctx, w, h, now = new Date(), deadline = null) {
  // Kraft cardboard stepped header matching user reference photo #2
  ctx.clearRect(0, 0, w, h);

  // Main paper sheet below kraft header
  ctx.fillStyle = '#f3eee0';
  ctx.fillRect(10, 82, w - 20, h - 92);

  // Kraft hanger header
  ctx.fillStyle = '#b4a081';
  ctx.fillRect(88, 12, w - 176, 36);
  ctx.fillRect(36, 40, w - 72, 42);
  ctx.fillStyle = '#a48e6f';
  ctx.fillRect(10, 74, w - 20, 44);

  // Metal grommet hole + 2 silver rivets
  ctx.fillStyle = '#dfe2e0';
  ctx.beginPath();
  ctx.arc(w / 2, 34, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6f6758';
  ctx.beginPath();
  ctx.arc(w / 2, 34, 7, 0, Math.PI * 2);
  ctx.fill();

  for (const rx of [68, w - 68]) {
    ctx.fillStyle = '#e7e8e4';
    ctx.beginPath();
    ctx.arc(rx, 96, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#736a5b';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Upper vintage ink study grid box (like Crabit Studio reference poster calendar)
  ctx.strokeStyle = 'rgba(72, 62, 48, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(42, 148, w - 84, 198);

  const day = now.getDate();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  const weekday = VI_WEEKDAYS[now.getDay()];

  ctx.textAlign = 'center';
  ctx.fillStyle = '#5c5340';
  ctx.font = '500 24px "IBM Plex Mono", monospace';
  ctx.fillText(weekday.toUpperCase(), w / 2, 198);

  ctx.fillStyle = '#3e3926';
  ctx.font = '600 120px "Newsreader", Georgia, serif';
  ctx.fillText(String(day).padStart(2, '0'), w / 2, 312);

  // Dotted tear line
  ctx.save();
  ctx.strokeStyle = 'rgba(92, 82, 64, 0.4)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.moveTo(22, 380);
  ctx.lineTo(w - 22, 380);
  ctx.stroke();
  ctx.restore();

  // Prominent year & month (matching huge olive-charcoal "2026" in reference photo #2)
  ctx.fillStyle = '#5c5643';
  ctx.font = '500 24px "IBM Plex Mono", monospace';
  ctx.fillText(`THÁNG ${String(month).padStart(2, '0')}`, w / 2, 428);

  ctx.fillStyle = '#4a4734';
  ctx.font = '600 108px "Newsreader", Georgia, serif';
  ctx.fillText(String(year), w / 2, 532);

  // Deadline Countdown strip
  const daysLeft = computeDaysUntil(deadline?.date, now);
  if (daysLeft !== null) {
    const isUrgent = daysLeft <= 3;
    ctx.fillStyle = isUrgent ? '#f4dfd9' : '#e4eee5';
    ctx.strokeStyle = isUrgent ? '#9e473a' : '#3d5e43';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(38, 566, w - 76, 114, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isUrgent ? '#7d2f25' : '#2a452f';
    ctx.font = '600 21px "Plus Jakarta Sans", sans-serif';
    const dTitle = (deadline.title || 'Deadline học tập').slice(0, 26);
    ctx.fillText(dTitle, w / 2, 608);

    ctx.font = '600 34px "Newsreader", Georgia, serif';
    const badge =
      daysLeft > 0
        ? `Còn ${daysLeft} ngày`
        : daysLeft === 0
        ? 'Hôm nay là hạn!'
        : `Quá hạn ${Math.abs(daysLeft)} ngày`;
    ctx.fillText(badge, w / 2, 654);
  } else {
    ctx.fillStyle = '#ece5d2';
    ctx.strokeStyle = 'rgba(92, 82, 64, 0.38)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(38, 578, w - 76, 86, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#5c523d';
    ctx.font = '500 23px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Bấm để đặt Deadline', w / 2, 628);
  }

  // Subtle graph-grid footer band (just like bottom of reference photo #2!)
  ctx.save();
  ctx.strokeStyle = 'rgba(110, 102, 84, 0.25)';
  ctx.lineWidth = 1;
  const gridTop = h - 72;
  for (let gx = 10; gx <= w - 10; gx += 22) {
    ctx.beginPath();
    ctx.moveTo(gx, gridTop);
    ctx.lineTo(gx, h - 10);
    ctx.stroke();
  }
  for (let gy = gridTop; gy <= h - 10; gy += 20) {
    ctx.beginPath();
    ctx.moveTo(10, gy);
    ctx.lineTo(w - 10, gy);
    ctx.stroke();
  }
  ctx.restore();

  // Outer sheet shadow border
  ctx.strokeStyle = 'rgba(56, 46, 34, 0.25)';
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 82, w - 20, h - 92);
}

// 7-segment LCD digit helper for UKIO desk clock (matching reference photo #4)
const SEG_MAP = {
  '0': [1, 1, 1, 1, 1, 1, 0],
  '1': [0, 1, 1, 0, 0, 0, 0],
  '2': [1, 1, 0, 1, 1, 0, 1],
  '3': [1, 1, 1, 1, 0, 0, 1],
  '4': [0, 1, 1, 0, 0, 1, 1],
  '5': [1, 0, 1, 1, 0, 1, 1],
  '6': [1, 0, 1, 1, 1, 1, 1],
  '7': [1, 1, 1, 0, 0, 0, 0],
  '8': [1, 1, 1, 1, 1, 1, 1],
  '9': [1, 1, 1, 1, 0, 1, 1],
};

function draw7SegDigit(ctx, ch, x, y, w, h, thick, onCol, offCol) {
  const segs = SEG_MAP[ch] || [0, 0, 0, 0, 0, 0, 0];
  const half = h / 2;
  const g = thick * 0.35;

  const rects = [
    [x + g, y, w - g * 2, thick],                     // a top
    [x + w - thick, y + g, thick, half - g * 1.4],    // b top-right
    [x + w - thick, y + half + g * 0.4, thick, half - g * 1.4], // c bot-right
    [x + g, y + h - thick, w - g * 2, thick],         // d bot
    [x, y + half + g * 0.4, thick, half - g * 1.4],   // e bot-left
    [x, y + g, thick, half - g * 1.4],                // f top-left
    [x + g, y + half - thick / 2, w - g * 2, thick],  // g mid
  ];
  rects.forEach(([rx, ry, rw, rh], i) => {
    ctx.fillStyle = segs[i] ? onCol : offCol;
    ctx.beginPath();
    ctx.roundRect(rx, ry, rw, rh, thick * 0.35);
    ctx.fill();
  });
}

export function drawDigitalClockCanvas(ctx, w, h, now = new Date(), isNight = false) {
  // Cool matte LCD display matching UKIO clock reference photo #4
  ctx.fillStyle = isNight ? '#dce8e4' : '#e7eeeb';
  ctx.fillRect(0, 0, w, h);

  const onCol = '#1c2b45';
  const offCol = 'rgba(28, 43, 69, 0.06)';

  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const showColon = now.getSeconds() % 2 === 0;

  // Sun / Moon indicator dot
  ctx.fillStyle = isNight ? '#3d4f6f' : '#2a384f';
  ctx.beginPath();
  ctx.arc(178, 34, 9, 0, Math.PI * 2);
  ctx.fill();
  if (isNight) {
    ctx.fillStyle = '#dce8e4';
    ctx.beginPath();
    ctx.arc(182, 31, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Huge crisp 7-segment HH:MM
  const dy = 48;
  const dh = 148;
  const dw = 68;
  const t = 14;
  draw7SegDigit(ctx, hh[0], 34, dy, dw, dh, t, onCol, offCol);
  draw7SegDigit(ctx, hh[1], 118, dy, dw, dh, t, onCol, offCol);

  // Colon
  ctx.fillStyle = showColon ? onCol : offCol;
  ctx.beginPath();
  ctx.arc(206, dy + 44, 9, 0, Math.PI * 2);
  ctx.arc(206, dy + 104, 9, 0, Math.PI * 2);
  ctx.fill();

  draw7SegDigit(ctx, mm[0], 226, dy, dw, dh, t, onCol, offCol);
  draw7SegDigit(ctx, mm[1], 310, dy, dw, dh, t, onCol, offCol);

  // Right-side lab temperature & humidity readout
  ctx.textAlign = 'left';
  ctx.fillStyle = onCol;
  ctx.font = '600 38px "IBM Plex Mono", monospace';
  ctx.fillText('24°C', 402, 102);
  ctx.font = '500 32px "IBM Plex Mono", monospace';
  ctx.fillText('46%', 402, 158);
  ctx.font = '400 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = 'rgba(28, 43, 69, 0.65)';
  ctx.fillText('NHIỆT ĐỘ / ẨM', 402, 184);

  // Bottom bar: Vietnamese weekdays + DD/MM date
  const labels = ['CN', 'HAI', 'BA', 'BỐN', 'NĂM', 'SÁU', 'BẢY'];
  const wd = now.getDay();
  ctx.textAlign = 'left';
  let wx = 34;
  labels.forEach((lb, i) => {
    const active = i === wd;
    ctx.fillStyle = active ? onCol : 'rgba(28, 43, 69, 0.34)';
    ctx.font = `${active ? '700' : '500'} 16px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(lb, wx, 232);
    wx += lb.length * 11 + 14;
  });

  // DD/MM bottom-right
  const dStr = `${String(now.getDate()).padStart(2, '0')} / ${String(now.getMonth() + 1).padStart(2, '0')}`;
  ctx.textAlign = 'right';
  ctx.fillStyle = onCol;
  ctx.font = '600 22px "IBM Plex Mono", monospace';
  ctx.fillText(dStr, w - 28, 234);

  // Subtle LCD glass border
  ctx.strokeStyle = 'rgba(28, 43, 69, 0.16)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, w - 4, h - 4);
}
