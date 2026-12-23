import { ELEMENTS, type ElementDef } from './elements';

export const MAX_ELEMENTS = 5;

/** The elements chosen for the next cast, in the order pressed. */
export class SpellQueue {
  private items: ElementDef[] = [];
  onChange: () => void = () => {};

  get elements(): readonly ElementDef[] { return this.items; }

  clear() {
    this.items = [];
    this.onChange();
  }

  press(code: string) {
    const element = ELEMENTS.find((e) => e.code === code);
    if (element && this.items.length < MAX_ELEMENTS) this.items.push(element);
    else if (code === 'Backspace' && this.items.length) this.items.pop();
    else if (code === 'KeyC' && this.items.length) this.items = [];
    else return;
    this.onChange();
  }
}
