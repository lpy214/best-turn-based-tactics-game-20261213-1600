// main.js — game flow: selection, movement, attacks, abilities, enemy AI phase,
// campaign progression, keyboard/mouse wiring and the ?auto=1 self-play proof.
import { CLASSES, MISSIONS, VIEW_H, VIEW_W } from './config.js';
import { makeUnit, newCampaign, pushLog, saveCarry, startMission } from './state.js';
import { alive, applyAttack, applyHeal, applyNova, checkEnd, dist, forecast, healTargetsFrom, key, reachable, starsFor, targetsFrom, tileCode, unitAt } from './rules.js';
import { chooseAction } from './ai.js';
import { drawScene, getButtons } from './render.js';
import { keyAction, tileCenter, tileFromPoint } from './input.js';
import { Sfx } from './audio.js';
import { seedFromUrl, shotFromUrl } from './random.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const sfx = new Sfx();
const seed = seedFromUrl();
let campaign = newCampaign(seed);
startMission(campaign, 0);

const ui = {
  screen: 'title', selected: null, inspect: null, mode: 'idle',
  reach: null, attackTargets: [], healTargets: [], hover: null,
  cursor: { x: 4, y: 8 }, mouse: null, busy: false, undoPos: null,
  banner: null, effects: [], help: false, muted: false,
  forecast: null, forecastTarget: null, stars: 0, dashReady: false,
};

const sleep = ms => new Promise(r => setTimeout(r, ms));
function say(msg) { if (statusEl) statusEl.textContent = msg; }
function banner(text, sub, color, dur = 1500) {
  ui.banner = { text, sub, color, dur, until: performance.now() + dur };
}
function floater(unit, text, color, big = false, delay = 0) {
  const c = tileCenter(unit.x, unit.y);
  ui.effects.push({ kind: 'floater', x: c.x, y: c.y - 34, text, color, big, t0: performance.now() + delay, dur: 1250 });
}
function projectile(from, to, color) {
  const a = tileCenter(from.x, from.y), b = tileCenter(to.x, to.y);
  ui.effects.push({ kind: 'projectile', x0: a.x, y0: a.y - 14, x1: b.x, y1: b.y - 14, color, t0: performance.now(), dur: 340 });
}
function ringAt(unit, color) {
  const c = tileCenter(unit.x, unit.y);
  ui.effects.push({ kind: 'ring', x: c.x, y: c.y, color, t0: performance.now(), dur: 620 });
}
function slashAt(unit, color) {
  const c = tileCenter(unit.x, unit.y);
  ui.effects.push({ kind: 'slash', x: c.x, y: c.y, color, t0: performance.now(), dur: 360 });
}

function abilityRange(unit) {
  if (unit.cls === 'lancer') return [1, 2];
  if (unit.cls === 'archer') return [2, 4];
  if (unit.cls === 'spark') return [1, 3]; // potential victims around a nova tile
  return unit.range;
}
function abilityOpts(unit) {
  if (unit.cls === 'lancer') return { bonus: 3, ignoreDef: true, ignoreCover: true, label: 'pierces' };
  if (unit.cls === 'archer') return { bonus: 2, hitMod: -10, label: 'volleys' };
  if (unit.cls === 'spark') return { bonus: 1, noCounter: true, label: 'blasts' };
  return {};
}

function refreshTargets() {
  const b = campaign.battle, sel = ui.selected;
  ui.attackTargets = []; ui.healTargets = [];
  if (!sel || !sel.alive || sel.acted || b.phase !== 'player') { updateForecast(); return; }
  if (ui.mode === 'ability') {
    if (sel.cls === 'mender') ui.healTargets = healTargetsFrom(b, sel, sel);
    else ui.attackTargets = targetsFrom(b, sel, sel, abilityRange(sel));
  } else if (ui.mode !== 'dash') {
    ui.attackTargets = targetsFrom(b, sel, sel);
    if (sel.cls === 'mender') ui.healTargets = healTargetsFrom(b, sel, sel);
  }
  updateForecast();
}

function updateForecast() {
  ui.forecast = null; ui.forecastTarget = null;
  const sel = ui.selected, b = campaign.battle;
  if (!sel || !ui.hover || b.phase !== 'player') return;
  let target = unitAt(b, ui.hover.x, ui.hover.y);
  if (ui.mode === 'ability' && sel.cls === 'spark') {
    // Forecast against the first enemy the hovered nova tile would catch.
    if (dist(sel, ui.hover) < 1 || dist(sel, ui.hover) > 2) return;
    target = alive(b, 'enemy').find(u => Math.abs(u.x - ui.hover.x) + Math.abs(u.y - ui.hover.y) <= 1) || null;
    if (!target) return;
    ui.forecast = forecast(b, sel, target, abilityOpts(sel));
    ui.forecastTarget = target;
    return;
  }
  if (target && target.side === 'enemy' && ui.attackTargets.includes(target)) {
    ui.forecast = forecast(b, sel, target, ui.mode === 'ability' ? abilityOpts(sel) : {});
    ui.forecastTarget = target;
  }
}

function selectUnit(unit) {
  ui.selected = unit; ui.inspect = null; ui.dashReady = false;
  if (unit && unit.side === 'player' && !unit.acted && campaign.battle.phase === 'player') {
    if (unit.moved) {
      ui.mode = 'moved';
      ui.reach = new Map([[key(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0, path: [] }]]);
    } else {
      ui.mode = 'idle';
      ui.reach = reachable(campaign.battle, unit);
    }
    ui.undoPos = null;
    sfx.select();
    say(`${unit.name} the ${CLASSES[unit.cls].title} selected. ${CLASSES[unit.cls].blurb}`);
  } else {
    ui.mode = 'idle'; ui.reach = null; ui.undoPos = null;
  }
  refreshTargets();
}

function clearSelection() {
  ui.selected = null; ui.inspect = null; ui.mode = 'idle';
  ui.reach = null; ui.attackTargets = []; ui.healTargets = [];
  ui.forecast = null; ui.forecastTarget = null; ui.undoPos = null; ui.dashReady = false;
}

async function animateMove(unit, path) {
  for (const step of path) {
    const from = tileCenter(unit.x, unit.y), to = tileCenter(step.x, step.y);
    unit.x = step.x; unit.y = step.y;
    const t0 = performance.now(), dur = 105;
    await new Promise(resolve => {
      const tick = now => {
        const t = Math.min(1, (now - t0) / dur);
        unit.dx = (from.x - to.x) * (1 - t);
        unit.dy = (from.y - to.y) * (1 - t) - Math.sin(t * Math.PI) * 5;
        if (t < 1) requestAnimationFrame(tick); else resolve();
      };
      requestAnimationFrame(tick);
    });
    unit.dx = 0; unit.dy = 0;
    sfx.move();
  }
}

function playEvents(events) {
  for (const e of events) {
    if (e.type === 'hit') { floater(e.unit, e.text, '#fca5a5', false, 240); sfx.hit(); }
    if (e.type === 'crit') { floater(e.unit, e.text, '#fbbf24', true, 240); sfx.crit(); }
    if (e.type === 'miss') { floater(e.unit, e.text, '#cbd5e1', false, 240); sfx.miss(); }
    if (e.type === 'counter') { floater(e.unit, e.text, '#fb923c', false, 520); }
    if (e.type === 'heal') { floater(e.unit, e.text, '#4ade80', false, 200); ringAt(e.unit, '#4ade80'); sfx.heal(); }
    if (e.type === 'death') { ringAt(e.unit, e.unit.side === 'enemy' ? '#f43f5e' : '#2dd4bf'); floater(e.unit, '✝', '#e2e8f0', true, 300); sfx.death(); }
    if (e.type === 'levelup') { floater(e.unit, 'LEVEL UP!', '#fbbf24', true, 420); ringAt(e.unit, '#fbbf24'); sfx.levelUp(); }
    if (e.type === 'nova') { const c = tileCenter(e.tile.x, e.tile.y); ui.effects.push({ kind: 'ring', x: c.x, y: c.y, color: '#c084fc', t0: performance.now(), dur: 700 }); sfx.nova(); }
  }
}

async function finishUnit(unit) {
  const b = campaign.battle;
  if (checkEnd(b)) { await endBattle(); return; }
  // Scout's Slip away: act first, then move again.
  if (unit.alive && unit.side === 'player' && ui.dashReady && unit.cls === 'scout') {
    ui.dashReady = false; ui.selected = unit; ui.mode = 'dash';
    ui.reach = reachable(b, unit, 4); ui.undoPos = null;
    refreshTargets();
    say('Pip slips away — click a blue tile to move again, or Wait.');
    pushLog(b, 'Pip slips away into the reeds.');
    return;
  }
  if (unit.alive && tileCode(b, unit.x, unit.y) === 'S' && unit.hp < unit.maxHp) {
    const healed = Math.min(4, unit.maxHp - unit.hp);
    unit.hp += healed;
    floater(unit, '+' + healed + ' shrine', '#fde68a');
    pushLog(b, `${unit.name} rests at the shrine (+${healed} HP).`);
  }
  unit.acted = true;
  const next = alive(b, 'player').find(u => !u.acted);
  if (next && b.phase === 'player') selectUnit(next); else clearSelection();
}

async function endBattle() {
  const b = campaign.battle;
  clearSelection();
  await sleep(650);
  if (b.over === 'victory') {
    const bonus = 500 + Math.max(0, 10 - b.turn) * 25 + (b.heroesDown === 0 ? 150 : 0);
    if (!b.bonusPaid) { campaign.score += bonus; b.bonusPaid = true; }
    ui.stars = starsFor(b);
    saveCarry(campaign);
    ui.screen = 'victory'; sfx.victory();
    say(`Victory in ${b.turn} turns. Score ${campaign.score}.`);
  } else {
    ui.screen = 'defeat'; sfx.defeat();
    say('Defeat. Retry the mission.');
  }
}

async function doAttack(attacker, defender, ability = false) {
  ui.busy = true;
  const ranged = dist(attacker, defender) > 1;
  if (ranged) { projectile(attacker, defender, CLASSES[attacker.cls].color); sfx.shoot(); }
  else { slashAt(defender, '#fde047'); sfx.swing(); }
  const events = applyAttack(campaign, attacker, defender, ability ? abilityOpts(attacker) : {});
  playEvents(events);
  await sleep(720);
  ui.busy = false;
  await finishUnit(attacker);
}

async function doNova(attacker, tile) {
  ui.busy = true;
  projectile(attacker, tile, '#c084fc');
  const events = applyNova(campaign, attacker, tile);
  attacker.cd = 2;
  playEvents(events);
  await sleep(820);
  ui.busy = false;
  await finishUnit(attacker);
}

async function doHeal(healer, target, amount) {
  ui.busy = true;
  projectile(healer, target, '#fda4af');
  const events = applyHeal(campaign, healer, target, amount);
  playEvents(events);
  await sleep(620);
  ui.busy = false;
  await finishUnit(healer);
}

async function useAbility() {
  const sel = ui.selected, b = campaign.battle;
  if (!sel || sel.acted || sel.cd > 0 || b.phase !== 'player' || ui.busy) return;
  if (sel.cls === 'warden') {
    ui.busy = true;
    sel.guard = 4;
    ringAt(sel, '#2dd4bf'); floater(sel, 'SHIELDWALL', '#7dd3fc', true);
    pushLog(b, `${sel.name} raises her shieldwall — adjacent allies gain +2 DEF.`);
    sfx.banner(false);
    await sleep(550); ui.busy = false;
    await finishUnit(sel);
    return;
  }
  if (sel.cls === 'scout') {
    ui.dashReady = true;
    floater(sel, 'SLIP AWAY READY', '#38bdf8');
    pushLog(b, 'Pip readies Slip away: act, then move again.');
    say('Slip away ready — attack or Wait, then move again.');
    sfx.select();
    return;
  }
  ui.mode = ui.mode === 'ability' ? (sel.moved ? 'moved' : 'idle') : 'ability';
  refreshTargets();
  say(ui.mode === 'ability' ? `${CLASSES[sel.cls].ability}: choose a target.` : 'Ability cancelled.');
  sfx.select();
}

async function waitUnit() {
  const sel = ui.selected, b = campaign.battle;
  if (!sel || sel.acted || ui.busy) return;
  if (b.mission.objective === 'seize' && tileCode(b, sel.x, sel.y) === 'S') {
    b.over = 'victory';
    pushLog(b, `${sel.name} seizes the lantern shrine!`);
    ringAt(sel, '#fbbf24');
    await endBattle();
    return;
  }
  pushLog(b, `${sel.name} waits.`);
  await finishUnit(sel);
}

function undoMove() {
  const sel = ui.selected;
  if (!sel || !ui.undoPos || sel.acted || ui.busy) return;
  sel.x = ui.undoPos.x; sel.y = ui.undoPos.y; sel.moved = false;
  ui.undoPos = null; ui.mode = 'idle';
  ui.reach = reachable(campaign.battle, sel);
  refreshTargets(); sfx.select();
}

async function clickTile(tile) {
  const b = campaign.battle;
  ui.cursor = tile;
  if (ui.busy || b.phase !== 'player' || b.over || ui.screen !== 'battle') return;
  const sel = ui.selected;
  const unit = unitAt(b, tile.x, tile.y);

  if (sel && !sel.acted && ui.mode === 'ability' && sel.cls === 'spark') {
    if (dist(sel, tile) >= 1 && dist(sel, tile) <= 2) { await doNova(sel, tile); return; }
  }
  if (sel && !sel.acted && unit && unit.side === 'enemy' && ui.attackTargets.includes(unit)) {
    await doAttack(sel, unit, ui.mode === 'ability'); return;
  }
  if (sel && !sel.acted && unit && unit.side === 'player' && ui.healTargets.includes(unit)) {
    await doHeal(sel, unit, ui.mode === 'ability' ? 12 : 8); return;
  }
  if (unit && unit.side === 'player' && !unit.acted) { selectUnit(unit); return; }
  if (sel && !sel.acted && ui.reach && ui.reach.has(key(tile.x, tile.y))) {
    const node = ui.reach.get(key(tile.x, tile.y));
    if (node.path.length === 0) {
      if (ui.mode === 'idle') { // stay put, now choose an action
        sel.moved = true; ui.mode = 'moved';
        ui.reach = new Map([[key(sel.x, sel.y), node]]);
        refreshTargets();
      }
      return;
    }
    ui.busy = true;
    const prev = { x: sel.x, y: sel.y };
    await animateMove(sel, node.path);
    ui.busy = false;
    if (ui.mode === 'dash') { sel.acted = true; const next = alive(b, 'player').find(u => !u.acted); if (next) selectUnit(next); else clearSelection(); return; }
    sel.moved = true; ui.undoPos = prev; ui.mode = 'moved';
    ui.reach = new Map([[key(sel.x, sel.y), { x: sel.x, y: sel.y, cost: 0, path: [] }]]);
    refreshTargets();
    say(`${sel.name} moved. Attack a red-ringed enemy, use Q, or Wait.`);
    return;
  }
  if (unit) { ui.inspect = unit; refreshTargets(); sfx.select(); return; }
  ui.inspect = null; refreshTargets();
}

function spawnReinforcements() {
  const b = campaign.battle, r = b.mission.reinforce;
  if (!r || b.reinforced || b.turn !== r.turn) return;
  b.reinforced = true;
  for (const [cls, x, y] of r.foes) {
    if (unitAt(b, x, y)) continue;
    const fresh = makeFoe(cls, x, y);
    b.units.push(fresh); ringAt(fresh, '#f43f5e');
  }
  pushLog(b, 'Reinforcements rise from the flood!');
  banner('REINFORCEMENTS', 'More of the drowned climb onto the causeway', '#fb7185', 1400);
}
function makeFoe(cls, x, y) {
  return makeUnit(cls, CLASSES[cls].title + ' (new)', 'enemy', x, y);
}

async function enemyPhase() {
  const b = campaign.battle;
  ui.busy = true;
  clearSelection();
  b.phase = 'enemy';
  banner('ENEMY PHASE', 'The drowned take their turn', '#fb7185');
  sfx.banner(true);
  say('Enemy phase.');
  await sleep(1050);
  for (const foe of alive(b, 'enemy')) {
    if (b.over) break;
    if (!foe.alive) continue;
    ui.selected = foe; ui.inspect = foe;
    const action = chooseAction(b, foe);
    if (action.path && action.path.length) await animateMove(foe, action.path);
    if (action.kind === 'attack' && action.target.alive) {
      const ranged = dist(foe, action.target) > 1;
      if (ranged) { projectile(foe, action.target, CLASSES[foe.cls].color); sfx.shoot(); }
      else { slashAt(action.target, '#fb7185'); sfx.swing(); }
      playEvents(applyAttack(campaign, foe, action.target, {}));
      await sleep(760);
    } else {
      pushLog(b, `${foe.name} advances.`);
      await sleep(240);
    }
    foe.acted = true;
    if (checkEnd(b)) break;
  }
  ui.selected = null; ui.inspect = null;
  if (checkEnd(b)) { ui.busy = false; await endBattle(); return; }
  b.turn += 1;
  b.phase = 'player';
  for (const u of b.units) {
    u.acted = false; u.moved = false;
    if (u.side === 'player') { u.guard = 0; if (u.cd > 0) u.cd -= 1; }
  }
  spawnReinforcements();
  banner('PLAYER PHASE', `Turn ${b.turn} — ${b.mission.objectiveText}`, '#2dd4bf');
  sfx.banner(false);
  say(`Turn ${b.turn}. Your phase.`);
  ui.busy = false;
  const first = alive(b, 'player')[0];
  if (first) selectUnit(first);
}

async function endTurn() {
  const b = campaign.battle;
  if (b.phase !== 'player' || ui.busy || b.over || ui.screen !== 'battle') return;
  await enemyPhase();
}

function beginMission(index) {
  startMission(campaign, index);
  ui.screen = 'battle';
  clearSelection();
  const b = campaign.battle;
  banner(b.mission.name.split('·')[1]?.trim().toUpperCase() || 'MISSION', b.mission.objectiveText, '#fde68a', 1900);
  say(`${b.mission.name}. ${b.mission.objectiveText}.`);
  const first = alive(b, 'player')[0];
  if (first) selectUnit(first);
}

async function pressButton(id) {
  sfx.ensure();
  if (id === 'start') { campaign = newCampaign(seed); beginMission(0); }
  else if (id === 'next') beginMission(campaign.missionIndex + 1);
  else if (id === 'retry') { campaign.score = campaign.battle.startScore; beginMission(campaign.missionIndex); }
  else if (id === 'restart') { campaign = newCampaign(seed + 1); beginMission(0); }
  else if (id === 'title') { campaign = newCampaign(seed); startMission(campaign, 0); ui.screen = 'title'; clearSelection(); }
  else if (id === 'endTurn') await endTurn();
  else if (id === 'ability') await useAbility();
  else if (id === 'wait') await waitUnit();
  else if (id === 'undo') undoMove();
  else if (id === 'help') ui.help = !ui.help;
}

// ---- pointer / keyboard -------------------------------------------------
function toLogical(event) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / VIEW_W, rect.height / VIEW_H);
  const ox = (rect.width - VIEW_W * scale) / 2, oy = (rect.height - VIEW_H * scale) / 2;
  return { x: (event.clientX - rect.left - ox) / scale, y: (event.clientY - rect.top - oy) / scale };
}
canvas.addEventListener('pointermove', event => {
  ui.mouse = toLogical(event);
  const tile = tileFromPoint(ui.mouse.x, ui.mouse.y);
  if (tile && (!ui.hover || tile.x !== ui.hover.x || tile.y !== ui.hover.y)) {
    ui.hover = tile; ui.cursor = tile; updateForecast();
  }
});
canvas.addEventListener('pointerdown', async event => {
  sfx.ensure();
  const p = toLogical(event); ui.mouse = p;
  if (ui.help) { ui.help = false; return; }
  for (const btn of getButtons(campaign, ui)) {
    if (btn.enabled && p.x >= btn.x && p.x <= btn.x + btn.w && p.y >= btn.y && p.y <= btn.y + btn.h) {
      await pressButton(btn.id); return;
    }
  }
  const tile = tileFromPoint(p.x, p.y);
  if (tile) await clickTile(tile);
});
window.addEventListener('keydown', async event => {
  const action = keyAction(event);
  if (!action) return;
  if (['cycle', 'confirm', 'left', 'right', 'up', 'down'].includes(action)) event.preventDefault();
  sfx.ensure();
  if (action === 'help') { ui.help = !ui.help; return; }
  if (action === 'mute') { ui.muted = !ui.muted; sfx.muted = ui.muted; return; }
  if (ui.help) { if (action === 'cancel') ui.help = false; return; }
  if (ui.screen !== 'battle') {
    if (action === 'confirm') {
      const btn = getButtons(campaign, ui).find(b => b.primary);
      if (btn) await pressButton(btn.id);
    }
    return;
  }
  const b = campaign.battle;
  if (action.startsWith('select')) {
    const hero = alive(b, 'player')[Number(action.slice(6)) - 1];
    if (hero && !hero.acted) selectUnit(hero);
  } else if (action === 'cycle') {
    const ready = alive(b, 'player').filter(u => !u.acted);
    if (ready.length) {
      const i = ready.indexOf(ui.selected);
      selectUnit(ready[(i + 1) % ready.length]);
    }
  } else if (['left', 'right', 'up', 'down'].includes(action)) {
    const d = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[action];
    ui.cursor = {
      x: Math.max(0, Math.min(11, ui.cursor.x + d[0])),
      y: Math.max(0, Math.min(8, ui.cursor.y + d[1])),
    };
    ui.hover = ui.cursor; updateForecast();
  } else if (action === 'confirm') await clickTile(ui.cursor);
  else if (action === 'endTurn') await endTurn();
  else if (action === 'ability') await useAbility();
  else if (action === 'heal') { if (ui.selected?.cls === 'mender') await useAbility(); }
  else if (action === 'undo') undoMove();
  else if (action === 'cancel') {
    if (ui.mode === 'ability') { ui.mode = ui.selected?.moved ? 'moved' : 'idle'; refreshTargets(); }
    else if (ui.inspect) { ui.inspect = null; refreshTargets(); }
    else clearSelection();
  }
});

// ---- self-play proof (?auto=1): AI plays both sides through the campaign --
function simulateMission() {
  const b = campaign.battle;
  let guard = 0;
  while (!b.over && guard++ < 200) {
    for (const side of ['player', 'enemy']) {
      for (const unit of alive(b, side)) {
        if (b.over || !unit.alive) continue;
        const action = chooseAction(b, unit);
        unit.x = action.dest.x; unit.y = action.dest.y;
        if (action.kind === 'seize') b.over = 'victory';
        else if (action.kind === 'attack' && action.target.alive) applyAttack(campaign, unit, action.target, {});
        else if (action.kind === 'heal' && action.target.alive) applyHeal(campaign, unit, action.target, 8);
        unit.acted = true;
        checkEnd(b);
      }
      if (b.over) break;
    }
    if (!b.over) {
      b.turn += 1;
      for (const u of b.units) { u.acted = false; u.moved = false; u.guard = 0; }
      const r = b.mission.reinforce;
      if (r && !b.reinforced && b.turn >= r.turn) {
        b.reinforced = true;
        for (const [cls, x, y] of r.foes) if (!unitAt(b, x, y)) b.units.push(makeFoe(cls, x, y));
      }
      if (b.turn > 80) b.over = alive(b, 'player').length >= alive(b, 'enemy').length ? 'victory' : 'defeat';
    }
  }
  return b.over;
}
function simulateCampaign() {
  const results = [];
  for (let i = 0; i < MISSIONS.length; i++) {
    startMission(campaign, i);
    const result = simulateMission();
    results.push({ mission: i + 1, result, turns: campaign.battle.turn });
    if (result !== 'victory') break;
    saveCarry(campaign);
  }
  return { results, score: campaign.score, kills: campaign.kills, heroesAlive: alive(campaign.battle, 'player').length };
}

// ---- boot ----------------------------------------------------------------
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

const shot = shotFromUrl();
const params = new URLSearchParams(location.search);
if (params.get('auto') === '1') {
  const result = simulateCampaign();
  window.__result = result;
  ui.stars = starsFor(campaign.battle);
  ui.screen = campaign.battle.over === 'victory' ? 'victory' : 'defeat';
  document.title = 'AUTO ' + JSON.stringify(result);
} else if (shot) {
  stageShot(shot, {
    campaign, ui, selectUnit, refreshTargets, updateForecast, banner, floater, projectile,
    startMission: i => startMission(campaign, i),
  });
} else {
  ui.screen = 'title';
}
window.__game = { get campaign() { return campaign; }, ui, simulateCampaign, selectUnit, clickTile };

function frame(now) {
  const scale = Math.min(canvas.width / VIEW_W, canvas.height / VIEW_H);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#050c18'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, (canvas.width - VIEW_W * scale) / 2, (canvas.height - VIEW_H * scale) / 2);
  for (const u of campaign.battle.units) if (u.flash > 0) u.flash = Math.max(0, u.flash - 0.04);
  drawScene(ctx, campaign, ui, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
say('Ashen Lanterns. Press Enter or click Begin the campaign.');
