// Sunset Strikers — render.js
// Everything the eye sees, drawn on one canvas: the stands and crowd, the
// striped pitch with its markings, the goals and nets, the players and the
// ball, the scoreboard and clock, and the title, goal and full-time screens.
// This file only draws; it never changes the game state.

import {
  BALL_RADIUS,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  CROWD_COLOURS,
  CROSSBAR_HEIGHT,
  GOAL_DEPTH,
  GOAL_MOUTH,
  HUD_HEIGHT,
  MATCH_SECONDS,
  PITCH,
  PITCH_CENTER_X,
  PITCH_CENTER_Y,
  PLAYER_RADIUS,
} from './config.js';
import { goalGeometry } from './physics.js';
import { drawBallTrail, drawConfetti, shakeOffset } from './effects.js';
import { celebrationJumpHeight } from './celebration.js';

// Match clock: 1 real second is 1 match minute, shown as minutes:seconds.
export function formatMatchClock(elapsedSeconds) {
  const total = Math.max(0, Math.min(MATCH_SECONDS, elapsedSeconds));
  const minutes = Math.floor(total);
  // A tiny epsilon keeps 63.4 from displaying as 63:23 through float error.
  const seconds = Math.floor((total - minutes) * 60 + 0.001);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

// A deterministic pseudo-random number from an integer seed, so the crowd
// looks the same in every screenshot.
function seededRandom(seed) {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

// --- The stadium -----------------------------------------------------------

function drawStands(ctx, excitement, time) {
  // Stands wrap the pitch on the top and bottom: dark tiers with rows of
  // coloured crowd dots. Excitement lifts the dots (a goal celebration).
  const strips = [
    { y: HUD_HEIGHT + 4, height: 22 },
    { y: PITCH.y + PITCH.height + 6, height: 22 },
  ];
  for (const strip of strips) {
    ctx.fillStyle = '#232a35';
    roundRect(ctx, 8, strip.y, CANVAS_WIDTH - 16, strip.height, 8);
    ctx.fill();
    const rows = 2;
    const cols = 96;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const seed = row * 1000 + col;
        const x = 18 + (col + 0.5) * ((CANVAS_WIDTH - 36) / cols);
        const bounce = excitement > 0
          ? -Math.abs(Math.sin(time * 6 + seed)) * 7 * excitement
          : Math.sin(time * 1.4 + seed * 2.1) * 0.8;
        const y = strip.y + 6 + row * 9 + bounce;
        ctx.fillStyle = CROWD_COLOURS[Math.floor(seededRandom(seed) * CROWD_COLOURS.length)];
        ctx.beginPath();
        ctx.arc(x, y, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

// --- The pitch -------------------------------------------------------------

function drawPitch(ctx) {
  // Mown stripes.
  const stripes = 12;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#3da33d' : '#379237';
    ctx.fillRect(
      PITCH.x + (i * PITCH.width) / stripes,
      PITCH.y,
      PITCH.width / stripes + 1,
      PITCH.height,
    );
  }
  // Outer boundary.
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);

  const line = (x1, y1, x2, y2) => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  // Halfway line and centre circle.
  line(PITCH_CENTER_X, PITCH.y, PITCH_CENTER_X, PITCH.y + PITCH.height);
  ctx.beginPath();
  ctx.arc(PITCH_CENTER_X, PITCH_CENTER_Y, 92, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(PITCH_CENTER_X, PITCH_CENTER_Y, 4, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes, six-yard boxes and penalty spots, both ends.
  for (const side of [-1, 1]) {
    const edgeX = side === -1 ? PITCH.x : PITCH.x + PITCH.width;
    const boxWidth = 168;
    const boxTop = PITCH_CENTER_Y - 190;
    const boxHeight = 380;
    const x0 = side === -1 ? edgeX : edgeX - boxWidth;
    ctx.strokeRect(x0, boxTop, boxWidth, boxHeight);
    const sixWidth = 74;
    const sixTop = PITCH_CENTER_Y - 110;
    const x1 = side === -1 ? edgeX : edgeX - sixWidth;
    ctx.strokeRect(x1, sixTop, sixWidth, 220);
    const spotX = side === -1 ? edgeX + 118 : edgeX - 118;
    ctx.beginPath();
    ctx.arc(spotX, PITCH_CENTER_Y, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty arc.
    ctx.beginPath();
    ctx.arc(spotX, PITCH_CENTER_Y, 82, side === -1 ? -Math.PI / 3.2 : Math.PI - Math.PI / 3.2, side === -1 ? Math.PI / 3.2 : Math.PI + Math.PI / 3.2);
    ctx.stroke();
  }

  // Corner arcs and little corner flags.
  for (const cx of [PITCH.x, PITCH.x + PITCH.width]) {
    for (const cy of [PITCH.y, PITCH.y + PITCH.height]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 2;
      line(cx, cy, cx, cy + (cy === PITCH.y ? -16 : 16));
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.moveTo(cx, cy + (cy === PITCH.y ? -16 : 16));
      ctx.lineTo(cx + 12, cy + (cy === PITCH.y ? -12 : 12));
      ctx.lineTo(cx, cy + (cy === PITCH.y ? -8 : 8));
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 3;
    }
  }
}

function drawGoals(ctx) {
  const goals = goalGeometry();
  for (const side of ['left', 'right']) {
    const goal = goals[side];
    const x0 = side === 'left' ? goal.netX : goal.lineX;
    const width = GOAL_DEPTH;
    // Net: faint cross-hatch.
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(x0, goal.top, width, goal.bottom - goal.top);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (let y = goal.top; y <= goal.bottom; y += 12) {
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x0 + width, y);
      ctx.stroke();
    }
    for (let x = x0; x <= x0 + width; x += 12) {
      ctx.beginPath();
      ctx.moveTo(x, goal.top);
      ctx.lineTo(x, goal.bottom);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(goal.lineX, goal.top);
    ctx.lineTo(goal.lineX, goal.bottom);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(goal.lineX, goal.top, 4, 0, Math.PI * 2);
    ctx.arc(goal.lineX, goal.bottom, 4, 0, Math.PI * 2);
    ctx.fill();
    void CROSSBAR_HEIGHT;
  }
}

// --- Players and ball ------------------------------------------------------

function drawPlayer(ctx, player, isControlled, time, state) {
  const team = player.team;
  // A celebrating scorer bounces; the shadow stays on the ground.
  const jump = state && state.phase === 'goal'
    ? celebrationJumpHeight(player, state.celebrationScorer || null, time)
    : 0;
  const drawY = player.y - jump;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(player.x + 2, player.y + PLAYER_RADIUS - 2, PLAYER_RADIUS - 2, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Controlled player: a bright ring and a marker above their head.
  if (isControlled) {
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.x, drawY, PLAYER_RADIUS + 6, 0, Math.PI * 2);
    ctx.stroke();
    const bob = Math.sin(time * 5) * 2;
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.moveTo(player.x, drawY - PLAYER_RADIUS - 16 + bob);
    ctx.lineTo(player.x - 7, drawY - PLAYER_RADIUS - 26 + bob);
    ctx.lineTo(player.x + 7, drawY - PLAYER_RADIUS - 26 + bob);
    ctx.closePath();
    ctx.fill();
  }

  // Body: shirt circle with a darker ring, shorts, head.
  ctx.fillStyle = team.shirt;
  ctx.beginPath();
  ctx.arc(player.x, drawY, PLAYER_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.shirtDark;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(player.x, drawY, PLAYER_RADIUS, 0, Math.PI * 2);
  ctx.stroke();
  // Head.
  ctx.fillStyle = player.skinTone;
  ctx.beginPath();
  ctx.arc(player.x, drawY - 4, 6.5, 0, Math.PI * 2);
  ctx.fill();
  // Hair.
  ctx.fillStyle = '#20160f';
  ctx.beginPath();
  ctx.arc(player.x, drawY - 6, 6.5, Math.PI, Math.PI * 2);
  ctx.fill();
  // Shirt number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.number), player.x, drawY + 6);

  // Stamina bar under the controlled player, and a tired player's puff.
  if (isControlled) {
    const width = 34;
    const x = player.x - width / 2;
    const y = player.y + PLAYER_RADIUS + 8;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, x - 1, y - 1, width + 2, 7, 3);
    ctx.fill();
    ctx.fillStyle = player.stamina > 25 ? '#7ee787' : '#ff7b72';
    roundRect(ctx, x, y, (width * player.stamina) / 100, 5, 2);
    ctx.fill();
  }
}

// The pass hint: a dotted line from the carrier to the receiver they would
// reach, a pulsing ring on the receiver, and — for a through ball — a flag
// on the space ahead of the runner the ball is played into.
function drawPassTarget(ctx, state, time) {
  const hint = state.passTarget;
  if (!hint || !hint.receiver) return;
  const carrier = state.controlledPlayer;
  if (!carrier) return;
  // The hint draws while the carrier has the ball, and while a through
  // ball is in flight (a frozen scene poses exactly that moment).
  if (state.ball.owner !== carrier && !state.throughTarget) return;
  const target = hint.through && hint.point ? hint.point : hint.receiver;
  const from = state.ball.owner === carrier ? carrier : state.ball;
  ctx.save();
  ctx.strokeStyle = hint.through ? '#7ee787' : 'rgba(255,210,63,0.85)';
  ctx.lineWidth = 2;
  ctx.setLineDash([2, 8]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(target.x, target.y);
  ctx.stroke();
  ctx.setLineDash([]);
  const pulse = 1 + Math.sin(time * 6) * 0.12;
  ctx.strokeStyle = hint.through ? '#7ee787' : '#ffd23f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(hint.receiver.x, hint.receiver.y, (PLAYER_RADIUS + 8) * pulse, 0, Math.PI * 2);
  ctx.stroke();
  if (hint.through && hint.point) {
    ctx.fillStyle = '#7ee787';
    ctx.beginPath();
    ctx.moveTo(hint.point.x, hint.point.y - 22);
    ctx.lineTo(hint.point.x - 7, hint.point.y - 32);
    ctx.lineTo(hint.point.x + 7, hint.point.y - 32);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#7ee787';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(hint.point.x, hint.point.y - 22);
    ctx.lineTo(hint.point.x, hint.point.y - 8);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBall(ctx, ball) {
  // Shadow stays on the ground; the ball lifts above it when shot.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + BALL_RADIUS - 1, BALL_RADIUS - 1, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  const lift = ball.z || 0;
  const scale = 1 + lift / 160;
  const x = ball.x;
  const y = ball.y - lift;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x, y, BALL_RADIUS * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1a1a1a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y, BALL_RADIUS * scale, 0, Math.PI * 2);
  ctx.stroke();
  // Classic pentagon patches, rotated as the ball rolls.
  const angle = (ball.spin || 0) % (Math.PI * 2);
  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath();
  ctx.arc(x, y, 3 * scale, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    const a = angle + (i * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * 6 * scale, y + Math.sin(a) * 6 * scale, 1.8 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  // A faint motion trail when the ball is flying.
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 380) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - (ball.vx / speed) * 26, y - (ball.vy / speed) * 26);
    ctx.lineTo(x, y);
    ctx.stroke();
  }
}

// --- Scoreboard ------------------------------------------------------------

export function drawScoreboard(ctx, state) {
  const { home, away } = state.teams;
  const barWidth = 720;
  const barX = (CANVAS_WIDTH - barWidth) / 2;
  const barY = 10;
  const barHeight = 56;
  ctx.fillStyle = 'rgba(16,20,28,0.92)';
  roundRect(ctx, barX, barY, barWidth, barHeight, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, barX, barY, barWidth, barHeight, 12);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  // Left badge and right clock sit on the outer edges; the teams and the
  // score pill fill the middle, with clear gaps between them.
  ctx.textAlign = 'left';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillStyle = '#ffd23f';
  ctx.fillText('⚽ SUNSET STRIKERS', barX + 14, barY + barHeight / 2);
  ctx.textAlign = 'right';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`⏱ ${formatMatchClock(state.elapsed)}`, barX + barWidth - 14, barY + barHeight / 2);

  // Score pill in the centre.
  const pillWidth = 116;
  const pillX = barX + barWidth / 2 - pillWidth / 2;
  ctx.fillStyle = '#ffd23f';
  roundRect(ctx, pillX, barY + 8, pillWidth, 40, 9);
  ctx.fill();
  ctx.fillStyle = '#14181f';
  ctx.font = 'bold 25px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${state.score.home}  -  ${state.score.away}`, barX + barWidth / 2, barY + barHeight / 2 + 1);

  // Team names face the pill from either side.
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = home.shirt;
  ctx.fillText(home.name.toUpperCase(), pillX - 12, barY + barHeight / 2);
  ctx.textAlign = 'left';
  ctx.fillStyle = away.shirt;
  ctx.fillText(away.name.toUpperCase(), pillX + pillWidth + 12, barY + barHeight / 2);
}

// --- Overlays ---------------------------------------------------------------

function drawCentreBanner(ctx, title, subtitle) {
  ctx.fillStyle = 'rgba(10,14,20,0.55)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 34);
  ctx.fillStyle = '#ffffff';
  ctx.font = '24px system-ui, sans-serif';
  ctx.fillText(subtitle, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 34);
}

function drawTitleScreen(ctx, state, time) {
  drawCentreBanner(ctx, 'SUNSET STRIKERS', 'Ember Foxes  vs  Tide Herons  —  a 90-second friendly');
  const pulse = 0.65 + Math.sin(time * 3) * 0.35;
  ctx.fillStyle = `rgba(255,255,255,${pulse})`;
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Press ENTER or click to kick off', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 92);
  ctx.fillStyle = '#c8d3e0';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('Move: WASD / arrows  •  Sprint: Shift  •  Pass: K or X  •  Through ball: Shift + K', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 128);
  ctx.fillText('Shoot: Space or J  •  Switch player: Tab or Q  •  Mouse: click to pass, click near the goal to shoot', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 152);
  ctx.fillText('Pause: P  •  Mute: M  •  First to the final whistle wins', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 176);
  void state;
}

function drawGoalBanner(ctx, state) {
  const scorer = state.lastScorer === 'home' ? state.teams.home : state.teams.away;
  ctx.fillStyle = 'rgba(10,14,20,0.35)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  ctx.fillStyle = scorer.shirt;
  ctx.font = 'bold 72px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GOAL!', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 40);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`${scorer.name}  ${state.score.home} – ${state.score.away}`, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 34);
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillStyle = '#ffd23f';
  ctx.fillText('The crowd is on its feet', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 72);
}

function drawFullTimeScreen(ctx, state) {
  ctx.fillStyle = 'rgba(10,14,20,0.62)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  const panelWidth = 620;
  const panelHeight = 300;
  const panelX = (CANVAS_WIDTH - panelWidth) / 2;
  const panelY = (CANVAS_HEIGHT - panelHeight) / 2;
  ctx.fillStyle = '#141a24';
  roundRect(ctx, panelX, panelY, panelWidth, panelHeight, 18);
  ctx.fill();
  ctx.strokeStyle = '#ffd23f';
  ctx.lineWidth = 2;
  roundRect(ctx, panelX, panelY, panelWidth, panelHeight, 18);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText('FULL TIME', CANVAS_WIDTH / 2, panelY + 56);
  const { home, away } = state.teams;
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillStyle = home.shirt;
  ctx.textAlign = 'right';
  ctx.fillText(home.name.toUpperCase(), CANVAS_WIDTH / 2 - 70, panelY + 128);
  ctx.fillStyle = away.shirt;
  ctx.textAlign = 'left';
  ctx.fillText(away.name.toUpperCase(), CANVAS_WIDTH / 2 + 70, panelY + 128);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(`${state.score.home} – ${state.score.away}`, CANVAS_WIDTH / 2, panelY + 128);
  const winner = state.score.home > state.score.away ? home.name : state.score.away > state.score.home ? away.name : null;
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = '#e8eef5';
  ctx.fillText(
    winner ? `${winner} take the sunset friendly!` : 'Honours even under the sunset.',
    CANVAS_WIDTH / 2,
    panelY + 178,
  );
  ctx.fillStyle = '#9fb0c3';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('Press R or click to play again', CANVAS_WIDTH / 2, panelY + 228);
  ctx.fillText(`Shots on target — ${home.shortName}: ${state.stats.shotsHome}   ${away.shortName}: ${state.stats.shotsAway}`, CANVAS_WIDTH / 2, panelY + 258);
}

function drawPauseScreen(ctx) {
  drawCentreBanner(ctx, 'PAUSED', 'Press P to carry on');
}

// --- The whole frame ---------------------------------------------------------

export function drawFrame(ctx, state, time) {
  ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  // Dusk sky behind the stadium.
  const sky = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
  sky.addColorStop(0, '#2b3a55');
  sky.addColorStop(0.12, '#7a5a72');
  sky.addColorStop(0.2, '#c97e4e');
  sky.addColorStop(1, '#1d2733');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  const excitement = state.phase === 'goal' ? 1 : 0;
  drawStands(ctx, excitement, time);

  // The celebration's scorer, so the jump heights have a centre.
  state.celebrationScorer = state.phase === 'goal'
    ? state.players.find(
      (player) => player.team === (state.lastScorer === 'home' ? state.teams.home : state.teams.away)
        && player.slot === 4,
    ) || null
    : null;

  // The pitch, players and ball ride the camera shake; the stands and the
  // scoreboard stay put, so the picture jolts without the frame falling apart.
  ctx.save();
  if (state.shake > 0) {
    const offset = shakeOffset(time, state.shake);
    ctx.translate(offset.x, offset.y);
  }
  drawPitch(ctx);
  drawGoals(ctx);

  // Players, furthest first so the ball carrier reads on top.
  const players = [...state.players].sort((a, b) => a.y - b.y);
  for (const player of players) {
    drawPlayer(ctx, player, player === state.controlledPlayer, time, state);
  }
  drawPassTarget(ctx, state, time);
  drawBallTrail(ctx, state.ballTrail || []);
  drawBall(ctx, state.ball);
  ctx.restore();
  drawScoreboard(ctx, state);

  if (state.phase === 'title') drawTitleScreen(ctx, state, time);
  else if (state.phase === 'goal') drawGoalBanner(ctx, state);
  else if (state.phase === 'fulltime') drawFullTimeScreen(ctx, state);
  else if (state.phase === 'paused') drawPauseScreen(ctx);
  else if (state.phase === 'countdown' && state.countdownText) {
    ctx.fillStyle = 'rgba(10,14,20,0.4)';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 72px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.countdownText, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 20);
  }

  // Confetti falls over everything while the goal banner is up.
  if (state.phase === 'goal' && state.confetti && state.confetti.length > 0) {
    drawConfetti(ctx, state.confetti);
  }
}
