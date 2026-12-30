import { Vector3 } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { type Scene, bruteLine, cues, herLine } from '../src/audio/cues';
import { SOUNDS, catalogue } from '../src/audio/samples';
import { Voice } from '../src/audio/voice';
import { C, resetConfig } from '../src/config';
import type { Foe, FoeKind, FoeState } from '../src/sim/combat/foe';
import { type ShotKind, Shot } from '../src/sim/combat/shots';
import { makeHeavy, makeRush, makeStrike } from '../src/sim/combat/strikes';
import type { HitWeight, SimEvent } from '../src/sim/events';
import { Sim } from './sim';

afterEach(resetConfig);

const O = new Vector3();
const calm: Scene = { beaten: false, charge: 0, direct: false };
const names = (e: SimEvent, scene: Partial<Scene> = {}) => cues(e, { ...calm, ...scene }).map((c) => c.name);
const foe = (kind: FoeKind, state: FoeState = 'idle', dead = false) => ({ kind, state, dead, pos: O }) as Foe;
const hit = (kind: FoeKind, weight: HitWeight, drive = 0, state: FoeState = 'stun', dead = false): SimEvent => ({ type: 'hit', foe: foe(kind, state, dead), at: O, dir: O, power: 5, weight, drive });
const shot = (kind: ShotKind, travelled = 5) => Object.assign(new Shot(kind, kind !== 'orb', new Vector3(), new Vector3(), 0, 1, 1, 0.1, kind === 'ember' ? 1.5 : 0), { travelled });
const hurt = (down: boolean): SimEvent => ({ type: 'hurt', at: O, dir: O, power: 5, down });

describe('recordings', () => {
  it('are all there, and none is shipped for nothing', () => {
    expect([...catalogue().keys()].sort()).toEqual([...SOUNDS].sort());
  });
});

describe('what plays when', () => {
  it('gives each spell its own sound', () => {
    expect((['bolt', 'ember', 'ray', 'orb'] as const).map((k) => names({ type: 'shot', shot: shot(k) }))).toEqual([['bolt'], ['ember'], ['ray'], ['ember']]);
  });

  it('chips the stone only where a spell meets nobody, and lets it fade in the distance', () => {
    expect(names({ type: 'burst', shot: shot('bolt') })).toEqual(['chip']);
    expect(names({ type: 'burst', shot: shot('bolt') }, { direct: true })).toEqual([]);
    expect(names({ type: 'burst', shot: shot('ember') }, { direct: true })).toEqual(['blast']);
    expect(names({ type: 'burst', shot: shot('ember', C.cast.range + 1) })).toEqual([]);
  });

  it('makes a charged strike sound charged, from the swing to the blow', () => {
    const swing = (charge: number) => names({ type: 'swing', strike: makeHeavy(charge) });
    expect([swing(0.2), swing(0.7), swing(1)]).toEqual([[], ['bolt-full'], ['bolt-release']]);
    const blow = (charge: number) => names(hit('dummy', 'heavy'), { charge });
    expect([blow(0.2), blow(0.7), blow(1)]).toEqual([['slam'], ['slam', 'bolt-land'], ['slam', 'burst']]);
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

  it('lands louder from higher up, and steps make no sound', () => {
    const land = (impact: number) => cues({ type: 'land', impact, fall: 1, kind: 'soft' }, calm);
    expect(land(1)).toEqual([]);
    expect(land(11)[0].volume!).toBeGreaterThan(land(5)[0].volume!);
  });

  it('hears the wings beat when they do, whatever the sliders say', () => {
    const jump = (wings: boolean): SimEvent => ({ type: 'jump', air: true, speed: 6, wall: 0, wings });
    expect(names(jump(false))).toEqual(['jump']);
    const beat = () => cues(jump(true), calm).find((c) => c.name === 'bird')!;
    const before = beat().delay!;
    // The first beat of the recording is loudest 0.035 s in, at the speed it is played at.
    expect(before + 0.035 / beat().pitch!).toBeCloseTo(C.wings.open + 0.45 * C.wings.beat, 5);
    C.wings.open += 0.1;
    expect(beat().delay! - before).toBeCloseTo(0.1, 5);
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

  it('stays quiet on ordinary strikes and calls out on finishers', () => {
    const line = (step: number) => herLine({ type: 'swing', strike: makeStrike('chop', step) }, calm)?.line ?? null;
    expect([line(0), line(1), line(2)]).toEqual([null, null, 'cast']);
    expect(herLine({ type: 'swing', strike: makeRush('knee') }, calm)).toBeNull();
    expect(herLine({ type: 'swing', strike: makeHeavy(1) }, calm)).toEqual({ line: 'overcast', chance: 1 });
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
    s.c.launch(1.5, true, 0, true);
    const e = s.c.events.find((x) => x.type === 'jump')!;
    expect(names(e)).toEqual(['jump', 'bird']);
  });
});
