// Light bulbs stand for clues: lit ones can be used, dark ones are spent.
const BULB = `<svg viewBox="0 0 24 32" aria-hidden="true"><path class="glass" d="M12 2a9 9 0 0 0-5.5 16.1c1 .8 1.5 1.8 1.5 2.9h8c0-1.1.5-2.1 1.5-2.9A9 9 0 0 0 12 2Z"/><path class="filament" d="M9 12l2 2.5 1-3 1 3 2-2.5M12 14v7"/><path class="base" d="M8.5 24h7M9.5 27h5M11 30h2"/></svg>`;

export const bulbs = (total, lit) =>
  Array.from({ length: total }, (_, i) => `<span class="bulb${i < lit ? " lit" : ""}">${BULB}</span>`).join("");

const STAR = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l3 6.6 7.2.8-5.4 4.8 1.6 7.1L12 17.6l-6.4 3.7 1.6-7.1L1.8 9.4 9 8.6Z"/></svg>`;

// One bulb for the difficulty page, with a star at its top right per free clue.
export const modeBulb = ({ lit, stars }) =>
  `<span class="mode-bulb">${bulbs(1, lit ? 1 : 0)}<span class="bulb-stars">${STAR.repeat(stars)}</span></span>`;
