// World: the seeded mountain pass — nine regions, one quest, gear-gated ground,
// encounters with real choices, and a pass that changes behind you once the quest
// is settled. Everything the game does runs through this module; the renderer only
// reads state, the input only calls move() and resolveEncounter().
import {
  COLS, MAP_COLS, MAP_ROWS, REGION_NAMES, REGION_TERRAIN, REGION_GATE,
  QUEST_KINDS, QUEST_LABEL, QUEST_TARGET_REGIONS, GEAR, ENEMIES,
  RELIC_GLYPH, SHRINE_GLYPH, HERB_GLYPH, SPRING_GLYPH,
  PLAYER_MAX_HP, PLAYER_DAMAGE, SNEAK_CHANCE, START_REGION,
} from './config.js';
import { createRandom } from './random.js';

const WALL = '#';
const ROCKFALL = 'X';
const WATER = '~';
const PINE = 'T';

// Vertical walls sit at these columns, horizontal walls at these rows.
const VWALLS = [27, 28, 55, 56];
const HWALLS = [13, 14, 26, 27];

function regionRect(id) {
  const c = (id - 1) % 3;
  const r = Math.floor((id - 1) / 3);
  const x0 = 1 + c * 28;
  const x1 = x0 + 25;
  // Row 0 spans y 1..12, row 1 spans y 15..25, row 2 spans y 28..38; two wall
  // rows sit between the rows (13-14, 26-27) and one border row frames the map.
  const y0 = r === 0 ? 1 : 15 + (r - 1) * 13;
  const y1 = r === 0 ? 12 : y0 + 10;
  return { x0, y0, x1, y1 };
}

// The two cells of wall between two neighbouring regions, and where a door goes.
function adjacencyCells(a, b) {
  const ra = regionRect(a);
  const rb = regionRect(b);
  if (ra.y0 === rb.y0) {
    // Side by side: the wall columns between them.
    const x = Math.min(ra.x1, rb.x1) + 1;
    return { axis: 'v', cells: [[x, 0], [x + 1, 0]], span: [ra.y0, ra.y1] };
  }
  // One above the other: the wall rows between them.
  const y = Math.min(ra.y1, rb.y1) + 1;
  return { axis: 'h', cells: [[0, y], [0, y + 1]], span: [ra.x0, ra.x1] };
}

function neighbours(id) {
  const out = [];
  const c = (id - 1) % 3;
  const r = Math.floor((id - 1) / 3);
  if (c < 2) out.push(id + 1);
  if (c > 0) out.push(id - 1);
  if (r < 2) out.push(id + 3);
  if (r > 0) out.push(id - 3);
  return out;
}

// A random spanning tree over the nine regions, so every region is reachable and
// some walls stay solid — the solid ones are where the new shortcut can open.
function spanningTree(rng) {
  const seen = new Set([1]);
  const edges = [];
  const frontier = [[1, 2], [1, 4]];
  while (frontier.length > 0) {
    const i = Math.floor(rng.next() * frontier.length);
    const [a, b] = frontier.splice(i, 1)[0];
    if (seen.has(b)) continue;
    seen.add(b);
    edges.push([a, b]);
    for (const n of neighbours(b)) if (!seen.has(n)) frontier.push([b, n]);
  }
  return edges;
}

export function createWorld(seed) {
  let rng = createRandom(seed);
  let state = null;

  function blankGrid() {
    const grid = [];
    for (let y = 0; y < MAP_ROWS; y += 1) grid.push(new Array(MAP_COLS).fill(WALL));
    return grid;
  }

  function build() {
    rng = createRandom(seed);
    const grid = blankGrid();
    const regions = [];
    for (let id = 1; id <= 9; id += 1) {
      const rect = regionRect(id);
      const floor = REGION_TERRAIN[id - 1];
      for (let y = rect.y0; y <= rect.y1; y += 1) {
        for (let x = rect.x0; x <= rect.x1; x += 1) grid[y][x] = floor;
      }
      regions.push({ id, name: REGION_NAMES[id - 1], ...rect, gate: REGION_GATE[id - 1], floor });
    }
    // Pines crowd the Pinewood; they are solid, so the wood reads as a wood.
    const pine = regions[1];
    let planted = 0;
    while (planted < 14) {
      const x = rng.int(pine.x0 + 1, pine.x1 - 1);
      const y = rng.int(pine.y0 + 1, pine.y1 - 1);
      if (grid[y][x] === pine.floor) { grid[y][x] = PINE; planted += 1; }
    }

    // Doors: a spanning tree plus one extra, so the pass is connected but not open.
    const tree = spanningTree(rng);
    const treeKeys = new Set(tree.map(([a, b]) => `${Math.min(a, b)}-${Math.max(a, b)}`));
    const allPairs = [];
    for (let id = 1; id <= 9; id += 1) {
      for (const n of neighbours(id)) if (n > id) allPairs.push([id, n]);
    }
    const extra = rng.pick(allPairs.filter(([a, b]) => !treeKeys.has(`${a}-${b}`)));
    tree.push(extra);
    const doors = [];
    const solid = [];
    for (const [a, b] of allPairs) {
      const key = `${Math.min(a, b)}-${Math.max(a, b)}`;
      const adj = adjacencyCells(a, b);
      if (treeKeys.has(key) || (a === extra[0] && b === extra[1])) {
        const at = rng.int(adj.span[0] + 1, adj.span[1] - 1);
        const cells = adj.axis === 'v'
          ? [[adj.cells[0][0], at], [adj.cells[1][0], at]]
          : [[at, adj.cells[0][1]], [at, adj.cells[1][1]]];
        for (const [x, y] of cells) grid[y][x] = '.';
        doors.push({ a, b, cells, at });
      } else {
        solid.push({ a, b, adj });
      }
    }

    // The quest: one kind, one far region, and a clue that tells the truth about both.
    const kind = rng.pick(QUEST_KINDS);
    const targetRegion = rng.pick(QUEST_TARGET_REGIONS);
    const target = regions[targetRegion - 1];
    const gateGear = target.gate;
    const clue = kind === 'relic'
      ? `The relic lies in ${target.name} (region ${targetRegion}) — beyond the ${target.floor === '%' ? 'loose scree' : target.floor === '^' ? 'cliff face' : 'dark hollow'}. Bring ${GEAR[gateGear].label}.`
      : kind === 'curse'
        ? `The cursed shrine stands in ${target.name} (region ${targetRegion}). Break it — but the way in needs ${GEAR[gateGear].label}.`
        : `The beast dens in ${target.name} (region ${targetRegion}). You cannot reach it without ${GEAR[gateGear].label}.`;

    // Gear: one piece in each of the three near regions, all reachable without gear.
    const gearSpots = rng.shuffle([2, 3, 4]);
    const gearKinds = rng.shuffle(['boots', 'rope', 'torch']);
    const items = [];
    const taken = new Set();
    // Door tiles stay clear: an enemy or an item in a doorway would plug the
    // only way through a wall, and the player starts on a clear tile too.
    const doorKeys = new Set();
    for (const door of doors) for (const [x, y] of door.cells) doorKeys.add(`${x},${y}`);
    const startRect = regionRect(START_REGION);
    doorKeys.add(`${startRect.x0 + 2},${startRect.y0 + 2}`);
    function freeTile(regionId, margin = 1) {
      const rect = regionRect(regionId);
      for (let tries = 0; tries < 200; tries += 1) {
        const x = rng.int(rect.x0 + margin, rect.x1 - margin);
        const y = rng.int(rect.y0 + margin, rect.y1 - margin);
        const key = `${x},${y}`;
        if (grid[y][x] === regions[regionId - 1].floor && !taken.has(key) && !doorKeys.has(key)) {
          taken.add(key);
          return { x, y };
        }
      }
      return { x: rect.x0 + 2, y: rect.y0 + 2 };
    }
    gearKinds.forEach((g, i) => {
      const spot = freeTile(gearSpots[i]);
      items.push({ x: spot.x, y: spot.y, kind: 'gear', gear: g, glyph: GEAR[g].glyph });
    });

    // Herbs heal; the spring in region 4 heals too. Both are worth the detour.
    for (let i = 0; i < 2; i += 1) {
      const spot = freeTile(rng.pick([2, 3, 5, 6]));
      items.push({ x: spot.x, y: spot.y, kind: 'herb', glyph: HERB_GLYPH });
    }
    const springSpot = freeTile(4);
    items.push({ x: springSpot.x, y: springSpot.y, kind: 'spring', glyph: SPRING_GLYPH });

    // The quest objective waits in the target region.
    const objectiveSpot = freeTile(targetRegion);
    const objectiveGlyph = kind === 'relic' ? RELIC_GLYPH : kind === 'curse' ? SHRINE_GLYPH : null;
    if (objectiveGlyph) items.push({ x: objectiveSpot.x, y: objectiveSpot.y, kind: 'objective', glyph: objectiveGlyph });

    // One enemy per region from 2 to 9; the beast quest puts the beast in the target.
    const enemies = [];
    for (let id = 2; id <= 9; id += 1) {
      const spot = freeTile(id);
      if (kind === 'beast' && id === targetRegion) {
        enemies.push({ x: spot.x, y: spot.y, type: 'beast', hp: ENEMIES.beast.hp, quest: true });
      } else {
        const type = rng.pick(['wolf', 'snake', 'bandit']);
        enemies.push({ x: spot.x, y: spot.y, type, hp: ENEMIES[type].hp, quest: false });
      }
    }

    const start = { x: startRect.x0 + 2, y: startRect.y0 + 2 };
    return {
      seed, grid, regions, doors, solid, items, enemies,
      quest: { kind, label: QUEST_LABEL[kind], targetRegion, clue, done: false },
      player: { x: start.x, y: start.y, hp: PLAYER_MAX_HP },
      gear: [],
      turns: 0,
      visited: new Set([START_REGION]),
      log: [`Seed ${seed}. ${QUEST_LABEL[kind]} — ${clue}`],
      encounter: null,
      over: null,
      passChanged: false,
      changeNote: '',
      objectiveDone: false,
      springUsed: false,
      lastRegion: START_REGION,
    };
  }

  state = build();

  function regionAt(x, y) {
    if (x < 0 || y < 0 || x >= MAP_COLS || y >= MAP_ROWS) return 0;
    for (const region of state.regions) {
      if (x >= region.x0 && x <= region.x1 && y >= region.y0 && y <= region.y1) return region.id;
    }
    return 0;
  }

  function tileAt(x, y) {
    return state.grid[y][x];
  }

  function enemyAt(x, y) {
    return state.enemies.find((e) => e.x === x && e.y === y) ?? null;
  }

  function itemAt(x, y) {
    return state.items.find((it) => it.x === x && it.y === y) ?? null;
  }

  function say(message) {
    state.log.push(message);
    if (state.log.length > 5) state.log.shift();
  }

  // Why a tile refuses the player, or null when it can be entered.
  function blockedReason(x, y) {
    if (x < 0 || y < 0 || x >= MAP_COLS || y >= MAP_ROWS) return 'The mountain ends there.';
    const tile = tileAt(x, y);
    if (tile === WALL) return 'Solid rock. No way through.';
    if (tile === ROCKFALL) return 'Rockfall blocks the way.';
    if (tile === WATER) return 'Flood water, waist-deep and rising.';
    if (tile === PINE) return 'A pine stands in the way.';
    const regionId = regionAt(x, y);
    if (regionId > 0) {
      const gate = REGION_GATE[regionId - 1];
      if (gate && !state.gear.includes(gate)) {
        return `You need ${GEAR[gate].label} to go there (${GEAR[gate].opens}).`;
      }
    }
    if (tile === '%' && !state.gear.includes('boots')) return 'Loose scree — you need sturdy boots to cross it.';
    if (tile === '^' && !state.gear.includes('rope')) return 'A sheer cliff — you need climbing rope to climb it.';
    return null;
  }

  function canEnter(x, y) {
    return blockedReason(x, y) === null;
  }

  // Breadth-first walk from the player to a tile, over ground the player can enter.
  // Enemies block the way unless the target tile is the enemy itself.
  function findPath(tx, ty) {
    const key = (x, y) => `${x},${y}`;
    const prev = new Map();
    const queue = [[state.player.x, state.player.y]];
    prev.set(key(state.player.x, state.player.y), null);
    while (queue.length > 0) {
      const [x, y] = queue.shift();
      if (x === tx && y === ty) {
        const steps = [];
        let cx = tx;
        let cy = ty;
        while (prev.get(key(cx, cy)) !== null) {
          const [px, py] = prev.get(key(cx, cy));
          steps.unshift([cx - px, cy - py]);
          cx = px;
          cy = py;
        }
        return steps;
      }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (prev.has(key(nx, ny))) continue;
        if (nx === tx && ny === ty) {
          if (enemyAt(nx, ny) || canEnter(nx, ny)) { prev.set(key(nx, ny), [x, y]); queue.push([nx, ny]); }
          continue;
        }
        if (enemyAt(nx, ny)) continue;
        if (!canEnter(nx, ny)) continue;
        prev.set(key(nx, ny), [x, y]);
        queue.push([nx, ny]);
      }
    }
    return null;
  }

  function regionOfPlayer() {
    return regionAt(state.player.x, state.player.y);
  }

  function finishQuest(reason) {
    state.objectiveDone = true;
    state.quest.done = true;
    say(reason);
    changePass();
  }

  // The pass changes behind you: the door you came through falls in, a new cut
  // opens through a solid wall, and a hollow floods. The way back is never the
  // way you came — but it is always still open (checked by breadth-first search).
  function changePass() {
    const notes = [];
    const targetId = state.quest.targetRegion;
    const fromId = state.lastRegion;
    // Rockfall: block the door between the target region and the region beside it
    // the player came from (or the first door out of the target region).
    const door = state.doors.find((d) => (d.a === targetId && d.b === fromId) || (d.b === targetId && d.a === fromId))
      ?? state.doors.find((d) => d.a === targetId || d.b === targetId);
    if (door) {
      for (const [x, y] of door.cells) state.grid[y][x] = ROCKFALL;
      const other = door.a === targetId ? door.b : door.a;
      notes.push(`rockfall blocks the door to region ${other} (${REGION_NAMES[other - 1]})`);
    }
    // Shortcut: carve a door through a wall that had none.
    if (state.solid.length > 0) {
      const pick = state.solid[rng.int(0, state.solid.length - 1)];
      const adj = pick.adj;
      const at = rng.int(adj.span[0] + 1, adj.span[1] - 1);
      const cells = adj.axis === 'v'
        ? [[adj.cells[0][0], at], [adj.cells[1][0], at]]
        : [[at, adj.cells[0][1]], [at, adj.cells[1][1]]];
      for (const [x, y] of cells) state.grid[y][x] = '.';
      state.doors.push({ a: pick.a, b: pick.b, cells, at });
      notes.push(`a new cut opens between region ${pick.a} and region ${pick.b}`);
    }
    // Flood: a hollow fills with water, away from every door.
    const floodRegion = rng.pick([2, 3, 4, 5, 6].filter((id) => id !== targetId));
    const rect = regionRect(floodRegion);
    const fx = rng.int(rect.x0 + 1, Math.max(rect.x0 + 1, rect.x1 - 7));
    const fy = rng.int(rect.y0 + 1, Math.max(rect.y0 + 1, rect.y1 - 3));
    const flooded = [];
    for (let y = fy; y <= Math.min(fy + 2, rect.y1 - 1); y += 1) {
      for (let x = fx; x <= Math.min(fx + 5, rect.x1 - 1); x += 1) {
        if (state.grid[y][x] === REGION_TERRAIN[floodRegion - 1] && !enemyAt(x, y) && !itemAt(x, y)) {
          state.grid[y][x] = WATER;
          flooded.push([x, y]);
        }
      }
    }
    // The way back must stay open: if the flood cut it, drain the flood.
    const startRect = regionRect(START_REGION);
    if (findPath(startRect.x0 + 2, startRect.y0 + 2) === null) {
      for (const [x, y] of flooded) state.grid[y][x] = REGION_TERRAIN[floodRegion - 1];
    } else if (flooded.length > 0) {
      notes.push(`the lower hollow in region ${floodRegion} (${REGION_NAMES[floodRegion - 1]}) floods`);
    }
    state.passChanged = true;
    state.changeNote = `THE PASS HAS CHANGED: ${notes.join('; ')}.`;
    say(state.changeNote);
    say('Return to the Trailhead (region 1) to finish the run.');
  }

  function checkWin() {
    if (state.objectiveDone && regionOfPlayer() === START_REGION && !state.over) {
      state.over = { won: true, reason: 'Quest complete — you made it back to the Trailhead.' };
      say('The mountain lets you go. Quest complete.');
    }
  }

  function die(reason) {
    state.player.hp = 0;
    state.over = { won: false, reason };
    say(`You fall. ${reason}`);
  }

  function stepOnTile() {
    const { x, y } = state.player;
    const item = itemAt(x, y);
    if (item) {
      if (item.kind === 'gear') {
        state.gear.push(item.gear);
        state.items = state.items.filter((it) => it !== item);
        say(`Found ${GEAR[item.gear].label} — now you can ${GEAR[item.gear].opens}.`);
      } else if (item.kind === 'herb') {
        state.player.hp = Math.min(PLAYER_MAX_HP, state.player.hp + 6);
        state.items = state.items.filter((it) => it !== item);
        say('You chew a mountain herb. +6 HP.');
      } else if (item.kind === 'spring') {
        if (!state.springUsed) {
          state.springUsed = true;
          state.player.hp = Math.min(PLAYER_MAX_HP, state.player.hp + 6);
          say('Cold spring water. +6 HP.');
        }
      } else if (item.kind === 'objective') {
        state.items = state.items.filter((it) => it !== item);
        if (state.quest.kind === 'relic') finishQuest('The relic is yours — cold iron, warm with old light.');
        else finishQuest('The shrine cracks. The curse lifts like smoke.');
      }
    }
    const regionId = regionOfPlayer();
    if (regionId > 0 && !state.visited.has(regionId)) {
      state.visited.add(regionId);
      say(`Region ${regionId}: ${REGION_NAMES[regionId - 1]}.`);
    }
  }

  function move(dx, dy) {
    if (state.over || state.encounter) return false;
    const nx = state.player.x + dx;
    const ny = state.player.y + dy;
    const foe = enemyAt(nx, ny);
    if (foe) {
      state.encounter = { enemy: foe, gearNote: '' };
      say(`A ${ENEMIES[foe.type].label} bars the way!`);
      return true;
    }
    const reason = blockedReason(nx, ny);
    if (reason) {
      say(reason);
      return false;
    }
    state.lastRegion = regionOfPlayer();
    state.player.x = nx;
    state.player.y = ny;
    state.turns += 1;
    stepOnTile();
    checkWin();
    return true;
  }

  // The encounter menu: fight, sneak, use gear, or retreat. Each choice is a real
  // gamble with a different outcome, and the screen shows what happened.
  function resolveEncounter(choice) {
    const enc = state.encounter;
    if (!enc) return;
    const foe = enc.enemy;
    const foeDef = ENEMIES[foe.type];
    if (choice === 'fight') {
      let rounds = 0;
      while (state.player.hp > 0 && foe.hp > 0 && rounds < 20) {
        rounds += 1;
        foe.hp -= rng.int(PLAYER_DAMAGE[0], PLAYER_DAMAGE[1]);
        if (foe.hp <= 0) break;
        state.player.hp -= rng.int(foeDef.damage[0], foeDef.damage[1]);
      }
      state.turns += 1;
      if (state.player.hp <= 0) {
        state.encounter = null;
        die(`Slain by ${foe.type === 'beast' ? 'the' : 'a'} ${foeDef.label} after ${rounds} round${rounds === 1 ? '' : 's'}.`);
        return;
      }
      state.enemies = state.enemies.filter((e) => e !== foe);
      state.encounter = null;
      if (foe.quest) {
        finishQuest('The beast is driven out — the pass breathes again.');
      } else {
        say(`You beat the ${foeDef.label} in ${rounds} round${rounds === 1 ? '' : 's'}.`);
      }
      checkWin();
    } else if (choice === 'sneak') {
      state.turns += 1;
      if (rng.chance(SNEAK_CHANCE)) {
        state.enemies = state.enemies.filter((e) => e !== foe);
        state.player.x = foe.x;
        state.player.y = foe.y;
        state.encounter = null;
        say(`You slip past the ${foeDef.label} like a shadow.`);
        stepOnTile();
        checkWin();
      } else {
        state.player.hp -= rng.int(foeDef.damage[0], foeDef.damage[1]);
        state.encounter = null;
        say(`The ${foeDef.label} hears you — it strikes as you back away.`);
        if (state.player.hp <= 0) die(`Slain by ${foe.type === 'beast' ? 'the' : 'a'} ${foeDef.label} while sneaking.`);
      }
    } else if (choice === 'gear') {
      const hasTorch = state.gear.includes('torch');
      const hasRope = state.gear.includes('rope');
      if (hasTorch && (foe.type === 'wolf' || foe.type === 'snake' || foe.type === 'beast')) {
        state.enemies = state.enemies.filter((e) => e !== foe);
        state.encounter = null;
        state.turns += 1;
        if (foe.quest) {
          finishQuest('Torchlight drives the beast from its den — the pass breathes again.');
        } else {
          say(`Your torch flares — the ${foeDef.label} flees from the flame.`);
        }
        checkWin();
      } else if (hasRope && foe.type === 'bandit') {
        state.enemies = state.enemies.filter((e) => e !== foe);
        state.encounter = null;
        state.turns += 1;
        say('You snare the bandit with your rope and leave it tangled.');
      } else {
        enc.gearNote = 'No gear you carry helps against it — choose again.';
      }
    } else if (choice === 'retreat') {
      state.encounter = null;
      state.turns += 1;
      say(`You step back from the ${foeDef.label}. It watches you go.`);
    }
  }

  function endReport() {
    return {
      quest: state.quest.label,
      questDone: state.quest.done,
      turns: state.turns,
      regionsVisited: state.visited.size,
      regions: [...state.visited].sort((a, b) => a - b),
      hp: Math.max(0, state.player.hp),
      won: state.over ? state.over.won : false,
      reason: state.over ? state.over.reason : 'The run goes on.',
    };
  }

  return {
    get state() { return state; },
    reset() { state = build(); },
    regionAt, tileAt, enemyAt, itemAt, canEnter, blockedReason, findPath,
    move, resolveEncounter, endReport, regionOfPlayer,
  };
}
