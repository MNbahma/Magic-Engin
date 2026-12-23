import type { Spell } from '../magic/combine';
import { ELEMENTS, type ElementDef } from '../magic/elements';
import { MAX_ELEMENTS } from '../magic/SpellQueue';

export class Hud {
  private slots: HTMLElement[];
  private info = document.createElement('div');
  private bars = document.createElement('div');

  constructor(root: HTMLElement) {
    const hud = document.createElement('div');
    hud.id = 'hud';
    const palette = ELEMENTS.map((e) => `<span style="--c:${e.color}"><kbd>${e.key}</kbd> ${e.name}</span>`);
    hud.innerHTML = `<div id="queue">${'<i></i>'.repeat(MAX_ELEMENTS)}</div><div id="palette">${palette.join('')}</div>`;
    this.info.id = 'spell';
    hud.prepend(this.info);
    root.append(hud);
    this.bars.id = 'bars';
    this.bars.innerHTML = '<b></b><b></b><p></p>';
    root.append(this.bars);
    this.slots = [...hud.querySelectorAll<HTMLElement>('#queue i')];
  }

  stats(health: number, mana: number, message: string) {
    const [h, m, note] = [...this.bars.children] as HTMLElement[];
    h.style.width = `${health * 2}px`;
    m.style.width = `${mana * 2}px`;
    if (note.textContent !== message) note.textContent = message;
  }

  preview(spell: Spell | null) {
    if (!spell) this.info.textContent = '';
    else if (!spell.castable) this.info.textContent = `${spell.name}: قابل اجرا نیست (پسماند ${spell.residue})`;
    else this.info.textContent = [
      `${spell.name} (${spell.delivery})${spell.unknownPairs ? '، آزمایشی' : ''}`,
      `آسیب ${spell.damage}، درمان ${spell.heal}، مانا ${spell.cost}، پایداری ${Math.round(spell.stability * 100)}٪`,
      [...spell.statuses, ...(spell.residue ? [`پسماند ${spell.residue}`] : [])].join('، '),
    ].join('\n');
  }

  show(elements: readonly ElementDef[]) {
    this.slots.forEach((slot, i) => {
      slot.textContent = elements[i]?.name ?? '';
      slot.style.borderColor = elements[i]?.color ?? '';
    });
  }
}
