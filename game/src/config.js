// Config: every fixed number and name the mountain game uses, in one place.
// The grid is the whole screen: the ASCII map on the left, the side panel on the right.
export const MAP_COLS = 84;
export const MAP_ROWS = 40;
export const PANEL_COLS = 36;
export const COLS = MAP_COLS + PANEL_COLS;
export const ROWS = 40;

// Region grid: nine regions in a 3 x 3 arrangement, numbered left to right, top to bottom.
export const REGION_COLS = 3;
export const REGION_ROWS = 3;
export const REGION_W = 27;
export const REGION_H = 12;

// The pass is a 3 x 3 block of regions with one-column / one-row walls between them.
export const REGION_NAMES = [
  "Trailhead", "Pinewood", "Old Ruins",
  "Shepherd's Spring", "Scree Slope", "Cliff Face",
  "Dark Hollow", "Sunken Shrine", "The Summit",
];

// Terrain glyphs. '#' is mountain wall, '.' is open trail, ',' is meadow grass,
// ':' is broken ruin floor, '%' is loose scree, '^' is cliff face,
// 'T' is pine (solid), 'X' is rockfall, '~' is flood water.
export const GLYPH = {
  WALL: '#', TRAIL: '.', MEADOW: ',', RUIN: ':', SCREE: '%', CLIFF: '^',
  PINE: 'T', ROCKFALL: 'X', WATER: '~', PLAYER: '@',
};

// What each region's floor looks like, and what gear (if any) its ground demands.
export const REGION_TERRAIN = ['.', ',', ':', '.', '%', '^', '.', ':', '.'];
export const REGION_GATE = [null, null, null, null, 'boots', 'rope', 'torch', 'rope', 'boots'];

// The three kinds of quest, one per seed. The target is always one of the far regions.
export const QUEST_KINDS = ['relic', 'curse', 'beast'];
export const QUEST_LABEL = {
  relic: 'Recover the relic',
  curse: 'Break the curse',
  beast: 'Drive out the beast',
};
export const QUEST_TARGET_REGIONS = [7, 8, 9];

// Gear: the glyph on the ground, the name the panel shows, and what it opens.
export const GEAR = {
  boots: { glyph: 'b', label: 'sturdy boots', opens: 'cross the scree' },
  rope: { glyph: 'r', label: 'climbing rope', opens: 'climb the cliff' },
  torch: { glyph: 't', label: 'lantern torch', opens: 'enter the dark hollow' },
};

// Enemies that wander the pass. `damage` is the [low, high] hit per combat round.
export const ENEMIES = {
  wolf: { glyph: 'w', label: 'grey wolf', hp: 9, damage: [2, 4] },
  snake: { glyph: 's', label: 'rock adder', hp: 6, damage: [1, 3] },
  bandit: { glyph: 'K', label: 'mountain bandit', hp: 12, damage: [3, 5] },
  beast: { glyph: 'B', label: 'the mountain beast', hp: 16, damage: [4, 6] },
};

// Quest objective glyphs on the ground.
export const RELIC_GLYPH = '*';
export const SHRINE_GLYPH = '!';
export const HERB_GLYPH = '+';
export const SPRING_GLYPH = 'o';

export const PLAYER_MAX_HP = 20;
export const PLAYER_DAMAGE = [4, 7];
export const SNEAK_CHANCE = 0.6;
export const START_REGION = 1;

// Colours for the canvas renderer: parchment text on a night-mountain background.
export const COLORS = {
  bg: '#10141c', panelBg: '#161b26', panelLine: '#2c3547', text: '#d8d3c3',
  dim: '#8a8578', bright: '#f2ead8', accent: '#e8b34b', danger: '#e05d4d',
  good: '#7fb069', water: '#5b8fb0', wall: '#5a6274', player: '#ffd866',
  enemy: '#e05d4d', gear: '#7fc7d9', quest: '#e8b34b', changed: '#e08a4d',
};
