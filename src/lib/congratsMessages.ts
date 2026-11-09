export type WinnerRank = 1 | 2 | 3;

export interface CongratsCombo {
  a: number;
  b: number;
  c: number;
}

export interface CongratsVars {
  ism: string;
  ball: number;
  oy: string;
  orin: 1 | 2 | 3;
}

const OPENING: Record<WinnerRank, string[]> = {
  1: [
    'Birinchi o‘rin — munosib e’tirof.',
    'Eng yuqori natija.',
    'Yetakchi natija.',
    'Birinchi o‘rin bilan tabriklaymiz.',
    'Yuqori samaradorlik.',
    'Birinchi pog‘ona.',
    'Oy yakunidagi yetakchi natija.',
    'Barqaror va yuqori ko‘rsatkich.',
    'Birinchi o‘rin — izchil mehnat natijasi.',
    'Yuqori reyting natijasi.',
    'Jamoa reytingida birinchi natija.',
    'Kasbiy mahoratning yuksak ko‘rsatkichi.',
    'Birinchi o‘rin — salmoqli yutuq.',
    'Yetakchilik natijasi.',
    'Aniq maqsad va izchil mehnat samarasi.',
    'Oyning eng yuqori ko‘rsatkichi.',
    'Birinchi o‘rin — alohida e’tirof.',
    'Yuqori natija bilan yakunlangan oy.',
  ],
  2: [
    'Ikkinchi o‘rin — kuchli natija.',
    'Yuqori ko‘rsatkich.',
    'Barqaror natija.',
    'Ikkinchi o‘rin bilan tabriklaymiz.',
    'Oy yakunidagi munosib natija.',
    'Ikkinchi pog‘ona.',
    'Jamoa reytingida yuqori natija.',
    'Izchil mehnat samarasi.',
    'Ikkinchi o‘rin — e’tirofga loyiq yutuq.',
    'Yuqori samaradorlik ko‘rsatkichi.',
    'Oy davomida qayd etilgan kuchli natija.',
    'Kasbiy mahoratning barqaror ko‘rsatkichi.',
    'Ikkinchi o‘rin — salmoqli natija.',
    'Yaxshi natija bilan yakunlangan oy.',
    'Aniq maqsad va izchil yondashuv.',
    'Ikkinchi o‘rin — alohida e’tirof.',
    'Reytingdagi yuqori pog‘ona.',
    'Mehnatingizning munosib natijasi.',
  ],
  3: [
    'Uchinchi o‘rin — e’tirofga loyiq natija.',
    'Reytingdagi kuchli natija.',
    'Uchinchi o‘rin bilan tabriklaymiz.',
    'Oy yakunidagi munosib ko‘rsatkich.',
    'Uchinchi pog‘ona.',
    'Jamoa reytingida e’tirofga sazovor natija.',
    'Izchil mehnat samarasi.',
    'Yuqori natijalar qatoridagi o‘rin.',
    'Uchinchi o‘rin — salmoqli yutuq.',
    'Barqaror samaradorlik.',
    'Oy davomida qayd etilgan yaxshi natija.',
    'Kasbiy yondashuvning munosib ko‘rsatkichi.',
    'Uchinchi o‘rin — alohida e’tirof.',
    'Yaxshi natija bilan yakunlangan oy.',
    'Maqsad sari izchil harakat natijasi.',
    'Reytingdagi e’tirofga loyiq pog‘ona.',
    'Samarali mehnat natijasi.',
    'Jamoa natijasiga qo‘shgan hissangiz uchun rahmat.',
  ],
};

const ACHIEVEMENT = [
  'Siz {oy} oyida jami {ball} ball to‘plab, {o\'rin}-o‘rinni egalladingiz.',
  '{ism}, {oy} oyidagi natijangiz {ball} ball va {o\'rin}-o‘rin bo‘ldi.',
  '{oy} oyida {ball} ball to‘pladingiz va {o\'rin}-o‘rinni egalladingiz.',
  'Jami {ball} ball bilan reytingda {o\'rin}-o‘ringa joylashdingiz.',
  '{ism}, {oy} oyida qayd etgan natijangiz — {ball} ball va {o\'rin}-o‘rin.',
  '{oy} yakunida {ball} ball to‘plab, {o\'rin}-o‘rinni egalladingiz.',
  'To‘plagan {ball} ballingiz {o\'rin}-o‘rinni ta’minladi.',
  '{ism}, oy yakunidagi natijangiz {ball} ball va {o\'rin}-o‘rin.',
  '{oy} oyida {ball} ball bilan kuchli uchlikdan joy oldingiz.',
  'Reytingda {o\'rin}-o‘rin: jami {ball} ball.',
  '{ism}, {oy} davomida to‘plagan {ball} ballingiz sizni {o\'rin}-o‘ringa olib chiqdi.',
  'Oy yakunida {ball} ball bilan {o\'rin}-o‘rinni egalladingiz.',
  '{oy} oyidagi ko‘rsatkichingiz: {ball} ball, reytingdagi o‘rningiz: {o\'rin}.',
  'Reytingda {o\'rin}-o‘rinni egallab, {ball} ball to‘pladingiz.',
  '{ism}, {oy} oyini {ball} ball bilan yakunlab, {o\'rin}-o‘rinni egalladingiz.',
  '{o\'rin}-o‘rinni {oy} oyidagi {ball} ball natijangiz bilan qo‘lga kiritdingiz.',
  'Oy davomida {ball} ball to‘pladingiz va yakuniy reytingda {o\'rin}-o‘ringa chiqdingiz.',
  '{ism}, {oy} oyidagi yakuniy natijangiz — {ball} ball va {o\'rin}-o‘rin.',
];

const CLOSING: Record<WinnerRank, string[]> = {
  1: [
    'Bu natija izchil mehnatingizni aks ettiradi.',
    'Yuqori ko‘rsatkichingiz uchun rahmat.',
    'Kasbiy yondashuvingiz e’tirofga loyiq.',
    'Erishilgan natijani davom ettirishingizni tilaymiz.',
    'Jamoa ishiga qo‘shgan hissangiz qadrlanadi.',
    'Barqaror natijalaringizni davom ettiring.',
    'Mas’uliyatli mehnatingiz uchun minnatdorchilik bildiramiz.',
    'Yutuqlaringiz bardavom bo‘lishini tilaymiz.',
    'Bu natija mehnatingizning munosib e’tirofidir.',
    'Kelgusi faoliyatingizda ham muvaffaqiyat tilaymiz.',
    'Yuqori standartlaringizni saqlab qoling.',
    'Jamoa natijasiga qo‘shgan hissangiz muhim.',
    'Erishgan yutug‘ingiz bilan tabriklaymiz.',
    'Samarali faoliyatingiz uchun tashakkur.',
    'Keyingi davrda ham yuqori natijalar tilaymiz.',
    'Kasbiy mahoratingiz va mas’uliyatingiz qadrlanadi.',
    'Bu yutuq kelgusi ishlaringizga zamin bo‘lsin.',
    'Mehnatingiz uchun yana bir bor rahmat.',
  ],
  2: [
    'Yuqori natijangiz uchun rahmat.',
    'Izchil yondashuvingizni davom ettiring.',
    'Jamoa ishiga qo‘shgan hissangiz qadrlanadi.',
    'Kelgusi davrda ham muvaffaqiyat tilaymiz.',
    'Barqaror mehnatingiz uchun tashakkur.',
    'Erishgan natijangiz e’tirofga loyiq.',
    'Mas’uliyatli faoliyatingizni davom ettiring.',
    'Kasbiy mahoratingiz uchun minnatdorchilik bildiramiz.',
    'Yutuqlaringiz bardavom bo‘lishini tilaymiz.',
    'Bu ko‘rsatkich mehnatingiz samarasidir.',
    'Jamoa natijasiga qo‘shgan hissangiz muhim.',
    'Faoliyatingizdagi izchillikni qadrlaymiz.',
    'Yaxshi natijangiz bilan tabriklaymiz.',
    'Keyingi ishlaringizda ham muvaffaqiyat tilaymiz.',
    'Samarali faoliyatingiz uchun tashakkur.',
    'Yuqori pog‘onadagi natijangiz e’tirof etiladi.',
    'Mehnatingiz uchun minnatdorchilik bildiramiz.',
    'Kelgusi oyda ham muvaffaqiyat tilaymiz.',
  ],
  3: [
    'Natijangiz uchun rahmat.',
    'Izchil yondashuvingizni davom ettiring.',
    'Jamoa ishiga qo‘shgan hissangiz qadrlanadi.',
    'Kelgusi davrda ham muvaffaqiyat tilaymiz.',
    'Barqaror mehnatingiz uchun tashakkur.',
    'Erishgan natijangiz e’tirofga loyiq.',
    'Mas’uliyatli faoliyatingizni davom ettiring.',
    'Kasbiy mahoratingiz uchun minnatdorchilik bildiramiz.',
    'Yutuqlaringiz bardavom bo‘lishini tilaymiz.',
    'Bu ko‘rsatkich mehnatingiz samarasidir.',
    'Jamoa natijasiga qo‘shgan hissangiz muhim.',
    'Faoliyatingizdagi izchillikni qadrlaymiz.',
    'Natijangiz bilan tabriklaymiz.',
    'Keyingi ishlaringizda ham muvaffaqiyat tilaymiz.',
    'Samarali faoliyatingiz uchun tashakkur.',
    'Reytingdagi o‘rningiz e’tirof etiladi.',
    'Mehnatingiz uchun minnatdorchilik bildiramiz.',
    'Kelgusi oyda ham muvaffaqiyat tilaymiz.',
  ],
};

const UZ_MONTHS = [
  'yanvar',
  'fevral',
  'mart',
  'aprel',
  'may',
  'iyun',
  'iyul',
  'avgust',
  'sentabr',
  'oktabr',
  'noyabr',
  'dekabr',
];

export function formatCongratsMonth(monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number);
  if (!year || !month || month < 1 || month > 12) return monthKey;
  return `${year}-yil ${UZ_MONTHS[month - 1]}`;
}

export function comboKey(combo: CongratsCombo): string {
  return `${combo.a}-${combo.b}-${combo.c}`;
}

function fillVars(template: string, vars: CongratsVars): string {
  return template
    .split('{ism}').join(vars.ism)
    .split('{ball}').join(String(vars.ball))
    .split('{oy}').join(vars.oy)
    .split('{o\'rin}').join(String(vars.orin))
    .split('{orin}').join(String(vars.orin));
}

export function buildCongratsText(combo: CongratsCombo, rank: WinnerRank, vars: CongratsVars): string {
  const a = OPENING[rank][combo.a] ?? OPENING[rank][0];
  const b = ACHIEVEMENT[combo.b] ?? ACHIEVEMENT[0];
  const c = CLOSING[rank][combo.c] ?? CLOSING[rank][0];
  return `${a} ${fillVars(b, vars)} ${c}`;
}

export function listAllCombos(rank: WinnerRank): CongratsCombo[] {
  const aLen = OPENING[rank].length;
  const bLen = ACHIEVEMENT.length;
  const cLen = CLOSING[rank].length;
  const combos: CongratsCombo[] = [];
  for (let a = 0; a < aLen; a += 1) {
    for (let b = 0; b < bLen; b += 1) {
      for (let c = 0; c < cLen; c += 1) {
        combos.push({ a, b, c });
      }
    }
  }
  return combos;
}

const RECENT_LIMIT = 15;

export function pickFreshCombo(rank: WinnerRank, recentKeys: string[]): CongratsCombo {
  const all = listAllCombos(rank);
  const recent = new Set(recentKeys.slice(-RECENT_LIMIT));
  const fresh = all.filter((combo) => !recent.has(comboKey(combo)));
  const pool = fresh.length > 0 ? fresh : all.filter((combo) => comboKey(combo) !== recentKeys[recentKeys.length - 1]);
  return pool[Math.floor(Math.random() * pool.length)] ?? { a: 0, b: 0, c: 0 };
}
