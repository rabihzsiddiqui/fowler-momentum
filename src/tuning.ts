import { applyChanges, changed } from './config';

// The tuning panel and the menu change the same values, in `C`. What differs from the defaults is kept in this browser.

const STORE = 'kestrel.tuning';

export function loadTuning(): void {
  try {
    applyChanges(JSON.parse(localStorage.getItem(STORE) ?? '{}'));
  } catch {
    /* nothing saved */
  }
}

export function saveTuning(): void {
  try {
    localStorage.setItem(STORE, JSON.stringify(changed()));
  } catch {
    /* storage can be blocked, the change then lasts until the page closes */
  }
}
