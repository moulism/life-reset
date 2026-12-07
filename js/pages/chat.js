// Chat: seznam konverzací, soukromé chaty s přáteli, skupiny (kód / odkaz / přidání kamaráda), detail skupiny.
import { esc, icon, toast, sheet, confirmSheet, $ } from '../ui.js';
import { sync } from '../sync.js';
import { cachedFriends, loadFriends } from '../social.js';
import { cachedChats, loadChats, openDM, createGroup, joinGroup, addMember, leaveChat, updateChat, members, messages, send, chatInviteUrl } from '../chat.js';

const initials = n => (String(n || '?').trim().split(/\s+/).map(x => x[0]).join('').slice(0, 2) || '?').toUpperCase();
const avatar = (name, color, group) => `<span class="fr-av ${group ? 'grp' : ''}" style="--c:${esc(color || '#4FD8FF')}">${group ? icon('star', 18) : esc(initials(name))}</span>`;
const hm = d => d.toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });
function when(ts) {
  if (!ts) return '';
  const d = new Date(ts), n = new Date();
  if (d.toDateString() === n.toDateString()) return hm(d);
  const y = new Date(n); y.setDate(n.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return 'včera';
  return d.toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric' });
}
const dayLabel = ts => {
  const d = new Date(ts), n = new Date();
  if (d.toDateString() === n.toDateString()) return 'Dnes';
  const y = new Date(n); y.setDate(n.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return 'Včera';
  return d.toLocaleDateString('cs-CZ', { weekday: 'long', day: 'numeric', month: 'long' });
};
const linkify = s => esc(s).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>').replace(/\n/g, '<br>');

let timer = null;
let cur = null; // { id, last, msgs }

export default {
  title: a => (a[0] && a[0] !== 'join' ? ((cachedChats().find(c => c.id === a[0]) || {}).name || 'Chat') : 'Chat'),
  cleanup() { clearInterval(timer); cur = null; },
  render(root, args, { refresh, go }) {
    clearInterval(timer);
    if (!sync.user) { root.innerHTML = '<p class="muted">Pro chat musíš být přihlášený a online.</p>'; return; }
    if (args[0] === 'join' && args[1]) { joinFlow(args[1].toUpperCase(), go); return; }
    if (args[0]) { convo(root, args[0], go); return; }
    list(root, refresh, go);
  },
};

// ---------- seznam ----------
function list(root, refresh, go) {
  const draw = () => {
    const chats = cachedChats();
    root.innerHTML = `
      <div class="row-btns chat-actions">
        <button class="btn primary sm" data-act="dm">${icon('plus', 16)} Napsat kamarádovi</button>
        <button class="btn sm" data-act="group">${icon('star', 16)} Nová skupina</button>
        <button class="btn sm ghost" data-act="join">${icon('link', 16)} Připojit kódem</button>
      </div>
      <section class="panel chat-list">
        ${chats.length ? chats.map(c => `<a class="row chat-row ${c.unread && !c.muted ? 'unread' : ''}" href="#/chat/${c.id}">
          ${avatar(c.name, c.color, c.kind === 'group')}
          <div class="row-main"><p class="row-title">${esc(c.name)}${c.kind === 'group' ? ` <small class="muted">· ${c.members}</small>` : ''}${c.muted ? ` ${icon('bell', 12, 'dim')}` : ''}</p>
            <p class="row-meta no-tr"><span>${c.last_body ? esc((c.last_mine ? 'Ty: ' : c.kind === 'group' && c.last_from ? c.last_from + ': ' : '') + c.last_body).slice(0, 80) : 'Zatím bez zpráv'}</span></p></div>
          <div class="chat-side"><small>${esc(when(c.last_at))}</small>${c.unread && !c.muted ? `<b class="nbadge">${c.unread > 99 ? '99+' : c.unread}</b>` : ''}</div>
        </a>`).join('') : '<div class="empty"><p>Zatím žádné chaty. Napiš kamarádovi nebo založ skupinu – do skupiny můžeš pozvat i lidi, které nemáš v přátelích, přes kód nebo odkaz.</p></div>'}
      </section>
      <p class="small muted center">Zprávy se po 30 dnech samy mažou.</p>`;
  };
  draw();
  loadChats().then(draw).catch(e => toast(esc(e.message), 'warn'));
  timer = setInterval(() => loadChats().then(() => { if (!$('.sheet-wrap')) draw(); }).catch(() => {}), 10000);
  root.onclick = async e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    try {
      if (act === 'dm') pickFriends({ title: 'Napsat kamarádovi', single: true }, async ids => { const id = await openDM(ids[0]); go('chat/' + id); });
      else if (act === 'group') groupSheet(go);
      else if (act === 'join') {
        const sh = sheet({ title: 'Připojit se do skupiny', body: `<form class="form" data-f="join"><div class="field"><label for="jc">Kód skupiny</label><input id="jc" name="code" maxlength="8" autocomplete="off" autocapitalize="characters" placeholder="např. K7XQ2M" required></div><div class="row-btns"><button class="btn primary">Připojit</button></div></form>` });
        sh.body.onsubmit = async ev => { ev.preventDefault(); try { const id = await joinGroup(ev.target.code.value); sh.close(); go('chat/' + id); } catch (err) { toast(esc(err.message), 'warn'); } };
      }
    } catch (err) { toast(esc(err.message), 'warn long'); }
  };
}

async function friendsList() {
  let fr = cachedFriends().filter(f => f.status === 'accepted');
  if (!fr.length) { try { fr = (await loadFriends()).filter(f => f.status === 'accepted'); } catch (e) { /* offline */ } }
  return fr;
}

async function pickFriends({ title, single = false, exclude = [], btn = 'Hotovo' }, done) {
  const fr = (await friendsList()).filter(f => !exclude.includes(f.user_id));
  const sh = sheet({
    title,
    body: fr.length ? `<div class="pick-list">${fr.map(f => `<label class="row pick"><input type="${single ? 'radio' : 'checkbox'}" name="f" value="${f.user_id}">${avatar(f.name, f.color)}<span class="row-main"><span class="row-title">${esc(f.name || 'Bez jména')}</span></span></label>`).join('')}</div>
      <div class="row-btns"><button class="btn primary" data-ok>${esc(single ? 'Otevřít chat' : btn)}</button></div>`
      : `<p class="muted">${exclude.length ? 'Všichni tvoji přátelé už tu jsou.' : 'Zatím nemáš žádné přátele.'}</p><a class="btn ghost" href="#/friends">Přátelé</a>`,
  });
  sh.body.onclick = async e => {
    if (e.target.closest('a')) { sh.close(); return; }
    if (!e.target.closest('[data-ok]')) return;
    const ids = Array.from(sh.body.querySelectorAll('input:checked')).map(i => i.value);
    if (!ids.length) { toast('Vyber aspoň jednoho kamaráda', 'warn'); return; }
    e.target.closest('[data-ok]').disabled = true;
    try { sh.close(); await done(ids); } catch (err) { toast(esc(err.message), 'warn long'); }
  };
}

async function groupSheet(go) {
  const fr = await friendsList();
  const sh = sheet({
    title: 'Nová skupina',
    body: `<form class="form" data-f="g">
      <div class="field"><label for="gn">Název</label><input id="gn" name="name" maxlength="60" placeholder="např. Gym parta" required></div>
      ${fr.length ? `<p class="lbl">Přidat přátele (nepovinné)</p><div class="pick-list">${fr.map(f => `<label class="row pick"><input type="checkbox" name="f" value="${f.user_id}">${avatar(f.name, f.color)}<span class="row-main"><span class="row-title">${esc(f.name || 'Bez jména')}</span></span></label>`).join('')}</div>` : ''}
      <p class="small muted">Ostatní lidi (i ty, které nemáš v přátelích) pozveš kódem nebo odkazem v detailu skupiny.</p>
      <div class="row-btns"><button class="btn primary">Založit skupinu</button></div></form>`,
  });
  sh.body.onsubmit = async e => {
    e.preventDefault();
    const name = e.target.name.value.trim();
    if (!name) { toast('Napiš název skupiny', 'warn'); return; }
    const ids = Array.from(e.target.querySelectorAll('input[name=f]:checked')).map(i => i.value);
    e.target.querySelector('button').disabled = true;
    try { const id = await createGroup(name, ids); sh.close(); go('chat/' + id); } catch (err) { toast(esc(err.message), 'warn long'); e.target.querySelector('button').disabled = false; }
  };
}

async function joinFlow(code, go) {
  go('chat');
  setTimeout(async () => {
    if (!(await confirmSheet(`Připojit se do skupiny s kódem ${code}?`, 'Připojit'))) return;
    try { const id = await joinGroup(code); go('chat/' + id); } catch (e) { toast(esc(e.message), 'warn long'); }
  }, 50);
}

// ---------- konverzace ----------
function convo(root, id, go) {
  const info = () => cachedChats().find(c => c.id === id) || {};
  cur = { id, last: 0, msgs: [] };
  root.innerHTML = `
    <div class="chat-head"><button class="btn sm ghost" data-act="info">${icon('settings', 16)} ${info().kind === 'group' ? 'Skupina a pozvánka' : 'Detail'}</button></div>
    <div class="chat-msgs no-tr" id="msgs"><p class="muted center small">Načítám…</p></div>
    <form class="chat-input" id="chatForm" autocomplete="off">
      <textarea name="body" rows="1" maxlength="2000" placeholder="Zpráva…" aria-label="Zpráva"></textarea>
      <button class="btn primary" aria-label="Odeslat">${icon('right', 20)}</button>
    </form>`;
  const box = root.querySelector('#msgs');
  const form = root.querySelector('#chatForm');
  const ta = form.body;
  const view = document.getElementById('view');
  const atBottom = () => view.scrollHeight - view.scrollTop - view.clientHeight < 80;
  const toBottom = () => { view.scrollTop = view.scrollHeight; };

  const drawMsgs = () => {
    const isGroup = info().kind === 'group';
    let lastDay = '', prev = null;
    box.innerHTML = cur.msgs.length ? cur.msgs.map(m => {
      const day = new Date(m.created_at).toDateString();
      let out = '';
      if (day !== lastDay) { out += `<p class="chat-day">${esc(dayLabel(m.created_at))}</p>`; lastDay = day; prev = null; }
      if (m.sys) { prev = null; return out + `<p class="chat-sys">${esc(m.body)}</p>`; }
      const first = !prev || prev.user_id !== m.user_id || (Date.parse(m.created_at) - Date.parse(prev.created_at)) > 5 * 60000;
      prev = m;
      return out + `<div class="msg ${m.mine ? 'me' : ''} ${first ? 'first' : ''}" style="--c:${esc(m.color || '#4FD8FF')}">
        ${isGroup && !m.mine && first ? `<small class="msg-from">${esc(m.name)}</small>` : ''}
        <div class="bubble ${m.bubble ? 'bb-' + esc(String(m.bubble).replace('bubble:', '')) : ''}">${linkify(m.body)}<time>${hm(new Date(m.created_at))}</time></div></div>`;
    }).join('') : '<p class="muted center small">Zatím žádné zprávy. Napiš první!</p>';
  };
  const pull = async (first = false) => {
    if (!cur || cur.id !== id) return;
    try {
      const rows = await messages(id, cur.last);
      if (!cur || cur.id !== id) return;
      if (rows && rows.length) {
        const stick = first || atBottom();
        cur.msgs = cur.msgs.concat(rows).slice(-400);
        cur.last = rows[rows.length - 1].id;
        drawMsgs();
        if (stick) toBottom();
      } else if (first) drawMsgs();
    } catch (e) { if (first) { box.innerHTML = `<p class="red">${esc(e.message)}</p>`; clearInterval(timer); } }
  };
  pull(true).then(() => loadChats().catch(() => {}));
  timer = setInterval(() => { if (document.visibilityState === 'visible') pull(); }, 3000);

  const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 140) + 'px'; };
  ta.addEventListener('input', grow);
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && window.matchMedia('(hover: hover)').matches) { e.preventDefault(); form.requestSubmit(); } });
  form.onsubmit = async e => {
    e.preventDefault();
    const v = ta.value.trim();
    if (!v) return;
    ta.value = ''; grow();
    try { await send(id, v); await pull(); toBottom(); } catch (err) { ta.value = v; grow(); toast(esc(err.message), 'warn'); }
    ta.focus();
  };
  root.onclick = e => {
    const b = e.target.closest('[data-act]');
    if (b && b.dataset.act === 'info') infoSheet(id, info(), go);
  };
}

async function infoSheet(id, c, go) {
  let mem = [];
  try { mem = await members(id); } catch (e) { toast(esc(e.message), 'warn'); return; }
  const isGroup = c.kind === 'group';
  const link = isGroup && c.code ? chatInviteUrl(c.code) : '';
  const sh = sheet({
    title: isGroup ? c.name : (c.name || 'Chat'),
    body: `
      ${isGroup ? `<div class="field"><label for="rn">Název skupiny</label><div class="nudge-form"><input id="rn" value="${esc(c.name || '')}" maxlength="60"><button class="btn sm" data-a="rename">Uložit</button></div></div>
        <h4 class="sub">Pozvat lidi</h4>
        <div class="invite-box"><div><small class="muted">Kód skupiny</small><b class="code">${esc(c.code || '')}</b></div>
          <button class="btn sm" data-a="share">${icon('link', 16)} Sdílet odkaz</button></div>
        <p class="small muted">Kdo má kód nebo odkaz, může se připojit – nemusíte být přátelé.</p>
        <button class="btn ghost sm" data-a="add">${icon('plus', 16)} Přidat kamaráda</button>` : ''}
      <h4 class="sub">${isGroup ? `Členové (${mem.length})` : 'V chatu'}</h4>
      ${mem.map(m => `<div class="row">${avatar(m.name, m.color)}<div class="row-main"><p class="row-title">${esc(m.name)}${m.me ? ' <small class="muted">(ty)</small>' : ''}</p>${m.role === 'owner' ? '<p class="row-meta"><span>zakladatel</span></p>' : ''}</div></div>`).join('')}
      <div class="row-btns">
        <button class="btn ghost sm" data-a="mute">${icon('bell', 16)} ${c.muted ? 'Zapnout upozornění' : 'Ztlumit upozornění'}</button>
        <button class="btn danger ghost sm" data-a="leave">${icon('trash', 16)} ${isGroup ? 'Opustit skupinu' : 'Smazat chat'}</button>
      </div>`,
  });
  sh.body.onclick = async e => {
    const b = e.target.closest('[data-a]');
    if (!b) return;
    const a = b.dataset.a;
    try {
      if (a === 'rename') { const v = sh.body.querySelector('#rn').value.trim(); if (!v) return; await updateChat(id, { name: v }); await loadChats(); toast('Přejmenováno'); sh.close(); go('chat/' + id); }
      else if (a === 'share') {
        const text = `Přidej se do skupiny „${c.name}“ v Life Reset: ${link} (kód ${c.code})`;
        if (navigator.share) { try { await navigator.share({ title: c.name, text, url: link }); } catch (err) { /* zrušeno */ } }
        else { await navigator.clipboard.writeText(link); toast('Odkaz zkopírován'); }
      }
      else if (a === 'add') { sh.close(); pickFriends({ title: 'Přidat do skupiny', exclude: mem.map(m => m.user_id), btn: 'Přidat' }, async ids => { for (const u of ids) await addMember(id, u); toast('Přidáno'); }); }
      else if (a === 'mute') { await updateChat(id, { muted: !c.muted }); await loadChats(); toast(c.muted ? 'Upozornění zapnutá' : 'Chat ztlumený'); sh.close(); }
      else if (a === 'leave') {
        sh.close();
        if (!(await confirmSheet(isGroup ? 'Opustit skupinu?' : 'Smazat chat pro vás oba? Zprávy zmizí.', isGroup ? 'Opustit' : 'Smazat'))) return;
        await leaveChat(id); await loadChats(); go('chat');
      }
    } catch (err) { toast(esc(err.message), 'warn long'); }
  };
}

// z detailu kamaráda
export async function chatWith(userId, go) {
  try { const id = await openDM(userId); go('chat/' + id); } catch (e) { toast(esc(e.message), 'warn long'); }
}
