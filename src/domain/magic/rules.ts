// Game tuning. The numbers, names and non-matrix rules are provisional, not Magic Engine canon.
export type Delivery = 'پرتابه' | 'پرتو' | 'افشانه' | 'میدان' | 'سپر';
export interface Profile { ref?: string; damage: number; heal: number; cost: number; status?: string; delivery: Delivery }

const p = (damage: number, cost: number, delivery: Delivery, status?: string, ref?: string, heal = 0): Profile =>
  ({ damage, cost, delivery, status, ref, heal });

export const PROFILES: Record<string, Profile> = {
  fire: p(14, 10, 'افشانه', 'سوختن', 'ENE.HEAT'), ice: p(11, 9, 'پرتابه', 'کندی', 'ENE.COLD'),
  lightning: p(15, 12, 'پرتو', 'شوک', 'ENE.ELECTRICITY'), light: p(8, 9, 'پرتو', 'خیرگی', 'ENE.LIGHT'),
  darkness: p(9, 9, 'میدان', 'نابینایی', 'ENE.DARKNESS'), water: p(4, 6, 'افشانه', 'خیس', 'MAT.WATER'),
  wind: p(5, 6, 'افشانه', 'پس‌رانی', 'MAT.AIR'), earth: p(16, 11, 'پرتابه', 'گیجی', 'MAT.SOIL'),
  metal: p(18, 12, 'پرتابه', 'شکستن زره', 'MAT.METAL'), wood: p(10, 8, 'پرتابه', 'ریشه‌گیر', 'MAT.WOOD'),
  healing: p(0, 12, 'پرتو', undefined, 'DOM.BIO.LIFE', 15), decay: p(9, 11, 'میدان', 'پوسیدگی', 'DOM.BIO.DECAY'),
  space: p(6, 14, 'میدان', 'کشش فضایی'), blood: p(13, 10, 'پرتابه', 'خونریزی'),
  necromancy: p(10, 14, 'میدان', 'وحشت'), chaos: p(17, 13, 'میدان', 'آشفتگی'),
  arcane: p(16, 12, 'پرتو', 'مهر آرکین'), shield: p(0, 10, 'سپر', 'محافظت'),
};

export const GAME_COUNTERS = [['healing', 'necromancy'], ['healing', 'decay'], ['healing', 'arcane']];

export const REACTIONS = [
  { needs: ['fire', 'wood', 'wind'], name: 'احتراق', bonus: 1.6, status: 'آتش‌سوزی' },
  { needs: ['water', 'lightning'], name: 'آب برق‌دار', bonus: 1.4, status: 'شوک زنجیره‌ای' },
  { needs: ['water', 'ice'], name: 'انجماد', bonus: 1.2, status: 'یخ‌زدگی' },
  { needs: ['water', 'fire'], name: 'بخار داغ', bonus: 1.1, status: 'دید کم' },
  { needs: ['metal', 'lightning'], name: 'رسانش فلزی', bonus: 1.3, status: 'شوک' },
  { needs: ['water', 'earth'], name: 'گل‌ولای', bonus: 1, status: 'کندی' },
  { needs: ['earth', 'fire'], name: 'گدازه', bonus: 1.4, status: 'سوختن' },
  { needs: ['fire', 'wind'], name: 'گردباد آتش', bonus: 1.25, status: 'آتش‌سوزی' },
  { needs: ['blood', 'necromancy'], name: 'آیین خون', bonus: 1.5, status: 'وحشت' },
  { needs: ['healing', 'shield'], name: 'میدان شفا', bonus: 1, status: 'محافظت' },
];
