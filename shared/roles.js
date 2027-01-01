// The page before a game with roles. Everybody picks a role on their own device.
// A game exports `roles(options, count)`. It returns a list of
// { id, name, text, picture, max, min }: at most `max` and at least `min` players have this role.
import { shuffle } from './random.js';
import { html, json, mountScreen, nameOf, who } from './screen.js';

// Who has this role? The first one, or undefined.
export const holder = (picks, role) => Object.keys(picks ?? {}).find((id) => picks[id] === role);
const count = (picks, role) => Object.values(picks).filter((r) => r === role).length;

// Keeps only picks that still fit: the player is here, and the role is not full.
export function cleanRoles(picks, list, ids) {
  const good = {};
  for (const id of ids) {
    const role = list.find((r) => r.id === picks?.[id]);
    if (role && count(good, role.id) < role.max) good[id] = role.id;
  }
  return good;
}

// Returns an error text, or null. The same role again gives it back.
export function pickRole(picks, list, id, wanted) {
  const role = list.find((r) => r.id === wanted);
  if (!role) return 'Pick a role.';
  if (picks[id] === wanted) { delete picks[id]; return null; }
  if (count(picks, wanted) >= role.max) return 'This role is taken.';
  picks[id] = wanted;
  return null;
}

// Who has no role gets a free one by chance. Roles that the game needs come first.
export function dealRoles(picks, list, ids, random = Math.random) {
  const all = { ...picks };
  const needed = list.flatMap((r) => new Array(Math.max(0, (r.min ?? 0) - count(all, r.id))).fill(r.id));
  const free = shuffle(list.flatMap((r) => new Array(Math.max(0, r.max - Math.max(count(all, r.id), r.min ?? 0))).fill(r.id)), random);
  const roles = [...needed, ...free];
  for (const id of shuffle(ids.filter((p) => !all[p]), random)) all[id] = roles.shift();
  return all;
}

function seatButton(players, id, seat) {
  return html`<button type="button" class="${id === seat ? 'chosen' : ''}" aria-pressed="${String(id === seat)}" data-put="${json({ seat: id })}">${who(players, id)}</button>`;
}

function roleCard(role, { picks, players }, seat) {
  const holders = Object.keys(picks).filter((id) => picks[id] === role.id);
  const own = picks[seat] === role.id;
  const full = holders.length >= role.max && !own;
  return html`<button type="button" class="role ${own ? 'chosen' : ''} ${full ? 'full' : ''}" aria-pressed="${String(own)}" ${full ? 'disabled' : ''} data-send="${json({ t: 'role', role: role.id, seat })}">
    <img src="${role.picture}" alt="" draggable="false"><b>${role.name}</b><small>${role.text}</small>
    <span class="role-holders">${holders.map((id) => who(players, id))}</span></button>`;
}

function startButton(fits) {
  return html`<button type="button" id="start-roles" class="primary" data-send='{"t":"start-roles"}' ${fits ? '' : 'disabled'}>Start game</button>`;
}
const WAIT = html`<p>The host starts the game.</p>`;

function render(view, local) {
  const { me, players, picks, list, host, fits } = view;
  const bots = host ? players.filter((p) => p.bot).map((p) => p.id) : [];
  const seat = bots.includes(local.seat) ? local.seat : me;
  const open = players.filter((p) => !picks[p.id]);
  return html`<h1>Who plays which role?</h1>
    <p class="hint center">Tap a role to take it. Tap it again to give it back.</p>
    ${bots.length > 0 && html`<div class="role-seats"><span>You pick for:</span>${[me, ...bots].map((id) => seatButton(players, id, seat))}</div>`}
    <div class="role-list">${list.map((role) => roleCard(role, view, seat))}</div>
    <p class="role-open center">${open.length > 0 ? html`Still without a role: ${open.map((p) => nameOf(players, p.id)).join(', ')}. They get a free one by chance.` : 'Everybody has a role.'}</p>
    <div class="cta">${host ? startButton(fits) : WAIT}</div>`;
}

export const mountRoles = (root, { send }) => mountScreen(root, { send, render });
