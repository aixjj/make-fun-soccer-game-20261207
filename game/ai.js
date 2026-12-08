// Sunset Strikers — ai.js
// How the nine players nobody controls behave: teammates hold a shape and
// support the attack, opponents press the ball and shoot when they can, and
// both goalkeepers guard their line. Every decision here is a small,
// readable rule — no learned model, no copied behaviour tree.

import {
  FORMATION,
  GOAL_MOUTH,
  PITCH,
  PITCH_CENTER_X,
  PITCH_CENTER_Y,
  PLAYER_RADIUS,
  SPRINT_SPEED,
  STAMINA_LOW_SPEED,
  WALK_SPEED,
} from './config.js';
import { directionTo, distanceBetween } from './physics.js';
import { chooseThroughBallReceiver, cutLaneTarget, planForwardRun } from './tactics.js';

// A player's top speed, slower when their stamina is spent.
export function playerTopSpeed(player, sprinting) {
  const base = sprinting ? SPRINT_SPEED : WALK_SPEED;
  return player.stamina < 25 ? base * STAMINA_LOW_SPEED : base;
}

// Steer a player towards a target point, up to their top speed.
export function steerPlayerTowards(player, targetX, targetY, sprinting, dt) {
  const direction = directionTo(player.x, player.y, targetX, targetY);
  const distance = distanceBetween(player, { x: targetX, y: targetY });
  if (distance < 4) {
    player.vx = 0;
    player.vy = 0;
    return;
  }
  const speed = playerTopSpeed(player, sprinting);
  player.vx = direction.x * speed;
  player.vy = direction.y * speed;
  player.facing = direction;
}

// Where a player stands in their team's shape: their formation spot, shifted
// towards the ball so the whole team leans into the play.
export function formationTarget(player, ball, team) {
  const spot = FORMATION[player.slot];
  const homeX = team.attackDirection === 1
    ? PITCH.x + spot.x * PITCH.width
    : PITCH.x + PITCH.width - spot.x * PITCH.width;
  const homeY = PITCH.y + spot.y * PITCH.height;
  const lean = 0.22;
  return {
    x: homeX + (ball.x - homeX) * lean,
    y: homeY + (ball.y - homeY) * lean,
  };
}

// The goal a team attacks: the mouth's centre, on the far touchline.
export function attackGoalCentre(team) {
  const x = team.attackDirection === 1 ? PITCH.x + PITCH.width : PITCH.x;
  return { x, y: PITCH_CENTER_Y };
}

// Pick the teammate best placed to receive a pass from the passer in the
// given direction: the one furthest along that direction, nearest the line.
export function choosePassReceiver(passer, teammates, aimDirection) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of teammates) {
    if (mate === passer) continue;
    const dx = mate.x - passer.x;
    const dy = mate.y - passer.y;
    const along = dx * aimDirection.x + dy * aimDirection.y;
    if (along < 30) continue; // must be ahead of the passer, not behind
    const across = Math.abs(dx * aimDirection.y - dy * aimDirection.x);
    const score = along - across * 1.6;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

// --- Goalkeepers -----------------------------------------------------------

// Where a presser stands to tackle: close enough to the ball to win it,
// but a body-width from the carrier, so they challenge the ball instead
// of shoving the carrier backwards — and 35° off the ball line toward the
// goal, so they do not stand exactly on the pass the carrier is about to
// play. A presser on the lane would smother every forward pass at the
// carrier's feet; offset, they still win the ball if the carrier dawdles.
export function pressContactPoint(carrier, ball) {
  const direction = directionTo(carrier.x, carrier.y, ball.x, ball.y);
  const goal = attackGoalCentre(carrier.team);
  const toGoal = directionTo(carrier.x, carrier.y, goal.x, goal.y);
  const side = Math.sign(direction.x * toGoal.y - direction.y * toGoal.x) || 1;
  const angle = Math.atan2(direction.y, direction.x) + side * 0.61;
  return {
    x: carrier.x + Math.cos(angle) * 40,
    y: carrier.y + Math.sin(angle) * 40,
  };
}

// Where a presser stands: goal-side of the carrier, close enough to force
// a pass but not on top of the ball — a jockey, not a magnet. They stand
// shoulder-to-shoulder with the carrier, 28px off the goal line: close
// enough to win the ball if the carrier dawdles (steal reach is 32px),
// but clear of the pass lane, so a forward pass played past them is not
// smothered at the carrier's feet by a defender who was never beaten.
export function jockeyTarget(carrier) {
  const goal = attackGoalCentre(carrier.team);
  const direction = directionTo(carrier.x, carrier.y, goal.x, goal.y);
  // Perpendicular to the goal line, toward the nearer touchline, so the
  // presser covers the carrier's shoulder instead of the lane.
  const side = carrier.y < PITCH_CENTER_Y ? -1 : 1;
  const perp = { x: -direction.y * side, y: direction.x * side };
  return {
    x: carrier.x + direction.x * 20 + perp.x * 28,
    y: carrier.y + direction.y * 20 + perp.y * 28,
  };
}

// A goalkeeper shuffles along their line, tracking the ball, and rushes out
// to smother a loose ball — but only when nobody else is nearer to it, so
// they never leave an empty goal behind for an opponent to walk into.
export function updateGoalkeeper(keeper, ball, opponents, dt) {
  const guardX = keeper.team.attackDirection === 1
    ? PITCH.x + PLAYER_RADIUS + 14
    : PITCH.x + PITCH.width - PLAYER_RADIUS - 14;
  const ballDistance = distanceBetween(keeper, ball);
  const keeperIsNearest = opponents.every(
    (foe) => distanceBetween(foe, ball) >= ballDistance,
  );
  if (!ball.owner && ballDistance < 90 && keeperIsNearest) {
    steerPlayerTowards(keeper, ball.x, ball.y, true, dt);
    return;
  }
  // A shot is flying at our goal: dive across to cut off its line, faster
  // than a normal sprint — a keeper's dive is a burst.
  const ownGoalX = keeper.team.attackDirection === 1 ? PITCH.x : PITCH.x + PITCH.width;
  const flyingAtUs = !ball.owner
    && Math.hypot(ball.vx, ball.vy) > 300
    && Math.sign(ball.vx) === -keeper.team.attackDirection
    && Math.abs(ball.x - ownGoalX) < 480;
  if (flyingAtUs) {
    const timeToLine = Math.abs((ownGoalX - ball.x) / (ball.vx || 1));
    const interceptY = ball.y + ball.vy * timeToLine;
    steerPlayerTowards(keeper, guardX, interceptY, true, dt);
    const speed = Math.hypot(keeper.vx, keeper.vy);
    if (speed > 0) {
      keeper.vx = (keeper.vx / speed) * 350;
      keeper.vy = (keeper.vy / speed) * 350;
    }
    keeper.x = guardX;
    return;
  }
  const guardY = PITCH_CENTER_Y + (ball.y - PITCH_CENTER_Y) * 0.5;
  const clampedY = Math.max(
    PITCH_CENTER_Y - GOAL_MOUTH / 2 + 10,
    Math.min(PITCH_CENTER_Y + GOAL_MOUTH / 2 - 10, guardY),
  );
  steerPlayerTowards(keeper, guardX, clampedY, false, dt);
  keeper.x = guardX; // keep the keeper on the line while shuffling
}

// --- Outfield AI -----------------------------------------------------------

// A teammate without the ball: the closest one to the ball presses when the
// other team has it; everyone else holds the shape, drifting goal-side.
// justKicked is the player who kicked the ball last, while the cooldown
// runs: they hold their shape and let the pass travel instead of chasing
// their own pass down and cancelling it.
export function updateTeammate(player, teammates, opponents, ball, controlledPlayer, dt, justKicked = null) {
  const ourTeamHasBall = ball.owner && ball.owner.team === player.team;
  const isClosestToBall = teammates
    .filter((mate) => mate.slot !== 0 && mate !== controlledPlayer)
    .every((mate) => distanceBetween(mate, ball) >= distanceBetween(player, ball));
  if (justKicked === player && !ball.owner) {
    const target = formationTarget(player, ball, player.team);
    steerPlayerTowards(player, target.x, target.y, false, dt);
    return;
  }
  if (!ourTeamHasBall && isClosestToBall) {
    if (!ball.owner) {
      // A loose ball: the closest teammate runs in to claim it.
      steerPlayerTowards(player, ball.x, ball.y, true, dt);
      return;
    }
    // One presser jockeys goal-side of the carrier, then steps in to a
    // tackling distance once set — a carrier who stands still loses the
    // ball, one who moves or passes keeps it.
    const target = jockeyTarget(ball.owner);
    if (distanceBetween(player, target) < 80) {
      const contact = pressContactPoint(ball.owner, ball);
      steerPlayerTowards(player, contact.x, contact.y, false, dt);
    } else {
      steerPlayerTowards(player, target.x, target.y, distanceBetween(player, target) > 120, dt);
    }
    return;
  }
  if (ourTeamHasBall && ball.owner === controlledPlayer) {
    // One designated runner darts toward the box to offer a through ball;
    // the rest make a run upfield into space ahead of the ball.
    const designated = teammates
      .filter((mate) => mate.slot !== 0 && mate !== controlledPlayer)
      .sort((a, b) => (b.x - a.x) * player.team.attackDirection)[0];
    if (player === designated) {
      const run = planForwardRun(player, player.team, opponents);
      steerPlayerTowards(player, run.x, run.y, true, dt);
      return;
    }
    const target = formationTarget(player, ball, player.team);
    const push = 90 * player.team.attackDirection;
    steerPlayerTowards(player, target.x + push, target.y, false, dt);
    return;
  }
  if (ourTeamHasBall && ball.owner === player && player !== controlledPlayer) {
    // A teammate with the ball who is pressed moves it on instead of
    // standing still and being tackled; with space they dribble upfield.
    const nearestFoe = opponents
      .filter((foe) => foe.slot !== 0)
      .reduce((closest, foe) => (
        !closest || distanceBetween(foe, player) < distanceBetween(closest, player) ? foe : closest
      ), null);
    if (nearestFoe && distanceBetween(nearestFoe, player) < 70) {
      return { action: 'pass' };
    }
    const goal = attackGoalCentre(player.team);
    steerPlayerTowards(player, goal.x, goal.y, false, dt);
    return { action: 'dribble' };
  }
  const target = formationTarget(player, ball, player.team);
  steerPlayerTowards(player, target.x, target.y, false, dt);
  void opponents;
}

// An opponent with the ball: dribble at the goal, pass when pressed, shoot
// when close enough.
export function updateOpponentCarrier(carrier, teammates, opponents, ball, dt) {
  const goal = attackGoalCentre(carrier.team);
  const distanceToGoal = distanceBetween(carrier, goal);
  carrier.shootCooldown = Math.max(0, (carrier.shootCooldown || 0) - dt);
  const nearestPresser = opponents
    .filter((foe) => foe.slot !== 0)
    .reduce((closest, foe) => (
      !closest || distanceBetween(foe, carrier) < distanceBetween(closest, carrier) ? foe : closest
    ), null);
  const pressed = nearestPresser && distanceBetween(nearestPresser, carrier) < 70;

  if (distanceToGoal < 210 && carrier.shootCooldown <= 0) {
    // One shot per possession: a carrier who has just shot does not shoot
    // again until the cooldown clears, so a saved shot cannot be followed
    // by an instant rebound volley from the same feet.
    carrier.shootCooldown = 2;
    return { action: 'shoot' };
  }
  if (pressed && Math.random() < 0.5) {
    const aim = directionTo(carrier.x, carrier.y, goal.x, goal.y);
    const receiver = choosePassReceiver(carrier, teammates, aim);
    if (receiver) {
      // About a third of the time the pass is a through ball, played into
      // the space ahead of the runner instead of to their feet.
      const through = Math.random() < 0.35
        && chooseThroughBallReceiver(carrier, teammates, aim) === receiver;
      return { action: 'pass', receiver, through };
    }
  }
  // Dribble towards the goal, veering away from the nearest presser.
  let targetX = goal.x;
  let targetY = goal.y;
  if (nearestPresser) {
    const away = directionTo(nearestPresser.x, nearestPresser.y, carrier.x, carrier.y);
    targetX = carrier.x + away.x * 120 + (goal.x - carrier.x) * 0.5;
    targetY = carrier.y + away.y * 120 + (goal.y - carrier.y) * 0.5;
  }
  steerPlayerTowards(carrier, targetX, targetY, true, dt);
  return { action: 'dribble' };
}

// An opponent without the ball: the two nearest press the carrier, the rest
// drop into shape.
export function updateOpponentOffBall(player, teammates, opponents, ball, dt) {
  const ourTeamHasBall = ball.owner && ball.owner.team === player.team;
  const ranked = [...teammates]
    .filter((mate) => mate.slot !== 0)
    .sort((a, b) => distanceBetween(a, ball) - distanceBetween(b, ball));
  // One presser jockeys goal-side of the carrier, then steps in once set;
  // a loose ball is chased down by the closest player. The rest hold shape.
  if (!ourTeamHasBall && ranked[0] === player) {
    if (!ball.owner) {
      steerPlayerTowards(player, ball.x, ball.y, true, dt);
      return;
    }
    const target = jockeyTarget(ball.owner);
    if (distanceBetween(player, target) < 80) {
      const contact = pressContactPoint(ball.owner, ball);
      steerPlayerTowards(player, contact.x, contact.y, false, dt);
    } else {
      steerPlayerTowards(player, target.x, target.y, distanceBetween(player, target) > 120, dt);
    }
    return;
  }
  // The second-nearest presser cuts the passing lane instead of chasing the
  // ball: they stand between the carrier and the carrier's most likely
  // receiver, so a pass through them has to beat a body, not empty grass.
  if (!ourTeamHasBall && ball.owner && ranked[1] === player) {
    const goal = attackGoalCentre(ball.owner.team);
    const aim = directionTo(ball.owner.x, ball.owner.y, goal.x, goal.y);
    const likelyReceiver = choosePassReceiver(ball.owner, opponents, aim);
    // Only cut the lane to a receiver upfield of the carrier — a back-pass
    // to the keeper is no threat, and chasing it drags the cutter across
    // the carrier's feet, where they smother every kick by accident.
    const upfield = goal.x > ball.owner.x
      ? likelyReceiver && likelyReceiver.x > ball.owner.x
      : likelyReceiver && likelyReceiver.x < ball.owner.x;
    if (upfield) {
      const lane = cutLaneTarget(ball.owner, likelyReceiver);
      // Walk, don't sprint, into the lane: a quick pass beats a cutter who
      // is still getting there, a slow build-up finds them already set.
      steerPlayerTowards(player, lane.x, lane.y, distanceBetween(player, lane) > 160, dt);
      return;
    }
  }
  const target = formationTarget(player, ball, player.team);
  steerPlayerTowards(player, target.x, target.y, false, dt);
  void opponents;
}

// Where the away team's kick-off taker stands, and which way they face.
export function kickoffTakerPosition(team) {
  return {
    x: PITCH_CENTER_X - 26 * team.attackDirection,
    y: PITCH_CENTER_Y,
  };
}
