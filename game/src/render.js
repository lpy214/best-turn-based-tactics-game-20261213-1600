// render.js — all canvas drawing: terrain, unit silhouettes, range overlays,
// forecast card, turn banner, damage feedback and the title/victory screens.
import { BOARD_X, BOARD_Y, CLASSES, COLS, ROWS, TERRAIN, TILE, VIEW_H, VIEW_W } from './config.js';
import { forecast, key, terrainAt, tileCode, unitAt } from './rules.js';
import { tileCenter } from './input.js';
import { hash2 } from './random.js';

const PANEL_X = 856, PANEL_W = 400;
const INK = '#e8eef7', DIM = '#9fb0c7', GOLD = '#fbbf24';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function text(ctx, s, x, y, size = 15, color = INK, weight = 600, align = 'left') {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}
function wrap(ctx, s, x, y, maxW, size = 13, color = DIM, lh = 17) {
  ctx.font = `500 ${size}px "Segoe UI", system-ui, sans-serif`;
  const words = s.split(' '); let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + ' ' + w).width > maxW && line) { text(ctx, line, x, yy, size, color, 500); line = w; yy += lh; }
    else line = line ? line + ' ' + w : w;
  }
  if (line) text(ctx, line, x, yy, size, color, 500);
  return yy + lh;
}

export function getButtons(campaign, ui) {
  const b = campaign.battle;
  if (ui.screen === 'title') return [{ id: 'start', label: '▶  Begin the campaign', x: 440, y: 596, w: 400, h: 56, primary: true, enabled: true }];
  if (ui.screen === 'victory') {
    const last = campaign.missionIndex >= 3;
    return [
      { id: last ? 'restart' : 'next', label: last ? '↻  Play the campaign again' : '▶  Next mission', x: 440, y: 560, w: 400, h: 54, primary: true, enabled: true },
      { id: 'title', label: 'Title screen', x: 540, y: 626, w: 200, h: 40, enabled: true },
    ];
  }
  if (ui.screen === 'defeat') return [
    { id: 'retry', label: '↻  Retry this mission', x: 440, y: 560, w: 400, h: 54, primary: true, enabled: true },
    { id: 'title', label: 'Title screen', x: 540, y: 626, w: 200, h: 40, enabled: true },
  ];
  const sel = ui.selected;
  const canAct = b && b.phase === 'player' && !b.over && !ui.busy && sel && sel.alive && !sel.acted;
  const onShrine = sel && tileCode(b, sel.x, sel.y) === 'S' && b.mission.objective === 'seize';
  const btns = [
    { id: 'endTurn', label: 'End turn  (E)', x: PANEL_X, y: 724, w: 196, h: 52, primary: true, enabled: b.phase === 'player' && !ui.busy && !b.over },
    { id: 'ability', label: sel ? `Q · ${CLASSES[sel.cls].ability}` : 'Q · Ability', x: PANEL_X + 204, y: 724, w: 196, h: 52, enabled: !!canAct && sel.cd <= 0 },
    { id: 'wait', label: onShrine ? '⚑ Seize shrine' : 'Wait', x: PANEL_X, y: 664, w: 124, h: 48, enabled: !!canAct },
    { id: 'undo', label: 'Undo move (U)', x: PANEL_X + 132, y: 664, w: 140, h: 48, enabled: !!canAct && ui.undoPos !== null },
    { id: 'help', label: '? Help', x: PANEL_X + 280, y: 664, w: 120, h: 48, enabled: true },
  ];
  return btns;
}

function drawBackground(ctx, now) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, '#0b1626'); g.addColorStop(0.55, '#0e2138'); g.addColorStop(1, '#081120');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Drifting lantern motes.
  for (let i = 0; i < 42; i++) {
    const x = hash2(i, 7) * VIEW_W, y = (hash2(i, 13) * VIEW_H + now / 90 * (0.4 + hash2(i, 3))) % VIEW_H;
    ctx.globalAlpha = 0.12 + 0.25 * Math.abs(Math.sin(now / 900 + i));
    ctx.fillStyle = i % 5 ? '#fbbf24' : '#2dd4bf';
    ctx.beginPath(); ctx.arc(x, y, 1.6 + hash2(i, 5) * 2.2, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawTile(ctx, battle, x, y, now) {
  const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE, code = tileCode(battle, x, y);
  const checker = (x + y) % 2 === 0;
  const base = { '.': checker ? '#33503e' : '#2c4636', 'F': checker ? '#22402e' : '#1d3829', 'H': checker ? '#5c5a44' : '#524f3c',
    'W': '#17456e', 'R': checker ? '#3d4657' : '#353e4e', 'B': '#6b4a2c', 'M': '#4a4230', 'S': '#5b4a26' }[code];
  ctx.fillStyle = base; ctx.fillRect(px, py, TILE, TILE);
  ctx.strokeStyle = 'rgba(8,17,32,0.55)'; ctx.lineWidth = 1; ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  const cx = px + TILE / 2, cy = py + TILE / 2;
  if (code === '.' || code === 'F') { // grass / stone speckle
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    for (let i = 0; i < 5; i++) ctx.fillRect(px + 6 + hash2(x, y, i) * 54, py + 6 + hash2(y, x, i + 9) * 54, 3, 2);
  }
  if (code === 'F') { // lantern pines
    for (const [ox, oy, s] of [[-15, 8, 1], [13, 12, 0.8], [0, -12, 0.9]]) {
      ctx.fillStyle = '#123524';
      ctx.beginPath(); ctx.moveTo(cx + ox, cy + oy - 24 * s); ctx.lineTo(cx + ox - 13 * s, cy + oy + 10 * s); ctx.lineTo(cx + ox + 13 * s, cy + oy + 10 * s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#1e5c3d';
      ctx.beginPath(); ctx.moveTo(cx + ox, cy + oy - 24 * s); ctx.lineTo(cx + ox - 8 * s, cy + oy + 2 * s); ctx.lineTo(cx + ox + 8 * s, cy + oy + 2 * s); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#fbbf24'; ctx.globalAlpha = 0.75 + 0.25 * Math.sin(now / 500 + x);
    ctx.beginPath(); ctx.arc(cx + 12, cy - 4, 3, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
  }
  if (code === 'H') { // stepped high ground
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 3;
    ctx.strokeRect(px + 8, py + 8, TILE - 16, TILE - 16);
    ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 2;
    ctx.strokeRect(px + 16, py + 16, TILE - 32, TILE - 32);
    text(ctx, '▲', cx, py + 13, 12, 'rgba(255,235,180,0.8)', 700, 'center');
  }
  if (code === 'W') {
    ctx.strokeStyle = 'rgba(125,211,252,0.55)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 16 + i * 18 + Math.sin(now / 700 + x + i) * 2;
      ctx.beginPath(); ctx.moveTo(px + 8, wy);
      ctx.quadraticCurveTo(px + 24, wy - 6, px + 38, wy); ctx.quadraticCurveTo(px + 50, wy + 5, px + 60, wy);
      ctx.stroke();
    }
  }
  if (code === 'R') { // broken pillar
    ctx.fillStyle = '#6b768c'; rr(ctx, cx - 15, py + 12, 30, 46, 4); ctx.fill();
    ctx.fillStyle = '#8b96ad'; rr(ctx, cx - 19, py + 6, 38, 10, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - 6, py + 16); ctx.lineTo(cx + 2, py + 34); ctx.lineTo(cx - 4, py + 52); ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(cx - 15, py + 54, 30, 5);
  }
  if (code === 'B') {
    ctx.fillStyle = '#17456e'; ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = '#8a6136';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 3, py + 5 + i * 16, TILE - 6, 12);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(px + 10, py + 11 + i * 16, 2, 0, 7); ctx.arc(px + TILE - 10, py + 11 + i * 16, 2, 0, 7); ctx.fill(); }
  }
  if (code === 'M') {
    ctx.fillStyle = 'rgba(30,40,25,0.55)';
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(px + 14 + hash2(x, y, i) * 40, py + 14 + hash2(y, x, i) * 40, 11, 5, 0, 0, 7); ctx.fill(); }
    ctx.strokeStyle = '#7a8a4a'; ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) { const gx = px + 10 + i * 12; ctx.beginPath(); ctx.moveTo(gx, py + 56); ctx.quadraticCurveTo(gx + 3, py + 40, gx + 7, py + 34); ctx.stroke(); }
  }
  if (code === 'S') { // lantern shrine
    const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 40);
    glow.addColorStop(0, 'rgba(251,191,36,0.55)'); glow.addColorStop(1, 'rgba(251,191,36,0)');
    ctx.fillStyle = glow; ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = '#7c5a21'; rr(ctx, cx - 16, py + 40, 32, 18, 3); ctx.fill();
    ctx.fillStyle = '#a87c2e'; ctx.fillRect(cx - 3, py + 22, 6, 20);
    ctx.fillStyle = '#fde68a'; rr(ctx, cx - 10, py + 4, 20, 20, 4); ctx.fill();
    ctx.strokeStyle = '#92400e'; ctx.lineWidth = 2; rr(ctx, cx - 10, py + 4, 20, 20, 4); ctx.stroke();
    text(ctx, '⚑', cx, py + 15, 14, '#92400e', 800, 'center');
  }
}

function drawOverlays(ctx, campaign, ui, now) {
  const b = campaign.battle, sel = ui.selected;
  const pulse = 0.5 + 0.5 * Math.sin(now / 260);
  if (sel && sel.alive && ui.reach && b.phase === 'player' && !sel.acted) {
    for (const node of ui.reach.values()) {
      if (node.x === sel.x && node.y === sel.y) continue;
      const px = BOARD_X + node.x * TILE, py = BOARD_Y + node.y * TILE;
      ctx.fillStyle = ui.mode === 'dash' ? 'rgba(56,189,248,0.34)' : 'rgba(59,130,246,0.34)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.fillStyle = 'rgba(191,219,254,0.9)';
      ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE / 2, 4, 0, 7); ctx.fill();
    }
    // Attack / heal / ability target rings.
    const ring = (u, color) => {
      const c = tileCenter(u.x, u.y);
      ctx.strokeStyle = color; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(c.x, c.y, 27 + pulse * 3, 0, 7); ctx.stroke();
      ctx.fillStyle = color.replace('0.95', '0.16');
      ctx.fillRect(BOARD_X + u.x * TILE + 2, BOARD_Y + u.y * TILE + 2, TILE - 4, TILE - 4);
    };
    for (const t of ui.attackTargets || []) ring(t, 'rgba(244,63,94,0.95)');
    for (const t of ui.healTargets || []) ring(t, 'rgba(74,222,128,0.95)');
    if (ui.mode === 'ability' && sel.cls === 'spark' && ui.hover) {
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = ui.hover.x + dx, y = ui.hover.y + dy;
        if (x < 0 || y < 0 || x >= COLS || y >= ROWS) continue;
        ctx.fillStyle = 'rgba(192,132,252,0.42)';
        ctx.fillRect(BOARD_X + x * TILE + 2, BOARD_Y + y * TILE + 2, TILE - 4, TILE - 4);
      }
    }
    // Path preview to the hovered destination.
    if (ui.hover && ui.reach.has(key(ui.hover.x, ui.hover.y))) {
      const node = ui.reach.get(key(ui.hover.x, ui.hover.y));
      if (node.path.length) {
        ctx.strokeStyle = 'rgba(253,224,71,0.95)'; ctx.lineWidth = 4; ctx.lineJoin = 'round';
        ctx.beginPath();
        let c = tileCenter(sel.x, sel.y); ctx.moveTo(c.x, c.y);
        for (const step of node.path) { c = tileCenter(step.x, step.y); ctx.lineTo(c.x, c.y); }
        ctx.stroke();
        text(ctx, '➤', c.x, c.y - 24, 18, '#fde047', 800, 'center');
      }
    }
  }
  if (ui.cursor) {
    ctx.strokeStyle = 'rgba(253,224,71,0.9)'; ctx.lineWidth = 2.5;
    ctx.strokeRect(BOARD_X + ui.cursor.x * TILE + 3, BOARD_Y + ui.cursor.y * TILE + 3, TILE - 6, TILE - 6);
  }
  if (ui.hover) {
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 2;
    ctx.strokeRect(BOARD_X + ui.hover.x * TILE + 1, BOARD_Y + ui.hover.y * TILE + 1, TILE - 2, TILE - 2);
  }
}

function drawUnit(ctx, u, ui, now) {
  const c = CLASSES[u.cls];
  const center = tileCenter(u.x, u.y);
  const cx = center.x + (u.dx || 0), cy = center.y + (u.dy || 0);
  const s = u.boss ? 1.22 : 1;
  const bob = u.alive && !u.acted ? Math.sin(now / 420 + u.id * 1.7) * 1.6 : 0;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.scale(s, s);
  if (u.side === 'enemy') ctx.scale(-1, 1); // face the heroes
  // Shadow + team ring
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 24, 20, 7, 0, 0, 7); ctx.fill();
  const selected = ui.selected === u;
  ctx.strokeStyle = selected ? '#fde047' : (u.side === 'player' ? 'rgba(45,212,191,0.85)' : 'rgba(244,63,94,0.85)');
  ctx.lineWidth = selected ? 4 : 2.5;
  ctx.beginPath(); ctx.ellipse(0, 24, 22 + (selected ? Math.sin(now / 200) * 2 : 0), 8.5, 0, 0, 7); ctx.stroke();
  if (u.acted && u.side === 'player') ctx.globalAlpha = 0.55;
  const body = u.flash > 0 ? '#ffffff' : c.color, dark = c.dark;
  const robe = (w = 15, top = -6) => {
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.moveTo(-w, 24); ctx.quadraticCurveTo(-w + 2, top, 0, top - 4);
    ctx.quadraticCurveTo(w - 2, top, w, 24); ctx.closePath(); ctx.fill();
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.moveTo(-w + 4, 24); ctx.quadraticCurveTo(-w + 5, top + 2, 0, top);
    ctx.quadraticCurveTo(w - 5, top + 2, w - 4, 24); ctx.closePath(); ctx.fill();
  };
  const head = (skin = '#f2c9a0') => {
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(0, -14, 8.5, 0, 7); ctx.fill();
  };
  switch (u.cls) {
    case 'warden': {
      robe(16); head();
      ctx.fillStyle = '#94a3b8'; ctx.beginPath(); ctx.arc(0, -16, 9, Math.PI, 0); ctx.fill(); // helm
      ctx.fillStyle = '#cbd5e1'; rr(ctx, 8, -8, 15, 26, 6); ctx.fill(); // shield
      ctx.strokeStyle = dark; ctx.lineWidth = 2.5; rr(ctx, 8, -8, 15, 26, 6); ctx.stroke();
      text(ctx, '✦', 15, 5, 13, dark, 800, 'center');
      ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(-13, 4); ctx.lineTo(-21, -14); ctx.stroke(); // blade
      break;
    }
    case 'lancer': {
      robe(13); head();
      ctx.fillStyle = dark; ctx.beginPath(); ctx.moveTo(-9, -18); ctx.lineTo(9, -18); ctx.lineTo(0, -28); ctx.closePath(); ctx.fill(); // cap
      ctx.strokeStyle = '#a16207'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(-6, 20); ctx.lineTo(24, -22); ctx.stroke(); // spear
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath(); ctx.moveTo(24, -22); ctx.lineTo(17, -20); ctx.lineTo(21, -13); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.moveTo(16, -14); ctx.lineTo(8, -8); ctx.lineTo(15, -6); ctx.closePath(); ctx.fill(); // pennant
      break;
    }
    case 'archer': {
      robe(12); head();
      ctx.fillStyle = dark; ctx.beginPath(); ctx.arc(0, -15, 10, Math.PI * 0.95, Math.PI * 2.05); ctx.lineTo(0, -8); ctx.closePath(); ctx.fill(); // hood
      ctx.strokeStyle = '#92400e'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(13, -2, 17, -1.25, 1.25); ctx.stroke(); // bow
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(18, -18); ctx.lineTo(18, 14); ctx.stroke();
      ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(4, -2); ctx.lineTo(24, -2); ctx.stroke(); // arrow
      break;
    }
    case 'spark': {
      robe(14); head();
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.moveTo(-11, -16); ctx.lineTo(3, -34); ctx.lineTo(10, -15); ctx.closePath(); ctx.fill(); // tall hat
      ctx.strokeStyle = '#7c2d12'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(12, 22); ctx.lineTo(18, -18); ctx.stroke(); // staff
      const glow = ctx.createRadialGradient(18, -22, 1, 18, -22, 13);
      glow.addColorStop(0, 'rgba(216,180,254,0.95)'); glow.addColorStop(1, 'rgba(168,85,247,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(18, -22, 13, 0, 7); ctx.fill();
      ctx.fillStyle = '#e9d5ff'; ctx.beginPath(); ctx.arc(18, -22, 4.5, 0, 7); ctx.fill();
      break;
    }
    case 'mender': {
      robe(14); head();
      ctx.fillStyle = '#fff1f2'; ctx.beginPath(); ctx.arc(0, -15, 10, Math.PI, 0); ctx.fill(); // veil
      ctx.strokeStyle = '#92400e'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(13, 20); ctx.lineTo(13, -12); ctx.stroke();
      ctx.fillStyle = '#fde68a'; rr(ctx, 6, -24, 14, 14, 3); ctx.fill(); // lantern
      ctx.strokeStyle = '#92400e'; ctx.lineWidth = 2; rr(ctx, 6, -24, 14, 14, 3); ctx.stroke();
      text(ctx, '+', 13, -16, 13, '#be123c', 900, 'center');
      text(ctx, '+', 0, 8, 16, '#fff1f2', 900, 'center');
      break;
    }
    case 'scout': {
      robe(12); head();
      ctx.fillStyle = dark; ctx.beginPath(); ctx.moveTo(-10, -12); ctx.quadraticCurveTo(0, -26, 11, -13); ctx.quadraticCurveTo(4, -18, -10, -12); ctx.fill(); // hood
      ctx.fillStyle = 'rgba(3,105,161,0.85)';
      ctx.beginPath(); ctx.moveTo(-8, -6); ctx.quadraticCurveTo(-24, 6, -18, 24); ctx.lineTo(-6, 16); ctx.closePath(); ctx.fill(); // cloak
      ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(10, 6); ctx.lineTo(21, -4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(8, 13); ctx.lineTo(18, 7); ctx.stroke(); // twin knives
      break;
    }
    case 'husk': {
      robe(14, -2); head('#9db89a');
      ctx.fillStyle = '#1a2e1a'; ctx.beginPath(); ctx.arc(-3, -14, 2, 0, 7); ctx.arc(4, -14, 2, 0, 7); ctx.fill();
      ctx.strokeStyle = '#365314'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(10, 2); ctx.lineTo(22, 10); ctx.moveTo(-10, 2); ctx.lineTo(-20, 12); ctx.stroke(); // claw arms
      break;
    }
    case 'brute': case 'regent': {
      robe(20, -10); head(u.cls === 'regent' ? '#c9b8a3' : '#b08968');
      ctx.strokeStyle = '#e7e5e4'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-8, -20); ctx.quadraticCurveTo(-20, -28, -22, -16); ctx.stroke(); // horns
      ctx.beginPath(); ctx.moveTo(8, -20); ctx.quadraticCurveTo(20, -28, 22, -16); ctx.stroke();
      if (u.cls === 'regent') {
        ctx.fillStyle = GOLD;
        ctx.beginPath(); ctx.moveTo(-10, -22); ctx.lineTo(-10, -32); ctx.lineTo(-4, -25); ctx.lineTo(0, -34); ctx.lineTo(5, -25); ctx.lineTo(10, -32); ctx.lineTo(10, -22); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.arc(0, -24, 3, 0, 7); ctx.fill();
      }
      ctx.fillStyle = '#1f2937'; rr(ctx, -14, -4, 28, 18, 5); ctx.fill(); // breastplate
      ctx.strokeStyle = '#9ca3af'; ctx.lineWidth = 2; rr(ctx, -14, -4, 28, 18, 5); ctx.stroke();
      ctx.strokeStyle = '#d6d3d1'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(16, 8); ctx.lineTo(26, -16); ctx.stroke(); // maul haft
      ctx.fillStyle = '#78716c'; rr(ctx, 19, -26, 15, 13, 3); ctx.fill();
      break;
    }
    case 'spitter': {
      robe(13, -2); head('#c4b5a0');
      ctx.fillStyle = '#a21caf'; ctx.beginPath(); ctx.ellipse(6, -4, 10, 12, 0, 0, 7); ctx.fill(); // silt sac
      ctx.fillStyle = '#f0abfc'; ctx.beginPath(); ctx.arc(3, -8, 3.5, 0, 7); ctx.arc(10, 1, 2.6, 0, 7); ctx.fill();
      ctx.strokeStyle = '#701a75'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(10, -12); ctx.quadraticCurveTo(20, -20, 24, -12); ctx.stroke(); // spout
      break;
    }
    case 'wraith': {
      ctx.globalAlpha *= 0.88;
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.moveTo(-14, 24);
      for (let i = 0; i <= 4; i++) ctx.lineTo(-14 + i * 7, 24 - (i % 2 ? 8 : 0));
      ctx.quadraticCurveTo(14, -8, 0, -12); ctx.quadraticCurveTo(-14, -8, -14, 24); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e2e8f0'; ctx.beginPath(); ctx.arc(0, -14, 8.5, 0, 7); ctx.fill(); // pale mask
      ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.ellipse(-3, -14, 1.8, 3, 0, 0, 7); ctx.ellipse(3.5, -14, 1.8, 3, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(11, 4); ctx.lineTo(22, -6); ctx.stroke(); // sickle
      break;
    }
    case 'hexer': {
      robe(13); head('#d9b48f');
      ctx.fillStyle = '#f8fafc'; rr(ctx, -8, -23, 16, 17, 6); ctx.fill(); // bone mask
      ctx.fillStyle = '#111827'; ctx.beginPath(); ctx.arc(-3.5, -15, 2.2, 0, 7); ctx.arc(3.5, -15, 2.2, 0, 7); ctx.fill();
      ctx.strokeStyle = '#111827'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(-4, -9); ctx.lineTo(4, -9); ctx.stroke();
      ctx.fillStyle = '#fb923c'; ctx.beginPath(); ctx.arc(16, -8, 5 + Math.sin(now / 180 + u.id) * 1.2, 0, 7); ctx.fill(); // hex flame
      ctx.fillStyle = '#fed7aa'; ctx.beginPath(); ctx.arc(16, -8, 2.2, 0, 7); ctx.fill();
      break;
    }
    default: robe(13); head();
  }
  ctx.restore();
  // HP bar + name (unflipped, always readable)
  const bw = 46, bx = cx - bw / 2, by = cy + 30 * s;
  ctx.fillStyle = 'rgba(4,10,20,0.78)'; rr(ctx, bx - 2, by - 2, bw + 4, 13, 4); ctx.fill();
  ctx.fillStyle = '#334155'; ctx.fillRect(bx, by, bw, 5);
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#4ade80' : frac > 0.25 ? '#facc15' : '#f87171';
  ctx.fillRect(bx, by, bw * frac, 5);
  text(ctx, `${u.name} ${u.hp}`, cx, by + 16, 11.5, u.acted && u.side === 'player' ? DIM : INK, 700, 'center');
  if (u.boss) text(ctx, '★ BOSS', cx, cy - 44 * s, 12, '#fca5a5', 900, 'center');
  if (u.side === 'player' && u.lvl > 1) text(ctx, 'Lv' + u.lvl, cx + 26, cy - 26, 11, GOLD, 800, 'center');
  if (u.guard > 0) text(ctx, '🛡', cx - 26, cy - 26, 13, '#7dd3fc', 700, 'center');
}

function drawEffects(ctx, ui, now) {
  ui.effects = ui.effects.filter(e => now - e.t0 < e.dur);
  for (const e of ui.effects) {
    const t = (now - e.t0) / e.dur;
    if (e.kind === 'floater') {
      ctx.globalAlpha = 1 - t * t;
      text(ctx, e.text, e.x, e.y - t * 46, e.big ? 27 : 20, e.color, 900, 'center');
      ctx.globalAlpha = 1;
    } else if (e.kind === 'projectile') {
      const x = e.x0 + (e.x1 - e.x0) * t, y = e.y0 + (e.y1 - e.y0) * t - Math.sin(t * Math.PI) * 34;
      ctx.strokeStyle = e.color; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(x - (e.x1 - e.x0) * 0.06, y + 4); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = e.color; ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill();
    } else if (e.kind === 'ring') {
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = e.color; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(e.x, e.y, 10 + t * 52, 0, 7); ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (e.kind === 'slash') {
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = e.color; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(e.x, e.y, 26, -2.4 + t * 2.2, -1.2 + t * 2.2); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
}

function card(ctx, x, y, w, h, title) {
  ctx.fillStyle = 'rgba(13,26,44,0.92)'; rr(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(125,160,200,0.35)'; ctx.lineWidth = 1.5; rr(ctx, x, y, w, h, 12); ctx.stroke();
  if (title) text(ctx, title, x + 14, y + 17, 12.5, GOLD, 800);
}

function drawPanel(ctx, campaign, ui, now) {
  const b = campaign.battle, sel = ui.selected;
  // Selected / inspected unit card
  const focus = ui.inspect || sel;
  card(ctx, PANEL_X, 104, PANEL_W, 196, focus ? 'UNIT' : 'ORDERS');
  if (focus) {
    const c = CLASSES[focus.cls];
    ctx.fillStyle = c.color; ctx.beginPath(); ctx.arc(PANEL_X + 36, 150, 21, 0, 7); ctx.fill();
    text(ctx, c.glyph, PANEL_X + 36, 151, 22, '#0b1626', 900, 'center');
    text(ctx, focus.name, PANEL_X + 68, 140, 23, INK, 800);
    text(ctx, `${c.title} · Lv ${focus.lvl} · ${focus.side === 'player' ? 'Lantern company' : 'The drowned'}${focus.boss ? ' · BOSS' : ''}`, PANEL_X + 68, 164, 13.5, DIM, 600);
    const stats = [
      ['HP', `${focus.hp}/${focus.maxHp}`], ['ATK', focus.atk], ['DEF', focus.def + (focus.guard ? `+${focus.guard}` : '')],
      ['MOVE', focus.move], ['RANGE', focus.range[0] === focus.range[1] ? focus.range[0] : focus.range.join('–')],
      ['HIT', focus.hit + '%'], ['CRIT', focus.crit + '%'], ['XP', focus.side === 'player' ? focus.xp + '/100' : '—'],
    ];
    stats.forEach(([k, v], i) => {
      const x = PANEL_X + 16 + (i % 4) * 96, y = 196 + Math.floor(i / 4) * 34;
      text(ctx, k, x, y, 11, DIM, 700);
      text(ctx, String(v), x, y + 16, 17, INK, 800);
    });
    if (focus.side === 'player') {
      text(ctx, `Q · ${c.ability}${focus.cd > 0 ? ` (cooldown ${focus.cd})` : ''}`, PANEL_X + 16, 272, 14, '#c4b5fd', 800);
      wrap(ctx, c.abilityText, PANEL_X + 16, 288, PANEL_W - 32, 12.5, DIM, 15);
    } else wrap(ctx, c.blurb, PANEL_X + 16, 274, PANEL_W - 32, 12.5, DIM, 15);
  } else {
    wrap(ctx, 'Click a hero (or press 1–6 / Tab). Blue tiles are movement, red rings are targets. Hover a target to preview damage before you commit.', PANEL_X + 16, 142, PANEL_W - 32, 14, INK, 20);
  }

  // Forecast or terrain card
  card(ctx, PANEL_X, 310, PANEL_W, 158, ui.forecast ? 'COMBAT FORECAST — click to strike' : 'TERRAIN & TACTICS');
  if (ui.forecast && sel && ui.forecastTarget) {
    const f = ui.forecast, t = ui.forecastTarget;
    text(ctx, `${sel.name}  →  ${t.name}`, PANEL_X + 16, 348, 19, INK, 800);
    const rows = [
      ['Damage', `${f.dmg}${f.lethal ? '  ☠ LETHAL' : ''}`, f.lethal ? '#f87171' : INK],
      ['Hit chance', f.hit + '%', f.hit >= 80 ? '#4ade80' : f.hit >= 55 ? '#facc15' : '#f87171'],
      ['Critical', f.crit + '%  (×1.6 dmg)', '#fbbf24'],
      ['Counter', f.canCounter ? `${f.counterDmg} dmg back` : 'none — out of their range', f.canCounter ? '#fca5a5' : '#4ade80'],
    ];
    rows.forEach(([k, v, col], i) => {
      const y = 376 + i * 23;
      text(ctx, k, PANEL_X + 16, y, 13.5, DIM, 600);
      text(ctx, v, PANEL_X + PANEL_W - 16, y, 15, col, 800, 'right');
    });
    if (f.reasons.length) text(ctx, f.reasons.join(' · '), PANEL_X + 16, 460, 12, '#7dd3fc', 600);
  } else if (ui.hover) {
    const terr = terrainAt(b, ui.hover.x, ui.hover.y);
    text(ctx, terr.name, PANEL_X + 16, 348, 18, INK, 800);
    wrap(ctx, terr.blurb, PANEL_X + 16, 372, PANEL_W - 32, 13.5, DIM, 18);
    wrap(ctx, 'Flanking: each ally beside your target adds +10% hit and +1 damage. Pines blunt arrows; high steps sharpen them.', PANEL_X + 16, 416, PANEL_W - 32, 13, '#7dd3fc', 17);
  } else {
    wrap(ctx, 'Pines: +1 DEF, arrows −20% hit. High step: +10% hit, +1 dmg. Pillars block arrows. Flank for +10% hit and +1 dmg per ally beside the target.', PANEL_X + 16, 350, PANEL_W - 32, 13.5, DIM, 19);
  }

  // Turn order + roster
  card(ctx, PANEL_X, 478, PANEL_W, 92, 'TURN ORDER');
  const heroes = b.units.filter(u => u.side === 'player');
  const foes = b.units.filter(u => u.side === 'enemy');
  text(ctx, b.phase === 'player' ? '▶ Your phase' : '▶ Enemy phase', PANEL_X + 16, 512, 15, b.phase === 'player' ? '#2dd4bf' : '#fb7185', 800);
  text(ctx, `then ${b.phase === 'player' ? 'the drowned move' : 'your heroes refresh'}`, PANEL_X + 150, 512, 13, DIM, 600);
  heroes.forEach((u, i) => {
    const x = PANEL_X + 28 + i * 40, y = 544;
    ctx.globalAlpha = u.alive ? (u.acted ? 0.4 : 1) : 0.18;
    ctx.fillStyle = CLASSES[u.cls].color; ctx.beginPath(); ctx.arc(x, y, 15, 0, 7); ctx.fill();
    text(ctx, CLASSES[u.cls].glyph, x, y + 1, 14, '#0b1626', 900, 'center');
    ctx.globalAlpha = 1;
    if (ui.selected === u) { ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, 18, 0, 7); ctx.stroke(); }
  });
  text(ctx, `☠ ${foes.filter(u => u.alive).length} drowned`, PANEL_X + PANEL_W - 16, 544, 14, '#fca5a5', 800, 'right');

  // Battle log
  card(ctx, PANEL_X, 580, PANEL_W, 74, 'BATTLE LOG');
  b.log.slice(-3).forEach((line, i) => {
    const s = line.length > 58 ? line.slice(0, 57) + '…' : line;
    text(ctx, '· ' + s, PANEL_X + 14, 608 + i * 17, 12.5, i === 2 ? INK : DIM, 500);
  });

  // Buttons
  for (const btn of getButtons(campaign, ui)) {
    const hover = ui.mouse && ui.mouse.x >= btn.x && ui.mouse.x <= btn.x + btn.w && ui.mouse.y >= btn.y && ui.mouse.y <= btn.y + btn.h;
    ctx.fillStyle = !btn.enabled ? 'rgba(30,41,59,0.7)' : btn.primary ? (hover ? '#0d9488' : '#0f766e') : (hover ? '#1e3a5f' : '#16283f');
    rr(ctx, btn.x, btn.y, btn.w, btn.h, 11); ctx.fill();
    ctx.strokeStyle = btn.primary && btn.enabled ? '#2dd4bf' : 'rgba(125,160,200,0.4)'; ctx.lineWidth = 1.5;
    rr(ctx, btn.x, btn.y, btn.w, btn.h, 11); ctx.stroke();
    text(ctx, btn.label, btn.x + btn.w / 2, btn.y + btn.h / 2, btn.w < 130 ? 14 : 15.5, btn.enabled ? '#ffffff' : '#64748b', 800, 'center');
  }
}

function drawTopBar(ctx, campaign, ui) {
  const b = campaign.battle;
  ctx.fillStyle = 'rgba(9,20,36,0.94)'; ctx.fillRect(0, 0, VIEW_W, 88);
  ctx.fillStyle = GOLD; ctx.fillRect(0, 88, VIEW_W, 2);
  text(ctx, '🏮 ASHEN LANTERNS', 24, 30, 25, '#fde68a', 900);
  text(ctx, b.mission.name, 24, 62, 15, INK, 700);
  text(ctx, 'Objective: ' + b.mission.objectiveText, 360, 62, 14.5, '#7dd3fc', 700);
  const pill = (x, label, value, color) => {
    ctx.fillStyle = 'rgba(22,40,63,0.95)'; rr(ctx, x, 16, 128, 56, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(125,160,200,0.35)'; rr(ctx, x, 16, 128, 56, 10); ctx.stroke();
    text(ctx, label, x + 64, 32, 11, DIM, 800, 'center');
    text(ctx, value, x + 64, 55, 19, color, 900, 'center');
  };
  pill(856, 'TURN', String(b.turn), INK);
  pill(992, 'PHASE', b.phase === 'player' ? 'YOURS' : 'ENEMY', b.phase === 'player' ? '#2dd4bf' : '#fb7185');
  pill(1128, 'SCORE', String(campaign.score), GOLD);
  text(ctx, ui.muted ? '🔇 M' : '🔊 M', 800, 44, 14, DIM, 700, 'center');
}

function drawBanner(ctx, ui, now) {
  if (!ui.banner || now > ui.banner.until) return;
  const total = ui.banner.dur, left = ui.banner.until - now;
  const a = Math.min(1, left / 350, (total - left) / 250 + 0.2);
  ctx.globalAlpha = Math.max(0, Math.min(1, a));
  const x = BOARD_X + 128, y = BOARD_Y + 8, w = 560, h = 64;
  ctx.fillStyle = 'rgba(5,12,24,0.9)'; rr(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = ui.banner.color; ctx.lineWidth = 2.5; rr(ctx, x, y, w, h, 14); ctx.stroke();
  text(ctx, ui.banner.text, x + w / 2, y + 25, 30, ui.banner.color, 900, 'center');
  if (ui.banner.sub) text(ctx, ui.banner.sub, x + w / 2, y + 50, 14, INK, 600, 'center');
  ctx.globalAlpha = 1;
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(4,10,20,0.82)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  card(ctx, 300, 110, 680, 580, '');
  text(ctx, 'How to play', 640, 152, 32, '#fde68a', 900, 'center');
  const lines = [
    'Goal — clear 4 missions: rout, seize the shrine, kill the boss, kill the Regent.',
    'Select — click a hero, press 1–6, or Tab to cycle. Blue tiles = movement range.',
    'Move — click a blue tile (path previews). Then click a red-ringed enemy to attack,',
    '         or Wait. You may also attack without moving. U undoes a move.',
    'Forecast — hover any target: damage, hit %, crit and counter are shown first.',
    'Ability — Q: Shieldwall, Piercing thrust, Long volley, Ember nova (area),',
    '         Lantern mend, Slip away (move again after acting).',
    'Terrain — pines give cover, high steps boost attacks, pillars block arrows,',
    '         marsh slows, shrines mend. Flanking adds hit and damage.',
    'Keys — Arrows/WASD cursor · Enter confirm · E end turn · Q ability · Esc cancel · M mute.',
    'Heroes gain XP and levels; HP partly restores between missions. Score rewards',
    'damage, kills, speed and keeping everyone alive (stars on victory).',
  ];
  lines.forEach((l, i) => text(ctx, l, 348, 205 + i * 30, 16.5, i % 2 ? DIM : INK, 600));
  text(ctx, 'Click anywhere or press ? / Esc to close', 640, 648, 15, GOLD, 700, 'center');
}

function drawTitle(ctx, campaign, ui, now) {
  ctx.fillStyle = 'rgba(4,10,20,0.66)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, '🏮', 640, 118, 54, GOLD, 900, 'center');
  text(ctx, 'ASHEN LANTERNS', 640, 182, 66, '#fde68a', 900, 'center');
  text(ctx, 'Turn-based tactics on the drowned causeway', 640, 228, 22, '#7dd3fc', 700, 'center');
  wrap(ctx, 'Lead six lantern-keepers — Warden, Lancer, Archer, Spark, Mender and Scout — against the drowned toll-keepers. Use pine cover, high steps and flanking; preview every strike before you commit.', 340, 268, 600, 16.5, INK, 23);
  // Mission list
  const names = ['1 · The Toll Causeway — rout them', '2 · Forest of Bells — seize the shrine', '3 · The Flooded Archive — kill the Warden', '4 · Court of the Drowned Regent — end him'];
  names.forEach((n, i) => text(ctx, n, 640, 348 + i * 30, 17, i === 0 ? '#2dd4bf' : DIM, 700, 'center'));
  text(ctx, 'Mouse + keyboard · E end turn · Q ability · ? help · M mute', 640, 490, 15, DIM, 600, 'center');
  // Hero silhouettes row
  const preview = campaign.battle.units.filter(u => u.side === 'player');
  preview.forEach((u, i) => {
    const save = { x: u.x, y: u.y, dx: u.dx, dy: u.dy };
    // Draw at fixed spots by temporarily offsetting through dx/dy from its tile centre.
    const c = tileCenter(u.x, u.y);
    u.dx = (305 + i * 94) - c.x; u.dy = 542 - c.y;
    drawUnit(ctx, u, { selected: null, effects: [] }, now);
    u.dx = save.dx; u.dy = save.dy;
  });
  for (const btn of getButtons(campaign, ui)) {
    const hover = ui.mouse && ui.mouse.x >= btn.x && ui.mouse.x <= btn.x + btn.w && ui.mouse.y >= btn.y && ui.mouse.y <= btn.y + btn.h;
    ctx.fillStyle = hover ? '#0d9488' : '#0f766e'; rr(ctx, btn.x, btn.y, btn.w, btn.h, 13); ctx.fill();
    ctx.strokeStyle = '#2dd4bf'; ctx.lineWidth = 2; rr(ctx, btn.x, btn.y, btn.w, btn.h, 13); ctx.stroke();
    text(ctx, btn.label, btn.x + btn.w / 2, btn.y + btn.h / 2, 21, '#ffffff', 900, 'center');
  }
}

function drawEndScreen(ctx, campaign, ui) {
  const b = campaign.battle, won = ui.screen === 'victory';
  ctx.fillStyle = 'rgba(4,10,20,0.7)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  card(ctx, 340, 130, 600, 540, '');
  text(ctx, won ? '🏮 VICTORY' : '🌊 THE LANTERNS GO OUT', 640, 196, 44, won ? '#fde68a' : '#fca5a5', 900, 'center');
  text(ctx, b.mission.name, 640, 240, 18, DIM, 700, 'center');
  if (won) {
    const stars = ui.stars || 1;
    text(ctx, '★'.repeat(stars) + '☆'.repeat(3 - stars), 640, 292, 52, GOLD, 900, 'center');
    const rows = [
      ['Turns taken', b.turn], ['Damage dealt', b.damageDealt], ['Heroes down', b.heroesDown],
      ['Mission score', campaign.score - b.startScore], ['Campaign score', campaign.score],
      ['Total kills', campaign.kills],
    ];
    rows.forEach(([k, v], i) => {
      text(ctx, k, 470, 352 + i * 32, 17, DIM, 600);
      text(ctx, String(v), 810, 352 + i * 32, 18, INK, 800, 'right');
    });
    if (campaign.missionIndex >= 3) text(ctx, 'The causeway lanterns burn again. Campaign complete!', 640, 530, 17, '#2dd4bf', 800, 'center');
  } else {
    wrap(ctx, 'The company is scattered and the flood keeps its toll. Retry the mission — heroes keep their levels, and the drowned keep their habits: brutes are slow, spitters fear pillars, wraiths hate being flanked.', 420, 300, 440, 16.5, INK, 24);
    text(ctx, `Survived ${b.turn} turns · score ${campaign.score}`, 640, 500, 17, DIM, 700, 'center');
  }
  for (const btn of getButtons(campaign, ui)) {
    const hover = ui.mouse && ui.mouse.x >= btn.x && ui.mouse.x <= btn.x + btn.w && ui.mouse.y >= btn.y && ui.mouse.y <= btn.y + btn.h;
    ctx.fillStyle = btn.primary ? (hover ? '#0d9488' : '#0f766e') : '#16283f';
    rr(ctx, btn.x, btn.y, btn.w, btn.h, 12); ctx.fill();
    ctx.strokeStyle = btn.primary ? '#2dd4bf' : 'rgba(125,160,200,0.4)'; ctx.lineWidth = 1.5;
    rr(ctx, btn.x, btn.y, btn.w, btn.h, 12); ctx.stroke();
    text(ctx, btn.label, btn.x + btn.w / 2, btn.y + btn.h / 2, 18, '#ffffff', 800, 'center');
  }
}

export function drawScene(ctx, campaign, ui, now) {
  const b = campaign.battle;
  drawBackground(ctx, now);
  // Board frame
  ctx.fillStyle = '#0a1a2e'; rr(ctx, BOARD_X - 8, BOARD_Y - 8, COLS * TILE + 16, ROWS * TILE + 16, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(251,191,36,0.45)'; ctx.lineWidth = 2; rr(ctx, BOARD_X - 8, BOARD_Y - 8, COLS * TILE + 16, ROWS * TILE + 16, 14); ctx.stroke();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(ctx, b, x, y, now);
  drawOverlays(ctx, campaign, ui, now);
  const sorted = b.units.filter(u => u.alive).sort((a, z) => a.y - z.y);
  for (const u of sorted) drawUnit(ctx, u, ui, now);
  drawEffects(ctx, ui, now);
  drawTopBar(ctx, campaign, ui);
  drawPanel(ctx, campaign, ui, now);
  drawBanner(ctx, ui, now);
  if (ui.screen === 'title') drawTitle(ctx, campaign, ui, now);
  if (ui.screen === 'victory' || ui.screen === 'defeat') drawEndScreen(ctx, campaign, ui);
  if (ui.help) drawHelp(ctx);
}

export { forecast, unitAt };
