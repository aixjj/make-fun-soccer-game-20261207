// Sunset Strikers — config.js
// Every tunable number of the game lives here: canvas size, pitch geometry,
// team colours and names, player counts, speeds, match length and physics.
// Nothing in this file touches the DOM or the network.

export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;

// The top strip holds the scoreboard; the pitch sits below it.
export const HUD_HEIGHT = 76;

// Pitch rectangle, in canvas pixels. Goals sit on the left and right edges.
export const PITCH = {
  x: 56,
  y: 108,
  width: 1168,
  height: 556,
};
export const PITCH_CENTER_X = PITCH.x + PITCH.width / 2;
export const PITCH_CENTER_Y = PITCH.y + PITCH.height / 2;

// Goal mouth height and how far the net sticks out beyond the pitch line.
export const GOAL_MOUTH = 168;
export const GOAL_DEPTH = 30;
export const CROSSBAR_HEIGHT = 46;

// One real second of play is one minute of match time, so a full match
// (00:00 to 90:00) lasts 90 real seconds.
export const MATCH_SECONDS = 90;

// Players and ball.
export const PLAYER_RADIUS = 14;
export const BALL_RADIUS = 8;
export const PLAYER_COUNT = 5; // 1 goalkeeper + 4 outfield players per team.

export const WALK_SPEED = 215; // pixels per second
export const SPRINT_SPEED = 305;
export const BALL_FRICTION = 0.985; // velocity kept per frame while rolling
// (a pass at 520 px/s travels about 570 px; a shot about 840 px)
export const BALL_STOP_SPEED = 6;

// Kicks.
export const PASS_SPEED = 520;
export const SHOT_SPEED = 760;
export const THROUGH_BALL_SPEED = 660; // a through ball is driven harder
// than a pass to feet, so the runner meets it at full tilt
export const THROUGH_BALL_LEAD = 120; // how far ahead of the runner it is played
export const SHOT_MAX_RISE = 50; // lift (vertical speed) of a shot: a hard
// shot climbs about 25 px off the ground and stays under the crossbar
export const DRIBBLE_OFFSET = 20; // ball sits this far ahead of its carrier

// Stamina: sprinting drains it, standing still refills it fastest.
export const STAMINA_MAX = 100;
export const STAMINA_SPRINT_DRAIN = 26;
export const STAMINA_REGEN = 14;
export const STAMINA_LOW_SPEED = 0.72; // speed factor while exhausted

// The two original teams. Ember Foxes attack left to right; Tide Herons
// attack right to left.
export const HOME_TEAM = {
  name: 'Ember Foxes',
  shortName: 'EMBER',
  shirt: '#e8442e',
  shirtDark: '#a92c1c',
  shorts: '#ffffff',
  socks: '#e8442e',
  skinTones: ['#f2c89b', '#c98d5f', '#8a5a34', '#f2c89b', '#c98d5f'],
  attackDirection: 1, // +x: shoots at the right-hand goal
};

export const AWAY_TEAM = {
  name: 'Tide Herons',
  shortName: 'TIDE',
  shirt: '#2b6fd6',
  shirtDark: '#1c4a94',
  shorts: '#101418',
  socks: '#2b6fd6',
  skinTones: ['#f2c89b', '#8a5a34', '#c98d5f', '#f2c89b', '#e8b98a'],
  attackDirection: -1, // -x: shoots at the left-hand goal
};

// Outfield formation spots, as fractions of the pitch from a team's own goal
// (x) and from the top touchline (y). Index 0 is the goalkeeper.
export const FORMATION = [
  { x: 0.03, y: 0.5 }, // goalkeeper
  { x: 0.22, y: 0.18 }, // left back
  { x: 0.22, y: 0.82 }, // right back
  { x: 0.42, y: 0.32 }, // left midfield
  { x: 0.42, y: 0.68 }, // right midfield
];

// Where a team lines up for kick-off, ball at the centre spot.
export const KICKOFF_SPOTS = [
  { x: 0.06, y: 0.5 },
  { x: 0.3, y: 0.2 },
  { x: 0.3, y: 0.8 },
  { x: 0.44, y: 0.38 },
  { x: 0.44, y: 0.62 },
];

// Crowd colours for the stands around the pitch.
export const CROWD_COLOURS = [
  '#f6d365', '#fda085', '#a8e063', '#84fab0', '#a1c4fd',
  '#fbc2eb', '#ff9a9e', '#cfd9df', '#f6f0c4', '#d4fc79',
];
