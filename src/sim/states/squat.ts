import { C } from '../../config';
import type { State } from '../character';
import { groundMove } from './ground';

/** The short crouch before take-off. She keeps her speed and can still steer. */
export const squat: State = {
  tick(c, dt) {
    const onGround = groundMove(c, dt);
    if (c.time >= C.jump.anticipation || !onGround) c.launch(C.jump.height, false);
  },
};
