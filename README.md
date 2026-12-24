# LUNGSOD: Street Legends

An original, GTA-inspired open-city action game for mobile and desktop browsers.
Everything here is made from scratch for LUNGSOD: no GTA names, artwork, audio or
station brands are used. Runs fully offline, with no build step.

## Run it

Open `index.html` directly, or serve the folder:

```sh
# from /public
npx serve lungsod        # or: python3 -m http.server
```

Then open the page on a phone (landscape) or desktop. A tiny Node server is handy
if your browser blocks local files.

## The game

- **3D open city** built with three.js: nine-by-nine blocks of buildings, parks,
  parking lots, a market, an airport and an east harbor, all synced with the
  gameplay logic.
- **Realistic look:** ACES filmic tone mapping with sRGB output, a warm sun
  casting soft shadows that follow the player, cool sky fill light and haze;
  procedural asphalt, paving, grass and sea textures; a painted gradient sky
  dome with clouds and sun halo; detailed window facades with sills, mullions,
  reflections and blinds; corner piers and floor ledges; stone plinths,
  faceted leafy trees, instanced street lamps, glossy car paint and animated
  water. Shadows scale with the Quality setting (High 2048px, Balanced
  1024px, Performance off).
- **GTA V-style third-person chase camera** by default (orbit around your
  character, smooth boom that pulls in when a building would block the view,
  speed/nitro FOV kick), with a **first-person FOV camera** (eye-level on foot,
  bumper/cockpit cam in vehicles) you can switch to in Settings > Display. Drag
  the right side of the screen (or use `← →`, `Q / C`) to orbit and pitch the
  camera.
- **3D character & vehicle animation:** articulated rigs with knees and elbows,
  speed-scaled walk/run cycles, idle breathing, sprint/dash lean, pistol aim
  with recoil kick, hurt flinch, panic flailing and knockout tumbles. Cars get
  spinning wheels, steering front wheels, body roll in corners, brake dive and
  throttle squat; motorcycles lean hard into turns; planes bank/pitch, spin
  props and retract gear; boats bob, lift their bows and lean; police lightbars
  alternate and nitro throws exhaust flames.
- **Rides:** cars (sedan, hatchback, taxi, van, jeepney, sports, police cruiser),
  a **motorcycle**, the **eroplano** at the airfield and the **barko** at the
  harbor. Steal moving traffic or police cars for a wanted level.
- **Missions:** a five-job campaign (Halo-Halo Run, Jeepney Shift, Balut Express,
  Market Trouble, Fiesta Escape) with briefs, timers, fights and a getaway.
- **Guns and heat:** shooting, auto-aim (toggleable), wanted stars, police
  cruisers and siren, hospital respawn.
- **Cash:** jobs, dropped thugs, hidden gold stashes and a city-explorer bonus.
- **Radio:** four original stations (BARANGAY BEATS 98.7, ADOBE FM 102.3,
  PULSE FM 104.5, RADYO LUNGSOD 105.9) with procedural music and DJ-style show
  listings.
- **Pause menu:** map, job brief, stats, radio, on-demand shows, settings
  (audio, display, gameplay, saving & startup) and controls reference.
- **Save progress:** cash, mission, stashes and settings are stored in
  `localStorage`.

## Controls

| Action | Touch | Keyboard |
| --- | --- | --- |
| Move / drive | Left-side stick | `W A S D` (arrows drive in a vehicle) |
| Look around | Drag the right side | `← →`, `Q / C` |
| Dash / nitro | `DASH` button | `Shift` |
| Shoot | `SHOOT` button | `Space` |
| Ride / carjack / exit | `RIDE` button | `E` or `F` |
| Next radio station | Radio chip (in a vehicle) | `R` |
| Pause menu | `PAUSE` button | `Esc` or `P` |

Gameplay is landscape-only: turning the phone to portrait shows a rotate gate.

## Files

```
index.html          markup: HUD, title, pause menu, modal
css/style.css       all UI styling (San Andreas-inspired HUD and menus)
css/fonts*.css      self-hosted Barlow / Racing Sans One faces
js/config.js        world constants and helpers
js/audio.js         WebAudio synth: SFX, engine, siren, radio stations
js/world.js         city layout, collision, minimap, POIs
js/vehicles.js      cars, motorcycle, plane, boat logic and spawning
js/characters.js    player, pedestrians, thugs, bullets, particles
js/missions.js      campaign data, markers and objective tracking
js/render3d.js      three.js renderer, city meshes, 3D animation, chase/FP camera
js/game.js          main controller: input, HUD, pause menu, saves
js/vendor/three.min.js  three.js r149 (MIT)
```

The game tries 3D first. If a browser cannot start WebGL, it automatically falls
back to the classic 2D top-down view so the game still runs; the stats panel in
the pause menu shows which view is active.

## Credits

- Fonts: Barlow (OFL), Racing Sans One (OFL).
- 3D engine: three.js r149 (MIT).
- Everything else: original LUNGSOD art, code and procedural audio.
