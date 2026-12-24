// The journey map: seven destinations on a route, with a rocket on the way.
import { LEVELS } from "./levels.js";
import { MAX_STARS, WORDS_TO_CLEAR, currentLevelIndex, isCleared, isUnlocked, levelStars, solvedCount } from "./engine.js";
import { burst, reducedMotion } from "./effects.js";

// Percent positions. Phones climb upward; wide screens fly left to right.
const WIDE = [[10, 72], [22, 32], [36, 70], [50, 30], [64, 68], [78, 30], [90, 62]];
const TALL = [[24, 84], [74, 73], [26, 60], [74, 48], [26, 35], [74, 23], [34, 9]];

const board = document.getElementById("map-board");
const route = document.getElementById("map-route");
const flown = document.getElementById("map-flown");
const rocket = document.getElementById("map-rocket");
let rocketAt = 0;
let flight = 0;

const nodes = LEVELS.map((level, index) => {
  const node = document.createElement("button");
  node.type = "button";
  node.className = "map-node";
  node.style.setProperty("--planet", level.color);
  node.innerHTML = `<span class="planet" aria-hidden="true"><svg class="icon node-lock"><use href="#i-lock" /></svg></span><span class="node-name">${level.name}</span><span class="node-status"></span>`;
  board.append(node);
  return { node, level, index };
});

// Swaps the plain color discs for pictures of the 3D worlds once they're ready.
export function setPortrait(id, url) {
  const planet = nodes.find(({ level }) => level.id === id).node.querySelector(".planet");
  planet.style.backgroundImage = `url(${url})`;
  planet.classList.add("painted");
}

export function onChoose(handler) {
  nodes.forEach(({ node, index }) => node.addEventListener("click", () => handler(index)));
}

function points() {
  const { width, height } = board.getBoundingClientRect();
  const layout = width > 600 && width > height ? WIDE : TALL;
  return layout.map(([x, y]) => [(x / 100) * width, (y / 100) * height]);
}

function placeRocket(x, y, angle) {
  rocket.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${angle + 45}deg)`;
}

// Draws the route and returns the distance along it to each destination.
function layOut() {
  const stops = points();
  const distances = [0];
  let path = `M${stops[0]}`;
  route.setAttribute("d", path);
  stops.forEach(([x, y], i) => {
    nodes[i].node.style.left = `${x}px`;
    nodes[i].node.style.top = `${y}px`;
    if (i === 0) return;
    const [px, py] = stops[i - 1];
    const wide = Math.abs(x - px) > Math.abs(y - py) && stops.at(-1)[0] > stops[0][0] * 4;
    path += wide ? ` C${(px + x) / 2},${py} ${(px + x) / 2},${y} ${x},${y}` : ` C${px},${(py + y) / 2} ${x},${(py + y) / 2} ${x},${y}`;
    route.setAttribute("d", path);
    distances.push(route.getTotalLength());
  });
  flown.setAttribute("d", path);
  return distances;
}

function setDistance(distance, total, flying = false) {
  const here = route.getPointAtLength(distance);
  const ahead = route.getPointAtLength(Math.min(distance + 2, total));
  const angle = !flying ? -90 : (Math.atan2(ahead.y - here.y, ahead.x - here.x) * 180) / Math.PI;
  placeRocket(here.x, here.y - 34, angle);
  flown.style.strokeDasharray = `${distance} ${total}`;
}

export function renderMap(profile) {
  cancelAnimationFrame(flight);
  const progress = profile.modes[profile.mode];
  const current = currentLevelIndex(progress);
  nodes.forEach(({ node, level, index }) => {
    const open = isUnlocked(profile, index);
    const cleared = isCleared(progress, level.id);
    node.disabled = !open;
    node.classList.toggle("cleared", cleared);
    node.classList.toggle("current", index === current && !cleared);
    node.querySelector(".node-lock").toggleAttribute("hidden", open);
    node.querySelector(".node-status").textContent = cleared
      ? `${levelStars(progress, level.id)} of ${MAX_STARS} stars`
      : open
        ? `${solvedCount(progress, level.id)} of ${WORDS_TO_CLEAR} words`
        : "Locked";
  });
  rocketAt = current;
  const distances = layOut();
  setDistance(distances[current], distances.at(-1));
}

// Flies the rocket one stop, then bursts over the new destination.
export function flyTo(from, to) {
  const distances = layOut();
  const total = distances.at(-1);
  rocketAt = to;
  if (reducedMotion) {
    setDistance(distances[to], total);
    return;
  }
  const start = performance.now();
  const duration = 1800;
  setDistance(distances[from], total);
  const step = (now) => {
    const t = Math.min(Math.max((now - start) / duration, 0), 1);
    const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
    setDistance(distances[from] + (distances[to] - distances[from]) * eased, total, t < 1);
    if (t < 1) {
      flight = requestAnimationFrame(step);
      return;
    }
    const box = nodes[to].node.querySelector(".planet").getBoundingClientRect();
    burst(box.left + box.width / 2, box.top + box.height / 2, 90);
  };
  flight = requestAnimationFrame(step);
}

window.addEventListener("resize", () => {
  if (!board.offsetParent) return;
  cancelAnimationFrame(flight);
  const distances = layOut();
  setDistance(distances[rocketAt], distances.at(-1));
});
