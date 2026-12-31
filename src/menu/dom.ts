export function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = className;
  e.textContent = text;
  return e;
}

export function button(text: string, press: () => void, className = ''): HTMLButtonElement {
  const e = element('button', className, text);
  e.type = 'button';
  e.addEventListener('click', press);
  return e;
}

/** The parts of a page that show a value. Call it when the value may have changed somewhere else. */
export type Show = () => void;

let ids = 0;
const id = () => `m${++ids}`;

/** A row of choices, of which one is taken. `names` are what they say. */
export function choices(parent: Element, label: string, names: readonly string[], chosen: () => number, pick: (i: number) => void): Show {
  const row = element('div', 'setting');
  const name = element('h2', '', label);
  name.id = id();
  const group = element('div', 'choices');
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-labelledby', name.id);
  const buttons = names.map((text, i) => {
    const b = button(text, () => pick(i));
    b.setAttribute('role', 'radio');
    return b;
  });
  group.append(...buttons);
  row.append(name, group);
  parent.append(row);
  return () => buttons.forEach((b, i) => b.setAttribute('aria-checked', String(chosen() === i)));
}

export interface Range {
  min: number;
  /** Asked again whenever the value is shown, if it depends on something. */
  max: number | (() => number);
  step: number;
  /** What it says next to the slider. */
  says: (value: number) => string;
}

export const percent: Range = { min: 0, max: 1, step: 0.05, says: (v) => `${Math.round(v * 100)}%` };

export function slider(parent: Element, label: string, { min, max, step, says }: Range, get: () => number, set: (value: number) => void, className = ''): Show {
  const row = element('div', `slider ${className}`);
  const input = element('input');
  Object.assign(input, { type: 'range', id: id(), min: String(min), step: String(step) });
  const name = element('label', '', label);
  name.htmlFor = input.id;
  const value = element('output');
  const show = () => {
    // Before the value, which it would cut off.
    input.max = String(typeof max === 'function' ? max() : max);
    input.value = String(get());
    value.textContent = says(get());
  };
  input.addEventListener('input', () => {
    set(Number(input.value));
    value.textContent = says(Number(input.value));
  });
  row.append(name, value, input);
  parent.append(row);
  return show;
}

export function check(parent: Element, label: string, get: () => boolean, set: (on: boolean) => void, className = ''): Show {
  const row = element('label', `check ${className}`, label);
  const input = element('input');
  input.type = 'checkbox';
  input.addEventListener('change', () => set(input.checked));
  row.append(input);
  parent.append(row);
  return () => (input.checked = get());
}
