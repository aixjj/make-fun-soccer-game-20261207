// Sunset Strikers — tactics.js
// The attacking ideas: through balls into space, forward runs into the box,
// and defenders who cut the passing lane instead of chasing the ball.
// This file only computes targets and receivers; it never moves anyone.

import { PITCH, PITCH_CENTER_X, PITCH_CENTER_Y } from './config.js';
import { directionTo, distanceBetween } from './physics.js';

// The point ahead of a runner to play a through ball to: far enough ahead
// that they meet it at full tilt, still inside the pitch.
export function leadPointFor(receiver, passer, lead = 120) {
  const direction = directionTo(passer.x, passer.y, receiver.x, receiver.y);
  const x = Math.max(
    PITCH.x + 24,
    Math.min(PITCH.x + PITCH.width - 24, receiver.x + direction.x * lead),
  );
  const y = Math.max(
    PITCH.y + 24,
    Math.min(PITCH.y + PITCH.height - 24, receiver.y + direction.y * lead),
  );
  return { x, y };
}

// Pick the teammate best placed to receive a through ball in the given
// direction: a runner ahead of the passer, already moving upfield, with
// open grass in front of them. A winger hugging the touchline beats a
// midfielder standing still.
export function chooseThroughBallReceiver(passer, mates, aimDirection) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    if (mate === passer || mate.slot === 0) continue;
    const dx = mate.x - passer.x;
    const dy = mate.y - passer.y;
    const along = dx * aimDirection.x + dy * aimDirection.y;
    if (along < 60) continue; // must be ahead of the passer, not beside them
    const across = Math.abs(dx * aimDirection.y - dy * aimDirection.x);
    const upfield = (mate.x - PITCH_CENTER_X) * mate.team.attackDirection;
    const score = along - across * 1.2 + upfield * 0.35;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

// A forward run: the designated runner darts diagonally toward the edge of
// the box, on the side away from the nearest defender, to offer a through
// ball. The run bends toward the penalty spot, never straight at a defender.
export function planForwardRun(player, team, opponents) {
  const goalX = team.attackDirection === 1 ? PITCH.x + PITCH.width : PITCH.x;
  const boxX = goalX - team.attackDirection * 200;
  let y = PITCH_CENTER_Y + (player.y < PITCH_CENTER_Y ? -120 : 120);
  const nearestFoe = opponents
    .filter((foe) => foe.slot !== 0)
    .reduce((closest, foe) => (
      !closest || distanceBetween(foe, player) < distanceBetween(closest, player) ? foe : closest
    ), null);
  if (nearestFoe && Math.abs(nearestFoe.y - y) < 90) {
    y = PITCH_CENTER_Y - (y - PITCH_CENTER_Y); // switch wings, away from the marker
  }
  return {
    x: boxX,
    y: Math.max(PITCH.y + 40, Math.min(PITCH.y + PITCH.height - 40, y)),
  };
}

// Where a defender stands to cut the passing lane: between the carrier and
// the carrier's most likely receiver, a step toward the receiver, so a
// pass played through them has to beat a body, not empty grass.
export function cutLaneTarget(carrier, likelyReceiver) {
  return {
    x: carrier.x + (likelyReceiver.x - carrier.x) * 0.45,
    y: carrier.y + (likelyReceiver.y - carrier.y) * 0.45,
  };
}
