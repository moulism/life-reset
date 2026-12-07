// Coiny: peněženka na serveru (kvůli sázkám a nákupům), tady jen cache, odměny a předměty.
import { getMeta, setMeta, profile, setProfile, db } from './store.js';
import { sync, supa } from './sync.js';
import { today, addDays, toast, icon, esc } from './ui.js';
import { has } from './mods.js';

export const wallet = () => getMeta('wallet') || { coins: 0, inv: {}, eq: {}, refs: [], log: [], shop: [], gameToday: 0 };
export const coins = () => wallet().coins || 0;
export const owns = item => ((wallet().inv || {})[item] || 0) > 0;
export const qty = item => (wallet().inv || {})[item] || 0;
export const equipped = slot => (wallet().eq || {})[slot] || '';
export const GAME_CAP = 100;

const ERR = {
  no_coins: 'Nemáš dost coinů.', owned: 'Tohle už máš.', not_owned: 'Tohle nemáš.', not_friend: 'Nejste přátelé.',
  not_your_turn: 'Teď nejsi na tahu.', too_many: 'Máš rozehraných moc her.', already: 'Tohle už bylo.', forbidden: 'Sem nemáš přístup.',
  not_yet: 'Ještě to není splněné.', not_winner: 'Tady nevyhráváš.', too_early: 'Týden ještě neskončil.', bad_fleet: 'Špatně rozmístěné lodě.',
};
export async function rpc(fn, args) {
  const c = await supa();
  if (!c || !sync.user) throw new Error('Musíš být online a přihlášený.');
  const { data, error } = await c.rpc(fn, args);
  if (error) { const k = Object.keys(ERR).find(x => (error.message || '').includes(x)); throw new Error(k ? ERR[k] : error.message); }
  return data;
}
function setWallet(w) {
  if (!w) return w;
  setMeta('wallet', w);
  window.dispatchEvent(new Event('lr:wallet'));
  return w;
}
export async function loadWallet() { return setWallet(await rpc('lr_wallet_get')); }
export async function buy(item) { const w = setWallet(await rpc('lr_shop_buy', { p_item: item })); await afterBuy(item); return w; }
export async function buyReward(name, price) { return setWallet(await rpc('lr_shop_reward', { p_name: name, p_price: price })); }
export async function equip(slot, item) { return setWallet(await rpc('lr_equip', { p_slot: slot, p_item: item || null })); }
export async function useItem(item) {
  const w = setWallet(await rpc('lr_inv_use', { p_item: item }));
  const p = profile() || {};
  if (item === 'use:shield') setProfile({ shields: Math.min(5, (p.shields ?? 1) + 1) });
  if (item === 'use:dayoff') db.put('shield', { date: today(), dayoff: true });
  if (item === 'use:boost') setProfile({ boostUntil: Date.now() + 3600e3 });
  return w;
}
// štít se použije hned po koupi (přidá se ke štítům série)
async function afterBuy(item) { if (item === 'use:shield') await useItem(item); }

export const boostOn = () => ((profile() || {}).boostUntil || 0) > Date.now();

// ---------- automatické odměny ----------
const claimed = ref => (wallet().refs || []).includes(ref);
async function claim(ref, n = 0) {
  if (claimed(ref)) return 0;
  try { return (await rpc('lr_coins_claim', { p_ref: ref, p_n: n })) || 0; } catch (e) { return 0; }
}
let busy = false;
export async function autoClaims(ctx) {
  if (busy || !sync.user || !navigator.onLine) return;
  busy = true;
  try {
    await loadWallet();
    const { s, lastMon, wonLastWeek, unlockedBadges, league, season } = ctx;
    const got = [];
    const add = (n, why) => { if (n > 0) got.push([n, why]); };
    add(await claim('welcome'), 'Startovní coiny');
    add(await claim('week:' + lastMon), 'Výplata za minulý týden');
    if (wonLastWeek) add(await claim('win:' + lastMon), 'Vítěz týdne');
    for (let L = 2; L <= s.level; L++) add(await claim('level:' + L), 'Level ' + L);
    for (const n of [7, 14, 30, 60, 100, 200, 365]) if (s.best >= n) add(await claim('streak:' + n), `Série ${n} dní`);
    for (const id of unlockedBadges) add(await claim('badge:' + id), 'Odznak');
    if (league && league.promoted) add(await claim('league:' + lastMon, league.tier + 1), 'Postup v lize');
    if (season && season.place) add(await claim('season:' + season.month, season.place), 'Konec sezóny');
    if (got.length) {
      await loadWallet();
      const total = got.reduce((a, x) => a + x[0], 0);
      toast(`${coinIcon()} <b>+${total} coinů</b> · ${esc(got.length === 1 ? got[0][1] : got.map(x => x[1]).slice(0, 3).join(', ') + (got.length > 3 ? '…' : ''))}`, 'gold long');
    }
  } finally { busy = false; }
}
export async function claimBoss(month) { const n = await claim('boss:' + month); if (n) { await loadWallet(); toast(`${coinIcon()} <b>+${n} coinů</b> · Boss poražen!`, 'gold long'); } return n; }

export const coinIcon = (size = 16) => `<svg class="ic coin-ic" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" opacity=".2"/><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M14.5 9.2a3 3 0 1 0 0 5.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
export const coinChip = () => `<a class="coin-chip" href="#/store" title="Coiny">${coinIcon(15)}<b>${coins()}</b></a>`;

// vybavené kosmetické věci (posílají se i přátelům do žebříčku)
export const myEq = () => { const e = wallet().eq || {}; return { frame: e.frame || '', bubble: e.bubble || '' }; };
export const frameClass = f => (f ? 'fr-' + String(f).replace('frame:', '') : '');
void addDays; void icon; void has;
