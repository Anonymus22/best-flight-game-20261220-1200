[![make.fun](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/c/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/Anonymus22/best-flight-game-20261220-1200/rank.svg)](https://make.fun/c/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/Anonymus22/best-flight-game-20261220-1200/reward.svg)](https://make.fun/c/best-flight-game-20261220-1200)

# ASHFALL BOMBER - Valley Fire Patrol

A dusk water-bomber flight game. Six fires are racing through a pine
valley toward four lit cabins. You fly Fire 7, a yellow twin-prop
amphibian: skim the lake low to scoop a tank of water, line up the
glowing drop reticle over a fire, and let the load go. Put every fire
out and land back at the valley strip before the five-minute dusk
timer runs out.

The sortie is a chain of decisions: a full tank is heavy and draggy,
scooping too fast or too slow does nothing, working low over a fire
cooks the hull, a crosswind pushes every drop sideways, fuel burns
with throttle, and stalling on final approach is its own emergency.
Landing on the strip refuels and patches the hull, so a damaged
bomber can go back out. The debrief awards 1-3 stars for cabins
saved, time remaining and hull condition.

## How to play

- **A / D** or **mouse** - bank and turn
- **Arrow Up / Arrow Down** - climb and dive
- **W / S** (or Shift / Ctrl) - throttle up / down
- **SPACE** or **click** - drop the water load
- **P** pause, **R** restart, **M** mute

Take off with W, rotate past 65 kt, follow the diamond marker to the
lake, skim it below the treeline at a steady speed to fill the tank,
then follow the marker to the nearest fire. The blue ellipse on the
ground is where your load will land - lead the fire, mind the wind.
When all six fires are out, land on the lit strip to finish.

## Run it

```sh
node serve.ts
# open http://localhost:8080/
```

No build step and no network: `game/index.html` plus plain canvas
JavaScript, all art drawn in code and all sound synthesized live with
WebAudio. Screenshot scenes are staged with `?shot=cover`, `?shot=title`,
`?shot=play` and `?shot=end` (see `shots.json`).

## Layout

- `game/world.js` - the valley: terrain height, lake, strip, cabins, fires
- `game/flight.js` - flight model: tank, fuel, hull, stall, scoop, drop, landing
- `game/render3d.js` - painter 3D: dusk sky, terrain, pines, fire, the bomber
- `game/hud.js` - lit dials, compass tape, bars, minimap, title, debrief
- `game/audio.js` - synthesized engine, wind, water and radio blips
- `game/main.js` - input, sortie state machine, particles, objectives
- `main.ts` - hand-in: copies `game/` + `screenshots/` out, writes the dossier
- `serve.ts` - tiny static server for local play
