// Aréna: coiny, měsíční boss, liga, sezóna, dovednosti, týdenní výzvy s přáteli a hry proti kamarádům.
import { esc, icon, toast, sheet, num, today, addDays, mondayOf, MONTHS } from '../ui.js';
import { sync } from '../sync.js';
import { weekXP } from '../game.js';
import { cachedFriends, loadFriends } from '../social.js';
import { wallet, coins, loadWallet, claimBoss, coinIcon, rpc } from '../coins.js';
import { skills, league, LEAGUES, monthXP, monthOf, bossFor, bossProgress, setBoss, BOSSES, METRICS } from '../xpx.js';
import { GAMES, gameView, stopGame, avatarEq } from '../play-games.js';

const monthName = m => MONTHS[Number(m.slice(5, 7)) - 1];

export default {
  title: a => (a[0] === 'game' ? 'Hra' : 'Aréna'),
  cleanup() { stopGame(); },
  render(root, args, { refresh, go }) {
    stopGame();
    if (!sync.user) { root.innerHTML = '<p class="muted">Aréna potřebuje přihlášení a internet.</p>'; return; }
    if (args[0] === 'game' && args[1]) { gameView(root, args[1], go); return; }
    hub(root, refresh, go);
  },
};

function hub(root, refresh, go) {
  let games = [], chals = [];
  const draw = () => {
    const t = today();
    const wx = weekXP(t);
    const L = league(t);
    const lg = LEAGUES[L.tier];
    const b = bossFor();
    const bp = bossProgress(b);
    const sk = skills();
    const m = monthOf(t);
    const fr = cachedFriends().filter(f => f.status === 'accepted');
    const season = [{ name: 'Ty', me: true, xp: monthXP(m) }, ...fr.map(f => ({ name: f.name, color: f.color, eq: (f.stats || {}).eq, xp: (f.stats || {}).month === m ? (f.stats.monthXP || 0) : 0 }))].sort((a, c) => c.xp - a.xp);
    const turn = games.filter(g => (g.myTurn && g.status === 'active') || (g.status === 'invite' && !g.mine) || (g.status === 'setup' && !g.myShips) || (['quiz', 'reflex'].includes(g.kind) && g.status === 'active' && !g.state[g.me]));
    const wait = games.filter(g => !turn.includes(g) && ['invite', 'setup', 'active'].includes(g.status));
    const done = games.filter(g => g.status === 'done');
    const gRow = g => `<a class="row game-row" href="#/play/game/${g.id}">${avatarEq(g.otherName, g.otherColor, g.otherEq)}
      <div class="row-main"><p class="row-title">${icon(GAMES[g.kind].ic, 14)} ${esc(GAMES[g.kind].name)} · ${esc(g.otherName)}</p>
      <p class="row-meta"><span>${g.status === 'invite' ? (g.mine ? 'čeká na přijetí' : 'vyzývá tě') : g.status === 'done' ? (g.draw ? 'remíza' : g.iWon ? '<b class="green">výhra</b>' : '<b class="red">prohra</b>') : turn.includes(g) ? '<b class="gold">jsi na řadě</b>' : 'hraje soupeř'}</span>${g.bet ? `<span>${coinIcon(11)} ${g.bet}</span>` : ''}</p></div>${icon('right', 16)}</a>`;

    root.innerHTML = `
      <section class="panel hud wallet-head">
        <div><small>Coiny</small><b class="coin-big">${coinIcon(26)} ${num(coins())}</b></div>
        <div class="wallet-side"><span>Tento týden ${num(wx)} XP → v pondělí <b>+${Math.min(400, Math.floor(wx / 10))}</b></span><span>Hry dnes ${wallet().gameToday || 0}/100</span><a class="btn xs primary" href="#/store">${icon('cart', 14)} Shop</a></div>
      </section>
      <div class="dash">
      <section class="panel">
        <div class="panel-head"><h3>${icon('sword', 18)} Hry proti kamarádům</h3><button class="btn xs primary" data-act="new">${icon('plus', 14)} Nová hra</button></div>
        ${turn.length ? `<p class="lbl">Na řadě</p>${turn.map(gRow).join('')}` : ''}
        ${wait.length ? `<p class="lbl">Čeká se na soupeře</p>${wait.map(gRow).join('')}` : ''}
        ${done.length ? `<p class="lbl">Dohrané</p>${done.slice(0, 5).map(gRow).join('')}` : ''}
        ${!games.length ? `<p class="muted">Vyzvi kamaráda: ${Object.values(GAMES).map(x => x.name).join(', ')}. Výhra = +20 coinů (max 100 denně), můžete hrát i o sázku.</p>` : ''}
      </section>

      <section class="panel boss ${bp.dead ? 'dead' : ''}">
        <div class="panel-head"><h3>${icon('skull', 18)} Boss měsíce · ${esc(monthName(b.month))}</h3>${!bp.dmg || !b.picked ? '<button class="btn xs ghost" data-act="boss">Vybrat bosse</button>' : ''}</div>
        <div class="boss-body"><span class="boss-ic">${icon(b.ic, 30)}</span><div class="row-main"><b>${esc(b.name)}</b><small class="muted">${esc(b.desc)} Porazíš ho za ${b.hp} ${esc(b.unit)}.</small>
          <div class="bar hp"><i style="width:${(bp.left / b.hp * 100).toFixed(1)}%"></i></div><small>${bp.dead ? '<b class="gold">Poražen!</b>' : `Zbývá ${num(bp.left)} / ${num(b.hp)} ${esc(b.unit)}`}</small></div></div>
        ${bp.dead && !(wallet().refs || []).includes('boss:' + b.month) ? `<button class="btn primary big" data-act="boss-claim">${coinIcon(18)} Vyzvednout 300 coinů</button>` : ''}
      </section>

      <section class="panel league" style="--lc:${lg.c}">
        <div class="panel-head"><h3>${icon('trophy', 18)} Liga</h3><small class="muted">každé pondělí postup / sestup</small></div>
        <div class="league-row">${LEAGUES.map((x, i) => `<span class="lg ${i === L.tier ? 'on' : i < L.tier ? 'past' : ''}" style="--c:${x.c}">${esc(x.name)}</span>`).join('')}</div>
        <p class="small">${L.need ? `Tento týden <b>${num(L.week)} XP</b> · na postup do ${esc(LEAGUES[L.tier + 1].name)} potřebuješ <b>${num(L.need)} XP</b>` : `Nejvyšší liga! Udrž ${num(L.keep)} XP týdně.`}${L.tier ? ` · pod ${num(L.keep)} XP sestup` : ''}</p>
      </section>

      <section class="panel">
        <div class="panel-head"><h3>${icon('star', 18)} Sezóna ${esc(monthName(m))}</h3><small class="muted">odměny 1.–3. místo: 300 / 200 / 100</small></div>
        ${season.slice(0, 6).map((r, i) => `<div class="row lb ${r.me ? 'me' : ''}"><b class="pos">${i + 1}.</b><div class="row-main"><p class="row-title">${esc(r.name)}</p></div><b>${num(r.xp)} XP</b></div>`).join('')}
        ${fr.length ? '' : '<p class="small muted">Přidej přátele a soutěžte o měsíc.</p>'}
      </section>

      <section class="panel">
        <div class="panel-head"><h3>${icon('target', 18)} Týdenní výzvy</h3><button class="btn xs primary" data-act="chal">${icon('plus', 14)} Výzva</button></div>
        ${chals.length ? chals.map(c => {
          const M = METRICS[c.metric] || { name: c.metric, unit: '' };
          const tot = c.members.reduce((a, x) => a + x.v, 0);
          const ended = c.week < mondayOf(today());
          const me = c.members.find(x => x.me) || { v: 0 };
          const top = Math.max(0, ...c.members.filter(x => !x.me).map(x => x.v));
          const canClaim = !c.claimed && (c.kind === 'coop' ? tot >= c.target : me.v > top && me.v > 0 && (ended || me.v >= c.target));
          return `<div class="chal">
            <div class="chal-head"><b>${esc(c.name)}</b><small class="muted">${c.kind === 'coop' ? 'společně' : 'závod'} · ${esc(M.name)} · cíl ${c.target} ${esc(M.unit)}${ended ? ' · skončila' : ''}</small></div>
            ${c.kind === 'coop' ? `<div class="bar"><i style="width:${Math.min(100, tot / c.target * 100)}%"></i></div><small>${tot} / ${c.target}</small>` : ''}
            ${c.members.map(x => `<div class="chal-m ${x.me ? 'me' : ''}"><span>${esc(x.me ? 'Ty' : x.name)}</span>${c.kind === 'race' ? `<div class="bar sm"><i style="width:${Math.min(100, x.v / c.target * 100)}%"></i></div>` : ''}<b>${x.v}</b></div>`).join('')}
            ${canClaim ? `<button class="btn sm primary" data-claim="${c.id}">${coinIcon(14)} Vyzvednout ${c.kind === 'coop' ? 80 : 120}</button>` : c.claimed ? '<small class="green">Odměna vyzvednuta</small>' : ''}
          </div>`;
        }).join('') : '<p class="muted">Vyzvi přátele: kdo dá víc tréninků, nebo společně 20 hodin učení. Společná výzva = 80 coinů každému, závod = 120 vítězi.</p>'}
      </section>

      <section class="panel">
        <div class="panel-head"><h3>${icon('chart', 18)} Dovednosti</h3><small class="muted">XP podle oblastí</small></div>
        <div class="skills">${sk.map(s => `<div class="skill" style="--c:${s.c}"><span class="sk-ic">${icon(s.ic, 18)}</span><div class="row-main"><p><b>${esc(s.name)}</b> <small>Lvl ${s.level}</small></p><div class="bar sm"><i style="width:${(s.pct * 100).toFixed(0)}%"></i></div></div><small class="muted">${num(s.xp)} XP</small></div>`).join('')}</div>
        <p class="small muted">Vidíš, co zanedbáváš. Nejnižší dovednost = tvoje příležitost na tento týden.</p>
      </section>
      </div>`;
  };
  draw();
  const load = async () => {
    try {
      const [gs, cs] = await Promise.all([rpc('lr_game_list'), rpc('lr_chal_list'), loadWallet(), cachedFriends().length ? null : loadFriends().catch(() => null)]);
      games = gs || []; chals = cs || [];
      if (location.hash.replace(/^#\/?/, '') === 'play') draw();
    } catch (e) { toast(esc(e.message), 'warn'); }
  };
  load();
  const tick = setInterval(() => { if (document.visibilityState === 'visible' && !document.querySelector('.sheet-wrap')) load(); }, 15000);
  const prev = stopGame;
  void prev;
  root.addEventListener('lr:leave', () => clearInterval(tick), { once: true });
  window.addEventListener('hashchange', () => clearInterval(tick), { once: true });

  root.onclick = async e => {
    const b = e.target.closest('[data-act],[data-claim]');
    if (!b) return;
    try {
      if (b.dataset.claim) { const n = await rpc('lr_chal_claim', { p_id: b.dataset.claim }); await loadWallet(); toast(`${coinIcon()} <b>+${n} coinů</b>`, 'gold'); load(); return; }
      const a = b.dataset.act;
      if (a === 'new') newGame(go);
      else if (a === 'chal') newChallenge(load);
      else if (a === 'boss') bossPick(draw);
      else if (a === 'boss-claim') { await claimBoss(bossFor().month); draw(); }
    } catch (err) { toast(esc(err.message), 'warn long'); }
  };
}

async function friends() {
  let fr = cachedFriends().filter(f => f.status === 'accepted');
  if (!fr.length) { try { fr = (await loadFriends()).filter(f => f.status === 'accepted'); } catch (e) { /* */ } }
  return fr;
}

async function newGame(go) {
  const fr = await friends();
  if (!fr.length) { toast('Nejdřív si přidej kamaráda v Přátelích.', 'warn long'); return; }
  let kind = 'ships', other = fr[0].user_id, bet = 0;
  const sh = sheet({ title: 'Nová hra', body: '<div id="ng"></div>' });
  const el = sh.body.querySelector('#ng');
  const paint = () => {
    el.innerHTML = `
      <p class="lbl">Hra</p>
      <div class="game-pick">${Object.entries(GAMES).map(([k, x]) => `<button class="gp ${k === kind ? 'on' : ''}" data-k="${k}">${icon(x.ic, 22)}<b>${esc(x.name)}</b><small>${esc(x.desc)}</small></button>`).join('')}</div>
      <p class="lbl">Soupeř</p>
      <div class="chips">${fr.map(f => `<button class="chip ${f.user_id === other ? 'on' : ''}" data-o="${f.user_id}">${esc(f.name || 'Kamarád')}</button>`).join('')}</div>
      <p class="lbl">Sázka (vítěz bere obě)</p>
      <div class="chips">${[0, 10, 25, 50, 100, 250].map(v => `<button class="chip ${v === bet ? 'on' : ''} ${v > coins() ? 'locked' : ''}" data-b="${v}">${v ? `${coinIcon(12)} ${v}` : 'Bez sázky'}</button>`).join('')}</div>
      <p class="small muted">Máš ${coins()} coinů. Sázku si soupeř musí také dát, když výzvu přijme.</p>
      <div class="row-btns"><button class="btn primary" data-go>${icon('sword', 18)} Vyzvat</button></div>`;
  };
  paint();
  sh.body.onclick = async e => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.k) { kind = t.dataset.k; paint(); }
    else if (t.dataset.o) { other = t.dataset.o; paint(); }
    else if (t.dataset.b) { const v = Number(t.dataset.b); if (v > coins()) { toast('Na takovou sázku nemáš coiny.', 'warn'); return; } bet = v; paint(); }
    else if (t.dataset.go !== undefined) {
      t.disabled = true;
      try { const id = await rpc('lr_game_new', { p_kind: kind, p_other: other, p_bet: bet }); loadWallet().catch(() => {}); sh.close(); toast('Výzva odeslána'); go('play/game/' + id); }
      catch (err) { toast(esc(err.message), 'warn long'); t.disabled = false; }
    }
  };
}

async function newChallenge(after) {
  const fr = await friends();
  const PRESETS = [
    ['Kdo dá víc tréninků', 'race', 'gym', 4], ['Společně 20 hodin učení', 'coop', 'hours', 20], ['Kdo víc XP', 'race', 'xp', 800],
    ['Společně 30 úkolů', 'coop', 'tasks', 30], ['Každý den 50+ skóre', 'race', 'good', 7], ['Deník každý den', 'race', 'journal', 7],
  ];
  let sel = new Set(fr.map(f => f.user_id));
  const sh = sheet({
    title: 'Nová týdenní výzva',
    body: `<form class="form" data-f="ch">
      <p class="lbl">Rychlá volba</p><div class="chips">${PRESETS.map((p, i) => `<button type="button" class="chip" data-p="${i}">${esc(p[0])}</button>`).join('')}</div>
      <div class="field"><label for="cn">Název</label><input id="cn" name="name" maxlength="60" required placeholder="Kdo dá víc tréninků"></div>
      <div class="field"><label for="ck">Typ</label><select id="ck" name="kind"><option value="race">Závod – vyhrává ten, kdo má nejvíc (120 coinů)</option><option value="coop">Společně – dejte cíl dohromady (80 coinů každému)</option></select></div>
      <div class="field"><label for="cm">Co se počítá</label><select id="cm" name="metric">${Object.entries(METRICS).map(([k, x]) => `<option value="${k}">${esc(x.name)}</option>`).join('')}</select></div>
      <div class="field"><label for="ct">Cíl</label><input id="ct" name="target" type="number" min="1" value="4" inputmode="numeric"></div>
      ${fr.length ? `<p class="lbl">Kdo hraje</p><div class="chips">${fr.map(f => `<button type="button" class="chip on" data-m="${f.user_id}">${esc(f.name || 'Kamarád')}</button>`).join('')}</div>` : '<p class="small muted">Nemáš přátele – výzva bude jen pro tebe.</p>'}
      <p class="small muted">Výzva platí do neděle. Počítá se z čísel, která appka posílá do žebříčku.</p>
      <div class="row-btns"><button class="btn primary">Vytvořit výzvu</button></div></form>`,
  });
  const f = sh.body.querySelector('form');
  sh.body.onclick = e => {
    const p = e.target.closest('[data-p]'), m = e.target.closest('[data-m]');
    if (p) { const x = PRESETS[Number(p.dataset.p)]; f.name.value = x[0]; f.kind.value = x[1]; f.metric.value = x[2]; f.target.value = x[3]; }
    if (m) { m.classList.toggle('on'); m.classList.contains('on') ? sel.add(m.dataset.m) : sel.delete(m.dataset.m); }
  };
  f.onsubmit = async e => {
    e.preventDefault();
    try {
      await rpc('lr_chal_create', { p_name: f.name.value, p_kind: f.kind.value, p_metric: f.metric.value, p_target: Number(f.target.value) || 1, p_members: [...sel] });
      sh.close(); toast('Výzva vytvořena – kámoši dostanou upozornění', 'gold'); after();
    } catch (err) { toast(esc(err.message), 'warn long'); }
  };
}

function bossPick(after) {
  const sh = sheet({
    title: 'Boss na tento měsíc',
    body: `<p class="small muted">Vyber si, s čím budeš tento měsíc bojovat. Poražený boss = 300 coinů.</p>
      ${BOSSES.map(b => `<button class="row boss-opt" data-b="${b.id}"><span class="boss-ic">${icon(b.ic, 24)}</span><div class="row-main"><p class="row-title">${esc(b.name)}</p><p class="row-meta"><span>${b.hp} ${esc(b.unit)} · ${esc(b.desc)}</span></p></div></button>`).join('')}`,
  });
  sh.body.onclick = e => {
    const b = e.target.closest('[data-b]');
    if (!b) return;
    const B = BOSSES.find(x => x.id === b.dataset.b);
    setBoss(B.id, B.hp);
    sh.close(); toast(`Boss: ${esc(B.name)}. Do boje!`, 'gold'); after();
  };
}
void addDays;
