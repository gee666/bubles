# Bubles

A bubble shooter in five painted worlds. Play it at https://gee666.github.io/bubles/

The rules are the ones from the old Bubble Shooter. The board is 17 orbs wide. Three or more of a colour pop, and anything left hanging falls. Shots that pop nothing use up a firefly. When the fireflies run out, new rows come down from the ceiling and you get one firefly fewer next time. Clear a colour off the board and it stops appearing. Clear all six to win. Let the orbs reach the dashed line and you lose.

On an upright phone the board is 11 orbs wide with bigger orbs, and up to 19 rows deep, so it fills the screen.

The score runs backwards. You start with 1,000,000 points. Every popped orb costs 10 and every fallen one costs only 5, so dropping a big cluster is the cheap way to clear the board. Only a cleared board counts, and what is left of the million is your score. The browser keeps your cleared boards, and the corner of the screen shows your best and how far ahead of it you still are.

You can fire again as soon as a shot has landed. The orbs it matched go on unravelling and falling while the next one flies, and so do new rows sliding down from the ceiling.

When the last orb is gone, threads in all six colours come up out of the grass and wind themselves into one ball of yarn. Start the next game and it unwinds through the top of the picture.

What is different is how you watch it.

- Every picture is drawn by code at run time. There are no image files in the repo. The sky and the orbs are fragment shaders, so they move all the time. The trees, roofs, reeds and animals are painted onto canvases with a small watercolour routine in `src/paint.js`, then swayed and animated in 3D.
- The board is a flat sheet hanging in a 3D scene. The camera has eight seats around it: from the side, from under the orbs, from above, far and flat, close and wide. It holds one for four shots, then glides to the next. Aiming works from every seat because the guide dots follow the real path.
- Each world starts as a grey-brown underpainting. Every pop lets a little more colour in.
- The world changes only when you ask. There is one bubble per world down the left side of the screen; on a narrow screen they are behind the round button at the top right. Click one and the world changes. The orbs lift off into a flock, the camera flies once around them, the old scenery falls flat and the next one stands up. The orbs come back as something else: fruit, water drops, paper lanterns, spores, small moons.
- A shot turns into a blob of wet paint while it flies and dries when it lands.
- The orbs are knitted. A matched orb unravels from the bottom, one row at a time, into one long thread that falls to the grass.

## Run it locally

No build step. Serve the folder with any static server and open `index.html`.

    python -m http.server 8000

Before committing, run `node tools/stamp.mjs`. It puts a content hash on every module URL and writes the same hash to `version.json`. An open page fetches that file past the cache when you come back to it. If the hash is newer it reloads itself, or during a game it shows a note you can tap.

Add `?debug` to the URL for a few console helpers on `window.__dbg`.

## Files

- `src/main.js` is the game, the camera and the render loop.
- `src/shaders.js` has the GLSL for the sky, the scenery layers and the orbs.
- `src/worlds.js` describes the five worlds and paints their scenery.
- `src/paint.js` is the brush kit.
- `src/yarn.js` is the thread that comes off an unravelling orb.
- `src/finale.js` is the ball of yarn at the end of a won game.
- `src/audio.js` synthesises all sound with Web Audio.
- `vendor/three.module.min.js` is three.js r160.
