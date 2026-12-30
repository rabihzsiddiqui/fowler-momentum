import { Vector3 } from 'three';

/** What the player wants this tick, already turned into world directions. */
export class Intent {
  /** Flat direction, length 0 to 1. */
  readonly move = new Vector3();
  sprint = false;
  jump = false;
  jumpHeld = false;
  crouch = false;
  crouchHeld = false;
  attack = false;
  cast = false;
  focus = false;
  /** Camera yaw, for facing while focused. */
  lookYaw = 0;

  /** Presses last one tick, holds stay. */
  clearPresses(): void {
    this.jump = this.crouch = this.attack = this.cast = false;
  }
}
