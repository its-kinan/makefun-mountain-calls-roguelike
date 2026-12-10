// Boot and the one loop: keyboard turns, one move per keypress, the renderer paints
// what is there. Screens: title, play, over. ?seed=N fixes the pass; ?shot=start,
// encounter, return or end (with &seed=N) stages that scene instead of running the
// loop, paints it twice and sets window.__shotReady for a screenshot.
import { createWorld } from './world.js';
import { ACTION_CONFIRM, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
// A read-only handle for automated play-tests; the game itself never reads it.
window.__world = world;

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.report);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(window);
  let screen = SCREEN_TITLE;
  let report = null;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    screen = SCREEN_PLAY;
    report = null;
    announce(`Playing. ${world.state.quest.label}. ${world.state.quest.clue}`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    report = world.endReport();
    announce(`Run over. ${report.reason} Turns ${report.turns}, regions ${report.regionsVisited} of 9.`);
  }

  function frame() {
    requestAnimationFrame(frame);
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
    }
    if (screen !== SCREEN_PLAY) {
      renderer.draw(world.state, screen, report);
      return;
    }
    const choice = input.takeEncounterChoice();
    if (choice && world.state.encounter) {
      world.resolveEncounter(choice);
      if (world.state.over) endGame();
    } else {
      const move = input.takeMove();
      if (move) {
        world.move(move[0], move[1]);
        if (world.state.over) endGame();
      }
    }
    renderer.draw(world.state, screen, report);
  }

  announce('When the Mountain Calls. Press Enter to begin.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
