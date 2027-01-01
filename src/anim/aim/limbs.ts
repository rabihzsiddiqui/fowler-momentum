import * as THREE from 'three';
import type { Frame } from './frame';

// Arms and hands, posed as in Peak Fowler.

/**
 * How a hand is held, in radians. With everything at zero the arm hangs down, fingers straight, palm to her side.
 * The roll turns the palm back, and the wrist then bends it up to face forward.
 */
export interface HandPose {
  roll: number;
  wrist: number;
  thumb: number;
  index: number;
  middle: number;
  ring: number;
  pinky: number;
  /** Where the magic gathers: 0 is the fingertip, 1 is in front of the palm. */
  palm: number;
}

export const POSE_PARTS = ['roll', 'wrist', 'thumb', 'index', 'middle', 'ring', 'pinky', 'palm'] as const;
export const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'] as const;

/** How much each joint of a finger bends, from the knuckle on. */
const CURL = [1, 1.1, 0.7];
/** A thumb is turned this far against the fingers, round its own length and in radians, so that it bends across the palm and not out of it. */
const THUMB = { turned: 1.13, bends: [0.3, 0.8, 0.9] };

const STILL = new THREE.Quaternion();
const Y = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);
const AHEAD = new THREE.Vector3(0, 0, -1);
const X = new THREE.Vector3(1, 0, 0);
export const turn = (x: number, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));

/** Bends are in radians: the upper arm swung forwards, splayed outwards and turned inwards, then the elbow. */
export interface ArmPose {
  swing: number;
  splay: number;
  twist: number;
  elbow: number;
}

/** One arm, posed as if it hung straight down at rest, whatever its real resting pose is. */
export class Arm {
  /** How far the upper arm has turned from hanging straight down. */
  readonly swing = new THREE.Quaternion();
  private bones: Record<'shoulder' | 'upper' | 'lower' | 'hand', THREE.Bone>;
  /** Turns that take each part from its resting pose to hanging straight down with the palm to her side. */
  private hang: Record<'upper' | 'lower' | 'hand', THREE.Quaternion>;
  /** `straight` takes each part of a finger from lying ahead, with its hinge across, to how it is at rest. */
  private fingers: { bones: THREE.Bone[]; axis: THREE.Vector3; bends: readonly number[]; straight: THREE.Quaternion[] }[];
  /** Turns the hand from its resting pose to lying palm down with its fingers ahead. */
  private readonly flat: THREE.Quaternion;
  /** From the shoulder's joint to the arm's, and how long both halves of the arm are. */
  private readonly long: { upper: number; lower: number };
  /** The hand's own directions at rest: along the fingers, across towards the thumb, and out of its back. */
  readonly along: THREE.Vector3;
  readonly across: THREE.Vector3;
  readonly back: THREE.Vector3;
  readonly tip = new THREE.Vector3();
  readonly palm = new THREE.Vector3();

  constructor(body: Frame, readonly side: number) {
    const s = side > 0 ? 'r' : 'l';
    const bone = (name: string) => body.bones.get(`${name}_${s}`)!;
    const start = (name: string) => body.rest.get(`${name}_${s}`)!.start;
    const way = (from: string, to: string) => start(to).clone().sub(start(from)).normalize();
    this.bones = { shoulder: bone('clavicle'), upper: bone('upperarm'), lower: bone('lowerarm'), hand: bone('hand') };

    const along = way('hand', 'middle_01');
    const across = way('pinky_01', 'index_01').addScaledVector(along, -way('pinky_01', 'index_01').dot(along)).normalize();
    const palm = new THREE.Vector3().crossVectors(across, along).multiplyScalar(side);
    this.along = along;
    this.across = across;
    this.back = palm.clone().negate();
    const frame = (a: THREE.Vector3, b: THREE.Vector3) => new THREE.Matrix4().makeBasis(a, b, new THREE.Vector3().crossVectors(a, b));
    const hand = new THREE.Quaternion().setFromRotationMatrix(
      frame(DOWN.clone(), new THREE.Vector3(0, 0, -1)).multiply(frame(along, across).transpose()),
    );
    const upper = new THREE.Quaternion().setFromUnitVectors(way('upperarm', 'lowerarm'), DOWN);
    const lower = new THREE.Quaternion().setFromUnitVectors(way('lowerarm', 'hand'), DOWN);
    this.flat = new THREE.Quaternion().setFromRotationMatrix(frame(AHEAD, X.clone().negate()).multiply(frame(along, across).transpose()));
    this.long = { upper: start('upperarm').distanceTo(start('lowerarm')), lower: start('lowerarm').distanceTo(start('hand')) };
    // The forearm takes half of the hand's twist, as a real one does.
    const extra = hand.clone().multiply(lower.clone().invert());
    const twist = 2 * Math.atan2(extra.y, extra.w);
    lower.premultiply(new THREE.Quaternion().setFromAxisAngle(Y, Math.atan2(Math.sin(twist), Math.cos(twist)) / 2));
    this.hang = { upper, lower, hand };

    this.fingers = FINGERS.map((name, i) => {
      const parts = [1, 2, 3].map((k) => `${name}_0${k}`), direction = way(parts[0]!, parts[2]!);
      // Which way the soft side faces.
      const pad = i ? palm : palm.clone().applyAxisAngle(direction, -side * THUMB.turned);
      const straight = parts.map((part, k) => {
        const next = k < 2 ? way(part, parts[k + 1]!) : body.rest.get(`${part}_${s}`)!.end.clone().sub(start(part));
        // Only the forefinger has a tip. The others end the way they came.
        const ahead = next.length() > 1e-6 ? next.normalize() : way(parts[1]!, parts[2]!);
        const hinge = new THREE.Vector3().crossVectors(direction, pad);
        hinge.addScaledVector(ahead, -hinge.dot(ahead)).normalize().negate();
        return new THREE.Quaternion().setFromRotationMatrix(frame(ahead, hinge).multiply(frame(AHEAD, X).transpose()));
      });
      return { bones: parts.map(bone), axis: new THREE.Vector3().crossVectors(direction, pad).normalize(), bends: i ? CURL : THUMB.bends, straight };
    });
    const { start: last, end } = body.rest.get(`index_03_${s}`)!;
    this.tip.copy(end).addScaledVector(end.clone().sub(last).normalize(), 0.012).sub(start('hand'));
    this.palm.copy(along).multiplyScalar(0.05).addScaledVector(palm, 0.04);
  }

  /**
   * `base` turns the whole arm at the shoulder. The shoulder itself can go forwards and up,
   * in radians, which moves the arm but doesn't turn it.
   */
  pose({ swing, splay, twist, elbow }: ArmPose, hand: HandPose, base = STILL, [ahead, up]: readonly [number, number] = [0, 0]): void {
    const { bones, hang, side } = this;
    this.swing.copy(base).multiply(turn(swing, 0, side * splay));
    bones.shoulder.quaternion.copy(turn(0, side * ahead, side * up));
    bones.upper.quaternion.copy(bones.shoulder.quaternion).invert().multiply(this.swing).multiply(hang.upper);
    // Half the roll happens in the forearm and half at the wrist.
    const bend = turn(0, side * twist).multiply(turn(elbow)).multiply(turn(0, (side * hand.roll) / 2));
    const parent = hang.upper.clone().invert();
    bones.lower.quaternion.copy(parent).multiply(bend).multiply(hang.lower);
    const wrist = turn(0, (side * hand.roll) / 2).multiply(turn(0, 0, side * hand.wrist));
    bones.hand.quaternion.copy(hang.lower).invert().multiply(wrist).multiply(hang.hand);
    this.fingers.forEach(({ bones: joints, axis, bends }, i) => {
      const curl = hand[FINGERS[i]!];
      joints.forEach((joint, k) => joint.quaternion.setFromAxisAngle(axis, curl * bends[k]!));
    });
  }

  /**
   * Bends the arm so that the hand is where `Palm` has it, seen from the shoulder. `base` is the way she aims. The elbow goes where the
   * forearm points as it does there, as far as the length of the arm allows. `share` below 1 leaves some of the pose from before.
   */
  reach({ wrist, along, turned, fingers }: Held, base: THREE.Quaternion, [ahead, up]: readonly [number, number], share: number): void {
    const { bones, hang, side, long } = this, { upper: a, lower: b } = long;
    // All of it is told from the way she aims. An arm that is nearly straight eases into being straight.
    const straight = a + b - 0.002, ease = 0.05, over = wrist.length() - straight + ease;
    const far = over > 0 ? straight - ease * Math.exp(-over / ease) : wrist.length();
    const to = wrist.clone().normalize(), cos = THREE.MathUtils.clamp((a * a + far * far - b * b) / (2 * a * far), -1, 1);
    const elbow = to.clone().multiplyScalar(far).addScaledVector(along, -b);
    elbow.addScaledVector(DOWN, 0.02).addScaledVector(to, -elbow.dot(to)).normalize();
    const upper = to.clone().multiplyScalar(cos).addScaledVector(elbow, Math.sqrt(1 - cos * cos));
    const lower = to.clone().multiplyScalar(far).addScaledVector(upper, -a).normalize();

    // The same angles as in a pose.
    this.swing.copy(base).multiply(turn(Math.atan2(-upper.z, -upper.y), 0, Math.asin(THREE.MathUtils.clamp(upper.x, -1, 1))));
    const inwards = lower.applyQuaternion(base).applyQuaternion(this.swing.clone().invert());
    const arm = this.swing.clone().multiply(turn(0, Math.atan2(-inwards.x, -inwards.z))).multiply(turn(Math.acos(THREE.MathUtils.clamp(-inwards.y, -1, 1))));
    const hand = base.clone().multiply(turned).multiply(this.flat);
    // The forearm takes half of what the hand is rolled.
    const rolled = arm.clone().invert().multiply(hand).multiply(hang.hand.clone().invert()), roll = 2 * Math.atan2(rolled.y, rolled.w);
    const forearm = arm.multiply(turn(0, Math.atan2(Math.sin(roll), Math.cos(roll)) / 2)).multiply(hang.lower);

    const shoulder = turn(0, side * ahead, side * up), whole = this.swing.clone().multiply(hang.upper);
    bones.upper.quaternion.slerp(shoulder.invert().multiply(whole), share);
    bones.hand.quaternion.slerp(forearm.clone().invert().multiply(hand), share);
    bones.lower.quaternion.slerp(whole.invert().multiply(forearm), share);
    this.close(fingers, share);
  }

  /** The hand and its fingers as `Palm` has them, whatever arm they are on. Gives back how the hand is turned. */
  grasp({ turned, fingers }: Held, base: THREE.Quaternion): THREE.Quaternion {
    this.close(fingers, 1);
    return base.clone().multiply(turned).multiply(this.flat);
  }

  private close(fingers: Held['fingers'], share: number): void {
    const flat = this.flat.clone().invert();
    this.fingers.forEach(({ bones: joints, straight }, i) => {
      let before = STILL;
      joints.forEach((joint, k) => {
        const now = flat.clone().multiply(fingers[i]![k]!).multiply(straight[k]!.clone().invert());
        joint.quaternion.slerp(before.clone().invert().multiply(now), share);
        before = now;
      });
    });
  }

  /** Where something in the hand is on its bone, told as `Palm` does: away from the thumb, out of the back, towards the wrist. */
  inHand({ x, y, z }: THREE.Vector3): THREE.Vector3 {
    return this.across.clone().multiplyScalar(-x).addScaledVector(this.back, y).addScaledVector(this.along, -z);
  }
}

/** A hand held out, seen from the shoulder as she aims: right, up, back towards her. See `Palm`. */
export interface Held {
  wrist: THREE.Vector3;
  /** The way the forearm points. */
  along: THREE.Vector3;
  /** How the hand is turned from lying palm down with its fingers ahead, and each part of each finger from the hand. */
  turned: THREE.Quaternion;
  fingers: readonly (readonly THREE.Quaternion[])[];
}
