/** Everything a key, a button or a thumb can ask for. Which device it comes from makes no difference to the game. */
export type Action =
  | 'jump' | 'slide' | 'sprint'
  | 'strike' | 'guard' | 'lock'
  | 'cast' | 'bolt' | 'ember' | 'ray'
  | 'weapon' | 'style';

/** What the player used last. Decides which buttons the screen names or shows. */
export type Device = 'keys' | 'pad' | 'touch';
