// Render: the ASCII map on the left, the side panel on the right, both drawn as
// characters on one canvas grid. Screens: title (the map behind a title card),
// play (map + panel + the encounter menu when one is open), over (the run's end).
import { COLS, ROWS, MAP_COLS, PANEL_COLS, COLORS, GEAR, ENEMIES } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

function wrap(text, width) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if (line.length > 0 && line.length + 1 + word.length > width) {
      lines.push(line);
      line = word;
    } else {
      line = line.length > 0 ? `${line} ${word}` : word;
    }
  }
  if (line.length > 0) lines.push(line);
  return lines;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function cellSize() {
    const w = canvas.width / COLS;
    const h = canvas.height / ROWS;
    return { w, h, font: Math.floor(Math.min(w / 0.6, h * 0.92)) };
  }

  function put(col, row, ch, color) {
    const { w, h } = cellSize();
    ctx.fillStyle = color;
    ctx.fillText(ch, (col + 0.5) * w, (row + 0.5) * h);
  }

  function text(col, row, str, color) {
    for (let i = 0; i < str.length; i += 1) put(col + i, row, str[i], color);
  }

  function box(x0, y0, x1, y1, fill) {
    const { w, h } = cellSize();
    ctx.fillStyle = fill;
    ctx.fillRect(x0 * w, y0 * h, (x1 - x0 + 1) * w, (y1 - y0 + 1) * h);
    ctx.strokeStyle = COLORS.accent;
    ctx.lineWidth = 1;
    ctx.strokeRect(x0 * w + 0.5, y0 * h + 0.5, (x1 - x0 + 1) * w - 1, (y1 - y0 + 1) * h - 1);
  }

  function tileColor(ch) {
    switch (ch) {
      case '#': return COLORS.wall;
      case '~': return COLORS.water;
      case 'X': return COLORS.changed;
      case 'T': return COLORS.good;
      case '%': return '#c9a86a';
      case '^': return '#9aa3b2';
      case ':': return '#7d7468';
      case ',': return '#6f7d5a';
      default: return COLORS.dim;
    }
  }

  function drawMap(state) {
    for (let y = 0; y < state.grid.length; y += 1) {
      for (let x = 0; x < state.grid[y].length; x += 1) {
        put(x, y, state.grid[y][x], tileColor(state.grid[y][x]));
      }
    }
    // Region numbers in each region's corner, so the map reads at a glance.
    for (const region of state.regions) {
      const occupied = state.player.x === region.x0 && state.player.y === region.y0;
      if (!occupied) put(region.x0, region.y0, String(region.id), COLORS.bright);
    }
    for (const item of state.items) {
      const color = item.kind === 'gear' ? COLORS.gear : item.kind === 'objective' ? COLORS.quest : COLORS.good;
      put(item.x, item.y, item.glyph, color);
    }
    for (const enemy of state.enemies) {
      put(enemy.x, enemy.y, ENEMIES[enemy.type].glyph, COLORS.enemy);
    }
    put(state.player.x, state.player.y, '@', COLORS.player);
  }

  function drawPanel(state, screen) {
    const px = MAP_COLS + 1;
    const pw = PANEL_COLS - 2;
    const { w, h } = cellSize();
    ctx.fillStyle = COLORS.panelBg;
    ctx.fillRect(MAP_COLS * w, 0, PANEL_COLS * w, canvas.height);
    ctx.fillStyle = COLORS.panelLine;
    ctx.fillRect(MAP_COLS * w, 0, 1, canvas.height);

    let row = 1;
    text(px, row, 'WHEN THE MOUNTAIN CALLS', COLORS.accent); row += 1;
    text(px, row, '-'.repeat(pw), COLORS.panelLine); row += 1;
    const regionId = state.regions.find((r) => state.player.x >= r.x0 && state.player.x <= r.x1 && state.player.y >= r.y0 && state.player.y <= r.y1);
    text(px, row, `SEED ${state.seed}`, COLORS.text); row += 1;
    text(px, row, `REGION ${regionId ? regionId.id : '?'} / 9  ${regionId ? regionId.name : ''}`, COLORS.text); row += 1;
    text(px, row, `QUEST  ${state.quest.label}${state.quest.done ? ' — DONE' : ''}`, COLORS.quest); row += 1;
    text(px, row, 'CLUE', COLORS.dim);
    for (const line of wrap(state.quest.clue, pw - 5)) { text(px + 5, row, line, COLORS.text); row += 1; }
    row += 1;
    const gearText = state.gear.length === 0 ? 'none yet' : state.gear.map((g) => GEAR[g].label).join(', ');
    text(px, row, 'GEAR', COLORS.dim);
    for (const line of wrap(gearText, pw - 5)) { text(px + 5, row, line, COLORS.gear); row += 1; }
    row += 1;
    const hp = Math.max(0, state.player.hp);
    const filled = Math.round((hp / 20) * 12);
    text(px, row, `HP [${'#'.repeat(filled)}${'-'.repeat(12 - filled)}] ${hp}/20`, hp <= 6 ? COLORS.danger : COLORS.text); row += 1;
    text(px, row, `TURNS ${state.turns}   VISITED ${state.visited.size}/9`, COLORS.text); row += 1;
    text(px, row, `REGIONS ${[...state.visited].sort((a, b) => a - b).join(' ')}`, COLORS.dim); row += 2;
    if (state.passChanged) {
      for (const line of wrap(state.changeNote, pw)) { text(px, row, line, COLORS.changed); row += 1; }
      row += 1;
    }
    text(px, row, 'LOG', COLORS.dim); row += 1;
    for (const line of state.log.slice(-3)) {
      for (const part of wrap(line, pw)) {
        if (row >= ROWS - 6) break;
        text(px, row, part, COLORS.dim); row += 1;
      }
      if (row >= ROWS - 6) break;
    }
    text(px, ROWS - 5, 'MOVE arrows / WASD', COLORS.dim);
    text(px, ROWS - 4, 'ENTER start / again', COLORS.dim);
    text(px, ROWS - 2, 'Original ASCII roguelike', COLORS.dim);
    text(px, ROWS - 1, '— no external assets', COLORS.dim);
    if (screen === SCREEN_TITLE) {
      text(px, ROWS - 3, 'Press ENTER to begin.', COLORS.accent);
    }
  }

  function drawEncounter(state) {
    const enc = state.encounter;
    if (!enc) return;
    const foe = ENEMIES[enc.enemy.type];
    const hasTorch = state.gear.includes('torch');
    const hasRope = state.gear.includes('rope');
    const gearLine = (hasTorch && (enc.enemy.type === 'wolf' || enc.enemy.type === 'snake' || enc.enemy.type === 'beast'))
      ? 'your torch drives it off, unhurt'
      : (hasRope && enc.enemy.type === 'bandit')
        ? 'your rope snares it, unhurt'
        : 'you carry nothing that helps here';
    const lines = [
      `A ${foe.label} bars the way!`,
      '',
      '[F] FIGHT it — blade against fang',
      '[S] SNEAK past — 60% to slip by',
      `[U] USE GEAR — ${gearLine}`,
      '[R] RETREAT — step back, live to choose',
    ];
    if (enc.gearNote) lines.push('', enc.gearNote);
    const width = Math.max(...lines.map((l) => l.length)) + 4;
    const x0 = Math.floor((MAP_COLS - width) / 2);
    const y0 = 14;
    box(x0, y0, x0 + width - 1, y0 + lines.length + 1, '#1c2230');
    lines.forEach((line, i) => {
      const color = i === 0 ? COLORS.danger : (line.startsWith('[F]') || line.startsWith('[S]') || line.startsWith('[U]') || line.startsWith('[R]') ? COLORS.bright : COLORS.text);
      text(x0 + 2, y0 + 1 + i, line, color);
    });
  }

  function drawTitleCard(state) {
    const lines = [
      'WHEN THE MOUNTAIN CALLS',
      '',
      'an ASCII roguelike of the high pass',
      `Seed ${state.seed} — ${state.quest.label}`,
      '',
      'Nine regions. One quest. Gear opens the way.',
      'The pass changes behind you. Death ends the run.',
      '',
      'Press ENTER to begin.',
    ];
    const width = Math.max(...lines.map((l) => l.length)) + 6;
    const x0 = Math.floor((MAP_COLS - width) / 2);
    const y0 = 8;
    box(x0, y0, x0 + width - 1, y0 + lines.length + 1, '#141a26');
    lines.forEach((line, i) => {
      const color = i === 0 ? COLORS.accent : i === lines.length - 1 ? COLORS.bright : COLORS.text;
      const start = x0 + Math.floor((width - line.length) / 2);
      text(start, y0 + 1 + i, line, color);
    });
  }

  function drawOver(state, report) {
    const lines = [
      report.won ? 'QUEST COMPLETE' : 'THE RUN ENDS',
      '',
      report.reason,
      '',
      `Quest: ${report.quest} — ${report.questDone ? 'DONE' : 'FAILED'}`,
      `Turns: ${report.turns}`,
      `Regions visited: ${report.regionsVisited} / 9  (${report.regions.join(', ')})`,
      `HP left: ${report.hp} / 20`,
      '',
      'Press ENTER to play again.',
    ];
    const width = Math.max(...lines.map((l) => l.length)) + 6;
    const x0 = Math.floor((MAP_COLS - width) / 2);
    const y0 = 10;
    box(x0, y0, x0 + width - 1, y0 + lines.length + 1, '#141a26');
    lines.forEach((line, i) => {
      const color = i === 0 ? (report.won ? COLORS.good : COLORS.danger) : i === lines.length - 1 ? COLORS.bright : COLORS.text;
      const start = x0 + Math.floor((width - line.length) / 2);
      text(start, y0 + 1 + i, line, color);
    });
  }

  function draw(state, screen, report) {
    const { font } = cellSize();
    canvas.width = canvas.width; // clear
    ctx.font = `${font}px "Courier New", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    drawMap(state);
    drawPanel(state, screen);
    if (screen === SCREEN_TITLE) drawTitleCard(state);
    if (screen === SCREEN_PLAY && state.encounter) drawEncounter(state);
    if (screen === SCREEN_OVER && report) drawOver(state, report);
  }

  return { draw };
}
