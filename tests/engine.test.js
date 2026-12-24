import test from "node:test";
import assert from "node:assert/strict";
import { LEVELS } from "../src/js/levels.js";
import * as game from "../src/js/engine.js";
import { cleanProfile, loadProfile, saveProfile } from "../src/js/storage.js";

const level = LEVELS[0];
const letters = (word) => [...new Set(word.replace(" ", ""))];
const misses = (word, n) => [..."abcdefghijklmnopqrstuvwxyz"].filter((l) => !word.includes(l)).slice(0, n);

function play(progress, target = level, { wrong = 0, mode = "easy" } = {}) {
  const round = game.openRound(progress, target, mode, () => 0);
  let outcome;
  for (const letter of [...misses(round.word, wrong), ...letters(round.word)]) {
    outcome = game.guess(progress, target, letter);
    if (outcome.type === "win" || outcome.type === "loss") break;
  }
  return outcome;
}

test("every word can be typed, fits a phone and has a clue that doesn't give it away", () => {
  const all = LEVELS.flatMap((entry) => entry.words);
  assert.equal(new Set(all.map((entry) => entry.word)).size, all.length);
  for (const { word, clue } of all) {
    assert.match(word, /^[a-z]+( [a-z]+)*$/);
    assert.ok(word.length <= 12, word);
    for (const part of word.split(" ")) assert.ok(!clue.toLowerCase().split(/\W+/).includes(part), `${word}: ${clue}`);
  }
});

test("stars fall with wrong guesses, and clues are free", () => {
  const stars = (wrong, mode) => play(game.newProgress(), level, { wrong, mode }).stars;
  for (const { id } of game.MODES) assert.deepEqual([0, 1, 2, 3, 4, 5].map((n) => stars(n, id)), [3, 3, 2, 2, 1, 1]);
});

test("easy always shows the clue and hard never does", () => {
  const progress = game.newProgress();
  assert.equal(game.openRound(progress, level, "easy").clueShown, true);
  const hard = game.newProgress();
  assert.equal(game.openRound(hard, level, "hard").clueShown, false);
  assert.equal(game.showClue(hard, level, "hard"), false);
  assert.equal(hard.levels[level.id].round.clueShown, false);
});

test("medium gives two clues for every five solved words", () => {
  const progress = game.newProgress();
  const use = () => {
    game.openRound(progress, level, "medium");
    return game.showClue(progress, level, "medium");
  };
  const shown = [];
  for (let i = 0; i < 6; i++) {
    shown.push(use());
    assert.equal(use(), false, "one word can't use two clues");
    play(progress, level, { mode: "medium" });
  }
  assert.deepEqual(shown, [true, true, false, false, false, true]);
});

test("modes keep separate progress but share unlocked destinations", () => {
  const profile = game.newProfile();
  for (let i = 0; i < 5; i++) play(profile.modes.easy);
  assert.ok(profile.modes.easy.score > 0);
  assert.deepEqual(profile.modes.hard, game.newProgress());
  assert.ok(game.isUnlocked(profile, 1));
  assert.ok(!game.isUnlocked(profile, 2));
  assert.equal(game.currentLevelIndex(profile.modes.hard), 0);
});

test("a repeated letter costs nothing", () => {
  const progress = game.newProgress();
  const round = game.openRound(progress, level, "easy");
  const [miss] = misses(round.word, 1);
  assert.equal(game.guess(progress, level, miss).type, "miss");
  assert.equal(game.guess(progress, level, miss).type, "repeat");
  assert.equal(game.guessesLeft(round), 5);
});

test("a loss keeps solved words, ends the streak and brings a different word", () => {
  const progress = game.newProgress();
  play(progress);
  const lost = play(progress, level, { wrong: 6 });
  assert.equal(lost.type, "loss");
  assert.equal(game.solvedCount(progress, level.id), 1);
  assert.equal(progress.streak, 0);
  assert.notEqual(game.openRound(progress, level, "easy", () => 0).word, lost.word);
});

test("five words unlock the next destination, once", () => {
  const progress = game.newProgress();
  const ups = Array.from({ length: 6 }, () => play(progress).levelUp);
  assert.deepEqual(ups, [false, false, false, false, true, false]);
  assert.equal(game.currentLevelIndex(progress), 1);
});

test("the whole journey can be finished with full stars, and replayed", () => {
  const progress = game.newProgress();
  let outcome;
  for (const entry of LEVELS) for (let i = 0; i < 5; i++) outcome = play(progress, entry);
  assert.equal(outcome.journeyDone, true);
  assert.equal(game.totalStars(progress), LEVELS.length * game.MAX_STARS);
  for (let i = 0; i < 20; i++) assert.equal(play(progress).type, "win");
});

test("replaying a word never lowers its stars", () => {
  const progress = game.newProgress();
  for (const { word } of level.words) game.levelState(progress, level.id).solved[word] = 3;
  const { word } = play(progress, level, { wrong: 5 });
  assert.equal(progress.levels[level.id].solved[word], 3);
});

test("progress and an unfinished word survive a reload", () => {
  const data = {};
  const store = { getItem: (key) => data[key] ?? null, setItem: (key, value) => (data[key] = value) };
  const profile = game.newProfile();
  profile.mode = "medium";
  const progress = profile.modes.medium;
  play(progress, level, { mode: "medium" });
  const round = game.openRound(progress, level, "medium");
  game.showClue(progress, level, "medium");
  game.guess(progress, level, round.word[0]);
  assert.ok(saveProfile(profile, store));
  assert.deepEqual(loadProfile(store), profile);
});

test("a save from before the modes continues as medium", () => {
  const old = { score: 40, streak: 1, bestStreak: 2, lastWord: "rivers", levels: { earth: { solved: { rivers: 3 }, round: null } } };
  const profile = cleanProfile(old);
  assert.equal(profile.mode, "medium");
  assert.equal(profile.modes.medium.score, 40);
  assert.deepEqual(profile.modes.medium.levels.earth.solved, { rivers: 3 });
  assert.equal(profile.modes.easy.score, 0);
});

test("damaged or blocked storage starts a clean game", () => {
  const broken = { getItem: () => "{oops", setItem: () => { throw new Error("full"); } };
  assert.deepEqual(loadProfile(broken), game.newProfile());
  assert.equal(saveProfile(game.newProfile(), broken), false);
  const odd = cleanProfile({ mode: "silly", modes: { easy: { score: -5, levels: { earth: { solved: { clouds: 9, nonsense: 3, rivers: 2 }, round: { word: "zzz", guessed: [] } } } } } });
  assert.deepEqual(odd.modes.easy.levels.earth, { solved: { rivers: 2 }, round: null, cluesLeft: 2, wins: 0 });
  assert.equal(odd.modes.easy.score, 0);
  assert.equal(odd.mode, "easy");
});

test("a browser that forbids localStorage entirely can still play", () => {
  Object.defineProperty(globalThis, "localStorage", { configurable: true, get() { throw new Error("blocked"); } });
  assert.deepEqual(loadProfile(), game.newProfile());
  assert.equal(saveProfile(game.newProfile()), false);
  delete globalThis.localStorage;
});
