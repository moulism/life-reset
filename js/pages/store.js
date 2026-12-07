// Shop za coiny: vzhled, užitečné věci, vzhledy do her, vlastní odměny a historie coinů.
import { db, profile, setProfile } from '../store.js';
import { esc, icon, toast, segTabs, confirmSheet, openForm, num } from '../ui.js';
import { applyTheme } from '../game.js';
import { wallet, coins, owns, qty, equipped, loadWallet, buy, buyReward, equip, useItem, coinIcon, boostOn } from '../coins.js';

let tab = 'look';
const SLOT = { frame: 'frame', bubble: 'bubble', fx: 'fx', 'skin:ships': 'ships', 'skin:chess': 'chess', 'skin:ttt': 'ttt' };
const slotOf = id => (id.startsWith('skin:') ? SLOT['skin:' + id.split(':')[1].split('-')[0]] : SLOT[id.split(':')[0]]);
const PREVIEW = {
  theme: id => `<i class="sh-prev th-${id.split(':')[1]}"><i class="th-sw"></i></i>`,
  frame: id => `<i class="sh-prev"><span class="fr-av ${'fr-' + id.split(':')[1]}" style="--c:var(--acc)">M</span></i>`,
  bubble: id => `<i class="sh-prev"><span class="bubble mini ${'bb-' + id.split(':')[1]}">Ahoj!</span></i>`,
  fx: () => `<i class="sh-prev big">${icon('bolt', 26)}</i>`,
  title: () => `<i class="sh-prev big">${icon('star', 26)}</i>`,
  use: id => `<i class="sh-prev big">${icon({ 'use:shield': 'flame', 'use:dayoff': 'moon', 'use:boost': 'bolt', 'use:hint': 'eye' }[id] || 'bolt', 26)}</i>`,
  skin: id => `<i class="sh-prev big">${id.includes('ships') ? icon('ship', 26) : id.includes('chess') ? '♞' : '🔥'}</i>`,
};

export default {
  title: 'Shop',
  render(root, args, { refresh }) {
    const draw = () => {
      const w = wallet();
      const shop = w.shop || [];
      const groups = {
        look: shop.filter(i => ['theme', 'frame', 'bubble', 'fx', 'title'].includes(i.kind)),
        use: shop.filter(i => i.kind === 'use'),
        games: shop.filter(i => i.kind === 'skin'),
      };
      const p = profile() || {};
      const card = it => {
        const have = owns(it.id);
        const sl = slotOf(it.id);
        const on = sl && equipped(sl) === it.id;
        const isTheme = it.kind === 'theme';
        const themeOn = isTheme && (p.theme || 'arc') === it.id.split(':')[1];
        let btn;
        if (it.kind === 'use') btn = `<button class="btn xs primary" data-buy="${it.id}">${coinIcon(13)} ${it.price}</button>${qty(it.id) && it.id !== 'use:shield' ? `<button class="btn xs" data-use="${it.id}">Použít (${qty(it.id)})</button>` : ''}`;
        else if (!have) btn = `<button class="btn xs primary" data-buy="${it.id}">${coinIcon(13)} ${it.price}</button>`;
        else if (isTheme) btn = themeOn ? '<span class="pill on">aktivní</span>' : `<button class="btn xs" data-theme="${it.id.split(':')[1]}">Použít</button>`;
        else if (it.kind === 'title') btn = '<a class="btn xs" href="#/map">Nastavit</a>';
        else btn = on ? `<button class="btn xs ghost" data-eq="${sl}" data-v="">Sundat</button>` : `<button class="btn xs" data-eq="${sl}" data-v="${it.id}">Nasadit</button>`;
        return `<div class="sh-item ${have && it.kind !== 'use' ? 'have' : ''} ${on || themeOn ? 'on' : ''}">${(PREVIEW[it.kind] || PREVIEW.fx)(it.id)}
          <div class="sh-main"><b>${esc(it.name)}</b><small>${esc(it.descr)}</small></div><div class="sh-btns">${btn}</div></div>`;
      };
      const rewards = db.all('rewards').sort((a, b) => a.price - b.price);
      root.innerHTML = `
        <section class="panel hud wallet-head">
          <div><small>Tvoje coiny</small><b class="coin-big">${coinIcon(26)} ${num(coins())}</b></div>
          <div class="wallet-side"><span>Hry dnes: ${w.gameToday || 0}/100</span>${boostOn() ? `<span class="gold">${icon('bolt', 13)} 2× XP do ${new Date(p.boostUntil).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' })}</span>` : ''}<span>Štíty série: ${p.shields ?? 1}</span></div>
        </section>
        <p class="small muted">Coiny dostáváš každé pondělí za XP z minulého týdne (1 coin za 10 XP), za výhru týdne, levely, série, odznaky, bossy, výzvy a hry.</p>
        ${segTabs([['look', 'Vzhled'], ['use', 'Užitečné'], ['games', 'Do her'], ['rewards', 'Odměny'], ['log', 'Historie']], tab)}
        ${tab === 'rewards' ? `
          <section class="panel">
            <div class="panel-head"><h3>${icon('trophy', 18)} Vlastní odměny</h3><button class="btn xs" data-act="rw-new">${icon('plus', 14)} Přidat</button></div>
            <p class="small muted">Nastav si skutečné odměny – cheat meal, kino, nové tenisky. Koupíš je za coiny, které sis vydřel.</p>
            ${rewards.length ? rewards.map(r => `<div class="sh-item"><i class="sh-prev big">${icon('trophy', 24)}</i><div class="sh-main"><b>${esc(r.name)}</b><small>${r.bought ? `koupeno ${r.bought}×` : 'zatím nekoupeno'}</small></div>
              <div class="sh-btns"><button class="btn xs ${coins() >= r.price ? 'primary' : ''}" data-rw="${r.id}">${coinIcon(13)} ${r.price}</button><button class="icon-btn sm" data-rw-edit="${r.id}" aria-label="Upravit">${icon('edit', 14)}</button></div></div>`).join('')
              : '<p class="muted">Zatím žádné. Přidej první – třeba „Cheat meal = 500“.</p>'}
          </section>`
        : tab === 'log' ? `<section class="panel">${(w.log || []).length ? w.log.map(l => `<div class="row"><div class="row-main"><p class="row-title">${esc(l.reason)}</p><p class="row-meta"><span>${new Date(l.created_at).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}</span></p></div><b class="${l.amount > 0 ? 'green' : 'red'}">${l.amount > 0 ? '+' : ''}${l.amount}</b></div>`).join('') : '<p class="muted">Zatím žádné pohyby.</p>'}</section>`
        : `<section class="sh-grid">${(groups[tab] || []).map(card).join('') || '<p class="muted">Načítám shop…</p>'}</section>`}`;
    };
    draw();
    loadWallet().then(draw).catch(e => toast(esc(e.message), 'warn'));
    const onW = () => { if (location.hash.startsWith('#/store')) draw(); };
    window.addEventListener('lr:wallet', onW);
    this._off = () => window.removeEventListener('lr:wallet', onW);

    root.onclick = async e => {
      const b = e.target.closest('button,a');
      if (!b) return;
      const d = b.dataset;
      try {
        if (d.act === 'tab') { tab = d.v; draw(); return; }
        if (d.buy) {
          const it = (wallet().shop || []).find(x => x.id === d.buy);
          if (coins() < it.price) { toast(`Chybí ti ${it.price - coins()} coinů`, 'warn'); return; }
          if (!(await confirmSheet(`Koupit „${it.name}“ za ${it.price} coinů?`, 'Koupit'))) return;
          await buy(d.buy);
          toast(`${coinIcon()} Koupeno: ${esc(it.name)}${d.buy === 'use:shield' ? ' · štít přidán' : ''}`, 'gold');
          const sl = slotOf(d.buy);
          if (sl && !equipped(sl)) await equip(sl, d.buy);
          draw();
        } else if (d.use) {
          const label = { 'use:boost': 'Zapnout 2× XP na hodinu?', 'use:dayoff': 'Použít Den volna? Dnešek se nebude počítat do série.', 'use:hint': 'Nápověda se použije přímo v kvízu.' }[d.use];
          if (d.use === 'use:hint') { toast(label); return; }
          if (!(await confirmSheet(label, 'Použít'))) return;
          await useItem(d.use); toast('Použito', 'gold'); draw();
        } else if (d.eq !== undefined) { await equip(d.eq, d.v); toast(d.v ? 'Nasazeno' : 'Sundáno'); draw(); }
        else if (d.theme) { setProfile({ theme: d.theme, style: 'hud' }); applyTheme(); refresh(); }
        else if (d.act === 'rw-new' || d.rwEdit) {
          const r = d.rwEdit ? db.get(d.rwEdit) : {};
          openForm({
            title: r.id ? 'Upravit odměnu' : 'Nová odměna',
            fields: [{ k: 'name', label: 'Odměna', req: true, ph: 'např. Cheat meal' }, { k: 'price', label: 'Cena v coinech', type: 'number', req: true, ph: '500' }],
            values: r, onSave: v => { db.put('rewards', { ...r, name: v.name, price: Math.max(1, Math.round(Number(v.price) || 0)) }); draw(); },
            onDelete: r.id ? () => { db.del(r.id); draw(); } : null,
          });
        } else if (d.rw) {
          const r = db.get(d.rw);
          if (coins() < r.price) { toast(`Chybí ti ${r.price - coins()} coinů – makej!`, 'warn'); return; }
          if (!(await confirmSheet(`Koupit odměnu „${r.name}“ za ${r.price} coinů? Užij si ji, zasloužil sis ji.`, 'Koupit'))) return;
          await buyReward(r.name, r.price);
          db.patch(r.id, { bought: (r.bought || 0) + 1 });
          toast(`${icon('trophy', 16)} <b>${esc(r.name)}</b> – užij si to!`, 'gold long');
          draw();
        }
      } catch (err) { toast(esc(err.message), 'warn long'); }
    };
  },
  cleanup() { if (this._off) this._off(); },
};
