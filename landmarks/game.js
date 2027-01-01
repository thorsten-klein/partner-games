// Landmarks: options and screen. The shell in main.js uses the exports.
import { tr, translatePage } from '../shared/lang.js';
import { chooseDecider } from '../shared/decider.js';
import { HOST } from '../shared/agree.js';
import { holder } from '../shared/roles.js';
import { html, plain } from '../shared/screen.js';
import { el, modal } from '../shared/ui.js';
import { LANGUAGES, WORDS, homeLanguage } from '../shared/words.js';
import { MODES, START_TILES, checkClue, guessers, missing, newGame } from './rules.js';
import { NAMES, drawBoard, icon } from './board.js';

export { act, viewFor } from './rules.js';
export const isOver = (game) => game.phase === 'over';
export const tag = (game, id) => (id === game.guide ? 'Guide' : '');
export const decided = (game, id) => (game.phase === 'place' && guessers(game).includes(id) ? Boolean(game.marks[id]) : null);

export const notes = (game) => (isOver(game) ? null : 'text');
export const story = (game) => game.last && { id: game.last.key, word: game.words[game.last.key], type: game.last.type };
export const tell = ({ word, type }) => html`<b>${plain(word)}</b> ${NAMES[type]}`;

export const options = [
  { name: 'mode', label: 'Map', choices: [['standard', 'Standard'], ['hard', 'Hard']] },
  { name: 'lang', label: 'Start words', choices: LANGUAGES, preset: homeLanguage },
];

export const roles = (options, count) => [
  { id: 'guide', name: 'Guide', text: 'Sees the secret map and gives the clues.', picture: './landmarks/art/role-guide.webp', max: 1, min: 1 },
  { id: 'explorer', name: 'Explorer', text: 'Guesses together where the word belongs.', picture: './landmarks/art/role-explorer.webp', max: count - 1 },
];
export const create = ({ options: { roles: picks, mode, lang }, players }) =>
  newGame({ players, guide: holder(picks, 'guide'), mode, lang, words: WORDS[lang] });

// Same settings. The next online player is the guide.
export function nextOptions(game, before, players) {
  let i = players.findIndex((p) => p.id === game.guide);
  for (let tries = players.length; tries > 0; tries--) {
    i = (i + 1) % players.length;
    if (players[i].online) break;
  }
  return { ...before, roles: { [players[i].id]: 'guide' } };
}
export const nextLabel = () => 'Next guide';

// The game goes on if someone leaves. A new guide takes over if needed.
export function removePlayer(game, id, players) {
  delete game.marks[id];
  if (game.decider === id) game.decider = null;
  game.players = (game.players ?? []).filter((p) => p !== id);
  if (game.guide === id) game.guide = (players.find((p) => p.online) ?? players[0]).id;
  return true;
}

export const EFFECTS = {
  treasure: 'Bring it to the exit.',
  water: 'Refill your tiles up to the water limit.',
  trap: 'Lose one tile. The water limit drops by one.',
  curse: 'Find the amulet before you leave. A second curse ends the game.',
  amulet: 'It cures one curse, found before or after it.',
  exit: 'Leave the island. The game ends.',
};
const NEWS = {
  treasure: 'A treasure!',
  water: 'Water! Your tiles are full again.',
  trap: 'A trap! You lose a tile and the water limit drops.',
  curse: 'A curse! You need the amulet to leave.',
  amulet: 'The amulet! It cures one curse.',
  exit: 'The exit!',
  empty: 'Nothing here. Keep going.',
};
const LOSSES = {
  curses: 'You lose. The second curse got you.',
  cursed: 'You lose. You left the island with a curse.',
  'empty-handed': 'You lose. You left without a treasure.',
  thirst: 'You lose. You ran out of tiles.',
};
const WINS = ['', 'You made it out. Just about a win.', 'You win. A solid trip.',
  'You win. Impressive work!', 'You win. A legendary trip!'];

const legend = Object.entries(EFFECTS)
  .map(([type, text]) => `<li>${icon(type).outerHTML}<span><b>${NAMES[type]}.</b> ${text}</span></li>`)
  .join('');

export { extras } from './extras.js';
export const risky = ['explore']; // moves that cannot be changed later
export const waits = (game, id) => game.phase === 'clue' && id === game.guide;

export const rules = `
  <p>Get at least one treasure. Then leave by the exit before your tiles run out.</p>
  <ol>
    <li>The guide sees the map. The guide sends a clue of one word. Each clue uses one tile.</li>
    <li>The clue should fit the words next to the target space.</li>
    <li>The others talk and pick a space next to a word. All must pick the same one. The clue becomes a new word there.</li>
    <li>The space shows what it hides.</li>
  </ol>
  <ul class="legend">${legend}</ul>
  <p>The guide must not give other hints. No rhymes, no directions, no letter counts. The guide must not say which space was meant.</p>`;

const SCREEN = `
  <section id="tracker" aria-label="Progress"></section>
  <ol id="steps" class="steps" aria-label="Steps of a round"><li>Clue</li><li>Pick a space</li><li>Explore</li></ol>
  <div class="board-box"><svg id="board" aria-label="Island"></svg></div>
  <section id="panel" class="sheet">
    <p id="goal" class="hint"></p>
    <p id="news" role="status"></p>
    <p id="task"></p>
    <div class="cta">
      <button id="give-clue" class="primary" type="button" hidden>Give a clue</button>
      <button id="decider" type="button" hidden>Who decides?</button>
      <button id="undo" type="button" hidden>Take clue back</button>
      <button id="explore" class="primary" type="button" hidden>Explore here</button>
    </div>
  </section>`;

function pipClass(i, game) {
  if (i >= game.limit) return 'gone';
  if (i < game.tiles) return 'full';
  return '';
}

function stepIndex(game, open) {
  if (game.phase === 'clue') return 0;
  if (open.length || !Object.keys(game.marks).length) return 1;
  return 2;
}

function stepClass(i, step) {
  if (i === step) return 'now';
  if (i < step) return 'past';
  return '';
}

function goalText(game) {
  if (game.found.curse > game.found.amulet) return 'Goal: the amulet, then the exit.';
  if (game.found.treasure) return 'Goal: the exit, or one more treasure.';
  return 'Goal: a treasure, then the exit.';
}

function newsClass(isOver, game) {
  if (isOver) {
    if (game.result.won) return 'won';
    return 'lost';
  }
  return game.last?.type ?? '';
}

function guideText(isGuide, myKey, game, open, nameOf) {
  if (isGuide) return 'The others pick a space. Stay quiet!';
  if (myKey) {
    if (game.decider) {
      if (open.length) return `${nameOf(game.decider)} decides.`;
      return 'Your pick counts. Explore!';
    }
    if (open.length) return `Not here yet: ${open.map(nameOf).join(', ')}.`;
    return 'All agree. Explore!';
  }
  return 'Which space fits? Tap it.';
}

// Who marked which cell: cell -> players
function marksByCell(game) {
  const marks = {};
  for (const [id, key] of Object.entries(game.marks)) {
    marks[key] ??= [];
    marks[key].push(id);
  }
  return marks;
}

function newsText(game) {
  if (game.phase !== 'over') return game.last ? NEWS[game.last.type] : '';
  const { treasure } = game.found;
  return game.result.won ? `${WINS[treasure]} Treasures: ${treasure} of ${MODES[game.mode].treasure}.` : LOSSES[game.result.reason];
}

export function mount(root, { send }) {
  root.innerHTML = translatePage(SCREEN);
  const $ = (id) => root.querySelector(`#${id}`);
  let view = null; // { me, players, game }

  function renderTracker(game) {
    const pips = Array.from({ length: START_TILES }, (_, i) => {
      const pip = document.createElement('i');
      pip.className = pipClass(i, game);
      return pip;
    });
    const tiles = document.createElement('div');
    tiles.className = 'tiles';
    tiles.setAttribute('role', 'img');
    tiles.setAttribute('aria-label', tr(`${game.tiles} tiles left, limit ${game.limit}`));
    const text = document.createElement('b');
    text.textContent = tr(`${game.tiles} ${game.tiles === 1 ? 'tile' : 'tiles'}`);
    tiles.append(text, ...pips);
    const counts = ['treasure', 'curse', 'amulet', 'water', 'trap'].map((type) => {
      const item = document.createElement('span');
      item.className = `count ${game.found[type] ? 'some' : ''}`;
      item.title = tr(NAMES[type]);
      item.setAttribute('role', 'img');
      item.setAttribute('aria-label', tr(`${NAMES[type]}: ${game.found[type]} of ${MODES[game.mode][type]}`));
      item.append(icon(type), `${game.found[type]}/${MODES[game.mode][type]}`);
      return item;
    });
    $('tracker').replaceChildren(tiles, ...counts);
  }

  function drawTask(game, { isGuide, myKey, open, nameOf }) {
    const task = $('task');
    if (game.phase === 'place') {
      const word = document.createElement('strong');
      word.className = 'clue-word';
      word.textContent = game.clue;
      task.replaceChildren(word, tr(guideText(isGuide, myKey, game, open, nameOf)));
    } else if (game.phase === 'over') task.textContent = tr('The map is open now.');
    else task.textContent = tr(isGuide ? 'Send a word that fits the words next to your target.' : `${nameOf(game.guide)} is thinking of a clue.`);
  }

  function drawButtons(game, { isGuide, placing, myKey, open, isHost }) {
    const all = guessers(game).length;
    $('give-clue').hidden = !(isGuide && game.phase === 'clue');
    $('explore').hidden = !(placing && !isGuide);
    $('explore').disabled = !myKey || open.length > 0;
    $('explore').textContent = tr(open.length && !game.decider ? `${all - open.length} of ${all} agree` : 'Explore here');
    $('decider').hidden = !(placing && isHost && all > 1);
    $('undo').hidden = !(placing && isGuide);
  }

  function render(isNew) {
    const { me, players, game } = view;
    const nameOf = (id) => players.find((p) => p.id === id)?.name ?? 'Someone';
    const isGuide = me === game.guide;
    const isOver = game.phase === 'over';
    const placing = game.phase === 'place';
    const myKey = game.marks[me];
    const open = placing && myKey ? missing(game, myKey) : [];

    renderTracker(game);
    $('steps').hidden = isOver;
    const step = stepIndex(game, open);
    [...$('steps').children].forEach((node, i) => { node.className = stepClass(i, step); });
    $('goal').hidden = isOver;
    $('goal').textContent = tr(goalText(game));
    drawBoard($('board'), game, {
      players,
      canPick: placing && !isGuide,
      myKey,
      marks: marksByCell(game),
      isNew,
      onPick: (key) => send({ t: 'mark', key }),
    });

    $('news').textContent = tr(newsText(game));
    $('news').className = newsClass(isOver, game);
    drawTask(game, { isGuide, myKey, open, nameOf });
    drawButtons(game, { isGuide, placing, myKey, open, isHost: me === HOST });
  }

  const showError = (text) => void modal({ title: 'Not possible', body: text });

  // The guide types in a window. So the keyboard of a phone never moves or shrinks the map.
  let draft = ''; // stays when the guide closes the window to look at the map again
  const closeClue = () => document.querySelector('dialog.clue-modal')?.close();
  function askClue() {
    const input = el('input', { id: 'clue', value: draft, placeholder: tr('One word'), maxLength: 20, autocomplete: 'off', autocapitalize: 'words', enterKeyHint: 'send' });
    input.setAttribute('aria-label', tr('Your clue'));
    const problem = el('p', { id: 'clue-problem', className: 'bad' });
    problem.setAttribute('role', 'alert');
    const form = el('form', { id: 'clue-form', className: 'send' }, input, el('button', { className: 'primary', textContent: 'Send' }));
    input.addEventListener('input', () => { draft = input.value; problem.textContent = ''; });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const word = input.value.trim();
      const wrong = checkClue(view.game, word);
      if (wrong) {
        problem.textContent = tr(wrong);
        input.focus();
        return;
      }
      closeClue();
      send({ t: 'clue', word });
    });
    void modal({ title: 'Your clue', body: el('div', {}, form, problem), actions: [], className: 'clue-modal' });
    input.focus();
  }
  $('give-clue').addEventListener('click', askClue);
  $('explore').addEventListener('click', () => send({ t: 'explore', key: view.game.marks[view.me] }));
  $('decider').addEventListener('click', async () => {
    const id = await chooseDecider(view.players, guessers(view.game), view.game.decider);
    if (id !== undefined) send({ t: 'decider', id });
  });
  $('undo').addEventListener('click', () => send({ t: 'undo' }));

  return {
    error: showError,
    update(next) {
      const before = view?.game;
      view = next;
      if (next.game.phase !== 'clue') {
        draft = '';
        closeClue();
      }
      render(Boolean(before) && before.last?.key !== next.game.last?.key);
    },
    unmount: closeClue,
  };
}
