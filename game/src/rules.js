// rules.js — movement ranges, line of sight, combat forecast and resolution, win/lose.
import { COLS, ROWS, TERRAIN } from './config.js';
import { gainXp, pushLog } from './state.js';

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const terrainAt = (battle, x, y) => TERRAIN[battle.mission.map[y][x]];
export const tileCode = (battle, x, y) => battle.mission.map[y][x];
export const unitAt = (battle, x, y) => battle.units.find(u => u.alive && u.x === x && u.y === y) || null;
export const alive = (battle, side) => battle.units.filter(u => u.alive && u.side === side);

// Dijkstra over terrain costs. Enemies block passage; allies may be passed but not stopped on.
export function reachable(battle, unit, budget = unit.move) {
  const out = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [] };
  out.set(key(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      let cost = terrainAt(battle, x, y).cost;
      if (unit.cls === 'wraith' && Number.isFinite(cost)) cost = 1; // wraiths drift over rough ground
      if (!Number.isFinite(cost)) continue;
      const occ = unitAt(battle, x, y);
      if (occ && occ.side !== unit.side) continue;
      const total = cur.cost + cost;
      if (total > budget) continue;
      const prev = out.get(key(x, y));
      if (prev && prev.cost <= total) continue;
      const node = { x, y, cost: total, path: [...cur.path, { x, y }] };
      out.set(key(x, y), node);
      queue.push(node);
    }
  }
  // Cannot end on an occupied tile (except own start).
  for (const [k, node] of [...out]) {
    const occ = unitAt(battle, node.x, node.y);
    if (occ && occ !== unit) out.delete(k);
  }
  return out;
}

// Ranged shots are blocked by broken pillars between shooter and target.
export function lineOfSight(battle, from, to) {
  if (dist(from, to) <= 1) return true;
  let x = from.x, y = from.y;
  const dx = Math.abs(to.x - from.x), dy = Math.abs(to.y - from.y);
  const sx = from.x < to.x ? 1 : -1, sy = from.y < to.y ? 1 : -1;
  let err = dx - dy, guard = 0;
  while (!(x === to.x && y === to.y) && guard++ < 40) {
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
    if (x === to.x && y === to.y) break;
    if (tileCode(battle, x, y) === 'R') return false;
  }
  return true;
}

export function inRange(unit, from, target, range = unit.range) {
  const d = Math.abs(from.x - target.x) + Math.abs(from.y - target.y);
  return d >= range[0] && d <= range[1];
}

export function targetsFrom(battle, unit, from, range = unit.range) {
  return alive(battle, unit.side === 'player' ? 'enemy' : 'player')
    .filter(t => inRange(unit, from, t, range) && lineOfSight(battle, from, t));
}

export function healTargetsFrom(battle, unit, from) {
  return alive(battle, unit.side).filter(t => t !== unit && t.hp < t.maxHp && inRange(unit, from, t, [1, 2]));
}

// Allies of the attacker standing beside the defender: each adds hit and damage.
export function flankCount(battle, attacker, defender) {
  return battle.units.filter(u => u.alive && u.side === attacker.side && u !== attacker && dist(u, defender) === 1).length;
}

function guardBonus(battle, unit) {
  let g = unit.guard || 0;
  for (const u of battle.units) {
    if (u.alive && u.side === unit.side && u !== unit && u.guard > 0 && dist(u, unit) === 1) g = Math.max(g, 2);
  }
  return g;
}

// The forecast shown before committing: damage, hit chance, crit, counter, and why.
export function forecast(battle, attacker, defender, opts = {}) {
  const from = opts.from || attacker;
  const d = Math.abs(from.x - defender.x) + Math.abs(from.y - defender.y);
  const reasons = [];
  let hit = attacker.hit + (opts.hitMod || 0);
  const atkTile = tileCode(battle, from.x, from.y), defTile = tileCode(battle, defender.x, defender.y);
  if (atkTile === 'H') { hit += 10; reasons.push('high step +10% hit, +1 dmg'); }
  if (!opts.ignoreCover && d > 1 && TERRAIN[defTile].cover) { hit -= TERRAIN[defTile].cover; reasons.push(`pine cover −${TERRAIN[defTile].cover}% hit`); }
  if (defTile === 'M') { hit += 10; reasons.push('target in marsh +10% hit'); }
  if (defender.cls === 'wraith') { hit -= 15; reasons.push('wraith −15% hit'); }
  const flanks = flankCount(battle, attacker, defender);
  if (flanks) { hit += flanks * 10; reasons.push(`flanked ×${flanks} +${flanks * 10}% hit, +${flanks} dmg`); }
  hit = Math.max(5, Math.min(100, hit));
  const defTotal = opts.ignoreDef ? 0 : defender.def + TERRAIN[defTile].def + guardBonus(battle, defender);
  if (TERRAIN[defTile].def && !opts.ignoreDef) reasons.push(`terrain +${TERRAIN[defTile].def} DEF`);
  if (guardBonus(battle, defender) && !opts.ignoreDef) reasons.push('shieldwall guard');
  const dmg = Math.max(1, attacker.atk + (opts.bonus || 0) + (atkTile === 'H' ? 1 : 0) + flanks - defTotal);
  const crit = Math.min(60, attacker.crit + flanks * 5);
  const canCounter = !opts.noCounter && defender.alive && inRange(defender, defender, from) && lineOfSight(battle, defender, from);
  const counterDmg = canCounter ? Math.max(1, Math.floor((defender.atk - attacker.def) / 2)) : 0;
  return { dmg, hit, crit, counterDmg, canCounter, reasons, lethal: dmg >= defender.hp };
}

function strike(campaign, attacker, defender, opts, events, label) {
  const battle = campaign.battle;
  const f = forecast(battle, attacker, defender, opts);
  const roll = campaign.rng() * 100;
  if (roll >= f.hit) {
    events.push({ type: 'miss', unit: defender, from: attacker, text: 'MISS' });
    pushLog(battle, `${attacker.name} ${label} ${defender.name} — miss (${f.hit}% hit).`);
    return f;
  }
  const crit = campaign.rng() * 100 < f.crit;
  const dmg = crit ? Math.floor(f.dmg * 1.6) : f.dmg;
  defender.hp -= dmg; defender.flash = 1;
  events.push({ type: crit ? 'crit' : 'hit', unit: defender, from: attacker, amount: dmg, text: (crit ? 'CRIT ' : '') + '-' + dmg });
  pushLog(battle, `${attacker.name} ${label} ${defender.name} for ${dmg}${crit ? ' (critical!)' : ''}.`);
  if (attacker.side === 'player') { battle.damageDealt += dmg; campaign.score += dmg * 2; }
  gainXp(campaign, attacker, 12, events);
  if (defender.hp <= 0 && defender.alive) killUnit(campaign, defender, attacker, events);
  return f;
}

export function killUnit(campaign, unit, killer, events) {
  const battle = campaign.battle;
  unit.hp = 0; unit.alive = false;
  events.push({ type: 'death', unit });
  pushLog(battle, `${unit.name} falls.`);
  if (unit.side === 'enemy') { campaign.kills += 1; campaign.score += unit.boss ? 300 : 100; }
  else battle.heroesDown += 1;
  if (killer) gainXp(campaign, killer, unit.boss ? 80 : 40, events);
}

// One attack action including the defender's counterattack. Returns animation events.
export function applyAttack(campaign, attacker, defender, opts = {}) {
  const events = [];
  const f = strike(campaign, attacker, defender, opts, events, opts.label || 'hits');
  if (defender.alive && attacker.alive && f.canCounter) {
    const back = forecast(campaign.battle, defender, attacker, { noCounter: true });
    const roll = campaign.rng() * 100;
    if (roll < back.hit) {
      const dmg = Math.max(1, Math.floor(back.dmg / 2));
      attacker.hp -= dmg; attacker.flash = 1;
      events.push({ type: 'counter', unit: attacker, from: defender, amount: dmg, text: 'counter -' + dmg });
      pushLog(campaign.battle, `${defender.name} counters ${attacker.name} for ${dmg}.`);
      if (attacker.hp <= 0) killUnit(campaign, attacker, defender, events);
    } else {
      events.push({ type: 'miss', unit: attacker, from: defender, text: 'counter MISS' });
      pushLog(campaign.battle, `${defender.name}'s counter misses ${attacker.name}.`);
    }
  }
  return events;
}

// Ember nova: every enemy on or beside the target tile takes a strike, no counters.
export function applyNova(campaign, attacker, tile) {
  const battle = campaign.battle;
  const events = [{ type: 'nova', tile }];
  const victims = alive(battle, 'enemy').filter(u => Math.abs(u.x - tile.x) + Math.abs(u.y - tile.y) <= 1);
  for (const v of victims) strike(campaign, attacker, v, { bonus: 1, noCounter: true, from: attacker }, events, 'blasts');
  if (!victims.length) pushLog(battle, `${attacker.name}'s nova scorches empty stone.`);
  return events;
}

export function applyHeal(campaign, healer, target, amount) {
  const healed = Math.min(amount, target.maxHp - target.hp);
  target.hp += healed;
  pushLog(campaign.battle, `${healer.name} mends ${target.name} for ${healed} HP.`);
  const events = [{ type: 'heal', unit: target, from: healer, amount: healed, text: '+' + healed }];
  gainXp(campaign, healer, 15, events);
  return events;
}

// Returns 'victory', 'defeat' or null. Seize is triggered explicitly by the Seize action.
export function checkEnd(battle) {
  if (battle.over) return battle.over;
  if (!alive(battle, 'player').length) { battle.over = 'defeat'; return battle.over; }
  const m = battle.mission;
  if (m.objective === 'rout' && !alive(battle, 'enemy').length) battle.over = 'victory';
  if (m.objective === 'boss' && !battle.units.some(u => u.boss && u.alive)) battle.over = 'victory';
  if (m.objective === 'seize' && !alive(battle, 'enemy').length) battle.over = 'victory';
  return battle.over;
}

export function starsFor(battle) {
  let stars = 1;
  if (battle.heroesDown === 0) stars += 1;
  if (battle.turn <= 7) stars += 1;
  return stars;
}
