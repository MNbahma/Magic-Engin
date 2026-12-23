/** Uses physical key codes, so movement is independent of keyboard layout. */
export class InputManager {
  readonly keys = new Set<string>();
  readonly pointer = { x: 0, y: 0 };
  private pressed = new Set<string>();
  private wheel = 0;
  private listeners = new AbortController();
  onKey: (code: string) => void = () => {};

  constructor() {
    const signal = this.listeners.signal;
    addEventListener('keydown', (e) => {
      if (e.code === 'Space') e.preventDefault();
      if (!e.repeat) { this.pressed.add(e.code); this.onKey(e.code); }
      this.keys.add(e.code);
    }, { signal });
    addEventListener('keyup', (e) => this.keys.delete(e.code), { signal });
    addEventListener('blur', () => this.clear(), { signal });
    addEventListener('pointermove', (e) => {
      this.pointer.x = (e.clientX / Math.max(1, innerWidth)) * 2 - 1;
      this.pointer.y = 1 - (e.clientY / Math.max(1, innerHeight)) * 2;
    }, { signal });
    addEventListener('mousedown', (e) => {
      this.pressed.add(`Mouse${e.button}`);
      this.keys.add(`Mouse${e.button}`);
    }, { signal });
    addEventListener('mouseup', (e) => this.keys.delete(`Mouse${e.button}`), { signal });
    addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
    addEventListener('wheel', (e) => { this.wheel += e.deltaY; }, { passive: true, signal });
  }

  get sprinting() { return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'); }

  consume(code: string) { return this.pressed.delete(code); }

  takeWheel() {
    const amount = this.wheel;
    this.wheel = 0;
    return amount;
  }

  clear() {
    this.keys.clear();
    this.pressed.clear();
    this.wheel = 0;
  }

  dispose() {
    this.clear();
    this.listeners.abort();
    this.onKey = () => {};
  }
}
