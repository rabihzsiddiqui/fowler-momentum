import { C } from '../../config';
import type { State } from '../character';
import { groundMove, strafe } from './ground';

/** The short crouch before take-off. She keeps her speed and can still steer. */
export const squat: State = {
  tick(c, dt) {
    const foe = c.fight.engaged(c);
    const onGround = c.fight.aiming.on ? strafe(c, dt, C.aim.speed, null, C.aim.facing) : foe ? strafe(c, dt, C.lock.speed, foe) : groundMove(c, dt);
    if (c.time >= C.jump.anticipation || !onGround) c.launch(C.jump.height, false);
  },
};
