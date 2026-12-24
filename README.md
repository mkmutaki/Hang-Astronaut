# Hang-Astronaut 👨‍🚀🚀

A space-themed word game you play through like a journey. Solve words, earn stars and fly your rocket from Earth to the galaxies.

**[Play it in your browser](https://mkmutaki.github.io/Hang-Astronaut/)**, on a computer or a phone.

![The journey map, with a rocket flying between destinations](docs/map.jpg)

| Playing a word | Reaching the next level |
| --- | --- |
| ![An astronaut on a crane beside a half-guessed word](docs/play.jpg) | ![The level-up screen with three stars and fireworks](docs/level-up.jpg) |

## How to play

- Guess the word one letter at a time. Each wrong guess adds a part of the astronaut, and six wrong guesses end the word.
- Solve five words to clear a destination and unlock the next of seven.
- Earn up to three stars per word. Fewer wrong guesses earn more.
- Pick a difficulty before you set off. Each one keeps its own score, stars and streak, and a destination you unlock in one is open in all three.
  - **Easy:** the clue is always showing.
  - **Medium:** two free clues for every five words you solve, shown as light bulbs that go dark when used.
  - **Hard:** no clues.
- Losing a word only ends your streak. Your progress is safe.
- Everything is saved in your browser, even a half-finished word.

## How it's built

Plain JavaScript modules with no framework, [Tailwind CSS](https://tailwindcss.com) for the base styles and [anime.js](https://animejs.com) for the swinging astronaut.

| File in `src/js` | What it does |
| --- | --- |
| `levels.js` | The seven destinations, 84 words and their clues |
| `engine.js` | The rules: guesses, clues, stars, difficulty and unlocking |
| `storage.js` | Saves progress, and recovers from damaged or blocked storage |
| `map.js` | The journey map and the rocket's flight |
| `bulbs.js` | The light bulbs that stand for clues |
| `effects.js` | Rocket launches and fireworks on a canvas |
| `rig.js` | The astronaut animation |
| `main.js` | Connects the rules to the screens |

The animations switch off for players who ask their device for reduced motion.

## Run it yourself

```sh
npm install
npm start      # serves the game at http://localhost:8080
npm test       # checks the rules and saved progress
npm run watch  # rebuilds the styles as you edit src/style.css
```
