# Fowler Momentum

Third person parkour with Kestrel, in the same universe as Peak Fowler. Browser, Three.js, Vite, TypeScript, single player.

Movement feel and animation quality come first. Content comes after.

## Run it

```sh
npm install
npm run dev      # http://127.0.0.1:5173
npm test         # movement and fight checks, no browser needed
npm run build    # type check and production build in dist/
```

## Controls

| Action | Keys | Controller (Xbox names) | Phone and tablet |
|---|---|---|---|
| Move | WASD | Left stick | Left thumb, a stick comes up under it |
| Look | Mouse (click to capture) | Right stick, click to look ahead when nobody is near | Drag with the right thumb, also from a button you hold |
| Sprint | Shift | Click the left stick | Push the stick past its ring |
| Jump, and again in the air | Space | A | Jump |
| Roll while running | Tap C | Tap B or LB | Tap Slide |
| Slide while running | Hold C | Hold B or LB | Hold Slide |
| Roll or slide out of a drop | Tap or hold C just before landing | B or LB | Slide |
| Vault | Run at anything up to waist height | | |
| Climb | Jump at a wall, keep holding forward to pull up | | |
| Wall run | Jump along a dark wall and keep moving along it | | |
| Wall jump | Space at every dark wall, whatever direction you hold. Also shortly before and after touching it | A | Jump |
| On a ledge | Sideways to shimmy, C to drop, away and Space to kick off | | |
| Pause menu, with graphics, sound, controls and the maps | Esc | Menu | Pause button, top left |
| Back to the last gate, or to the current station | R | Hold Menu | Arch, top left |
| New lap from the start | T | In the menu | Hold the arch |
| Janah (knives) or Janahayn (sword) | X | D-pad down | Tap one of the three, top right |
| Unarmed (fists) and back | Tab | View | Tap one of the three, top right |
| Strike, hold for a heavy | Left click or F. Keep pressing for two sets of three | X | Strike |
| Direction of the strike | None: thrusts. Forward: verticals. Left or right: horizontals | Left stick | Stick |
| Guard | Right click or G | RB | Guard, there when somebody is near |
| Target somebody with a mark over them, again to let go. Flick the camera to switch | Q or middle click | Click the right stick, flick it to switch | Lock on, there when somebody is near |
| Side hop or backflip while locked | C | B or LB | Dodge |
| Diving strike | Attack in the air | X | Strike |
| Momentum attacks | Bare hands: strike while running, sprinting, turning, sliding, rolling, jumping or running along a wall. Knives and sword: strike while rolling, sliding or running along a wall | X | Strike |
| Choose bolt, ember or ray | 1, 2, 3, or the mouse wheel | D-pad left, up, right | Tap Spell for the next one. Or hold it and flick left, up or right |
| Cast the chosen spell quickly | Tap E or V | Tap LT, RT or Y | Tap Fire |
| Aim it | Hold E | Hold LT | Tap Aim, tap it again to stop. Strike, Guard and Slide stop it too |
| Fire while aiming. A bolt charges while it is held | Left click, F or V | RT or X | Fire. Dragging from it moves the crosshair |
| Charge a bolt without aiming, on the run or in the air | Hold V | Hold RT | Hold Fire |
| Tuning panel | ` | In the menu, under Settings | In the menu, under Settings |
| Hide or show the list of controls | H | | |
| Go to the other map | M | In the menu | In the menu |

These are what the game starts with. Every key and controller button except Esc and Menu can be changed under Controls in the menu.

The list of controls, the keys on the HUD and the buttons on the screen follow whatever was used last. PlayStation and Nintendo controllers get their own button names.

Sound starts with the Enter button on the loading screen, because browsers do not allow it before the first click, touch or button.

## How it is put together

| Folder | Job |
|---|---|
| `src/config.ts` | Every tuning value. The debug panel is generated from it |
| `src/core` | Clock, and the devices: keys, mouse, controller and touch become one set of wishes for her |
| `src/core/bindings.ts` | Which key or button does what: the defaults, what players change, and what can't be used |
| `src/menu` | The pause menu. What the graphics page sets is in `graphics.ts`, the screen for keys and buttons is `remap.ts`, moving around with a controller is `navigator.ts` |
| `src/loading.ts` | The loading screen and its tips |
| `src/offline` | Keeps the game on the device. `worker.js` runs next to the page, `tools/offline.ts` adds the list of files to it at every build |
| `public` | The app's manifest and icons, copied into the build as they are |
| `src/tuning.ts` | Keeps changed values in this browser, for the menu and the tuning panel |
| `src/sim` | Movement state machine and physics. No rendering in here |
| `src/sim/combat` | Strikes, spells, aiming, opponents and who hits whom |
| `src/sim/course.ts` | Gates, lap time, splits and best lap |
| `src/physics` | Exact boxes and bent walls, ray, sphere and capsule queries |
| `src/level` | The maps. `maps.ts` lists them, the first one is where a new player starts |
| `src/level/peak*.ts` | The training grounds: the line she runs and the course along it (`peak.ts`), the shape of the mountain (`peakGround.ts`), ruins, rocks and the practice corner (`peakRuins.ts`) |
| `src/level/grounds.ts` | Their look: meadow and paths (`meadow.ts`), grass (`grass.ts`), clouds, cliffs, peaks and birds (`skyland.ts`) |
| `src/level/playground.ts`, `citadel.ts` | The night citadel: the course as plain data, and the finished look built from the same parts |
| `src/anim` | Reads the state and poses Kestrel and her opponents. Never writes back |
| `src/render/mood.ts` | Night and day: where the light comes from and the colours of the air. Both maps share every shader |
| `src/render` | Stage, night sky (`night.ts`), day sky (`day.ts`), glow, camera, gates, lap clock, opponents' bodies, daggers, effects, help and the buttons on a phone |
| `src/anim/aim`, `src/render/aim` | Aiming with the gestures of Peak Fowler: her body, and the look of the three spells |
| `src/render/hud` | Health bar, spell select, weapon select and crosshair. The weapons' names are in `weapons.ts`, the look is in `src/hud.css` |
| `src/audio` | Sounds. `cues.ts` says which recording plays when, `steps.ts` what goes with how she moves, `voice.ts` who may speak, `sound.ts` plays them and makes the rest in code. `music.ts` plays the track of a map |
| `src/debug` | Tuning panel and readout |
| `src/version.ts` | The number in the corner of the game. The rule for raising it and what came with each version is in `CHANGELOG.md` |
| `tests/hands.ts` | A controller and two thumbs for tests |
| `tests/bot.ts`, `tests/peakBot.ts` | Run a whole lap of the citadel and of the training grounds with the inputs a player has |
| `assets` | Kestrel and the README that describes her |
| `assets/sounds` | Recordings from Peak Fowler, and those that the scripts in `tools` make |
| `assets/music` | The track of the training grounds |
| `tools` | `bake-sounds.mjs` builds the sounds of this game's own, `cut-steps.mjs` cuts her heels out of public domain recordings, `cut-voice.mjs` cuts Kestrel's shouts out of Rabih's |

Each drawn frame goes through these steps in `src/anim/animator.ts`:

1. Baked clip or blend of clips, sampled at a time the physics decides
2. Inertialization, which absorbs every switch between clips
3. Body layers: lean, counter swing, trailing limbs, knee bend
4. Foot locking and leg IK
5. The arm that holds a bolt while she runs or jumps (`src/anim/bearing.ts`): its hand has a place of its own, the arm bends to reach it, and it leaves and rejoins the run by inertialization
6. Planted hands and feet for tricks, with the body moved until the arms reach
7. Skirt: baked movement plus trailing, hanging, leg contact and solid geometry. It keeps the drawn cloth itself off her legs, steps and slopes, not only its bones
8. Cape: real cloth (`src/anim/cape.ts`), sewn to her suit around the collar, that slides over her body, the skirt, the ground and walls
9. Wings: on the second jump the cloth is drawn as two wings for a moment (`src/anim/wings.ts`, `src/anim/wingMesh.ts`)

Tricks have no baked clip. They are key poses in `src/anim/moves.ts`, written in body language (bend, turn, lean, lift, elbow) and mirrored for the other side. The simulation fixes the contact points when a trick starts, and hands and feet are pinned to them.

The simulation runs in fixed ticks of 1/120 s. Drawing interpolates between ticks.

## Session log

### Session 1: greybox and movement feel

- Playground with every course in greybox: sprint straight, stairs and rooftops, gaps, vault line, ledges, wall runs, drop tower, slides, arena.
- Run, sprint, plant and pivot, momentum through turns, slopes and stairs.
- Jump with a take-off crouch, light apex, heavy fall, early release cut, coyote time, jump buffer, one air jump.
- Follow camera with look-ahead, sprint FOV, wall avoidance and landing dip.
- Measured: 1.65 m full jump, 0.43 s up and 0.36 s down. 6.0 m of distance at a run, 9.3 m at a sprint. Every gap on the course is cleared by a test.

### Session 2: Kestrel and the animation layers

- `kestrel.glb` loads per its README. All 159 bone names, 15 clips and 6 face shapes are checked at start, and a mismatch stops with a clear message.
- The baked clips are the base everywhere. The four runs are lined up on foot contacts measured from the clips, then blended by direction.
- Jumps follow the physics: the rise of the clip is spread over the real rise, the drop over the real drop, so she reaches for the ground on time at any gravity setting. The running jump is mirrored when she takes off from her right foot.
- Every switch goes through inertialization, there is no crossfade.
- On top: stride warping, foot locking, feet on slopes and steps, lean into turns, speed changes and slopes, hip and shoulder counter swing, trailing arms, spine and head, landing knee bend.
- Skirt and cape keep their baked movement and also trail behind turns, hang when she tilts and follow legs that IK moved.
- Measured slip of the locked ankle: median 0.00 m/s at every speed, on stairs, ramps, roofs and in circles. The review below measured the drawn soles as well.

### Session 3: tricks

- Speed vault, two-handed kong for deep blocks, quick hop onto low ones, full mantle, ledge grab with swing, shimmy and kick off, slide, roll.
- Motion warping: a trick is a path through key moments pinned to the obstacle. It starts at the position and speed she arrives with, so any approach meets the edge exactly.
- Hand IK puts the centre of each palm on the edge. When an arm is too short the whole body gives way. Measured palm error while planted: 0.000 m on every trick.
- Free legs lift over the obstacle, slides and rolls rest on the lowest point of her real outline and lie along the slope.
- Skirt and cape stay outside of solid geometry.
- Drops above 4.2 m end in a roll. Tap crouch just before touching down to roll out of smaller ones, or hold it to slide out of them.
- One button for both: a tap (up to 0.15 s, slider `roll.tap`) is a roll, a hold is a slide. Her knees dip the moment it goes down, so she answers before the button knows what it is. Locked on to somebody, she dodges right away.
- She only rolls out of a run or a sprint, from 5 m/s up (`roll.minSpeed`). Standing, walking or behind her guard a tap does nothing. Dodges with a target and the roll out of a big drop don't need that speed.
- A roll out of a sprint keeps 82 % of her speed (`roll.carry`). The ground brakes her a little more while she is on her back (`roll.dip`), and her legs push her back up to it.

### Session 4: wall run and wall jump

- Jump next to a dark wall and she runs along it. It holds her height for 1.25 s, then gravity fades back in. Works on flat and bent walls, the direction follows the curve.
- Meeting a wall head on, she catches it with hands and feet and coils. Jump from there to climb a shaft from side to side.
- Wall jumps plant and compress for 0.07 s first. They also work for a moment after a wall ends. A press just before a wall waits for the contact instead of spending the air jump.
- The same wall cannot be used twice in a row.
- Her run on the wall has its own step cycle on top of the baked run (`src/anim/wallRun.ts`), driven by the way she covers: strides of 2.3 m with a moment of flight between them. The leg that is in front takes the wall first. The ball of the foot lands flat, stays exactly where it is while she passes over it and leaves with the toes of a leg that has opened again. Hips hang out from the wall, sink into each step and rise in between, shoulders turn against the hips, the head stays level. Steps follow her real direction, also when she climbs or sinks.
- For a wall jump one foot takes the wall under her hips, she coils on it, and that leg stretches towards the wall while her body opens into the jump. From a wall she met head on both feet push, each until its leg is straight, and the last one keeps pointing at the wall while she turns round. Off the end of a wall the leg in front lands first.

### Session 5: fight

Both styles are in, Tab switches between them at any time.

- **Daggers and lock-on.** Twin curved daggers, lock-on with a framing camera, a three-hit series that follows the held direction (thrusts, verticals, horizontals, spin to finish), charged heavy, guard with a ward that can break, side hop, backflip, diving strike.
- **Bare hands and feet.** She finds whoever she is heading for. Since the targeting round she can lock on here too. A quick three-hit chain on the spot. Since the playtest it lives from momentum, see below.
- Casts work in both: bolt, lobbed ember, ray. One cast per jump in the air.
- Strikes have wind-up, active and recovery times, a buffer for the next press, and cancel into a dodge only during recovery.
- Kinetic chain: hips start, torso, upper arm, forearm and blade follow, each with its own delay in the panel. The baked cast clips stay underneath.
- Active ragdoll on hits, knockdowns and defeat, for her and for them: 16 joints that muscles pull towards the animation. Inertialization takes her back out of it. The tower drop uses it too.
- Dummies, one slow brute with a slam that marks its spot, one hooded caster that keeps its distance and lobs orbs. Only one of them attacks at a time.
- Feel: hitstop by weight, camera jolt, sliding knockback, blade trails, sparks, a sound for every wind-up, strike, guard and lock.
- No health bars over opponents. The lock marker carries a small arc.

### Session 6: full loop, timer and art pass

**The loop**

- One lap through everything, eleven gates: sprint, stairs and rooftops, gaps, vaults, ledges, wall runs, shaft, drop tower, slides, arena, home.
- The next gate is lit and shows through walls. The one after it glows.
- The way out of the arena opens with one hit on anybody, so the fight belongs to the lap. A bolt in passing counts.
- The clock counts simulated time and splits every tick at the line. Every gate shows the gap to the best lap. The best lap stays in the browser, the panel can forget it.
- R goes back to the last gate with the clock running, T starts over.
- A test runs a full lap with normal inputs and checks that it uses ground, air, tricks, walls, ledges, rolls and slides. It needs 0:56.
- The bent wall now continues the right wall of the pair, the shaft got a balcony, the arena moved onto the way home.

**The look**

- A ruined citadel by moonlight. Pale stone is for running, gold lines mark edges she can grab, dark slate with blue runes is for wall runs, blue lines mark take-offs.
- Built from the same parts as the greybox, so what she touches did not change. "Show greybox" in the panel brings the plain look back.
- All surfaces are made in code when the game loads. No image files. How they are made changed later, see "Graphics like Peak Fowler".
- Lanterns and dark corners are baked once into the stone. Three real lights follow her from lamp to lamp.
- Moon shadows of the whole island are drawn once, the sharp shadow around her every frame.
- Glow, haze, exposure, moon and lanterns have sliders under "Look".
- The resolution drops by itself when most frames take longer than 1/48 s. That can be switched off.
- The camera goes low under beams and through the tunnel, so she stays in the picture.

### Review after session 6

A full review of the game found 50 problems. All of them are fixed, and `tests/review.test.ts` keeps the ones that a test can catch from coming back.

**Movement**

- Two jumps in the wrong rhythm on the side stairs could leave her stuck in the air.
- A standing jump can be steered in every direction, rolls no longer slip sideways off walls, shimmying stops at walls.
- Ctrl is no longer a key for sliding, because Ctrl+W closes the tab. C does it alone.

**Fight**

- Hits fade out of her body in 0.4 s, so the next move is clean. Before, she could roll or strike half limp.
- Holding guard for good now breaks the ward. Holding attack through a dodge charges a heavy.
- Spells and orbs stop at a wall she stands against.

**Animation**

- Soles are measured on the real outline of her boots. Landings touch the ground at once, stairs no longer cut through her toes, even at a sprint.
- At a sprint the sole still passes about 2 cm above the stone while it is planted. A pivot slides for a few frames.
- Skirt and cape stay outside of the ground in slides and rolls. Her thighs no longer come through the skirt in jumps.
- Hands and knees stay outside of the wall when she catches a ledge, and hops no longer yank her body to the edge.

**Camera**

- It cannot enter walls any more, and it does not jump under beams or on the bent wall. Very close to her, she turns see-through.
- When she falls off the island it stays at the edge and watches.

**The rest**

- Crystals, brackets and fire bowls are solid.
- The panel gives the keyboard back to the game after a click, and the lap clock fits into small windows.
- Sounds stop when the tab is hidden.

Not measured yet: the frame rate on a real graphics card.

### After Rabih's first playtest

- The view no longer jumps while the mouse turns it. Chromium on Windows puts the hidden cursor back in the middle of the window whenever it gets near the edge, and that hop could arrive as mouse movement: a jerk of up to a third of the window against the turn, every few centimetres. The game now reads the mouse directly where the browser allows it (`Camera > Read the mouse directly`), and `src/core/mouse.ts` holds back movements no hand can make. The readout shows which way is in use and how many false jumps it dropped.

**Camera and wall jumps**

- The view follows her more calmly: it no longer answers every small change of direction, and between two facing walls it turns to look along the pair.
- Space at a dark wall is always a wall jump. The key into the wall used to eat the push, and a press a moment too early used to spend the air jump. Bright bars in the courtyard and the shaft show where the next wall wants to be hit, and stone answers with dust, a glint and a slap.
- Simulated players with good and bad habits now chain three jumps in most attempts at gaps from 3 to 5 m. Before, two out of three failed. Nobody has tried it by hand yet.

**Weapons and attacks**

- Two sets of three strikes for every direction: none held for thrusts, forward for verticals, left and right for horizontals. The third strike of set one leads into set two and back. 24 with the daggers, 24 more with the sword.
- X swaps the daggers for a curved sword. It is slower, reaches further, hits several opponents in a sweep, and has its own heavy spin and jump attack.
- The sword is the two daggers in one (`src/anim/fusion.ts`, `src/anim/strikes/fuse.ts`). Standing still she coils, leaps into a full turn with her arms open like wings, the blades meet over her head in a flash, and she lands in a cut with the sword. To part them she gathers the sword in front of her and tears it open with a lunge. On the run and in the air the same swing goes through her chest and arms only. It never holds her back: one step and her legs are free, and an attack in the middle of it has the finished weapon at once. `Weapons` in the panel has its length.
- Both weapons are modelled after Rabih's pictures. The daggers are larger than before.
- Every strike is drawn around the moment of the hit: that is where the picture freezes, the blade is on the target, its edge leads and her eyes are on the opponent.
- Side attacks step 0.15 m, before it was 0.75 m each time (`travel` of the horizontals in the panel).
- Blade light is one clean arc per blow (`src/render/slash.ts`). A blade in a hand never flies a clean curve, and light that copies it looks like a wobbly line. So hand and direction of the blade are smoothed on their own, by the way they go and not by time. The arc ends exactly on the blade, looks the same at every frame rate, leaves out the swing back before the cut, narrows to a point where it fades, and goes along with her when she runs. A thin line on its edge keeps it visible from the side. `trails` in the panel has it all, `smooth` 1 shows the raw way of the blade.

**Bare hands: momentum**

What she does decides the attack, and her speed decides how hard it hits.

| She is | Strike gives |
|---|---|
| running | a knee |
| sprinting | a ram, shoulder first |
| turning hard, or striking again right after | a wheel kick |
| rolling | a handspring, both heels |
| sliding | a sliding kick that takes the legs away |
| in the air at sprint speed | a flying kick. She springs off the target and can kick the next one |
| in the air slower than that | the slam, a heel drop. The longer the fall, the harder |
| running along a wall | a kick off the wall |
| standing | the old three-hit chain |

- Damage grows from 1x at 4 m/s to 2.8x at 14 m/s, knockback with it. Fast blows knock down, freeze the picture longer and shake the camera more. The readout shows speed, factor and damage of the last one.
- None of them stops her. The path bends a little towards a target, she keeps nine tenths of her speed, and jump, slide or the next strike take over from there.
- Holding back while springing off a target throws her backwards.
- A dark wall next to the dummies in the arena is there for the kick off a wall.
- `Momentum attacks` in the panel has the rules, each move its own group.

**Knives and sword: out of a roll, a slide, a wall run**

Six attacks, one for each weapon and move (keys in `src/anim/strikes/moving.ts`).

| Out of | Knives | Sword |
|---|---|---|
| a roll | she comes up tearing both knives up and open | she rises with the sword over her head and brings it down with both hands |
| a slide | one full spin on her hip with the knives out, then the slide goes on | a long cut that rises with her out of the slide into the run |
| a wall run | she pushes off into one whirl, both knives around her | she pushes off into a somersault that ends in the cut |

- **They flow.** The roll or the slide keeps running underneath, and the attack grows out of it, hips first. It never starts from a pose of its own.
- **She keeps her speed.** On the ground the stick still steers her, and the run takes over the last step of the blow.
- **They wait for the target.** Within reach the blow comes sooner, further off she holds the wind-up a little, so the blade is on the target when the picture freezes. In a roll it never comes before she is on her feet.
- A strike pressed anywhere in the roll counts. With no room to stand, the sword waits for the end of the low ceiling.
- Her speed adds to the damage by the same rule as for bare hands.
- Off a wall she goes high enough to finish the cut before she lands.
- In the panel: `rollCut`, `slideCut` and `wallCut` for the knives, the same with `sword` in front for the sword, and the waiting under `momentum`.
- `tests/blades.test.ts` plays all six with and without a target, from every distance.

**Weight in the attacks**

The drawn poses say where her muscles want her to be. Everything between them is left to a small body model.

- `src/anim/weight.ts`: springs with gravity on hips, trunk, head, arms, free legs and blades, 240 steps a second. Hips fall no faster than gravity pulls and sink when a foot takes them. A chest that was turning goes on turning. Arms swing through, hang and settle, and the speed of one strike flows into the next. Around the hit the springs pull tight, so the blow lands where it was drawn.
- `src/anim/contact.ts`: around the hit the blade, fist, knee or foot reaches for the real target. The hips lean in first, then the limb.
- Planted feet turn on the ball of the foot when the hips turn, and the heel comes up.
- Flying kicks and slams follow real gravity. A flying kick is thrown at its target once, a slam hangs for a moment and then falls faster and faster.
- `Weight in attacks` in the panel has it all. `swing` at 0 shows the bare poses.

**Every attack redrawn**

The poses at the moment of the hit were fine, the way between them was stiff. All 24 dagger strikes, 24 sword strikes, the fists, both charged attacks and both plunges are drawn again on top of the weight system.

- Each strike loads first: hips sink and turn away, weight goes to the back foot. Then the hips lead, chest, arm and blade follow, and she drops into the front foot after the hit.
- The end of one strike is the wind-up of the next one, so a chain runs in circles and figure eights.
- She steps into her blows. Long steps lift the foot higher, finishers end in a wide stance, some strikes leave the ground.
- A thrust or a punch comes back at once. No arm stays stretched out.
- The plunges are timed by the height that is left to fall, so the blade comes over at the right moment from any height.
- Frame data moved by one to three frames for a few strikes (`thrust`, `chop`, `sweep` and `heavy` of the daggers).

**Cape and skirt**

- The cape is real cloth now (`src/anim/cape.ts`): two tails of threads, sewn on around her collar, 240 steps a second. It hangs, trails, flutters in the wind of her run and slides over her body, the skirt, steps and walls. It replaces the cape baked into the clips.
- `Cape` in the panel has its length, width, weight, air drag, flutter and stiffness.
- The skirt keeps its baked movement, and the drawn cloth is pushed off legs, steps and slopes (`src/anim/skirt.ts`). On stairs and ramps it used to cut up to 24 cm into the stone, now it stays out.
- On stairs her body rides the slope of the flight. It used to lag half a metre behind and sink into the steps, which folded her legs up to her chest.
- The cape lies on the skirt as it is drawn (`SkirtShape` in `src/anim/capeBody.ts`), so the skirt does not come through it when a jump throws it up.
- Weak spot: after a crouch roll down the stairs one panel of the skirt puffs up for about 0.2 s.

**Second round on every attack**

Each attack was looked at again picture by picture by somebody who had not drawn it, and then corrected.

- Crouches and wind-ups that the springs used to swallow are in the picture now, and wind-ups no longer snap.
- Blades, both of them where both strike, touch in the frozen picture of nearly every hit. Thrusts run on a line to the target and come back along it.
- Arms and blades keep clear of her own body. Elbows load and unfold instead of swinging like poles.
- A step lifts higher the longer it is, the ground she covers meanwhile included.
- The third dagger thrust and the third vertical cut wind up 2 frames longer, to make room for the crouch.
- Still weak: feet glide a few centimetres in some long steps, the sword plunge from a great height leaves its target early, and in the fist kick she looks about 15 degrees past the target.
- The skirt lies down flat when she falls and rises with her (`tests/cloth.test.ts`). On steps up to half a metre of it can still stand up in the worst falls, and a leg shows through for a few pictures in fast kicks.

**Slides and rolls**

- Two of each that take turns (`src/anim/low.ts`, keys in `src/anim/lowMoves.ts`): a shoulder roll and a dive roll, a slide on the hip and one side on with a leg reaching ahead.
- They are curves through the key poses whose speed and acceleration never jump. The keys of a strike rest at every turning point, which is right for a blow and makes a roll look like a row of held poses.
- How high her hips are is worked out once while the game loads, from the lowest point of her outline at each moment, and then rounded off. Taken picture by picture, that height threw her hips up and down by up to 40 cm as hand, shoulder and hip took turns on the ground.
- **Both rolls were redrawn so that a body could do them.** Before, both feet left the ground at once, she came down on the crown of her head, lay flat with her legs up and was lifted onto her feet by nothing.
  - **Shoulder roll:** a deep step, both hands on the ground, chin to her chest. The weight goes over the arm to the back of one shoulder and across a round back to the other hip.
  - **Dive roll:** off one foot, hands first, the elbows give way under her weight, and she rolls on from the back of her shoulders. The jump into it is lower.
  - Her head never carries her: it stays 13 cm off the ground or more. A foot is under her before she sits, her trunk comes forward over it, and it pushes her up into her first step.
  - They take 0.7 s instead of 0.54 s (`roll.time`), because a back can't roll over the ground that fast.
- **Both rolls hold on to the ground.** Rabih asked for them to follow the rule for every animation: the baked run untouched, hands and feet planted by IK, motion warping, inertialized blends. Measured before: no foot stood on the ground as she went down, her hands slid at 1 to 2 m/s, and one foot skated at 9 m/s as she got up.
  - **Planted** (`src/anim/rollHolds.ts`, windows in `src/anim/lowMoves.ts`): the foot she runs on stays where the run had put it and pushes. The step, both hands and the feet she gets up on each get a spot on the ground in front of her, on slopes and stairs too, and stay on it. A foot rolls over its ball, a hand with a weapon rests on its fist.
  - **Warped** (`follow` in `src/anim/low.ts`): her body moves ahead of its place and falls back again, so that whatever lies on the ground slides as little as possible. Next to a wall she comes no closer than without it.
  - **Into it** from the exact step on the screen, and she rolls around the side of the foot that is on the ground. **Out of it** the baked run takes over with its own steps the moment the roll ends. Before, the end of the roll was mixed into the run for up to 0.46 s more.
  - An attack out of a roll gets up on the same planted feet.
  - `tests/roll.test.ts` looks at both rolls in a run and a sprint, on even ground, slopes, stairs and with every weapon: what holds on slides less than 0.6 m/s on even ground, and no joint jumps at either end.
- The sliders under `low`: how firmly hands and feet hold on and how early they reach, how much her body follows the ground, how much she leans into a curve, how much she moves in a long slide, how high the dive goes, how much the way of her hips is rounded off, and how long getting up from a slide reaches into the run.
- She gets up over one foot and takes the first step with the other. The cape is back behind her as soon as she sits up. Before, one half of it could hang in front of her after a roll.

**Her head in a run**

- The baked runs hold her head perfectly still: while her chest swings 23 degrees to each side, her face stayed within a quarter of a degree of straight ahead, and in a corner it turned after her body. That looked bolted on.
- `src/anim/gaze.ts` moves it now, on top of the clips and only while she runs. It goes along with her shoulders a little late, nods as each foot takes her weight, and wanders slowly so that no stride looks like the one before.
- The faster she runs, the calmer it gets. A sprinter's head stays level and faces the way while everything below it works. In 7.00 it was the other way round: 10 degrees to each side in a sprint, with a tilt of 9. Now it is 3.5 and 1.5, and her neck takes up the rocking of her body (`steady`, `level`, `calm`).
- Before a corner she looks where she is about to go: eyes first, then the head, then the body. When the body arrives the head is already back in the middle. In a long curve she looks into it.
- Her eyes stay on the way while the head moves. They turn by moving the picture on them, because the model has no bones for them.
- Locked on to somebody her head stays with them. While she casts, strikes, rolls, slides or runs on a wall, those moves keep the head to themselves.
- Sliders under `head`, `tests/gaze.test.ts` measures all of it.

**Her lean shows her speed**

- From hips to head she leaned 16 degrees in a slow run, 16 in a full one and 23 in a sprint. Now it is 13, 17 and 31. The body takes a bit over half of what speed adds, tilting around her feet, and her back takes the rest.
- It follows her real speed and builds up a moment after it, so she sinks into a sprint and comes back up out of it. Sliders under `lean`: `speed`, `curve`, `easy`, `build` and `whole`.
- Her hips had a hitch in every sprint step: the foot she was leaving behind pulled them down a second time. That foot now rolls off early (`stride` in `src/anim/feet.ts`), and her head goes up and down in one wave.
- Her feet no longer lean with her body in a run. That had kept the planted one about 3 cm off the floor in a sprint, now it is under 2.

### Graphics like Peak Fowler

The rendering look of Peak Fowler, brought over to the citadel. Nothing she can touch changed, and nothing about how she moves.

**Stone and wood**

- Seven physically based surfaces, each worked out from a height map in the background while the game loads (`src/level/relief.ts`).
- Joints and cracks have real depth. They shift as the view moves and shade themselves from the moon. This fades out between 9 and 18 m.
- Baked lamps remember where their light comes from, so stone edges and puddles catch it.
- Damp patches, puddles, stains, and a little light thrown back by the ground.

**Air**

- Mist lies on the island only. It parts around her, her opponents, blades, spells and landings (`src/render/mistGrid.ts`). It is dark and thin under roofs.
- Three banks of fog and a flock of birds between the far towers.
- Hot air wavers over fires, and blasts send a wave through the picture.

**Light**

- Spells and hits light up walls, floor and fighters. Walls keep that light from what is behind them.
- She and her opponents reflect the night sky and have a cold edge of light. Her cape, skirt and bodice show threads up close. `dress()` in `src/render/dress.ts` adds all of this to any material.

**Tuning and cost**

- New groups in the panel: `stone`, `mist`, `shading` and `beyond`. Exposure, moon, sky and reflections under `look` got new defaults.
- `shading.full` off is a lighter set for phones: flat joints, mist that stays still, no wavering air, two spell lights.
- On the software renderer of the build machine a frame takes 1.3 to 1.7 times as long as before, depending on the view, and the lighter set takes about 30% off that. It has not been measured on a real graphics card.
- Left out: the sky photo of Peak Fowler, because the drawn sky already has its moon behind the mountains, and its flame shapes for Ember.

### Controller and phone

**Controller**

- Every action has a button now. The triggers and LB have moved since, see `Targeting and the triggers`. A slide goes on for a moment after the thumb left it, so there is time to strike.
- The Menu button has moved since, see `Pause menu, settings and loading screen`. The D-pad has the three spells and the weapon.
- Each stick has its own dead zone. The camera turns finely near the middle and faster when the stick stays at the edge.
- The camera swings behind her sooner than with a mouse. Clicking the right stick with nobody near does it at once.
- Rumble grows with the weight of hits, landings and guards. What a charged bolt does is under "Charging on the run".
- The controller in use counts. Others that only drift are ignored.

**Phone and tablet**

- After Peak Fowler: gilded buttons, a stick that comes up under the left thumb, and always sideways. A phone held upright shows the game on its side.
- Pushing the stick past its ring sprints, so jump, slide and strike stay free for the right thumb.
- A tap on jump gives the full height. A held slide goes on for a moment after the thumb left it, so there is time to strike.
- Guard and lock on show up when somebody is near. Names under the buttons fade after three presses.
- Phones start with the lighter shading and fewer pixels. The panel can turn both back.

**Tuning and tests**

- New groups in the panel: `pad` and `touch`.
- `tests/pad.test.ts` and `tests/touch.test.ts` press every button and play the moves that two thumbs have to manage.
- Checked in a browser with a simulated controller and simulated fingers. Not yet on a real phone or with a real controller, and the frame rate of phones is unknown.

### HUD

The gilding, type and spells of Peak Fowler, laid out for a game seen from behind.

- **Health**, top left. A straight gilded bar next to Peak Fowler's silhouette of Kestrel. What a blow took stays pale for a moment. Below 30% the gem turns red and the bar pulses.
- **Spells**, bottom left, laid out like the inputs: on the keyboard 1, 2 and 3 in a row, on a controller around a D-pad, smaller there and with a gap all round. 1, 2, 3, the mouse wheel and the D-pad only choose, E casts. The ring empties as a spell leaves her hand and fills until the next one is ready, and the spells dim when the one cast of a jump is used up.
- **The bolt in the HUD** follows the one in her hand (`src/render/hud/spellState.ts`), aiming or not. The ring fills and glows with the charge, gold runs over it past full, and then all of it turns to gold. A ring of light flies off as it leaves, further the more was in it. During a roll or a slide the charge fades, because it waits. The line under the name says which button does what, or `Charging`, `On hold` and `Gold, let go`.
- **Weapons**, bottom right. Unarmed, Janah, Janahayn, drawn after Rabih's pictures. Janah and Janahayn are linked twice, because the sword is the two knives fused. A light crosses between them when she switches.
- Every key or button is printed next to what it does, for keyboard, Xbox, PlayStation and Nintendo controllers.
- **Phone:** the three weapons are buttons at the top right, one tap each. The spells are under "Fire, Aim and Spell on the phone".
- The list of controls is on the left for 25 s at the start, then H brings it back.
- The numbers for tuning now show while the tuning panel is open. `View and time` can keep them on while playing. Hiding the HUD, its size and its timing are under `HUD`.
- The typefaces are Grenze and Grenze Gotisch (SIL Open Font License, `src/fonts/LICENSE.txt`).

### Wings on the second jump

Rabih's request: a jump up similar to Bayonetta's, where the cape briefly turns into wings that flap once and turn back. The wings are hers from Peak Fowler.

Rabih on the first version: the wings were split from the feathers on her back, the twirl had to go, and it felt like floating up, without gravity or impact. On the second: stiff after the flap, very heavy, should go a bit higher, and the wings just shrank while the cape was already back, instead of one turning into the other. On the third: her arms flapped after the jump and looked silly, it should be graceful, with a somersault while the cape returns when the button is held, and none after a quick tap. On the fourth: she looks stiff when she flips, and a quick tap had a big animation for a small jump. On the fifth: the held one is great but holds a few angles near the end, which looks like judder, and her back is rigid in the quick tap. On the sixth: the quick tap still looks very stiff, "she kinda just wobbles". The seventh came with new first jumps, see below. On that one: the held one looks great, but her head should go down as she tucks, follow through the flip and then look ahead. So this is the eighth.

- **The beat throws her up.** The press opens the wings, and they stop her fall within a few hundredths of a second (`C.jump.airJumpCatch`). The beat comes 0.09 s later (`C.wings.open`) and launches her at 11.8 m/s, where the first jump has about 9. Touching the ground before that launches her at once.
- **Higher and lighter, but no balloon.** 2.1 m high, before that 1.5 and 1.25. Gravity is 34 m/s² on the way up (`C.gravity.wings`) and the usual 40 on the way down, with only a little less at the top (`C.gravity.wingsTop` 0.7, the first jump has 0.46).
- **She keeps her speed.** A full double jump in a sprint is 14.6 m long. One back to the same ground used to count as a hard landing, which took a quarter of her speed and held her up for 0.3 s. What her own wings gave her does not count as a fall any more.
- **It begins small.** Nobody knows at the press how long the button stays down. So her arms and the wings only grow to their full size during the beat, while the button is still down (`GROW` in `src/anim/soar.ts`, `FIRST` in `src/anim/wings.ts`). The camera, the ring and the mist do the same.
- **Held: a somersault.** Whoever holds the button for 0.2 s (`C.jump.fullPress`) gets the full height, also when letting go after that. Her chest dives first and her legs trail long behind her, one knee folds in after the other, one leg after the other reaches out again, and her chest comes up last (`SOMERSAULT` in `src/anim/moves.ts`). Her head leads: her chin goes to her chest before her back rounds, stays there while she turns over, and as soon as she can see the way again her eyes hold on to it while the rest of her comes round. The turn eases in, is fastest while she is in a ball, and still has a quarter of its average speed when her feet touch, while the wings turn back into the cape. On the way down hips, chest and each leg turn around at their own time. She only does it when there is time for it before the ground, else she opens her arms in one wide circle (`GLIDE`).
- **Tapped: one movement.** About half as high. Wings of less than half the size flick once and are a cape again after 0.45 s, and the ring is small. The sixth version bent her back three times and swayed it from side to side, which was the wobble. Now everything in her goes out once and comes back once. On the spot she curls a little for the beat and then unrolls until she is just over the top: one knee floats up, the other leg gets long behind her, her chest opens, one arm goes up in front (`FLICK`). In a run her legs change over instead: the one that was behind comes through to the front, as if she took one more step on the air (`HITCH`). In between she does a mix of both. The top of the keys comes earlier than in a big one (`LOW_TOP`), so her body is as quick on the way down as on the way up. Once the button came up it stays a small one.
- **Her body never stops.** The keys run with the physics, so the top of them is the top of the jump and the last one is the ground, wherever that is (`src/anim/soar.ts`). After the last key there is one more that she never reaches (`GIVE`). It gives every part a direction, so the landing takes over a movement and not a pose. Before that everything stood still for the last 0.08 s and then snapped into the landing. In a long fall she sways slowly and her legs tread the air a little.
- **Impact.** She shoots ahead of the camera, which widens for a moment. A ring and a burst of air below her, dust off a floor that is near, a hole in the mist, and the controller shakes. The event for all of that is `beat`, with `light` when the button is up again by then. `full` follows when it was held long enough.

How it is built:

- **The cape is the wings.** Every feather is a strip of the cloth. At the press the cape comes apart along its folds and the strips fan out into feathers, from her back to the tips. When the wings fold they lie down side by side again and close into the cape, wherever it is flying at that moment. The points of each feather move between both places on the graphics card (`MORPH` in `src/anim/wingMesh.ts`), and so do colour, threads and shine. At both ends feathers and cloth look the same, so nobody sees the swap.
- **The cloth never stops.** The cape is calculated all the time as if she had no wings. So the cape that comes back is where it would have been anyway. In the somersault cloth and wing face different ways, so the middle of each strip moves first and its sides turn with it. Point by point they would shrink to threads on the way.
- **The wings.** The feathers, their layout and their colours are the ones her cape turns into in Peak Fowler: long violet ones, rows of royal blue over their roots. The thin gold line comes from her bird, and grows out of the edge of the cape. They grow from her spine and shoulder blades instead of her arms, because her hands hold weapons.
- **One fan.** From her spine to the elbow the feathers turn step by step from straight down to the angle of the arm. One feather in every row lies over the middle.
- **The flap** takes 0.68 s, more than half of it for turning back into the cape. A few feathers come off.
- **Her pose** (`src/anim/soar.ts`): key poses that run with the physics, so that their top is the top of her jump and their end is the ground, however far away that is. The muscles from the attacks (`src/anim/weight.ts`) let go between them, so arms, legs and chest swing on by their own weight. The turn of the somersault is added to the finished pose, and her skirt holds on to her while she is upside down.
- After every landing on the spot her chest used to jerk once as she stood up again: the switch to standing was made after the pose was taken, so it was blended against the wrong one. That is fixed for all jumps.
- An attack, a wall, a ledge or a landing folds the wings in 0.18 s. An attack pressed while they open waits for the beat. Next to a wall a wing only gets as long as the space it has.
- The spring off a flying kick has no wings, so the jump event says `wings`.
- In the panel: `wings` for size, timing, angles, light and loose feathers, `jump` and `gravity` for the jump, `camera` and `impact` for the rest.
- `tests/wings.test.ts` checks that the wings beat once, have no gap, are made of the whole cape, change feather by feather without a jump or a change of size, from any moment, and look the same at every frame rate. And that the jump catches her, keeps its height from any fall, costs no speed, works right above the ground, and that her body moves with it and never stands still. Also that her arms come down once without going up again, that a held button turns her over exactly once, without a jerk and with her legs one after the other, that a tap doesn't and has small wings, that her back opens once in it and never swings to and fro, that her legs change over in a run, and that no part of her waits for the ground.

### Jumps that flow

Rabih on 7.00: "Jump animations look stiff, and need a rework." They should wind up and flow out of standing, walking, running and sprinting, in "an elegant, flowing animation engine".

What was stiff: the baked jump hardly bent her knees on the spot and then stood in the air like a statue, and out of a run it held one single pose for 0.35 s.

- **One line from the wind-up to the landing** (`src/anim/leap.ts`, key poses in `src/anim/leapMoves.ts`). Four of them are drawn, for standing, walking, running and sprinting, and in between she does a mix of the two nearest.
  - Standing: off both feet. A short dip, long on the way up while her arms swing to the front, then they open calmly, her knees come up a little and her legs reach for the ground before it comes.
  - Walking: a step up, one knee high, the arms of her walk.
  - Running: a bound. One of her own strides with more room in it: the knee in front goes up and stays bent, the other leg folds behind her and comes through for the next step.
  - Sprinting: a long leap. She leans far forward, the front leg opens and reaches ahead, and the other one stays long behind her until late.
- **Not a tick later than before.** The wind-up fits into the 0.065 s that were always there between the press and the take-off (`C.jump.anticipation`). Height and time in the air are the same.
- **The leg that is ready pushes.** In a run it is the foot on the ground, or the one closest to it, and all key poses are mirrored for the other side. The same foot comes down to the ground during the wind-up.
- **The keys run with the physics**, like the wings (`src/anim/pace.ts` for both): one key is the top, one is the ground, wherever that is. A hop has the same line, drawn smaller. A fall joins the line just before the top.
- **No stops and no wobble.** The line through the keys is a smooth curve (`Flow` in `src/anim/low.ts`), so nothing rests at a key. Every part goes out once and comes back once, and the parts turn around at different times.
- **Landings run through her.** The knee bend, and the jolt in her back and arms, came in a single picture. Now they take a few hundredths of a second (`C.land.soak`), and when she runs on she bends her knees much less than on the spot (`C.land.running`). The turn of her shoulders with each step fades in and out instead of jumping (`C.blend.stride`).
- **Drawn from how people jump.** Rabih on 7.40: the regular jumps should look more natural, run and sprint jump have to be unique and show the speed she is going at, the standing jump looks off, and her arms and neck do something weird. Measured next to her run it was plain: in the run her elbows are bent by 70 to 105 degrees and swing against her legs, her chest stays at one lean, and her head hardly moves. In the jumps her arms opened straight out to the sides, and her chest swung by 70 degrees with her neck working against it. Run and sprint were both an upright split. So all four are drawn again.
  - Arms, shoulder turn and lean of a run or sprint jump are the ones of the run, and she touches down in the pose in which a step of her run would.
  - **Her speed decides at every moment.** The mix of the four follows how fast she really goes, also when she speeds up or brakes in the air (`pace` in `src/anim/leap.ts`). Her lean from the run stays with her in the air and follows the same speed (`jumping` in `src/anim/body.ts`).
  - A small hop out of a run is a small step, on the spot it is a small hop off both feet (`QUIET_STEP`, `QUIET`).
  - The back still bends in two halves (`src/anim/back.ts`), but only by a few degrees. Her head stays level as in the run. Steering in the air turns it by 18 degrees at most, because her body comes round slowly there (`src/anim/gaze.ts`). The push and the landing no longer throw her back and neck around (`soft` in `src/anim/animator.ts`).
- The baked jump is still there: `C.jump.flow` in the panel mixes between it and the new line, and it takes over in falls that are too deep to land on her feet. Wall jumps have their own push and go on into the new line.
- `tests/leap.test.ts` checks on her real model that the take-off is as quick as ever, that she really winds up, never holds a pose, has no jolt whatever her legs were doing at the press, pushes with the leg that is ready, goes down and up again once after a landing on the spot, keeps her neck calm, jumps differently out of a run and a sprint, changes with every bit of speed, and swings her arms like in her run.

### Sounds from Peak Fowler

110 files, copied unchanged from Peak Fowler, wherever it had something that fits. 25 more are made for this game in the same style, and 24 are new shouts of Kestrel's, see below.

**What plays where**

| Moment | Peak Fowler's sound |
|---|---|
| Bolt, ember, ray | Bolt, Ember, Ray, and Ember's blast where it lands |
| Charged strike | Bolt gathering, the gold signal and its hum, the gold release, the gold landing |
| Hits she lands | Magic on a body, the blow of a charged Bolt for finishers and heavies, the boar's thud for momentum attacks |
| Hits she takes | Hurt, her cries, and the takedown when she is beaten |
| Brute | Tusk's growls and roars, his fire building up as the wind-up, the boar's shockwave for the slam |
| Caster | The same fire, higher, then Ember and its blast |
| Movement | Jump and landing for jumps, landings, walls, ledges, vaults and dodges. The bird's wings for the double jump |
| Her voice | Breaths on some jumps, shouts on double jumps and charged strikes, straining while she charges, cries when she is hurt |
| Rest | Choosing a spell, putting the blades away, and the sealed gate opening |

- **Made in code**: fists through the air, the ward, lock-on, gate chimes.
- **Timing**: wind-ups and the charge are stretched to the length set in the panel, so they peak when the blow falls. The wing beat follows the `wings` sliders, and stays away when something folds the wings early.
- **Tuning**: one volume per group under `Sound`, and how often she uses her voice.
- **Loading**: 7.0 MB in the background after the game is on screen. Until then the moments with recordings are silent.
- **Credits**: the sounds are Peak Fowler's own. Rabih recorded `bolt-overcharge`, `bolt-release` and `takedown`. The `voice-` files were made by Rabih with ElevenLabs text to speech. ElevenLabs' terms apply to them, which among other things rule out training AI on them.

**Made for this game**

`node tools/bake-sounds.mjs` builds all but the steps, with Peak Fowler's own workshop: filtered noise and dull thuds, each saved at a set loudness. `node tools/cut-steps.mjs <folder with the recordings>` cuts the steps.

| Sound | When |
|---|---|
| `swing`, `swing-sword` | Janah and Janahayn through the air. Plain wind, deeper and longer for finishers and heavies |
| `step` | A slim heel on stone: a sharp, thin click, then the sole. It follows her real foot contacts, on walls too. Landings have both heels in them, and no step right after |
| `skid`, `slide` | Boots lose their hold at the start of a slide and in a hard turn, then cloth over stone for as long as she slides |
| `wind` | Silent at a run, there in a sprint, loudest in a long fall |
| `flap` | The beat of her wings that throws her up |
| `join`, `part` | Janah becomes Janahayn, "two wings", and parts again: feathers rush in, one soft, deep beat where the blades meet, and the long blade takes the air along |

- **Heels**: real ones, from USC's Red Library on [archive.org](https://archive.org/details/Red_Library_Footsteps_1) (public domain, CC0). The click is a high heel, the hard tip and the weight under it are a dancer's shoes. The middle, 350 to 1300 Hz, stays well below the click: a version where it was 14 dB above sounded like an empty cardboard tube. Of three mixes Rabih chose the thinnest. Everything she walks on is hard, so there is one sound for all of it.
- **How hard she steps**: every step is measured, from how fast that foot comes down and how fast she goes. Creeping is about a quarter as loud as a run, a sprint one and a half times. In attacks the foot alone decides: opening strikes shuffle, the finisher stamps.
- **Nothing rings**: Rabih heard a glass on every swing of a blade. That was a bright tone on the sword and stone chips on every hit on the brute. Both are gone.
- **Janah and Janahayn**: this was a clang of two metal tones and a whistle up the blade, and Rabih did not like it. The beat now falls when the blades touch on screen, also when she attacks halfway and they fuse eight times as fast. Drawing a weapon had the same ring and is a click and some air now.
- **Tuning**: `Sound` has a volume for blades, for the two weapons fusing, footsteps, footsteps in attacks, sliding and wind, how much speed and foot count in a step, and the speeds where the wind starts and is loudest.

**Kestrel's new shouts**

Rabih made five recordings with ElevenLabs for this game. `node tools/cut-voice.mjs <folder with the MP3s>` cuts them into 24 takes, each kind at one loudness.

| Shout | When | Share |
|---|---|---|
| `voice-quick` | Light strikes with any weapon, and the knee | 20 % |
| `voice-power` | Finishers, heavies without a charge, the ram, dives with a blade | 40 % |
| `voice-kick` | Flying, sliding and spinning kicks, the handspring, the heel drop | 60 % |
| `voice-land` | Landings and rolls from higher than her own two jumps reach | 60 % |
| `voice-climb`, `voice-vault` | Pulling herself up a ledge, going over something | 35 % |

- **Timing**: a shout starts with the wind-up, so it is loudest as the blow falls.
- **Not too often**: she says one thing at a time, pain cuts in, and the small ones wait until she has been quiet for a moment. Attacking without a break she shouts every two to three seconds, over a lap six to eight times.
- **Tuning**: the shares are sliders under `Sound`, her volume is `Kestrel's voice`.

### Aiming like Peak Fowler

Rabih asked for an aim mode with the assets and effects of Peak Fowler: hold a button, and she aims her hand exactly as she does there and fires the same spells. A tap on that button stays the quick cast, a second button fires, or charges the bolt. And the D-pad only chooses a spell.

- **Tap or hold.** The wind-up of the quick cast starts with the press, so a tap is as quick as ever. After 0.2 s it is a hold (`C.aim.hold`), and pressing the fire button earlier starts aiming at once.
- **The same rules** (`src/sim/combat/aiming.ts`), with the numbers of Peak Fowler under `aim` in the panel. A press fires a quick bolt, up to nine a second. Held, it charges in 0.9 s and turns to gold 0.4 s later. The ember flies in an arc, bursts, and throws her when it bursts at her feet. The ray is there at once, one every 1.1 s.
- **Differences.** Peak Fowler looks out of her eyes and here the camera is behind her shoulder, so a spell flies from her hand to what the crosshair is on. Her own ember throws her with 13 m/s where it was 11, because gravity is stronger here, and it never takes her last health. Aimed spells have no limit in the air.
- **Moving.** She walks any way at 5.2 m/s and faces where the camera looks, and she can jump. A roll, a slide, a wall or a blow ends it, and she aims again afterwards if the button is still down. What she holds in her right hand stays there, see "Her left hand". With a lock the crosshair stays on the opponent, see below.
- **Her body** (`src/anim/aim`) has the gestures of Peak Fowler: how she holds each spell, the throw, the recoil, how she stands. It has the same skeleton facing the other way, so its poses run on a hidden copy and are turned round, with left and right swapped (`frame.ts`). How she stands is described under "Her left hand", and the hand with a bolt in it under "The bolt in her hand". When she moves, hips and legs are her baked runs in all four directions, see "Her run with a charge". Feet, cape, skirt and wings are the ones of this game.
- **Her spells** (`src/render/aim`) are its shaders too: the light and flame in her hand, the charge she gathers, bolts, fireballs, the beam, splashes and the blast. In the first 3.5 m a shot moves from her drawn hand onto its true path.
- **Crosshair** (`src/render/hud/reticle.ts`): one shape for each spell, and they turn into each other. The three lines of the ember show where it lands after 14, 17 and 20 m, worked out for this camera. It turns red on somebody, small blades mark a hit, red talons the last one.
- **Sounds** follow Peak Fowler: gathering, the gold signal and its hum, the release, the landing. Quick bolts are silent on stone. The rumble has its own steps, see "Charging on the run".
- `tests/aim.test.ts` has the rules and the buttons on every device, `tests/aimBody.test.ts` her body: the hand points at what the crosshair is on, a bolt is held, charged and thrown as in first person, a quick tap has the same hand, planted feet stay where they are, no jerk going in or out, and the ember is where the lines say.

### Her left hand

Rabih asked for a more refined aiming style with the left hand, like Stellar Blade, with the hand gestures of Peak Fowler, and for the sword to stay in her right hand.

- **How she stands** (`src/anim/aim/style.ts`). Side on, the left shoulder and foot in front, her chest turned about 57° away from the camera's line, and a heel off the ground behind her. The gestures are the ones from before on the other hand: a hand around the light of the bolt, flame on the palm, pointing finger for the ray.
- **Her right hand** keeps the sword low and out to the side. With the two knives the right one stays and the left one dissolves until the hand is free again. With bare hands it stays at her side. A charge is held in the left hand alone, far enough in for the camera to see it past her back.
- **Weight** (`Settling` in `stance.ts`). Every joint goes to a new pose on its own spring: chest first, then the arm, the elbow, and the sword arm last. That is also how she changes spells. Before, the hand jumped from one to the next within a frame. When she turns, hand and chest trail a little.
- **Quick casts** are thrown with the left hand too (`src/anim/casts.ts`), since a tap and a hold begin the same way. The baked clips play mirrored over new hips and feet. While the button may still turn into a hold, her arm slows down on its way out, where it used to stop dead.
- **The camera** is closer, lower and further to the side, so she fills the left of the picture from the hips up. While she aims it follows her tightly, and she stays in her place on the screen when she runs. Sliders: `aimCamera`.

### The bolt in her hand

Rabih asked for the bolt to move like the first person view model of Peak Fowler, the charged shot included. Until then only her body came from that game, as other players see it, and its hand is much simpler than the one the player looks at.

- **The hand** (`src/anim/aim/palm.ts`, `flick.ts`) runs on the numbers of that view model. Ready, she holds the light like a ball, with hooked fingers. A quick shot drags the wrist, snaps it, and the fingers unroll one after another. Shots in a row swing to alternate sides.
- **A charge** opens the hand to a raised palm and pushes it back towards her shoulder, while the fingertips hook in around the light. Past full, the fingers are forced straight and tremble.
- **The release.** She draws back and closes round the light, which stays in her hand until it goes, drives out with a turn of the wrist, the fingers burst open, and the force throws the hand up before it settles. A gold bolt is pushed out with one palm and held there, trembling, until the light has poured out.
- **The arm** follows the hand (`Arm.reach` in `limbs.ts`): wrist and forearm are where the view model has them, and shoulder and elbow bend to get there. Chest, hips and legs still take the kick as before. What moves the whole hand goes 1.3 times as far as in first person, because the camera is further away.
- **The light** (`src/render/aim/conjured.ts`) is the one from the view model: a ball with veins in it, threads that wind in from close by, and a glow behind the fingers. It is drawn larger here, 1.7 times when she is ready and up to 3.1 times for gold. It replaces the long threads and the big ball between two hands.
- **A quick tap** has the same hand and the same light on top of its own throw (`fighter.ts`).
- **Standing still** with a bolt, she breathes, and every few seconds the light rolls over her fingertips (`idle.ts`), as it does there.

### Charging on the run

Rabih asked for the bolt to charge while she runs around without aiming, and for a controller that lets you feel the difference: a softer regular charge, gold that builds up, and a release like a burst.

- **Hold the fire button** (RT, or V) without aiming. The press throws a quick bolt as before, and the next one grows for as long as the button is down, as fast as an aimed one and just as strong. She runs, sprints and jumps at her usual speed. The rules are `carry` in `src/sim/combat/aiming.ts`.
- **Where it goes.** Like a quick cast: to her target, or else to whoever is ahead of her, or else straight on. Standing still, she turns to them.
- **What keeps it.** A roll, a slide, a wall or a ledge needs that hand, so the charge waits, small in her palm, and goes on afterwards. One that is let go of there leaves as soon as the hand is free. A strike, a guard, another spell or a hit on her ends it.
- **Into the aim and out of it.** LT while she charges raises her hand to aim with the charge in it. Letting go of LT first keeps it too.
- **How she looks.** The left arm and hand are the ones from the aim, on top of whatever the rest of her does, see below. With the two knives the left one is gone until the hand is free.
- **Rumble** (`src/core/rumble.ts`). A blue charge heaves about a quarter softer than before. Past full it climbs, gold comes with a jolt and shakes on without a pause, two to four times as strong as blue at its fullest, with a quick flutter. The release starts with both motors at full power and dies away over half a second, which a controller gets in ten steps because it only knows on and off. A blue one has a smaller burst. Sliders: `chargeRumble`, `goldRumble` and `burstRumble` under `pad`.
- Checked with a simulated controller, with the strength it was told at every moment. Not yet felt on a real one.

### Her run with a charge

Rabih asked for the run with a held charge to follow the rule for every animation here: the baked clips stay the base, and corrections, IK, warping and inertialization go on top. Measured next to her plain run it did not. Her legs ran, but the rest of her was held in the fighting stance, also for 2.5 s after the shot: the free hand swung 25 cm instead of 56, her chest turned 34° instead of 46°. The press replaced her whole upper body with a cast made for standing. And while she aimed, her steps were made in code.

- **The run is the baked one,** at any speed and in any direction, with or without a charge. Hips and legs are the same with and without one. Her chest turns and the free arm swings as far as ever. What is added is small: the shoulder with the bolt a little ahead, a slight lean into a full charge, and the free arm a bit further out, so that a blade never crosses her face.
- **The arm with the bolt** (`src/anim/bearing.ts`) comes after everything else that moves her. Its hand has a place that follows her shoulder slowly, so the light floats while her chest turns and bobs behind it. It is carried to her left, where the camera behind her sees it past the cape. For the throw the hand goes onto the line to whoever it is for.
- **No jumps.** `LimbBlend` in `src/anim/inertialize.ts` is the inertialization of the whole body for a single limb. The arm leaves the run, pauses for a roll, comes back and rejoins the swing with the speed it has at that moment.
- **The quick bolt on the run** that starts a charge is thrown by the arm alone. Standing still it keeps its full cast.
- **The shot pushes her.** A charged bolt goes through the springs that carry her body, harder for gold, and her steps go on.
- **While she aims** she runs on the same baked legs, ahead, sideways and backwards, and her spine turns her chest to where she aims. The phase of her steps carries over in both directions, so raising the hand no longer restarts them. The steps made in code are gone.
- `tests/charge.test.ts` compares her with the plain run, at a run and a sprint, with each weapon: legs, free arm, chest, how calm the light is, and that the arm never jerks at the start, while it grows, at the shot, on the way back, in jumps, slides and in and out of the aim.
- Sliders: `bear`.

### Attacks on the same foundation

Rabih asked for the attacks to follow the rule for every animation too, at least the ones that did not yet. All of them were measured: where feet and hands are on the ground, how fast they slide there, how much a joint jumps from one picture to the next, and how her hips move.

- **The combos already followed it,** charged blows included: key poses on planted feet, hips first, blades led to the target. Their blows are as they were. What changed is what broke the rule: forearms and knees that flipped over, and feet that were moved a few centimetres at the start and end of each blow. Over 174 blows all feet together slid 9.2 m, now 0.9 m.
- **Attacks out of a run** (`src/anim/carry.ts`): knee, ram and wheel kick used to lift off with both feet and glide. Now the baked run goes on below them. Its steps speed up or slow down a little, so that a foot pushes her off at the right moment. The blow has her legs while she is in the air, and the run takes them back with the foot she lands on. She takes the leg that is ready.
- **Out of a roll and a slide:** the feet of the roll stay planted until she stands, and from there on her steps are the baked run again. The sword out of a slide comes up over a planted foot and no longer floats after it.
- **Handspring** (`src/anim/strikeHolds.ts`): both palms get a spot on the real ground and stay on it while she goes over them. They used to skate at up to 25 m/s, and she hung 20 cm too high to reach the ground.
- **Flying kick and cuts off a wall:** just before the ground she reaches for it with the foot in front and lands in a step of the run. Off a wall, the foot that was on the stone pushes her.
- **Sliding kick:** she no longer drags her left hand along at the speed of the slide. It is out for balance.
- **Into them:** her body used to stop for one tick when an attack out of a movement began, which showed as a hitch. She keeps her speed now.
- Left alone: the plunges, and the knives in a slide, where sliding is the point.
- Still weak: on slopes a foot can slip up to about 20 cm while she pushes off, and a knee moves abruptly for one picture in the quickest whirls.
- Sliders: `blend.rushIn`, `blend.rushOut`, `feet.stepFight`, `momentum.reach`. `tests/attacks.test.ts` measures all of this on even ground and slopes.

### Targeting and the triggers

Rabih asked for a mark over whoever she would target, which turns into the lock-on mark, for quick casts that look like the aimed ones, for a crosshair that locks on to her target and can still be moved a bit, and for a new layout: click the right stick to target, LT aims, RT shoots, and no sprint button besides the left stick.

- **Marks** (`src/render/foeMarks.ts`). A pale chevron hangs over the one opponent the button would take now, within 15 m and in sight, and nobody else. At first everybody she could target had one, which Rabih did not want. On a press its upper half drops onto it and it is the golden diamond as before, with the arc of what they have left.
- **Who gets picked.** Whoever is near and in view. While she aims, whoever is closest to the crosshair.
- **The crosshair on a target** (`Input.lockOn`, `lineTo` in `src/render/camera.ts`). It gets there in about 0.2 s, whether she aims after the lock or locks while she aims, and then stays on their chest however both of them run. The stick, the mouse or the thumb takes it up to 9° off them, and 0.35 s after that it goes back. The same button lets go. Sliders: `aimCamera`.
- **The camera on its way** into the aim and back out keeps her in the picture. While she is locked on it looks at a point between her and the target, and that point used to come back to her later than the camera came in, so for half a second the camera was next to her or in front of her. Now both arrive together, and going back out the camera moves away as fast as that point does.
- **Shots at a target** lead somebody who moves, and an ember is thrown high enough to land on them. Off the target, everything flies where the crosshair is.
- **Quick casts** use the same light, flight, blast and sound as the aimed ones (`src/render/aim/herSpells.ts`), so they are as fast, the ember bursts as wide, and the ray is there at once. The damage is still their own: 7, 13 and 10. The old look is left only for what casters throw.
- **Controller.** RT shoots what she aims, and without aiming it is a quick cast like a tap on LT, or charges a bolt while it is held. It never strikes. Both triggers at once aim and fire, whichever comes first. Y still casts. LB is a second button for roll and slide again, so the thumb can stay on the right stick. With nobody near, the click on the right stick turns the camera to where she looks.
- **Bare hands** can lock on now. She keeps running freely there instead of circling, because her run is the attack.
- The keyboard keeps its buttons.
- The new rules are in `tests/aim.test.ts`, `tests/pad.test.ts`, `tests/fight.test.ts` and `tests/camera.test.ts`. In the browser, with a simulated controller, the crosshair was 0 to 2 pixels off a target she ran past. Not yet tried with a real one.

### Music

Rabih: "Add this as the track that plays in the level." So the training grounds have music, "Expanses of air", an instrumental of 4:07 that Rabih made with Suno. Suno's terms apply to it. The citadel stays without.

- **When it plays**: from the moment she enters, over and over. It fades out by itself at its end and then starts again. In the pause menu and in a hidden window it waits where it is, and on the way back from the other map it starts over.
- **How loud**: below the blows and a little above her steps at a run, about -44 LUFS at the usual volume. `Music` in the pause menu and under `Sound` changes that, and it is heard for a moment while the slider moves.
- **How it works** (`src/audio/music.ts`): the file is the one Rabih sent, without its cover and its tags, 5.5 MB. It loads in the background once the game is there, and is played while it is read, because unpacked it would take about 95 MB. A new track is a file in `assets/music`, a line in `TRACKS`, and its name at the map in `src/level/maps.ts`.
- `tests/music.test.ts` checks when it plays, waits, starts over and follows its volume.

### Training grounds on a mountain top

Rabih asked for a new default map: daytime, almost sunset, grassy, closed off because it is the top of a mountain with clouds all around, and with a better flow than the citadel. The citadel stays as a choice.

What stopped her in the citadel, and what the new course does instead:

| In the citadel | On the training grounds |
|---|---|
| Three places to slide, one right after the other | One long slide, downhill, under one beam. She picks up speed in it |
| The arena is a sharp left out of the slides, easy to miss | The slide runs straight into it, and the way out is straight ahead |
| Square corners between the parts | The whole lap is one loop that bends left a little at a time |
| Seven things to vault, some of them at an angle | Four on a wide bend, each square to the way she runs |
| A missed gap is a fall of five metres and a walk back to the stairs | The meadow beside the gaps leads up to the same place, so after a miss she keeps running |
| Three ledges to pull up on, about five seconds at walking speed | Three steps up between two walls. Two jumps clear each one at full sprint |
| A shaft to jump up in, straight after the wall runs | Wall runs that lead on: from one wall to the other, then a bent wall carries her around the corner. Jumping up between walls is in the practice corner |
| Three drops from the tower, the last one 7.6 m | One drop that she rolls out of, onto the slope of the slide |

- **Measured** with the test bot, which has the inputs of a player: a lap takes 0:37.8, the citadel 0:55.6. She is below 5 m/s for 2.3 s of it instead of 5.6 s, and runs 11 m/s on average instead of 8.9. `tests/peak.test.ts` watches over this.
- **Off the course**: a crystal on the summit in the middle, and a practice corner beside the start with ledges from 1.5 to 3.6 m, a pair of walls to jump up between and platforms from there to the summit.
- **Choosing a map**: the menu, or M. The game remembers it. Each map has its own best lap, and the old one is still there. `?map=citadel` in the address works too.
- **Same language as before**: pale stone to run on, gold edges to grab, dark slate with blue runes for wall runs.
- **Ground**: hills are a grid of heights (`src/physics/ground.ts`), and the picture is drawn from the same triangles she stands on. Everything else is still exact boxes and bent walls.
- **Grass**: single blades up to 95 m away that move in the wind, bend under her feet and stand up again after her. Steps on grass are softer, without the click of her heels. Sliders: `meadow` and `day`.
- **Cost**: about 1.2 million triangles where the citadel has 0.6, nearly all of it grass. On this machine, which has no graphics card, a picture takes 1.8 times as long as in the citadel. Where the frame rate drops, sharpness and grass both go down together. Phones start with fewer blades and a shorter reach.
- The citadel looks the same as before: pictures from before and after are equal except for dust and the moving parts of the HUD.
- **Open**: nobody has tried it on a real graphics card or a real phone yet.

**After Rabih's first laps**

Rabih's notes: somebody closer to the wall to try the wall run attacks on, a judder and some slowdown when she goes over a small wall or a fence, a camera that clips between the close walls, and one that stops in the bent wall run instead of following.

- **Over fences and low walls** (`src/sim/states/tricks.ts`). She used to brake from 11.8 to 8 or 9 m/s, her body was pulled to her hand and back, and each trick lost a tick at both ends. Now she crosses at the speed she came with, takes off earlier and lands further on. Her feet still follow a warped path that is pinned to the obstacle, her palm still lands on the stone to the centimetre, and the run before and after is the baked one. Her hips fly in one calm curve while her legs are drawn up under them (`hipsOver` in `src/sim/trick.ts`).
- **Onto low blocks** it was worse: down to 3 m/s and back up. Same treatment, and she lands as far in as her speed takes her. The three steps before the tower no longer slow her down either.

| Her hips at a sprint | Before | Now |
|---|---|---|
| Speed over a fence | 3.5 to 16 m/s | 11.2 to 12.3 m/s |
| Speed onto a block | 2.7 to 14 m/s | 10.7 to 12.7 m/s |
| Hardest jerk over a fence | 817 m/s² | 88 m/s² |

- **Camera on walls** (`turnWith` and `walk` in `src/render/camera.ts`). It turns with a bent wall, also while the mouse moves, and looks a little ahead into the bend: 3° off her direction where it was up to 54° behind. A wall that is in its way no longer pushes it into her back. It slides along the wall and keeps its distance. It also stands a little off the wall she runs on, so jumps from wall to wall swing the picture less.
- **The clipping** came from the check for walls itself: along a wall that the camera almost touched, it ran out of steps and found nothing (`sphereCast` in `src/physics/world.ts`).
- A lap takes the test bot 0:36.9 now, 0.9 s less.
- **Dummy at the wall.** One more stands 3 m from the arena's wall, which is 3.5 m longer now. Attacks out of a wall run reach it from both ends, with bare hands, knives and sword. The way straight through stays free.
- Sliders: `camera`, everything with "wall" in it, and `vault`. Tests: `tests/vault.test.ts`, `tests/camera.test.ts`, `tests/peak.test.ts`.

### Pause menu, settings and loading screen

Rabih asked for a pause menu, graphics settings, controller binds and a loading screen. They look and work like those of Peak Fowler, whose screens they grew from. This replaces the early rule of no menus.

- **Pausing.** Esc, the Menu button or the pause button on the glass. Losing the mouse, the window or the tab pauses as well. The clock of the game stops, sound and rumble too, and the picture is still drawn behind the menu, so a change shows at once. What is held down on the way out does nothing until it is let go, so the button that resumes never makes her roll.
- **Game.** The lap so far, last gate, new lap, and the two maps with their best laps. Another map is built behind the loading screen, and the menu stays open.
- **Controls.** Speed and direction of the mouse, stick or thumb, and everything the buttons do, for the device in use.
- **Keys and buttons** (`src/core/bindings.ts`, `src/menu/remap.ts`). Two places for each action, for the keyboard with the mouse and for the controller. A key that already does something trades places with the old one, so nothing is left without a key by accident. Reset can be taken back. Dead zones, rumble, and swapped or inverted sticks have a page too. Esc and Menu are fixed, so the menu can always be reached. The HUD and both lists of controls are written from the bindings.
- **Graphics** (`src/menu/graphics.ts`). Low, Medium and High set everything at once: resolution, smooth edges, shadows, stone and wood, grass, ground fog, light from spells, hot air and glow. Each can be set alone too. Computers start on High and phones on Medium. In the first picture of the training grounds Low draws 0.47 million triangles, Medium 0.89 and High 1.24.
- **Settings.** Volume, music, effects and voices, field of view, distance and shake of the camera, the HUD, full screen and the tuning panel, which is no longer a button of its own on phones.
- **All of these are values in `src/config.ts`**, so the tuning panel shows and saves the same ones. New: `look.scale`, `look.smooth`, `look.shadows`, `look.glow`, `look.brightness`, `sound.effects`, `sound.voices`, `camera.invert`, `pad.speed`, `pad.swap`, `hud.show`, `hud.fps`, `look.optimize`.
- **Loading screen** (`src/loading.ts`, drawn by `index.html` before any code arrives). Kestrel's wing fills with light as things load, with a tip below. It waits for the first pictures to run smoothly, so the game does not begin with a stutter. Enter starts it, and with that click the browser allows sound and the mouse.
- **Optimize.** Rabih asked for a button that loads everything up front to prevent stutters, on the loading screen and in the settings. It works like the one in Peak Fowler: "Optimize first" stands next to Enter, and pressing it also turns on "Optimize before you play" in the settings. With that on, every visit and every change of map does it by itself. Turned on in the menu, or after shadows were turned on or off, it runs when the game goes on. It never changes the graphics settings.
- **What it loads** (`optimize` in `src/game.ts`, `src/render/rehearse.ts`). All shaders are built, and then everything in the scene is drawn once into a corner nobody sees: what is hidden, what is out of sight and what nobody has thrown yet. It also waits until every sound is unpacked. Before, a run through the training grounds and a fight with every weapon and spell stopped for 15 shaders and 185 buffers, and the citadel for 14 and 159. Now it is none on both maps. The slowest frame of the processor went from 65 to 19 ms. With a software renderer it takes 2.5 s. Not yet measured on a real graphics card.
- New things that only show in a fight should be in the scene from the start, hidden, like the lights in `src/render/spells.ts`. Then Optimize finds them.
- **On a controller** the stick or the D-pad moves, A selects, B goes back and the shoulder buttons change the page. Arrow keys work as well.
- For tests, `?play` skips Enter and `?manual` leaves the clock to the test.
- `tests/menu.test.ts` covers the bindings, pausing, the graphics levels and the way around a page. In the browser: mouse and keyboard, a simulated controller, and simulated fingers on a phone held upright and sideways. Not yet tried on a real controller, a real phone or a real graphics card.

### Fire, Aim and Spell on the phone

Rabih asked for phone controls that fit the way she casts now: a button to aim, one to fire, and one for the spells, where a tap goes to the next one, and holding it opens a selector to flick in. Until then each spell had its own button, and that one button had to choose, cast and aim.

- **Fire** wears the spell she has. A press casts it, quickly or at the crosshair, and holding it charges a bolt, aiming or not, as RT does. The ring fills with the charge and turns to gold. A thumb that holds it can drag to aim.
- **Aim** starts with a tap and ends with the next one, so the thumb is free to look and to fire. It answers at once, because it has no quick cast to wait for (`aimHeld` in `src/sim/intent.ts`). A strike, a guard, a slide or a roll ends it as well.
- **Spell** shows what a tap brings, inside the two chasing blades from Peak Fowler. Held for 0.22 s it opens the three spells around the thumb, left, up and right as on the D-pad (`src/render/spellFlick.ts`). A flick picks one when the thumb leaves the glass, also before anything has opened. The middle, or down, keeps the one she has. This is the only button that does not turn the camera.
- **Strike** stays Strike while she aims. It got a shape of its own, a red stone between two blades, because Fire took over the round one that Peak Fowler casts with. The lock button has the mark that appears over a target.
- Guard and the lock button moved to the left of Strike.
- The buttons are laid out for the height between notch and home bar, and the size slider stops where they would run into the weapons.
- New sliders under `touch`: `open` and `flick`.
- The rules are in `tests/touch.test.ts`. Pressed in a browser with simulated fingers, on pages from 640 to 1180 pixels wide, sideways and upright. Not yet tried on a real phone.

### Installable as an app

Rabih asked for PWA support. The game can be installed from its own site, and after the first visit it starts without a connection.

- **Installing.** Chrome and Edge offer it in the address bar or their menu. On an iPhone or iPad it is Share, then Add to Home Screen. The app opens without the browser around it, on Android in full screen and sideways. `public/manifest.webmanifest` says all this, and the icon is the wing from the loading screen.
- **Offline** (`src/offline/worker.js`). Once the game is loaded, the browser keeps all of its files, about 23 MB. They come out of its cache, so the first visit downloads nothing twice. Every later start reads them from the device.
- **Updates.** With a connection the newest version opens at once. The files it changed are kept for the next start, the others are carried over. When the connection takes longer than 3 seconds, the kept version opens.
- **A new version waits** until every window of the old one is closed, so a game that is running never loses its files.
- A new file needs nothing extra: whatever the build puts into `assets` is kept (`tools/offline.ts`).
- The page on claude.ai shows the game inside a frame, where it can't be installed. There all of this stays off.
- `npm run dev` has none of it. To try it: `npm run build`, then `npm run preview`.
- On an iPhone the installed app has its own storage, so best times and settings from Safari don't come along.
- `tests/offline.test.ts` covers keeping, updating and starting offline. In Chromium: no complaints about installing, a start and a run with the server gone, and an update that downloaded only the page and the code. Not yet tried on a real phone.
