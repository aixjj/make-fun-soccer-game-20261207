// Sunset Strikers — effects.js
// The feel layer: a fading trail behind a flying ball, confetti over the
// pitch when a goal goes in, and a short camera shake on the big moments.
// Pure functions over small arrays — no game rules, no drawing of players
// or pitch. The shake is a sine of the render clock, so a frozen screenshot
// scene always shakes by the same amount (which is none: scenes set it to 0).

// --- Ball trail ------------------------------------------------------------

// Keep the last few spots of a flying ball; a slow ball leaves no trail.
export function makeBallTrail() {
  return [];
}

export function pushBallTrailPoint(trail, x, y) {
  trail.push({ x, y });
  if (trail.length > 14) trail.shift();
}

export function clearBallTrail(trail) {
  trail.length = 0;
}

export function drawBallTrail(ctx, trail) {
  if (trail.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 1; i < trail.length; i++) {
    const alpha = (i / trail.length) * 0.55;
    ctx.strokeStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
    ctx.lineWidth = 1 + (i / trail.length) * 3;
    ctx.beginPath();
    ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
    ctx.lineTo(trail[i].x, trail[i].y);
    ctx.stroke();
  }
  ctx.restore();
}

// --- Confetti ---------------------------------------------------------------

const CONFETTI_COLOURS = ['#ffd23f', '#e8442e', '#2b6fd6', '#7ee787', '#f6d365', '#fda085'];

function mulberry32(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Confetti starts above the pitch and falls; the seed fixes every flake, so
// a frozen screenshot scene shows the same burst every time.
export function makeConfetti(count, width, height) {
  const random = mulberry32(20261208);
  const flakes = [];
  for (let i = 0; i < count; i++) {
    flakes.push({
      x: random() * width,
      y: -20 - random() * height * 0.5,
      size: 4 + random() * 5,
      colour: CONFETTI_COLOURS[Math.floor(random() * CONFETTI_COLOURS.length)],
      fallSpeed: 60 + random() * 90,
      sway: 20 + random() * 40,
      swayPhase: random() * Math.PI * 2,
      rotation: random() * Math.PI,
      spin: (random() - 0.5) * 6,
    });
  }
  return flakes;
}

export function updateConfetti(flakes, dt, time) {
  for (const flake of flakes) {
    flake.y += flake.fallSpeed * dt;
    flake.x += Math.sin(time * 2 + flake.swayPhase) * flake.sway * dt;
    flake.rotation += flake.spin * dt;
  }
}

export function drawConfetti(ctx, flakes) {
  ctx.save();
  for (const flake of flakes) {
    ctx.save();
    ctx.translate(flake.x, flake.y);
    ctx.rotate(flake.rotation);
    ctx.fillStyle = flake.colour;
    ctx.fillRect(-flake.size / 2, -flake.size / 3, flake.size, flake.size * 0.66);
    ctx.restore();
  }
  ctx.restore();
}

// --- Camera shake -----------------------------------------------------------

// A small jolt that decays: the offset is a sine of the render clock, so it
// is smooth frame to frame and never jumps the picture.
export function shakeOffset(time, magnitude) {
  return {
    x: (Math.sin(time * 91.7) * 0.6 + Math.sin(time * 47.3) * 0.4) * magnitude,
    y: (Math.sin(time * 83.1 + 1.7) * 0.6 + Math.sin(time * 59.7 + 0.6) * 0.4) * magnitude,
  };
}
