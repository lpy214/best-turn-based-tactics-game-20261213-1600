// shots.js — deterministic screenshot staging (?shot=cover|title|enemy|victory).
// Every shot is a real render of the game's own state; staging only arranges a
// mid-battle moment a player could reach, then the normal renderer draws it.
export function stageShot(name, api) {
  const { campaign, ui } = api;
  const place = (unit, x, y, hp) => { if (unit) { unit.x = x; unit.y = y; if (hp) unit.hp = hp; } };
  const hero = cls => campaign.battle.units.find(u => u.side === 'player' && u.cls === cls);
  const foe = (cls, n = 0) => campaign.battle.units.filter(u => u.side === 'enemy' && u.cls === cls)[n];

  if (name === 'title') {
    api.startMission(0);
    ui.screen = 'title';
    return;
  }
  if (name === 'enemy') {
    api.startMission(1);
    const b = campaign.battle;
    b.turn = 3; b.phase = 'enemy'; campaign.score = 860;
    place(hero('warden'), 6, 5, 14); place(hero('lancer'), 4, 6, 19); place(hero('archer'), 3, 7, 19);
    place(hero('spark'), 6, 7, 12); place(hero('mender'), 5, 7, 19); place(hero('scout'), 7, 5, 16);
    place(foe('brute'), 6, 4, 27); place(foe('husk', 0), 3, 4, 11); place(foe('hexer'), 7, 3, 17);
    place(foe('spitter'), 8, 2, 16); place(foe('wraith'), 8, 5, 13); place(foe('husk', 1), 3, 3, 18);
    hero('archer').acted = true; hero('mender').acted = true;
    b.log = ['Sef hits Husk 1 for 7.', 'The drowned advance through the pines.', 'Brute 1 smashes Mira for 9!'];
    ui.screen = 'battle';
    ui.selected = foe('brute'); ui.inspect = foe('brute');
    ui.hover = { x: 6, y: 5 }; ui.cursor = { x: 6, y: 5 };
    api.banner('ENEMY PHASE', 'The drowned take their turn', '#fb7185', 60000);
    api.floater(hero('warden'), '-9', '#f87171', true);
    api.projectile(foe('hexer'), hero('spark'), '#fb923c');
    return;
  }
  if (name === 'victory') {
    api.startMission(0);
    const b = campaign.battle;
    b.turn = 6; campaign.score = 1730; campaign.kills = 5;
    b.damageDealt = 96; b.heroesDown = 0; b.startScore = 0;
    place(hero('warden'), 5, 3, 21); place(hero('lancer'), 6, 3, 18); place(hero('archer'), 4, 5, 15);
    place(hero('spark'), 6, 5, 17); place(hero('mender'), 5, 6, 19); place(hero('scout'), 7, 4, 13);
    for (const u of b.units) if (u.side === 'enemy') { u.alive = false; u.hp = 0; }
    b.over = 'victory';
    ui.stars = 3;
    ui.screen = 'victory';
    return;
  }
  // cover (default): the Regent's court mid-battle, Spark lining up an ember nova
  // on a cluster — movement range, target rings, AoE and forecast all visible.
  api.startMission(3);
  const b = campaign.battle;
  b.turn = 4; b.phase = 'player'; campaign.score = 2480;
  place(hero('warden'), 4, 5, 22); place(hero('lancer'), 7, 5, 19); place(hero('archer'), 3, 7, 15);
  place(hero('spark'), 5, 6, 17); place(hero('mender'), 7, 7, 19); place(hero('scout'), 8, 4, 14);
  place(foe('regent'), 5, 0, 39); place(foe('hexer', 0), 4, 4, 12); place(foe('hexer', 1), 8, 1, 17);
  place(foe('brute', 0), 5, 3, 26); place(foe('brute', 1), 7, 3, 34);
  place(foe('spitter', 0), 1, 4, 9); place(foe('spitter', 1), 10, 4, 16); place(foe('wraith'), 6, 4, 13);
  hero('warden').guard = 4; hero('scout').acted = true;
  b.log = ['Mira raises her shieldwall.', 'Pip flanks the Wraith for 8 (critical!).', 'Ilya bottles lightning — nova ready.'];
  ui.screen = 'battle';
  api.selectUnit(hero('spark'));
  ui.mode = 'ability';
  api.refreshTargets();
  ui.hover = { x: 5, y: 4 }; ui.cursor = { x: 5, y: 4 };
  api.updateForecast();
}
