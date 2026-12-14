// state.js — campaign and battle state: heroes carry HP, XP and levels between missions.
import { CLASSES, HEROES, MISSIONS } from './config.js';
import { makeRng } from './random.js';

let nextId = 1;
export function makeUnit(cls, name, side, x, y, carry = null) {
  const c = CLASSES[cls];
  const lvl = carry ? carry.lvl : 1;
  const maxHp = c.hp + (lvl - 1) * 2;
  return {
    id: nextId++, cls, name, side, x, y,
    maxHp, hp: carry ? Math.min(maxHp, Math.max(1, carry.hp)) : maxHp,
    atk: c.atk + (lvl - 1), def: c.def, move: c.move, range: c.range.slice(),
    hit: c.hit, crit: c.crit, lvl, xp: carry ? carry.xp : 0,
    acted: false, moved: false, cd: 0, guard: 0, alive: true,
    dx: 0, dy: 0, flash: 0, boss: false,
  };
}

export function newCampaign(seed) {
  return {
    seed, rng: makeRng(seed), missionIndex: 0, score: 0, kills: 0,
    carry: HEROES.map(() => null), // per-hero {hp, lvl, xp} saved between missions
    battle: null,
  };
}

export function startMission(campaign, index) {
  const mission = MISSIONS[index];
  campaign.missionIndex = index;
  const units = [];
  HEROES.forEach((h, i) => {
    const [x, y] = mission.heroes[i];
    units.push(makeUnit(h.cls, h.name, 'player', x, y, campaign.carry[i]));
  });
  const counts = {};
  mission.foes.forEach(([cls, x, y], i) => {
    counts[cls] = (counts[cls] || 0) + 1;
    const u = makeUnit(cls, CLASSES[cls].title + (cls === 'regent' ? '' : ' ' + counts[cls]), 'enemy', x, y);
    if (mission.bossIndex === i) { u.boss = true; if (cls === 'brute') u.name = 'Archive Warden'; }
    units.push(u);
  });
  campaign.battle = {
    mission, units, turn: 1, phase: 'player', over: null, // over: 'victory' | 'defeat'
    log: [mission.intro], reinforced: false, damageDealt: 0, heroesDown: 0, startScore: campaign.score,
  };
  return campaign.battle;
}

export function saveCarry(campaign) {
  const heroes = campaign.battle.units.filter(u => u.side === 'player');
  campaign.carry = heroes.map(u => u.alive
    ? { hp: Math.min(u.maxHp, u.hp + Math.ceil(u.maxHp / 2)), lvl: u.lvl, xp: u.xp }
    : { hp: Math.ceil(u.maxHp / 2), lvl: u.lvl, xp: u.xp });
}

export function pushLog(battle, line) {
  battle.log.push(line);
  if (battle.log.length > 30) battle.log.splice(0, battle.log.length - 30);
}

export function gainXp(campaign, unit, amount, events) {
  if (unit.side !== 'player' || !unit.alive) return;
  unit.xp += amount;
  while (unit.xp >= 100) {
    unit.xp -= 100; unit.lvl += 1; unit.maxHp += 2; unit.atk += 1;
    unit.hp = Math.min(unit.maxHp, unit.hp + 6);
    events.push({ type: 'levelup', unit });
    pushLog(campaign.battle, `${unit.name} reaches level ${unit.lvl}!`);
  }
}
