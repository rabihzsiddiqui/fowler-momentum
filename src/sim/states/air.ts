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

    if (c.fight.attackBuffer > 0 && c.fight.style === 'lock' && c.time > 0.05) return c.go('dive');
    if (c.jumpBuffer > 0) {
      if (!c.jumped && c.offGround < C.jump.coyote) {
        c.pos.y = Math.max(c.pos.y, c.peakY);
        c.launch(C.jump.height, false);
      } else if (c.wallGrace > 0 && c.lastWall) {
        wallJump(c, c.lastWall.normal, c.lastWall.side);
      } else if (wallAhead(c)) {
        // The press waits until she is there.
        c.jumpBuffer = Math.max(c.jumpBuffer, dt * 1.5);
      } else if (c.airJumps > 0 && c.time > 0.08) {
        c.airJumps--;
        // A second jump also lets her change direction, but not back to the wall she just left.
        const speed = c.speed;
        if (intent.move.lengthSq() > 0.05 && !c.lastWall?.held) {
          vel.x = intent.move.x * Math.max(speed, C.run.speed * 0.6);
          vel.z = intent.move.z * Math.max(speed, C.run.speed * 0.6);
        }
        c.launch(C.jump.airJumpHeight, true);
      }
    }

    if (c.jumped && !c.cutDone && !intent.jumpHeld && c.time > C.jump.minRiseTime) {
      if (vel.y > 0) vel.y *= C.jump.cut;
      c.cutDone = true;
    }

    fall(c, dt / 2);
    if (airLedge(c) || airWall(c)) return;
    c.steerAir(dt);
    if (foe) c.face(c.fight.bearing(c, foe), dt, C.lock.facing);
    else if (c.speed > 1) c.face(yawOf(vel.x, vel.z), dt, C.run.facingHalflife * 1.8);

    c.move(dt);
    // Gravity in two halves around the move, so heights do not depend on the tick length.
    fall(c, dt / 2);
    c.peakY = Math.max(c.peakY, c.pos.y);

    // A foot that clears the edge by a little still counts, which makes near misses land.
    if (vel.y <= 0 && c.probeGround(C.body.step + 0.02, 0.02)) c.land();
  },
};

const fall = (c: Character, dt: number) => {
  c.vel.y = Math.max(-C.gravity.terminal, c.vel.y - gravityAt(c.vel.y, c.jumped) * dt);
};
