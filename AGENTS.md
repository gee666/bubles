# Project guidelines

## What this project is

A collection of small browser games where the art matters as much as the gameplay. Each game should be beautiful enough to win an award for its visuals. A game that plays well but looks plain is not finished.

## Quality bar

- Treat every game as a work of art. Composition, colour, light and motion all get the same care as the rules and the controls.
- Draw everything in code so it can move. Use shaders, canvas drawing, SVG or DOM animation. Avoid static images.
- Animate backgrounds too. A background is part of the artwork, not filler behind the game. Skies drift, light shifts, water ripples, leaves sway.
- A static picture is acceptable as a background only when there is a good reason for it. In that case, add animated layers on top, such as moving light, glow, particles, mist or shadows, so the scene never looks frozen.
- Keep motion calm and readable. Animation should support play and never hide game pieces or distract from them.
- Keep performance in mind. Animations must stay smooth on phones.

## House style

The whole collection shares one look: hand-painted 2D animation backgrounds, in the tradition of Irish animated feature films such as Song of the Sea. Use it for new games, for generated pictures and for code-drawn scenes alike.

- Flat graphic shapes with simple geometric design. Hills, clouds, waves, trees and animals are built from circles, arcs and ovals.
- Celtic spirals, triskeles and knots are worked into the shapes themselves: a wave curls into a spiral, a stone carries a carved one, smoke rises as one.
- Every shape is filled with visible watercolour washes, blooms and paper grain. No flat digital fills and no glossy gradients.
- Linework is thin and delicate, like pencil. No heavy outlines.
- Light is soft and glowing: a moon, a lantern, fireflies, a sun inside concentric rings.
- Perspective is flattened, like a storybook page.
- The mood is quiet and poetic. Leave breathing room. A few well-placed things beat a crowded scene.
- Each picture keeps to a small palette of muted, harmonious colours with one warm accent, usually cream or soft gold.
- Never photorealistic, never 3D, never busy or noisy, no lettering.

When generating a picture with image_gen, describe the scene first, then add this style paragraph as it is:

    Style: hand-painted 2D animation background art in the tradition of Irish animated feature films: flat graphic shapes with simple geometric design, circles, arcs and Celtic spiral motifs; visible watercolour washes, blooms and paper grain inside every shape; thin delicate pencil-like linework; soft glows; flattened storybook perspective. Elegant, quiet, poetic, lots of breathing room. Not photorealistic, not 3D, no busy clutter, no heavy outlines.

Then add a palette line of four or five named colours. The six pictures in `games/keepsake/pics/` were made this way and are the reference.

## Text

- Keep text to a minimum. The picture and the play should explain the game, not paragraphs.
- A start screen has the game's name, one short line at most, and a button. A win or game-over screen has a heading and the score.
- Notes during play are a few words, shown briefly. Teach a rule once, in one short line, at the moment it first matters.
- Text must never overflow its box or cover the game pieces, on any screen size.

## Sound

- Every game has two kinds of sound, and the player controls them separately: background sound (music, ambience) and game sounds (what moves and events play).
- Each kind has its own on/off switch and its own volume. The settings are saved and come back on the next visit.
- Use `shared/sound-panel.js` for this. It gives every game the same panel behind the sound button. In the game's audio code, send background sound and game sounds through two separate gain nodes.

## Mobile

- Every game must be mobile friendly. It has to play well with touch alone, on a phone held upright and on its side.
- Lay the game out for the screen it is on. Controls stay within reach of a thumb, and nothing important sits under a notch or the browser's bars.
- Make touch targets big enough to hit, and never rely on hover or a keyboard.
- Test at phone sizes, upright and sideways, before calling a game done.
