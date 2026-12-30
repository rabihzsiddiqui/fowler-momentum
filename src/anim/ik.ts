import { Quaternion, Vector3 } from 'three';
import { clamp } from '../core/math';
import type { ModelSpace, Pose, Skeleton } from './skeleton';

const _ab = new Vector3();
const _bc = new Vector3();
const _at = new Vector3();
const _axis = new Vector3();
const _to = new Vector3();
const _dir = new Vector3();
const _q = new Quaternion();
const _p = new Quaternion();
const _was = new Quaternion();

/** Turns a bone by a model space rotation and refreshes it and its children down to `last`. */
export function turnModel(sk: Skeleton, pose: Pose, model: ModelSpace, bone: number, turn: Quaternion): void {
  _p.copy(model.rot[sk.parents[bone]]).invert();
  pose.rot[bone].copy(_p.multiply(turn).multiply(model.rot[bone])).normalize();
}

export interface LimbTarget {
  /** Where the end of the limb goes, in model space. */
  position: Vector3;
  /** Direction the knee or elbow should point, or null to keep the one in the pose. */
  pole: Vector3 | null;
  /** Hinge axis to fall back on while the limb is straight. */
  hinge: Vector3;
}

/**
 * Two bone IK. Moves joint `c` onto the target by bending at `b` and aiming from `a`,
 * and leaves the end bone's own model rotation as it was. The model space of the limb
 * and everything below `c` is refreshed.
 *
 * Returns how far the target was out of reach.
 */
export function solveLimb(sk: Skeleton, pose: Pose, model: ModelSpace, a: number, b: number, c: number, t: LimbTarget, stretch = 0.9985): number {
  _was.copy(model.rot[c]);
  const la = _ab.subVectors(model.pos[b], model.pos[a]).length();
  const lb = _bc.subVectors(model.pos[c], model.pos[b]).length();
  _at.subVectors(t.position, model.pos[a]);
  const wanted = _at.length();
  const reach = (la + lb) * stretch;
  const d = clamp(wanted, Math.abs(la - lb) + 0.02, reach);

  // Bend the middle joint to the length that is needed.
  _axis.crossVectors(_ab, _bc);
  if (_axis.lengthSq() < 1e-8 * la * lb) _axis.copy(t.hinge).applyQuaternion(model.rot[a]);
  _axis.normalize();
  const now = Math.atan2(_to.crossVectors(_ab, _bc).dot(_axis), _ab.dot(_bc));
  const need = Math.PI - Math.acos(clamp((la * la + lb * lb - d * d) / (2 * la * lb), -1, 1));
  turnModel(sk, pose, model, b, _q.setFromAxisAngle(_axis, need - now));
  model.solveOne(pose, b);
  model.solveOne(pose, c);

  // Aim the whole limb at the target.
  _dir.subVectors(model.pos[c], model.pos[a]).normalize();
  _to.copy(_at).normalize();
  turnModel(sk, pose, model, a, _q.setFromUnitVectors(_dir, _to));
  model.solveOne(pose, a);
  model.solveOne(pose, b);

  // Swing the middle joint around the aim towards the pole.
  if (t.pole) {
    _dir.subVectors(model.pos[b], model.pos[a]);
    _dir.addScaledVector(_to, -_dir.dot(_to));
    _axis.copy(t.pole).addScaledVector(_to, -t.pole.dot(_to));
    if (_dir.lengthSq() > 1e-8 && _axis.lengthSq() > 1e-8) {
      const angle = Math.atan2(_ab.crossVectors(_dir, _axis).dot(_to), _dir.dot(_axis));
      turnModel(sk, pose, model, a, _q.setFromAxisAngle(_to, angle));
      model.solveOne(pose, a);
      model.solveOne(pose, b);
    }
  }

  // The hand or foot keeps the orientation it had.
  pose.rot[c].copy(model.rot[b]).invert().multiply(_was).normalize();
  model.solveOne(pose, c);
  return Math.max(0, wanted - reach);
}

/** Sets the model space rotation of a bone. */
export function setModelRotation(sk: Skeleton, pose: Pose, model: ModelSpace, bone: number, rot: Quaternion): void {
  pose.rot[bone].copy(model.rot[sk.parents[bone]]).invert().multiply(rot).normalize();
  model.solveOne(pose, bone);
}
