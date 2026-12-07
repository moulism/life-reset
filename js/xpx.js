// XP navíc: týdenní čísla pro výzvy, dovednosti (XP podle oblastí), ligy, sezóny a měsíční bossové.
import { db, profile } from './store.js';
import { today, addDays, sum, mondayOf } from './ui.js';
import { buildIndex, dayScore, levelOf, levelStart, weekXP } from './game.js';
import { has } from './mods.js';

export const monthOf = d => d.slice(0, 7);
export const prevMonth = m => { const [y, mo] = m.split('-').map(Number); const d = new Date(y, mo - 2, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };

// ---------- čísla týdne (pro výzvy s přáteli) ----------
export const METRICS = {
  xp: { name: 'XP', unit: 'XP', ic: 'bolt' },
  gym: { name: 'Tréninky', unit: 'tréninků', ic: 'gym' },
  tasks: { name: 'Hotové úkoly', unit: 'úkolů', ic: 'tasks' },
  habits: { name: 'Odškrtnuté návyky', unit: 'návyků', ic: 'check' },
  journal: { name: 'Zápisy v deníku', unit: 'zápisů', ic: 'diary' },
  hours: { name: 'Hodiny práce a učení', unit: 'h', ic: 'clock' },
  good: { name: 'Dny se skóre 50+', unit: 'dní', ic: 'flame' },
};
export function weekCounters(mon) {
  const end = addDays(mon, 6);
  const inW = d => d && d >= mon && d <= end;
  const idx = buildIndex();
  const p = profile() || {};
  const t = today();
  let good = 0;
  for (let d = mon; d <= end && d <= t; d = addDays(d, 1)) if (dayScore(d, idx, p).score >= 50) good++;
  return {
    xp: weekXP(mon),
    gym: db.filter('workouts', w => w.done && inW(w.date)).length,
    tasks: db.filter('tasks', x => x.done && inW((x.doneAt || '').slice(0, 10))).length,
    habits: db.filter('xp', x => (x.ref || '').startsWith('rt:') && inW(x.date)).length,
    journal: db.filter('journal', j => (j.text || j.mood) && inW(j.date)).length,
    hours: Math.round((sum(db.filter('blockday', b => b.status === 'done' && inW(b.date)), b => b.mins) + sum(db.filter('timelog', x => inW(x.date)), x => x.mins)) / 60),
    good,
  };
}

// ---------- dovednosti ----------
export const SKILLS = [
  { id: 'body', name: 'Tělo', ic: 'gym', c: '#FF5C6C', refs: ['gym', 'weight', 'kcal'] },
  { id: 'mind', name: 'Mysl', ic: 'book', c: '#B07CFF', refs: ['journal', 'read', 'book', 'review', 'cap'] },
  { id: 'work', name: 'Práce & škola', ic: 'briefcase', c: '#4FD8FF', refs: ['blk', 'tl', 'goal'] },
  { id: 'disc', name: 'Disciplína', ic: 'flame', c: '#FF9F43', refs: ['rt', 'rtall', 'task', 'early', 'score80', 'score100', 'allblocks', 'streak'] },
  { id: 'money', name: 'Peníze', ic: 'wallet', c: '#E0B65A', refs: ['tx'] },
  { id: 'social', name: 'Parta', ic: 'star', c: '#3DDC97', refs: ['friend1', 'win'] },
];
const prefix = ref => { const m = /^[a-z]+/.exec(ref || ''); return m ? m[0].replace(/\d+$/, '') : ''; };
export function skills() {
  const tot = {};
  db.all('xp').forEach(x => {
    const pf = prefix(x.ref);
    const sk = SKILLS.find(s => s.refs.includes(pf) || (pf === 'streak' && s.id === 'disc')) || SKILLS[3];
    tot[sk.id] = (tot[sk.id] || 0) + (x.amount || 0);
  });
  // úroveň dovednosti: stejná křivka jako level, jen 3× rychlejší
  return SKILLS.map(s => {
    const xp = tot[s.id] || 0;
    const L = levelOf(xp * 3);
    const cur = levelStart(L) / 3, next = levelStart(L + 1) / 3;
    return { ...s, xp, level: L, pct: Math.min(1, (xp - cur) / (next - cur)) };
  });
}

// ---------- ligy ----------
export const LEAGUES = [
  { name: 'Bronz', c: '#C08457' }, { name: 'Stříbro', c: '#B8C4CE' }, { name: 'Zlato', c: '#E0B65A' },
  { name: 'Platina', c: '#5FE3D0' }, { name: 'Diamant', c: '#8FB8FF' },
];
const UP = [300, 600, 900, 1300]; // XP za týden na postup
const DOWN = [0, 150, 300, 500, 800]; // pod tímhle sestup
export function league(t = today()) {
  const xs = db.all('xp');
  if (!xs.length) return { tier: 0, prev: 0, promoted: false, demoted: false, need: UP[0], keep: 0 };
  const first = mondayOf(xs.reduce((a, x) => (x.date && x.date < a ? x.date : a), t));
  const cur = mondayOf(t);
  const byWeek = {};
  xs.forEach(x => { if (x.date) { const m = mondayOf(x.date); byWeek[m] = (byWeek[m] || 0) + (x.amount || 0); } });
  let tier = 0, prev = 0;
  for (let m = first; m < cur; m = addDays(m, 7)) {
    prev = tier;
    const w = byWeek[m] || 0;
    if (tier < 4 && w >= UP[tier]) tier++;
    else if (tier > 0 && w < DOWN[tier]) tier--;
  }
  return { tier, prev, promoted: tier > prev, demoted: tier < prev, need: tier < 4 ? UP[tier] : null, keep: DOWN[tier], week: byWeek[cur] || 0 };
}

// ---------- sezóny (měsíc) ----------
export const monthXP = m => sum(db.filter('xp', x => (x.date || '').startsWith(m)), x => x.amount);
// umístění v minulé sezóně mezi přáteli (počítá se od 3. dne v měsíci, ať stihnou poslat čísla)
export function lastSeason(friends, t = today()) {
  if (Number(t.slice(8, 10)) < 3) return null;
  const pm = prevMonth(monthOf(t));
  const mine = monthXP(pm);
  if (!mine) return null;
  const fx = (friends || []).filter(f => f.status === 'accepted').map(f => { const s = f.stats || {}; return s.month === pm ? s.monthXP || 0 : (s.prevMonth && s.prevMonth.month === pm ? s.prevMonth.xp || 0 : 0); });
  const place = 1 + fx.filter(x => x > mine).length;
  return { month: pm, place: fx.length ? place : 4, xp: mine };
}

// ---------- měsíční boss ----------
export const BOSSES = [
  { id: 'golem', name: 'Železný golem', ic: 'gym', metric: 'gym', hp: 12, unit: 'tréninků', mod: 'gym', desc: 'Každý trénink mu ubere život.' },
  { id: 'shadow', name: 'Stínový lord', ic: 'moon', metric: 'xp', hp: 3000, unit: 'XP', desc: 'Každé XP je rána.' },
  { id: 'procrast', name: 'Prokrastinátor', ic: 'tasks', metric: 'tasks', hp: 40, unit: 'úkolů', mod: 'tasks', desc: 'Hotové úkoly ho drtí.' },
  { id: 'chaos', name: 'Chaos', ic: 'flame', metric: 'good', hp: 20, unit: 'dní 50+', desc: 'Každý den se skóre 50+ ho oslabí.' },
  { id: 'sloth', name: 'Lenochod', ic: 'clock', metric: 'hours', hp: 60, unit: 'hodin', mod: 'week', desc: 'Hodiny práce a učení mu berou sílu.' },
];
export function bossFor(m = monthOf(today())) {
  const pick = db.find('boss', b => b.month === m);
  const def = BOSSES.find(b => b.mod && has(b.mod) && b.id === 'golem') || BOSSES[1];
  const b = BOSSES.find(x => x.id === (pick && pick.type)) || def;
  return { ...b, hp: (pick && pick.hp) || b.hp, month: m, picked: !!pick };
}
export function bossProgress(b) {
  const m = b.month;
  const inM = d => (d || '').startsWith(m);
  const idx = buildIndex();
  const p = profile() || {};
  const t = today();
  let v = 0;
  if (b.metric === 'xp') v = monthXP(m);
  else if (b.metric === 'gym') v = db.filter('workouts', w => w.done && inM(w.date)).length;
  else if (b.metric === 'tasks') v = db.filter('tasks', x => x.done && inM((x.doneAt || '').slice(0, 10))).length;
  else if (b.metric === 'hours') v = Math.round((sum(db.filter('blockday', x => x.status === 'done' && inM(x.date)), x => x.mins) + sum(db.filter('timelog', x => inM(x.date)), x => x.mins)) / 60);
  else if (b.metric === 'good') { for (let d = m + '-01'; inM(d) && d <= t; d = addDays(d, 1)) if (dayScore(d, idx, p).score >= 50) v++; }
  return { dmg: Math.min(v, b.hp), left: Math.max(0, b.hp - v), dead: v >= b.hp };
}
export function setBoss(type, hp) {
  const m = monthOf(today());
  const cur = db.find('boss', b => b.month === m);
  db.put('boss', { ...(cur || {}), month: m, type, hp });
}
