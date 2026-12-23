// Game rules. No DOM and no storage here, so all of it can be unit tested.
import { LEVELS } from "./levels.js";

export const MAX_WRONG = 6;
export const WORDS_TO_CLEAR = 5;
export const MAX_STARS = WORDS_TO_CLEAR * 3;
const PICK_WINDOW = 4;

export const newProgress = () => ({ score: 0, streak: 0, bestStreak: 0, lastWord: null, levels: {} });

export function levelState(progress, levelId) {
  return (progress.levels[levelId] ??= { solved: {}, round: null });
}

export const solvedCount = (progress, levelId) => Object.keys(progress.levels[levelId]?.solved ?? {}).length;

export const isCleared = (progress, levelId) => solvedCount(progress, levelId) >= WORDS_TO_CLEAR;

export const isUnlocked = (progress, index) => index === 0 || isCleared(progress, LEVELS[index - 1].id);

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
export function openRound(progress, level, random = Math.random) {
  const state = levelState(progress, level.id);
  if (!state.round) {
    state.round = { word: pickWord(progress, level, random), guessed: [], hintUsed: false };
    progress.lastWord = state.round.word;
  }
  return state.round;
}

export const clueFor = (level, word) => level.words.find((entry) => entry.word === word).clue;

export const wrongLetters = (round) => round.guessed.filter((letter) => !round.word.includes(letter));

export const guessesLeft = (round) => MAX_WRONG - wrongLetters(round).length;

export const isSolved = (round) => [...round.word].every((char) => char === " " || round.guessed.includes(char));

export function starsFor(round) {
  const wrong = wrongLetters(round).length;
  const stars = wrong <= 1 ? 3 : wrong <= 3 ? 2 : 1;
  return Math.max(1, stars - (round.hintUsed ? 1 : 0));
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

  return {
    type: "win",
    word: round.word,
    stars,
    points,
    levelUp: !wasCleared && isCleared(progress, level.id),
    journeyDone: !wasCleared && LEVELS.every((entry) => isCleared(progress, entry.id)),
  };
}
