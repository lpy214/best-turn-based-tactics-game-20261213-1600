// ai.js — utility AI for the drowned (and for the ?auto=1 self-play proof).
// Every reachable tile × every target is scored: expected damage, kills, terrain,
// flanking, objective pressure, minus the danger of standing there next phase.
import { alive, dist, forecast, healTargetsFrom, key, reachable, targetsFrom, terrainAt, tileCode } from './rules.js';

function dangerAt(battle, unit, tile) {
  const foes = alive(battle, unit.side === 'player' ? 'enemy' : 'player');
  let danger = 0;
  for (const foe of foes) {
    const reach = foe.move + foe.range[1];
    const d = Math.abs(foe.x - tile.x) + Math.abs(foe.y - tile.y);
    if (d <= reach) danger += Math.max(0, foe.atk - unit.def) * (d <= foe.range[1] ? 1 : 0.55);
  }
  return danger;
}

export function chooseAction(battle, unit) {
  const tiles = [...reachable(battle, unit).values()];
  const foes = alive(battle, unit.side === 'player' ? 'enemy' : 'player');
  let best = null;
  const consider = (score, action) => { if (!best || score > best.score) best = { score, ...action }; };

  for (const tile of tiles) {
    const terr = terrainAt(battle, tile.x, tile.y);
    const groundBonus = terr.def * 2 + (tileCode(battle, tile.x, tile.y) === 'F' ? 2.5 : 0);
    const danger = dangerAt(battle, unit, tile) * (unit.hp <= unit.maxHp * 0.35 ? 0.9 : 0.45);
    const nearest = foes.length ? Math.min(...foes.map(f => Math.abs(f.x - tile.x) + Math.abs(f.y - tile.y))) : 0;

    // Menders mend first when someone is hurt.
    if (unit.cls === 'mender') {
      for (const ally of healTargetsFrom(battle, unit, tile)) {
        const missing = ally.maxHp - ally.hp;
        consider(20 + missing * 2 - danger, { dest: tile, path: tile.path, kind: 'heal', target: ally });
      }
    }
    // Seize the shrine when that is the mission.
    if (unit.side === 'player' && battle.mission.objective === 'seize' && tileCode(battle, tile.x, tile.y) === 'S') {
      consider(500, { dest: tile, path: tile.path, kind: 'seize' });
    }
    // Attacks from this tile.
    for (const target of targetsFrom(battle, unit, tile)) {
      const f = forecast(battle, unit, target, { from: tile });
      let score = f.dmg * (f.hit / 100) * 3 + groundBonus - danger;
      if (f.lethal) score += 40 + (target.boss ? 60 : 0);
      if (target.cls === 'mender' || target.cls === 'spark' || target.cls === 'archer') score += 6; // hunt the fragile
      score -= f.counterDmg * 1.4;
      if (unit.side === 'enemy' && target.hp <= 8) score += 10; // finish the wounded
      consider(score, { dest: tile, path: tile.path, kind: 'attack', target });
    }
    // Otherwise advance: toward the nearest foe, or the shrine on a seize mission.
    let advance = -nearest * 2.2 + groundBonus - danger * 0.6;
    if (unit.side === 'player' && battle.mission.objective === 'seize') {
      for (let y = 0; y < battle.mission.map.length; y++)
        for (let x = 0; x < battle.mission.map[y].length; x++)
          if (battle.mission.map[y][x] === 'S') advance += -(Math.abs(x - tile.x) + Math.abs(y - tile.y)) * 1.6;
    }
    if (unit.side === 'enemy' && battle.mission.objective === 'seize') advance += tile.y * -0.4; // hold the north
    consider(advance, { dest: tile, path: tile.path, kind: 'wait' });
  }
  return best || { dest: { x: unit.x, y: unit.y }, path: [], kind: 'wait', score: 0 };
}

export { key, dist };
