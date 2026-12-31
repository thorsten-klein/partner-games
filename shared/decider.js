// The host picks the player whose choice counts alone.
import { badge, choice, el, modal } from './ui.js';

// Resolves with a player id, null for "all together", or undefined if closed.
export async function chooseDecider(players, ids, now) {
  const people = players.filter((p) => ids.includes(p.id));
  const list = choice('decider', [['', 'All together'], ...people.map((p) => [p.id, p.name, badge(players, p)])], now ?? '');
  const ok = await modal({
    title: 'Who decides?',
    body: el('div', {}, el('p', { textContent: 'No agreement, or someone is away? Then one player can decide this turn.' }), list),
    actions: [{ label: 'OK', value: true, primary: true }],
  });
  return ok ? list.querySelector('input:checked').value || null : undefined;
}
