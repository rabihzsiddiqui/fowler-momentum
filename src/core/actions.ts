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

/** What sticks do, and keys have to do one by one. */
export type Step = 'forward' | 'back' | 'left' | 'right';

/** What a player asks of the game and not of her. */
export const COMMANDS = ['gate', 'lap', 'map', 'help', 'tuning', 'menu'] as const;
export type Command = (typeof COMMANDS)[number];

/** What the player used last. Decides which buttons the screen names or shows. */
export type Device = 'keys' | 'pad' | 'touch';
