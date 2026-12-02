# Bubles

A bubble shooter in five painted worlds. Play it at https://gee666.github.io/bubles/

The rules are the ones from the old Bubble Shooter. The board is 17 orbs wide. Three or more of a colour pop for 10 points each, and anything left hanging falls for 20. Shots that pop nothing use up a firefly. When the fireflies run out, new rows come down from the ceiling and you get one firefly fewer next time. Clear a colour off the board and it stops appearing. Clear all six to win. Let the orbs reach the dashed line and you lose.

On an upright phone the board is 11 orbs wide with bigger orbs, and up to 19 rows deep, so it fills the screen.

What is different is how you watch it.

- Every picture is drawn by code at run time. There are no image files in the repo. The sky and the orbs are fragment shaders, so they move all the time. The trees, roofs, reeds and animals are painted onto canvases with a small watercolour routine in `src/paint.js`, then swayed and animated in 3D.
- The board is a flat sheet hanging in a 3D scene. The camera has eight seats around it: from the side, from under the orbs, from above, far and flat, close and wide. It holds one for four shots, then glides to the next. Aiming works from every seat because the guide dots follow the real path.
- Each world starts as a grey-brown underpainting. Every pop lets a little more colour in.
- When a colour is cleared the world changes. The orbs lift off into a flock, the camera flies once around them, the old scenery falls flat and the next one stands up. The orbs come back as something else: fruit, water drops, paper lanterns, spores, small moons.
- A shot turns into a blob of wet paint while it flies and dries when it lands.
- The orbs are knitted. A matched orb unravels from the top, one row at a time, into one long thread that falls to the grass.
- A kitten lives on the grass and plays with the fallen thread. Points fill the ring over its head: 200 for the first jump, 50 more for each one after, up to 450. When the ring is full, click the kitten and then click where it should jump. It lands on the first orb in that direction and unravels 4 to 9 orbs around it.

## Run it locally

No build step. Serve the folder with any static server and open `index.html`.

    python -m http.server 8000

Before committing, run `node tools/stamp.mjs`. It puts a content hash on every module URL so browsers pick up new code without a hard reload.

Add `?debug` to the URL for a few console helpers on `window.__dbg`.

## Files

- `src/main.js` is the game, the camera and the render loop.
- `src/shaders.js` has the GLSL for the sky, the scenery layers and the orbs.
- `src/worlds.js` describes the five worlds and paints their scenery.
- `src/paint.js` is the brush kit.
- `src/yarn.js` is the thread that comes off an unravelling orb.
- `src/kitten.js` is the kitten: a small skeleton posed from keyed actions, redrawn every frame and finished by a watercolour shader.
- `src/audio.js` synthesises all sound with Web Audio.
- `vendor/three.module.min.js` is three.js r160.
