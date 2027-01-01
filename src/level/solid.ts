import { Data3DTexture, LinearFilter, RedFormat, Vector3 } from 'three';
import type { Collider } from '../physics/colliders';
import { GroundCollider } from '../physics/ground';
import type { CollisionWorld } from '../physics/world';

/*
 * Where there is stone, as a coarse block of numbers for the graphics card. Light of spells looks into it on its way to a
 * surface, so that walls keep it from what is behind them. The ground is left out, as it is hardly ever between two places above it.
 */

/** Metres between the numbers. */
const CELL = 0.4;

/** Metres around stone that count as stone in part, for whoever looks for it. */
export const BLUR = 0.35;

export const SOLID = { stone: { value: null as Data3DTexture | null }, from: { value: new Vector3() }, span: { value: new Vector3() } };

const ground = 0.05;
const stands = (c: Collider) => c.aabb.max.y > ground && !(c instanceof GroundCollider);
const _p = new Vector3();
const _q = new Vector3();
const _n = new Vector3();

export function fillSolid({ colliders }: CollisionWorld): void {
  const blocks = colliders.filter(stands);
  const min = new Vector3(Infinity, 0, Infinity);
  const max = new Vector3(-Infinity, 0, -Infinity);
  for (const { aabb } of blocks) {
    min.min(aabb.min);
    max.max(aabb.max);
  }
  min.set(min.x - CELL, -CELL, min.z - CELL);
  const [w, h, d] = max.addScalar(CELL).sub(min).toArray().map((v) => Math.ceil(v / CELL));
  const data = new Uint8Array(w * h * d);
  const cells = (low: number, high: number, from: number, count: number) => [Math.max(0, Math.floor((low - from) / CELL - 0.5)), Math.min(count - 1, Math.ceil((high - from) / CELL))];
  for (const c of blocks) {
    const [x0, x1] = cells(c.aabb.min.x, c.aabb.max.x, min.x, w);
    const [y0, y1] = cells(c.aabb.min.y, c.aabb.max.y, min.y, h);
    const [z0, z1] = cells(c.aabb.min.z, c.aabb.max.z, min.z, d);
    for (let z = z0; z <= z1; z++) {
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const i = (z * h + y) * w + x;
          if (data[i] === 255) continue;
          _p.set(min.x + (x + 0.5) * CELL, min.y + (y + 0.5) * CELL, min.z + (z + 0.5) * CELL);
          // Thin walls would fall between the cells, so everything counts as a little thicker than it is.
          const share = 0.85 - c.closest(_p, _q, _n) / CELL;
          if (share > 0) data[i] = Math.max(data[i], Math.min(1, share) * 255);
        }
      }
    }
  }
  const t = new Data3DTexture(data, w, h, d);
  t.format = RedFormat;
  t.minFilter = t.magFilter = LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  SOLID.stone.value?.dispose();
  SOLID.stone.value = t;
  SOLID.from.value.copy(min);
  SOLID.span.value.set(w, h, d).multiplyScalar(CELL);
}

/** Metres from a place to the nearest stone, up to `reach`. */
export function freeAround(world: CollisionWorld, p: Vector3, reach: number): number {
  let least = reach;
  for (const c of world.near(p, reach)) if (stands(c)) least = Math.min(least, c.closest(p, _q, _n));
  return Math.max(0, least);
}

/** GLSL: how much light gets to a place from a light that lies `way` from it and has no stone within `free` metres: 0 behind a wall, 1 in the open. */
export const REACHED = /* glsl */ `
uniform highp sampler3D solidStone;
uniform vec3 solidFrom, solidSpan;
float reached(vec3 place, vec3 facing, vec3 way, float free) {
  // It starts a little off the surface, or the stone would shade itself.
  place += facing * 0.32;
  way -= facing * 0.32;
  float far = length(way), steps = floor(clamp(far / 0.6, 2.0, 14.0)), blocked = 0.0;
  // Neighbouring pixels look in slightly different places, which softens the edge of the shade.
  float shift = 0.2 + 0.6 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  for (float i = 0.0; i < steps; i++) {
    float gone = (i + shift) / steps * 0.94;
    if (far * (1.0 - gone) < free) break;
    vec3 cell = (place + way * gone - solidFrom) / solidSpan;
    if (cell.y > 1.0) break;
    blocked = max(blocked, textureLod(solidStone, cell, 0.0).r);
    if (blocked > 0.8) return 0.0;
  }
  return 1.0 - smoothstep(0.45, 0.8, blocked);
}`;
