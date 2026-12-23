/** Uses physical key codes, so WASD works on any keyboard layout. */
export class InputManager {
  readonly keys = new Set<string>();
  /** Cursor in normalised device coordinates. */
  readonly pointer = { x: 0, y: 0 };
  private pressed = new Set<string>();
  private wheel = 0;
  onKey: (code: string) => void = () => {};

  constructor() {
    addEventListener('keydown', (e) => {
      if (e.code === 'Space') e.preventDefault();
      if (!e.repeat) { this.pressed.add(e.code); this.onKey(e.code); }
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.pressed.clear(); });
    addEventListener('pointermove', (e) => {
      this.pointer.x = (e.clientX / innerWidth) * 2 - 1;
      this.pointer.y = 1 - (e.clientY / innerHeight) * 2;
    });
    addEventListener('mousedown', (e) => { this.pressed.add(`Mouse${e.button}`); this.keys.add(`Mouse${e.button}`); });
    addEventListener('mouseup', (e) => this.keys.delete(`Mouse${e.button}`));
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('wheel', (e) => { this.wheel += e.deltaY; }, { passive: true });
  }

  get sprinting() {
    return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
  }

  /** True once per key press. */
  consume(code: string) {
    return this.pressed.delete(code);
  }

  takeWheel() {
    const amount = this.wheel;
    this.wheel = 0;
    return amount;
  }
}
