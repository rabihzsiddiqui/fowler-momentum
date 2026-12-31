import { C } from '../../config';
import { yawOf } from '../../core/math';
import type { Character, State } from '../character';
import { gravityAt } from '../jump';
import { airLedge } from './hang';
import { airWall, wallAhead, wallJump } from './wall';

export const air: State = {
  tick(c, dt) {
    const { intent, vel } = c;
    c.ground.on = false;
    const foe = c.fight.engaged(c);

    if (c.fight.attackBuffer > 0 && c.time > 0.05 && c.gather <= 0) return c.fight.airAttack(c);
    if (c.jumpBuffer > 0) {
      if (!c.jumped && c.offGround < C.jump.coyote) {
        c.pos.y = Math.max(c.pos.y, c.peakY);
        c.launch(C.jump.height, false);
      } else if (c.wallGrace > 0 && c.lastWall) {
        wallJump(c, c.lastWall.normal, c.lastWall.side);
      } else if (wallAhead(c)) {
        // The press waits until she is there.
        c.jumpBuffer = Math.max(c.jumpBuffer, dt * 1.5);
      } else if (c.airJumps > 0 && c.time > 0.08 && c.gather <= 0) c.spread();
    }

    // Once the button came up, a second jump stays a small one.
    const wings = c.gather > 0 || c.winged;
    if (wings && !c.full && !intent.jumpHeld) c.light = true;
    const held = intent.jumpHeld && !(wings && c.light);
    if (c.gather > 0) {
      c.gather -= dt;
      if (c.gather < 1e-6) c.beat();
    } else if (c.jumped && !c.cutDone && !held && c.time > C.jump.minRiseTime) {
      if (vel.y > 0) vel.y *= C.jump.cut;
      c.cutDone = true;
    } else if (c.winged && !c.cutDone && c.time + C.wings.open >= C.jump.fullPress) {
      // Held this long, it is a full one, whenever she lets go.
      c.full = c.cutDone = true;
      c.events.push({ type: 'full' });
    }

    fall(c, dt / 2);
    // While she aims, no wall and no ledge pulls her hand down.
    const { aiming } = c.fight;
    if (!aiming.on && (airLedge(c) || airWall(c))) return;
    c.steerAir(dt);
    if (aiming.on) c.face(intent.lookYaw, dt, C.aim.facing);
    else if (foe) c.face(c.fight.bearing(c, foe), dt, C.lock.facing);
    else if (c.speed > 1) c.face(yawOf(vel.x, vel.z), dt, C.run.facingHalflife * 1.8);

    c.move(dt);
    // Gravity in two halves around the move, so heights do not depend on the tick length.
    fall(c, dt / 2);
    c.peakY = Math.max(c.peakY, c.pos.y);

    // A foot that clears the edge by a little still counts, which makes near misses land.
    if (vel.y <= 0 && c.probeGround(C.body.step + 0.02, 0.02)) {
      // With her wings open she does not come down any more, she takes off from there.
      if (c.gather > 0) c.beat();
      else c.land();
    }
  },
};

const fall = (c: Character, dt: number) => {
  if (c.gather > 0) c.vel.y *= 0.5 ** (dt / Math.max(C.jump.airJumpCatch, 1e-3));
  else c.vel.y = Math.max(-C.gravity.terminal, c.vel.y - gravityAt(c.vel.y, c.lift) * dt);
};
