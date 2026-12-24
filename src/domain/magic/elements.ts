export interface ElementDef { id: string; name: string; color: string; code: string; key: string }

const el = (id: string, name: string, color: string, key: string): ElementDef => ({
  id, name, color, key,
  code: key === '-' ? 'Minus' : key === '=' ? 'Equal' : /\d/.test(key) ? `Digit${key}` : `Key${key}`,
});

export const ELEMENTS: readonly ElementDef[] = [
  el('blood', 'خون', '#a30f2b', '1'), el('fire', 'آتش', '#ff4a1c', '2'),
  el('water', 'آب', '#2f8cff', '3'), el('wind', 'باد', '#bfeee0', '4'),
  el('earth', 'خاک', '#9a6b3f', '5'), el('chaos', 'آشوب', '#ff9500', '6'),
  el('darkness', 'تاریکی', '#5a2d82', '7'), el('lightning', 'صاعقه', '#9d7bff', '8'),
  el('healing', 'درمان', '#46e06a', '9'), el('space', 'فضا', '#3346d3', '0'),
  el('necromancy', 'نکرومنسی', '#2fae8f', '-'), el('decay', 'زوال', '#8a7a55', '='),
  el('light', 'نور', '#fffbe0', 'Q'), el('wood', 'چوب', '#7fa63a', 'E'),
  el('metal', 'فلز', '#aab4c4', 'R'), el('ice', 'یخ', '#a6ecff', 'F'),
  el('arcane', 'آرکین', '#ff3fa4', 'Z'), el('shield', 'سپر', '#f2c94c', 'X'),
];
