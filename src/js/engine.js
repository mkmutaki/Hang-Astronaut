// Game rules. No DOM and no storage here, so all of it can be unit tested.
import { LEVELS } from "./levels.js";

export const MAX_WRONG = 6;
export const WORDS_TO_CLEAR = 5;
export const MAX_STARS = WORDS_TO_CLEAR * 3;
export const FREE_CLUES = 2;
const PICK_WINDOW = 4;

// Every destination can be played in every mode. `bulb` is how the
// difficulty page pictures its clues: lit or dark, with a star per free clue.
export const MODES = [
  { id: "easy", name: "Easy", bulb: { lit: true, stars: 0 }, about: "The clue is always showing." },
  { id: "medium", name: "Medium", bulb: { lit: true, stars: FREE_CLUES }, about: `${FREE_CLUES} free clues for every ${WORDS_TO_CLEAR} words you solve.` },
  { id: "hard", name: "Hard", bulb: { lit: false, stars: 0 }, about: "No clues at all." },
];

// The whole save: the chosen mode, and separate progress for each one.
export const newProfile = () => ({
  mode: "easy",
  modes: Object.fromEntries(MODES.map(({ id }) => [id, newProgress()])),
});

export const newProgress = () => ({ score: 0, streak: 0, bestStreak: 0, lastWord: null, levels: {} });

export function levelState(progress, levelId) {
  return (progress.levels[levelId] ??= { solved: {}, round: null, cluesLeft: FREE_CLUES, wins: 0 });
}

export const solvedCount = (progress, levelId) => Object.keys(progress.levels[levelId]?.solved ?? {}).length;

export const isCleared = (progress, levelId) => solvedCount(progress, levelId) >= WORDS_TO_CLEAR;

// Clearing a destination in any mode opens the next one in all of them.
export const isUnlocked = (profile, index) =>
  index === 0 || Object.values(profile.modes).some((progress) => isCleared(progress, LEVELS[index - 1].id));

// A destination's stars are its best five words, so replaying can only help.
export function levelStars(progress, levelId) {
  return Object.values(progress.levels[levelId]?.solved ?? {})
    .sort((a, b) => b - a)
    .slice(0, WORDS_TO_CLEAR)
    .reduce((sum, stars) => sum + stars, 0);
}

export const totalStars = (progress) => LEVELS.reduce((sum, level) => sum + levelStars(progress, level.id), 0);

// The destination the player should fly to next.
export function currentLevelIndex(progress) {
  const index = LEVELS.findIndex((level) => !isCleared(progress, level.id));
  return index === -1 ? LEVELS.length - 1 : index;
}

// Unsolved words come first, easiest first, with a little randomness. Once all
// are solved, the words that can still earn stars come back.
export function pickWord(progress, level, random = Math.random) {
  const { solved } = levelState(progress, level.id);
  const words = level.words.map((entry) => entry.word);
  const unsolved = words.filter((word) => !(word in solved));
  const improvable = words.filter((word) => solved[word] < 3);

  let pool = unsolved.length ? unsolved : improvable.length ? improvable : words;
  if (pool.length > 1) pool = pool.filter((word) => word !== progress.lastWord);
  if (unsolved.length) pool = pool.slice(0, PICK_WINDOW);
  return pool[Math.floor(random() * pool.length)];
}

// Returns the unfinished round if there is one, otherwise starts a new one.
export function openRound(progress, level, mode, random = Math.random) {
  const state = levelState(progress, level.id);
  if (!state.round) {
    state.round = { word: pickWord(progress, level, random), guessed: [], clueShown: mode === "easy" };
    progress.lastWord = state.round.word;
  }
  return state.round;
}

export const canShowClue = (progress, level, mode) => {
  const { round, cluesLeft } = levelState(progress, level.id);
  return mode === "medium" && !!round && !round.clueShown && cluesLeft > 0;
};

export function showClue(progress, level, mode) {
  if (!canShowClue(progress, level, mode)) return false;
  const state = levelState(progress, level.id);
  state.round.clueShown = true;
  state.cluesLeft -= 1;
  return true;
}

export const clueFor = (level, word) => level.words.find((entry) => entry.word === word).clue;

export const wrongLetters = (round) => round.guessed.filter((letter) => !round.word.includes(letter));

export const guessesLeft = (round) => MAX_WRONG - wrongLetters(round).length;

export const isSolved = (round) => [...round.word].every((char) => char === " " || round.guessed.includes(char));

export function starsFor(round) {
  const wrong = wrongLetters(round).length;
  return wrong <= 1 ? 3 : wrong <= 3 ? 2 : 1;
}

// Applies one guess. Returns { type } where type is "repeat", "hit", "miss",
// "win" or "loss"; a win also carries its stars, points and level-up details.
export function guess(progress, level, letter) {
  const state = levelState(progress, level.id);
  const { round } = state;
  if (round.guessed.includes(letter)) return { type: "repeat" };
  round.guessed.push(letter);

  if (guessesLeft(round) === 0) {
    state.round = null;
    progress.streak = 0;
    return { type: "loss", word: round.word };
  }
  if (!isSolved(round)) return { type: round.word.includes(letter) ? "hit" : "miss" };

  const wasCleared = isCleared(progress, level.id);
  const stars = starsFor(round);
  progress.streak += 1;
  progress.bestStreak = Math.max(progress.bestStreak, progress.streak);
  const points = stars * 10 + Math.min(progress.streak - 1, 5) * 5;
  progress.score += points;
  state.solved[round.word] = Math.max(stars, state.solved[round.word] ?? 0);
  state.round = null;
  state.wins += 1;
  if (state.wins % WORDS_TO_CLEAR === 0) state.cluesLeft = FREE_CLUES;

  return {
    type: "win",
    word: round.word,
    stars,
    points,
    levelUp: !wasCleared && isCleared(progress, level.id),
    journeyDone: !wasCleared && LEVELS.every((entry) => isCleared(progress, entry.id)),
  };
}
