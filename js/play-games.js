// Hry proti kamarádům: Lodě, Šachy, Piškvorky, Kvíz, Reflex. Stav drží server, tady je jen zobrazení a tahy.
import { esc, icon, toast, confirmSheet } from './ui.js';
import { rpc, loadWallet, equipped, qty, useItem, coinIcon, frameClass } from './coins.js';
import { QUIZ } from './data/quiz.js';

export const GAMES = {
  ships: { name: 'Lodě', ic: 'ship', desc: 'Potop soupeřovu flotilu dřív než on tvou.' },
  chess: { name: 'Šachy', ic: 'sword', desc: 'Klasika. Bílý začíná – to jsi ty, když vyzýváš.' },
  ttt: { name: 'Piškvorky', ic: 'grid', desc: 'Pět v řadě na ploše 12×12.' },
  quiz: { name: 'Kvíz', ic: 'star', desc: '10 otázek, rychlost se počítá. Kdo víc bodů?' },
  reflex: { name: 'Reflex', ic: 'bolt', desc: '5 kol – kdo má rychlejší reakci?' },
};
const initials = n => (String(n || '?').trim().split(/\s+/).map(x => x[0]).join('').slice(0, 2) || '?').toUpperCase();
export const avatarEq = (name, color, eq) => `<span class="fr-av ${frameClass(eq && eq.frame)}" style="--c:${esc(color || '#4FD8FF')}">${esc(initials(name))}</span>`;

// deterministická náhoda podle seedu hry (oba hráči dostanou stejné otázky)
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1e9) / 1e9; }; }
const shuffle = (arr, r) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

let poll = null;
let playing = null; // běžící kvíz / reflex (aby se při odchodu odeslalo skóre)
export function stopGame() {
  clearInterval(poll); poll = null;
  if (playing && playing.flush) playing.flush();
  playing = null;
}

export async function gameView(root, id, go) {
  stopGame();
  let g;
  try { g = await rpc('lr_game_get', { p_id: id }); } catch (e) { root.innerHTML = `<p class="red">${esc(e.message)}</p>`; return; }
  if (!g) { root.innerHTML = '<div class="empty"><p>Hra už neexistuje.</p><a class="btn ghost" href="#/play">Zpět do arény</a></div>'; return; }
  let sig = '';
  const draw = () => {
    sig = JSON.stringify([g.status, g.myTurn, g.state, g.ready]);
    const G = GAMES[g.kind];
    const status = g.status === 'invite' ? (g.mine ? 'Čeká se, až výzvu přijme' : 'Vyzývá tě!')
      : g.status === 'setup' ? 'Rozmísťování lodí'
      : g.status === 'declined' ? 'Odmítnuto'
      : g.status === 'done' ? (g.draw ? 'Remíza' : g.iWon ? 'Vyhrál jsi! 🏆' : 'Prohrál jsi')
      : ['quiz', 'reflex'].includes(g.kind) ? (g.state[g.me] ? 'Čeká se na soupeře' : 'Tvoje kolo') : (g.myTurn ? 'Jsi na tahu' : 'Soupeř je na tahu');
    root.innerHTML = `
      <section class="panel game-head ${g.status === 'done' ? (g.iWon ? 'won' : g.draw ? '' : 'lost') : g.myTurn ? 'turn' : ''}">
        ${avatarEq(g.otherName, g.otherColor, g.otherEq)}
        <div class="row-main"><p class="row-title">${icon(G.ic, 16)} ${esc(G.name)} · ${esc(g.otherName)}</p><p class="row-meta"><span><b>${esc(status)}</b></span>${g.bet ? `<span>${coinIcon(12)} sázka ${g.bet}</span>` : ''}</p></div>
        ${['active', 'setup'].includes(g.status) ? '<button class="btn xs ghost danger" data-g="resign">Vzdát</button>' : ''}
      </section>
      ${g.status === 'invite' ? (g.mine
        ? `<div class="empty"><p>Poslal jsi výzvu. Jakmile ji ${esc(g.otherName)} přijme, hra začne${g.bet ? ` (sázka ${g.bet} coinů je zablokovaná)` : ''}.</p><button class="btn ghost" data-g="cancel">Zrušit výzvu</button></div>`
        : `<div class="empty"><p>${esc(g.otherName)} tě vyzývá na ${esc(G.name)}${g.bet ? ` o <b>${g.bet} coinů</b> (vítěz bere ${g.bet * 2})` : ''}. ${esc(G.desc)}</p><div class="row-btns"><button class="btn ghost" data-g="decline">Odmítnout</button><button class="btn primary" data-g="accept">Přijmout</button></div></div>`)
        : g.status === 'declined' ? '<div class="empty"><p>Hra se nehraje.</p></div>'
        : `<div id="board"></div>`}
      ${g.status === 'done' ? '<div class="row-btns"><a class="btn ghost" href="#/play">Aréna</a><button class="btn primary" data-g="again">Odveta</button></div>' : ''}`;
    const board = root.querySelector('#board');
    if (board) RENDER[g.kind](board, g, upd);
  };
  const upd = ng => { if (ng) { g = ng; draw(); if (g.status === 'done') loadWallet().catch(() => {}); } };
  draw();
  poll = setInterval(async () => {
    if (document.visibilityState !== 'visible' || playing) return;
    if (g.status === 'done' || g.status === 'declined') return;
    if (g.myTurn && g.status === 'active' && !['quiz', 'reflex'].includes(g.kind)) return;
    try { const ng = await rpc('lr_game_get', { p_id: id }); const s2 = JSON.stringify([ng.status, ng.myTurn, ng.state, ng.ready]); if (ng && s2 !== sig) { g = ng; draw(); } } catch (e) { /* offline */ }
  }, 3000);
  root.onclick = async e => {
    const b = e.target.closest('[data-g]');
    if (!b) return;
    const a = b.dataset.g;
    try {
      if (a === 'accept') { upd(await rpc('lr_game_respond', { p_id: id, p_accept: true })); loadWallet().catch(() => {}); }
      else if (a === 'decline' || a === 'cancel') { await rpc('lr_game_respond', { p_id: id, p_accept: false }); loadWallet().catch(() => {}); go('play'); }
      else if (a === 'resign') { if (await confirmSheet('Opravdu se vzdát? Soupeř vyhraje i sázku.', 'Vzdát')) upd(await rpc('lr_game_move', { p_id: id, p_state: g.state, p_result: 'resign' })); }
      else if (a === 'again') { const nid = await rpc('lr_game_new', { p_kind: g.kind, p_other: g.other, p_bet: g.bet }); loadWallet().catch(() => {}); go('play/game/' + nid); }
    } catch (err) { toast(esc(err.message), 'warn long'); }
  };
}

// ---------- Lodě ----------
const FLEET = [5, 4, 3, 3, 2];
function randomFleet() {
  for (let tries = 0; tries < 500; tries++) {
    const used = new Set(), near = new Set(), ships = [];
    let ok = true;
    for (const n of FLEET) {
      let placed = false;
      for (let k = 0; k < 200 && !placed; k++) {
        const h = Math.random() < 0.5;
        const r = Math.floor(Math.random() * (h ? 10 : 11 - n)), c = Math.floor(Math.random() * (h ? 11 - n : 10));
        const cells = Array.from({ length: n }, (_, i) => (h ? r * 10 + c + i : (r + i) * 10 + c));
        if (cells.some(x => near.has(x))) continue;
        cells.forEach(x => { used.add(x); for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const rr = Math.floor(x / 10) + dr, cc = x % 10 + dc; if (rr >= 0 && rr < 10 && cc >= 0 && cc < 10) near.add(rr * 10 + cc); } });
        ships.push(cells); placed = true;
      }
      if (!placed) { ok = false; break; }
    }
    if (ok) return ships;
  }
  return null;
}
const COLS = 'ABCDEFGHIJ';
function seaHTML(cls, cellFn) {
  return `<div class="sea ${cls}">${Array.from({ length: 100 }, (_, i) => cellFn(i)).join('')}</div>`;
}
const RENDER = {
  ships(el, g, upd) {
    const skin = (equipped('ships') || '').replace('skin:ships-', 'sk-');
    const opp = g.me === 'a' ? 'b' : 'a';
    if (g.status === 'setup') {
      if (g.myShips) { el.innerHTML = `<p class="muted center">Tvoje flotila je připravená. Čeká se, až soupeř rozmístí svou.</p>${seaHTML('mine ' + skin, i => `<i class="${g.myShips.flat().includes(i) ? 'ship' : ''}"></i>`)}`; return; }
      let fleet = randomFleet();
      const paint = () => {
        const set = new Set(fleet.flat());
        el.innerHTML = `<p class="muted center">Rozmísti flotilu (5 lodí: 5, 4, 3, 3, 2 políčka). Lodě se nesmí dotýkat.</p>
          ${seaHTML('mine ' + skin, i => `<i class="${set.has(i) ? 'ship' : ''}"></i>`)}
          <div class="row-btns"><button class="btn ghost" data-s="shuffle">${icon('dice', 18)} Rozmístit znovu</button><button class="btn primary" data-s="ok">${icon('check', 18)} Potvrdit flotilu</button></div>`;
      };
      paint();
      el.onclick = async e => {
        const b = e.target.closest('[data-s]');
        if (!b) return;
        if (b.dataset.s === 'shuffle') { fleet = randomFleet(); paint(); return; }
        b.disabled = true;
        try { upd(await rpc('lr_game_ships', { p_id: g.id, p_ships: fleet })); } catch (err) { toast(esc(err.message), 'warn'); b.disabled = false; }
      };
      return;
    }
    const mine = g.state[g.me] || [], theirs = g.state[opp] || [];
    const my = new Map(mine.map(s => [s.c, s]));
    const sunk = new Set(mine.filter(s => s.s).flatMap(s => s.s));
    const hitsOnMe = new Map(theirs.map(s => [s.c, s]));
    const myShips = new Set((g.myShips || []).flat());
    const hits = mine.filter(s => s.h).length, got = theirs.filter(s => s.h).length;
    el.innerHTML = `
      <p class="sea-title">${icon('target', 16)} Soupeřovo moře <small class="muted">${hits}/17 zásahů</small></p>
      ${seaHTML('enemy ' + (g.myTurn && g.status === 'active' ? 'live' : ''), i => { const s = my.get(i); return `<button data-c="${i}" class="${s ? (sunk.has(i) ? 'sunk' : s.h ? 'hit' : 'miss') : ''}" aria-label="${COLS[i % 10]}${Math.floor(i / 10) + 1}" ${s || !g.myTurn || g.status !== 'active' ? 'disabled' : ''}></button>`; })}
      <p class="small muted center">${g.status === 'active' ? (g.myTurn ? 'Střílej! Zásah = střílíš znovu.' : 'Soupeř střílí…') : ''}</p>
      <p class="sea-title">${icon('ship', 16)} Moje flotila <small class="muted">soupeř zasáhl ${got}/17</small></p>
      ${seaHTML('mine small ' + skin, i => { const s = hitsOnMe.get(i); return `<i class="${myShips.has(i) ? 'ship' : ''} ${s ? (s.h ? 'hit' : 'miss') : ''}"></i>`; })}`;
    el.onclick = async e => {
      const b = e.target.closest('[data-c]');
      if (!b || b.disabled) return;
      el.querySelectorAll('.sea.enemy button').forEach(x => { x.disabled = true; });
      b.classList.add('aim');
      try {
        const ng = await rpc('lr_game_shot', { p_id: g.id, p_cell: Number(b.dataset.c) });
        const last = (ng.state[ng.me] || []).slice(-1)[0];
        if (last && last.s) toast(`${icon('ship', 16)} Potopeno!`, 'gold'); else if (last && last.h) toast('Zásah!');
        upd(ng);
      } catch (err) { toast(esc(err.message), 'warn'); upd(g); }
    };
  },

  // ---------- Šachy ----------
  async chess(el, g, upd) {
    const { Chess } = await import('../vendor/chess.js');
    const ch = new Chess(g.state.fen || undefined);
    const myColor = g.me === 'a' ? 'w' : 'b';
    const skin = (equipped('chess') || '').replace('skin:chess-', 'sk-');
    const GLYPH = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
    let sel = null;
    const files = 'abcdefgh';
    const sqs = [];
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) sqs.push(myColor === 'w' ? files[f] + (8 - r) : files[7 - f] + (r + 1));
    const canMove = g.status === 'active' && g.myTurn && ch.turn() === myColor;
    const paint = () => {
      const targets = sel ? ch.moves({ square: sel, verbose: true }).map(m => m.to) : [];
      const last = g.state.last || [];
      const inCheck = ch.inCheck();
      el.innerHTML = `<div class="chess ${skin}">${sqs.map((sq, i) => {
        const p = ch.get(sq);
        const dark = ((i % 8) + Math.floor(i / 8)) % 2 === 1;
        const cls = [dark ? 'd' : 'l', sel === sq ? 'sel' : '', targets.includes(sq) ? (p ? 'cap' : 'tgt') : '', last.includes(sq) ? 'last' : '', inCheck && p && p.type === 'k' && p.color === ch.turn() ? 'check' : ''].join(' ');
        return `<button data-sq="${sq}" class="${cls}">${p ? `<span class="pc ${p.color}">${GLYPH[p.type]}</span>` : ''}${i % 8 === 0 ? `<small class="rk">${sq[1]}</small>` : ''}${i >= 56 ? `<small class="fl">${sq[0]}</small>` : ''}</button>`;
      }).join('')}</div>
      <p class="small muted center">Hraješ za ${myColor === 'w' ? 'bílé' : 'černé'}${inCheck && g.status === 'active' ? ' · <b class="red">šach!</b>' : ''} · ${ch.history().length ? '' : 'bílý začíná · '}tah ${Math.ceil((g.state.n || 0) / 2) + 1}</p>`;
    };
    paint();
    el.onclick = async e => {
      const b = e.target.closest('[data-sq]');
      if (!b || !canMove) return;
      const sq = b.dataset.sq;
      const p = ch.get(sq);
      if (sel && sel !== sq) {
        const mv = ch.moves({ square: sel, verbose: true }).find(m => m.to === sq);
        if (mv) {
          ch.move({ from: sel, to: sq, promotion: 'q' });
          const result = ch.isCheckmate() ? 'win' : ch.isDraw() || ch.isStalemate() ? 'draw' : null;
          sel = null;
          paint();
          el.onclick = null;
          try { upd(await rpc('lr_game_move', { p_id: g.id, p_state: { fen: ch.fen(), last: [mv.from, mv.to], n: (g.state.n || 0) + 1 }, p_result: result })); }
          catch (err) { toast(esc(err.message), 'warn'); upd(g); }
          return;
        }
      }
      sel = p && p.color === myColor ? (sel === sq ? null : sq) : null;
      paint();
    };
  },

  // ---------- Piškvorky ----------
  ttt(el, g, upd) {
    const N = 12;
    const cells = g.state.cells || Array(N * N).fill(0);
    const meV = g.me === 'a' ? 1 : 2;
    const fire = equipped('ttt') === 'skin:ttt-fire';
    const sym = v => (v === 1 ? (fire ? '🔥' : '✕') : v === 2 ? (fire ? '❄️' : '○') : '');
    const win = g.state.win || [];
    el.innerHTML = `<div class="ttt" style="--n:${N}">${cells.map((v, i) => `<button data-i="${i}" class="${v ? 'p' + v : ''} ${g.state.last === i ? 'last' : ''} ${win.includes(i) ? 'win' : ''}" ${v || !g.myTurn || g.status !== 'active' ? 'disabled' : ''}>${sym(v)}</button>`).join('')}</div>
      <p class="small muted center">Hraješ za ${sym(meV)} · pět v řadě vyhrává</p>`;
    el.onclick = async e => {
      const b = e.target.closest('[data-i]');
      if (!b || b.disabled) return;
      const i = Number(b.dataset.i);
      const c2 = cells.slice(); c2[i] = meV;
      const line = fiveFrom(c2, i, N);
      const full = c2.every(Boolean);
      el.querySelectorAll('.ttt button').forEach(x => { x.disabled = true; });
      b.textContent = sym(meV);
      try { upd(await rpc('lr_game_move', { p_id: g.id, p_state: { cells: c2, last: i, win: line || [] }, p_result: line ? 'win' : full ? 'draw' : null })); }
      catch (err) { toast(esc(err.message), 'warn'); upd(g); }
    };
  },

  // ---------- Kvíz ----------
  quiz(el, g, upd) {
    const mine = g.state[g.me], theirs = g.state[g.me === 'a' ? 'b' : 'a'];
    const r = rng(g.seed + 7);
    const qs = shuffle(QUIZ, r).slice(0, 10).map(q => ({ q: q[0], ok: q[1], opts: shuffle(q.slice(1), r) }));
    if (mine || g.status === 'done') {
      const det = (mine && mine.detail) || [];
      el.innerHTML = `<div class="score-cmp"><div><small>Ty</small><b>${mine ? mine.score : '–'}</b></div><div><small>Soupeř</small><b>${theirs && (mine || g.status === 'done') ? theirs.score : '?'}</b></div></div>
        ${qs.map((q, i) => `<div class="row"><div class="row-main"><p class="row-title">${esc(q.q)}</p><p class="row-meta"><span class="green">${esc(q.ok)}</span>${det[i] != null && det[i] !== q.ok ? `<span class="red">tvoje: ${esc(det[i] || 'nic')}</span>` : ''}</p></div></div>`).join('')}`;
      return;
    }
    el.innerHTML = `<div class="empty"><p>10 otázek, na každou 15 sekund. Body: 100 za správnou odpověď + bonus za rychlost. Kdo má víc, vyhrává.</p>
      <p class="small muted">Nápovědy: ${qty('use:hint')} ${qty('use:hint') ? '' : '· <a class="link" href="#/store">koupit v shopu</a>'}</p>
      <button class="btn primary big" data-q="start">${icon('bolt', 18)} Začít</button></div>`;
    el.onclick = e => {
      if (!e.target.closest('[data-q="start"]')) return;
      let i = 0, score = 0, left = 15, t = null, answered = false;
      const picks = [];
      const submit = async () => {
        if (!playing) return;
        playing = null; clearInterval(t);
        el.innerHTML = '<p class="muted center">Odesílám…</p>';
        try { upd(await rpc('lr_game_score', { p_id: g.id, p_score: score, p_detail: picks })); } catch (err) { toast(esc(err.message), 'warn'); }
      };
      playing = { flush: () => { if (playing) { const s = score; playing = null; clearInterval(t); rpc('lr_game_score', { p_id: g.id, p_score: s, p_detail: picks }).catch(() => {}); } } };
      const ask = () => {
        if (i >= qs.length) { submit(); return; }
        const q = qs[i];
        left = 15; answered = false;
        el.innerHTML = `<div class="quiz"><div class="quiz-top"><span>Otázka ${i + 1}/10</span><b id="qt">15</b><span>${score} b.</span></div>
          <div class="bar"><i id="qbar" style="width:100%"></i></div>
          <h3 class="quiz-q">${esc(q.q)}</h3>
          <div class="quiz-opts">${q.opts.map(o => `<button class="btn" data-o="${esc(o)}">${esc(o)}</button>`).join('')}</div>
          ${qty('use:hint') ? `<button class="btn xs ghost" data-hint>${icon('eye', 14)} Nápověda (${qty('use:hint')})</button>` : ''}</div>`;
        clearInterval(t);
        t = setInterval(() => {
          left -= 0.1;
          const qt = el.querySelector('#qt'), qb = el.querySelector('#qbar');
          if (qt) qt.textContent = Math.max(0, Math.ceil(left));
          if (qb) qb.style.width = Math.max(0, left / 15 * 100) + '%';
          if (left <= 0 && !answered) { answered = true; picks.push(''); clearInterval(t); reveal(null); }
        }, 100);
      };
      const reveal = pick => {
        el.querySelectorAll('[data-o]').forEach(x => { x.disabled = true; if (x.dataset.o === qs[i].ok) x.classList.add('ok'); else if (x.dataset.o === pick) x.classList.add('bad'); });
        setTimeout(() => { i++; ask(); }, 900);
      };
      el.onclick = async ev => {
        if (ev.target.closest('[data-hint]')) {
          const hb = ev.target.closest('[data-hint]'); hb.disabled = true;
          try { await useItem('use:hint'); const wrong = Array.from(el.querySelectorAll('[data-o]')).filter(x => x.dataset.o !== qs[i].ok).slice(0, 2); wrong.forEach(x => { x.disabled = true; x.classList.add('gone'); }); hb.remove(); } catch (err) { toast(esc(err.message), 'warn'); }
          return;
        }
        const b = ev.target.closest('[data-o]');
        if (!b || answered) return;
        answered = true; clearInterval(t);
        const o = b.dataset.o;
        picks.push(o);
        if (o === qs[i].ok) score += 100 + Math.round(Math.max(0, left) * 5);
        reveal(o);
      };
      ask();
    };
  },

  // ---------- Reflex ----------
  reflex(el, g, upd) {
    const mine = g.state[g.me], theirs = g.state[g.me === 'a' ? 'b' : 'a'];
    if (mine || g.status === 'done') {
      el.innerHTML = `<div class="score-cmp"><div><small>Ty</small><b>${mine ? mine.score + ' ms' : '–'}</b></div><div><small>Soupeř</small><b>${theirs && (mine || g.status === 'done') ? theirs.score + ' ms' : '?'}</b></div></div>
        <p class="small muted center">Průměrná reakce z 5 kol – méně je líp.${mine && mine.detail ? ' Tvoje kola: ' + mine.detail.join(', ') + ' ms' : ''}</p>`;
      return;
    }
    el.innerHTML = `<div class="empty"><p>5 kol. Až se plocha rozsvítí zeleně, co nejrychleji ťukni. Když ťukneš moc brzo, dostaneš 1000 ms trest.</p><button class="btn primary big" data-r="start">${icon('bolt', 18)} Začít</button></div>`;
    el.onclick = e => {
      if (!e.target.closest('[data-r="start"]')) return;
      const times = [];
      let state = 'wait', t0 = 0, to = null;
      playing = { flush: () => { if (playing) { playing = null; clearTimeout(to); const avg = times.length ? Math.round((times.reduce((a, b) => a + b, 0) + (5 - times.length) * 1000) / 5) : 1000; rpc('lr_game_score', { p_id: g.id, p_score: avg, p_detail: times }).catch(() => {}); } } };
      el.innerHTML = '<button class="reflex wait" id="rx"><b>Čekej na zelenou…</b><small>Kolo 1/5</small></button>';
      const rx = el.querySelector('#rx');
      const next = () => {
        state = 'wait'; rx.className = 'reflex wait'; rx.innerHTML = `<b>Čekej na zelenou…</b><small>Kolo ${times.length + 1}/5</small>`;
        to = setTimeout(() => { state = 'go'; t0 = performance.now(); rx.className = 'reflex go'; rx.innerHTML = '<b>TEĎ!</b>'; }, 1200 + Math.random() * 2300);
      };
      rx.onpointerdown = async ev => {
        ev.preventDefault();
        if (state === 'wait') { clearTimeout(to); times.push(1000); rx.className = 'reflex early'; rx.innerHTML = '<b>Moc brzo! +1000 ms</b>'; state = 'pause'; }
        else if (state === 'go') { const ms = Math.round(performance.now() - t0); times.push(ms); rx.className = 'reflex done'; rx.innerHTML = `<b>${ms} ms</b>`; state = 'pause'; }
        else return;
        if (times.length >= 5) {
          const avg = Math.round(times.reduce((a, b) => a + b, 0) / 5);
          playing = null;
          setTimeout(async () => { el.innerHTML = `<p class="muted center">Průměr ${avg} ms – odesílám…</p>`; try { upd(await rpc('lr_game_score', { p_id: g.id, p_score: avg, p_detail: times })); } catch (err) { toast(esc(err.message), 'warn'); } }, 700);
        } else setTimeout(next, 900);
      };
      next();
    };
  },
};

function fiveFrom(c, i, N) {
  const v = c[i], r = Math.floor(i / N), col = i % N;
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const line = [i];
    for (const s of [1, -1]) {
      let rr = r + dr * s, cc = col + dc * s;
      while (rr >= 0 && rr < N && cc >= 0 && cc < N && c[rr * N + cc] === v) { line.push(rr * N + cc); rr += dr * s; cc += dc * s; }
    }
    if (line.length >= 5) return line;
  }
  return null;
}
