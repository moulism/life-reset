// Mapa systému – rozcestník všech sekcí + level, hodnost a odemčené věci.
import { db, profile, setProfile } from '../store.js';
import { stats, UNLOCKS, unlocked, RANKS, levelStart, applyTheme, nextRewards, KIND_LABEL, STREAK_MIN, SHIELD_MAX } from '../game.js';
import { esc, icon, num, clamp, today, sum, money, toast } from '../ui.js';
import { planFor } from '../data/mealplan.js';
import { has } from '../mods.js';
import { cachedFriends } from '../social.js';
import { cachedChats } from '../chat.js';
import { owns, coins } from '../coins.js';
import { weekStats, hrs } from '../week-core.js';

const SECTIONS = [
  { k: 'friends', name: 'Přátelé & soutěž', ic: 'star', c: '#FF9F43', info: () => { const n = cachedFriends().filter(f => f.status === 'accepted').length; return n ? `${n} přátel · žebříček týdne` : 'Přidej kamarády a soutěžte'; } },
  { k: 'play', mod: 'game', name: 'Aréna', ic: 'target', c: '#E0B65A', info: () => `${coins()} coinů · hry, výzvy, boss` },
  { k: 'store', mod: 'game', name: 'Shop', ic: 'cart', c: '#FFD166', info: () => `${coins()} coinů k utracení` },
  { k: 'chat', mod: 'friends', name: 'Chat', ic: 'chat', c: '#4FD8FF', info: () => { const c = cachedChats(); const n = c.reduce((a, x) => a + (x.unread || 0), 0); return n ? `${n} nepřečtených` : `${c.length} konverzací`; } },
  { k: 'week', name: 'Týden & hodiny', ic: 'clock', c: '#4FD8FF', info: () => { const w = weekStats(); return `${hrs(sum(w, a => a.done))} z ${hrs(sum(w, a => a.target))} tento týden`; } },
  { k: 'calendar', name: 'Kalendář', ic: 'calendar', c: '#4FD8FF', info: () => `${db.all('events').length} událostí` },
  { k: 'tasks', name: 'Úkoly', ic: 'tasks', c: '#6E8BFF', info: () => `${db.filter('tasks', t => !t.done).length} otevřených` },
  { k: 'diary', name: 'Deník', ic: 'diary', c: '#B07CFF', info: () => `${db.all('journal').filter(j => j.text || j.mood).length} zápisů` },
  { k: 'hustles', name: 'Projekty', ic: 'briefcase', c: '#FF6FB1', info: () => db.all('hustles').map(h => h.name).slice(0, 3).join(' · ') || 'Projekty' },
  { k: 'school', name: 'Škola', ic: 'school', c: '#6E8BFF', info: () => `${db.all('subjects').length} předmětů` },
  { k: 'archive', name: 'Archiv', ic: 'folder', c: '#E0B65A', info: () => `${db.all('files').length} souborů · hledání ve všem` },
  { k: 'gym', name: 'Trénink', ic: 'gym', c: '#FF5C6C', info: () => `${db.filter('workouts', w => w.done).length} tréninků` },
  { k: 'food', name: 'Jídlo', ic: 'food', c: '#3DDC97', info: () => { const p = planFor(today()); return profile().mealPlan && p.status === 'on' ? `Týden ${p.week.n} · ${p.week.ab}` : `${db.filter('meals', m => m.date === today()).length} jídel dnes`; } },
  { k: 'finance', name: 'Finance', ic: 'wallet', c: '#E0B65A', info: () => { const m = today().slice(0, 7); return `${money(sum(db.filter('tx', t => t.type !== 'in' && (t.date || '').startsWith(m)), t => t.amount))} tento měsíc`; } },
  { k: 'books', name: 'Knihy', ic: 'book', c: '#FF9F43', info: () => `${db.filter('books', b => b.status === 'done').length}/${db.all('books').length} přečteno` },
  { k: 'notes', name: 'Poznámky', ic: 'note', c: '#2EC4B6', info: () => `${db.all('notes').length} poznámek` },
  { k: 'shop', name: 'Nákupy & wishlist', ic: 'cart', c: '#FF9F43', info: () => `${db.filter('shop', s => !s.done).length} na seznamu · ${db.all('wish').length} přání` },
  { k: 'settings', name: 'Nastavení', ic: 'settings', c: '#9AA7B4', info: () => 'Účet, vzhled, moduly' },
];

export default {
  title: 'Menu',
  render(root, args, { refresh }) {
    const p = profile();
    const s = stats();
    const un = unlocked(s);
    const pct = clamp((s.xp - s.cur) / (s.next - s.cur), 0, 1) * 100;
    const nextRank = RANKS.find(r => r[0] > s.level);
    const themes = UNLOCKS.filter(u => u.kind === 'theme');
    const badges = UNLOCKS.filter(u => u.kind === 'badge');
    const titles = UNLOCKS.filter(u => u.kind === 'title');
    const G = has('game');
    root.innerHTML = `
      ${G ? `<section class="panel hud rank">
        <div class="rank-top">
          <div class="rank-lvl"><small>LEVEL</small><b>${s.level}</b></div>
          <div class="rank-main">
            <h2>${esc(s.rank)}${s.title ? ` <small class="title-tag">${esc(s.title)}</small>` : ''}</h2>
            <p class="muted">${num(s.xp)} XP celkem · ${nextRank ? `další hodnost „${esc(nextRank[1])}“ na levelu ${nextRank[0]}` : 'nejvyšší hodnost'}</p>
            <div class="bar"><i style="width:${pct}%"></i></div>
            <p class="small muted">${num(s.xp - s.cur)} / ${num(s.next - s.cur)} XP do levelu ${s.level + 1}</p>
          </div>
        </div>
        <div class="kpis">
          <div><span>Série</span><b>${s.streak}${icon('flame', 16)}</b></div>
          <div><span>Nejdelší</span><b>${s.best}</b></div>
          <div><span>Dnes</span><b>${s.today.score}<small>/100</small></b></div>
          <div><span>Štíty</span><b>${s.shields}<small>/${SHIELD_MAX}</small></b></div>
        </div>
        ${p.why ? `<p class="why">„${esc(p.why)}“</p>` : ''}
      </section>` : ''}

      <section class="map-grid">
        ${SECTIONS.filter(x => x.k === 'settings' || has(x.mod || x.k)).map(x => `<a class="map-tile" href="#/${x.k}" style="--c:${x.c}">
          <span class="mt-ic">${icon(x.ic, 22)}</span>
          <b>${esc(x.name)}</b>
          <small>${esc(x.info())}</small>
        </a>`).join('')}
      </section>

      ${G && (p.style || 'hud') === 'hud' ? `<section class="panel">
        <div class="panel-head"><h3>${icon('bolt', 18)} Barvy JARVIS</h3><small class="muted">odemykáš levely a sériemi</small></div>
        <div class="theme-grid">${themes.map(t => {
          const ok = un.includes(t.id);
          const v = t.id.replace('theme-', '');
          return `<button class="theme-tile th-${v} ${p.theme === v ? 'on' : ''} ${ok ? '' : 'locked'}" data-act="theme" data-v="${v}" data-why="${esc(t.desc)}" ${ok ? '' : 'aria-disabled="true"'}>
            <i class="th-sw"></i><b>${esc(t.name)}</b><small>${ok ? (p.theme === v ? 'aktivní' : 'použít') : `${icon('lock', 12)} ${esc(t.desc)}`}</small></button>`;
        }).join('')}</div>
      </section>` : ''}

      ${G ? `<section class="panel">
        <div class="panel-head"><h3>${icon('target', 18)} Další odměny</h3></div>
        ${nextRewards(s).map(u => `<div class="row"><span class="muted">${icon('lock', 16)}</span><div class="row-main"><p class="row-title">${esc(u.name)}</p><p class="row-meta"><span>${esc(KIND_LABEL[u.kind])}</span><span>${esc(u.desc)}</span></p></div></div>`).join('') || '<p class="muted">Máš odemčené všechno. Legenda.</p>'}
        <p class="small muted">Za každý nový level dostaneš i štít série (max ${SHIELD_MAX}).</p>
      </section>

      <section class="panel">
        <div class="panel-head"><h3>${icon('star', 18)} Titul</h3><small class="muted">vidí ho i kamarádi</small></div>
        <div class="chips">${titles.map(t => { const ok = un.includes(t.id); const on = (p.title || '') === t.id; return `<button class="chip ${on ? 'on' : ''} ${ok ? '' : 'locked'}" data-act="title" data-v="${t.id}" data-why="${esc(t.desc)}">${ok ? '' : icon('lock', 12)}${esc(t.name)}</button>`; }).join('')}</div>
        ${owns('title:custom') ? `<div class="nudge-form"><input id="ctIn" maxlength="24" placeholder="Vlastní titul…" value="${esc(p.customTitle || '')}"><button class="btn sm ${p.title === 'custom' ? 'primary' : ''}" data-act="ctitle">Nastavit</button></div>` : '<p class="small muted"><a class="link" href="#/store">Vlastní titul si můžeš koupit v shopu.</a></p>'}
        <p class="small muted">Bez titulu se ukazuje hodnost podle levelu. Klikni na aktivní titul pro zrušení.</p>
      </section>

      <section class="panel">
        <div class="panel-head"><h3>${icon('star', 18)} Odznaky</h3><small class="muted">${badges.filter(b => un.includes(b.id)).length}/${badges.length}</small></div>
        <div class="badge-grid">${badges.map(b => `<div class="badge ${un.includes(b.id) ? 'on' : ''}">${icon(un.includes(b.id) ? 'star' : 'lock', 20)}<b>${esc(b.name)}</b><small>${esc(b.desc)}</small></div>`).join('')}</div>
      </section>

      <section class="panel">
        <div class="panel-head"><h3>Jak získat XP</h3></div>
        <ul class="xp-list">
          <li><span>Splněný blok rozvrhu</span><b>+10</b></li><li><span>Všechny bloky dne</span><b>+20</b></li>
          <li><span>Skvělý den (skóre 80+)</span><b>+25</b></li><li><span>Perfektní den (100)</span><b>+50</b></li>
          <li><span>Série 3 / 7 / 14 / 30 / 60 / 100 dní</span><b>+50 až +1000</b></li><li><span>Ranní ptáče (před 8:00)</span><b>+10</b></li>
          <li><span>Nedělní příprava týdne</span><b>+40</b></li><li><span>Vítěz týdne mezi přáteli</span><b>+150</b></li>
          <li><span>Bod rutiny</span><b>+10</b></li><li><span>Celá rutina za den</span><b>+25</b></li>
          <li><span>Úkol (vysoká priorita)</span><b>+15 (+25)</b></li><li><span>Zápis do deníku</span><b>+25</b></li>
          <li><span>Trénink / fotbal</span><b>+40</b></li><li><span>Splněné kalorie za den</span><b>+20</b></li>
          <li><span>Čtení (za den)</span><b>+10</b></li><li><span>Dočtená kniha</span><b>+100</b></li>
          <li><span>Splněný cíl projektu</span><b>+50</b></li><li><span>Vážení, výdaj, rychlý zápis</span><b>+2 až +5</b></li>
        </ul>
        <p class="small muted">Level ${s.level + 1} potřebuje ${num(levelStart(s.level + 1))} XP celkem.</p>
      </section>

      <section class="panel" id="serie">
        <div class="panel-head"><h3>${icon('flame', 18)} Jak funguje série</h3></div>
        <p>Den se počítá do série, když má <b>skóre ${STREAK_MIN}+</b>. Skóre je podíl splněného z toho, co máš na ten den:</p>
        <ul class="xp-list">
          <li><span>Bloky z Týdne</span><b>35 %</b></li><li><span>Návyky (rutina)</span><b>30 %</b></li>
          <li><span>Úkoly s termínem na dnes</span><b>15 %</b></li><li><span>Deník</span><b>10 %</b></li>
          <li><span>Kalorie (jen když jídlo zapisuješ)</span><b>10 %</b></li><li><span>Trénink</span><b>bonus</b></li>
        </ul>
        <p class="small muted">Během dne se počítá jen to, co už mělo proběhnout: blok až po svém konci, odpolední návyky od 12:00, večerní návyky a deník od 20:00. Co nemáš (žádné úkoly na dnes, nezapisuješ jídlo), se nepočítá vůbec. Den končí ve 4:00 ráno, takže večerní věci odškrtnuté po půlnoci patří ještě ke včerejšku. Když den vynecháš, automaticky ho pokryje štít série.</p>
      </section>` : ''}`;
    root.onclick = e => {
      if (e.target.closest('[data-act="ctitle"]')) { const v = root.querySelector('#ctIn').value.trim(); setProfile(v ? { title: 'custom', customTitle: v } : { title: '' }); toast(v ? 'Titul nastaven' : 'Titul zrušen'); refresh(); return; }
      const b = e.target.closest('[data-act="theme"], [data-act="title"]');
      if (!b) return;
      if (b.classList.contains('locked')) { toast(`Zamčeno · ${esc(b.dataset.why || 'odemkneš později')}`); return; }
      if (b.dataset.act === 'title') { setProfile({ title: (p.title || '') === b.dataset.v ? '' : b.dataset.v }); refresh(); return; }
      setProfile({ theme: b.dataset.v });
      applyTheme();
      refresh();
    };
  }
};
