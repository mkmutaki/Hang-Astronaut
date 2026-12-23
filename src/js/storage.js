// Saves progress in this browser. The game still works when storage is blocked.
import { LEVELS } from "./levels.js";
import { newProgress, isSolved, guessesLeft } from "./engine.js";

const KEY = "hang-astronaut:progress:v1";
const count = (value) => (Number.isInteger(value) && value >= 0 ? value : 0);

function cleanRound(round, words) {
  if (!round || !words.has(round.word) || !Array.isArray(round.guessed)) return null;
  const guessed = [...new Set(round.guessed)].filter((letter) => /^[a-z]$/.test(letter));
  const clean = { word: round.word, guessed, hintUsed: round.hintUsed === true };
  return isSolved(clean) || guessesLeft(clean) <= 0 ? null : clean;
}

// Keeps only what the current game understands, so an old or damaged save
// can't break it.
export function cleanProgress(saved) {
  const progress = newProgress();
  if (!saved || typeof saved !== "object") return progress;
  progress.score = count(saved.score);
  progress.streak = count(saved.streak);
  progress.bestStreak = Math.max(count(saved.bestStreak), progress.streak);
  progress.lastWord = typeof saved.lastWord === "string" ? saved.lastWord : null;

  for (const level of LEVELS) {
    const state = saved.levels?.[level.id];
    if (!state) continue;
    const words = new Set(level.words.map((entry) => entry.word));
    const solved = Object.entries(state.solved ?? {}).filter(([word, stars]) => words.has(word) && [1, 2, 3].includes(stars));
    progress.levels[level.id] = { solved: Object.fromEntries(solved), round: cleanRound(state.round, words) };
  }
  return progress;
}

// Even reading localStorage can throw when a browser blocks it, so it stays
// inside the try blocks.
export function loadProgress(store) {
  try {
    return cleanProgress(JSON.parse((store ?? globalThis.localStorage).getItem(KEY)));
  } catch {
    return newProgress();
  }
}

export function saveProgress(progress, store) {
  try {
    (store ?? globalThis.localStorage).setItem(KEY, JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}
