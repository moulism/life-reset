// Chaty: soukromé s přáteli a skupinové (přidání kódem/odkazem nebo kamarádem).
// Zprávy žijí jen na serveru a po 30 dnech se samy mažou. V zařízení se drží jen poslední seznam chatů.
import { getMeta, setMeta } from './store.js';
import { sync, supa } from './sync.js';

export const cachedChats = () => getMeta('chats') || [];
export const unreadTotal = () => cachedChats().reduce((a, c) => a + (c.muted ? 0 : c.unread || 0), 0);
export const chatInviteUrl = code => `${location.origin}${location.pathname}#/chat/join/${code}`;

const ERR = { not_found: 'Skupina s tímhle kódem neexistuje.', not_friend: 'S tímhle člověkem nejste přátelé.', forbidden: 'Do tohohle chatu nemáš přístup.', empty: 'Prázdná zpráva.' };
async function rpc(fn, args) {
  const c = await supa();
  if (!c || !sync.user) throw new Error('Pro chat musíš být online a přihlášený.');
  const { data, error } = await c.rpc(fn, args);
  if (error) { const k = Object.keys(ERR).find(x => (error.message || '').includes(x)); throw new Error(k ? ERR[k] : error.message); }
  return data;
}

export async function loadChats() {
  const list = (await rpc('lr_chat_list')) || [];
  setMeta('chats', list);
  window.dispatchEvent(new Event('lr:chats'));
  return list;
}
export const openDM = other => rpc('lr_chat_dm', { p_other: other });
export const createGroup = (name, members) => rpc('lr_chat_group_create', { p_name: name, p_members: members });
export const joinGroup = code => rpc('lr_chat_join', { p_code: String(code || '').trim().toUpperCase() });
export const addMember = (chat, user) => rpc('lr_chat_add', { p_chat: chat, p_user: user });
export const leaveChat = chat => rpc('lr_chat_leave', { p_chat: chat });
export const updateChat = (chat, v) => rpc('lr_chat_update', { p_chat: chat, p_name: v.name ?? null, p_muted: v.muted ?? null });
export const members = chat => rpc('lr_chat_members_list', { p_chat: chat });
export const messages = (chat, after = 0) => rpc('lr_chat_msgs_get', { p_chat: chat, p_after: after });
export const send = (chat, body) => rpc('lr_chat_send', { p_chat: chat, p_body: body });

// nepřečtené v pozadí (badge v liště)
let poll = null;
export function startChatPolling() {
  clearInterval(poll);
  const run = () => { if (sync.user && navigator.onLine && document.visibilityState === 'visible') loadChats().catch(() => {}); };
  setTimeout(run, 1500);
  poll = setInterval(run, 45000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') run(); });
}
