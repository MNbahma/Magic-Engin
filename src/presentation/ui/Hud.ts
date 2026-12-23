import type { Spell } from '../../domain/magic/combine';
import { ELEMENTS, type ElementDef } from '../../domain/magic/elements';
import { MAX_ELEMENTS } from '../../domain/magic/SpellQueue';
import type { GamePhase } from '../../core/GameState';
import type { Upgrade } from '../../domain/progression/ProgressionSystem';
import type { PerformanceSnapshot } from '../../infrastructure/diagnostics/PerformanceMonitor';

export class Hud {
  private slots: HTMLElement[];
  private info = document.createElement('div');
  private bars = document.createElement('div');
  private overlay = document.createElement('section');
  private perf = document.createElement('div');

  constructor(root: HTMLElement) {
    const hud = document.createElement('div');
    hud.id = 'hud';
    const palette = ELEMENTS.map((element) =>
      `<span style="--c:${element.color}"><kbd>${element.key}</kbd> ${element.name}</span>`);
    hud.innerHTML = `<div id="queue">${'<i></i>'.repeat(MAX_ELEMENTS)}</div><div id="palette">${palette.join('')}</div>`;
    this.info.id = 'spell';
    hud.prepend(this.info);
    root.append(hud);

    this.bars.id = 'bars';
    this.bars.innerHTML = '<b></b><b></b><p></p>';
    root.append(this.bars);

    this.overlay.id = 'game-overlay';
    Object.assign(this.overlay.style, {
      position: 'fixed', inset: '0', display: 'none', alignItems: 'center', justifyContent: 'center',
      flexDirection: 'column', gap: '12px', background: '#090817cc', color: '#eee6d4',
      zIndex: '20', textAlign: 'center', direction: 'rtl', fontFamily: 'Tahoma, sans-serif',
      pointerEvents: 'none', padding: '24px',
    });
    root.append(this.overlay);

    this.perf.id = 'performance';
    Object.assign(this.perf.style, {
      position: 'fixed', top: '12px', right: '12px', padding: '5px 8px',
      background: '#100d22cc', color: '#eee6d4', direction: 'ltr',
      font: '12px monospace', pointerEvents: 'none', display: 'none',
    });
    root.append(this.perf);
    this.slots = [...hud.querySelectorAll<HTMLElement>('#queue i')];
  }

  stats(health: number, maxHealth: number, mana: number, maxMana: number, message: string) {
    const [healthBar, manaBar, note] = [...this.bars.children] as HTMLElement[];
    const healthRatio = maxHealth > 0 ? Math.max(0, Math.min(1, health / maxHealth)) : 0;
    const manaRatio = maxMana > 0 ? Math.max(0, Math.min(1, mana / maxMana)) : 0;
    healthBar.style.width = `${healthRatio * 220}px`;
    manaBar.style.width = `${manaRatio * 220}px`;
    healthBar.setAttribute('aria-label', `Health ${Math.round(health)} / ${Math.round(maxHealth)}`);
    manaBar.setAttribute('aria-label', `Mana ${Math.round(mana)} / ${Math.round(maxMana)}`);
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
    this.slots.forEach((slot, index) => {
      slot.textContent = elements[index]?.name ?? '';
      slot.style.borderColor = elements[index]?.color ?? '';
    });
  }

  showPhase(phase: GamePhase) { this.bars.dataset.phase = phase; }

  showOverlay(title: string, lines: readonly string[]) {
    this.overlay.replaceChildren();
    const heading = document.createElement('h2');
    heading.textContent = title;
    heading.style.margin = '0';
    this.overlay.append(heading);
    for (const line of lines) {
      const row = document.createElement('p');
      row.textContent = line;
      row.style.margin = '2px 0';
      this.overlay.append(row);
    }
    this.overlay.style.display = 'flex';
  }

  showRewardChoices(choices: readonly Upgrade[], onSelect: (index: number) => void) {
    this.overlay.replaceChildren();
    this.overlay.setAttribute('role', 'dialog');
    this.overlay.setAttribute('aria-modal', 'true');

    const heading = document.createElement('h2');
    heading.textContent = 'پاداش موج';
    heading.style.margin = '0';
    this.overlay.append(heading);

    const hint = document.createElement('p');
    hint.textContent = 'یک ارتقا انتخاب کن تا موج بعدی آغاز شود.';
    hint.style.margin = '0 0 8px';
    this.overlay.append(hint);

    const options = document.createElement('div');
    Object.assign(options.style, {
      display: 'flex',
      flexDirection: 'column',
      gap: '10px',
      width: 'min(520px, 100%)',
    });

    choices.forEach((choice, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = `${index + 1}. ${choice.title} — ${choice.description}`;
      button.setAttribute('aria-label', `${choice.title}. ${choice.description}`);
      Object.assign(button.style, {
        width: '100%',
        padding: '14px 16px',
        border: '1px solid #a88b58',
        borderRadius: '8px',
        background: '#241d35',
        color: '#f5ead5',
        font: 'inherit',
        fontSize: '15px',
        lineHeight: '1.6',
        textAlign: 'right',
        cursor: 'pointer',
        pointerEvents: 'auto',
      });
      button.addEventListener('click', () => onSelect(index), { once: true });
      options.append(button);
    });

    this.overlay.append(options);
    const keyboardHint = document.createElement('p');
    keyboardHint.textContent = choices.length
      ? `یا برای انتخاب از کلیدهای ۱ تا ${choices.length} استفاده کن.`
      : '';
    keyboardHint.style.margin = '8px 0 0';
    this.overlay.append(keyboardHint);
    this.overlay.style.pointerEvents = 'auto';
    this.overlay.style.display = 'flex';
  }

  hideOverlay() {
    this.overlay.style.display = 'none';
    this.overlay.style.pointerEvents = 'none';
    this.overlay.removeAttribute('role');
    this.overlay.removeAttribute('aria-modal');
  }

  dispose() {
    this.overlay.remove();
    this.perf.remove();
    this.bars.remove();
    this.info.closest('#hud')?.remove();
  }

  performance(snapshot: PerformanceSnapshot | null) {
    this.perf.style.display = snapshot ? 'block' : 'none';
    if (!snapshot) return;
    this.perf.textContent =
      `${snapshot.fps.toFixed(0)} FPS | ${snapshot.averageFrameMs.toFixed(1)} ms | max ${snapshot.worstFrameMs.toFixed(1)} ms | ${snapshot.drawCalls} calls | ${snapshot.triangles} tris | ${snapshot.geometries} geo | ${snapshot.textures} tex`;
  }
}
