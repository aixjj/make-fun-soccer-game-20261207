// Sunset Strikers — main.js
// The game itself: state, the main loop, kick-off and goal resets, passing
// and shooting, switching players, and the ?scene= URL parameter that poses
// the game for screenshots. It wires together config, input, physics, AI,
// rendering and sound, and owns no drawing or physics of its own.

import {
  AWAY_TEAM,
  BALL_RADIUS,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  DRIBBLE_OFFSET,
  FORMATION,
  GOAL_DEPTH,
  GOAL_MOUTH,
  HOME_TEAM,
  KICKOFF_SPOTS,
  MATCH_SECONDS,
  PASS_SPEED,
  PITCH,
  PITCH_CENTER_X,
  PITCH_CENTER_Y,
  PLAYER_COUNT,
  PLAYER_RADIUS,
  SHOT_MAX_RISE,
  SHOT_SPEED,
  STAMINA_MAX,
  STAMINA_REGEN,
  STAMINA_SPRINT_DRAIN,
  THROUGH_BALL_SPEED,
} from './config.js';
import { InputState } from './input.js';
import { SoundBank } from './audio.js';
import { chooseThroughBallReceiver, leadPointFor } from './tactics.js';
import {
  clearBallTrail,
  makeBallTrail,
  makeConfetti,
  pushBallTrailPoint,
  updateConfetti,
} from './effects.js';
import { updateCelebrationRunners } from './celebration.js';
import {
  attackGoalCentre,
  choosePassReceiver,
  kickoffTakerPosition,
  playerTopSpeed,
  updateGoalkeeper,
  updateOpponentCarrier,
  updateOpponentOffBall,
  updateTeammate,
} from './ai.js';
import {
  circleOverlap,
  directionTo,
  distanceBetween,
  dribbleBallPosition,
  goalGeometry,
  kickBall,
  movePlayer,
  rollBall,
  separatePlayers,
  tryTrapBall,
} from './physics.js';
import { drawFrame } from './render.js';

// A probe for automated checks: true once the first frame has drawn, and a
// message if anything throws while the game runs.
window.__gameReady = false;
window.__gameError = null;
window.addEventListener('error', (event) => {
  window.__gameError = String(event.message || event.error || 'unknown error');
});

const canvas = document.getElementById('game');
canvas.width = CANVAS_WIDTH;
canvas.height = CANVAS_HEIGHT;
const ctx = canvas.getContext('2d');

const input = new InputState(canvas);
const sounds = new SoundBank();

// --- State ------------------------------------------------------------------

function makePlayer(team, slot) {
  const spot = FORMATION[slot];
  const homeX = team.attackDirection === 1
    ? PITCH.x + spot.x * PITCH.width
    : PITCH.x + PITCH.width - spot.x * PITCH.width;
  const homeY = PITCH.y + spot.y * PITCH.height;
  return {
    team,
    slot,
    number: slot === 0 ? 1 : slot + 5,
    x: homeX,
    y: homeY,
    vx: 0,
    vy: 0,
    facing: { x: team.attackDirection, y: 0 },
    stamina: STAMINA_MAX,
    skinTone: team.skinTones[slot],
    stealCooldown: 0,
    pressTime: 0, // how long this player has stayed on the ball carrier
  };
}

function makeState() {
  const players = [];
  for (let slot = 0; slot < PLAYER_COUNT; slot++) players.push(makePlayer(HOME_TEAM, slot));
  for (let slot = 0; slot < PLAYER_COUNT; slot++) players.push(makePlayer(AWAY_TEAM, slot));
  return {
    phase: 'title', // title | countdown | play | goal | paused | fulltime
    teams: { home: HOME_TEAM, away: AWAY_TEAM },
    players,
    ball: { x: PITCH_CENTER_X, y: PITCH_CENTER_Y, z: 0, vx: 0, vy: 0, vz: 0, owner: null, spin: 0 },
    score: { home: 0, away: 0 },
    elapsed: 0,
    controlledPlayer: players[3],
    countdownTimer: 0,
    countdownText: '',
    goalTimer: 0,
    lastScorer: null,
    stats: { shotsHome: 0, shotsAway: 0 },
    idleCarrierTime: 0, // how long the controlled carrier has stood still
    keeperHoldTime: 0, // how long a goalkeeper has held the ball
    possessionShield: 0, // seconds after a kick-off or a possession change
    // during which nobody can steal — the new carrier gets a touch first
    lastKicker: null, // who kicked the ball last, and how long they must
    kickCooldown: 0, // let it travel: a passer who could trap their own
    // pass at their feet would cancel every pass before it left them
    kickGrace: 0, // For the first 0.06s after a kick, opponents cannot
    // touch the ball at all: the kicker's body shields the first touch of
    // the pass, so a defender draped over the carrier cannot smother every
    // forward pass at the carrier's feet. The counter to a press is the
    // pass; the counter to dawdling is the tackle — not both at once.
    frozen: false, // screenshot scenes freeze the action
    time: 0, // render clock (frozen scenes hold it still)
    passTarget: null, // the pass the controlled carrier would play now:
    // { receiver, through, point } — drawn as a hint, never a promise
    throughTarget: null, // a through ball in flight: { receiver, point }
    ballTrail: makeBallTrail(), // fading spots behind a flying ball
    confetti: [], // goal celebration flakes, made when a goal goes in
    shake: 0, // camera shake left over from the last big moment
  };
}

const state = makeState();

// A read-only handle for automated play-testing: the page's own checks use
// it to confirm the game starts, runs and ends. It changes nothing.
window.__sunsetStrikers = {
  getPhase: () => state.phase,
  getScore: () => ({ ...state.score }),
  getElapsed: () => state.elapsed,
  getBall: () => ({
    x: Math.round(state.ball.x),
    y: Math.round(state.ball.y),
    owner: state.ball.owner ? state.ball.owner.team.shortName : null,
  }),
  getControlled: () => state.controlledPlayer.number,
  getKeeperHoldTime: () => Math.round(state.keeperHoldTime * 100) / 100,
  getStats: () => ({ ...state.stats }),
  getBallOwnerSlot: () => (state.ball.owner ? state.ball.owner.slot : null),
  getPlayers: () => state.players.map((p) => ({
    team: p.team.shortName,
    slot: p.slot,
    x: Math.round(p.x),
    y: Math.round(p.y),
  })),
};

// --- Kick-off and goals -------------------------------------------------------

// Line both teams up and give the named team the ball at the centre spot.
function resetForKickoff(kickingOffTeam) {
  for (const player of state.players) {
    const spots = KICKOFF_SPOTS[player.slot];
    const spotX = player.team.attackDirection === 1
      ? PITCH.x + spots.x * PITCH.width
      : PITCH.x + PITCH.width - spots.x * PITCH.width;
    const spotY = PITCH.y + spots.y * PITCH.height;
    player.x = spotX;
    player.y = spotY;
    player.vx = 0;
    player.vy = 0;
    player.facing = { x: player.team.attackDirection, y: 0 };
  }
  const taker = state.players.find(
    (player) => player.team === kickingOffTeam && player.slot === 3,
  );
  const takerSpot = kickoffTakerPosition(kickingOffTeam);
  taker.x = takerSpot.x;
  taker.y = takerSpot.y;
  state.ball.x = PITCH_CENTER_X;
  state.ball.y = PITCH_CENTER_Y;
  state.ball.z = 0;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  state.ball.owner = taker;
  state.ball.spin = 0;
  state.possessionShield = 1.2; // let the kick-off taker settle before the press
  state.passTarget = null;
  state.throughTarget = null;
  state.confetti = [];
  state.shake = 0;
  state.lastKicker = null;
  state.kickCooldown = 0;
  state.kickGrace = 0;
  clearBallTrail(state.ballTrail);
  if (kickingOffTeam === HOME_TEAM) state.controlledPlayer = taker;
}

function startCountdown(text, seconds = 1.1) {
  state.phase = 'countdown';
  state.countdownText = text;
  state.countdownTimer = seconds;
}

// Every kick in the game goes through here: the ball is kicked, and the
// kicker is barred from trapping it for half a second, so a pass travels
// to its receiver instead of being cancelled at the passer's own feet.
function kickFrom(kicker, fromX, fromY, direction, speed, lift = 0) {
  kickBall(state.ball, fromX, fromY, direction, speed, lift);
  state.lastKicker = kicker;
  state.kickCooldown = 0.5;
  state.kickGrace = 0.09;
}

// A goal has been scored in the goal the ball entered ('left' or 'right'):
// the team attacking that goal scores, the crowd roars, then kick-off again.
function onGoal(goalSide) {
  const scoringTeam = goalSide === 'right' ? HOME_TEAM : AWAY_TEAM;
  if (scoringTeam === HOME_TEAM) state.score.home += 1;
  else state.score.away += 1;
  state.lastScorer = scoringTeam === HOME_TEAM ? 'home' : 'away';
  state.phase = 'goal';
  state.goalTimer = 2.6;
  state.ball.vx *= 0.1;
  state.ball.vy *= 0.1;
  state.confetti = makeConfetti(170, CANVAS_WIDTH, CANVAS_HEIGHT);
  state.shake = 7; // the camera jolts as the net ripples
  sounds.playGoalCheer();
  sounds.playWhistle([0.35, 0.35]);
}

// --- Passing and shooting -----------------------------------------------------

// Pass from the carrier towards a direction: the best-placed teammate along
// that line receives it, and the ball is kicked at the receiver — never
// blindly forward into the defender standing in the lane. With nobody
// ahead, the nearest teammate gets a safe back-pass instead of the move dying.
// A through ball (through = true) is driven harder into the space ahead of
// the runner, so they meet it at full tilt instead of waiting for it.
function passBall(carrier, aimDirection, through = false) {
  const mates = state.players.filter((player) => player.team === carrier.team);
  if (through) {
    const runner = chooseThroughBallReceiver(carrier, mates, aimDirection);
    if (runner) {
      const point = leadPointFor(runner, carrier);
      const aim = directionTo(carrier.x, carrier.y, point.x, point.y);
      kickFrom(carrier, carrier.x, carrier.y, aim, THROUGH_BALL_SPEED, 0);
      state.throughTarget = { receiver: runner, point };
      sounds.playPass();
      if (carrier === state.controlledPlayer) state.controlledPlayer = runner;
      return;
    }
    // Nobody is running: a through ball with no runner falls back to a
    // pass to feet instead of dying at the carrier's boots.
  }
  let receiver = choosePassReceiver(carrier, mates, aimDirection);
  if (!receiver) {
    receiver = mates
      .filter((mate) => mate !== carrier)
      .sort((a, b) => distanceBetween(a, carrier) - distanceBetween(b, carrier))[0];
    if (!receiver) return;
  }
  const aim = directionTo(carrier.x, carrier.y, receiver.x, receiver.y);
  kickFrom(carrier, carrier.x, carrier.y, aim, PASS_SPEED, 0);
  sounds.playPass();
  if (carrier === state.controlledPlayer) {
    // Control follows the pass, as in a real team move.
    state.controlledPlayer = receiver;
  }
}

// Shoot at the opponent's goal: aim at the mouth's centre, nudged by the
// shooter's movement direction so shots can pick a corner.
function shootBall(shooter, aimPoint = null) {
  const goal = attackGoalCentre(shooter.team);
  const target = aimPoint || {
    x: goal.x,
    y: goal.y + (shooter.facing.y * 40) + (Math.random() * 30 - 15),
  };
  const direction = directionTo(shooter.x, shooter.y, target.x, target.y);
  const lift = 20 + Math.random() * (SHOT_MAX_RISE - 20);
  kickFrom(shooter, shooter.x, shooter.y, direction, SHOT_SPEED, lift);
  if (shooter.team === HOME_TEAM) state.stats.shotsHome += 1;
  else state.stats.shotsAway += 1;
  sounds.playKick(1);
}

// The nearest outfield teammate to the ball becomes the controlled player
// — never the player already controlled, or the switch would change nothing.
function switchToNearestTeammate() {
  const mates = state.players.filter(
    (player) => player.team === HOME_TEAM && player.slot !== 0 && player !== state.controlledPlayer,
  );
  mates.sort((a, b) => distanceBetween(a, state.ball) - distanceBetween(b, state.ball));
  if (mates[0]) state.controlledPlayer = mates[0];
  sounds.playClick();
}

// --- The controlled player ----------------------------------------------------

function updateControlledPlayer(dt) {
  const player = state.controlledPlayer;
  const ball = state.ball;
  const hasBall = ball.owner === player;

  // Movement.
  const move = input.moveDirection();
  const sprinting = input.isSprinting() && player.stamina > 1;
  if (move) {
    const speed = playerTopSpeed(player, sprinting) * (hasBall ? 0.88 : 1);
    player.vx = move.x * speed;
    player.vy = move.y * speed;
    player.facing = move;
  } else {
    player.vx = 0;
    player.vy = 0;
  }
  if (sprinting && move) player.stamina = Math.max(0, player.stamina - STAMINA_SPRINT_DRAIN * dt);
  else player.stamina = Math.min(STAMINA_MAX, player.stamina + STAMINA_REGEN * dt);

  // Keyboard pass / shoot. Holding Shift while passing plays a through
  // ball into the runner's path instead of a pass to feet.
  if (hasBall) {
    if (input.wasAnyPressed(['k', 'x'])) {
      const aim = move || player.facing;
      passBall(player, aim, input.isSprinting());
      state.idleCarrierTime = 0;
    } else if (input.wasAnyPressed([' ', 'j'])) {
      shootBall(player);
      state.idleCarrierTime = 0;
    } else if (!move) {
      // A carrier left standing still shares the ball after a moment,
      // so the game never stalls on an idle player.
      state.idleCarrierTime += dt;
      if (state.idleCarrierTime > 2.5) {
        state.idleCarrierTime = 0;
        const goal = attackGoalCentre(player.team);
        passBall(player, directionTo(player.x, player.y, goal.x, goal.y));
      }
    } else {
      state.idleCarrierTime = 0;
    }
  } else {
    state.idleCarrierTime = 0;
  }
  // Switch player.
  if (input.wasAnyPressed(['tab', 'q'])) switchToNearestTeammate();

  // Mouse: a click near the opponent's goal shoots, any other click passes
  // towards the clicked spot.
  const click = input.takeMouseClick();
  if (click && hasBall) {
    const goal = attackGoalCentre(player.team);
    if (distanceBetween(click, goal) < 280) shootBall(player, click);
    else passBall(player, directionTo(player.x, player.y, click.x, click.y));
  }
}

// --- Possession and tackles -----------------------------------------------------

function updatePossession(dt) {
  const ball = state.ball;
  // The carrier dribbles: the ball rides just ahead of their feet.
  if (ball.owner) {
    const spot = dribbleBallPosition(ball.owner);
    ball.x = spot.x;
    ball.y = spot.y;
    ball.spin += dt * 6;
    // An opponent close enough to the carrier can steal — but only after
    // staying on the carrier for a beat, so the carrier can pass first.
    // Pressing time decays rather than resetting when contact breaks, so
    // a carrier who bulldozes through a tackle still gets caught.
    // The possession shield blocks steals outright right after a kick-off
    // or a change of possession.
    for (const foe of state.players) {
      if (state.possessionShield > 0) {
        foe.pressTime = 0;
        continue;
      }
      if (foe.team === ball.owner.team || foe.stealCooldown > 0) {
        foe.pressTime = Math.max(0, foe.pressTime - dt * 2);
        continue;
      }
      const reach = circleOverlap(foe, ball, PLAYER_RADIUS + 6, BALL_RADIUS + 4);
      if (!reach) {
        foe.pressTime = Math.max(0, foe.pressTime - dt * 2);
        continue;
      }
      foe.pressTime += dt;
      if (foe.pressTime > 0.7) {
        ball.owner = foe;
        foe.stealCooldown = 0.6;
        foe.pressTime = 0;
        state.possessionShield = 0.4;
        if (foe.team === HOME_TEAM) state.controlledPlayer = foe;
        sounds.playBounce();
        break;
      }
    }
    return;
  }
  // A loose ball: the first player to reach it traps it, if it is slow
  // enough to control — a pass arrives gentle enough to trap, a shot does
  // not; a fast ball deflects off them instead. The player who just kicked
  // it cannot trap it until the cooldown clears, or every pass would be
  // cancelled at the passer's own feet.
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  for (const player of state.players) {
    if (player === state.lastKicker && state.kickCooldown > 0) continue;
    // During the kick grace, opponents cannot touch the ball at all.
    if (state.kickGrace > 0 && state.lastKicker && player.team !== state.lastKicker.team) continue;
    if (ballSpeed < 560 && tryTrapBall(player, ball)) {
      state.possessionShield = 0.4;
      if (player.team === HOME_TEAM && player.slot !== 0) state.controlledPlayer = player;
      sounds.playBounce();
      return;
    }
    if (ballSpeed >= 560 && (ball.z || 0) <= 18) {
      const hit = circleOverlap(player, ball, PLAYER_RADIUS, BALL_RADIUS);
      if (hit) {
        if (player.slot === 0) {
          // A goalkeeper claims a shot: they catch it clean, so there is
          // no goalmouth rebound for the forwards to keep shooting at.
          ball.owner = player;
          ball.vx = 0;
          ball.vy = 0;
          ball.vz = 0;
          ball.z = 0;
          ball.x = player.x + player.facing.x * (PLAYER_RADIUS + BALL_RADIUS);
          ball.y = player.y + player.facing.y * (PLAYER_RADIUS + BALL_RADIUS);
          state.possessionShield = 0.4;
          sounds.playBounce();
          return;
        }
        ball.vx = hit.dx * 260;
        ball.vy = hit.dy * 260;
        sounds.playBounce();
        return;
      }
    }
  }
}

// --- The update step ------------------------------------------------------------

function updatePlay(dt) {
  const ball = state.ball;
  state.elapsed += dt;
  state.possessionShield = Math.max(0, state.possessionShield - dt);
  state.kickCooldown = Math.max(0, state.kickCooldown - dt);
  state.kickGrace = Math.max(0, state.kickGrace - dt);

  updateControlledPlayer(dt);

  // The pass hint: while the controlled carrier has the ball, show who the
  // next pass would reach — a through ball's runner and the space ahead of
  // them when Shift is held. The hint is drawn, never forced: the pass
  // itself still picks the receiver when the key is pressed.
  const carrier = state.controlledPlayer;
  if (ball.owner === carrier) {
    const aim = input.moveDirection() || carrier.facing;
    const mates = state.players.filter((player) => player.team === carrier.team);
    if (input.isSprinting()) {
      const runner = chooseThroughBallReceiver(carrier, mates, aim);
      state.passTarget = runner
        ? { receiver: runner, through: true, point: leadPointFor(runner, carrier) }
        : null;
    } else {
      const receiver = choosePassReceiver(carrier, mates, aim);
      state.passTarget = receiver ? { receiver, through: false, point: null } : null;
    }
  } else {
    state.passTarget = null;
  }

  for (const player of state.players) {
    if (player === state.controlledPlayer) continue;
    // A through ball in flight: its runner sprints onto the space ahead,
    // not toward the ball's current spot.
    if (state.throughTarget && player === state.throughTarget.receiver && !ball.owner) {
      const target = state.throughTarget.point;
      const direction = directionTo(player.x, player.y, target.x, target.y);
      const speed = playerTopSpeed(player, true);
      player.vx = direction.x * speed;
      player.vy = direction.y * speed;
      player.facing = direction;
    } else if (player.slot === 0) {
      updateGoalkeeper(player, ball, state.players.filter((p) => p.team !== player.team), dt);
    } else if (player.team === HOME_TEAM) {
      const decision = updateTeammate(player, state.players.filter((p) => p.team === HOME_TEAM), state.players.filter((p) => p.team === AWAY_TEAM), ball, state.controlledPlayer, dt, state.kickCooldown > 0 ? state.lastKicker : null);
      if (decision && decision.action === 'pass') {
        passBall(player, directionTo(player.x, player.y, attackGoalCentre(player.team).x, attackGoalCentre(player.team).y));
      }
    } else if (ball.owner === player) {
      const decision = updateOpponentCarrier(player, state.players.filter((p) => p.team === AWAY_TEAM), state.players.filter((p) => p.team === HOME_TEAM), ball, dt);
      if (decision.action === 'shoot') {
        // Aim at the mouth with a spread; about one shot in eight misses wide.
        const goal = attackGoalCentre(player.team);
        const missesWide = Math.random() < 0.12;
        const spread = missesWide
          ? (Math.random() < 0.5 ? -1 : 1) * (GOAL_MOUTH / 2 + 24 + Math.random() * 44)
          : (Math.random() * 2 - 1) * (GOAL_MOUTH / 2 - 16);
        shootBall(player, { x: goal.x, y: goal.y + spread });
      } else if (decision.action === 'pass' && decision.receiver) {
        if (decision.through) {
          const point = leadPointFor(decision.receiver, player);
          const aim = directionTo(player.x, player.y, point.x, point.y);
          kickFrom(player, player.x, player.y, aim, THROUGH_BALL_SPEED, 0);
          state.throughTarget = { receiver: decision.receiver, point };
        } else {
          const aim = directionTo(player.x, player.y, decision.receiver.x, decision.receiver.y);
          kickFrom(player, player.x, player.y, aim, PASS_SPEED, 0);
        }
        sounds.playPass();
      }
    } else {
      updateOpponentOffBall(player, state.players.filter((p) => p.team === AWAY_TEAM), state.players.filter((p) => p.team === HOME_TEAM), ball, dt);
    }
    // Stamina: AI sprinting drains it, holding shape refills it.
    const sprinting = Math.hypot(player.vx, player.vy) > 260;
    player.stamina = sprinting
      ? Math.max(0, player.stamina - STAMINA_SPRINT_DRAIN * dt)
      : Math.min(STAMINA_MAX, player.stamina + STAMINA_REGEN * dt);
    player.stealCooldown = Math.max(0, player.stealCooldown - dt);
  }

  movePlayer(state.controlledPlayer, dt);
  for (const player of state.players) {
    if (player !== state.controlledPlayer) movePlayer(player, dt);
  }
  for (let i = 0; i < state.players.length; i++) {
    for (let j = i + 1; j < state.players.length; j++) {
      separatePlayers(state.players[i], state.players[j]);
    }
  }

  updatePossession(dt);
  if (ball.owner) state.throughTarget = null; // someone trapped the ball
  if (!ball.owner) {
    const goalSide = rollBall(ball, dt);
    if (goalSide) onGoal(goalSide);
    // A fast loose ball leaves a fading trail; a slow one or a dribble
    // does not.
    if (Math.hypot(ball.vx, ball.vy) > 300) pushBallTrailPoint(state.ballTrail, ball.x, ball.y);
    else if (state.ballTrail.length > 0) state.ballTrail.shift();
  } else {
    clearBallTrail(state.ballTrail);
  }

  // A goalkeeper who claims the ball clears it upfield instead of
  // dribbling along their own line — no keeper ever walks in an own goal.
  // The clearance is hit high toward the furthest midfielder, so it sails
  // over the presser and lands in the middle of the pitch.
  if (ball.owner && ball.owner.slot === 0) {
    state.keeperHoldTime += dt;
    if (state.keeperHoldTime > 0.5) {
      state.keeperHoldTime = 0;
      const keeper = ball.owner;
      const mates = state.players.filter((p) => p.team === keeper.team && p !== keeper);
      const target = mates.sort((a, b) => (b.x - a.x) * keeper.team.direction)[0];
      const aim = target
        ? directionTo(keeper.x, keeper.y, target.x, target.y)
        : directionTo(keeper.x, keeper.y, attackGoalCentre(keeper.team).x, attackGoalCentre(keeper.team).y);
      kickFrom(keeper, keeper.x, keeper.y, aim, 450, 120);
      sounds.playKick(0.8);
    }
  } else {
    state.keeperHoldTime = 0;
  }

  if (state.elapsed >= MATCH_SECONDS) {
    state.elapsed = MATCH_SECONDS;
    state.phase = 'fulltime';
    state.ball.owner = null;
    state.ball.vx = 0;
    state.ball.vy = 0;
    sounds.playWhistle([0.9]);
  }
}

// --- Screenshot scenes -----------------------------------------------------------
// ?scene=kickoff|attack|goal|fulltime poses the game and freezes it, so a
// screenshot always shows the same moment. Optional &score=1-0 and
// &time=87:32 set the scoreboard and clock.

function parseScore(text) {
  const match = /^(\d+)-(\d+)$/.exec(text || '');
  if (!match) return null;
  return { home: Number(match[1]), away: Number(match[2]) };
}

function parseTime(text) {
  const match = /^(\d+):(\d\d)$/.exec(text || '');
  if (!match) return null;
  return Number(match[1]) + Number(match[2]) / 60;
}

function applyScene() {
  const params = new URLSearchParams(window.location.search);
  const scene = params.get('scene');
  if (!scene) return;
  const score = parseScore(params.get('score'));
  if (score) state.score = score;
  const time = parseTime(params.get('time'));
  if (time !== null) state.elapsed = time;
  state.frozen = true;
  state.time = 1.6; // a fixed render clock, so the crowd never changes pose

  if (scene === 'kickoff') {
    state.score = { home: 0, away: 0 };
    state.elapsed = 0;
    resetForKickoff(HOME_TEAM);
    state.phase = 'countdown';
    state.countdownText = 'KICK OFF';
  } else if (scene === 'attack') {
    // A through ball in flight: the number 9 has just split the defence
    // and the winger is sprinting onto the space ahead of them, the pass
    // hint showing the run; the keeper is set and two defenders are beaten.
    resetForKickoff(HOME_TEAM);
    state.phase = 'play';
    if (!params.get('score')) state.score = { home: 1, away: 0 };
    if (!params.get('time')) state.elapsed = 34.2;
    const striker = state.players.find((p) => p.team === HOME_TEAM && p.slot === 4);
    striker.x = PITCH.x + PITCH.width - 380;
    striker.y = PITCH_CENTER_Y - 56;
    striker.facing = { x: 1, y: 0.2 };
    const winger = state.players.find((p) => p.team === HOME_TEAM && p.slot === 3);
    winger.x = PITCH.x + PITCH.width - 250;
    winger.y = PITCH_CENTER_Y + 120;
    winger.facing = { x: 1, y: -0.3 };
    state.controlledPlayer = winger;
    const leadPoint = leadPointFor(winger, striker);
    state.passTarget = { receiver: winger, through: true, point: leadPoint };
    state.throughTarget = { receiver: winger, point: leadPoint };
    state.ball.owner = null;
    state.ball.x = (striker.x + leadPoint.x) / 2;
    state.ball.y = (striker.y + leadPoint.y) / 2;
    const ballAim = directionTo(state.ball.x, state.ball.y, leadPoint.x, leadPoint.y);
    state.ball.vx = ballAim.x * 620;
    state.ball.vy = ballAim.y * 620;
    state.ballTrail = [
      { x: striker.x + 30, y: striker.y + 8 },
      { x: striker.x + 60, y: striker.y + 18 },
      { x: striker.x + 90, y: striker.y + 28 },
      { x: striker.x + 120, y: striker.y + 38 },
      { x: state.ball.x - 20, y: state.ball.y - 8 },
    ];
    const keeper = state.players.find((p) => p.team === AWAY_TEAM && p.slot === 0);
    keeper.x = PITCH.x + PITCH.width - PLAYER_RADIUS - 10;
    keeper.y = PITCH_CENTER_Y + 24;
    const defender = state.players.find((p) => p.team === AWAY_TEAM && p.slot === 1);
    defender.x = striker.x + 50;
    defender.y = striker.y - 60;
    const defender2 = state.players.find((p) => p.team === AWAY_TEAM && p.slot === 2);
    defender2.x = striker.x + 90;
    defender2.y = striker.y + 80;
  } else if (scene === 'goal') {
    // The ball is in the net, the scorer wheels away, the crowd is up,
    // confetti is falling and the teammates are running in to mob them.
    resetForKickoff(HOME_TEAM);
    state.phase = 'goal';
    state.lastScorer = 'home';
    state.goalTimer = 2.6;
    if (!params.get('score')) state.score = { home: 2, away: 0 };
    if (!params.get('time')) state.elapsed = 67.75;
    state.ball.owner = null;
    state.ball.x = PITCH.x + PITCH.width + GOAL_DEPTH - BALL_RADIUS - 2;
    state.ball.y = PITCH_CENTER_Y - 20;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.confetti = makeConfetti(170, CANVAS_WIDTH, CANVAS_HEIGHT);
    // Let the confetti fall for a fixed 1.2 s so the frozen frame shows it
    // over the pitch, not still above the stands.
    for (let i = 0; i < 72; i++) updateConfetti(state.confetti, 1 / 60, 1.6 + i / 60);
    state.shake = 0;
    const scorer = state.players.find((p) => p.team === HOME_TEAM && p.slot === 4);
    scorer.x = PITCH.x + PITCH.width - 190;
    scorer.y = PITCH_CENTER_Y - 120;
    scorer.facing = { x: -1, y: -0.4 };
    state.controlledPlayer = scorer;
    const winger = state.players.find((p) => p.team === HOME_TEAM && p.slot === 3);
    winger.x = scorer.x - 90;
    winger.y = scorer.y + 80;
    const midfielder = state.players.find((p) => p.team === HOME_TEAM && p.slot === 2);
    midfielder.x = scorer.x - 150;
    midfielder.y = scorer.y - 40;
    const keeper = state.players.find((p) => p.team === AWAY_TEAM && p.slot === 0);
    keeper.x = PITCH.x + PITCH.width - PLAYER_RADIUS - 8;
    keeper.y = PITCH_CENTER_Y + 60;
    void goalGeometry;
  } else if (scene === 'fulltime') {
    resetForKickoff(HOME_TEAM);
    state.phase = 'fulltime';
    state.elapsed = MATCH_SECONDS;
    if (!params.get('score')) state.score = { home: 2, away: 1 };
    state.stats = { shotsHome: 6, shotsAway: 4 };
    state.ball.owner = null;
    state.ball.x = PITCH_CENTER_X;
    state.ball.y = PITCH_CENTER_Y;
  }
}

// --- The main loop ----------------------------------------------------------------

let lastTimestamp = 0;

function frame(timestamp) {
  try {
    const dt = Math.min(1 / 30, Math.max(0, (timestamp - lastTimestamp) / 1000 || 0));
    lastTimestamp = timestamp;
    if (!state.frozen) state.time += dt;

    // A frozen screenshot scene never updates: it only draws its posed frame.
    if (!state.frozen) {
      if (input.wasAnyPressed(['m'])) sounds.toggleMute();

      if (state.phase === 'title') {
        if (input.wasAnyPressed(['enter', ' ']) || input.takeMouseClick()) {
          sounds.unlock();
          sounds.playWhistle([0.3]);
          resetForKickoff(HOME_TEAM);
          startCountdown('KICK OFF');
        }
      } else if (state.phase === 'countdown') {
        state.countdownTimer -= dt;
        if (state.countdownTimer <= 0) state.phase = 'play';
      } else if (state.phase === 'play') {
        if (input.wasPressed('p')) {
          state.phase = 'paused';
          input.clearPressed();
        } else {
          updatePlay(dt);
        }
      } else if (state.phase === 'goal') {
        state.goalTimer -= dt;
        // The celebration plays out while the banner is up: confetti falls,
        // the scorers mob each other, and the camera settles.
        updateConfetti(state.confetti, dt, state.time);
        updateCelebrationRunners(state, dt);
        const scoringTeam = state.lastScorer === 'home' ? HOME_TEAM : AWAY_TEAM;
        for (const player of state.players) {
          // Only the scorers move during the celebration; everyone else
          // stands still instead of sliding on a stale velocity.
          if (player.team !== scoringTeam || player.slot === 0) {
            player.vx = 0;
            player.vy = 0;
          }
          movePlayer(player, dt);
        }
        state.shake = Math.max(0, state.shake - dt * 14);
        if (state.goalTimer <= 0) {
          const concedingTeam = state.lastScorer === 'home' ? AWAY_TEAM : HOME_TEAM;
          resetForKickoff(concedingTeam);
          startCountdown('KICK OFF');
        }
      } else if (state.phase === 'paused') {
        if (input.wasPressed('p')) state.phase = 'play';
      } else if (state.phase === 'fulltime') {
        if (input.wasAnyPressed(['r']) || input.takeMouseClick()) {
          sounds.unlock();
          state.score = { home: 0, away: 0 };
          state.elapsed = 0;
          state.stats = { shotsHome: 0, shotsAway: 0 };
          resetForKickoff(HOME_TEAM);
          startCountdown('KICK OFF');
        }
      }
    }

    drawFrame(ctx, state, state.time);
    window.__gameReady = true;
  } catch (error) {
    window.__gameError = String((error && error.message) || error);
  }
  requestAnimationFrame(frame);
}

applyScene();
requestAnimationFrame(frame);
