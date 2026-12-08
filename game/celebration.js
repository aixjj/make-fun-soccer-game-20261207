// Sunset Strikers — celebration.js
// What the scoring team does when a goal goes in: the scorer wheels away
// and the nearest teammates run to them, jumping as they arrive, while the
// beaten goalkeeper stays down. Only positions and a jump height — drawing
// stays in render.js, and the runners are steered with the AI's own
// steering, so a celebration never breaks the shape of the code.

import { PITCH, PITCH_CENTER_Y } from './config.js';
import { distanceBetween } from './physics.js';
import { steerPlayerTowards } from './ai.js';

// How high a player bounces during the celebration: the scorer highest,
// teammates lower the further they are from the scorer, nobody past 320 px.
export function celebrationJumpHeight(player, scorer, time) {
  if (!scorer) return 0;
  const distance = distanceBetween(player, scorer);
  if (distance > 320) return 0;
  const phase = time * 9 + player.slot * 1.3;
  const height = Math.max(0, Math.sin(phase));
  const scale = player === scorer ? 18 : 11;
  return height * scale * (1 - distance / 420);
}

// During the goal phase, the scoring team's outfield players run toward the
// scorer to mob them; the scorer jogs toward the corner, away from the goal.
export function updateCelebrationRunners(state, dt) {
  const scoringTeam = state.lastScorer === 'home' ? state.teams.home : state.teams.away;
  const scorer = state.players.find(
    (player) => player.team === scoringTeam && player.slot === 4,
  );
  if (!scorer) return;
  for (const player of state.players) {
    if (player.team !== scoringTeam || player.slot === 0) continue;
    if (player === scorer) {
      // The scorer wheels away toward the nearest corner flag.
      const cornerY = scorer.y < PITCH_CENTER_Y
        ? PITCH.y + 70
        : PITCH.y + PITCH.height - 70;
      steerPlayerTowards(
        player,
        scorer.x - scoringTeam.attackDirection * 60,
        cornerY,
        false,
        dt,
      );
    } else {
      steerPlayerTowards(player, scorer.x, scorer.y, true, dt);
    }
  }
}
