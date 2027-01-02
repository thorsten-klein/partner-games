// One step of a person, for each game. This code runs inside of the page.
// It only looks at what is on the screen. It marks one thing to tap with
// `data-tap` and returns a short text, or it types something by itself.
// Returns null if there is nothing to do.
export function step(id) {
  const all = (query) => [...document.querySelectorAll(`#table ${query}`)];
  const open = (query) => all(query).filter((node) => !node.disabled && node.offsetParent !== null);
  const any = (list) => list[Math.floor(Math.random() * list.length)];
  const chance = (part) => Math.random() < part;
  const tap = (node, label) => {
    if (!node) return null;
    document.querySelectorAll('[data-tap]').forEach((other) => delete other.dataset.tap);
    node.dataset.tap = '';
    return label;
  };
  const type = (form, text) => { form.querySelector('input:not([type=hidden])').value = text; form.requestSubmit(); return 'type'; };
  // A made-up word, so it never clashes with a word on the table.
  const word = () => `Q${Array.from({ length: 6 }, () => String.fromCodePoint(97 + Math.floor(Math.random() * 26))).join('')}`;
  const fresh = (list) => list.filter((node) => !node.matches('.chosen'));
  const main = open('.primary');

  const games = {
    landmarks() {
      const form = document.querySelector('#clue-form');
      if (form) return type(form, word());
      const [give] = open('#give-clue');
      if (give) return tap(give, 'give a clue');
      const [explore] = open('#explore');
      if (explore) return tap(explore, 'explore');
      return document.querySelector('.my-mark') ? null : tap(any(all('.cell[role=button]')), 'space');
    },
    mind() {
      if (main.length) return tap(main[0], 'ready');
      const [card] = open('.mind-play');
      if (!card) return null;
      // People wait longer for a bigger gap.
      const value = Number.parseInt(card.lastChild.textContent, 10);
      const pile = Number.parseInt(document.querySelector('.mind-pile .top').textContent, 10) || 0;
      window.waits ??= {};
      window.waits[`${pile}-${value}`] ??= performance.now() + (value - pile) * 35;
      return performance.now() > window.waits[`${pile}-${value}`] ? tap(card, 'play') : null;
    },
    bombbusters() {
      const choice = open('.bb-choice');
      if (choice.length) return tap(any(choice), 'choose');
      const text = document.querySelector('#table').textContent;
      if (/Tap one of your blue|Tap the wire you give|You lie in this mission/.test(text)) return tap(any(open('.own .wire')), 'show');
      // Try the special buttons and the equipment now and then.
      const quiet = open('.sheet .quiet');
      if (quiet.length) {
        const wires = fresh(open('.wire:not(.picked)'));
        const more = open('.sheet .cta button:not(.quiet), .sheet .number:not(.chosen)');
        if (chance(0.4)) return tap(quiet[0], 'cancel');
        return tap(any(more.length ? more : wires) ?? quiet[0], 'try');
      }
      const gear = open('.gear.open');
      if (gear.length && chance(0.3)) return tap(any(gear), 'gear');
      if (main.length) return tap(main[0], 'cut');
      if (open('.wire.closed.picked').length) return null;
      return open('.wire.picked').length ? tap(any(open('.wire.closed')), 'wire')
        : tap(any(open('.wire.blue, .wire.yellow').filter((wire) => wire.dataset.set)), 'value');
    },
    hanabi() {
      const me = open('.seat.turn').find((seat) => seat.textContent.includes('Your turn'));
      if (!me) return null;
      const clues = open('.clue-row button');
      if (clues.length) return tap(any(clues), 'clue');
      const buttons = [...me.querySelectorAll('.cta button:not(:disabled)')];
      if (buttons.length) return tap(chance(0.35) ? buttons.at(-1) : buttons[0], 'card');
      const seats = open('header .mini');
      return seats.length && chance(0.5) ? tap(seats[0], 'open') : tap(any([...me.querySelectorAll('.card')]), 'pick');
    },
    sokleever() {
      const form = document.querySelector('#word-form');
      if (form) return type(form, word());
      const empty = open('.clue-list .empty');
      if (empty.length) return tap(any(empty), 'pair');
      if (main.length) return tap(main[0], 'next');
      const places = open('.clover .kcard.target.empty');
      return places.length ? tap(places[0], 'place') : tap(any(open('.tray .kcard')), 'card');
    },
    skyteam() {
      if (main.length) return tap(main[0], 'ready');
      const fields = open('.slot.target');
      const best = fields.filter((field) => /axis|engine|gear|flap/.test(field.getAttribute('aria-label')));
      if (fields.length) return tap(any(best.length ? best : fields), 'field');
      return tap(any(fresh(open('.die-button'))), 'die');
    },
    adventure() {
      const places = open('.ad-here, .target:not(.picked)');
      if (places.length) return tap(any(places), 'place');
      const dice = open('.own .die-button');
      return tap(main[0] ?? any(fresh(dice)), main[0] ? 'go on' : 'die');
    },
    bandido() {
      const taking = open('button.bd-card:not(.gone)');
      if (taking.length && !main.length) return tap(any(chance(0.2) ? open('button.bd-card') : taking), 'take');
      const turn = open('.own .cta button:not(.primary)').find((button) => /Turn it/.test(button.textContent));
      if (main.length) return tap(turn && chance(0.4) ? turn : main[0], 'place');
      const exits = open('.bd-exit.can');
      return tap(any(exits.length ? exits : fresh(open('.bd-hand'))), exits.length ? 'exit' : 'card');
    },
    bandida() { return games.bandido(); },
    duet() {
      const [form] = open('form');
      if (form) return type(form, word());
      return tap(main[0] ?? any(open('.word-card')), 'guess');
    },
    justone() {
      const cards = open('.card');
      if (cards.length) return tap(any(cards), 'number');
      const [form] = open('form');
      // Some write the same clue. But nobody writes the same one twice.
      const second = form?.querySelector('input').placeholder.startsWith('Clue 2');
      if (form) return type(form, !second && chance(0.3) ? 'Same' : word());
      const right = open('.cta button').find((button) => button.textContent.includes('Count'));
      return right && chance(0.5) ? tap(right, 'accept') : tap(main[0], 'next');
    },
    crew() {
      const talk = open('.answer-button, .choose-button');
      if (talk.length) return tap(any(talk), 'talk');
      if (main.length) return tap(main[0], 'keep');
      const tasks = open('button.task');
      return tasks.length ? tap(any(tasks), 'task') : tap(any(open('.mine .hand .card, .robot .card')), 'card');
    },
    deepsea() { return games.crew(); },
    gang() {
      if (main.length) return tap(main[0], 'done');
      if (!document.querySelector('.mine .chip-button')) return tap(any(open('.pool .chip-button')), 'chip');
      // Two players also give a chip to the secret hand: the one that is left.
      const secret = document.querySelector('.secret-hand');
      const left = document.querySelector('.pool .chip-button')?.textContent;
      return secret && !secret.querySelector('.has') ? tap(open('.secret-hand .chip-button').find((button) => button.textContent === left), 'chip') : null;
    },
    thegame() {
      if (!open('.my-turn').length) return null;
      const piles = open('.target');
      if (piles.length) return tap(any(piles), 'pile');
      return main.length && chance(0.5) ? tap(main[0], 'end') : tap(any(fresh(open('.sheet .card'))), 'card');
    },
    ultraviolet() {
      if (open('.uv-pad').length) return open('.uv-pad.used').length ? tap(open('[data-uv=done]')[0], 'done') : 'draw';
      if (main.length) return tap(main[0], 'next');
      const row = open('.uv-parts > div').find((group) => !group.querySelector('.chosen'));
      return row ? tap(any([...row.children].filter((node) => !node.disabled)), 'part') : null;
    },
    darkcards() { return tap(main[0] ?? any(fresh(open('.answer'))), 'answer'); },
    dixit() {
      if (document.querySelector('#table.waits')) return null; // the last tap still waits
      const [form] = open('form');
      const pictures = fresh(open('.dream-card'));
      if (form && open('.dream-card.chosen').length) { form.querySelector('[name=clue]').value = word(); return tap(main[0], 'tell'); }
      return !form && main.length ? tap(main[0], 'ok') : tap(any(pictures), 'picture');
    },
    mysterium() {
      if (document.querySelector('#table.waits')) return null; // the last tap still waits
      const next = document.querySelector('dialog.night-result .primary') ?? main.find((button) => /Next hour|Go on/.test(button.textContent));
      if (next) return tap(next, 'next');
      if (open('.dreams .dream-card').length) {
        const last = document.querySelector('.mini.primary'); // the last vision needs three pictures
        if (!last && !document.querySelector('.cta .primary')) return null;
        const enough = document.querySelectorAll('.dream-card.chosen').length >= (last ? 3 : 1);
        return enough ? tap(any(main), 'send') : tap(any(fresh(open('.dream-card'))), 'picture');
      }
      return tap(any(main) ?? any(fresh(open('.seat.turn .my-row button'))), 'guess');
    },
    kompromat() {
      const missions = open('.kp-mission.target');
      if (missions.length) return tap(any(missions), 'mission');
      const buttons = [...open('.cta .primary'), ...open('.cta button')];
      const stop = buttons.find((button) => button.textContent.includes('Stop'));
      return tap(stop && chance(0.4) ? stop : buttons[0], 'go');
    },
    targi() {
      if (!open('.my-turn').length && !/Raid/.test(document.querySelector('.own .sheet')?.textContent ?? '')) return null;
      const work = (list) => list.filter((button) => !button.textContent.includes('End my turn'));
      const buttons = work(open('.own .sheet .cta button'));
      if (buttons.length) return tap(any(work(main).length ? work(main) : buttons), 'do');
      const cells = fresh(open('.ta-cell.target'));
      return cells.length ? tap(any(cells), 'cell') : tap(open('.own .sheet .cta button')[0], 'end');
    },
    paleo() {
      const people = open('.own .pa-person.target');
      if (people.length) return tap(any(people), 'person');
      if (open('.pa-backs').length) return tap(any(open('.pa-back')), 'back');
      const lines = open('.own .sheet button.pa-option');
      const yes = open('.pa-vote .primary');
      if (yes.length) return tap(yes[0], 'accept');
      const buttons = open('.own .sheet .cta button').filter((button) => !/Pick again|Stop helping|Yes, sleep|Take it back|Decline/.test(button.textContent));
      return lines.length && (chance(0.85) || !buttons.length) ? tap(any(lines), 'line') : tap(any(buttons), 'button');
    },
    belratti() {
      if (!open('.my-turn').length) return tap(main.find((button) => /Next|result/.test(button.textContent)), 'next');
      const themes = open('.be-to');
      if (themes.length) return tap(any(themes), 'place');
      if (main.length) return tap(any(main), 'ok');
      const hand = fresh(open('.be-hand .be-card'));
      if (hand.length) return tap(any(hand), 'card');
      const need = Number(/of (\d)/.exec(document.querySelector('.my-turn .primary')?.textContent ?? '')?.[1]);
      const taken = document.querySelectorAll('.be-picture:not(.out)').length;
      return taken < need ? tap(any(all('.be-picture.out')).querySelector('.be-choose button'), 'take')
        : tap(document.querySelector('.be-picture:not(.out) .tnull'), 'leave out');
    },
  };
  games.tippitoppi = games.thegame;
  return games[id]();
}
