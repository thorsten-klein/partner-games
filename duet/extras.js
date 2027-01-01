// Extra help: the words of the own key as a list.
import { html, plain } from '../shared/screen.js';

function wordSpan(word) {
  return html`<span>${plain(word)}</span>`;
}

export const extras = [{
  name: 'words', label: 'Show my words as a list', button: 'My words',
  draw({ game }) {
    const key = game.side === null ? null : game.keys[game.side];
    if (!key) return html`<p>You have no key.</p>`;
    const list = (kind) => html`<div class="x-words ${kind}">${game.words.map((word, i) => key[i] === kind && !game.found[i] && wordSpan(word))}</div>`;
    return html`<p><b>For your clues:</b></p>${list('a')}<p><b>Killers. Your clue must not fit them:</b></p>${list('k')}`;
  },
}];
