# Eternal Bloom

Eternal Bloom is an interactive dedication with three red lilies drawn from procedural WebGL particles. The bouquet contains curved petals, outlined rims, stamens, emerald stems, leaves, and drifting sparks. The 13.2-second opening grows the bouquet before revealing your message.

## Run locally

Use Node.js 22 or later with npm. From the project directory, run:

```sh
npm install
npm run dev
```

Open [the development server](http://127.0.0.1:5173/). In Windows PowerShell, use `npm.cmd` in place of `npm` if your execution policy blocks the PowerShell shim.

To build and serve the static output locally, run:

```sh
npm run build
npm run preview
```

Open [the production preview](http://127.0.0.1:4173/). The static files are generated in `dist/`.

## Personalize the gift

Edit [src/config.js](src/config.js).

| Setting | What it changes |
| --- | --- |
| `recipientName` | Fills in “For You, [name]” when set. Leave it blank to use `title`. |
| `senderName` | Adds a signature when set. |
| `openingMessage`, `mainMessage`, `closingMessage` | Change the message shown at each stage. |
| `flowerCount`, `colors` | Adjust the composition and palette. The default layout is arranged for three flowers. |
| `particles`, `bloomStrength` | Set the target particle budgets and highlight intensity. |
| `animationDuration`, `cameraRotationSpeed` | Set the opening length in seconds and the idle rotation rate. |
| `music`, `hearts` | Control audio and the heart burst. |

Touch or drag a lily to flex its petals and stem. Drag the sky to turn the bouquet. Use the wheel or two fingers to zoom. Replay restarts the opening, and Skip intro reveals the bouquet immediately. With reduced motion enabled, the reveal is immediate and ambient swaying is disabled. Zoom and drag remain available.

The `touch` settings in [src/config.js](src/config.js) control the stiffness, damping, and displacement limits for stems, flower heads, petals, and leaves. `petalRadius` controls how much of a petal moves around the contact point.

## Music

For local playback, place your legally obtained MP3 of Perfect by Ed Sheeran at `public/assets/music/perfect.mp3` and restart Vite if it is running. Click **Touch to Bloom** to start playback with the bloom. The track fades in over three seconds to 45% and loops. Click the track indicator to mute or resume. The indicator appears when the browser can load the track. Set `music.enabled` to `false` to disable audio.

Git ignores the local MP3. Vite copies files from `public/` into `dist/` during a build, so keep any build containing the local track private.

Production uses `Music_url`. In your Vercel project, open **Settings → Environment Variables**, add `Music_url` with a direct HTTPS URL to an audio file you have permission to stream, and select **Production**. Select **Preview** too if you want music on preview deployments. The URL is public in the client bundle and takes effect on the next build. A missing or invalid production URL leaves the site silent.

## Living garden controls

Tap a lily to send a color wave from the contact point. Hold for about two seconds to reveal the hidden dedication. Drag across a petal to move the glow with your finger. Drag empty space to orbit and leave a short trail. Double-tap or double-click empty space to restore camera framing, or use the reset-camera button.

The palette button cycles the most recently touched flower, or the first flower before any touch. The butterfly button toggles the creatures. Tapping a butterfly makes it take flight. Resting butterflies can recolor a flower when they land.

| Setting in `config.garden` | Effect |
| --- | --- |
| `butterflyCount`, `butterflies` | Set the count and each species' wing and edge colors. The `palette` field selects a flower palette by its zero-based index. |
| `flapSpeed`, `landingInterval`, `butterflySensitivity` | Control wing flaps, time between later landings in seconds, and the cursor reaction radius in world units. Set the landing interval to zero to disable scheduled landings. |
| `fireflies`, `wind`, `petalMotion` | Adjust the firefly population and ambient motion. |
| `palettes`, `colorDuration`, `idleColorCycle` | Change the named palettes, wave duration in seconds, and optional slow idle cycling. |
| `ripple`, `displacement`, `trail` | Adjust contact glow, local particle displacement, and trail particle density. |
| `dew`, `fallingInterval` | Toggle dew drops and set the time between falling petals. Use zero to disable falling petals. |
| `surprise`, `cameraDamping` | Customize the hidden dedication and camera response. |
| `mobile` | Set butterfly and firefly caps and the trail pool capacity for smaller or lower-capability devices. |

Reduced motion disables ambient flight and wind, reduces firefly animation, and keeps manual flower interactions available. The `hearts` setting controls the visible heart effects. Adding or moving the local audio file requires restarting Vite or rebuilding so the app can detect it.

Run the interaction and geometry checks with `node --test test/touch.test.js`.

## Deployment

Build from the project root and publish the contents of `dist/`. Relative URLs in the Vite configuration support hosting at a domain root or below a repository path.

- **Vercel.** Import the repository, select the **Vite** preset, and set the project root to the folder with `package.json`. Use `npm run build` and output directory `dist`.
- **Netlify.** Import the repository and set the base directory to the folder with `package.json`. Set the build command to `npm run build` and the publish directory to `dist`.
- **GitHub Pages.** Open **Settings → Pages** and select **GitHub Actions**. In the workflow, set up Node.js, run `npm install` and `npm run build`, upload `dist` with the Pages artifact action, and deploy it with the Pages deployment action. If you commit an npm lockfile, use `npm ci` in CI. Follow the [Vite static deployment guide](https://vite.dev/guide/static-deploy.html#github-pages) for a complete workflow.

## Troubleshooting

- For the static dedication fallback, check that the browser and graphics driver support WebGL 2 and that hardware acceleration is enabled.
- For a blank page after deployment, serve the build over HTTP rather than opening the file directly. Check that the host published the contents of `dist`.
- For missing music, check the filename and case in development. In production, check that the URL serves browser-playable audio directly and that the build ran with `Music_url` set.
- For slower devices, the renderer selects a smaller initial budget on compact or low-capability hardware and lowers density and resolution when frame times remain high. You can also lower the budgets in `src/config.js`.
