import { Vector3 } from 'three';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { KestrelData } from '../src/anim/kestrel';
import { C, resetConfig } from '../src/config';
import { EMBER_RANGES, drop, shapeOf } from '../src/render/hud/reticle';
import { PAST } from '../src/sim/combat/aiming';
import { Her, readModel } from './her';
import { Sim } from './sim';

let data: KestrelData;
beforeAll(async () => void (data = await readModel()));
afterEach(resetConfig);

const FPS = 60;

/** She stands and aims, with the camera over her right shoulder. Positive looks down. */
function start(pitch = 0) {
  const s = Sim.flat().place(0, 0, 0);
  const her = new Her(data, s);
  const { intent } = s.c;
  const look = () => {
    intent.look.set(0, -Math.sin(pitch), Math.cos(pitch));
    intent.eye.copy(s.c.pos).add(new Vector3(-0.6, 1.5, 0)).addScaledVector(intent.look, -C.aimCamera.distance);
  };
  look();
  her.play(0.3, FPS, look);
  return { s, her, intent, look };
}
/** Where a point on one of her bones is drawn. */
function drawn(her: Her, bone: string, at = new Vector3()): Vector3 {
  const { rig, sk } = her.animator;
  rig.object.updateMatrixWorld(true);
  return at.clone().applyMatrix4(rig.bones[sk.names.indexOf(bone)].matrixWorld);
}

describe('her body while she aims', () => {
  it('points the hand at what the crosshair is on, up and down', () => {
    for (const spell of ['ray', 'bolt'] as const)
      for (const pitch of [-0.7, -0.3, 0, 0.12]) {
        const { s, her, intent, look } = start(pitch);
        s.c.fight.spell = spell;
        intent.castHeld = true;
        her.play(1, FPS, look);
        const { focus } = her.animator.aimBody;
        const shoulder = drawn(her, 'upperarm_l');
        const arm = drawn(her, 'hand_l', focus).sub(shoulder);
        const goal = s.c.fight.aiming.point.clone().sub(shoulder);
        const rise = (v: Vector3) => (Math.asin(v.y / v.length()) * 180) / Math.PI;
        // A bolt is held in front of her, as the player sees it in Peak Fowler, and not straight out from that shoulder.
        expect((arm.angleTo(goal) * 180) / Math.PI).toBeLessThan(spell === 'ray' ? 12 : 20);
        expect(Math.abs(rise(arm) - rise(goal))).toBeLessThan(8);
        // It is stretched out, not at her side.
        expect(arm.length()).toBeGreaterThan(0.35);
      }
  }, 20_000);

  it('moves a bolt as the first person view of Peak Fowler does: hooked fingers, an open palm drawn back, and out with it', () => {
    const { s, her, intent, look } = start();
    /** How far her hand is ahead of its shoulder, how high, and how straight her fingers are, from 0 to 1. */
    const hand = () => {
      const [shoulder, wrist] = [drawn(her, 'upperarm_l'), drawn(her, 'hand_l')];
      const straight = ['index', 'middle', 'ring', 'pinky'].map((f) => {
        const [a, b, c] = [1, 2, 3].map((k) => drawn(her, `${f}_0${k}_l`));
        return b.clone().sub(a).normalize().dot(c.sub(b).normalize());
      });
      const way = drawn(her, 'middle_01_l').sub(wrist).normalize();
      return { ahead: wrist.z - shoulder.z, up: way.y, straight: Math.min(...straight) };
    };
    intent.castHeld = true;
    her.play(1, FPS, look);
    const ready = hand();
    expect(ready.straight).toBeLessThan(0.75);
    // A quick shot throws the hand out and opens it.
    intent.attack = true;
    let [out, open] = [0, 0];
    const watch = () => {
      look();
      intent.attack = false;
      out = Math.max(out, hand().ahead);
      open = Math.max(open, hand().straight);
    };
    her.play(0.3, FPS, watch);
    expect(out).toBeGreaterThan(ready.ahead + 0.05);
    expect(open).toBeGreaterThan(0.9);
    her.play(1, FPS, look);
    expect(hand().ahead).toBeCloseTo(ready.ahead, 1);
    expect(hand().straight).toBeLessThan(0.75);
    // A charge opens it to a raised palm and pushes it back.
    intent.attack = intent.attackHeld = true;
    her.play(C.aim.charge + 0.15, FPS, () => {
      look();
      intent.attack = false;
    });
    const full = hand();
    expect(s.c.fight.aiming.charge).toBeGreaterThan(0.9);
    expect(full.straight).toBeGreaterThan(0.9);
    expect(full.up).toBeGreaterThan(ready.up + 0.1);
    expect(full.ahead).toBeLessThan(ready.ahead - 0.03);
    // Let go, it drives out much further than that, and the force throws it up again.
    intent.attackHeld = false;
    out = 0;
    her.play(0.4, FPS, watch);
    expect(out).toBeGreaterThan(full.ahead + 0.1);
    her.play(1.2, FPS, look);
    expect(hand().straight).toBeLessThan(0.75);
  });

  it('keeps the light of a gold bolt in the closing hand until it leaves', () => {
    const { s, her, intent, look } = start();
    intent.castHeld = true;
    her.play(0.8, FPS, look);
    intent.attack = intent.attackHeld = true;
    her.play(C.aim.charge + C.aim.overcharge + 0.6, FPS, () => {
      look();
      intent.attack = false;
    });
    expect(s.c.fight.aiming.over).toBe(1);
    const { palm } = her.animator.aimBody;
    intent.attackHeld = false;
    let least = 1;
    her.play(0.15, FPS, () => {
      look();
      least = Math.min(least, Math.max(palm.load.swell, palm.gilt));
    });
    expect(palm.load.charge).toBe(0);
    expect(least).toBeGreaterThan(0.9);
  });

  it('gives a quick tap the hand of an aimed bolt', () => {
    for (const run of [false, true]) {
      const { s, her, intent, look } = start();
      if (run) s.move(0);
      her.play(0.5, FPS, look);
      intent.cast = true;
      let [star, open] = [0, 0];
      her.play(0.6, FPS, () => {
        look();
        intent.cast = false;
        star = Math.max(star, her.animator.aimBody.palm.star);
        if (her.animator.aimBody.palm.star > 0.05) {
          const [a, b, c] = [1, 2, 3].map((k) => drawn(her, `middle_0${k}_l`));
          open = Math.max(open, b.clone().sub(a).normalize().dot(c.sub(b).normalize()));
        }
      });
      expect(star).toBeGreaterThan(0.1);
      expect(open).toBeGreaterThan(0.85);
    }
  });

  it('aims and casts with her left hand, that shoulder in front, and keeps her weapon in the right one', () => {
    for (const arms of ['sword', 'daggers', 'hands'] as const)
      for (const quick of [false, true]) {
        const { s, her, intent, look } = start();
        intent.arms = arms;
        her.play(1.2, FPS, () => {
          look();
          intent.arms = null;
        });
        intent.cast = true;
        intent.castHeld = !quick;
        her.play(quick ? 0.13 : 0.8, FPS, () => {
          look();
          intent.cast = false;
        });
        const { daggers, sword } = her.animator.fighter;
        expect([daggers[0], daggers[1], sword]).toEqual([0, arms === 'daggers' ? 1 : 0, arms === 'sword' ? 1 : 0]);
        const ahead = (bone: string) => drawn(her, bone).z - s.c.pos.z;
        expect(ahead('hand_l')).toBeGreaterThan(0.5);
        expect(ahead('hand_r')).toBeLessThan(0.2);
        expect(ahead('upperarm_l') - ahead('upperarm_r')).toBeGreaterThan(0.12);
      }
  }, 20_000);

  it('holds a bolt that she charges on the run in front of her, and thrusts it out', () => {
    const { s, her, intent } = start();
    s.move(0);
    her.play(1, FPS);
    /** How far her left hand is ahead of her middle and how high, and how high her head is. */
    const hand = () => {
      const at = drawn(her, 'hand_l').sub(s.c.pos);
      return { ahead: at.z, up: at.y, head: drawn(her, 'head').y - s.c.pos.y };
    };
    intent.fire = intent.fireHeld = true;
    her.play(0.7, FPS);
    const held: ReturnType<typeof hand>[] = [];
    her.play(0.8, FPS, () => held.push(hand()));
    // Her steps swing the other arm. This one stays up, before her chest.
    for (const h of held) {
      expect(h.ahead).toBeGreaterThan(0.25);
      expect(h.up).toBeGreaterThan(1);
      expect(h.up).toBeLessThan(h.head + 0.12);
    }
    const [low, high] = [Math.min(...held.map((h) => h.up)), Math.max(...held.map((h) => h.up))];
    expect(high - low).toBeLessThan(0.2);
    intent.fireHeld = false;
    let far = 0;
    her.play(0.3, FPS, () => (far = Math.max(far, hand().ahead)));
    expect(far).toBeGreaterThan(Math.max(...held.map((h) => h.ahead)) + 0.08);
    // Once the fight is over it swings along again.
    her.play(2.6, FPS);
    let back = Infinity;
    her.play(0.7, FPS, () => (back = Math.min(back, hand().ahead)));
    expect(back).toBeLessThan(0.15);
  });

  it('keeps the point of the sword off the ground, whatever she does', () => {
    const { s, her, intent, look } = start();
    intent.arms = 'sword';
    her.play(1.2, FPS, () => {
      look();
      intent.arms = null;
    });
    intent.castHeld = true;
    const { fighter, sk } = her.animator;
    const { axis, center } = fighter.grips[1];
    const tip = center.clone().addScaledVector(axis, 0.9);
    let lowest = Infinity;
    const watch = () => {
      look();
      lowest = Math.min(lowest, drawn(her, sk.names[sk.b.hand_r], tip).y - s.c.pos.y);
    };
    her.play(0.6, FPS, watch);
    for (const yaw of [0, 90, 180, -90]) {
      s.move(yaw);
      her.play(0.7, FPS, watch);
    }
    intent.move.set(0, 0, 0);
    intent.attack = intent.attackHeld = true;
    her.play(1, FPS, () => {
      watch();
      intent.attack = false;
    });
    intent.attackHeld = false;
    her.play(0.5, FPS, watch);
    expect(lowest).toBeGreaterThan(0.05);
  });

  it('goes from one spell to the next without a jerk', () => {
    const { s, her, intent, look } = start();
    intent.castHeld = true;
    her.play(0.8, FPS, look);
    const places: Vector3[] = [];
    for (const spell of ['ember', 'ray', 'bolt', 'ray', 'ember'] as const) {
      s.c.fight.spell = spell;
      her.play(0.4, FPS, () => {
        look();
        places.push(drawn(her, 'hand_l').sub(s.c.pos));
      });
    }
    for (let i = 2; i < places.length; i++) expect(places[i].clone().add(places[i - 2]).addScaledVector(places[i - 1], -2).length() * FPS * FPS).toBeLessThan(90);
  });

  it('keeps a planted foot where it landed, whichever way she goes', () => {
    for (const yaw of [0, -90, 90, 180]) {
      const { s, her, intent, look } = start();
      intent.castHeld = true;
      s.move(yaw);
      her.play(0.8, FPS, look);
      const slips: number[] = [];
      let last: Vector3[] | null = null;
      her.play(1, FPS, () => {
        look();
        const now = ['foot_l', 'foot_r'].map((b) => drawn(her, b, new Vector3(0, -0.06, 0.125)));
        const { contact } = her.animator.aimBody;
        if (last) for (const k of [0, 1]) if (contact[k]) slips.push(now[k].distanceTo(last[k]) * FPS);
        last = now;
      });
      expect(s.c.vel.length()).toBeCloseTo(C.aim.speed, 1);
      expect(slips.length).toBeGreaterThan(10);
      expect(slips.sort((a, b) => a - b)[slips.length >> 1]).toBeLessThan(0.7);
    }
  });

  it('raises and lowers her hand out of a run without a jerk of her body', () => {
    const { s, her, intent, look } = start();
    s.move(0);
    her.play(1, FPS, look);
    const places: Vector3[][] = [];
    const watch = () => {
      look();
      places.push(['pelvis', 'head'].map((b) => drawn(her, b).sub(s.c.pos)));
    };
    intent.castHeld = true;
    her.play(0.7, FPS, watch);
    intent.castHeld = false;
    her.play(0.7, FPS, watch);
    for (const k of [0, 1])
      for (let i = 2; i < places.length; i++) {
        const [a, b, c] = [places[i - 2][k], places[i - 1][k], places[i][k]];
        expect(c.clone().add(a).addScaledVector(b, -2).length() * FPS * FPS).toBeLessThan(60);
      }
  });
});

describe('the crosshair', () => {
  it('has the lines of an ember where it really is after 14, 17 and 20 m', () => {
    const s = Sim.flat().place(0, 40, 0);
    s.c.fight.spell = 'ember';
    s.c.intent.castHeld = true;
    s.step(C.aim.hold + 0.05, (c) => {
      c.intent.look.set(0, 0, 1);
      c.intent.eye.copy(c.pos).add(new Vector3(-0.6, 1.5, -C.aimCamera.distance));
    });
    s.c.intent.attack = true;
    s.step(1 / 120);
    const from = s.c.fight.aiming.from.clone();
    const eye = from.z - PAST - C.aimCamera.distance;
    const [shot] = s.battle.shots;
    const seen: number[] = [];
    s.step(1.2, () => {
      const next = EMBER_RANGES[seen.length];
      if (next && shot.pos.z - from.z >= next) seen.push((from.y - shot.pos.y) / (shot.pos.z - eye));
    });
    expect(seen).toHaveLength(3);
    seen.forEach((slope, i) => expect(Math.abs(slope - drop(EMBER_RANGES[i]))).toBeLessThan(0.012));
  });

  it('opens up as a bolt charges, once more for gold, and closes in on somebody', () => {
    const aiming = { charge: 0, over: 0, foe: null };
    const ring = (now: object) => shapeOf({ spell: 'bolt', aiming: { ...aiming, ...now } } as never, 700);
    const [quick, full, gold] = [ring({}), ring({ charge: 1 }), ring({ charge: 1, over: 1 })];
    expect(full.ring).toBeGreaterThan(quick.ring);
    expect(gold.ring).toBeGreaterThan(full.ring);
    expect([quick.gems, gold.gems > 0]).toEqual([0, true]);
    expect(ring({ foe: {} }).line[0].distance).toBeLessThan(quick.line[0].distance);
  });
});
