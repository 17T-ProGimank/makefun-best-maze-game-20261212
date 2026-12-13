// Canvas rendering: the flooded maze, the keeper's lantern, the dense HUD
// sidebar, the chart that fills as you explore, and every overlay screen.
//
// Round 2 visual rule — readable shrunk to a thumbnail: corridors are
// always BRIGHT (pale cream/sand where explored, clear mid-teal in fog),
// walls are near-black navy with a pale top rim, flooded corridors are
// vivid saturated blue, the visited trail is a bold amber breadcrumb line,
// the player is big (0.42-cell radius) with white outline, glow, pulsing
// ring and a YOU tag, and the Echo Ping route glows yellow toward EXIT.

import { PALETTE as P, DEPTHS, TUNING } from './config.js';
import { keyOf } from './maze.js';
import { tileHash } from './random.js';
import { formatTime, liveScore, exploredFraction, exitCompass, echoActive } from './state.js';

const FONT = "'Trebuchet MS', Verdana, sans-serif";
const LEFT = { x: 14, y: 14, w: 854, h: 772 };
const SIDE = { x: 880, y: 14, w: 386, h: 772 };
const MAZE_AREA = { x: 30, y: 94, w: 822, h: 618 };
// Sidebar tool-card geometry, shared with the click router in main.js.
const TOOL_Y = 312;
const TOOL_H = 54;
const TOOL_W = 84;
const TOOL_GAP = 6;
const TOOL_X0 = SIDE.x + 16;
export const TOOL_ORDER = ['echo', 'flare', 'chalk', 'rope'];

export function toolAt(px, py) {
  if (py < TOOL_Y || py > TOOL_Y + TOOL_H) return null;
  for (let i = 0; i < TOOL_ORDER.length; i++) {
    const bx = TOOL_X0 + i * (TOOL_W + TOOL_GAP);
    if (px >= bx && px <= bx + TOOL_W) return TOOL_ORDER[i];
  }
  return null;
}

export function mazeLayout(run) {
  const tile = Math.floor(Math.min(MAZE_AREA.w / run.maze.w, MAZE_AREA.h / run.maze.h));
  const w = tile * run.maze.w;
  const h = tile * run.maze.h;
  return {
    tile, w, h,
    x: MAZE_AREA.x + Math.floor((MAZE_AREA.w - w) / 2),
    y: MAZE_AREA.y + Math.floor((MAZE_AREA.h - h) / 2),
  };
}

export function tileAt(run, px, py) {
  const L = mazeLayout(run);
  const x = Math.floor((px - L.x) / L.tile);
  const y = Math.floor((py - L.y) / L.tile);
  if (x < 0 || y < 0 || x >= run.maze.w || y >= run.maze.h) return null;
  return { x, y };
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function panel(ctx, x, y, w, h, fill = P.panel, edge = P.panelEdge) {
  rr(ctx, x, y, w, h, 12);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color = P.text, align = 'left', weight = 700) {
  ctx.font = weight + ' ' + size + 'px ' + FONT;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function wrapText(ctx, str, x, y, maxWidth, size, color, lineHeight) {
  ctx.font = '600 ' + size + 'px ' + FONT;
  const words = str.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      text(ctx, line, x, cy, size, color, 'left', 600);
      line = word;
      cy += lineHeight;
    } else line = test;
  }
  if (line) text(ctx, line, x, cy, size, color, 'left', 600);
  return cy;
}

function meter(ctx, x, y, w, label, frac, color, valueText) {
  text(ctx, label, x, y + 8, 15, P.muted);
  text(ctx, valueText, x + w, y + 8, 15, P.text, 'right');
  rr(ctx, x, y + 18, w, 13, 6);
  ctx.fillStyle = '#081c28';
  ctx.fill();
  const fillW = Math.max(0, Math.min(1, frac)) * (w - 4);
  if (fillW > 2) {
    rr(ctx, x + 2, y + 20, fillW, 9, 4);
    ctx.fillStyle = color;
    ctx.fill();
  }
  ctx.strokeStyle = P.panelEdge;
  ctx.lineWidth = 1;
  rr(ctx, x, y + 18, w, 13, 6);
  ctx.stroke();
}

// ---------- maze tiles: bright corridors, near-black walls ----------

function drawTiles(ctx, run, L, t) {
  const { maze } = run;
  const ts = L.tile;
  for (let y = 0; y < maze.h; y++) {
    for (let x = 0; x < maze.w; x++) {
      const px = L.x + x * ts;
      const py = L.y + y * ts;
      const seen = run.explored.has(keyOf(x, y));
      const v = tileHash(x, y, run.depthIndex * 31 + run.seed);
      if (maze.grid[y][x] === 1) {
        // Near-black navy stone with a pale top-edge rim: instantly a wall.
        ctx.fillStyle = seen ? P.wallFace : P.wallDim;
        ctx.fillRect(px, py, ts, ts);
        ctx.fillStyle = seen ? P.wallRim : P.wallRimDim;
        ctx.fillRect(px + 1, py + 1, ts - 2, Math.max(3, ts * 0.18));
        ctx.fillStyle = v > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.22)';
        ctx.fillRect(px + 2, py + ts * 0.26, ts - 4, ts * 0.66);
        if (seen && v > 0.78 && ts >= 24) {
          ctx.strokeStyle = 'rgba(160,210,225,0.4)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(px + ts * (0.25 + v * 0.3), py + ts * 0.38);
          ctx.lineTo(px + ts * 0.55, py + ts * 0.66);
          ctx.lineTo(px + ts * 0.42, py + ts * 0.88);
          ctx.stroke();
        }
        if (seen && v < 0.16 && ts >= 24) {
          ctx.fillStyle = 'rgba(90,200,150,0.4)';
          ctx.beginPath();
          ctx.arc(px + ts * (0.3 + v), py + ts * 0.74, ts * 0.09, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Corridor: pale cream/sand explored, clear mid-teal in fog.
        // Fog dims the chart, never the corridor/wall contrast.
        ctx.fillStyle = seen
          ? ((x + y) % 2 ? P.floorSeenA : P.floorSeenB)
          : ((x + y) % 2 ? P.floorFogA : P.floorFogB);
        ctx.fillRect(px, py, ts, ts);
        if (ts >= 20) {
          ctx.strokeStyle = seen ? 'rgba(122,92,40,0.32)' : 'rgba(4,40,48,0.35)';
          ctx.lineWidth = 1;
          ctx.strokeRect(px + 0.5, py + 0.5, ts - 1, ts - 1);
        }
        if (seen && v > 0.82 && ts >= 22) {
          ctx.fillStyle = 'rgba(150,115,55,0.35)';
          ctx.beginPath();
          ctx.arc(px + ts * v, py + ts * (1 - v), 2, 0, Math.PI * 2);
          ctx.fill();
        }
        // Flooded corridor: vivid saturated blue, distinct from dry floor.
        if (run.flooded.has(keyOf(x, y))) {
          const wave = 0.5 + 0.5 * Math.sin(t * 2.4 + x * 0.9 + y * 1.3);
          ctx.fillStyle = seen ? P.water : P.waterFog;
          ctx.fillRect(px, py, ts, ts);
          ctx.fillStyle = 'rgba(190,235,255,0.55)';
          ctx.fillRect(px + 1, py + 1, ts - 2, Math.max(2, ts * 0.1));
          if (ts >= 18) {
            ctx.strokeStyle = 'rgba(220,248,255,' + (0.55 + wave * 0.45) + ')';
            ctx.lineWidth = Math.max(2, ts * 0.07);
            ctx.beginPath();
            const wy = py + ts * (0.42 + wave * 0.26);
            ctx.moveTo(px + 3, wy);
            ctx.quadraticCurveTo(px + ts / 2, wy - ts * 0.16, px + ts - 3, wy);
            ctx.stroke();
          }
        }
      }
    }
  }
  // Entrance marker.
  const sx = L.x + (maze.start.x + 0.5) * ts;
  const sy = L.y + (maze.start.y + 0.5) * ts;
  ctx.strokeStyle = 'rgba(160,95,10,0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(sx, sy, ts * 0.36, 0, Math.PI * 2);
  ctx.stroke();
  if (ts >= 26) text(ctx, 'IN', sx, sy, Math.min(14, ts * 0.36), '#8a5608', 'center', 900);
}

function glowDot(ctx, x, y, r, color, alpha = 0.5) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawExit(ctx, run, L, t) {
  const ts = L.tile;
  const ex = L.x + run.maze.exit.x * ts;
  const ey = L.y + run.maze.exit.y * ts;
  const cx = ex + ts / 2;
  const cy = ey + ts / 2;
  const pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
  // Light beam so the way out is always findable, even in fog.
  const beam = ctx.createLinearGradient(cx, ey - ts * 3.1, cx, ey + ts);
  beam.addColorStop(0, 'rgba(255,75,51,0)');
  beam.addColorStop(1, 'rgba(255,75,51,0.6)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(cx - ts * 0.18, ey + ts * 0.2);
  ctx.lineTo(cx - ts * 0.65, ey - ts * 3.1);
  ctx.lineTo(cx + ts * 0.65, ey - ts * 3.1);
  ctx.lineTo(cx + ts * 0.18, ey + ts * 0.2);
  ctx.closePath();
  ctx.fill();
  glowDot(ctx, cx, cy, ts * (1.9 + pulse * 0.5), 'rgba(255,75,51,0.9)', 0.65);
  // Gate arch with a white outline so it pops off cream and teal alike.
  ctx.fillStyle = '#5a1f16';
  rr(ctx, ex + ts * 0.04, ey + ts * 0.02, ts * 0.92, ts * 0.98, ts * 0.3);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(2, ts * 0.06);
  ctx.stroke();
  const doorGrad = ctx.createLinearGradient(ex, ey, ex, ey + ts);
  doorGrad.addColorStop(0, '#ffb199');
  doorGrad.addColorStop(0.55, P.coral);
  doorGrad.addColorStop(1, '#c93a26');
  ctx.fillStyle = doorGrad;
  rr(ctx, ex + ts * 0.16, ey + ts * 0.12, ts * 0.68, ts * 0.88, ts * 0.24);
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,31,22,0.85)';
  ctx.lineWidth = Math.max(2, ts * 0.07);
  ctx.beginPath();
  ctx.moveTo(cx, ey + ts * 0.14);
  ctx.lineTo(cx, ey + ts * 0.98);
  ctx.stroke();
  // Pulsing ring + big EXIT label pill.
  ctx.strokeStyle = 'rgba(255,110,85,' + (0.6 + pulse * 0.4) + ')';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(cx, cy, ts * (0.66 + pulse * 0.24), 0, Math.PI * 2);
  ctx.stroke();
  const labelW = Math.max(54, ts * 1.3);
  const labelY = ey - Math.max(26, ts * 0.72);
  rr(ctx, cx - labelW / 2, labelY, labelW, 23, 11);
  ctx.fillStyle = P.coral;
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, 'EXIT', cx, labelY + 12, 16, '#ffffff', 'center', 900);
}

function drawFeatures(ctx, run, L, t) {
  const ts = L.tile;
  const center = (c) => [L.x + (c.x + 0.5) * ts, L.y + (c.y + 0.5) * ts];
  const seenAt = (c) => run.explored.has(keyOf(c.x, c.y));

  // Chalk crosses (dark outline so they read on cream floors).
  for (const k of run.chalk) {
    const [x, y] = k.split(',').map(Number);
    const [cx, cy] = center({ x, y });
    const r = ts * 0.3;
    ctx.strokeStyle = '#5a3a08';
    ctx.lineWidth = Math.max(4, ts * 0.14);
    ctx.beginPath();
    ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r);
    ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(2, ts * 0.08);
    ctx.beginPath();
    ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r);
    ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r);
    ctx.stroke();
  }
  // Braziers (oil refills) — bigger flame, OIL tag when lit.
  for (const b of run.maze.braziers) {
    if (!seenAt(b)) continue;
    const [cx, cy] = center(b);
    if (b.lit) glowDot(ctx, cx, cy, ts * 1.6, 'rgba(255,150,50,0.85)', 0.55);
    ctx.fillStyle = '#3a2a1c';
    ctx.beginPath();
    ctx.moveTo(cx - ts * 0.4, cy + ts * 0.08);
    ctx.lineTo(cx + ts * 0.4, cy + ts * 0.08);
    ctx.lineTo(cx + ts * 0.22, cy + ts * 0.42);
    ctx.lineTo(cx - ts * 0.22, cy + ts * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.5, ts * 0.045);
    ctx.stroke();
    if (b.lit) {
      const flick = Math.sin(t * 11 + b.x * 3 + b.y) * ts * 0.06;
      ctx.fillStyle = '#ff7a1c';
      ctx.beginPath();
      ctx.moveTo(cx - ts * 0.24, cy + ts * 0.08);
      ctx.quadraticCurveTo(cx + flick, cy - ts * 0.66, cx + ts * 0.24, cy + ts * 0.08);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,50,0,0.7)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = P.amberBright;
      ctx.beginPath();
      ctx.moveTo(cx - ts * 0.12, cy + ts * 0.07);
      ctx.quadraticCurveTo(cx + flick * 0.6, cy - ts * 0.38, cx + ts * 0.12, cy + ts * 0.07);
      ctx.closePath();
      ctx.fill();
      if (ts >= 30) {
        rr(ctx, cx - 17, cy + ts * 0.44, 34, 15, 7);
        ctx.fillStyle = '#7a4208';
        ctx.fill();
        text(ctx, 'OIL', cx, cy + ts * 0.44 + 8, 11, '#ffffff', 'center', 900);
      }
    } else {
      text(ctx, '·', cx, cy - ts * 0.1, ts * 0.5, '#6b7c84', 'center');
    }
  }
  // Tide-shards — big cyan diamonds with white + dark outlines.
  for (const s of run.maze.shards) {
    if (s.taken || !seenAt(s)) continue;
    const [cx, cy] = center(s);
    const bob = Math.sin(t * 3 + s.x * 1.7 + s.y) * ts * 0.06;
    glowDot(ctx, cx, cy + bob, ts * 1.0, 'rgba(25,227,216,0.85)', 0.6);
    ctx.fillStyle = P.cyan;
    ctx.beginPath();
    ctx.moveTo(cx, cy + bob - ts * 0.4);
    ctx.lineTo(cx + ts * 0.27, cy + bob);
    ctx.lineTo(cx, cy + bob + ts * 0.4);
    ctx.lineTo(cx - ts * 0.27, cy + bob);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#065a5e';
    ctx.lineWidth = Math.max(2, ts * 0.06);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.moveTo(cx, cy + bob - ts * 0.4);
    ctx.lineTo(cx + ts * 0.12, cy + bob - ts * 0.02);
    ctx.lineTo(cx - ts * 0.12, cy + bob - ts * 0.02);
    ctx.closePath();
    ctx.fill();
  }
  // Brass keys — bigger, dark-outlined so they read on cream.
  for (const k of run.maze.keys) {
    if (k.taken || !seenAt(k)) continue;
    const [cx, cy] = center(k);
    const bob = Math.sin(t * 2.6 + k.x) * ts * 0.05;
    glowDot(ctx, cx, cy + bob, ts * 1.05, 'rgba(242,184,60,0.9)', 0.6);
    const keyPath = () => {
      ctx.beginPath();
      ctx.arc(cx - ts * 0.18, cy + bob, ts * 0.22, 0, Math.PI * 2);
      ctx.moveTo(cx + ts * 0.03, cy + bob);
      ctx.lineTo(cx + ts * 0.42, cy + bob);
      ctx.moveTo(cx + ts * 0.3, cy + bob);
      ctx.lineTo(cx + ts * 0.3, cy + bob + ts * 0.2);
      ctx.moveTo(cx + ts * 0.42, cy + bob);
      ctx.lineTo(cx + ts * 0.42, cy + bob + ts * 0.26);
    };
    ctx.strokeStyle = '#6b4708';
    ctx.lineWidth = Math.max(5, ts * 0.17);
    keyPath(); ctx.stroke();
    ctx.strokeStyle = P.brass;
    ctx.lineWidth = Math.max(3, ts * 0.11);
    keyPath(); ctx.stroke();
  }
  // Locked brass gates.
  for (const g of run.maze.gates) {
    const gx = L.x + g.x * ts;
    const gy = L.y + g.y * ts;
    ctx.globalAlpha = seenAt(g) ? 1 : 0.55;
    if (g.open) {
      ctx.fillStyle = 'rgba(160,105,20,0.55)';
      ctx.fillRect(gx + 2, gy + ts * 0.4, ts - 4, ts * 0.2);
      continue;
    }
    ctx.fillStyle = '#2e2008';
    ctx.fillRect(gx + 1, gy + 1, ts - 2, ts - 2);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.5, ts * 0.05);
    ctx.strokeRect(gx + 1.5, gy + 1.5, ts - 3, ts - 3);
    ctx.fillStyle = P.brass;
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(gx + ts * (0.13 + i * 0.23), gy + ts * 0.05, Math.max(3.5, ts * 0.12), ts * 0.9);
    }
    ctx.fillRect(gx + ts * 0.04, gy + ts * 0.28, ts * 0.92, Math.max(3.5, ts * 0.1));
    ctx.fillRect(gx + ts * 0.04, gy + ts * 0.64, ts * 0.92, Math.max(3.5, ts * 0.1));
    const [cx, cy] = center(g);
    ctx.fillStyle = '#1c1204';
    ctx.beginPath();
    ctx.arc(cx, cy, ts * 0.21, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = P.amberBright;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = P.amberBright;
    ctx.beginPath();
    ctx.arc(cx, cy - ts * 0.04, ts * 0.055, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(cx - ts * 0.035, cy, ts * 0.07, ts * 0.11);
  }
  ctx.globalAlpha = 1;
}

// Bold amber breadcrumb trail along the visited route + auto-walk dots +
// the Echo Ping's glowing dotted route snaking toward the EXIT.
function drawTrailAndPath(ctx, run, L, t) {
  const ts = L.tile;
  const center = (c) => [L.x + (c.x + 0.5) * ts, L.y + (c.y + 0.5) * ts];
  const trail = run.trail.slice(-90);
  if (trail.length > 1) {
    ctx.strokeStyle = 'rgba(255,157,28,0.5)';
    ctx.lineWidth = Math.max(3, ts * 0.22);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    trail.forEach((c, i) => {
      const [cx, cy] = center(c);
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
  }
  trail.forEach((c, i) => {
    const a = 0.35 + 0.65 * (i / Math.max(1, trail.length));
    const [cx, cy] = center(c);
    ctx.globalAlpha = a;
    ctx.fillStyle = P.trail;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(2.5, ts * 0.13), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(107,61,0,0.75)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  });
  ctx.globalAlpha = 1;

  if (run.autoPath.length) {
    ctx.fillStyle = '#0a7d8c';
    for (const c of run.autoPath) {
      const [cx, cy] = center(c);
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(3, ts * 0.13), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    const end = run.autoPath[run.autoPath.length - 1];
    const [ex, ey] = center(end);
    ctx.strokeStyle = '#0a7d8c';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(ex, ey, ts * 0.34, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Echo Ping route: fat glowing yellow line + bright pulsing dots.
  if (echoActive(run)) {
    const path = run.echoPath;
    const pulse = 0.5 + 0.5 * Math.sin(t * 6);
    ctx.strokeStyle = 'rgba(255,196,0,' + (0.4 + pulse * 0.25) + ')';
    ctx.lineWidth = Math.max(5, ts * 0.36);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    path.forEach((c, i) => {
      const [cx, cy] = center(c);
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    path.forEach((c, i) => {
      const [cx, cy] = center(c);
      const wave = 0.5 + 0.5 * Math.sin(t * 7 - i * 0.55);
      ctx.fillStyle = P.echo;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(3.5, ts * (0.15 + wave * 0.07)), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#8a6a00';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    });
    // Expanding rings from the keeper: the ping itself, still ringing.
    const [pcx, pcy] = center(run.player);
    for (let i = 0; i < 2; i++) {
      const frac = ((t * 0.9 + i * 0.5) % 1);
      ctx.strokeStyle = 'rgba(255,228,94,' + (0.75 * (1 - frac)) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(pcx, pcy, ts * (0.6 + frac * 2.6), 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawWraith(ctx, run, L, w, t) {
  const ts = L.tile;
  const cx = L.x + (w.px + 0.5) * ts;
  const cy = L.y + (w.py + 0.5) * ts + Math.sin(t * 4 + w.x * 2) * ts * 0.05;
  glowDot(ctx, cx, cy, ts * 1.35, 'rgba(150,100,255,0.85)', 0.55);
  ctx.fillStyle = w.scared > 0 ? 'rgba(225,215,255,0.95)' : 'rgba(150,110,255,0.96)';
  ctx.beginPath();
  ctx.arc(cx, cy - ts * 0.1, ts * 0.38, Math.PI, 0);
  ctx.lineTo(cx + ts * 0.38, cy + ts * 0.42);
  for (let i = 0; i < 4; i++) {
    const fx = cx + ts * 0.38 - (i + 0.5) * ts * 0.19;
    ctx.quadraticCurveTo(fx, cy + ts * (0.2 + 0.1 * Math.sin(t * 9 + i * 1.6)), fx - ts * 0.095, cy + ts * 0.42);
  }
  ctx.lineTo(cx - ts * 0.38, cy - ts * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(2, ts * 0.06);
  ctx.stroke();
  ctx.fillStyle = '#1c1038';
  const lookX = Math.sign(run.player.x - w.x) * ts * 0.05;
  ctx.beginPath();
  ctx.arc(cx - ts * 0.14 + lookX, cy - ts * 0.15, ts * 0.07, 0, Math.PI * 2);
  ctx.arc(cx + ts * 0.14 + lookX, cy - ts * 0.15, ts * 0.07, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx + lookX, cy + ts * 0.08, ts * 0.09, ts * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();
}

// The keeper, big: ~0.42-cell radius, white outline, warm glow, pulsing
// ring, and a YOU tag so nobody has to hunt for the player.
function drawPlayer(ctx, run, L, t) {
  const ts = L.tile;
  const p = run.player;
  let bx = 0, by = 0;
  if (run.bump > 0) { bx = run.bumpDir[0] * run.bump * ts * 0.14; by = run.bumpDir[1] * run.bump * ts * 0.14; }
  const cx = L.x + (p.px + 0.5) * ts + bx;
  const cy = L.y + (p.py + 0.5) * ts + by;
  const bob = p.moving ? Math.abs(Math.sin(t * 14)) * ts * 0.06 : Math.sin(t * 2.4) * ts * 0.02;
  if (run.invuln > 0 && Math.floor(t * 10) % 2 === 0) ctx.globalAlpha = 0.5;
  const pulse = 0.5 + 0.5 * Math.sin(t * 4.2);
  // Warm glow + pulsing ring.
  glowDot(ctx, cx, cy, ts * 1.7, 'rgba(255,170,60,0.95)', 0.75);
  ctx.strokeStyle = 'rgba(255,255,255,' + (0.75 + pulse * 0.25) + ')';
  ctx.lineWidth = Math.max(2.5, ts * 0.08);
  ctx.beginPath();
  ctx.arc(cx, cy, ts * (0.5 + pulse * 0.1), 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,157,28,0.9)';
  ctx.lineWidth = Math.max(2, ts * 0.055);
  ctx.beginPath();
  ctx.arc(cx, cy, ts * (0.58 + pulse * 0.1), 0, Math.PI * 2);
  ctx.stroke();
  // Shadow + cloak (0.42-cell radius body).
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + ts * 0.44, ts * 0.38, ts * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e07f1e';
  ctx.beginPath();
  ctx.moveTo(cx, cy - ts * 0.58 - bob);
  ctx.quadraticCurveTo(cx + ts * 0.44, cy - ts * 0.12 - bob, cx + ts * 0.38, cy + ts * 0.46);
  ctx.quadraticCurveTo(cx, cy + ts * 0.34, cx - ts * 0.38, cy + ts * 0.46);
  ctx.quadraticCurveTo(cx - ts * 0.44, cy - ts * 0.12 - bob, cx, cy - ts * 0.52 - bob);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(2.5, ts * 0.075);
  ctx.stroke();
  // Cyan scarf so the keeper reads at a glance, even shrunk.
  ctx.fillStyle = P.cyan;
  rr(ctx, cx - ts * 0.26, cy - ts * 0.12 - bob, ts * 0.52, ts * 0.16, ts * 0.08);
  ctx.fill();
  ctx.strokeStyle = '#065a5e';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Hood + face.
  ctx.fillStyle = '#0a5561';
  ctx.beginPath();
  ctx.arc(cx, cy - ts * 0.3 - bob, ts * 0.27, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(2, ts * 0.05);
  ctx.stroke();
  ctx.fillStyle = '#f2c99a';
  ctx.beginPath();
  ctx.arc(cx + p.face * ts * 0.04, cy - ts * 0.25 - bob, ts * 0.17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#20303a';
  ctx.beginPath();
  ctx.arc(cx + p.face * ts * 0.1, cy - ts * 0.28 - bob, ts * 0.036, 0, Math.PI * 2);
  ctx.fill();
  // The lantern, held out toward facing.
  const lx = cx + p.face * ts * 0.5;
  const ly = cy + ts * 0.04 - bob + Math.sin(t * 5) * ts * 0.03;
  ctx.strokeStyle = '#f2c99a';
  ctx.lineWidth = Math.max(2.5, ts * 0.09);
  ctx.beginPath();
  ctx.moveTo(cx + p.face * ts * 0.2, cy - bob);
  ctx.lineTo(lx, ly - ts * 0.14);
  ctx.stroke();
  glowDot(ctx, lx, ly, ts * 1.15, 'rgba(255,184,77,0.95)', 0.85);
  ctx.fillStyle = '#3a2a1c';
  rr(ctx, lx - ts * 0.14, ly - ts * 0.2, ts * 0.28, ts * 0.4, 3);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1.5, ts * 0.04);
  ctx.stroke();
  ctx.fillStyle = P.amberBright;
  rr(ctx, lx - ts * 0.09, ly - ts * 0.14, ts * 0.18, ts * 0.28, 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  // YOU tag above the keeper.
  const tagY = cy - ts * 0.98 - bob;
  rr(ctx, cx - 23, tagY - 10, 46, 20, 10);
  ctx.fillStyle = '#b35c00';
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, 'YOU', cx, tagY + 1, 14, '#ffffff', 'center', 900);
  ctx.fillStyle = '#b35c00';
  ctx.beginPath();
  ctx.moveTo(cx - 6, tagY + 9);
  ctx.lineTo(cx + 6, tagY + 9);
  ctx.lineTo(cx, tagY + 17);
  ctx.closePath();
  ctx.fill();
}

function drawParticles(ctx, run, L) {
  const ts = L.tile;
  for (const part of run.particles) {
    const age = run.time - part.born;
    if (age < 0 || age > part.life) continue;
    const a = 1 - age / part.life;
    ctx.globalAlpha = a;
    ctx.fillStyle = part.color;
    ctx.beginPath();
    ctx.arc(
      L.x + (part.x + 0.5 + part.vx * age) * ts,
      L.y + (part.y + 0.5 + part.vy * age + 1.6 * age * age) * ts,
      Math.max(1.6, part.size * ts), 0, Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of run.floaters) {
    const age = run.time - f.born;
    if (age < 0 || age > 1.4) continue;
    ctx.globalAlpha = Math.max(0, 1 - age / 1.4);
    const fx = L.x + (f.x + 0.5) * ts;
    const fy = L.y + (f.y + 0.1 - age * 0.55) * ts;
    ctx.font = '900 ' + Math.max(15, ts * 0.44) + 'px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(20,30,20,0.85)';
    ctx.strokeText(f.text, fx, fy);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, fx, fy);
  }
  ctx.globalAlpha = 1;
}

// ---------- chart (minimap that fills as you explore) ----------

function drawChart(ctx, run, x, y, w, h) {
  panel(ctx, x, y, w, h, '#081c28', P.panelEdge);
  const { maze } = run;
  const ts = Math.min((w - 16) / maze.w, (h - 16) / maze.h);
  const ox = x + (w - ts * maze.w) / 2;
  const oy = y + (h - ts * maze.h) / 2;
  for (let cy = 0; cy < maze.h; cy++) {
    for (let cx = 0; cx < maze.w; cx++) {
      const seen = run.explored.has(keyOf(cx, cy));
      if (!seen) {
        ctx.fillStyle = 'rgba(90,150,170,0.14)';
        ctx.fillRect(ox + cx * ts + 0.5, oy + cy * ts + 0.5, ts - 1, ts - 1);
        continue;
      }
      // Same language as the board: cream floor, near-black wall, blue flood.
      if (maze.grid[cy][cx] === 1) ctx.fillStyle = '#16344a';
      else if (run.flooded.has(keyOf(cx, cy))) ctx.fillStyle = P.water;
      else ctx.fillStyle = '#f2e3ba';
      ctx.fillRect(ox + cx * ts, oy + cy * ts, ts, ts);
    }
  }
  const dot = (c, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ox + (c.x + 0.5) * ts, oy + (c.y + 0.5) * ts, r, 0, Math.PI * 2);
    ctx.fill();
  };
  // Echo route also glows on the chart.
  if (echoActive(run)) {
    for (const c of run.echoPath) dot(c, P.echo, Math.max(2, ts * 0.3));
  }
  for (const k of run.chalk) {
    const [cx, cy] = k.split(',').map(Number);
    dot({ x: cx, y: cy }, '#b35c00', Math.max(2, ts * 0.24));
  }
  for (const s of run.maze.shards) if (!s.taken && run.explored.has(keyOf(s.x, s.y))) dot(s, '#0a9d96', Math.max(2.2, ts * 0.28));
  for (const k of run.maze.keys) if (!k.taken && run.explored.has(keyOf(k.x, k.y))) dot(k, P.brass, Math.max(2.5, ts * 0.34));
  for (const g of run.maze.gates) if (!g.open) dot(g, '#8a6420', Math.max(2.5, ts * 0.36));
  // Exit always charted: the beacon is visible from anywhere.
  dot(maze.exit, P.coral, Math.max(4, ts * 0.5));
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(ox + (maze.exit.x + 0.5) * ts, oy + (maze.exit.y + 0.5) * ts, Math.max(5.5, ts * 0.66), 0, Math.PI * 2);
  ctx.stroke();
  dot(run.player, '#ff9d1c', Math.max(4, ts * 0.5));
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(ox + (run.player.px + 0.5) * ts, oy + (run.player.py + 0.5) * ts, Math.max(5.5, ts * 0.66), 0, Math.PI * 2);
  ctx.stroke();
}

// ---------- HUD sidebar ----------

function drawSidebar(ctx, run, t, opts) {
  panel(ctx, SIDE.x, SIDE.y, SIDE.w, SIDE.h);
  const x = SIDE.x + 16;
  const w = SIDE.w - 32;
  text(ctx, 'LANTERNDEEP', x, 42, 34, P.amber, 'left', 900);
  text(ctx, 'Chart the Flooding Maze', x, 68, 16, P.muted, 'left', 600);
  text(ctx, 'DEPTH ' + (run.depthIndex + 1) + '/5 · ' + run.depth.name, x, 94, 17, P.cyan, 'left', 800);
  text(ctx, 'seed ' + run.seed, x + w, 94, 14, P.muted, 'right', 600);

  // Timer / steps / score boxes: the run is timed and counted, big.
  const boxes = [
    { label: 'TIMER', value: formatTime(run.time), sub: 'par ' + formatTime(run.depth.parTime), color: P.text },
    { label: 'STEPS', value: String(run.steps), sub: 'par ' + run.depth.parSteps, color: P.text },
    { label: 'SCORE', value: String(liveScore(run)), sub: 'best ' + (opts.best || 0), color: P.amberBright },
  ];
  const bw = (w - 16) / 3;
  boxes.forEach((b, i) => {
    const bx = x + i * (bw + 8);
    panel(ctx, bx, 106, bw, 60, '#0a2434', P.panelEdge);
    text(ctx, b.label, bx + bw / 2, 119, 13, P.muted, 'center', 800);
    text(ctx, b.value, bx + bw / 2, 142, 27, b.color, 'center', 900);
    text(ctx, b.sub, bx + bw / 2, 159, 12, P.muted, 'center', 600);
  });

  // Shards + keys row.
  panel(ctx, x, 172, w, 36, '#0a2434', P.panelEdge);
  ctx.fillStyle = P.cyan;
  ctx.beginPath();
  const dcx = x + 22, dcy = 190;
  ctx.moveTo(dcx, dcy - 10); ctx.lineTo(dcx + 7, dcy); ctx.lineTo(dcx, dcy + 10); ctx.lineTo(dcx - 7, dcy);
  ctx.closePath(); ctx.fill();
  text(ctx, 'SHARDS ' + run.shardsTaken + '/' + run.maze.shards.length, x + 40, 190, 18, P.text, 'left', 800);
  text(ctx, 'KEYS ' + run.keysHeld + ' held · ' + run.keysTaken + '/' + run.maze.keys.length + ' found', x + w - 12, 190, 16, P.brass, 'right', 800);

  const floodIn = Math.max(0, run.depth.floodDelay - run.time);
  const floodLabel = run.floodProgress > 0 ? 'FLOOD RISING' : 'FLOOD in ' + Math.ceil(floodIn) + 's';
  meter(ctx, x, 214, w, 'LANTERN OIL', run.oil / 100, run.oil < 28 ? P.coral : P.amber, Math.max(0, Math.ceil(run.oil)) + '/100');
  meter(ctx, x, 244, w, floodLabel, run.floodProgress, P.waterBright, Math.round(run.floodProgress * 100) + '% risen');
  meter(ctx, x, 274, w, 'STAMINA (Shift sprint)', run.stamina / 100, P.good, Math.round(run.stamina) + '');

  // Four tool cards (clickable): Echo Ping leads, then flare/chalk/rope.
  const echoCool = Math.max(0, run.echoReadyAt - run.time);
  const tools = [
    {
      key: 'Q', name: 'ECHO', active: echoActive(run) || echoCool <= 0,
      hint1: 'route ping', hint2: echoActive(run) ? 'ROUTE LIT!' : echoCool > 0 ? 'wait ' + echoCool.toFixed(1) + 's' : 'oil -' + TUNING.echoOilCost,
    },
    { key: 'F', name: 'FLARE', active: run.tools.flare > 0, hint1: 'reveal+scare', hint2: '×' + run.tools.flare + ' left' },
    { key: 'C', name: 'CHALK', active: run.tools.chalk > 0, hint1: 'mark tile', hint2: '×' + run.tools.chalk + ' left' },
    { key: 'R', name: 'ROPE', active: run.tools.rope > 0, hint1: 'recall home', hint2: '-250 · ×' + run.tools.rope },
  ];
  tools.forEach((tool, i) => {
    const bx = TOOL_X0 + i * (TOOL_W + TOOL_GAP);
    const lit = i === 0 && echoActive(run);
    panel(ctx, bx, TOOL_Y, TOOL_W, TOOL_H, lit ? '#4a3d08' : tool.active ? '#0a2434' : '#0a1a24',
      lit ? P.echo : tool.active ? P.amber : P.panelEdge);
    text(ctx, tool.key + ' ' + tool.name, bx + TOOL_W / 2, TOOL_Y + 14, 15,
      i === 0 ? P.echo : tool.active ? P.text : P.muted, 'center', 900);
    text(ctx, tool.hint1, bx + TOOL_W / 2, TOOL_Y + 31, 11.5, P.muted, 'center', 600);
    text(ctx, tool.hint2, bx + TOOL_W / 2, TOOL_Y + 45, 11.5,
      lit ? P.echo : P.amberBright, 'center', 800);
  });

  // Compass strip: arrow + walking distance to the EXIT, always live.
  const comp = exitCompass(run);
  panel(ctx, x, 374, w, 38, '#0a2434', P.coral);
  const dialX = x + 26;
  const dialY = 393;
  ctx.beginPath();
  ctx.arc(dialX, dialY, 15, 0, Math.PI * 2);
  ctx.fillStyle = '#081c28';
  ctx.fill();
  ctx.strokeStyle = P.muted;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  text(ctx, 'N', dialX, dialY - 10, 9, P.muted, 'center', 900);
  ctx.save();
  ctx.translate(dialX, dialY);
  ctx.rotate(comp.angle);
  ctx.fillStyle = P.coral;
  ctx.beginPath();
  ctx.moveTo(12, 0); ctx.lineTo(-4, -6); ctx.lineTo(-1, 0); ctx.lineTo(-4, 6);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
  text(ctx, 'EXIT ' + comp.cells + ' cells ' + comp.bearing, x + 52, 393, 19, P.text, 'left', 900);
  text(ctx, echoActive(run) ? 'ECHO ROUTE LIT' : 'Q ping lights it', x + w - 10, 393, 13,
    echoActive(run) ? P.echo : P.muted, 'right', 800);

  text(ctx, 'CHART — fills as you explore', x, 426, 16, P.amberBright, 'left', 800);
  text(ctx, Math.round(exploredFraction(run) * 100) + '% charted', x + w, 426, 15, P.cyan, 'right', 800);
  drawChart(ctx, run, x, 436, w, 162);

  // Legend row: the four things a glance must identify.
  const legend = [
    { label: 'YOU', draw: (lx, ly) => { ctx.fillStyle = '#ff9d1c'; ctx.beginPath(); ctx.arc(lx, ly, 7, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); } },
    { label: 'EXIT', draw: (lx, ly) => { ctx.fillStyle = P.coral; ctx.beginPath(); ctx.arc(lx, ly, 7, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); } },
    { label: 'flooded', draw: (lx, ly) => { ctx.fillStyle = P.water; ctx.fillRect(lx - 8, ly - 7, 16, 14); ctx.strokeStyle = P.waterBright; ctx.lineWidth = 1.5; ctx.strokeRect(lx - 8, ly - 7, 16, 14); } },
    { label: 'echo route', draw: (lx, ly) => { ctx.fillStyle = P.echo; ctx.beginPath(); ctx.arc(lx, ly, 6, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#8a6a00'; ctx.lineWidth = 1.8; ctx.stroke(); } },
  ];
  let lx = x + 8;
  for (const item of legend) {
    item.draw(lx, 614);
    text(ctx, item.label, lx + 12, 614, 13.5, P.text, 'left', 700);
    lx += 24 + item.label.length * 8.2 + 14;
  }

  wrapText(ctx, 'OBJECTIVE: reach the coral EXIT before the flood. Q echo ping lights the route (-6 oil).', x, 642, w, 14.5, P.text, 19);
  const controls = [
    'WASD/arrows move · Shift sprint · click = auto-walk',
    'Q echo · F flare · C chalk · R rope',
    'P pause · H help · M ' + (opts.muted ? 'unmute' : 'mute'),
  ];
  controls.forEach((line, i) => text(ctx, line, x, 688 + i * 22, 13, P.muted, 'left', 600));
  if (run.invuln > 0) text(ctx, 'WRAITH STING — shake it off!', x, 758, 15, P.bad, 'left', 800);
  else if (echoActive(run)) text(ctx, 'Echo route lit — follow the yellow dots!', x, 758, 15, P.echo, 'left', 800);
}

// ---------- overlays ----------

function overlayPanel(ctx, w, h) {
  const x = LEFT.x + (LEFT.w - w) / 2;
  const y = LEFT.y + (LEFT.h - h) / 2;
  ctx.fillStyle = 'rgba(4,14,20,0.55)';
  ctx.fillRect(LEFT.x, LEFT.y, LEFT.w, LEFT.h);
  rr(ctx, x, y, w, h, 18);
  ctx.fillStyle = 'rgba(9,32,44,0.94)';
  ctx.fill();
  ctx.strokeStyle = P.amber;
  ctx.lineWidth = 3;
  ctx.stroke();
  return { x, y, w, h, cx: x + w / 2 };
}

function drawTitle(ctx, run, t, opts) {
  const o = overlayPanel(ctx, 700, 560);
  text(ctx, 'LANTERNDEEP', o.cx, o.y + 58, 54, P.amber, 'center', 900);
  text(ctx, 'Chart the Flooding Maze', o.cx, o.y + 100, 22, P.cyan, 'center', 700);
  wrapText(ctx, 'Five flooded stone depths. Reach each coral exit gate before the water rises, gather tide-shards, spend brass keys on shortcuts — and keep your lantern lit while wraiths hunt your steps.', o.x + 60, o.y + 140, o.w - 120, 17, P.text, 24);
  // Depth select cards.
  DEPTHS.forEach((d, i) => {
    const cw = 118;
    const cx = o.x + 40 + i * (cw + 12);
    const cy = o.y + 232;
    const selected = i === run.depthIndex;
    panel(ctx, cx, cy, cw, 104, selected ? '#14404f' : '#0a2434', selected ? P.amber : P.panelEdge);
    text(ctx, String(i + 1), cx + cw / 2, cy + 26, 30, selected ? P.amber : P.muted, 'center', 900);
    const words = d.name.replace('The ', '').split(' ');
    words.forEach((word, wi) => text(ctx, word, cx + cw / 2, cy + 56 + wi * 17, 13.5, P.text, 'center', 700));
    text(ctx, d.w + '×' + d.h, cx + cw / 2, cy + 92, 12, P.muted, 'center', 600);
  });
  const lines = [
    'WASD / arrows move · Shift sprint · click a tile to auto-walk',
    'Q echo ping lights the route to EXIT · F flare · C chalk · R rope',
    'Wraiths move when you move. The flood does not wait. Oil is life.',
  ];
  lines.forEach((line, i) => text(ctx, line, o.cx, o.y + 386 + i * 27, 16.5, P.muted, 'center', 600));
  const pulse = 0.65 + 0.35 * Math.sin(t * 4);
  ctx.globalAlpha = pulse;
  text(ctx, 'Press ENTER or click to descend — keys 1-5 pick a depth', o.cx, o.y + 492, 19, P.amberBright, 'center', 900);
  ctx.globalAlpha = 1;
  text(ctx, 'seed ' + run.seed + ' · best campaign ' + (opts.best || 0), o.cx, o.y + 526, 14, P.muted, 'center', 600);
}

function statRows(ctx, o, rows, startY) {
  rows.forEach(([label, value], i) => {
    const y = startY + i * 34;
    text(ctx, label, o.x + 90, y, 18, P.muted, 'left', 600);
    text(ctx, value, o.x + o.w - 90, y, 19, P.text, 'right', 800);
  });
}

function drawClear(ctx, run, t, complete) {
  const o = overlayPanel(ctx, 620, 520);
  text(ctx, complete ? 'CAMPAIGN COMPLETE!' : 'DEPTH ' + (run.depthIndex + 1) + ' CLEARED!', o.cx, o.y + 52, 40, P.amber, 'center', 900);
  text(ctx, complete ? 'All five depths charted. The lantern still burns.' : run.depth.name + ' is charted. Deeper water waits.', o.cx, o.y + 92, 17, P.cyan, 'center', 600);
  // Rank medallion.
  const rankColors = { S: P.amberBright, A: P.good, B: P.cyan, C: P.muted };
  ctx.beginPath();
  ctx.arc(o.cx, o.y + 168, 46, 0, Math.PI * 2);
  ctx.fillStyle = '#0a2434';
  ctx.fill();
  ctx.strokeStyle = rankColors[run.rank] || P.amber;
  ctx.lineWidth = 4;
  ctx.stroke();
  text(ctx, run.rank || 'C', o.cx, o.y + 170, 54, rankColors[run.rank] || P.amber, 'center', 900);
  text(ctx, 'RANK', o.cx, o.y + 230, 14, P.muted, 'center', 800);
  const f = run.finalScore;
  statRows(ctx, o, [
    ['Time ' + formatTime(run.time) + ' (par ' + formatTime(run.depth.parTime) + ')', '+' + f.timeBonus],
    ['Steps ' + run.steps + ' (par ' + run.depth.parSteps + ')', '+' + f.stepBonus],
    ['Shards ' + run.shardsTaken + '/' + run.maze.shards.length + ' · pickups', '+' + (f.pickups + f.shardBonus)],
    ['Oil left ' + Math.max(0, Math.round(run.oil)) + ' · tools kept · ' + run.echoPings + ' pings', '+' + (f.oilBonus + f.toolBonus)],
    ['Depth clear bonus', '+' + f.clear],
  ], o.y + 272);
  text(ctx, 'DEPTH SCORE ' + f.total + '   ·   CAMPAIGN ' + (run.campaignScore + f.total), o.cx, o.y + 452, 20, P.amberBright, 'center', 900);
  const pulse = 0.65 + 0.35 * Math.sin(t * 4);
  ctx.globalAlpha = pulse;
  text(ctx, complete ? 'Press ENTER to chart a new descent' : 'Press ENTER to descend to depth ' + (run.depthIndex + 2), o.cx, o.y + 488, 18, P.text, 'center', 800);
  ctx.globalAlpha = 1;
}

function drawOver(ctx, run, t) {
  const o = overlayPanel(ctx, 600, 440);
  text(ctx, 'THE LANTERN IS OUT', o.cx, o.y + 56, 40, P.coral, 'center', 900);
  wrapText(ctx, run.overReason, o.x + 70, o.y + 108, o.w - 140, 18, P.text, 25);
  statRows(ctx, o, [
    ['Depth reached', (run.depthIndex + 1) + '/5 · ' + run.depth.name],
    ['Survived', formatTime(run.time) + ' · ' + run.steps + ' steps'],
    ['Shards gathered', run.shardsTaken + '/' + run.maze.shards.length],
    ['Chart filled', Math.round(exploredFraction(run) * 100) + '%'],
    ['Campaign score', String(liveScore(run))],
  ], o.y + 176);
  const pulse = 0.65 + 0.35 * Math.sin(t * 4);
  ctx.globalAlpha = pulse;
  text(ctx, 'Press ENTER to retry this depth', o.cx, o.y + 392, 19, P.amberBright, 'center', 900);
  ctx.globalAlpha = 1;
}

function drawPauseHelp(ctx, run, help) {
  const o = overlayPanel(ctx, 620, help ? 536 : 300);
  text(ctx, help ? 'KEEPER’S HANDBOOK' : 'PAUSED', o.cx, o.y + 52, 38, P.amber, 'center', 900);
  if (!help) {
    text(ctx, 'The flood holds its breath. (It doesn’t. Hurry back.)', o.cx, o.y + 104, 17, P.muted, 'center', 600);
    text(ctx, 'P / Esc resume · H handbook · M mute', o.cx, o.y + 168, 18, P.text, 'center', 700);
    text(ctx, 'Timer ' + formatTime(run.time) + ' · steps ' + run.steps + ' · score ' + liveScore(run), o.cx, o.y + 216, 17, P.cyan, 'center', 700);
    return;
  }
  const lines = [
    ['Goal', 'Reach the coral EXIT gate in each of 5 depths.'],
    ['Compass', 'Sidebar arrow + cells to EXIT, always live.'],
    ['Q Echo', 'Ping: route to EXIT lit 4s, wraiths startled. -6 oil.'],
    ['Oil', 'Your lantern burns down; floodwater and wraiths drain it fast.'],
    ['Flood', 'After a grace period water seeps from the low corners.'],
    ['Wraiths', 'They step when you step — plan freely, wander carefully.'],
    ['Keys', 'Brass keys open locked gates: shortcuts, never the only way.'],
    ['F Flare', 'Reveals the chart around you and scares wraiths back.'],
    ['C Chalk', 'Mark a tile so a dead end never fools you twice.'],
    ['R Rope', 'Recall to the entrance for 250 score.'],
    ['Click', 'Auto-walk a charted route; any key cancels. Tool cards click too.'],
    ['Score', 'Shards, speed vs par, few steps, oil and tools kept.'],
  ];
  lines.forEach(([k, v], i) => {
    const y = o.y + 100 + i * 34;
    text(ctx, k, o.x + 48, y, 17, P.amberBright, 'left', 800);
    text(ctx, v, o.x + 148, y, 15.5, P.text, 'left', 600);
  });
  text(ctx, 'H / Esc close', o.cx, o.y + o.h - 30, 16, P.muted, 'center', 700);
}

// ---------- whole frame ----------

export function drawGame(ctx, run, t, opts = {}) {
  const bg = ctx.createLinearGradient(0, 0, 0, 800);
  bg.addColorStop(0, '#0a2636');
  bg.addColorStop(1, P.ink);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1280, 800);

  panel(ctx, LEFT.x, LEFT.y, LEFT.w, LEFT.h);
  // Title bar over the maze.
  text(ctx, '◆ LANTERNDEEP', LEFT.x + 18, 44, 26, P.amber, 'left', 900);
  text(ctx, 'DEPTH ' + (run.depthIndex + 1) + '/5 · ' + run.depth.name.toUpperCase(), LEFT.x + LEFT.w / 2, 44, 20, P.cyan, 'center', 800);
  text(ctx, formatTime(run.time) + ' · ' + run.steps + ' steps', LEFT.x + LEFT.w - 18, 44, 19, P.text, 'right', 800);
  text(ctx, 'Follow the amber trail · Q echo ping lights the route to the coral EXIT', LEFT.x + 18, 72, 15, P.muted, 'left', 600);
  text(ctx, 'oil ' + Math.max(0, Math.ceil(run.oil)) + ' · flood ' + Math.round(run.floodProgress * 100) + '%', LEFT.x + LEFT.w - 18, 72, 15, run.oil < 28 ? P.bad : P.muted, 'right', 700);

  const L = mazeLayout(run);
  ctx.save();
  rr(ctx, L.x - 6, L.y - 6, L.w + 12, L.h + 12, 10);
  ctx.fillStyle = '#071a26';
  ctx.fill();
  ctx.strokeStyle = P.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.rect(L.x, L.y, L.w, L.h);
  ctx.clip();
  if (run.shake > 0) {
    ctx.translate(Math.sin(t * 70) * run.shake * 7, Math.cos(t * 83) * run.shake * 6);
  }
  drawTiles(ctx, run, L, t);
  drawTrailAndPath(ctx, run, L, t);
  drawFeatures(ctx, run, L, t);
  drawExit(ctx, run, L, t);
  for (const w of run.wraiths) {
    if (run.explored.has(keyOf(w.x, w.y)) || Math.hypot(w.x - run.player.x, w.y - run.player.y) <= 4.5) {
      drawWraith(ctx, run, L, w, t);
    }
  }
  drawPlayer(ctx, run, L, t);
  // Lantern light: a warm pool around the keeper. Round 2 keeps the shade
  // feather-light so corridors stay bright everywhere on the board.
  const pcx = L.x + (run.player.px + 0.5) * L.tile;
  const pcy = L.y + (run.player.py + 0.5) * L.tile;
  const lightR = L.tile * (4.4 + run.flareGlow * 2.4) * (0.96 + 0.04 * Math.sin(t * 7.3));
  glowDot(ctx, pcx, pcy, lightR, 'rgba(255,170,70,0.5)', 0.42);
  const shade = ctx.createRadialGradient(pcx, pcy, lightR * 0.7, pcx, pcy, Math.max(L.w, L.h) * 0.75);
  shade.addColorStop(0, 'rgba(2,10,16,0)');
  shade.addColorStop(1, 'rgba(2,10,16,0.1)');
  ctx.fillStyle = shade;
  ctx.fillRect(L.x, L.y, L.w, L.h);
  drawParticles(ctx, run, L);
  ctx.restore();

  // Message strip under the maze.
  panel(ctx, LEFT.x + 14, 726, LEFT.w - 28, 46, '#0a2434', P.panelEdge);
  text(ctx, '›', LEFT.x + 32, 749, 22, P.amber, 'center', 900);
  wrapText(ctx, run.message, LEFT.x + 48, 749, LEFT.w - 90, 16.5, P.text, 20);

  drawSidebar(ctx, run, t, opts);

  if (run.status === 'title') drawTitle(ctx, run, t, opts);
  else if (run.status === 'clear') drawClear(ctx, run, t, false);
  else if (run.status === 'complete') drawClear(ctx, run, t, true);
  else if (run.status === 'over') drawOver(ctx, run, t);
  else if (run.status === 'paused') drawPauseHelp(ctx, run, false);
  else if (run.status === 'help') drawPauseHelp(ctx, run, true);
}
