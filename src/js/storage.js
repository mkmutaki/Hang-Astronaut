// Saves progress in this browser. The game still works when storage is blocked.
import { LEVELS } from "./levels.js";
import { FREE_CLUES, MODES, newProfile, newProgress, isSolved, guessesLeft } from "./engine.js";

const KEY = "hang-astronaut:progress:v1";
const count = (value) => (Number.isInteger(value) && value >= 0 ? value : 0);

function cleanRound(round, words, mode) {
  if (!round || !words.has(round.word) || !Array.isArray(round.guessed)) return null;
  const guessed = [...new Set(round.guessed)].filter((letter) => /^[a-z]$/.test(letter));
  const clean = { word: round.word, guessed, clueShown: mode === "easy" || (mode === "medium" && round.clueShown === true) };
  return isSolved(clean) || guessesLeft(clean) <= 0 ? null : clean;
}

function cleanProgress(saved, mode) {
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
    progress.levels[level.id] = {
      solved: Object.fromEntries(solved),
      round: cleanRound(state.round, words, mode),
      cluesLeft: Math.min(Number.isInteger(state.cluesLeft) ? count(state.cluesLeft) : FREE_CLUES, FREE_CLUES),
      wins: count(state.wins),
    };
  }
  return progress;
}

// Keeps only what the current game understands, so an old or damaged save
// can't break it. Saves from before the modes existed continue as Medium.
export function cleanProfile(saved) {
  const profile = newProfile();
  if (!saved || typeof saved !== "object") return profile;
  if (saved.levels && !saved.modes) {
    profile.mode = "medium";
    profile.modes.medium = cleanProgress(saved, "medium");
    return profile;
  }
  for (const { id } of MODES) {
    if (saved.mode === id) profile.mode = id;
    profile.modes[id] = cleanProgress(saved.modes?.[id], id);
  }
  return profile;
}

// Even reading localStorage can throw when a browser blocks it, so it stays
// inside the try blocks.
export function loadProfile(store) {
  try {
    return cleanProfile(JSON.parse((store ?? globalThis.localStorage).getItem(KEY)));
  } catch {
    return newProfile();
  }
}

export function saveProfile(profile, store) {
  try {
    (store ?? globalThis.localStorage).setItem(KEY, JSON.stringify(profile));
    return true;
  } catch {
    return false;
  }
}
