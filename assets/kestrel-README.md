# Kestrel, for a three.js game

`kestrel.glb`, made from Peak Fowler version 14.99. One file with her model, pictures, skeleton, face shapes and 15 animations. It needs nothing from Peak Fowler.

## At a glance

| | |
|---|---|
| Size | 9.2 MB, about 4.3 MB if the server sends it gzipped |
| Height | 1.77 m, 1 unit = 1 metre |
| Origin | On the ground between her feet, y is up |
| Faces | **+z** (so `object.lookAt(target)` turns her the right way) |
| Drawing | 104,000 triangles, 15 draw calls, 15 materials (standard PBR) |
| Skeleton | 159 bones: 51 for her body, 108 for her skirt and cape |
| Loader | Plain `GLTFLoader`. No Draco, Meshopt or KTX2 decoder needed |

## Loading

```js
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

const { scene, animations } = await new GLTFLoader().loadAsync('kestrel.glb');
const kestrel = clone(scene); // use clone from SkeletonUtils, scene.clone() breaks the skeleton
kestrel.traverse((o) => {
  if (!o.isMesh) return;
  o.castShadow = o.receiveShadow = true;
  o.frustumCulled = false; // her cape swings outside of the bounds at rest
});

const mixer = new THREE.AnimationMixer(kestrel);
const clip = (name) => THREE.AnimationClip.findByName(animations, name);
mixer.clipAction(clip('Idle_Bolt')).play();
// every frame: mixer.update(seconds)
```

Her gold is metal, so it looks dull without something to reflect. Set `scene.environment` (for example `RoomEnvironment` through a `PMREMGenerator`).

## Animations

She stays in place in all of them. Your game moves her.

| Name | Seconds | Loops | Notes |
|---|---|---|---|
| `Idle_Bolt` | 5.45 | yes | Ready stance, open hand. The best standard idle |
| `Idle_Ember` | 5.45 | yes | Hand held as if carrying a flame |
| `Idle_Ray` | 5.45 | yes | Pointing finger |
| `Run_Forward` | 0.48 | yes | Fits 8.5 m/s |
| `Run_Back` | 0.54 | yes | Fits 8.5 m/s |
| `Run_Left`, `Run_Right` | 0.59 | yes | Her own left and right, fits 8.5 m/s |
| `Jump` | 1.43 | no | Leaves the ground at 0.10 s, lands at about 0.83 s |
| `Jump_Running` | 1.43 | no | Same timing |
| `Double_Jump` | 1.90 | no | Leaves at 0.10 s, second jump at 0.46 s, lands at about 1.3 s |
| `Cast_Bolt_Quick` | 1.80 | no | The spell leaves her hand at 0.10 s |
| `Cast_Bolt_Charged` | 2.30 | no | Charges, lets go at 1.0 s |
| `Cast_Bolt_Gold` | 2.80 | no | Charges longer, lets go at 1.5 s with a shout |
| `Cast_Ember` | 2.00 | no | Underarm throw, lets go at 0.10 s |
| `Cast_Ray` | 2.00 | no | Points and fires at 0.10 s |

- **Other speeds:** set `action.timeScale = speed / 8.5` for the runs, or her feet slide. There is no walk.
- **Jumps:** she rises 1.3 m in Peak Fowler (7.2 m/s up, gravity 20 m/s²). The clip does not lift her.
- **Play once:** `action.setLoop(THREE.LoopOnce); action.clampWhenFinished = true;`
- **Spells start from** the bone `hand_r`.

### Casting while running

Play only the upper body of the cast over the run:

```js
const upper = /^(spine|clavicle|upperarm|lowerarm|hand|index|middle|ring|pinky|thumb|neck|head|Head|Lashes|Mouth|Teeth|Tongue)/;
const only = (source, keep) => new THREE.AnimationClip(source.name, source.duration, source.tracks.filter((t) => keep(t.name)));
mixer.clipAction(only(clip('Run_Forward'), (n) => !upper.test(n))).play();
mixer.clipAction(only(clip('Cast_Bolt_Quick'), (n) => upper.test(n))).play();
```

## Skirt and cape

Their movement is part of every animation, on the bones `skirt_…` (under `pelvis`) and `cape_…` (under `spine_03`). No cloth simulation is needed. It does not react to turns, wind or walls.

If you make a new animation, those bones need movement too, or her legs come through the skirt.

## Face

Six shapes, on `Head`, `Lashes`, `Mouth_Lining`, `Teeth` and `Tongue`: `smirk`, `stare`, `wince`, `cry`, `blink`, `shout`. Set the same value on all of them:

```js
const show = (look, amount) => kestrel.traverse((o) => {
  const i = o.morphTargetDictionary?.[look];
  if (i !== undefined) o.morphTargetInfluences[i] = amount;
});
```

The animations set these as well. To control her face yourself, leave out the tracks that end in `.morphTargetInfluences`.

## Bones

`root`, `pelvis`, `spine_01` to `spine_03`, `neck_01`, `head`, and for each side (`_l`, `_r`): `clavicle`, `upperarm`, `lowerarm`, `hand`, `thigh`, `calf`, `foot`, and three each for `thumb`, `index`, `middle`, `ring`, `pinky` (`index_01_l` and so on). The names are those of Unreal's mannequin.

## Not in the file

- The spells and glows, her bird form, her voice and sounds.
- The thin light around her edges and the fine weave of the cloth, which Peak Fowler draws with its own shaders.

## Licence

- Her body and head started from the MakeHuman base body, which is public domain (CC0). No credit or fee is needed, also in a commercial game.
- Clothes, hair, face, pictures and all animations were made for Peak Fowler. No bought or downloaded assets are in here.
