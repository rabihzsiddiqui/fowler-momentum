import { Vector3 } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { type Scene, bruteLine, cues, herLine } from '../src/audio/cues';
import { SOUNDS, catalogue, riseOf } from '../src/audio/samples';
import { Footfalls, type Footing, rush, scrape, step } from '../src/audio/steps';
import { Voice } from '../src/audio/voice';
import { C, resetConfig } from '../src/config';
import type { Foe, FoeKind, FoeState } from '../src/sim/combat/foe';
import { type ShotKind, Shot } from '../src/sim/combat/shots';
import { type Strike, makeHeavy, makeRush, makeStrike } from '../src/sim/combat/strikes';
import type { HitWeight, SimEvent } from '../src/sim/events';
import { Sim } from './sim';

afterEach(resetConfig);

const O = new Vector3();
const calm: Scene = { beaten: false, armed: true, charge: 0, direct: false };
const names = (e: SimEvent, scene: Partial<Scene> = {}) => cues(e, { ...calm, ...scene }).map((c) => c.name);
const foe = (kind: FoeKind, state: FoeState = 'idle', dead = false) => ({ kind, state, dead, pos: O }) as Foe;
const hit = (kind: FoeKind, weight: HitWeight, drive = 0, state: FoeState = 'stun', dead = false): SimEvent => ({ type: 'hit', foe: foe(kind, state, dead), at: O, dir: O, power: 5, weight, drive });
const magic = (charge: number, gold = false, aimed = true) => ({ aimed, charge, gold, size: 0.1, prey: null });
const shot = (kind: ShotKind, travelled = 5) => Object.assign(new Shot(kind, new Vector3(), new Vector3(), 0, 1, 1, 0.1, kind === 'ember' ? 1.5 : 0, C.cast.range, kind === 'orb' ? null : magic(0, false, false)), { travelled });
const hurt = (down: boolean): SimEvent => ({ type: 'hurt', at: O, dir: O, power: 5, down });

describe('recordings', () => {
  it('are all there, and none is shipped for nothing', () => {
    expect([...catalogue().keys()].sort()).toEqual([...SOUNDS].sort());
  });
});

describe('what plays when', () => {
  it('gives each spell its own sound', () => {
    // Hers are heard as they leave her hand, and not a second time as the shot appears.
    expect((['bolt', 'ember', 'ray'] as const).map((spell) => names({ type: 'fire', spell, charge: 0, gold: false, aimed: false }))).toEqual([['bolt'], ['ember'], ['ray']]);
    expect((['bolt', 'ember', 'orb'] as const).map((k) => names({ type: 'shot', shot: shot(k) }))).toEqual([[], [], ['ember']]);
  });

  it('chips the stone only where a spell meets nobody, and lets it fade in the distance', () => {
    expect(names({ type: 'burst', shot: shot('bolt') })).toEqual(['chip']);
    expect(names({ type: 'burst', shot: shot('bolt') }, { direct: true })).toEqual([]);
    expect(names({ type: 'burst', shot: shot('ember') }, { direct: true })).toEqual(['blast']);
    expect(names({ type: 'burst', shot: shot('ember', C.cast.range + 1) })).toEqual([]);
  });

  it('gives aimed spells the sounds of Peak Fowler, from the hand to where they land', () => {
    const fire = (spell: 'bolt' | 'ember' | 'ray', charge = 0, gold = false) => names({ type: 'fire', spell, charge, gold, aimed: true });
    expect([fire('bolt'), fire('bolt', 0.3), fire('bolt', 0.8), fire('bolt', 1, true), fire('ember'), fire('ray')]).toEqual([['bolt'], ['bolt'], ['bolt-full'], ['bolt-release'], ['ember'], ['ray']]);
    const aimed = (charge: number, gold = false, kind: ShotKind = 'bolt') => Object.assign(shot(kind), { magic: magic(charge, gold) });
    // Quick ones come nine times a second, so stone stays silent.
    expect(names({ type: 'burst', shot: aimed(0) })).toEqual([]);
    expect(names({ type: 'burst', shot: aimed(0.8) })).toEqual(['bolt-land']);
    expect(names({ type: 'burst', shot: aimed(1, true) }, { direct: true })).toEqual(['burst', 'slam']);
    expect(names({ type: 'burst', shot: aimed(0, false, 'ember') })).toEqual(['blast']);
    expect([0.2, 0.8, 1].map((charge) => herLine({ type: 'fire', spell: 'bolt', charge, gold: charge === 1, aimed: true }, calm)?.line)).toEqual([undefined, 'cast', 'overcast']);
  });

  it('makes a charged strike sound charged, from the swing to the blow', () => {
    const swing = (charge: number) => names({ type: 'swing', strike: makeHeavy(charge) });
    expect([swing(0.2), swing(0.7), swing(1)]).toEqual([['swing'], ['swing', 'bolt-full'], ['swing', 'bolt-release']]);
    const blow = (charge: number) => names(hit('dummy', 'heavy'), { charge });
    expect([blow(0.2), blow(0.7), blow(1)]).toEqual([['slam'], ['slam', 'bolt-land'], ['slam', 'burst']]);
  });

  it('swings blades through plain air, and nothing rings when they land', () => {
    const swing = (sword: boolean, step: number) => cues({ type: 'swing', strike: { ...makeStrike('chop', step), arms: sword ? 'sword' : 'daggers' } }, calm);
    expect([swing(false, 0), swing(true, 0)].map((l) => l.map((c) => c.name))).toEqual([['swing'], ['swing-sword']]);
    expect(swing(true, 2)[0].pitch!).toBeLessThan(swing(true, 0)[0].pitch!);
    expect(names({ type: 'swing', strike: makeRush('knee') })).toEqual([]);
    for (const kind of ['dummy', 'brute', 'caster'] as const) for (const weight of ['light', 'heavy', 'finisher'] as const) expect(names(hit(kind, weight))).not.toContain('chip');
  });

  it('is deeper the faster she runs into somebody', () => {
    const [slow, fast] = [0.2, 1].map((drive) => cues(hit('dummy', 'light', drive), calm)[0]);
    expect([slow.name, fast.name]).toEqual(['thud', 'thud']);
    expect(fast.pitch!).toBeLessThan(slow.pitch!);
    expect(fast.volume!).toBeGreaterThan(slow.volume!);
  });

  it('tells a hit from a defeat', () => {
    expect([names(hurt(false)), names(hurt(true), { beaten: true })]).toEqual([['hurt'], ['hurt', 'takedown']]);
    expect([herLine(hurt(false), calm), herLine(hurt(true), calm), herLine(hurt(true), { ...calm, beaten: true })].map((l) => l?.line)).toEqual(['light', 'heavy', 'death']);
  });

  it('lands louder from higher up, and a stair is no landing', () => {
    const land = (impact: number) => cues({ type: 'land', impact, fall: 1, kind: 'soft' }, calm);
    expect(land(1)).toEqual([]);
    expect(land(11)[0].volume!).toBeGreaterThan(land(5)[0].volume!);
    expect(land(17)[0].volume!).toBeGreaterThan(land(13)[0].volume!);
    // Both heels, far enough apart to be two knocks.
    expect(land(11).filter((c) => c.name === 'step').map((c) => c.delay)).toEqual([0, 0.04]);
  });

  it('hears the wings beat when they do, whatever the sliders say', () => {
    const jump = (wings: boolean): SimEvent => ({ type: 'jump', air: true, speed: 6, wall: 0, wings });
    expect(names(jump(false))).toEqual(['jump']);
    const beat = () => cues(jump(true), calm).find((c) => c.name === 'bird')!;
    const before = beat().delay!;
    // The first beat of the recording is loudest 0.035 s in, at the speed it is played at.
    expect(before + 0.035 / beat().pitch!).toBeCloseTo(C.wings.open + 0.2 * C.wings.beat, 5);
    C.wings.open += 0.1;
    expect(beat().delay! - before).toBeCloseTo(0.1, 5);
  });

  it('draws a blade with a click and air, and leaves daggers and sword becoming one to the recording of it', () => {
    const style = (arms: 'hands' | 'daggers' | 'sword', from: 'hands' | 'daggers' | 'sword') => names({ type: 'style', arms, from });
    expect(style('daggers', 'hands')).toEqual(['switch', 'swing']);
    expect(style('sword', 'hands')).toEqual(['switch', 'swing-sword']);
    expect(style('hands', 'sword')).toEqual(['switch']);
    expect(style('sword', 'daggers')).toEqual([]);
  });
});

describe('how she moves', () => {
  const dt = 1 / 60;
  /** How often a foot is heard. `at` says which feet are down in each picture. */
  const heard = (f: Footfalls, frames: number, at: (i: number) => readonly [boolean, boolean]) => Array.from({ length: frames }, (_, i) => f.update(feet(...at(i)), dt)).filter(Boolean).length;
  const feet = (left: boolean, right: boolean): Footing[] => [left, right].map((down) => ({ down, at: O }));

  it('hears each foot once as it comes down', () => {
    // Two steps a cycle of 0.6 s, for 3 s.
    const run = (i: number) => [i % 36 < 12, i % 36 >= 18 && i % 36 < 30] as const;
    const f = new Footfalls();
    f.update(feet(false, false), dt);
    expect(heard(f, 180, run)).toBe(10);
    expect(heard(new Footfalls(), 180, () => [true, true])).toBe(0);
  });

  it('is one sound when both feet land, and none right after a landing', () => {
    const both = (i: number) => [i > 4, i > 5] as const;
    expect(heard(new Footfalls(), 60, both)).toBe(1);
    const f = new Footfalls();
    f.update(feet(false, false), dt);
    f.hush();
    expect(heard(f, 60, both)).toBe(0);
  });

  /** A left foot that comes down from `height` in `seconds` and slides along on the way, at some number of pictures a second. */
  const stamp = (height: number, seconds: number, along = 0, fps = 60, normal?: Vector3) => {
    const f = new Footfalls(), n = Math.round(seconds * fps);
    const place = (u: number) => new Vector3(0, 0, along * seconds * u).addScaledVector(normal ?? new Vector3(0, 1, 0), height * (1 - u));
    f.update([{ down: false, at: place(0) }, { down: true, at: O }], 1 / fps, false, normal);
    let tread = null;
    for (let i = 1; i <= n; i++) tread = f.update([{ down: i === n, at: place(i / n) }, { down: true, at: O }], 1 / fps, false, normal);
    return tread!;
  };

  it('knows how fast a foot came down, at any frame rate and on walls', () => {
    for (const fps of [30, 60, 120]) {
      expect(stamp(0.3, 0.1, 4, fps).drop).toBeCloseTo(3, 1);
      expect(stamp(0.3, 0.1, 4, fps).sweep).toBeCloseTo(4, 1);
    }
    expect(stamp(0.3, 0.1, 0, 60, new Vector3(1, 0, 0)).drop).toBeCloseTo(3, 5);
  });

  it('takes a new start for no step of hers', () => {
    const f = new Footfalls();
    f.update([{ down: false, at: new Vector3(0, 40, 0) }, { down: true, at: O }], dt);
    expect(f.update([{ down: true, at: O }, { down: true, at: O }], dt)!.drop).toBe(0);
  });

  it('steps louder the faster she is, and deeper in a sprint', () => {
    const [creep, jog, run, sprint] = [[0.8, 1.2], [1.2, 3.8], [1.8, C.run.speed], [2.8, C.sprint.speed]].map(([drop, speed]) => step({ drop, sweep: speed }, speed, false));
    expect(creep.volume!).toBeLessThan(run.volume! * 0.35);
    expect(jog.volume!).toBeLessThan(run.volume! * 0.7);
    expect(sprint.volume!).toBeGreaterThan(run.volume! * 1.5);
    expect(sprint.pitch!).toBeLessThan(run.pitch!);
    expect(run.pitch!).toBeLessThan(creep.pitch!);
  });

  it('hears in attacks whether she lunges or only shuffles', () => {
    const [shuffle, plant, lunge] = [[0.3, 0.7], [2.5, 1], [3, 10]].map(([drop, sweep]) => step({ drop, sweep }, 0, true).volume!);
    expect(shuffle).toBeLessThan(0.15);
    expect(plant).toBeGreaterThan(shuffle * 4);
    expect(lunge).toBeGreaterThan(plant);
    C.sound.stepsFight = 0;
    expect(step({ drop: 3, sweep: 10 }, 0, true).volume).toBe(0);
    expect(step({ drop: 3, sweep: 10 }, 0, false).volume).toBeGreaterThan(0);
  });

  it('steps softer on grass, without the click of her heels', () => {
    const [stone, grass] = [false, true].map((soft) => step({ drop: 2.8, sweep: 11 }, 11, false, soft));
    expect(grass.volume!).toBeLessThan(stone.volume!);
    expect(grass.pitch!).toBeLessThan(stone.pitch!);
    expect(grass.dull!).toBeLessThan(2000);
    expect(stone.dull).toBeUndefined();
  });

  it('has no wind at a run, some in a sprint and all of it in a long fall', () => {
    expect(rush(C.run.speed).volume).toBe(0);
    expect(rush(C.sprint.speed).volume).toBeGreaterThan(0.1);
    expect(rush(C.sprint.speed).volume).toBeLessThan(0.5);
    expect(rush(34).volume).toBe(1);
    expect(scrape(0).volume).toBe(0);
    expect(scrape(12).volume).toBeGreaterThan(scrape(5).volume);
  });
});

describe('voices', () => {
  it('says one thing at a time, and lets pain cut in', () => {
    const v = new Voice();
    expect(v.wants('overcast', 10)).toBe(true);
    v.speak('overcast', 10, 1);
    expect([v.wants('leap', 10.2), v.wants('light', 10.2), v.wants('leap', 11)]).toEqual([false, true, true]);
    v.speak('light', 10.2, 0.3);
    // The same cry does not come twice in a row, a worse one does.
    expect([v.wants('light', 10.6), v.wants('heavy', 10.3)]).toEqual([false, true]);
  });

  it('says small things only after she has been quiet for a while', () => {
    const v = new Voice();
    v.speak('power', 10, 0.5);
    expect([v.wants('quick', 10.6), v.wants('quick', 11.4), v.wants('vault', 11.4), v.wants('land', 10.6)]).toEqual([false, true, false, true]);
  });

  it('has a shout for every kind of strike, loudest as it falls', () => {
    const strike = (strike: Strike) => herLine({ type: 'strike', strike }, calm);
    const lines = (list: Strike[]) => list.map((s) => strike(s)?.line ?? null);
    expect(lines([0, 1, 2].map((step) => makeStrike('chop', step)))).toEqual(['quick', 'quick', 'power']);
    expect(lines((['knee', 'ram', 'wheel', 'spring', 'slide', 'fly', 'wall'] as const).map((kind) => makeRush(kind)))).toEqual(['quick', 'power', 'kick', 'kick', 'kick', 'kick', 'kick']);
    const { startup } = makeStrike('chop', 2);
    expect(strike(makeStrike('chop', 2))!.peak).toBe(startup);
    expect(strike(makeStrike('chop', 0))!.chance).toBeLessThan(0.5);
    // A charge has shouts of its own, and they come with the light it lets go.
    expect(lines([makeHeavy(0.2), makeHeavy(0.7), makeHeavy(1)])).toEqual(['power', null, null]);
    expect([0.2, 0.7, 1].map((c) => herLine({ type: 'swing', strike: makeHeavy(c) }, calm)?.line ?? null)).toEqual([null, 'cast', 'overcast']);
    expect(herLine({ type: 'swing', strike: makeStrike('chop', 2) }, calm)).toBeNull();
    expect([true, false].map((armed) => herLine({ type: 'dive', landed: false }, { ...calm, armed })!.line)).toEqual(['power', 'kick']);
  });

  it('groans when she comes down from higher than she can jump', () => {
    const land = (fall: number, kind: 'hard' | 'roll' | 'crash') => herLine({ type: 'land', impact: 15, fall, kind }, calm)?.line ?? null;
    expect(land(C.jump.height + C.jump.airJumpHeight, 'hard')).toBeNull();
    const high = C.jump.height + C.jump.airJumpHeight + 1;
    expect([land(high, 'hard'), land(high, 'roll'), land(13, 'crash')]).toEqual(['land', 'land', 'heavy']);
  });

  it('strains when she pulls herself up, and hardly for a vault', () => {
    expect((['mantle', 'vault', 'kong', 'hop'] as const).map((kind) => herLine({ type: 'trick', kind }, calm)?.line ?? null)).toEqual(['climb', 'vault', 'vault', null]);
  });

  it('knows when a recording is loud', () => {
    const sound = Float32Array.from({ length: 4000 }, (_, i) => Math.sin(i) * Math.min(1, i / 2000));
    expect(riseOf(sound, 10000)).toBeCloseTo(0.1, 1);
    expect(riseOf(new Float32Array(100), 10000)).toBe(0);
  });

  it('never talks over the growl that warns of a slam', () => {
    expect(bruteLine({ type: 'foe', foe: foe('brute'), what: 'windup' })).toBe('strain');
    expect(bruteLine(hit('brute', 'light', 0, 'windup'))).toBeNull();
    expect(bruteLine(hit('brute', 'light'))).toBe('light');
    expect(bruteLine(hit('brute', 'heavy', 0, 'down'))).toBe('heavy');
    expect(bruteLine(hit('brute', 'heavy', 0, 'down', true))).toBeNull();
  });

  it('belongs to the brute only', () => {
    for (const kind of ['dummy', 'caster'] as const) {
      expect(bruteLine({ type: 'foe', foe: foe(kind), what: 'windup' })).toBeNull();
      expect(bruteLine(hit(kind, 'heavy'))).toBeNull();
    }
  });
});

describe('a real jump', () => {
  it('sends what the sounds listen for', () => {
    const s = Sim.flat().place(0, 0, 0);
    s.c.spread();
    const e = s.c.events.find((x) => x.type === 'jump')!;
    expect(names(e)).toEqual(['jump', 'bird']);
    // The blow of air comes with what throws her up, and not with the press.
    s.c.events.length = 0;
    s.c.beat();
    expect(s.c.events.flatMap((x) => names(x))).toEqual(['flap']);
  });
});
