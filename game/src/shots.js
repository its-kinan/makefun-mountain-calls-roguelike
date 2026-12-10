// Shot scenes: each one plays the real rules forward from a fresh world at a fixed
// seed, steered by a small autopilot that walks the pass with breadth-first search,
// so every frame is what a short real game looks like and the same seed always
// gives the same frame. The four scenes are start, encounter, return and end.
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

// Walk the path one step at a time; stop early when `until` says so.
function walkPath(world, steps, until) {
  for (const [dx, dy] of steps) {
    world.move(dx, dy);
    if (until && until()) return true;
  }
  return false;
}

// Walk to the nearest enemy and step into it, so the encounter menu opens.
function seekEncounter(world) {
  const state = world.state;
  let best = null;
  let bestLen = Infinity;
  for (const enemy of state.enemies) {
    const steps = world.findPath(enemy.x, enemy.y);
    if (steps && steps.length < bestLen) { best = steps; bestLen = steps.length; }
  }
  if (!best) return false;
  walkPath(world, best);
  return world.state.encounter !== null;
}

// Gather the three pieces of gear, in whatever order the pass offers them.
function collectGear(world) {
  for (const gear of ['boots', 'rope', 'torch']) {
    if (world.state.gear.includes(gear)) continue;
    const item = world.state.items.find((it) => it.kind === 'gear' && it.gear === gear);
    if (!item) continue;
    const steps = world.findPath(item.x, item.y);
    if (steps) walkPath(world, steps);
  }
}

// Gather gear first (it opens the way), then head for the quest objective.
function seekObjective(world) {
  collectGear(world);
  const objective = world.state.items.find((it) => it.kind === 'objective');
  if (objective) {
    const steps = world.findPath(objective.x, objective.y);
    if (steps) walkPath(world, steps);
  } else {
    // A beast quest: the objective is the beast itself.
    const beast = world.state.enemies.find((e) => e.quest);
    if (beast) {
      const steps = world.findPath(beast.x, beast.y);
      if (steps) {
        walkPath(world, steps);
        if (world.state.encounter) world.resolveEncounter('gear');
        if (world.state.encounter) world.resolveEncounter('fight');
      }
    }
  }
}

/**
 * Set `world` to the named scene and return the screen to draw and the run report
 * (null unless the run has ended).
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'encounter') {
    // Gear up first, so the menu's USE GEAR choice is a real option (torch
    // drives off wolves and snakes, rope snares a bandit), then walk into the
    // nearest enemy and stop with the choice menu open.
    collectGear(world);
    seekEncounter(world);
    return { screen: SCREEN_PLAY, report: null };
  }
  if (name === 'return') {
    seekObjective(world);
    // Walk back toward the Trailhead a few steps, through the changed pass.
    const start = world.state.regions[0];
    const steps = world.findPath(start.x0 + 2, start.y0 + 2);
    if (steps) walkPath(world, steps.slice(0, 12));
    return { screen: SCREEN_PLAY, report: null };
  }
  if (name === 'end') {
    // A hurried adventurer: gear up so the whole pass is open, then fight every
    // enemy it meets, never sneak, never retreat — the pass wears it down.
    collectGear(world);
    for (let round = 0; round < 60 && !world.state.over; round += 1) {
      if (world.state.encounter) {
        world.resolveEncounter('fight');
        continue;
      }
      if (!seekEncounter(world)) break;
      if (world.state.encounter) world.resolveEncounter('fight');
    }
    // If it somehow survived, walk into the beast's den and fight to the end.
    if (!world.state.over) {
      const beast = world.state.enemies.find((e) => e.type === 'beast' || e.quest);
      const target = beast ?? world.state.enemies[0];
      if (target) {
        const steps = world.findPath(target.x, target.y);
        if (steps) walkPath(world, steps);
        while (!world.state.over && world.state.encounter) world.resolveEncounter('fight');
      }
    }
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, report: world.state.over ? world.endReport() : null };
  }
  // start: the title card over the fresh pass, quest and clue already in the panel.
  return { screen: SCREEN_TITLE, report: null };
}
