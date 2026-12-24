// Connects the rules, the saved progress and the screens.
import { LEVELS } from "./levels.js";
import * as game from "./engine.js";
import { loadProfile, saveProfile } from "./storage.js";
import { fireworks, launchRocket, reducedMotion } from "./effects.js";
import { addPart, playLoss, showParts } from "./rig.js";
import { bulbs, modeBulb } from "./bulbs.js";
import { flyTo, onChoose, renderMap, setPortrait } from "./map.js";

const $ = (id) => document.getElementById(id);
const screens = { menu: $("menu"), modes: $("modes"), map: $("map"), game: $("game") };
const keys = [...document.querySelectorAll(".keyboard-key")];
const TOTAL_STARS = LEVELS.length * game.MAX_STARS;

const profile = loadProfile();
let progress = profile.modes[profile.mode]; // the chosen mode's own score, stars and words
let levelIndex = game.currentLevelIndex(progress);
let round = null; // null while no word is being guessed
let resultTimer = 0;
let toastTimer = 0;
let nextStep = null;
let previewed = null;
let currentScreen = "menu";

const level = () => LEVELS[levelIndex];
const modeInfo = () => game.MODES.find((mode) => mode.id === profile.mode);

// The 3D scene loads after the game, so a slow connection or a browser
// without WebGL still gets a playable game on a plain starry sky.
let backdrop = null;
import("./backdrop.js").then(
  (scene) => {
    backdrop = scene;
    backdrop.start(currentScreen, worldFor(currentScreen));
    backdrop.paintPortraits(setPortrait);
  },
  () => document.body.classList.add("space-plain")
);

const canHover = window.matchMedia("(hover: hover)");

const segments = (total, filled) => `<span class="segments" aria-hidden="true">${Array.from({ length: total }, (_, i) => `<i${i < filled ? ' class="on"' : ""}></i>`).join("")}</span>`;
const spoken = (text) => `<span class="spoken">${text}</span>`;

//// Screens ////

// The journey starts from Earth; the game shows the destination being played.
const worldFor = (name) => (name === "game" ? level().id : name === "map" ? LEVELS[game.currentLevelIndex(progress)].id : "earth");

function showScreen(name) {
  clearTimeout(resultTimer);
  $("result").hidden = true;
  screens.game.inert = false;
  if (name !== "game") round = null;
  for (const [key, element] of Object.entries(screens)) element.hidden = key !== name;
  currentScreen = name;
  backdrop?.show(name, worldFor(name));
}

function openMenu() {
  showScreen("menu");
  $("start").querySelector(".button-text").textContent = Object.values(profile.modes).some((entry) => Object.keys(entry.levels).length) ? "Continue journey" : "Begin journey";
}

function openModes() {
  showScreen("modes");
  previewMode(modeInfo());
}

// Shows what a mode means beside the list, without choosing it yet.
function previewMode(mode) {
  previewed = mode;
  modeButtons.forEach(({ button, mode: entry }) => button.classList.toggle("previewed", entry === mode));
  $("mode-bulbs").innerHTML = modeBulb(mode.bulb);
  $("mode-about").textContent = mode.about;
  $("mode-go").querySelector(".button-text").textContent = `Play ${mode.name}`;
}

function chooseMode(mode) {
  profile.mode = mode.id;
  progress = profile.modes[mode.id];
  saveProfile(profile);
  openMap();
}

const modeButtons = game.MODES.map((mode) => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "mode-button";
  button.textContent = mode.name;
  button.addEventListener("pointerenter", () => previewMode(mode));
  button.addEventListener("focus", () => previewMode(mode));
  // Touch screens can't hover, so there a tap previews and PLAY confirms.
  button.addEventListener("click", () => (canHover.matches ? chooseMode(mode) : previewMode(mode)));
  $("mode-list").append(button);
  return { button, mode };
});

function openMap() {
  showScreen("map");
  const current = LEVELS[game.currentLevelIndex(progress)];
  const done = LEVELS.every((entry) => game.isCleared(progress, entry.id));
  $("map-stars").textContent = `${game.totalStars(progress)}/${TOTAL_STARS}`;
  $("map-score").textContent = `Score ${progress.score}`;
  $("map-go").querySelector(".button-text").textContent = done ? `Replay ${current.name}` : `Go to ${current.name}`;
  $("map-mode").textContent = modeInfo().name;
  disarmReset();
  renderMap(profile);
}

function openLevel(index) {
  levelIndex = index;
  startRound();
  backdrop?.warp(0.9);
}

//// Playing ////

function startRound() {
  showScreen("game");
  round = game.openRound(progress, level(), profile.mode);
  saveProfile(profile);
  $("level-name").textContent = level().name;
  const solved = game.solvedCount(progress, level().id);
  $("level-progress").innerHTML = game.isCleared(progress, level().id)
    ? `${modeInfo().name}<span>${game.levelStars(progress, level().id)} of ${game.MAX_STARS} stars</span>`
    : `${modeInfo().name}${segments(game.WORDS_TO_CLEAR, solved)}<span>Word ${solved + 1} of ${game.WORDS_TO_CLEAR}</span>`;
  $("streak").textContent = progress.streak > 1 ? `${progress.streak} in a row` : "";
  showParts(game.wrongLetters(round).length);
  renderRound(round);
}

function renderRound(shown) {
  $("word").innerHTML = [...shown.word]
    .map((char) => (char === " " ? '<li class="gap"></li>' : `<li class="letter">${shown.guessed.includes(char) ? char : ""}</li>`))
    .join("");
  $("word").setAttribute(
    "aria-label",
    [...shown.word].map((char) => (char === " " ? "space" : shown.guessed.includes(char) ? char : "blank")).join(" ")
  );
  const left = game.guessesLeft(shown);
  $("guesses-left").innerHTML = `${segments(game.MAX_WRONG, left)}<strong>${left}</strong>${spoken(` ${left === 1 ? "guess" : "guesses"} left`)}`;
  $("guesses-left").classList.toggle("danger", left <= 2);

  const { cluesLeft } = game.levelState(progress, level().id);
  $("hint").hidden = profile.mode !== "medium" || shown.clueShown;
  $("hint").disabled = !game.canShowClue(progress, level(), profile.mode);
  $("hint").innerHTML = `${bulbs(game.FREE_CLUES, cluesLeft)}<span>${cluesLeft ? "Light up a clue" : "Out of clues"}</span>`;
  $("hint").setAttribute("aria-label", cluesLeft ? `Show the clue, ${cluesLeft} left` : "Out of clues");
  $("clue-bulb").innerHTML = shown.clueShown ? bulbs(1, 1) : "";
  $("clue").textContent = shown.clueShown ? game.clueFor(level(), shown.word) : "";
  keys.forEach((key) => {
    const guessed = shown.guessed.includes(key.dataset.key);
    key.disabled = guessed;
    key.classList.toggle("correct", guessed && shown.word.includes(key.dataset.key));
    key.classList.toggle("wrong", guessed && !shown.word.includes(key.dataset.key));
  });
}

function guessLetter(letter) {
  if (!round) return;
  const played = round;
  const outcome = game.guess(progress, level(), letter);
  if (outcome.type === "repeat") {
    toast("You have already entered this letter");
    return;
  }
  saveProfile(profile);
  if (outcome.type === "miss" || outcome.type === "loss") addPart(game.wrongLetters(played).length);
  renderRound(played);
  if (outcome.type === "win") {
    backdrop?.warp(outcome.levelUp ? 1.6 : 0.8);
    finish(() => showWin(outcome), launchRocket);
  }
  if (outcome.type === "loss") finish(() => showLoss(outcome), playLoss);
}

function finish(showResult, animate) {
  round = null;
  keys.forEach((key) => (key.disabled = true));
  $("hint").hidden = true;
  animate();
  resultTimer = setTimeout(showResult, reducedMotion ? 200 : 1100);
}

function toast(message) {
  $("toast").textContent = message;
  $("toast").classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("toast").classList.remove("show"), 2000);
}

//// Results ////

function showResult({ won, title, message, word, stars = 0, points = "", next, action }) {
  const result = $("result");
  result.classList.toggle("won", won);
  $("result-title").textContent = title;
  $("result-message").textContent = message;
  $("result-word").textContent = word;
  $("result-fact").textContent = game.clueFor(level(), word);
  $("result-points").textContent = points;
  $("result-stars").hidden = !won;
  $("result-stars").setAttribute("aria-label", `${stars} of 3 stars`);
  [...$("result-stars").children].forEach((star, i) => star.classList.toggle("earned", i < stars));
  $("result-next").querySelector(".button-text").textContent = next;
  nextStep = action;
  screens.game.inert = true;
  result.hidden = false;
  $("result-next").focus({ preventScroll: true });
}

function showWin(outcome) {
  const from = levelIndex;
  const bonus = progress.streak > 1 ? ` (streak of ${progress.streak})` : "";
  const shared = { won: true, word: outcome.word, stars: outcome.stars, points: `+${outcome.points} points${bonus}` };

  if (outcome.journeyDone) {
    fireworks(10);
    showResult({
      ...shared,
      title: "Journey complete",
      message: `You crossed the universe on ${modeInfo().name} with ${game.totalStars(progress)} of ${TOTAL_STARS} stars.`,
      next: "See your map",
      action: openMap,
    });
  } else if (outcome.levelUp) {
    const target = LEVELS[from + 1];
    fireworks();
    showResult({
      ...shared,
      title: "Level up",
      message: `${level().name} cleared with ${game.levelStars(progress, level().id)} of ${game.MAX_STARS} stars. Next stop: ${target.name}.`,
      next: "Fly on",
      action: () => {
        openMap();
        flyTo(from, from + 1);
      },
    });
  } else {
    const left = game.WORDS_TO_CLEAR - game.solvedCount(progress, level().id);
    showResult({
      ...shared,
      title: "Word solved",
      message: left > 0 ? `${left} more ${left === 1 ? "word" : "words"} to the next destination.` : "This destination is cleared. You're playing for stars.",
      next: "Next word",
      action: startRound,
    });
  }
}

function showLoss(outcome) {
  showResult({
    won: false,
    title: "Adrift",
    message: "Your journey is safe. Catch your breath and try another word.",
    word: outcome.word,
    next: "Try another",
    action: startRound,
  });
}

//// Starting over ////

function disarmReset() {
  $("reset").dataset.armed = "";
  $("reset").textContent = `Start ${modeInfo().name} over`;
}

//// Events ////

document.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const letter = event.key.toLowerCase();
  if (/^[a-z]$/.test(letter)) guessLetter(letter);
});
keys.forEach((key) => key.addEventListener("click", () => guessLetter(key.dataset.key)));

$("hint").addEventListener("click", () => {
  if (!round || !game.showClue(progress, level(), profile.mode)) return;
  saveProfile(profile);
  renderRound(round);
});

$("start").addEventListener("click", openModes);
$("modes-back").addEventListener("click", openMenu);
$("mode-go").addEventListener("click", () => chooseMode(previewed));
$("map-back").addEventListener("click", openModes);
$("map-go").addEventListener("click", () => openLevel(game.currentLevelIndex(progress)));
$("game-back").addEventListener("click", openMap);
$("result-map").addEventListener("click", openMap);
$("result-next").addEventListener("click", () => nextStep());
onChoose(openLevel);

$("reset").addEventListener("click", () => {
  if (!$("reset").dataset.armed) {
    $("reset").dataset.armed = "true";
    $("reset").textContent = `Tap again to erase your ${modeInfo().name} progress`;
    return;
  }
  progress = profile.modes[profile.mode] = game.newProgress();
  saveProfile(profile);
  openMap();
});

openMenu();
