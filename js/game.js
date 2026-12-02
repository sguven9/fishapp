(function () {
const PROMPTS = window.DALIS_PROMPTS;

const QUESTIONS_PER_DIVE = 7;
const SECONDS_PER_QUESTION = 20;
const METERS_PER_POINT = 10;

// Nadirlik katmanları: 0 = en yaygın, 5 = en nadir.
const TIERS = [
  { name: 'Sığlık', points: 10, color: '#BFF3EC', emoji: '🫧' },
  { name: 'Mercan resifi', points: 25, color: '#FF9E80', emoji: '🪸' },
  { name: 'Açık deniz', points: 40, color: '#4FD1E8', emoji: '🐟' },
  { name: 'Alacakaranlık', points: 60, color: '#8FA8FF', emoji: '🪼' },
  { name: 'Gece bölgesi', points: 80, color: '#C08BFF', emoji: '🦑' },
  { name: 'Dipsiz çukur', points: 100, color: '#FFC94A', emoji: '💎' },
];
const MISS = { name: 'Iska', points: 0, color: '#7E93A6', emoji: '⬛' };

const MAX_DEPTH = QUESTIONS_PER_DIVE * TIERS[5].points * METERS_PER_POINT;

// Oyunun ilk günü: Dalış #1.
const EPOCH = Date.UTC(2026, 10, 1);

function normalize(text) {
  return text
    .toLocaleLowerCase('tr')
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ş/g, 's')
    .replace(/ü/g, 'u')
    .replace(/[âà]/g, 'a')
    .replace(/[îì]/g, 'i')
    .replace(/[ûù]/g, 'u')
    .replace(/[éèê]/g, 'e')
    .replace(/[^a-z0-9]/g, '');
}

function levenshtein(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 99;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

// Her soru için {normalize edilmiş yazım -> {tier, label}} tablosu.
const indexCache = new Map();
function answerIndex(promptId) {
  if (indexCache.has(promptId)) return indexCache.get(promptId);
  const entries = [];
  PROMPTS[promptId].t.forEach((group, tier) => {
    group.split(',').forEach((raw) => {
      const spellings = raw.split('/').map((s) => s.trim()).filter(Boolean);
      if (!spellings.length) return;
      const label = spellings[0];
      spellings.forEach((s) => entries.push({ key: normalize(s), tier, label }));
    });
  });
  indexCache.set(promptId, entries);
  return entries;
}

// Cevabı değerlendirir: { tier: 0-5 | -1, label, points, meters }.
function judge(promptId, input) {
  const key = normalize(input || '');
  if (!key) return miss();
  const entries = answerIndex(promptId);
  let hit = entries.find((e) => e.key === key);
  if (!hit && key.length >= 5) {
    const tolerance = key.length >= 8 ? 2 : 1;
    let best = null;
    for (const e of entries) {
      const d = levenshtein(key, e.key);
      if (d <= tolerance && (!best || d < best.d)) best = { e, d };
    }
    hit = best?.e;
  }
  if (!hit) return miss();
  const points = TIERS[hit.tier].points;
  return { tier: hit.tier, label: hit.label, points, meters: points * METERS_PER_POINT };
}

function miss() {
  return { tier: -1, label: null, points: 0, meters: 0 };
}

// Bir sorunun en nadir birkaç cevabı (sonuç ekranında örnek olarak gösterilir).
function rareExamples(promptId, count = 3) {
  const tiers = PROMPTS[promptId].t;
  for (let i = tiers.length - 1; i >= 0; i--) {
    const list = tiers[i].split(',').map((s) => s.split('/')[0].trim()).filter(Boolean);
    if (list.length) return list.slice(0, count);
  }
  return [];
}

function tierInfo(tier) {
  return tier < 0 ? MISS : TIERS[tier];
}

function dayNumber(date = new Date()) {
  const local = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.floor((local - EPOCH) / 86400000) + 1;
}

function todayKey(date = new Date()) {
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(rand) {
  const ids = PROMPTS.map((_, i) => i);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids.slice(0, QUESTIONS_PER_DIVE);
}

// Günün soruları: aynı gün herkese aynı 7 soru. Bir tur boyunca hiçbir soru tekrar etmez.
function dailyPromptIds(day = dayNumber()) {
  const perCycle = Math.floor(PROMPTS.length / QUESTIONS_PER_DIVE);
  const cycle = Math.floor((day - 1) / perCycle);
  const slot = (((day - 1) % perCycle) + perCycle) % perCycle;
  const ids = PROMPTS.map((_, i) => i);
  const rand = mulberry32(cycle * 7919 + 17);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids.slice(slot * QUESTIONS_PER_DIVE, slot * QUESTIONS_PER_DIVE + QUESTIONS_PER_DIVE);
}

function dateForDay(day) {
  const d = new Date(EPOCH + (day - 1) * 86400000);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

// Serbest dalış: rastgele 7 soru.
function randomPromptIds() {
  return pick(mulberry32(Math.floor(Math.random() * 2 ** 31)));
}

function zoneForDepth(meters) {
  if (meters < 200) return 'Güneşli Bölge';
  if (meters < 1000) return 'Alacakaranlık Bölgesi';
  if (meters < 4000) return 'Gece Yarısı Bölgesi';
  if (meters < 6000) return 'Abis Bölgesi';
  return 'Hadal Çukuru';
}

function shareText({ day, results, depth, mode }) {
  const squares = results.map((r) => tierInfo(r.tier).emoji).join('');
  const title = mode === 'free' ? 'Derin Dalış, serbest dalış' : `Derin Dalış #${day}`;
  return `${title}\n🌊 ${depth.toLocaleString('tr-TR')} m · ${zoneForDepth(depth)}\n${squares}`;
}

window.Dalis = {
  PROMPTS, QUESTIONS_PER_DIVE, SECONDS_PER_QUESTION, METERS_PER_POINT, TIERS, MISS, MAX_DEPTH,
  normalize, judge, rareExamples, tierInfo, dayNumber, todayKey, dailyPromptIds, randomPromptIds,
  zoneForDepth, shareText, dateForDay,
};
})();
