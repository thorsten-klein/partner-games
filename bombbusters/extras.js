// Extra help: how many blue wires of each number are hidden from you.
import { html } from '../shared/screen.js';

function numberRow(r) {
  return html`<tr class="${r.cut === 4 ? 'gone' : ''}"><th>${r.n}</th><td>${r.cut}</td><td>${r.own}</td><td>${r.shown}</td><td><b>${r.left}</b></td></tr>`;
}

export const extras = [{
  name: 'rest', label: 'Show remaining wires', button: 'Open wires', title: 'Wires you do not see',
  draw({ me, game }) {
    const wires = game.stands.flatMap((s) => s.wires.map((w) => ({ ...w, own: s.owner === me })));
    const rows = Array.from({ length: game.blue }, (_, i) => i + 1).map((n) => {
      const own = wires.filter((w) => w.own && !w.cut && w.value === n).length;
      const shown = wires.filter((w) => !w.own && !w.cut && (w.info === n || w.known === n)).length;
      return { n, cut: game.cut[n] ?? 0, own, shown, left: Math.max(0, 4 - (game.cut[n] ?? 0) - own - shown) };
    });
    return html`<p>There are four blue wires of each number.</p>
      <table class="x-table"><tr><th>Number</th><th>Cut</th><th>Yours</th><th>Shown</th><th>Hidden</th></tr>${rows.map((r) =>
    numberRow(r))}</table>`;
  },
}];
