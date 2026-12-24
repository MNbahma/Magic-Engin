import { pairStatus } from './combine';
import { ELEMENTS } from './elements';
import { affect, noStatus, reactSurface, type Surface } from './interactions';

export interface SurfaceProbe {
  reaction: 'conduct' | 'remove' | null;
  finalKind: Surface['kind'];
}

export interface ElementPairInteraction {
  first: string;
  second: string;
  compatibility: string;
  statusMultiplier: number;
  resultingStatus: ReturnType<typeof noStatus>;
  waterSurface: SurfaceProbe;
  iceSurface: SurfaceProbe;
}

/** Builds the complete ordered 18×18 pair matrix from the live game rules. */
export function buildElementInteractionMatrix(): ElementPairInteraction[][] {
  return ELEMENTS.map((first) => ELEMENTS.map((second) => {
    const resultingStatus = noStatus();
    const statusMultiplier = affect(resultingStatus, [first.id, second.id]);

    const water: Surface = { x: 0, z: 0, radius: 1, kind: 'water', life: 10 };
    const ice: Surface = { x: 0, z: 0, radius: 1, kind: 'ice', life: 10 };
    const waterReaction = reactSurface(water, [first.id, second.id]);
    const iceReaction = reactSurface(ice, [first.id, second.id]);

    return {
      first: first.id,
      second: second.id,
      compatibility: pairStatus(first.id, second.id),
      statusMultiplier,
      resultingStatus,
      waterSurface: { reaction: waterReaction, finalKind: water.kind },
      iceSurface: { reaction: iceReaction, finalKind: ice.kind },
    };
  }));
}

/** Stable serialisable snapshot for tests, debug tools and future spell-book UI. */
export function getElementInteractionSnapshot() {
  return {
    elements: ELEMENTS.map(({ id, name }) => ({ id, name })),
    pairs: buildElementInteractionMatrix(),
  };
}
