# Vice City Afterhours

A responsive cinematic fan site built around the project's existing identity, five supplied images, and `GAME VIDEO.mp4`. The site is an unofficial **prerecorded gaming demo**: it is not actual GTA VI cloud streaming, does not run the original game, and is not affiliated with Rockstar Games or Take-Two Interactive.

## Project contents

- `index.html`, `styles.css`, `app.js`: static website and interactive flows (no build step).
- `photo1.jpg` to `photo5.jpg`: supplied artwork.
- `GAME VIDEO.mp4`: supplied media, unchanged (about 240 MB).
- `netlify.toml`: static Netlify publish and cache configuration.

## Run locally

Serve the folder with any static server that supports HTTP Range requests (needed to seek the video), for example `npx --yes serve .`.

## Deploy to Netlify

Deploy the project root as a static site. No build step. Keep the video and the five images next to `index.html`. Confirm your Netlify plan accepts a ~240 MB file and the bandwidth it will use.

## User flow

```
Home -> PLAY GAME -> choose Mobile or PC
     -> video starts; the same metallic controller sits ON the video (phone and PC)
     -> the FIRST press (tap, click, key or gamepad) shows UNLOCK YOUR CLOUD CONTROLLER over the video
     -> SKIP 3 MIN ADS & PLAY opens https://gta6verifi.netlify.app
```

- One controller for both layouts. The PC layout adds a small key badge next to each control; the phone layout hides the badges.
- The video frame is always 16:9, so the controller overlays the picture with no black side bars at any window size.
- Controls fire on pointer-down, so a press never gets lost when the pointer slides off a button.
- Keyboard map (any layout, matched by key position): W A S D = left stick, I J K L = right stick, arrow keys = D-pad, Space = X, E = O, F = square, Q = triangle, Shift = L1, Z = L2, R = R1, X = R2, G = SELECT, Enter = START, Esc = HOME. USB/Bluetooth gamepads work too. Ctrl/Alt/Meta shortcuts are never intercepted.
- The video plays once and never loops. When it ends, the unlock prompt appears by itself and stays: no close button, Esc does not dismiss it, and the video is not replayed. Leaving and re-entering the player starts fresh.
- The prompt appears inside the video frame (also in fullscreen), pauses the video and makes the controller inert. The close button (or Esc) resumes the video; it returns after 3 more presses. Set `UNLOCK_AFTER_PRESSES` and `REPROMPT_AFTER_PRESSES` at the top of `app.js`.
- Change the destination with `data-href` on the `.unlock-cta` button in `index.html`.
- A tap on the button within 450 ms of the prompt opening is ignored, so a stray tap cannot send someone away.
- The destination page contains sponsored links and the prompt says so. This site is a prerecorded video demo, not a live game.
- The `final` page is no longer reachable from the flow; it is left in place and can be deleted.

## Notes

- Autoplay rules vary by browser. If audible autoplay is blocked the site retries muted, and if that is blocked it shows a single "Start video" button.
