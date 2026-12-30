import { Vector3 } from 'three';
import type { Arms } from './combat/strikes';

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
  attackHeld = false;
  /** Casts the spell that was used last. */
  cast = false;
  /** Casts this spell: 1 bolt, 2 ember, 3 ray, 0 none. */
  spell = 0;
  /** Turns to the next spell, 1, or the one before, -1, without casting. */
  turnSpell = 0;
  guardHeld = false;
  lock = false;
  lockHeld = false;
  /** Quick flick of the camera while locked on: 1 to her left, -1 to her right. */
  flick = 0;
  /** Changes between the two fighting styles. */
  style = false;
  /** Changes between daggers and sword. */
  weapon = false;
  /** Takes exactly this in her hands, for a menu or a wheel. */
  arms: Arms | null = null;
  /** Camera yaw, for picking targets in view. */
  lookYaw = 0;

  /** Presses last one tick, holds stay. */
  clearPresses(): void {
    this.jump = this.crouch = this.attack = this.cast = this.lock = this.style = this.weapon = false;
    this.spell = this.turnSpell = this.flick = 0;
    this.arms = null;
  }
}
