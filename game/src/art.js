// TOPIARY art direction: a bright daytime garden, drawn entirely with canvas
// shapes (no images, no fonts to load). Cream gravel paths, deep-green hedges
// with flower speckles, a sky-blue frame — wall vs path must read instantly
// even at thumbnail size, because that is how this game will first be seen.

import { GARDENS, TOTALS, cellKey } from './maze.js';

export const VIEW = { w: 1280, h: 800 };
export const MAZE_BOX = { x: 14, y: 78, w: 904, h: 708 };
export const SIDE = { x: 930, y: 78, w: 336, h: 708 };

export const PALETTE = {
  sky: '#7ec8f7', skyDeep: '#3d9be9', cream: '#fff7e0', sand: '#f6e3b4',
  gravelA: '#fdf3d3', gravelB: '#f9e7ba', hedge: '#1e7a3c', hedgeLight: '#35a852',
  hedgeDark: '#0f5527', ink: '#17351f', gold: '#f5b301', rose: '#ef5d8f',
  violet: '#8b5cf6', fountain: '#2aa9e0', paper: '#fffdf4',
};

export function mazeGeometry(garden) {
  const cell = Math.min(MAZE_BOX.w / garden.cols, MAZE_BOX.h / garden.rows);
  const w = cell * garden.cols;
  const h = cell * garden.rows;
  return { cell, x: MAZE_BOX.x + (MAZE_BOX.w - w) / 2, y: MAZE_BOX.y + (MAZE_BOX.h - h) / 2, w, h };
}

const font = (size, weight = 700) => `${weight} ${size}px "Trebuchet MS", "Segoe UI", system-ui, sans-serif`;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function circle(ctx, x, y, r, fill) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill();
}
function text(ctx, str, x, y, { size = 16, color = PALETTE.ink, align = 'left', weight = 700 } = {}) {
  ctx.font = font(size, weight);
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}
/** Deterministic per-cell pseudo-random in [0,1) for gravel + speckles. */
function cellRand(x, y, salt) {
  let h = (x * 374761393 + y * 668265263 + salt * 974634211) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function fmtTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/* ------------------------------- the garden ------------------------------ */

function drawGround(ctx, state, geo, t) {
  const g = state.garden;
  // Lawn frame around the maze so the garden sits in a bigger garden.
  rr(ctx, MAZE_BOX.x - 4, MAZE_BOX.y - 4, MAZE_BOX.w + 8, MAZE_BOX.h + 8, 18);
  ctx.fillStyle = '#57b24a'; ctx.fill();
  ctx.strokeStyle = PALETTE.hedgeDark; ctx.lineWidth = 3; ctx.stroke();
  for (let i = 0; i < 90; i++) {
    const x = MAZE_BOX.x + cellRand(i, 3, 7) * MAZE_BOX.w;
    const y = MAZE_BOX.y + cellRand(i, 9, 11) * MAZE_BOX.h;
    if (x > geo.x - 8 && x < geo.x + geo.w + 8 && y > geo.y - 8 && y < geo.y + geo.h + 8) continue;
    circle(ctx, x, y, 2.4, i % 3 ? '#7ed957' : '#ffd93d');
  }
  // Gravel paths.
  for (let y = 0; y < g.rows; y++) {
    for (let x = 0; x < g.cols; x++) {
      const px = geo.x + x * geo.cell;
      const py = geo.y + y * geo.cell;
      const charted = state.charted.has(cellKey(x, y));
      ctx.fillStyle = (x + y) % 2 ? PALETTE.gravelA : PALETTE.gravelB;
      if (!charted) ctx.fillStyle = (x + y) % 2 ? '#f3ecd2' : '#eee3c2';
      ctx.fillRect(px, py, geo.cell + 0.5, geo.cell + 0.5);
      for (let i = 0; i < 3; i++) {
        const gx = px + geo.cell * (0.2 + 0.6 * cellRand(x, y, i));
        const gy = py + geo.cell * (0.2 + 0.6 * cellRand(x, y, i + 5));
        circle(ctx, gx, gy, Math.max(1.1, geo.cell * 0.03), '#e3cd96');
      }
    }
  }
  // Chalk marks the player left.
  for (const key of state.chalk) {
    const [x, y] = key.split(',').map(Number);
    const cx = geo.x + (x + 0.5) * geo.cell;
    const cy = geo.y + (y + 0.5) * geo.cell;
    const r = geo.cell * 0.26;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(2.5, geo.cell * 0.07); ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r);
    ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r);
    ctx.stroke();
  }
  void t;
}

function drawHedges(ctx, state, geo) {
  const g = state.garden;
  const thick = Math.max(7, geo.cell * 0.24);
  ctx.lineCap = 'round';
  const segments = [];
  for (let y = 0; y < g.rows; y++) {
    for (let x = 0; x < g.cols; x++) {
      const walls = g.walls[y * g.cols + x];
      const px = geo.x + x * geo.cell;
      const py = geo.y + y * geo.cell;
      if (walls & 1) segments.push([px, py, px + geo.cell, py, x, y, 0]);
      if (walls & 8) segments.push([px, py, px, py + geo.cell, x, y, 3]);
      if (y === g.rows - 1 && (walls & 4)) segments.push([px, py + geo.cell, px + geo.cell, py + geo.cell, x, y, 2]);
      if (x === g.cols - 1 && (walls & 2)) segments.push([px + geo.cell, py, px + geo.cell, py + geo.cell, x, y, 1]);
    }
  }
  const strokeAll = (width, style) => {
    ctx.strokeStyle = style; ctx.lineWidth = width;
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of segments) { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); }
    ctx.stroke();
  };
  strokeAll(thick + 4, PALETTE.hedgeDark);   // dark outline: instant wall read
  strokeAll(thick, PALETTE.hedge);
  strokeAll(thick * 0.55, PALETTE.hedgeLight);
  // Flower speckles + leaf dots along the hedges.
  for (const [x1, y1, x2, y2, cx, cy, d] of segments) {
    for (let i = 0; i < 2; i++) {
      const f = 0.25 + 0.5 * cellRand(cx, cy, d * 3 + i);
      const x = x1 + (x2 - x1) * f + (cellRand(cx, cy, i + 20) - 0.5) * thick * 0.4;
      const y = y1 + (y2 - y1) * f + (cellRand(cx, cy, i + 30) - 0.5) * thick * 0.4;
      const r = cellRand(cx, cy, i + 40);
      circle(ctx, x, y, Math.max(1.6, geo.cell * 0.045),
        r < 0.3 ? '#ff8fab' : r < 0.5 ? '#ffd93d' : r < 0.65 ? '#ffffff' : '#2f9e4f');
    }
  }
}

function drawFlower(ctx, cx, cy, r, petal, t, phase) {
  const bob = Math.sin(t * 2.4 + phase) * r * 0.08;
  ctx.strokeStyle = '#2f9e4f'; ctx.lineWidth = Math.max(2, r * 0.18); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx, cy + r * 1.1); ctx.lineTo(cx, cy + bob); ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + phase;
    circle(ctx, cx + Math.cos(a) * r * 0.62, cy + bob + Math.sin(a) * r * 0.62, r * 0.52, petal);
  }
  circle(ctx, cx, cy + bob, r * 0.45, '#ffdf3d');
  circle(ctx, cx, cy + bob, r * 0.2, '#f59e0b');
}

function drawKey(ctx, cx, cy, r, t) {
  const bob = Math.sin(t * 3 + cx) * r * 0.12;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.rotate(-0.6);
  ctx.strokeStyle = '#b45309'; ctx.lineWidth = r * 0.34; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(-r * 0.55, 0, r * 0.5, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = PALETTE.gold;
  ctx.beginPath(); ctx.arc(-r * 0.55, 0, r * 0.42, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-r * 0.1, 0); ctx.lineTo(r * 1.05, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(r * 0.72, 0); ctx.lineTo(r * 0.72, r * 0.45); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(r * 1.05, 0); ctx.lineTo(r * 1.05, r * 0.55); ctx.stroke();
  ctx.restore();
}

function drawFountain(ctx, cx, cy, cell, lit, t) {
  const r = cell * 0.42;
  circle(ctx, cx, cy, r, '#bfe9ff');
  ctx.strokeStyle = '#7cc7ea'; ctx.lineWidth = Math.max(2.5, cell * 0.06);
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  circle(ctx, cx, cy, r * 0.62, PALETTE.fountain);
  circle(ctx, cx, cy, r * 0.3, '#7dd3fc');
  for (let i = 0; i < 5; i++) {
    const a = t * 2 + (i / 5) * Math.PI * 2;
    circle(ctx, cx + Math.cos(a) * r * 0.45, cy + Math.sin(a) * r * 0.45 - Math.abs(Math.sin(t * 4 + i)) * r * 0.25,
      Math.max(1.6, cell * 0.045), '#e0f6ff');
  }
  if (lit) {
    ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, r + 4 + Math.sin(t * 4) * 1.5, 0, Math.PI * 2); ctx.stroke();
  }
}

function drawGate(ctx, cx, cy, cell, open, t) {
  const w = cell * 0.92;
  const h = cell * 0.92;
  if (open) {
    // Open: rose arch pushed aside, petals on the gravel.
    ctx.strokeStyle = '#c2417a'; ctx.lineWidth = Math.max(3, cell * 0.08);
    ctx.beginPath(); ctx.arc(cx, cy + h * 0.4, w * 0.48, Math.PI, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 5; i++) circle(ctx, cx + (cellRand(i, 1, 2) - 0.5) * w, cy + h * 0.3, cell * 0.06, '#ff8fab');
    return;
  }
  rr(ctx, cx - w / 2, cy - h / 2, w, h, cell * 0.16);
  ctx.fillStyle = '#7a1f3d'; ctx.fill();
  ctx.strokeStyle = '#4c0f26'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = '#a4133c'; ctx.lineWidth = Math.max(3, cell * 0.09); ctx.lineCap = 'round';
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath(); ctx.moveTo(cx + i * w * 0.28, cy - h * 0.42); ctx.lineTo(cx + i * w * 0.28, cy + h * 0.42); ctx.stroke();
  }
  for (let i = 0; i < 7; i++) {
    const x = cx + (cellRand(i, 5, 6) - 0.5) * w * 0.85;
    const y = cy + (cellRand(i, 8, 9) - 0.5) * h * 0.85;
    circle(ctx, x, y, cell * 0.11, i % 2 ? PALETTE.rose : '#ff8fab');
    circle(ctx, x, y, cell * 0.045, '#ffd93d');
  }
  circle(ctx, cx, cy + Math.sin(t * 2) * 1.5, cell * 0.17, PALETTE.gold);
  circle(ctx, cx, cy, cell * 0.07, '#7a4a00');
}

function drawSunGate(ctx, cx, cy, cell, t) {
  const pulse = 1 + Math.sin(t * 3) * 0.06;
  // Beacon rays so the exit is findable at a glance.
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(t * 0.25);
  ctx.fillStyle = 'rgba(245,179,1,0.20)';
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(cell * 1.5, -cell * 0.16); ctx.lineTo(cell * 1.5, cell * 0.16);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  const w = cell * 0.96 * pulse;
  const h = cell * 1.02 * pulse;
  rr(ctx, cx - w / 2, cy - h / 2, w, h, cell * 0.2);
  const grad = ctx.createLinearGradient(cx, cy - h / 2, cx, cy + h / 2);
  grad.addColorStop(0, '#ffe259'); grad.addColorStop(1, '#f59e0b');
  ctx.fillStyle = grad; ctx.fill();
  ctx.strokeStyle = '#92400e'; ctx.lineWidth = 3.5; ctx.stroke();
  circle(ctx, cx, cy - cell * 0.14, cell * 0.24, '#fff7cc');
  circle(ctx, cx, cy - cell * 0.14, cell * 0.17, '#ffd93d');
  // Label pill wider than the cell so it always reads whole.
  const labelW = Math.max(74, cell * 1.9);
  rr(ctx, cx - labelW / 2, cy + cell * 0.18, labelW, 20, 10);
  ctx.fillStyle = '#fff7cc'; ctx.fill();
  ctx.strokeStyle = '#92400e'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, 'SUN GATE', cx, cy + cell * 0.18 + 11, { size: 12.5, color: '#7a3b00', align: 'center', weight: 900 });
}

export function drawGardener(ctx, cx, cy, cell, t, facing, moving, invuln) {
  const s = cell;
  // Pulsing YOU ring.
  ctx.strokeStyle = `rgba(239,93,143,${0.65 + Math.sin(t * 5) * 0.3})`;
  ctx.lineWidth = Math.max(3, s * 0.07);
  ctx.beginPath(); ctx.arc(cx, cy + s * 0.34, s * (0.4 + Math.sin(t * 5) * 0.035), 0, Math.PI * 2); ctx.stroke();
  if (invuln && Math.floor(t * 10) % 2) ctx.globalAlpha = 0.45;
  const bob = moving ? Math.abs(Math.sin(t * 14)) * s * 0.05 : Math.sin(t * 2.2) * s * 0.015;
  const flip = facing < 0 ? -1 : 1;
  ctx.save();
  ctx.translate(cx, cy - bob);
  ctx.scale(flip, 1);
  // Legs + boots.
  const stride = moving ? Math.sin(t * 14) * s * 0.1 : 0;
  ctx.fillStyle = '#2456a6';
  rr(ctx, -s * 0.17 + stride, s * 0.16, s * 0.15, s * 0.3, s * 0.05); ctx.fill();
  rr(ctx, s * 0.03 - stride, s * 0.16, s * 0.15, s * 0.3, s * 0.05); ctx.fill();
  ctx.fillStyle = '#6b4423';
  rr(ctx, -s * 0.19 + stride, s * 0.42, s * 0.19, s * 0.09, s * 0.04); ctx.fill();
  rr(ctx, s * 0.01 - stride, s * 0.42, s * 0.19, s * 0.09, s * 0.04); ctx.fill();
  // Overalls + shirt.
  rr(ctx, -s * 0.23, -s * 0.12, s * 0.46, s * 0.36, s * 0.1); ctx.fillStyle = '#2f6fd0'; ctx.fill();
  rr(ctx, -s * 0.25, -s * 0.3, s * 0.5, s * 0.24, s * 0.1); ctx.fillStyle = '#ffcf3f'; ctx.fill();
  circle(ctx, -s * 0.1, -s * 0.05, s * 0.045, PALETTE.gold);
  circle(ctx, s * 0.1, -s * 0.05, s * 0.045, PALETTE.gold);
  // Arm + watering can.
  ctx.strokeStyle = '#f2b183'; ctx.lineWidth = s * 0.11; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(s * 0.2, -s * 0.18); ctx.lineTo(s * 0.36, s * 0.02); ctx.stroke();
  ctx.fillStyle = '#16a34a';
  rr(ctx, s * 0.3, -s * 0.02, s * 0.3, s * 0.24, s * 0.06); ctx.fill();
  ctx.strokeStyle = '#15803d'; ctx.lineWidth = s * 0.07;
  ctx.beginPath(); ctx.moveTo(s * 0.58, s * 0.04); ctx.lineTo(s * 0.76, -s * 0.1); ctx.stroke();
  circle(ctx, s * 0.78, -s * 0.12, s * 0.07, '#22c55e');
  for (let i = 0; i < 3; i++) circle(ctx, s * (0.8 + i * 0.05), s * (0.02 + i * 0.09), s * 0.03, '#38bdf8');
  // Head + straw hat.
  circle(ctx, 0, -s * 0.44, s * 0.21, '#f7c59f');
  circle(ctx, s * 0.08, -s * 0.44, s * 0.032, PALETTE.ink);
  ctx.fillStyle = '#f4d35e';
  ctx.beginPath(); ctx.ellipse(0, -s * 0.58, s * 0.36, s * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#d9a441'; ctx.lineWidth = 2; ctx.stroke();
  rr(ctx, -s * 0.19, -s * 0.8, s * 0.38, s * 0.24, s * 0.1); ctx.fillStyle = '#f4d35e'; ctx.fill(); ctx.stroke();
  rr(ctx, -s * 0.19, -s * 0.64, s * 0.38, s * 0.08, s * 0.03); ctx.fillStyle = PALETTE.rose; ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;
  // YOU tag.
  const tagY = cy - s * 1.02 - bob;
  rr(ctx, cx - 26, tagY - 11, 52, 22, 11);
  ctx.fillStyle = PALETTE.rose; ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, 'YOU', cx, tagY + 1, { size: 13, color: '#ffffff', align: 'center', weight: 900 });
}

function drawWasp(ctx, cx, cy, cell, t, phase) {
  const hover = Math.sin(t * 9 + phase) * cell * 0.06;
  ctx.save();
  ctx.translate(cx, cy + hover);
  // Wings.
  ctx.fillStyle = 'rgba(186,230,253,0.85)';
  const flap = Math.sin(t * 40 + phase) * 0.5;
  for (const side of [-1, 1]) {
    ctx.save(); ctx.rotate(side * (0.7 + flap * 0.3));
    ctx.beginPath(); ctx.ellipse(side * cell * 0.22, -cell * 0.18, cell * 0.24, cell * 0.1, side * 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // Striped body.
  ctx.beginPath(); ctx.ellipse(0, 0, cell * 0.34, cell * 0.24, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#ffd93d'; ctx.fill();
  ctx.strokeStyle = '#92400e'; ctx.lineWidth = 2; ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.ellipse(0, 0, cell * 0.34, cell * 0.24, 0, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = '#26221c';
  for (const fx of [-0.14, 0.06, 0.24]) ctx.fillRect(cell * fx, -cell * 0.26, cell * 0.11, cell * 0.52);
  ctx.restore();
  circle(ctx, -cell * 0.3, -cell * 0.05, cell * 0.13, '#26221c');
  circle(ctx, -cell * 0.34, -cell * 0.09, cell * 0.04, '#ffffff');
  // Stinger.
  ctx.fillStyle = '#26221c';
  ctx.beginPath();
  ctx.moveTo(cell * 0.32, -cell * 0.07); ctx.lineTo(cell * 0.52, 0); ctx.lineTo(cell * 0.32, cell * 0.07);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawBeeRoute(ctx, state, geo, t) {
  if (!state.beePath || state.beeUntil <= state.elapsed) return;
  const pts = state.beePath.map((c) => [geo.x + (c.x + 0.5) * geo.cell, geo.y + (c.y + 0.5) * geo.cell]);
  ctx.strokeStyle = 'rgba(245,158,11,0.95)';
  ctx.lineWidth = Math.max(4, geo.cell * 0.13);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.setLineDash([geo.cell * 0.34, geo.cell * 0.24]);
  ctx.lineDashOffset = -t * geo.cell * 1.6;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  ctx.setLineDash([]);
  // A little bee flies the route.
  const total = pts.length - 1;
  if (total > 0) {
    const f = ((t * 0.55) % 1) * total;
    const i = Math.min(total - 1, Math.floor(f));
    const x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * (f - i);
    const y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * (f - i) - geo.cell * 0.3;
    circle(ctx, x, y, geo.cell * 0.17, '#ffd93d');
    ctx.fillStyle = '#26221c';
    ctx.fillRect(x - geo.cell * 0.05, y - geo.cell * 0.16, geo.cell * 0.09, geo.cell * 0.32);
    ctx.fillStyle = 'rgba(186,230,253,0.9)';
    ctx.beginPath(); ctx.ellipse(x, y - geo.cell * 0.2, geo.cell * 0.16, geo.cell * 0.08, 0.4, 0, Math.PI * 2); ctx.fill();
  }
}

function drawEntities(ctx, state, geo, t) {
  const g = state.garden;
  const centre = (c) => [geo.x + (c.x + 0.5) * geo.cell, geo.y + (c.y + 0.5) * geo.cell];
  // Entrance marker.
  const [sx, sy] = centre(g.start);
  rr(ctx, sx - geo.cell * 0.42, sy + geo.cell * 0.28, geo.cell * 0.84, Math.max(14, geo.cell * 0.3), 7);
  ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.strokeStyle = PALETTE.hedge; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, 'START', sx, sy + geo.cell * 0.44, { size: Math.max(9, geo.cell * 0.2), color: PALETTE.hedgeDark, align: 'center', weight: 900 });

  for (const f of g.fountains) { const [x, y] = centre(f); drawFountain(ctx, x, y, geo.cell, f.lit, t); }
  for (const gate of g.gates) { const [x, y] = centre(gate); drawGate(ctx, x, y, geo.cell, gate.open, t); }
  const bloomColours = { rose: PALETTE.rose, sun: '#ffb703', violet: PALETTE.violet };
  for (const b of g.blooms) {
    if (b.taken) continue;
    const [x, y] = centre(b);
    drawFlower(ctx, x, y - geo.cell * 0.06, geo.cell * 0.27, bloomColours[b.kind], t, b.x * 1.7 + b.y);
  }
  for (const k of g.keys) {
    if (k.taken) continue;
    const [x, y] = centre(k);
    circle(ctx, x, y, geo.cell * 0.36 + Math.sin(t * 4) * 2, 'rgba(255,217,61,0.35)');
    drawKey(ctx, x, y, geo.cell * 0.3, t);
  }
  const [ex, ey] = centre(g.exit);
  drawSunGate(ctx, ex, ey, geo.cell, t);
  drawBeeRoute(ctx, state, geo, t);
  for (const w of state.wasps) {
    drawWasp(ctx, geo.x + (w.px + 0.5) * geo.cell, geo.y + (w.py + 0.5) * geo.cell, geo.cell, t, w.phase);
  }
  drawGardener(ctx, geo.x + (state.px + 0.5) * geo.cell, geo.y + (state.py + 0.5) * geo.cell,
    geo.cell * 1.14, t, state.facing, state.moving, state.elapsed < state.invulnUntil);
  // Floating score popups.
  for (const p of state.popups) {
    const age = state.elapsed - p.born;
    if (age > 1.2) continue;
    ctx.globalAlpha = 1 - age / 1.2;
    text(ctx, p.text, geo.x + (p.x + 0.5) * geo.cell, geo.y + (p.y + 0.2) * geo.cell - age * 34,
      { size: 19, color: p.color, align: 'center', weight: 900 });
    ctx.globalAlpha = 1;
  }
}

/* --------------------------------- frame --------------------------------- */

function drawHeader(ctx, state, t) {
  const grad = ctx.createLinearGradient(0, 0, 0, 68);
  grad.addColorStop(0, PALETTE.sky); grad.addColorStop(1, PALETTE.skyDeep);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW.w, 68);
  // Sun + clouds.
  circle(ctx, 52, 34, 22, '#ffd93d');
  ctx.strokeStyle = '#ffb703'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  for (let i = 0; i < 8; i++) {
    const a = t * 0.3 + (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(52 + Math.cos(a) * 27, 34 + Math.sin(a) * 27);
    ctx.lineTo(52 + Math.cos(a) * 34, 34 + Math.sin(a) * 34);
    ctx.stroke();
  }
  // Two small clouds parked where they never cover a word.
  for (const [cx, cy, s] of [[560, 16, 0.55], [262, 14, 0.45]]) {
    for (const [ox, oy, r] of [[0, 0, 16], [18, 3, 12], [-18, 4, 12]]) {
      circle(ctx, cx + ox * s, cy + oy * s, r * s, 'rgba(255,255,255,0.85)');
    }
  }
  text(ctx, 'TOPIARY', 92, 26, { size: 30, color: '#ffffff', weight: 900 });
  text(ctx, 'The Sunlit Hedge Maze', 94, 50, { size: 14, color: '#e0f2fe', weight: 700 });
  const g = state.garden;
  text(ctx, `Garden ${g.index + 1}/6 · ${g.spec.name}`, 292, 38, { size: 18, color: '#ffffff', weight: 900 });

  const stat = (x, label, value, colour = '#ffffff') => {
    rr(ctx, x, 8, 118, 52, 12);
    ctx.fillStyle = 'rgba(8,74,140,0.55)'; ctx.fill();
    text(ctx, label, x + 59, 21, { size: 11, color: '#bae6fd', align: 'center', weight: 900 });
    text(ctx, value, x + 59, 43, { size: 23, color: colour, align: 'center', weight: 900 });
  };
  const sunLeft = Math.max(0, g.sunSeconds - state.elapsed);
  stat(612, 'SUNSET IN', fmtTime(sunLeft), sunLeft < 20 ? '#fecaca' : '#ffffff');
  stat(740, 'TIME', fmtTime(state.elapsed));
  stat(868, 'STEPS', String(state.steps));
  stat(996, 'SCORE', state.score.toLocaleString('en-US'), '#ffe259');
  stat(1124, 'BLOOMS', `${state.bloomsGot}/${g.spec.blooms}`);
}

function panel(ctx, x, y, w, h, title) {
  rr(ctx, x, y, w, h, 14);
  ctx.fillStyle = PALETTE.paper; ctx.fill();
  ctx.strokeStyle = '#b7ddb0'; ctx.lineWidth = 2; ctx.stroke();
  if (title) text(ctx, title, x + 14, y + 17, { size: 13, color: PALETTE.hedgeDark, weight: 900 });
}

function bar(ctx, x, y, w, frac, colour, track = '#e7f3e2') {
  rr(ctx, x, y, w, 13, 7); ctx.fillStyle = track; ctx.fill();
  if (frac > 0.01) { rr(ctx, x, y, Math.max(13, w * Math.min(1, frac)), 13, 7); ctx.fillStyle = colour; ctx.fill(); }
}

function drawSidebar(ctx, state, t) {
  const g = state.garden;
  const { x, w } = SIDE;
  rr(ctx, x - 4, SIDE.y - 4, w + 8, SIDE.h + 8, 18);
  ctx.fillStyle = '#dff3ff'; ctx.fill();
  ctx.strokeStyle = '#9fd3f5'; ctx.lineWidth = 3; ctx.stroke();

  // Sun + stamina.
  panel(ctx, x + 8, SIDE.y + 6, w - 16, 86, 'SUN & STAMINA');
  const sunFrac = 1 - state.elapsed / g.sunSeconds;
  bar(ctx, x + 22, SIDE.y + 38, w - 44, sunFrac, sunFrac < 0.18 ? '#ef4444' : '#ffb703', '#fdeec9');
  text(ctx, `par ${fmtTime(g.parSeconds)} · sunset ${fmtTime(g.sunSeconds)}`, x + 22, SIDE.y + 62, { size: 12.5, color: '#6b7c5e' });
  bar(ctx, x + 22, SIDE.y + 72, w - 44, state.stamina, '#22c55e');

  // Compass.
  const cy = SIDE.y + 100;
  panel(ctx, x + 8, cy, w - 16, 96, 'SUN-GATE COMPASS');
  circle(ctx, x + 62, cy + 56, 32, '#fff3c4');
  ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x + 62, cy + 56, 32, 0, Math.PI * 2); ctx.stroke();
  text(ctx, state.compass.arrow, x + 62, cy + 57, { size: 36, color: '#b45309', align: 'center', weight: 900 });
  text(ctx, state.compass.distance === 0 ? 'You are at the gate!' : `${state.compass.distance} steps to walk`,
    x + 108, cy + 44, { size: 19, color: PALETTE.ink, weight: 900 });
  text(ctx, 'true shortest route, gates counted', x + 108, cy + 68, { size: 12.5, color: '#6b7c5e' });
  text(ctx, `brass keys ${state.keysHeld}   rose gates open ${g.gates.filter((gt) => gt.open).length}/${g.gates.length}`,
    x + 108, cy + 86, { size: 13.5, color: PALETTE.ink });

  // Chart (minimap that fills as you explore).
  const my = cy + 104;
  const chartH = 252;
  panel(ctx, x + 8, my, w - 16, chartH, `GARDEN CHART — ${state.chartedPct}% charted`);
  const mw = w - 44;
  const mh = chartH - 52;
  const cell = Math.min(mw / g.cols, mh / g.rows);
  const ox = x + 22 + (mw - cell * g.cols) / 2;
  const oy = my + 32 + (mh - cell * g.rows) / 2;
  for (let yy = 0; yy < g.rows; yy++) {
    for (let xx = 0; xx < g.cols; xx++) {
      const charted = state.charted.has(cellKey(xx, yy));
      ctx.fillStyle = charted ? ((xx + yy) % 2 ? '#fdf3d3' : '#f6e3b4') : '#cfe8f7';
      ctx.fillRect(ox + xx * cell, oy + yy * cell, cell + 0.5, cell + 0.5);
      if (charted) {
        const walls = g.walls[yy * g.cols + xx];
        ctx.fillStyle = PALETTE.hedge;
        const th = Math.max(1.6, cell * 0.22);
        if (walls & 1) ctx.fillRect(ox + xx * cell, oy + yy * cell, cell, th);
        if (walls & 8) ctx.fillRect(ox + xx * cell, oy + yy * cell, th, cell);
        if (walls & 4) ctx.fillRect(ox + xx * cell, oy + (yy + 1) * cell - th, cell, th);
        if (walls & 2) ctx.fillRect(ox + (xx + 1) * cell - th, oy + yy * cell, th, cell);
      }
    }
  }
  const dot = (c, colour, r = 4) => circle(ctx, ox + (c.x + 0.5) * cell, oy + (c.y + 0.5) * cell, r, colour);
  for (const f of g.fountains) if (state.charted.has(cellKey(f.x, f.y))) dot(f, PALETTE.fountain);
  for (const gt of g.gates) if (state.charted.has(cellKey(gt.x, gt.y))) dot(gt, gt.open ? '#f9a8d4' : '#a4133c');
  if (state.charted.has(cellKey(g.exit.x, g.exit.y)) || state.flareUntil > state.elapsed) {
    dot(g.exit, PALETTE.gold, 6 + Math.sin(t * 5) * 1.2);
    text(ctx, '☀', ox + (g.exit.x + 0.5) * cell, oy + (g.exit.y + 0.5) * cell + 1,
      { size: 11, color: '#7a3b00', align: 'center', weight: 900 });
  }
  dot({ x: state.px, y: state.py }, PALETTE.rose, 5.5);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(ox + (state.px + 0.5) * cell, oy + (state.py + 0.5) * cell, 5.5, 0, Math.PI * 2); ctx.stroke();
  state.chartRect = { x: ox, y: oy, cell };

  // Objectives.
  const oy2 = my + chartH + 8;
  panel(ctx, x + 8, oy2, w - 16, 104, '✿ OBJECTIVES');
  const objectives = [
    [state.bloomsGot >= Math.ceil(g.spec.blooms / 2), `Gather blooms (${state.bloomsGot}/${g.spec.blooms})`],
    [g.fountains.some((f) => f.lit), 'Light a fountain checkpoint'],
    [g.gates.some((gt) => gt.open), 'Open a rose gate with a brass key'],
    [state.chartedPct >= 60, `Chart 60% of the garden (${state.chartedPct}%)`],
    [false, 'Reach the SUN GATE before sunset'],
  ];
  objectives.forEach(([done, label], i) => {
    text(ctx, done ? '☑' : '☐', x + 24, oy2 + 38 + i * 15.5, { size: 13, color: done ? PALETTE.hedge : '#94a98a' });
    text(ctx, label, x + 44, oy2 + 38 + i * 15.5, { size: 13.5, color: done ? PALETTE.hedgeDark : PALETTE.ink, weight: done ? 700 : 600 });
  });

  // Tools.
  const ty = oy2 + 112;
  panel(ctx, x + 8, ty, w - 16, SIDE.y + SIDE.h - ty - 6, 'GARDENER TOOLS');
  const tools = [
    ['B', 'Bee-compass: true route, 4s (−150)'],
    ['F', 'Fountain flare: chart + scare wasps'],
    ['C', 'Chalk mark    R  recall to START'],
    ['Shift', 'Sprint (stamina)   Click: auto-walk'],
    ['H/P/M', 'help · pause · mute    1–6 garden'],
  ];
  tools.forEach((line, i) => {
    const label = Array.isArray(line) ? `${line[0]}  ${line[1]}` : line;
    text(ctx, label, x + 22, ty + 38 + i * 17, { size: 13, color: PALETTE.ink, weight: 600 });
  });
  void t;
}

/* ------------------------------- overlays -------------------------------- */

function dim(ctx, alpha = 0.35) {
  ctx.fillStyle = `rgba(23,53,31,${alpha})`;
  ctx.fillRect(0, 68, VIEW.w, VIEW.h - 68);
}

export function titleButtons() {
  return GARDENS.map((g, i) => ({
    garden: i,
    x: 120 + (i % 3) * 196,
    y: 520 + Math.floor(i / 3) * 74,
    w: 182, h: 62,
    label: `${i + 1}. ${g.name}`,
    sub: `${g.cols}×${g.rows} · ${g.blooms} blooms · ${g.wasps} wasp${g.wasps > 1 ? 's' : ''}`,
  }));
}

function drawTitle(ctx, state, t) {
  dim(ctx, 0.22);
  rr(ctx, 84, 108, 640, 600, 26);
  ctx.fillStyle = 'rgba(255,253,244,0.96)'; ctx.fill();
  ctx.strokeStyle = PALETTE.hedge; ctx.lineWidth = 4; ctx.stroke();
  circle(ctx, 168, 186, 40, '#ffd93d');
  ctx.strokeStyle = '#ffb703'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  for (let i = 0; i < 8; i++) {
    const a = t * 0.4 + (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(168 + Math.cos(a) * 48, 186 + Math.sin(a) * 48);
    ctx.lineTo(168 + Math.cos(a) * 60, 186 + Math.sin(a) * 60);
    ctx.stroke();
  }
  text(ctx, 'TOPIARY', 404, 178, { size: 76, color: PALETTE.hedgeDark, align: 'center', weight: 900 });
  text(ctx, 'The Sunlit Hedge Maze', 404, 228, { size: 27, color: '#b45309', align: 'center', weight: 900 });
  const lines = [
    'You are the gardener. Six sunlit hedge mazes, one golden',
    'SUN GATE in each — reach it before the sun sets.',
    'Gather blooms, spend brass keys on rose gates, light the',
    'fountains, and mind the wasps: they step when you step.',
  ];
  lines.forEach((line, i) => text(ctx, line, 404, 272 + i * 26, { size: 18.5, color: PALETTE.ink, align: 'center', weight: 600 }));
  rr(ctx, 112, 386, 584, 46, 23);
  ctx.fillStyle = '#e7f6df'; ctx.fill();
  text(ctx, `${TOTALS.gardens} gardens · ${TOTALS.blooms} blooms · ${TOTALS.keys} brass keys · ${TOTALS.gates} rose gates · ${TOTALS.fountains} fountains · ${TOTALS.wasps} wasps`,
    404, 410, { size: 15, color: PALETTE.hedgeDark, align: 'center', weight: 900 });
  text(ctx, 'WASD / arrows to walk · Shift sprint · B bee-compass · F flare · click to auto-walk',
    404, 456, { size: 15, color: '#5c7355', align: 'center', weight: 700 });
  text(ctx, state.bestTotal ? `Best campaign score: ${state.bestTotal.toLocaleString('en-US')} — pick a garden (or press Enter):`
    : 'Pick a garden to begin (or press Enter):',
    404, 492, { size: 16, color: PALETTE.ink, align: 'center' });
  for (const b of titleButtons()) {
    const locked = b.garden > state.unlocked;
    rr(ctx, b.x, b.y, b.w, b.h, 14);
    ctx.fillStyle = locked ? '#e5e7eb' : (b.garden === state.garden.index ? '#ffe259' : '#ffffff');
    ctx.fill();
    ctx.strokeStyle = locked ? '#cbd5e1' : PALETTE.hedge; ctx.lineWidth = 2.5; ctx.stroke();
    text(ctx, locked ? `${b.label} (locked)` : b.label, b.x + b.w / 2, b.y + 22,
      { size: 15.5, color: locked ? '#94a3b8' : PALETTE.ink, align: 'center', weight: 900 });
    text(ctx, b.sub, b.x + b.w / 2, b.y + 44, { size: 13, color: '#6b7c5e', align: 'center' });
  }
}

function drawHelp(ctx) {
  dim(ctx, 0.45);
  rr(ctx, 300, 130, 680, 540, 24);
  ctx.fillStyle = PALETTE.paper; ctx.fill();
  ctx.strokeStyle = PALETTE.hedge; ctx.lineWidth = 4; ctx.stroke();
  text(ctx, 'How to garden', 640, 172, { size: 36, color: PALETTE.hedgeDark, align: 'center', weight: 900 });
  const rows = [
    ['Walk', 'WASD / arrow keys — or click a charted path to auto-walk'],
    ['Sprint', 'Hold Shift; stamina refills at fountains'],
    ['Goal', 'Reach the golden SUN GATE before sunset'],
    ['Blooms', '+100 each; half the garden is an objective'],
    ['Brass keys', 'Walk into a rose gate to open it (+150). Gates guard'],
    ['', 'shortcuts — they never seal the Sun Gate'],
    ['Fountains', 'Checkpoint + stamina. F flares: charts the garden'],
    ['', 'and scares every wasp away for a while'],
    ['Bee-compass B', 'Lights the true shortest route for 4s (−150 pts)'],
    ['Chalk C · Recall R', 'Mark a junction · return to START (−100 pts)'],
    ['Wasps', 'They hunt by the shortest path. A sting costs'],
    ['', '3 blooms and 250 pts, back to your checkpoint'],
    ['Compass + chart', 'Sidebar: true walking distance, map fills as you go'],
    ['P · M · H', 'Pause · mute · this help'],
  ];
  rows.forEach(([a, b], i) => {
    text(ctx, a, 350, 222 + i * 29, { size: 17, color: PALETTE.hedgeDark, weight: 900 });
    text(ctx, b, 545, 222 + i * 29, { size: 16.5, color: PALETTE.ink, weight: 600 });
  });
  text(ctx, 'Press H or Esc to return to the garden', 640, 640, { size: 15, color: '#6b7c5e', align: 'center' });
}

function drawEndPanel(ctx, state, t) {
  dim(ctx, 0.3);
  const r = state.result;
  rr(ctx, 330, 140, 620, 520, 26);
  ctx.fillStyle = 'rgba(255,253,244,0.97)'; ctx.fill();
  ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 5; ctx.stroke();
  if (r.sunset) {
    text(ctx, 'The sun has set…', 640, 210, { size: 40, color: '#9a3412', align: 'center', weight: 900 });
    text(ctx, `${state.garden.spec.name} goes quiet for the night.`, 640, 258, { size: 19, color: PALETTE.ink, align: 'center' });
    text(ctx, `Blooms gathered: ${state.bloomsGot}/${state.garden.spec.blooms} · charted ${state.chartedPct}%`,
      640, 300, { size: 18, color: PALETTE.ink, align: 'center' });
    text(ctx, 'Press Enter to try this garden again at dawn', 640, 380, { size: 20, color: PALETTE.hedgeDark, align: 'center', weight: 900 });
    text(ctx, 'or Esc for the garden select', 640, 416, { size: 16, color: '#6b7c5e', align: 'center' });
    return;
  }
  text(ctx, r.campaign ? 'THE GRAND TOPIARY IS YOURS' : `${state.garden.spec.name} complete!`,
    640, 196, { size: r.campaign ? 32 : 38, color: PALETTE.hedgeDark, align: 'center', weight: 900 });
  circle(ctx, 640, 292, 56 + Math.sin(t * 4) * 2, '#ffe259');
  ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(640, 292, 56, 0, Math.PI * 2); ctx.stroke();
  text(ctx, r.rank, 640, 294, { size: 64, color: '#92400e', align: 'center', weight: 900 });
  text(ctx, 'GARDEN RANK', 640, 366, { size: 13, color: '#b45309', align: 'center', weight: 900 });
  const rows = [
    ['Time', `${fmtTime(r.seconds)}  (par ${fmtTime(state.garden.parSeconds)})`],
    ['Steps', `${r.steps}  (shortest ${state.garden.parSteps})`],
    ['Blooms', `${r.bloomsGot}/${state.garden.spec.blooms}`],
    ['Wasp stings', String(r.stings)],
    ['Garden score', r.gardenScore.toLocaleString('en-US')],
    ['Campaign total', r.campaignTotal.toLocaleString('en-US')],
  ];
  rows.forEach(([a, b], i) => {
    text(ctx, a, 470, 404 + i * 30, { size: 18, color: '#6b7c5e', weight: 700 });
    text(ctx, b, 810, 404 + i * 30, { size: 18, color: PALETTE.ink, align: 'right', weight: 900 });
  });
  text(ctx, r.campaign ? 'Press Enter to garden again · Esc for garden select'
    : 'Press Enter for the next garden · Esc for garden select',
    640, 612, { size: 17, color: PALETTE.hedgeDark, align: 'center', weight: 900 });
}

/* --------------------------------- draw ---------------------------------- */

export function draw(ctx, state, t) {
  ctx.fillStyle = '#bfe9ff';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const geo = mazeGeometry(state.garden);
  state.geo = geo;
  drawGround(ctx, state, geo, t);
  drawHedges(ctx, state, geo);
  drawEntities(ctx, state, geo, t);
  drawHeader(ctx, state, t);
  drawSidebar(ctx, state, t);
  if (state.toast && state.elapsed < state.toastUntil && state.mode === 'playing') {
    ctx.font = font(15, 800);
    const tw = ctx.measureText(state.toast).width + 36;
    rr(ctx, MAZE_BOX.x + (MAZE_BOX.w - tw) / 2, MAZE_BOX.y + MAZE_BOX.h - 42, tw, 32, 16);
    ctx.fillStyle = 'rgba(23,53,31,0.92)'; ctx.fill();
    text(ctx, state.toast, MAZE_BOX.x + MAZE_BOX.w / 2, MAZE_BOX.y + MAZE_BOX.h - 25,
      { size: 15, color: '#ffffff', align: 'center', weight: 800 });
  }
  if (state.mode === 'title') drawTitle(ctx, state, t);
  else if (state.mode === 'help') drawHelp(ctx);
  else if (state.mode === 'paused') {
    dim(ctx, 0.4);
    rr(ctx, 470, 330, 340, 140, 22);
    ctx.fillStyle = PALETTE.paper; ctx.fill();
    ctx.strokeStyle = PALETTE.hedge; ctx.lineWidth = 4; ctx.stroke();
    text(ctx, 'Paused', 640, 380, { size: 38, color: PALETTE.hedgeDark, align: 'center', weight: 900 });
    text(ctx, 'P to resume · Esc garden select', 640, 428, { size: 16, color: '#6b7c5e', align: 'center' });
  } else if (state.mode === 'complete' || state.mode === 'sunset') drawEndPanel(ctx, state, t);
}
