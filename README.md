# Mini Games Collection

Small games that run in the browser. Every picture in them is drawn by code while you play. Play them at https://gee666.github.io/mini-games-collection/

The front page has one card per game. Tap a card to play. The round button with four dots, in the top corner of a game, brings you back.

You can install the collection on a phone. On Android, Chrome shows an Install button on the front page. On an iPhone or iPad, open the site in Safari, tap Share, then Add to Home Screen. It opens full screen from its own icon. Games you have opened once also start without a connection.

## The games

### Bubbles

A bubble shooter in five painted worlds. The rules come from the old Bubble Shooter. Three or more of a colour pop, and anything left hanging falls. A shot that pops nothing uses up a firefly. When the fireflies run out, new rows come down from the ceiling. Clear all six colours to win. Let the orbs reach the dashed line and you lose.

The score runs backwards. You start with 1,000,000 points. A popped orb costs 10 and a fallen one costs 5, so dropping a big cluster is the cheap way to clear the board. Only a cleared board counts.

The board hangs in a 3D scene and the camera moves between eight seats around it. The skies and orbs are fragment shaders. The trees, roofs and animals are painted onto canvases with a small watercolour routine. The orbs are knitted, and a popped one unravels into a thread that falls to the grass. On an upright phone the board is 11 orbs wide instead of 17. There are more notes at the top of `games/bubbles/src/main.js`.

### Foxfire

Lines, the old game of five in a row, played with wisps in a night forest. Tap a wisp, then an empty cell it can reach. Five or more of a kind in a row, column or diagonal leave the board. Each move that clears nothing grows three new wisps, and small buds show where they will come up and in which colour. The pale moon wisp fits any colour. The game ends when the board is full.

Five wisps score 10, six score 18, seven 28. One move can be taken back. The board is saved after every move, so you can close the page and carry on later.

A moving wisp melts, flows along its path as a stream and pulls itself together at the other end. Cleared wisps fly off as fireflies and stay in the forest for the rest of the game. Foxes sleep beside the board and walk about now and then, and more of them come as the score grows.

It is one 2D canvas. The forest is painted once per screen size and the moving parts are drawn over it. Each fox is a small rig of joints whose poses blend into each other. There are more notes at the top of `games/foxfire/src/main.js`.

## How the repo is laid out

    index.html              the front page
    src/main.js             front page: the sky, the cards, the install button
    src/games.js            the list of games shown on the front page
    src/art.js              the moving picture on each card
    shared/storage.js       saved data, kept apart for each game
    games/<id>/index.html   one game, loads games/<id>/src/main.js
    manifest.webmanifest    makes the site installable
    sw.js                   service worker: network first, cached copy when offline
    icons/                  app icons, drawn from icons/icon.svg
    tools/stamp.mjs         puts a content hash on every module URL

There is no build step. GitHub Pages serves the `master` branch as it is. Every path is relative, so the site works under any folder name.

## Run it locally

Serve the repo root with any static server and open http://localhost:8000/.

    npx http-server -p 8000 -c-1 .

Before committing, run `node tools/stamp.mjs`. It hashes the front page and each game and puts the hash on their module URLs, so browsers fetch new code after a deployment. It also writes the hash to `version.json` next to each page. An open game checks that file when you come back to it. If the hash is newer it reloads itself, or during a game it shows a note you can tap.

Add `?debug` to the Bubbles or Foxfire URL for a few console helpers on `window.__dbg`.

## Adding a game

1. Make a folder `games/<id>/` with an `index.html` that loads `src/main.js` as a module. Copy the `<head>` lines for the manifest, theme colour and apple-touch-icon from `games/bubbles/index.html`, and the snippet at the bottom that registers `../../sw.js`.
2. Give the page a way home. Bubbles uses a button that goes to `../../`.
3. Save scores through `shared/storage.js`. It keeps each game's data under `mini-games:<id>:<key>` in localStorage, so games never overwrite each other.

       import { gameStorage } from '../../../shared/storage.js';
       const store = gameStorage('my-game');
       store.set('best', 1200);
       store.get('best', 0);

4. Add an entry to `src/games.js`. Its `best` function gets the same store and returns the line shown on the card.
5. Optionally add a picture for the card to `src/art.js`, under the game's id. Without one the card shows the game's colours and the first letter of its name.
6. Optionally add a shortcut to `manifest.webmanifest`, so a long press on the app icon offers the game.
7. Run `node tools/stamp.mjs`, commit and push.

## Licence

MIT. three.js r160 is in `games/bubbles/vendor/` under its own MIT licence.
