// The dangling astronaut. One part appears for each wrong guess.
import { reducedMotion } from "./effects.js";

const PARTS = [
  ["part-head", { translateY: -40 }, { translateY: 0 }],
  ["part-torso", { scale: 0.5 }, { scale: 1 }],
  ["part-arm-right", { rotate: -90 }, { rotate: 0 }],
  ["part-arm-left", { rotate: 90 }, { rotate: 0 }],
  ["part-leg-right", { rotate: -50 }, { rotate: 0 }],
  ["part-leg-left", { rotate: 50 }, { rotate: 0 }],
];

// anime.js comes from a CDN, so the game must also work without it.
const animated = () => !reducedMotion && typeof anime !== "undefined";
let swings = [];

function swing(amplitude) {
  if (!animated()) return;
  swings.forEach((animation) => animation.pause());
  const current = parseFloat(anime.get("#rig", "rotate")) || 0;
  const shared = { easing: "easeInOutSine", direction: "alternate", loop: true };
  swings = [
    anime({ targets: "#rig", rotate: [current, amplitude, -amplitude].map((value) => ({ value })), duration: 2400, ...shared }),
    anime({ targets: "#tether-lower", rotate: [amplitude * 0.6, -amplitude * 0.6].map((value) => ({ value })), duration: 1500, ...shared }),
  ];
}

export function showParts(wrongCount) {
  document.getElementById("part-head").classList.remove("visor-glitch");
  PARTS.forEach(([id, from, to], i) => {
    const part = document.getElementById(id);
    const visible = i < wrongCount;
    if (animated()) {
      anime.remove(part);
      anime.set(part, { ...(visible ? to : from), opacity: visible ? 1 : 0 });
    } else {
      part.style.opacity = visible ? 1 : 0;
    }
  });
  swing(3 + wrongCount * 1.5);
}

export function addPart(wrongCount) {
  const [id, from, to] = PARTS[wrongCount - 1];
  const part = document.getElementById(id);
  if (!animated()) {
    part.style.opacity = 1;
    return;
  }
  anime.set(part, { ...from, opacity: 0 });
  anime({ targets: part, ...to, opacity: 1, duration: 700, easing: "easeOutElastic(1, .6)" });
  anime({
    targets: "#astronaut",
    rotate: [-4, 4, -2, 0].map((value) => ({ value, duration: 80 })),
    easing: "easeInOutSine",
  });
  swing(3 + wrongCount * 1.5);
}

export function playLoss() {
  if (!animated()) return;
  document.getElementById("part-head").classList.add("visor-glitch");
  swing(20);
}
