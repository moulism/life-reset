// Nastavení – profil, rutina, kategorie, synchronizace, záloha.
import { db, profile, setProfile, exportAll, importAll, wipe, flush } from '../store.js';
import { sync, syncNow, signOut, setPassword, supa } from '../sync.js';
import { mountAuth } from '../auth-ui.js';
import { esc, icon, openForm, toast, confirmSheet, download, DAYS_SHORT, SWATCHES, sheet, bindChips, fieldHTML, readForm, today } from '../ui.js';
import { cats, finOut, finIn, exportICS } from '../common.js';
import { CAL_CATS, FIN_OUT, FIN_IN, ROUTINE_SUGGEST, MODULES, CLEAN_ACCENTS } from '../data/defaults.js';
import { mods } from '../mods.js';
import { lang, setLang, LANGS } from '../i18n.js';
import { notifPrefs, pushOn, pushSupported, isStandalone, upcomingReminders, enablePush, disablePush, syncPushQueue } from '../reminders.js';
import { applyTheme, UNLOCKS, unlocked } from '../game.js';
import { showNews } from '../news.js';

const SUB = { profile: 'Profil & cíle', look: 'Vzhled', modules: 'Moduly', routines: 'Návyky', cats: 'Kategorie kalendáře', fincats: 'Kategorie financí', sync: 'Účet & synchronizace', notify: 'Upozornění', data: 'Záloha & data' };
const SLOTS = [['morning', 'Ráno'], ['day', 'Přes den'], ['evening', 'Večer']];

export default {
  title: a => SUB[a[0]] || 'Nastavení',
  render(root, args, { refresh, go }) {
    const s = args[0];
    if (s === 'profile') return profileView(root, refresh);
    if (s === 'look') return lookView(root, refresh);
    if (s === 'modules') return modulesView(root, refresh);
    if (s === 'routines') return routinesView(root, refresh);
    if (s === 'cats') return catsView(root, refresh, 'cats');
    if (s === 'fincats') return finCatsView(root, refresh);
    if (s === 'sync') return syncView(root, refresh);
    if (s === 'notify') return notifyView(root, refresh);
    if (s === 'data') return dataView(root, refresh, go);
    const p = profile();
    const items = [
      ['sync', 'lock', sync.user ? sync.user.email : 'nepřihlášen'],
      ['profile', 'settings', `${p.name || ''}${p.callName ? ` · „${p.callName}“` : ''}`],
      ['look', 'eye', `${(p.style || 'hud') === 'hud' ? 'JARVIS' : 'Čistý'} · ${lang() === 'en' ? 'English' : 'čeština'}`],
      ['modules', 'grid', `${mods().length} zapnutých`],
      ['routines', 'bolt', `${db.all('routine').length} bodů`],
      ['cats', 'calendar', `${cats().length} barev`],
      ['fincats', 'wallet', `${finOut().length + finIn().length} kategorií`],
      ['notify', 'bell', pushOn() ? 'zapnutá' : 'vypnutá'],
      ['data', 'download', 'export, import, kalendář .ics'],
    ];
    root.innerHTML = `
      <section class="panel">${items.map(([k, ic, sub]) => `<a class="row" href="#/settings/${k}"><span class="ico">${icon(ic, 18)}</span><div class="row-main"><p class="row-title">${SUB[k]}</p><p class="row-meta"><span>${esc(sub)}</span></p></div>${icon('right', 18)}</a>`).join('')}</section>
      <section class="panel"><button class="row" data-news style="width:100%;text-align:left"><span class="ico">${icon('star', 18)}</span><div class="row-main"><p class="row-title">Co je nového</p><p class="row-meta"><span>Novinky v poslední aktualizaci</span></p></div></button></section>
      <p class="tiny-actions muted">Life Reset · ${db.count()} záznamů · <span class="sync-txt">${esc(sync.status)}</span></p>`;
    root.querySelector('[data-news]').onclick = () => showNews(true);
  }
};

// ---------- profil ----------
function profileView(root, refresh) {
  const p = profile();
  const t = { kcal: 3000, protein: 160, water: 3000, gym: 4, ...(p.targets || {}) };
  const fields = [
    { k: 'name', label: 'Jméno' },
    { k: 'callName', label: 'Uvítání při spuštění (volitelné)', hint: '„Welcome, …“' },
    { k: 'why', label: 'Moje hlavní „proč“', type: 'textarea', rows: 2 },
    { k: 'kcal', label: 'Kalorie / den', type: 'number', half: true },
    { k: 'protein', label: 'Bílkoviny (g)', type: 'number', half: true },
    { k: 'water', label: 'Voda (ml)', type: 'number', half: true },
    { k: 'gym', label: 'Tréninků / týden', type: 'number', half: true },
    { k: 'schools', label: 'Školy (každá na nový řádek)', type: 'textarea', rows: 3 },
  ];
  const values = { ...p, ...t, schools: (p.schools || []).join('\n') };
  root.innerHTML = `<form class="form panel">${fields.map(f => fieldHTML(f, values[f.k])).join('')}<div class="row-btns"><button class="btn primary">Uložit</button></div></form>`;
  root.onsubmit = e => {
    e.preventDefault();
    const v = readForm(root, fields);
    setProfile({
      name: v.name, callName: v.callName, why: v.why,
      targets: { ...t, kcal: v.kcal || t.kcal, protein: v.protein || t.protein, water: v.water || t.water, gym: v.gym || t.gym },
      schools: v.schools.split('\n').map(x => x.trim()).filter(Boolean),
    });
    toast('Uloženo');
    refresh();
  };
}

// ---------- rutina ----------
function routinesView(root, refresh) {
  const all = db.all('routine').slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  root.innerHTML = `
    <p class="lead">Co odškrtáváš každý den. Body můžeš omezit jen na některé dny (třeba trénink Po/St/Pá).</p>
    ${SLOTS.map(([k, l]) => {
      const list = all.filter(r => (r.slot || 'morning') === k);
      return `<section class="panel"><div class="panel-head"><h3>${l}</h3><button class="btn sm ghost" data-act="new" data-slot="${k}">${icon('plus', 16)} Přidat</button></div>
        ${list.map((r, i) => `<div class="row rt-edit ${r.active === false ? 'off' : ''}">
          <div class="order"><button class="icon-btn sm" data-act="up" data-id="${r.id}" ${i === 0 ? 'disabled' : ''} aria-label="Nahoru">${icon('left', 14, 'rot90')}</button><button class="icon-btn sm" data-act="down" data-id="${r.id}" ${i === list.length - 1 ? 'disabled' : ''} aria-label="Dolů">${icon('right', 14, 'rot90')}</button></div>
          <button class="row-main link-plain" data-act="edit" data-id="${r.id}"><p class="row-title">${esc(r.name)}</p><p class="row-meta"><span>${r.days && r.days.length ? r.days.map(d => DAYS_SHORT[d]).join(' ') : 'každý den'}</span>${r.active === false ? '<span>pozastaveno</span>' : ''}</p></button>
        </div>`).join('') || '<p class="muted">Nic.</p>'}
        <div class="preset-row">${ROUTINE_SUGGEST[k].filter(x => !all.some(r => r.name === x)).slice(0, 4).map(x => `<button class="chip sm" data-act="quick" data-slot="${k}" data-v="${esc(x)}">${icon('plus', 12)} ${esc(x)}</button>`).join('')}</div>
      </section>`;
    }).join('')}`;
  root.onclick = e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    if (act === 'new') editRoutine({ slot: b.dataset.slot }, refresh);
    else if (act === 'edit') editRoutine(db.get(b.dataset.id), refresh);
    else if (act === 'quick') { db.put('routine', { name: b.dataset.v, slot: b.dataset.slot, days: [], active: true, order: all.length }); refresh(); }
    else if (act === 'up' || act === 'down') {
      const r = db.get(b.dataset.id);
      const list = all.filter(x => (x.slot || 'morning') === (r.slot || 'morning'));
      const i = list.findIndex(x => x.id === r.id), j = act === 'up' ? i - 1 : i + 1;
      if (!list[j]) return;
      [list[i], list[j]] = [list[j], list[i]];
      list.forEach((x, k) => db.patch(x.id, { order: k + (SLOTS.findIndex(s => s[0] === (r.slot || 'morning')) * 100) }));
      refresh();
    }
  };
}
function editRoutine(r, after) {
  const days = r.days || [];
  const order = [1, 2, 3, 4, 5, 6, 0];
  openForm({
    title: r.id ? 'Upravit bod rutiny' : 'Nový bod rutiny',
    fields: [
      { k: 'name', label: 'Co', req: true, ph: 'Např. 20 kliků' },
      { k: 'slot', label: 'Kdy', type: 'chips', options: SLOTS.map(([v, l]) => ({ v, l })), def: 'morning' },
      { k: 'active', label: 'Aktivní', type: 'check', def: true },
    ],
    values: { active: r.active !== false, ...r },
    extra: `<div class="field"><label>Dny (nic = každý den)</label><div class="days-pick">${order.map(d => `<label><input type="checkbox" name="day" value="${d}" ${days.includes(d) ? 'checked' : ''}><span>${DAYS_SHORT[d]}</span></label>`).join('')}</div></div>`,
    onSave: (v, form) => {
      const ds = [...form.querySelectorAll('[name="day"]:checked')].map(x => Number(x.value));
      db.put('routine', { order: 999, ...r, ...v, days: ds.length === 7 ? [] : ds });
      after();
    },
    onDelete: r.id ? () => { db.del(r.id); after(); } : null,
  });
}

// ---------- kategorie ----------
function catEditor(list, save, after, title) {
  const s = sheet({
    title,
    body: `<div class="cat-list">${list.map((c, i) => `<div class="cat-row" data-i="${i}">
        <input value="${esc(c.name)}" data-k="name" aria-label="Název">
        <div class="swatches mini">${SWATCHES.map(x => `<button type="button" class="sw ${x === c.color ? 'on' : ''}" data-c="${x}" style="--c:${x}" aria-label="${x}"></button>`).join('')}</div>
        <button class="icon-btn sm" data-del="${i}" aria-label="Smazat">${icon('trash', 16)}</button>
      </div>`).join('')}</div>
      <div class="row-btns"><button class="btn ghost" data-add>${icon('plus', 18)} Přidat</button><button class="btn primary" data-save>Uložit</button></div>`
  });
  let cur = list.map(c => ({ ...c }));
  const collect = () => s.body.querySelectorAll('.cat-row').forEach(row => { cur[Number(row.dataset.i)].name = row.querySelector('[data-k="name"]').value.trim(); });
  s.body.onclick = e => {
    const sw = e.target.closest('[data-c]');
    if (sw) { const row = sw.closest('.cat-row'); cur[Number(row.dataset.i)].color = sw.dataset.c; row.querySelectorAll('[data-c]').forEach(x => x.classList.toggle('on', x === sw)); return; }
    if (e.target.closest('[data-del]')) { collect(); if (cur.length <= 1) return toast('Aspoň jedna musí zůstat'); cur.splice(Number(e.target.closest('[data-del]').dataset.del), 1); s.close(); catEditor(cur, save, after, title); }
    if (e.target.closest('[data-add]')) { collect(); cur.push({ id: 'c' + Date.now().toString(36), name: 'Nová', color: SWATCHES[cur.length % SWATCHES.length] }); s.close(); catEditor(cur, save, after, title); }
    if (e.target.closest('[data-save]')) { collect(); save(cur.filter(c => c.name)); toast('Uloženo'); s.close(); after(); }
  };
}
function catsView(root, refresh) {
  const list = cats();
  root.innerHTML = `
    <p class="lead">Barvy událostí v kalendáři a úkolů. Každá kategorie = jedna barva.</p>
    <section class="panel">${list.map(c => `<div class="row"><i class="cat-dot" style="--c:${c.color}"></i><p class="row-main row-title">${esc(c.name)}</p><small class="muted">${db.filter('events', e => e.cat === c.id).length} událostí</small></div>`).join('')}</section>
    <div class="row-btns"><button class="btn ghost" data-act="reset">Výchozí</button><button class="btn primary" data-act="edit">${icon('edit', 18)} Upravit</button></div>`;
  root.onclick = async e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    if (b.dataset.act === 'edit') catEditor(list, v => setProfile({ cats: v }), refresh, 'Kategorie kalendáře');
    if (b.dataset.act === 'reset' && await confirmSheet('Vrátit výchozí kategorie?', 'Vrátit')) { setProfile({ cats: CAL_CATS }); refresh(); }
  };
}
function finCatsView(root, refresh) {
  root.innerHTML = `
    <section class="panel"><div class="panel-head"><h3>Výdaje</h3><button class="btn sm ghost" data-act="out">${icon('edit', 16)} Upravit</button></div>
      ${finOut().map(c => `<div class="row"><i class="cat-dot" style="--c:${c.color}"></i><p class="row-main row-title">${esc(c.name)}</p></div>`).join('')}</section>
    <section class="panel"><div class="panel-head"><h3>Příjmy</h3><button class="btn sm ghost" data-act="in">${icon('edit', 16)} Upravit</button></div>
      ${finIn().map(c => `<div class="row"><i class="cat-dot" style="--c:${c.color}"></i><p class="row-main row-title">${esc(c.name)}</p></div>`).join('')}</section>
    <div class="row-btns"><button class="btn ghost" data-act="reset">Výchozí kategorie</button></div>`;
  root.onclick = async e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    if (b.dataset.act === 'out') catEditor(finOut(), v => setProfile({ finOut: v }), refresh, 'Kategorie výdajů');
    if (b.dataset.act === 'in') catEditor(finIn(), v => setProfile({ finIn: v }), refresh, 'Kategorie příjmů');
    if (b.dataset.act === 'reset' && await confirmSheet('Vrátit výchozí kategorie financí?', 'Vrátit')) { setProfile({ finOut: FIN_OUT, finIn: FIN_IN }); refresh(); }
  };
}

// ---------- synchronizace ----------
function syncView(root, refresh) {
  const cfg = window.LR_CONFIG || {};
  const label = { off: 'Nepřihlášen', idle: 'Připojeno', ok: 'Synchronizováno', syncing: 'Synchronizuji…', error: 'Chyba', offline: 'Offline' }[sync.status] || sync.status;
  if (sync.user) {
    root.innerHTML = `
      <section class="panel hud sync-card s-${sync.status}">
        <div class="sync-big">${icon('sync', 30)}</div>
        <h3>${esc(label)}</h3>
        <p class="muted">${esc(sync.user.email)}</p>
        ${sync.last ? `<p class="small muted">Naposledy ${sync.last.toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' })}</p>` : ''}
        ${sync.error ? `<p class="small red">${esc(sync.error)}</p>` : ''}
        <div class="row-btns"><button class="btn ghost" data-act="out">Odhlásit</button><button class="btn primary" data-act="now">${icon('sync', 18)} Synchronizovat teď</button></div>
      </section>
      <section class="panel">
        <div class="panel-head"><h3>${icon('lock', 18)} Změnit heslo</h3></div>
        <p class="small muted">Přihlášení zůstává uložené, dokud se neodhlásíš.</p>
        <form class="form" data-form="pw">
          <div class="field"><label for="pw1">Nové heslo</label><input id="pw1" name="pw" type="password" autocomplete="new-password" minlength="6"></div>
          <button class="btn" type="submit">Uložit heslo</button>
        </form>
      </section>
      <p class="small muted">Všechno se ukládá nejdřív v telefonu (funguje i offline) a do minuty se to pošle do cloudu. Na jiném zařízení – i v aplikaci na ploše – se přihlas stejným e-mailem (kódem nebo heslem).</p>`;
  } else {
    root.innerHTML = `
      <section class="panel">
        <p>Přihlas se a data se budou synchronizovat mezi telefonem, aplikací na ploše a počítačem. Dokumenty a knihy nad 1,5 MB jde nahrát jen po přihlášení.</p>
        <div id="authBox"></div>
        <p class="small muted">Stav: ${esc(label)}${sync.error ? ' · ' + esc(sync.error) : ''}${cfg.supabaseUrl ? '' : ' · chybí config.js'}</p>
      </section>`;
    mountAuth(root.querySelector('#authBox'), { email: (profile() || {}).email || '', onDone: e => { setProfile({ email: e }); refresh(); } });
  }
  root.onsubmit = async e => {
    e.preventDefault();
    if (e.target.dataset.form !== 'pw') return;
    const pw = e.target.pw.value;
    if (pw.length < 6) { toast('Aspoň 6 znaků', 'warn'); return; }
    try { await setPassword(pw); e.target.reset(); toast('Heslo uloženo'); } catch (err) { toast(esc(err.message), 'warn long'); }
  };
  root.onclick = async e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    try {
      if (act === 'now') { b.disabled = true; await syncNow(); toast(sync.status === 'error' ? 'Chyba: ' + esc(sync.error) : 'Hotovo'); refresh(); }
      else if (act === 'out') { if (await confirmSheet('Odhlásit? Tvoje data zůstanou v cloudu a po přihlášení se vrátí.', 'Odhlásit')) { await signOut(); location.hash = '#/welcome'; } }
    } catch (err) { toast(esc(err.message), 'warn long'); b.disabled = false; }
  };
}

// ---------- připomínky ----------
function notifyView(root, refresh) {
  const P = notifPrefs();
  const on = pushOn();
  const sup = pushSupported();
  const st = isStandalone();
  const perm = 'Notification' in window ? Notification.permission : 'unsupported';
  const next = upcomingReminders(48).slice(0, 6);
  root.innerHTML = `
    <section class="panel hud">
      <div class="panel-head"><h3>${icon('bell', 18)} Upozornění na telefon</h3><b class="${on ? 'green' : 'muted'}">${on ? 'zapnuté' : 'vypnuté'}</b></div>
      <p class="small muted">Přijdou i při zamčeném telefonu a zavřené appce – posílá je server.</p>
      ${!st && /iPhone|iPad/.test(navigator.userAgent) ? `<p class="small gold">${icon('info', 14)} Na iPhonu fungují jen v appce z plochy: Safari → Sdílet → Přidat na plochu, pak appku otevři odtamtud.</p>` : ''}
      ${perm === 'denied' ? '<p class="small red">Upozornění jsou zablokovaná. Povol je v Nastavení iPhonu → Oznámení → Life Reset.</p>' : ''}
      ${on ? `<div class="row-btns"><button class="btn ghost" data-act="off">Vypnout</button><button class="btn primary" data-act="test">${icon('bell', 18)} Poslat zkušební</button></div>`
        : `<button class="btn primary big" data-act="on" ${sup ? '' : 'disabled'}>${icon('bell', 18)} Zapnout upozornění</button>`}
    </section>
    <section class="panel">
      <div class="panel-head"><h3>Co připomínat</h3></div>
      <p class="small muted">Bloky rozvrhu a události mají vlastní čas připomenutí (u každého bloku / události).</p>
      <form class="form" data-form="prefs">
        <div class="field half"><label for="nCi">Večerní zápis</label><input id="nCi" type="time" name="checkin" value="${esc(P.checkin)}"><small class="hint">Prázdné = vypnuto</small></div>
        <div class="field half"><label for="nHb">Ranní návyky</label><input id="nHb" type="time" name="habits" value="${esc(P.habits)}"><small class="hint">Prázdné = vypnuto</small></div>
        <label class="check-field"><input type="checkbox" name="review" ${P.review ? 'checked' : ''}><span class="cbox">${icon('check', 14)}</span><span>Nedělní příprava týdne (18:00)</span></label>
        <label class="check-field"><input type="checkbox" name="pay" ${P.pay ? 'checked' : ''}><span class="cbox">${icon('check', 14)}</span><span>Den před pravidelnou platbou</span></label>
        <button class="btn primary">Uložit</button>
      </form>
    </section>
    <section class="panel">
      <div class="panel-head"><h3>Nejbližší připomínky</h3></div>
      ${next.length ? next.map(r => `<div class="row"><span class="ev-time"><small>${r.at.toLocaleDateString(lang() === 'en' ? 'en-GB' : 'cs-CZ', { weekday: 'short' })}</small><br>${r.at.toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' })}</span><div class="row-main"><p class="row-title">${esc(r.title)}</p><p class="row-meta"><span>${esc(r.body)}</span></p></div></div>`).join('') : '<p class="muted small">V příštích 48 hodinách nic.</p>'}
    </section>`;
  root.onsubmit = e => {
    e.preventDefault();
    const f = e.target;
    setProfile({ notif: { checkin: f.checkin.value, habits: f.habits.value, review: f.review.checked, pay: f.pay.checked } });
    toast('Uloženo');
    syncPushQueue(true);
    refresh();
  };
  root.onclick = async e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const a = b.dataset.act;
    b.disabled = true;
    try {
      if (a === 'on') { await enablePush(); toast('Upozornění zapnutá'); }
      else if (a === 'off') { await disablePush(); toast('Vypnuto'); }
      else if (a === 'test') {
        const c = await supa();
        const { error } = await c.from('lr_push_queue').upsert({ id: `${sync.user.id}:test:${Date.now()}`, user_id: sync.user.id, at: new Date().toISOString(), title: 'Life Reset', body: 'Upozornění fungují. Přijde to i při zamčeném telefonu.', url: './#/home' });
        if (error) throw new Error(error.message);
        toast('Odesláno – dorazí do minuty. Klidně zamkni telefon.', 'long');
      }
    } catch (err) { toast(esc(err.message || String(err)), 'warn long'); }
    refresh();
  };
}

// ---------- data ----------
function dataView(root, refresh, go) {
  root.innerHTML = `
    <section class="panel">
      <div class="panel-head"><h3>Záloha</h3></div>
      <p class="small muted">Stáhne všechno (kromě souborů v cloudu) do jednoho JSON souboru.</p>
      <div class="row-btns"><button class="btn ghost" data-act="import">${icon('upload', 18)} Nahrát zálohu</button><button class="btn primary" data-act="export">${icon('download', 18)} Stáhnout zálohu</button></div>
    </section>
    <section class="panel">
      <div class="panel-head"><h3>Kalendář</h3></div>
      <button class="btn ghost" data-act="ics">${icon('calendar', 18)} Export všech událostí (.ics)</button>
    </section>
    <section class="panel danger-zone">
      <div class="panel-head"><h3>Nebezpečná zóna</h3></div>
      <p class="small muted">Smaže data jen v tomto zařízení. Pokud jsi přihlášený, po novém přihlášení se stáhnou z cloudu zpátky.</p>
      <button class="btn danger ghost" data-act="wipe">${icon('trash', 18)} Vymazat data v zařízení</button>
    </section>`;
  root.onclick = async e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    if (act === 'export') download(`life-reset-zaloha-${today()}.json`, JSON.stringify(exportAll(), null, 1), 'application/json');
    else if (act === 'ics') exportICS(db.all('events'), 'life-reset-kalendar.ics');
    else if (act === 'import') {
      const inp = document.createElement('input');
      inp.type = 'file'; inp.accept = 'application/json,.json';
      inp.onchange = async () => {
        try { const n = importAll(JSON.parse(await inp.files[0].text())); toast(`Nahráno ${n} záznamů`); refresh(); }
        catch (err) { toast(esc(err.message), 'warn long'); }
      };
      inp.click();
    } else if (act === 'wipe') {
      if (await confirmSheet('Opravdu vymazat všechna data v tomto zařízení?', 'Vymazat')) {
        if (sync.user) await signOut();
        wipe(); flush();
        location.hash = '#/welcome';
        location.reload();
      }
    }
  };
  void go; void bindChips;
}

// ---------- vzhled ----------
function lookView(root, refresh) {
  const p = profile();
  const style = p.style || 'hud';
  const un = unlocked();
  const themes = UNLOCKS.filter(u => u.kind === 'theme');
  root.innerHTML = `
    <section class="panel">
      <div class="style-pick">
        <button class="style-card sc-hud ${style === 'hud' ? 'on' : ''}" data-act="style" data-v="hud"><span class="sc-prev"><i></i><i></i><i></i></span><b>JARVIS</b><small>Tmavý HUD, záře</small></button>
        <button class="style-card sc-clean ${style === 'clean' ? 'on' : ''}" data-act="style" data-v="clean"><span class="sc-prev"><i></i><i></i><i></i></span><b>Čistý</b><small>Jednoduchý</small></button>
      </div>
    </section>
    <section class="panel"><div class="field"><label>Jazyk</label><div class="chips no-tr">${LANGS.map(l => `<button class="chip ${lang() === l.v ? 'on' : ''}" data-act="lang" data-v="${l.v}">${l.l}</button>`).join('')}</div></div></section>
    ${style === 'clean' ? `<section class="panel">
      <div class="field"><label>Barva <small class="muted">· další odemykáš levely a sériemi</small></label><div class="chips">${CLEAN_ACCENTS.map(a => { const u = UNLOCKS.find(x => x.id === 'acc-' + a.id); const ok = !u || un.includes(u.id); return `<button class="chip ${(p.accent || 'blue') === a.id ? 'on' : ''} ${ok ? '' : 'locked'}" data-act="accent" data-v="${a.id}" ${ok ? '' : `data-why="${esc(u.desc)}"`} style="--c:${a.color}">${ok ? '<i class="dot"></i>' : icon('lock', 12)}${esc(a.name)}</button>`; }).join('')}</div></div>
      <div class="field"><label>Režim</label><div class="chips">${[['auto', 'Podle telefonu'], ['light', 'Světlý'], ['dark', 'Tmavý']].map(([v, l]) => `<button class="chip ${(p.mode || 'auto') === v ? 'on' : ''}" data-act="mode" data-v="${v}">${l}</button>`).join('')}</div></div>
    </section>` : `<section class="panel">
      <div class="panel-head"><h3>Barvy</h3><small class="muted">odemykáš levely a sériemi</small></div>
      <div class="theme-grid">${themes.map(t => { const ok = un.includes(t.id); const v = t.id.replace('theme-', ''); return `<button class="theme-tile th-${v} ${(p.theme || 'arc') === v ? 'on' : ''} ${ok ? '' : 'locked'}" data-act="theme" data-v="${v}" data-why="${esc(t.desc)}"><i class="th-sw"></i><b>${esc(t.name)}</b><small>${ok ? ((p.theme || 'arc') === v ? 'aktivní' : 'použít') : `${icon('lock', 12)} ${esc(t.desc)}`}</small></button>`; }).join('')}</div>
    </section>`}`;
  root.onclick = e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const a = b.dataset.act, v = b.dataset.v;
    if (a === 'lang') { if (v !== lang()) { setLang(v); setProfile({ lang: v }); setTimeout(() => location.reload(), 300); } return; }
    if ((a === 'theme' || a === 'accent') && b.classList.contains('locked')) { toast(`Zamčeno · ${esc(b.dataset.why || 'odemkneš později')}`); return; }
    setProfile({ [a]: v });
    applyTheme();
    refresh();
  };
}

// ---------- moduly ----------
function modulesView(root, refresh) {
  const on = mods();
  root.innerHTML = `<p class="lead">Vypnutý modul zmizí z menu a z Dnes. Data v něm zůstanou.</p>
    <section class="panel">${MODULES.map(m => `<button class="rt ${on.includes(m.id) ? 'on' : ''}" data-act="mod" data-v="${m.id}" style="--c:${m.c}"><span class="tick">${icon('check', 14)}</span><span><b>${icon(m.ic, 15)} ${esc(m.name)}</b><small>${esc(m.desc)}</small></span></button>`).join('')}</section>`;
  root.onclick = e => {
    const b = e.target.closest('[data-act="mod"]');
    if (!b) return;
    const v = b.dataset.v;
    setProfile({ modules: on.includes(v) ? on.filter(x => x !== v) : [...on, v] });
    refresh();
  };
}
