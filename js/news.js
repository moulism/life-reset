// „Co je nového“ – okno po aktualizaci. Ukáže se jednou za verzi (pamatuje si to účet i zařízení).
import { profile, setProfile, currentUid } from './store.js';
import { sheet, sheetOpen, icon, esc } from './ui.js';
import { has } from './mods.js';

export const NEWS_VERSION = '2026-12-07';
const ITEMS = [
  { ic: 'target', c: '#E0B65A', mod: 'game', t: 'Coiny a Shop', d: 'Každé pondělí dostaneš coiny za XP z minulého týdne (1 coin za 10 XP), další za výhru týdne, levely, série a odznaky. V Shopu za ně koupíš barvy, rámečky, štít série, 2× XP nebo vlastní odměny – třeba cheat meal.', href: '#/store', cta: 'Do Shopu' },
  { ic: 'sword', c: '#FF5C6C', mod: 'friends', t: 'Hry proti kamarádům', d: 'Lodě, Šachy, Piškvorky, Kvíz a Reflex. Hraje se na tahy, klidně o sázku coinů. Výhra = +20 coinů (max 100 denně).', href: '#/play', cta: 'Do Arény' },
  { ic: 'skull', c: '#B07CFF', mod: 'game', t: 'Boss, ligy a sezóny', d: 'Každý měsíc poraz bosse (třeba 12 tréninků) za 300 coinů. Ligy Bronz → Diamant podle týdenních XP a měsíční sezóna s přáteli.', href: '#/play', cta: 'Ukázat' },
  { ic: 'flame', c: '#3DDC97', mod: 'friends', t: 'Týdenní výzvy', d: 'Vyzvi přátele – závod, kdo dá víc tréninků, nebo společný cíl jako 20 hodin učení. Za splnění padají coiny.', href: '#/play', cta: 'Vytvořit výzvu' },
  { ic: 'chat', c: '#4FD8FF', mod: 'friends', t: 'Chat a skupiny', d: 'Piš si s přáteli a zakládej skupinové chaty. Do skupiny pozveš kohokoli kódem nebo odkazem. Zprávy se po 30 dnech samy mažou.', href: '#/chat', cta: 'Otevřít chat' },
  { ic: 'clock', c: '#FF9F43', t: 'Hodiny a počítač', d: 'Na stránce Dnes jsou živé hodiny a den teď začíná o půlnoci. Na počítači má appka boční menu a dashboard ve dvou sloupcích.' },
];

const KEY = () => `lr:news:${currentUid() || 'anon'}`;
const seen = () => { const p = profile() || {}; let ls = ''; try { ls = localStorage.getItem(KEY()) || ''; } catch (e) { /* */ } return p.newsSeen === NEWS_VERSION || ls === NEWS_VERSION; };
function markSeen() {
  try { localStorage.setItem(KEY(), NEWS_VERSION); } catch (e) { /* */ }
  if ((profile() || {}).newsSeen !== NEWS_VERSION) setProfile({ newsSeen: NEWS_VERSION });
}

export function showNews(force = false) {
  const p = profile();
  if (!p || !p.v2) return;
  if (!force) {
    if (seen() || sheetOpen()) return;
    const h = location.hash;
    if (/onboarding|welcome/.test(h)) return;
    // úplně nový účet novinky nepotřebuje – všechno uvidí rovnou
    if (p.createdAt && Date.now() - Date.parse(p.createdAt) < 36 * 3600e3) { markSeen(); return; }
  }
  const items = ITEMS.filter(i => !i.mod || has(i.mod));
  const sh = sheet({
    title: 'Co je nového',
    body: `<p class="muted">Life Reset dostal velkou aktualizaci. Tady je rychlý přehled:</p>
      <div class="news">${items.map(i => `<div class="news-item" style="--c:${i.c}">
        <span class="news-ic">${icon(i.ic, 22)}</span>
        <div class="row-main"><b>${esc(i.t)}</b><p>${esc(i.d)}</p>${i.href ? `<a class="link" href="${i.href}" data-close>${esc(i.cta)} ${icon('right', 13)}</a>` : ''}</div>
      </div>`).join('')}</div>
      <div class="row-btns"><button class="btn primary big" data-close>Jdu na to</button></div>`,
    onClose: markSeen,
  });
  return sh;
}
