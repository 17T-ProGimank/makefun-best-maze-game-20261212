// Canvas rendering: the flooded maze, the keeper's lantern, the dense HUD
// sidebar, the chart that fills as you explore, and every overlay screen.

import { PALETTE as P, DEPTHS } from './config.js';
import { keyOf } from './maze.js';
import { tileHash } from './random.js';
import { formatTime, liveScore, exploredFraction } from './state.js';

const FONT = "'Trebuchet MS', Verdana, sans-serif";
const LEFT = { x: 14, y: 14, w: 854, h: 772 };
const SIDE = { x: 880, y: 14, w: 386, h: 772 };
const MAZE_AREA = { x: 30, y: 94, w: 822, h: 618 };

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

// ---------- maze tiles ----------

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
        // Stone wall block: beveled face, lit top edge, per-tile wear.
        ctx.fillStyle = seen ? P.wallFace : P.wallDim;
        ctx.fillRect(px, py, ts, ts);
        if (seen) {
          ctx.fillStyle = v > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.10)';
          ctx.fillRect(px + 2, py + 2, ts - 4, ts - 4);
          const belowFloor = y + 1 < maze.h && maze.grid[y + 1][x] === 0;
          ctx.fillStyle = P.wallTop;
          ctx.fillRect(px + 1, py + 1, ts - 2, Math.max(3, ts * 0.22));
          if (belowFloor) {
            ctx.fillStyle = 'rgba(0,0,0,0.35)';
            ctx.fillRect(px + 1, py + ts - Math.max(3, ts * 0.16), ts - 2, Math.max(3, ts * 0.16) - 1);
          }
          if (v > 0.78 && ts >= 24) {
            ctx.strokeStyle = 'rgba(6,20,28,0.55)';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(px + ts * (0.25 + v * 0.3), py + ts * 0.3);
            ctx.lineTo(px + ts * 0.55, py + ts * 0.62);
            ctx.lineTo(px + ts * 0.42, py + ts * 0.85);
            ctx.stroke();
          }
          if (v < 0.16 && ts >= 24) {
            ctx.fillStyle = 'rgba(90,180,140,0.35)';
            ctx.beginPath();
            ctx.arc(px + ts * (0.3 + v), py + ts * 0.72, ts * 0.09, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          // Unexplored stone stays a readable silhouette, never a void.
          ctx.fillStyle = 'rgba(140,200,220,0.16)';
          ctx.fillRect(px + 1, py + 1, ts - 2, Math.max(3, ts * 0.2));
          ctx.fillStyle = v > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.08)';
          ctx.fillRect(px + 2, py + ts * 0.24, ts - 4, ts * 0.72);
        }
      } else {
        ctx.fillStyle = seen
          ? ((x + y) % 2 ? P.floorA : P.floorB)
          : ((x + y) % 2 ? P.floorDim : '#0f2a3a');
        ctx.fillRect(px, py, ts, ts);
        if (seen && ts >= 22) {
          ctx.strokeStyle = 'rgba(6,20,28,0.35)';
          ctx.lineWidth = 1;
          ctx.strokeRect(px + 0.5, py + 0.5, ts - 1, ts - 1);
          if (v > 0.82) {
            ctx.fillStyle = 'rgba(200,230,235,0.16)';
            ctx.beginPath();
            ctx.arc(px + ts * v, py + ts * (1 - v), 2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        // Flood water over the floor.
        if (run.flooded.has(keyOf(x, y))) {
          const wave = 0.5 + 0.5 * Math.sin(t * 2.4 + x * 0.9 + y * 1.3);
          ctx.fillStyle = seen ? 'rgba(24,110,160,0.66)' : 'rgba(24,110,160,0.34)';
          ctx.fillRect(px, py, ts, ts);
          if (seen && ts >= 20) {
            ctx.strokeStyle = 'rgba(140,225,250,' + (0.35 + wave * 0.4) + ')';
            ctx.lineWidth = 2;
            ctx.beginPath();
            const wy = py + ts * (0.35 + wave * 0.3);
            ctx.moveTo(px + 3, wy);
            ctx.quadraticCurveTo(px + ts / 2, wy - ts * 0.14, px + ts - 3, wy);
            ctx.stroke();
          }
        }
      }
    }
  }
  // Entrance marker.
  const sx = L.x + (maze.start.x + 0.5) * ts;
  const sy = L.y + (maze.start.y + 0.5) * ts;
  ctx.strokeStyle = 'rgba(255,184,77,0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sx, sy, ts * 0.34, 0, Math.PI * 2);
  ctx.stroke();
  if (ts >= 26) text(ctx, 'IN', sx, sy, Math.min(13, ts * 0.34), P.amber, 'center', 800);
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
  // Beacon beam so the way out is always findable.
  const beam = ctx.createLinearGradient(cx, ey - ts * 2.6, cx, ey + ts);
  beam.addColorStop(0, 'rgba(255,93,71,0)');
  beam.addColorStop(1, 'rgba(255,93,71,0.55)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(cx - ts * 0.16, ey + ts * 0.2);
  ctx.lineTo(cx - ts * 0.55, ey - ts * 2.6);
  ctx.lineTo(cx + ts * 0.55, ey - ts * 2.6);
  ctx.lineTo(cx + ts * 0.16, ey + ts * 0.2);
  ctx.closePath();
  ctx.fill();
  glowDot(ctx, cx, cy, ts * (1.7 + pulse * 0.5), 'rgba(255,93,71,0.85)', 0.65);
  // Gate arch.
  ctx.fillStyle = '#5a1f16';
  rr(ctx, ex + ts * 0.08, ey + ts * 0.04, ts * 0.84, ts * 0.96, ts * 0.3);
  ctx.fill();
  const doorGrad = ctx.createLinearGradient(ex, ey, ex, ey + ts);
  doorGrad.addColorStop(0, '#ffb199');
  doorGrad.addColorStop(0.55, P.coral);
  doorGrad.addColorStop(1, '#c93a26');
  ctx.fillStyle = doorGrad;
  rr(ctx, ex + ts * 0.18, ey + ts * 0.14, ts * 0.64, ts * 0.86, ts * 0.24);
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,31,22,0.8)';
  ctx.lineWidth = Math.max(2, ts * 0.06);
  ctx.beginPath();
  ctx.moveTo(cx, ey + ts * 0.16);
  ctx.lineTo(cx, ey + ts * 0.98);
  ctx.stroke();
  // Pulsing ring + label pill.
  ctx.strokeStyle = 'rgba(255,140,115,' + (0.55 + pulse * 0.45) + ')';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, ts * (0.62 + pulse * 0.22), 0, Math.PI * 2);
  ctx.stroke();
  const labelW = Math.max(46, ts * 1.15);
  rr(ctx, cx - labelW / 2, ey - Math.max(22, ts * 0.62), labelW, 20, 10);
  ctx.fillStyle = P.coral;
  ctx.fill();
  text(ctx, 'EXIT', cx, ey - Math.max(22, ts * 0.62) + 10, 14, '#ffffff', 'center', 900);
}

function drawFeatures(ctx, run, L, t) {
  const ts = L.tile;
  const center = (c) => [L.x + (c.x + 0.5) * ts, L.y + (c.y + 0.5) * ts];
  const seenAt = (c) => run.explored.has(keyOf(c.x, c.y));

  // Chalk crosses.
  ctx.strokeStyle = 'rgba(240,248,250,0.9)';
  ctx.lineWidth = Math.max(2, ts * 0.09);
  for (const k of run.chalk) {
    const [x, y] = k.split(',').map(Number);
    const [cx, cy] = center({ x, y });
    const r = ts * 0.26;
    ctx.beginPath();
    ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r);
    ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r);
    ctx.stroke();
  }
  // Braziers.
  for (const b of run.maze.braziers) {
    if (!seenAt(b)) continue;
    const [cx, cy] = center(b);
    if (b.lit) glowDot(ctx, cx, cy, ts * 1.5, 'rgba(255,150,50,0.8)', 0.55);
    ctx.fillStyle = '#3a2a1c';
    ctx.beginPath();
    ctx.moveTo(cx - ts * 0.32, cy + ts * 0.05);
    ctx.lineTo(cx + ts * 0.32, cy + ts * 0.05);
    ctx.lineTo(cx + ts * 0.18, cy + ts * 0.34);
    ctx.lineTo(cx - ts * 0.18, cy + ts * 0.34);
    ctx.closePath();
    ctx.fill();
    if (b.lit) {
      const flick = Math.sin(t * 11 + b.x * 3 + b.y) * ts * 0.05;
      ctx.fillStyle = '#ff9a3c';
      ctx.beginPath();
      ctx.moveTo(cx - ts * 0.18, cy + ts * 0.06);
      ctx.quadraticCurveTo(cx + flick, cy - ts * 0.52, cx + ts * 0.18, cy + ts * 0.06);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = P.amberBright;
      ctx.beginPath();
      ctx.moveTo(cx - ts * 0.09, cy + ts * 0.05);
      ctx.quadraticCurveTo(cx + flick * 0.6, cy - ts * 0.3, cx + ts * 0.09, cy + ts * 0.05);
      ctx.closePath();
      ctx.fill();
    } else {
      text(ctx, '·', cx, cy - ts * 0.1, ts * 0.5, P.muted, 'center');
    }
  }
  // Tide-shards.
  for (const s of run.maze.shards) {
    if (s.taken || !seenAt(s)) continue;
    const [cx, cy] = center(s);
    const bob = Math.sin(t * 3 + s.x * 1.7 + s.y) * ts * 0.06;
    glowDot(ctx, cx, cy + bob, ts * 0.85, 'rgba(77,232,224,0.8)', 0.6);
    ctx.fillStyle = P.cyan;
    ctx.beginPath();
    ctx.moveTo(cx, cy + bob - ts * 0.3);
    ctx.lineTo(cx + ts * 0.2, cy + bob);
    ctx.lineTo(cx, cy + bob + ts * 0.3);
    ctx.lineTo(cx - ts * 0.2, cy + bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.moveTo(cx, cy + bob - ts * 0.3);
    ctx.lineTo(cx + ts * 0.09, cy + bob - ts * 0.02);
    ctx.lineTo(cx - ts * 0.09, cy + bob - ts * 0.02);
    ctx.closePath();
    ctx.fill();
  }
  // Brass keys.
  for (const k of run.maze.keys) {
    if (k.taken || !seenAt(k)) continue;
    const [cx, cy] = center(k);
    const bob = Math.sin(t * 2.6 + k.x) * ts * 0.05;
    glowDot(ctx, cx, cy + bob, ts * 0.9, 'rgba(232,182,76,0.85)', 0.6);
    ctx.strokeStyle = P.brass;
    ctx.lineWidth = Math.max(3, ts * 0.11);
    ctx.beginPath();
    ctx.arc(cx - ts * 0.14, cy + bob, ts * 0.17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + ts * 0.02, cy + bob);
    ctx.lineTo(cx + ts * 0.34, cy + bob);
    ctx.moveTo(cx + ts * 0.24, cy + bob);
    ctx.lineTo(cx + ts * 0.24, cy + bob + ts * 0.16);
    ctx.moveTo(cx + ts * 0.34, cy + bob);
    ctx.lineTo(cx + ts * 0.34, cy + bob + ts * 0.2);
    ctx.stroke();
  }
  // Locked brass gates.
  for (const g of run.maze.gates) {
    const gx = L.x + g.x * ts;
    const gy = L.y + g.y * ts;
    ctx.globalAlpha = seenAt(g) ? 1 : 0.45;
    if (g.open) {
      ctx.fillStyle = 'rgba(232,182,76,0.25)';
      ctx.fillRect(gx + 2, gy + ts * 0.42, ts - 4, ts * 0.16);
      continue;
    }
    ctx.fillStyle = 'rgba(58,42,18,0.92)';
    ctx.fillRect(gx + 1, gy + 1, ts - 2, ts - 2);
    ctx.fillStyle = P.brass;
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(gx + ts * (0.14 + i * 0.22), gy + ts * 0.06, Math.max(3, ts * 0.1), ts * 0.88);
    }
    ctx.fillRect(gx + ts * 0.05, gy + ts * 0.3, ts * 0.9, Math.max(3, ts * 0.09));
    ctx.fillRect(gx + ts * 0.05, gy + ts * 0.66, ts * 0.9, Math.max(3, ts * 0.09));
    const [cx, cy] = center(g);
    ctx.fillStyle = '#2a1e0c';
    ctx.beginPath();
    ctx.arc(cx, cy, ts * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = P.amberBright;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = P.amberBright;
    ctx.beginPath();
    ctx.arc(cx, cy - ts * 0.03, ts * 0.045, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(cx - ts * 0.03, cy, ts * 0.06, ts * 0.09);
  }
  ctx.globalAlpha = 1;
}

function drawTrailAndPath(ctx, run, L) {
  const ts = L.tile;
  ctx.fillStyle = 'rgba(255,217,138,0.5)';
  const trail = run.trail.slice(-90);
  trail.forEach((c, i) => {
    const a = 0.12 + 0.5 * (i / Math.max(1, trail.length));
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.arc(L.x + (c.x + 0.5) * ts, L.y + (c.y + 0.5) * ts, Math.max(2, ts * 0.09), 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
  if (run.autoPath.length) {
    ctx.fillStyle = P.cyan;
    for (const c of run.autoPath) {
      ctx.beginPath();
      ctx.arc(L.x + (c.x + 0.5) * ts, L.y + (c.y + 0.5) * ts, Math.max(2.5, ts * 0.11), 0, Math.PI * 2);
      ctx.fill();
    }
    const end = run.autoPath[run.autoPath.length - 1];
    ctx.strokeStyle = P.cyan;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(L.x + (end.x + 0.5) * ts, L.y + (end.y + 0.5) * ts, ts * 0.32, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawWraith(ctx, run, L, w, t) {
  const ts = L.tile;
  const cx = L.x + (w.px + 0.5) * ts;
  const cy = L.y + (w.py + 0.5) * ts + Math.sin(t * 4 + w.x * 2) * ts * 0.05;
  glowDot(ctx, cx, cy, ts * 1.15, 'rgba(160,120,255,0.75)', 0.5);
  ctx.fillStyle = w.scared > 0 ? 'rgba(210,200,255,0.85)' : 'rgba(178,155,255,0.92)';
  ctx.beginPath();
  ctx.arc(cx, cy - ts * 0.08, ts * 0.3, Math.PI, 0);
  ctx.lineTo(cx + ts * 0.3, cy + ts * 0.34);
  for (let i = 0; i < 4; i++) {
    const fx = cx + ts * 0.3 - (i + 0.5) * ts * 0.15;
    ctx.quadraticCurveTo(fx, cy + ts * (0.16 + 0.08 * Math.sin(t * 9 + i * 1.6)), fx - ts * 0.075, cy + ts * 0.34);
  }
  ctx.lineTo(cx - ts * 0.3, cy - ts * 0.08);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#1c1038';
  const lookX = Math.sign(run.player.x - w.x) * ts * 0.04;
  ctx.beginPath();
  ctx.arc(cx - ts * 0.11 + lookX, cy - ts * 0.12, ts * 0.055, 0, Math.PI * 2);
  ctx.arc(cx + ts * 0.11 + lookX, cy - ts * 0.12, ts * 0.055, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx + lookX, cy + ts * 0.06, ts * 0.07, ts * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawPlayer(ctx, run, L, t) {
  const ts = L.tile;
  const p = run.player;
  let bx = 0, by = 0;
  if (run.bump > 0) { bx = run.bumpDir[0] * run.bump * ts * 0.14; by = run.bumpDir[1] * run.bump * ts * 0.14; }
  const cx = L.x + (p.px + 0.5) * ts + bx;
  const cy = L.y + (p.py + 0.5) * ts + by;
  const bob = p.moving ? Math.abs(Math.sin(t * 14)) * ts * 0.06 : Math.sin(t * 2.4) * ts * 0.02;
  if (run.invuln > 0 && Math.floor(t * 10) % 2 === 0) ctx.globalAlpha = 0.45;
  // Shadow + cloak.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + ts * 0.36, ts * 0.3, ts * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d97c26';
  ctx.beginPath();
  ctx.moveTo(cx, cy - ts * 0.46 - bob);
  ctx.quadraticCurveTo(cx + ts * 0.34, cy - ts * 0.1 - bob, cx + ts * 0.3, cy + ts * 0.38);
  ctx.quadraticCurveTo(cx, cy + ts * 0.28, cx - ts * 0.3, cy + ts * 0.38);
  ctx.quadraticCurveTo(cx - ts * 0.34, cy - ts * 0.1 - bob, cx, cy - ts * 0.42 - bob);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,184,77,0.75)';
  ctx.lineWidth = Math.max(1.5, ts * 0.045);
  ctx.stroke();
  // Amber scarf so the keeper reads at a glance, even shrunk.
  ctx.fillStyle = P.cyan;
  rr(ctx, cx - ts * 0.2, cy - ts * 0.1 - bob, ts * 0.4, ts * 0.13, ts * 0.06);
  ctx.fill();
  // Hood + face.
  ctx.fillStyle = '#0a5561';
  ctx.beginPath();
  ctx.arc(cx, cy - ts * 0.24 - bob, ts * 0.21, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2c99a';
  ctx.beginPath();
  ctx.arc(cx + p.face * ts * 0.03, cy - ts * 0.2 - bob, ts * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#20303a';
  ctx.beginPath();
  ctx.arc(cx + p.face * ts * 0.08, cy - ts * 0.22 - bob, ts * 0.028, 0, Math.PI * 2);
  ctx.fill();
  // The lantern, held out toward facing.
  const lx = cx + p.face * ts * 0.4;
  const ly = cy + ts * 0.02 - bob + Math.sin(t * 5) * ts * 0.03;
  ctx.strokeStyle = '#f2c99a';
  ctx.lineWidth = Math.max(2, ts * 0.07);
  ctx.beginPath();
  ctx.moveTo(cx + p.face * ts * 0.16, cy - bob);
  ctx.lineTo(lx, ly - ts * 0.12);
  ctx.stroke();
  glowDot(ctx, lx, ly, ts * 0.95, 'rgba(255,184,77,0.95)', 0.8);
  ctx.fillStyle = '#3a2a1c';
  rr(ctx, lx - ts * 0.11, ly - ts * 0.16, ts * 0.22, ts * 0.32, 3);
  ctx.fill();
  ctx.fillStyle = P.amberBright;
  rr(ctx, lx - ts * 0.07, ly - ts * 0.11, ts * 0.14, ts * 0.22, 2);
  ctx.fill();
  ctx.globalAlpha = 1;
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
    text(ctx, f.text, L.x + (f.x + 0.5) * ts, L.y + (f.y + 0.1 - age * 0.55) * ts, Math.max(14, ts * 0.42), f.color, 'center', 900);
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
        ctx.fillStyle = 'rgba(70,120,140,0.10)';
        ctx.fillRect(ox + cx * ts + 0.5, oy + cy * ts + 0.5, ts - 1, ts - 1);
        continue;
      }
      if (maze.grid[cy][cx] === 1) ctx.fillStyle = '#2e5a6b';
      else if (run.flooded.has(keyOf(cx, cy))) ctx.fillStyle = '#2a9fd8';
      else ctx.fillStyle = '#a8dcc8';
      ctx.fillRect(ox + cx * ts, oy + cy * ts, ts, ts);
    }
  }
  const dot = (c, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ox + (c.x + 0.5) * ts, oy + (c.y + 0.5) * ts, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const k of run.chalk) {
    const [cx, cy] = k.split(',').map(Number);
    dot({ x: cx, y: cy }, '#ffffff', Math.max(2, ts * 0.22));
  }
  for (const s of run.maze.shards) if (!s.taken && run.explored.has(keyOf(s.x, s.y))) dot(s, P.cyan, Math.max(2, ts * 0.26));
  for (const k of run.maze.keys) if (!k.taken && run.explored.has(keyOf(k.x, k.y))) dot(k, P.brass, Math.max(2.5, ts * 0.32));
  for (const g of run.maze.gates) if (!g.open) dot(g, '#8a6420', Math.max(2.5, ts * 0.34));
  // Exit always charted: the beacon is visible from anywhere.
  dot(maze.exit, P.coral, Math.max(3.5, ts * 0.45));
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(ox + (maze.exit.x + 0.5) * ts, oy + (maze.exit.y + 0.5) * ts, Math.max(5, ts * 0.62), 0, Math.PI * 2);
  ctx.stroke();
  dot(run.player, P.amber, Math.max(3.5, ts * 0.45));
  ctx.strokeStyle = '#5a3a08';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(ox + (run.player.px + 0.5) * ts, oy + (run.player.py + 0.5) * ts, Math.max(5, ts * 0.62), 0, Math.PI * 2);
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
    panel(ctx, bx, 108, bw, 64, '#0a2434', P.panelEdge);
    text(ctx, b.label, bx + bw / 2, 122, 13, P.muted, 'center', 800);
    text(ctx, b.value, bx + bw / 2, 146, 27, b.color, 'center', 900);
    text(ctx, b.sub, bx + bw / 2, 164, 12, P.muted, 'center', 600);
  });

  // Shards + keys row.
  panel(ctx, x, 180, w, 38, '#0a2434', P.panelEdge);
  ctx.fillStyle = P.cyan;
  ctx.beginPath();
  const dcx = x + 22, dcy = 199;
  ctx.moveTo(dcx, dcy - 10); ctx.lineTo(dcx + 7, dcy); ctx.lineTo(dcx, dcy + 10); ctx.lineTo(dcx - 7, dcy);
  ctx.closePath(); ctx.fill();
  text(ctx, 'SHARDS ' + run.shardsTaken + '/' + run.maze.shards.length, x + 40, 199, 18, P.text, 'left', 800);
  text(ctx, 'KEYS ' + run.keysHeld + ' held · ' + run.keysTaken + '/' + run.maze.keys.length + ' found', x + w - 12, 199, 16, P.brass, 'right', 800);

  const floodIn = Math.max(0, run.depth.floodDelay - run.time);
  const floodLabel = run.floodProgress > 0 ? 'FLOOD RISING' : 'FLOOD in ' + Math.ceil(floodIn) + 's';
  meter(ctx, x, 226, w, 'LANTERN OIL', run.oil / 100, run.oil < 28 ? P.coral : P.amber, Math.max(0, Math.ceil(run.oil)) + '/100');
  meter(ctx, x, 262, w, floodLabel, run.floodProgress, P.waterBright, Math.round(run.floodProgress * 100) + '% risen');
  meter(ctx, x, 298, w, 'STAMINA (Shift sprint)', run.stamina / 100, P.good, Math.round(run.stamina) + '');

  // Tool charges.
  const tools = [
    { key: 'F', name: 'FLARE', n: run.tools.flare, hint: 'reveal+scare' },
    { key: 'C', name: 'CHALK', n: run.tools.chalk, hint: 'mark dead end' },
    { key: 'R', name: 'ROPE', n: run.tools.rope, hint: 'recall -250' },
  ];
  tools.forEach((tool, i) => {
    const bx = x + i * (bw + 8);
    panel(ctx, bx, 338, bw, 56, tool.n > 0 ? '#0a2434' : '#0a1a24', tool.n > 0 ? P.amber : P.panelEdge);
    text(ctx, tool.key, bx + 16, 356, 20, P.amber, 'center', 900);
    text(ctx, tool.name + ' ×' + tool.n, bx + bw / 2 + 8, 356, 16, tool.n > 0 ? P.text : P.muted, 'center', 800);
    text(ctx, tool.hint, bx + bw / 2, 380, 12, P.muted, 'center', 600);
  });

  text(ctx, 'CHART — fills as you explore', x, 414, 16, P.amberBright, 'left', 800);
  text(ctx, Math.round(exploredFraction(run) * 100) + '% charted', x + w, 414, 15, P.cyan, 'right', 800);
  drawChart(ctx, run, x, 426, w, 196);

  wrapText(ctx, 'OBJECTIVE: reach the coral EXIT before the flood. Wrong turns burn oil — keys open brass shortcuts, shards are worth the detour.', x, 640, w, 14.5, P.text, 19);
  const controls = [
    'WASD/arrows move · Shift sprint · click = auto-walk',
    'F flare · C chalk · R rope · P pause · H help · M ' + (opts.muted ? 'unmute' : 'mute'),
  ];
  controls.forEach((line, i) => text(ctx, line, x, 712 + i * 22, 13, P.muted, 'left', 600));
  if (run.invuln > 0) text(ctx, 'WRAITH STING — shake it off!', x, 762, 15, P.bad, 'left', 800);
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
    'F flare reveals the chart · C chalk marks dead ends · R recall rope',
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
    ['Oil left ' + Math.max(0, Math.round(run.oil)) + ' · tools kept', '+' + (f.oilBonus + f.toolBonus)],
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
  const o = overlayPanel(ctx, 620, help ? 500 : 300);
  text(ctx, help ? 'KEEPER’S HANDBOOK' : 'PAUSED', o.cx, o.y + 52, 38, P.amber, 'center', 900);
  if (!help) {
    text(ctx, 'The flood holds its breath. (It doesn’t. Hurry back.)', o.cx, o.y + 104, 17, P.muted, 'center', 600);
    text(ctx, 'P / Esc resume · H handbook · M mute', o.cx, o.y + 168, 18, P.text, 'center', 700);
    text(ctx, 'Timer ' + formatTime(run.time) + ' · steps ' + run.steps + ' · score ' + liveScore(run), o.cx, o.y + 216, 17, P.cyan, 'center', 700);
    return;
  }
  const lines = [
    ['Goal', 'Reach the coral EXIT gate in each of 5 depths.'],
    ['Oil', 'Your lantern burns down; floodwater and wraiths drain it fast.'],
    ['Flood', 'After a grace period water seeps from the low corners.'],
    ['Wraiths', 'They step when you step — plan freely, wander carefully.'],
    ['Keys', 'Brass keys open locked gates: shortcuts, never the only way.'],
    ['F Flare', 'Reveals the chart around you and scares wraiths back.'],
    ['C Chalk', 'Mark a tile so a dead end never fools you twice.'],
    ['R Rope', 'Recall to the entrance for 250 score.'],
    ['Click', 'Auto-walk a charted route; any key cancels.'],
    ['Score', 'Shards, speed vs par, few steps, oil and tools kept.'],
  ];
  lines.forEach(([k, v], i) => {
    const y = o.y + 104 + i * 36;
    text(ctx, k, o.x + 56, y, 17, P.amberBright, 'left', 800);
    text(ctx, v, o.x + 150, y, 16, P.text, 'left', 600);
  });
  text(ctx, 'H / Esc close', o.cx, o.y + o.h - 34, 16, P.muted, 'center', 700);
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
  text(ctx, 'Reach the coral EXIT — the chart fills where your lantern has been', LEFT.x + 18, 72, 15, P.muted, 'left', 600);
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
  drawTrailAndPath(ctx, run, L);
  drawFeatures(ctx, run, L, t);
  drawExit(ctx, run, L, t);
  for (const w of run.wraiths) {
    if (run.explored.has(keyOf(w.x, w.y)) || Math.hypot(w.x - run.player.x, w.y - run.player.y) <= 4.5) {
      drawWraith(ctx, run, L, w, t);
    }
  }
  drawPlayer(ctx, run, L, t);
  // Lantern light: warm pool around the keeper, gentle falloff beyond.
  const pcx = L.x + (run.player.px + 0.5) * L.tile;
  const pcy = L.y + (run.player.py + 0.5) * L.tile;
  const lightR = L.tile * (4.4 + run.flareGlow * 2.4) * (0.96 + 0.04 * Math.sin(t * 7.3));
  glowDot(ctx, pcx, pcy, lightR, 'rgba(255,170,70,0.55)', 0.5);
  const shade = ctx.createRadialGradient(pcx, pcy, lightR * 0.55, pcx, pcy, Math.max(L.w, L.h) * 0.72);
  shade.addColorStop(0, 'rgba(2,10,16,0)');
  shade.addColorStop(1, 'rgba(2,10,16,0.24)');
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
