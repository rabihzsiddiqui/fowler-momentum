/** Everything a key, a button or a thumb can ask for. Which device it comes from makes no difference to the game. */
export type Action =
  | 'jump' | 'slide' | 'sprint'
  | 'strike' | 'guard' | 'lock'
  // Fire never strikes. It shoots what she aims, or casts quickly.
  | 'cast' | 'fire' | 'bolt' | 'ember' | 'ray'
  // Turn to another spell without casting it.
  | 'nextSpell' | 'lastSpell'
  // Only on the glass: one that starts and ends the aim, and one for all three spells.
  | 'aim' | 'spell'
  // The other blade, bare hands and back, or one of the three by name.
  | 'weapon' | 'style' | 'hands' | 'daggers' | 'sword';

/** What the player used last. Decides which buttons the screen names or shows. */
export type Device = 'keys' | 'pad' | 'touch';
