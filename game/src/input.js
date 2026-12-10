// Input: keyboard turns. Arrows, WASD and vi keys move; Enter confirms, F/S/U/R
// answer an encounter, Escape pauses. The game reads actions once per turn, so a
// held key is one turn, not a flood of them.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const MOVE_KEYS = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
};

const ENCOUNTER_KEYS = { f: 'fight', s: 'sneak', u: 'gear', r: 'retreat', F: 'fight', S: 'sneak', U: 'gear', R: 'retreat' };

export function createInput(target) {
  let move = null;
  let actions = 0;
  let encounterChoice = null;

  function onKey(event) {
    const key = event.key;
    if (key === 'Enter' || key === ' ') {
      actions |= ACTION_CONFIRM;
      event.preventDefault();
      return;
    }
    if (key === 'Escape' || key === 'p' || key === 'P') {
      actions |= ACTION_PAUSE;
      return;
    }
    if (MOVE_KEYS[key]) {
      move = MOVE_KEYS[key];
      event.preventDefault();
      return;
    }
    if (ENCOUNTER_KEYS[key]) {
      encounterChoice = ENCOUNTER_KEYS[key];
      event.preventDefault();
    }
  }

  target.addEventListener('keydown', onKey);

  return {
    // The next queued move, or null; reading it consumes it.
    takeMove() {
      const m = move;
      move = null;
      return m;
    },
    takeActions() {
      const a = actions;
      actions = 0;
      return a;
    },
    takeEncounterChoice() {
      const c = encounterChoice;
      encounterChoice = null;
      return c;
    },
  };
}
