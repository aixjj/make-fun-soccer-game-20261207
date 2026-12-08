// Sunset Strikers — physics.js
// Movement, collisions and goal detection. This file knows nothing about
// teams, AI or rendering: it moves circles, bounces a ball and answers
// "did the ball cross a goal line?".

import {
  BALL_FRICTION,
  BALL_RADIUS,
  BALL_STOP_SPEED,
  CROSSBAR_HEIGHT,
  GOAL_DEPTH,
  GOAL_MOUTH,
  PITCH,
  PITCH_CENTER_Y,
  PLAYER_RADIUS,
} from './config.js';

// Where the two goals are: a mouth centred on the pitch's middle line and a
// net that sticks out beyond the touchline.
export function goalGeometry() {
  const top = PITCH_CENTER_Y - GOAL_MOUTH / 2;
  const bottom = PITCH_CENTER_Y + GOAL_MOUTH / 2;
  return {
    left: { lineX: PITCH.x, netX: PITCH.x - GOAL_DEPTH, top, bottom },
    right: { lineX: PITCH.x + PITCH.width, netX: PITCH.x + PITCH.width + GOAL_DEPTH, top, bottom },
  };
}

export function clampToPitch(entity, radius) {
  entity.x = Math.max(PITCH.x + radius, Math.min(PITCH.x + PITCH.width - radius, entity.x));
  entity.y = Math.max(PITCH.y + radius, Math.min(PITCH.y + PITCH.height - radius, entity.y));
}

// Move a player by a velocity for dt seconds, then keep them on the pitch.
export function movePlayer(player, dt) {
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  clampToPitch(player, PLAYER_RADIUS);
}

// Roll the ball: friction slows it, the touchlines bounce it back, and the
// goal mouths let it through into the net. Returns 'left', 'right' or null:
// which goal the ball just entered (the team attacking that goal scores).
export function rollBall(ball, dt) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  // Height: a shot rises and falls back to the ground.
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= 260 * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
    }
  }
  const friction = Math.pow(BALL_FRICTION, dt * 60);
  ball.vx *= friction;
  ball.vy *= friction;
  if (Math.hypot(ball.vx, ball.vy) < BALL_STOP_SPEED) {
    ball.vx = 0;
    ball.vy = 0;
  }

  const goals = goalGeometry();
  const inMouth = ball.y > goals.left.top && ball.y < goals.left.bottom;
  const underBar = ball.z < CROSSBAR_HEIGHT;

  // Goal detection first: a ball under the bar, inside the mouth, past the line.
  if (inMouth && underBar) {
    if (ball.x - BALL_RADIUS <= goals.left.lineX && ball.vx < 0) return 'left';
    if (ball.x + BALL_RADIUS >= goals.right.lineX && ball.vx > 0) return 'right';
  }
  // Otherwise the ball bounces off the goal posts and the touchlines.
  if (ball.x - BALL_RADIUS < PITCH.x) {
    if (inMouth && underBar) {
      // Inside the net: let it travel to the back of the net, then stop it.
      if (ball.x - BALL_RADIUS <= goals.left.netX) {
        ball.x = goals.left.netX + BALL_RADIUS;
        ball.vx = Math.abs(ball.vx) * 0.25;
      }
    } else {
      ball.x = PITCH.x + BALL_RADIUS;
      ball.vx = Math.abs(ball.vx) * 0.55;
    }
  }
  if (ball.x + BALL_RADIUS > PITCH.x + PITCH.width) {
    if (inMouth && underBar) {
      if (ball.x + BALL_RADIUS >= goals.right.netX) {
        ball.x = goals.right.netX - BALL_RADIUS;
        ball.vx = -Math.abs(ball.vx) * 0.25;
      }
    } else {
      ball.x = PITCH.x + PITCH.width - BALL_RADIUS;
      ball.vx = -Math.abs(ball.vx) * 0.55;
    }
  }
  if (ball.y - BALL_RADIUS < PITCH.y) {
    ball.y = PITCH.y + BALL_RADIUS;
    ball.vy = Math.abs(ball.vy) * 0.55;
  }
  if (ball.y + BALL_RADIUS > PITCH.y + PITCH.height) {
    ball.y = PITCH.y + PITCH.height - BALL_RADIUS;
    ball.vy = -Math.abs(ball.vy) * 0.55;
  }
  return null;
}

// Two circles overlap by this much, along the line between their centres.
export function circleOverlap(a, b, radiusA, radiusB) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distance = Math.hypot(dx, dy);
  const overlap = radiusA + radiusB - distance;
  if (overlap <= 0 || distance === 0) return null;
  return { dx: dx / distance, dy: dy / distance, overlap };
}

// Push two players apart so they never stand inside each other.
export function separatePlayers(a, b) {
  const hit = circleOverlap(a, b, PLAYER_RADIUS, PLAYER_RADIUS);
  if (!hit) return;
  const push = hit.overlap / 2;
  a.x -= hit.dx * push;
  a.y -= hit.dy * push;
  b.x += hit.dx * push;
  b.y += hit.dy * push;
  clampToPitch(a, PLAYER_RADIUS);
  clampToPitch(b, PLAYER_RADIUS);
}

// A loose ball touching a player sticks to their feet: the player takes
// possession and the ball stops. A ball flying above head height cannot be
// trapped — a high clearance sails over the players under it. Returns true
// when possession changed.
export function tryTrapBall(player, ball) {
  if (ball.owner) return false;
  if ((ball.z || 0) > 18) return false;
  const hit = circleOverlap(player, ball, PLAYER_RADIUS + 2, BALL_RADIUS);
  if (!hit) return false;
  ball.owner = player;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.z = 0;
  return true;
}

// Kick the ball from a player in a direction, at a speed, optionally lifted
// into the air (a shot rises; a pass stays on the ground).
export function kickBall(ball, fromX, fromY, direction, speed, lift = 0) {
  ball.owner = null;
  ball.x = fromX + direction.x * (PLAYER_RADIUS + BALL_RADIUS + 2);
  ball.y = fromY + direction.y * (PLAYER_RADIUS + BALL_RADIUS + 2);
  ball.vx = direction.x * speed;
  ball.vy = direction.y * speed;
  ball.vz = lift;
  // A high clearance (lift > 60) starts above head height so it cannot be
  // trapped or deflected at the kicker's feet; a driven shot stays low.
  ball.z = lift > 60 ? 20 : 0;
}

// The point a player should stand to receive a pass: just ahead of them.
export function dribbleBallPosition(player) {
  return {
    x: player.x + player.facing.x * 20,
    y: player.y + player.facing.y * 20,
  };
}

// Unit vector from one point to another (zero vector when they coincide).
export function directionTo(fromX, fromY, toX, toY) {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const length = Math.hypot(dx, dy);
  if (length === 0) return { x: 1, y: 0 };
  return { x: dx / length, y: dy / length };
}

export function distanceBetween(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
