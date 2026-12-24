// Full-screen celebration effects, drawn on one canvas above the game.
export const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const canvas = document.getElementById("effects");
const ctx = canvas.getContext("2d");
const COLORS = ["#7dd3fc", "#facc15", "#f472b6", "#34d399", "#f8fafc"];
const between = (min, max) => min + Math.random() * (max - min);

let particles = [];
let rocket = null;
let frame = 0;
let last = 0;

function resize() {
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = window.innerWidth * scale;
  canvas.height = window.innerHeight * scale;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
}
window.addEventListener("resize", resize);
resize();

function addParticle(x, y, angle, speed, options = {}) {
  particles.push({
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    size: between(4, 9),
    spin: between(-6, 6),
    turn: between(0, 6),
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
    gravity: 380,
    life: between(1, 2),
    age: 0,
    ...options,
  });
}

function drawStar(p) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.turn);
  ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
  ctx.fillStyle = p.color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const radius = i % 2 ? p.size * 0.4 : p.size;
    ctx.lineTo(Math.cos((i * Math.PI) / 4) * radius, Math.sin((i * Math.PI) / 4) * radius);
  }
  ctx.fill();
  ctx.restore();
}

function tick(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

  if (rocket) {
    rocket.speed += 1500 * dt;
    rocket.y -= rocket.speed * dt;
    for (let i = 0; i < 3; i++) {
      addParticle(rocket.x + between(-6, 6), rocket.y + 34, Math.PI / 2 + between(-0.35, 0.35), between(60, 200), {
        color: Math.random() < 0.5 ? "#fb923c" : "#facc15",
        gravity: 0,
        life: 0.6,
      });
    }
    ctx.save();
    ctx.translate(rocket.x, rocket.y);
    ctx.rotate(-Math.PI / 4); // the emoji points up and to the right
    ctx.font = "64px serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("🚀", 0, 0);
    ctx.restore();
    if (rocket.y < window.innerHeight * 0.3 && !rocket.burst) {
      rocket.burst = true;
      burst(rocket.x, rocket.y, 70);
    }
    if (rocket.y < -80) rocket = null;
  }

  particles = particles.filter((p) => p.age < p.life);
  for (const p of particles) {
    p.age += dt;
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.turn += p.spin * dt;
    drawStar(p);
  }

  frame = rocket || particles.length ? requestAnimationFrame(tick) : 0;
}

function run() {
  if (frame) return;
  last = performance.now();
  frame = requestAnimationFrame(tick);
}

export function burst(x, y, amount = 60) {
  if (reducedMotion) return;
  for (let i = 0; i < amount; i++) addParticle(x, y, between(0, Math.PI * 2), between(80, 420));
  run();
}

// Every solved word: a rocket lifts off and scatters stars.
export function launchRocket() {
  if (reducedMotion) return;
  rocket = { x: window.innerWidth / 2, y: window.innerHeight + 40, speed: 250, burst: false };
  run();
}

// Every new destination: fireworks across the screen.
export function fireworks(rounds = 5) {
  if (reducedMotion) return;
  for (let i = 0; i < rounds; i++) {
    setTimeout(() => burst(window.innerWidth * between(0.15, 0.85), window.innerHeight * between(0.15, 0.6), 60), i * 260);
  }
}

export function fillStarfields() {
  document.querySelectorAll(".animated-stars").forEach((field) => {
    for (let i = 0; i < 60; i++) {
      const star = document.createElement("div");
      const size = between(0.5, 2.5);
      star.className = "star";
      star.style.cssText = `left:${between(0, 100)}%;top:${between(0, 100)}%;width:${size}px;height:${size}px;animation-delay:${between(0, 4)}s;animation-duration:${between(3, 6)}s`;
      field.append(star);
    }
  });
}
