import { hostPanel, guestPanel, offerFromUrl } from '../shared/pairing.js';
import { MODES, START_TILES, act, checkClue, newGame, viewFor } from './rules.js';
import { WORDS } from './words.js';
import { NAMES, drawBoard, icon } from './board.js';

const $ = (id) => document.getElementById(id);
const HOST = 'host';
const SAVE = 'landmarks-save';

const EFFECTS = {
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

function show(screen) {
  for (const id of ['lobby', 'join', 'game']) $(id).hidden = id !== screen;
}

// ---- Game screen, same for host and guests ----

let view = null; // { me, players, game }
let send = () => {}; // sends an action to the host

function renderTracker(game) {
  const pips = Array.from({ length: START_TILES }, (_, i) => {
    const pip = document.createElement('i');
    pip.className = i >= game.limit ? 'gone' : i < game.tiles ? 'full' : '';
    return pip;
  });
  const tiles = document.createElement('div');
  tiles.className = 'tiles';
  tiles.setAttribute('role', 'img');
  tiles.setAttribute('aria-label', `${game.tiles} tiles left, limit ${game.limit}`);
  const text = document.createElement('b');
  text.textContent = `${game.tiles} ${game.tiles === 1 ? 'tile' : 'tiles'}`;
  tiles.append(text, ...pips);
  const counts = ['treasure', 'curse', 'amulet', 'water', 'trap'].map((type) => {
    const item = document.createElement('span');
    item.className = `count ${game.found[type] ? 'some' : ''}`;
    item.title = NAMES[type];
    item.setAttribute('role', 'img');
    item.setAttribute('aria-label', `${NAMES[type]}: ${game.found[type]} of ${MODES[game.mode][type]}`);
    item.append(icon(type), `${game.found[type]}/${MODES[game.mode][type]}`);
    return item;
  });
  $('tracker').replaceChildren(tiles, ...counts);
}

function renderGame() {
  const { me, players, game } = view;
  const nameOf = (id) => players.find((p) => p.id === id)?.name ?? 'Someone';
  const isGuide = me === game.guide;
  const isOver = game.phase === 'over';
  const placing = game.phase === 'place';
  const myKey = game.marks[me];

  renderTracker(game);
  const markLabels = {};
  for (const [id, key] of Object.entries(game.marks)) (markLabels[key] ??= []).push(nameOf(id));
  drawBoard($('board'), game, {
    canPick: placing && !isGuide,
    myKey,
    markLabels,
    onPick: (key) => send({ t: 'mark', key }),
  });

  if (isOver) {
    $('news').textContent = game.result.won
      ? `${WINS[game.found.treasure]} Treasures: ${game.found.treasure} of ${MODES[game.mode].treasure}.`
      : LOSSES[game.result.reason];
  } else {
    $('news').textContent = game.last ? NEWS[game.last.type] : '';
  }
  $('news').className = isOver ? (game.result.won ? 'won' : 'lost') : (game.last?.type ?? '');

  const task = $('task');
  if (placing) {
    const word = document.createElement('strong');
    word.className = 'clue-word';
    word.textContent = game.clue;
    task.replaceChildren(word, isGuide
      ? 'The others are picking a space. Give no hints.'
      : myKey ? 'Do you all agree? Then explore.' : 'Which space fits? Tap it.');
  } else if (isOver) {
    task.textContent = 'The map is open now.';
  } else {
    task.textContent = isGuide
      ? 'You are the guide. Send a word that fits the words next to your target.'
      : `${nameOf(game.guide)} is thinking of a clue.`;
  }

  $('clue-form').hidden = !(isGuide && game.phase === 'clue');
  $('explore').hidden = !(placing && !isGuide);
  $('explore').disabled = !myKey;
  $('undo').hidden = !(placing && isGuide);
  $('again').hidden = !(isOver && me === HOST);
  $('crew').textContent = players
    .map((p) => `${p.name}${p.id === game.guide ? ' (guide)' : ''}${p.online ? '' : ' (offline)'}`)
    .join(' · ');
}

function setError(text) { $('error').textContent = text ?? ''; }

function update(next) {
  const before = view?.game;
  view = next;
  setError('');
  if (before?.phase !== 'clue' && next.game.phase === 'clue') $('clue').value = '';
  renderGame();
}

$('clue-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const word = $('clue').value.trim();
  const error = checkClue(view.game, word);
  setError(error);
  if (!error) send({ t: 'clue', word });
});
$('explore').addEventListener('click', () => send({ t: 'explore', key: view.game.marks[view.me] }));
$('undo').addEventListener('click', () => send({ t: 'undo' }));
$('show-rules').addEventListener('click', () => $('rules-dialog').showModal());

for (const box of document.querySelectorAll('.rules')) {
  box.append($('rules-text').content.cloneNode(true));
  box.querySelector('.legend').append(...Object.entries(EFFECTS).map(([type, text]) => {
    const item = document.createElement('li');
    const name = document.createElement('b');
    name.textContent = `${NAMES[type]}. `;
    const body = document.createElement('span');
    body.append(name, text);
    item.append(icon(type), body);
    return item;
  }));
}
$('rules-dialog').querySelector('details').open = true;

// Keep the screen on. A locked phone loses the connection.
async function keepAwake() {
  try { await navigator.wakeLock?.request('screen'); } catch { /* not allowed, fine */ }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') keepAwake();
});
document.addEventListener('click', keepAwake, { once: true });

const cleanName = (name) => (typeof name === 'string' ? name.trim().slice(0, 14) : '') || 'Player';

// ---- Host: owns the game and talks to all guests ----

function runHost() {
  const players = [{ id: HOST, name: localStorage.getItem('name') || 'Host', online: true }];
  const peers = new Map(); // player id -> peer
  let game = null;

  const save = () => localStorage.setItem(SAVE, JSON.stringify({
    game, players: players.map(({ id, name }) => ({ id, name })),
  }));

  function publish() {
    if (game) {
      save();
      for (const [id, peer] of peers) peer.send({ t: 'view', me: id, players, game: viewFor(game, id) });
      update({ me: HOST, players, game: viewFor(game, HOST) });
    } else {
      for (const peer of peers.values()) peer.send({ t: 'lobby', count: players.length });
      renderLobby();
    }
  }

  function handle(id, action) {
    if (!game) return;
    const error = act(game, id, action);
    if (!error) return publish();
    if (id === HOST) setError(error);
    else peers.get(id)?.send({ t: 'error', text: error });
  }

  function onPeer(peer) {
    let id = null;
    peer.onmessage = (msg) => {
      if (msg.t === 'hello' && !id) {
        if (typeof msg.id !== 'string' || msg.id === HOST || msg.id.length > 64) return;
        id = msg.id;
        const old = peers.get(id);
        peers.set(id, peer);
        old?.close(); // same player, new connection
        const known = players.find((p) => p.id === id);
        if (known) Object.assign(known, { name: cleanName(msg.name), online: true });
        else players.push({ id, name: cleanName(msg.name), online: true });
        publish();
      } else if (id && peers.get(id) === peer) {
        handle(id, msg);
      }
    };
    peer.onstate = (state) => {
      if (!id || peers.get(id) !== peer) return;
      const player = players.find((p) => p.id === id);
      player.online = state === 'online';
      if (state === 'closed') {
        peers.delete(id);
        if (!game) players.splice(players.indexOf(player), 1);
      }
      publish();
    };
  }

  const panel = hostPanel({ onPeer });

  function renderLobby() {
    $('players').replaceChildren(...players.map((p) =>
      Object.assign(document.createElement('li'), { textContent: p.id === HOST ? `${p.name} (you)` : p.name })));
    const chosen = $('guide').value;
    $('guide').replaceChildren(...players.map((p) => new Option(p.name, p.id)));
    if (players.some((p) => p.id === chosen)) $('guide').value = chosen;
    $('start').disabled = players.length < 2;
    $('start-hint').textContent = players.length < 2 ? 'You need at least one more player.' : '';
  }

  function openLobby() {
    game = null;
    for (const p of players.filter((p) => !p.online)) players.splice(players.indexOf(p), 1);
    $('lobby-pairing').append(panel.root);
    show('lobby');
    publish();
    panel.open();
  }

  function openGame() {
    panel.close();
    show('game');
    $('show-pairing').hidden = $('to-lobby').hidden = false;
    publish();
    scrollTo(0, 0);
  }

  function start(guide) {
    const lang = $('lang').value;
    game = newGame({ mode: $('mode').value, lang, guide, words: WORDS[lang] });
    $('resume').hidden = true;
    openGame();
  }

  send = (action) => handle(HOST, action);
  $('host-name').value = localStorage.getItem('name') ?? '';
  $('host-name').addEventListener('input', (e) => {
    localStorage.setItem('name', e.target.value.trim());
    players[0].name = e.target.value.trim() || 'Host';
    renderLobby();
  });
  $('lang').value = localStorage.getItem('lang') ?? (navigator.language.startsWith('de') ? 'de' : 'en');
  $('lang').addEventListener('change', (e) => localStorage.setItem('lang', e.target.value));
  $('setup').addEventListener('submit', (e) => {
    e.preventDefault();
    if (players.length >= 2) start($('guide').value);
  });
  $('again').addEventListener('click', () => {
    const online = players.filter((p) => p.online);
    if (online.length < 2) return setError('You need at least one more player.');
    // The next online player after the old guide.
    let i = players.findIndex((p) => p.id === game.guide);
    do i = (i + 1) % players.length; while (!players[i].online);
    start(players[i].id);
  });
  $('to-lobby').addEventListener('click', () => {
    if (game.phase !== 'over' && !confirm('End this game?')) return;
    localStorage.removeItem(SAVE);
    openLobby();
  });
  $('show-pairing').addEventListener('click', () => {
    $('game-pairing').append(panel.root);
    $('pairing-dialog').showModal();
    panel.open();
  });
  $('pairing-dialog').addEventListener('close', () => panel.close());

  // After a reload the host can go on. Guests scan the code again.
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(SAVE)); } catch { /* broken save */ }
  if (saved?.game && saved.game.phase !== 'over') {
    $('resume').hidden = false;
    $('resume').addEventListener('click', () => {
      for (const p of saved.players) {
        if (!players.some((known) => known.id === p.id)) players.push({ ...p, online: false });
      }
      game = saved.game;
      $('mode').value = game.mode;
      $('lang').value = game.lang;
      $('resume').hidden = true;
      openGame();
    });
  }
  openLobby();
}

// ---- Guest: shows what the host sends ----

function runGuest(offer) {
  const makeId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) => n.toString(36)).join('');
  const id = localStorage.getItem('player-id') ?? makeId();
  localStorage.setItem('player-id', id);

  const status = (text) => {
    show('join');
    $('join-form').hidden = $('join-pairing').hidden = true;
    $('join-status').hidden = false;
    $('join-status').textContent = text;
  };

  function onPeer(peer) {
    send = (action) => peer.send(action);
    peer.onmessage = (msg) => {
      if (msg.t === 'view') { show('game'); update(msg); }
      if (msg.t === 'lobby') { view = null; status(`You are in. Players: ${msg.count}. The host starts the game.`); }
      if (msg.t === 'error') setError(msg.text);
    };
    peer.onstate = (state) => {
      if (state === 'online') setError('');
      if (state === 'offline') setError('Connection is weak. Please wait.');
      if (state === 'closed') status('Connection lost. Scan the host’s code again to come back.');
    };
    peer.send({ t: 'hello', id, name: $('guest-name').value });
  }

  $('guest-name').value = localStorage.getItem('name') ?? '';
  $('join-form').addEventListener('submit', (e) => {
    e.preventDefault();
    localStorage.setItem('name', $('guest-name').value.trim());
    $('join-form').hidden = true;
    const panel = guestPanel({ offer, onPeer });
    $('join-pairing').append(panel.root);
    $('join-pairing').hidden = false;
    panel.open();
  });
  show('join');
}

// A new code in the same tab means a new link.
addEventListener('hashchange', () => location.reload());

const offer = offerFromUrl();
if (offer) runGuest(offer);
else runHost();
