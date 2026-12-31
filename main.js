// Connects players, lets the host choose a game, and runs it.
// It stays one page, because leaving a page cuts the connections.
import { hostPanel, guestPanel, offerFromUrl } from './shared/pairing.js';
import { Lifeline } from './shared/lifeline.js';
import { joinRoom, roomFromUrl } from './shared/room.js';
import { choice, badge, closeModals, el, iconSvg, modal, toast } from './shared/ui.js';
import { dropGame, keepGame, listGames, matchSeats, packGame, resultText, sendFile, swapIds, unpackGame } from './shared/saves.js';
import { GAMES, playersText } from './games.js';

const $ = (id) => document.getElementById(id);
const HOST = 'host';
const HOST_SESSION = 'host-session';
const GUEST_SESSION = 'guest-session';
const MAX_AGE = 12 * 60 * 60 * 1000; // an old session is not opened again

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

const cleanName = (name) => (typeof name === 'string' ? name.trim().slice(0, 14) : '') || 'Player';

function readSession(key) {
  try {
    const session = JSON.parse(localStorage.getItem(key));
    return session && Date.now() - session.time < MAX_AGE ? session : null;
  } catch { return null; }
}
const writeSession = (key, data) =>
  localStorage.setItem(key, JSON.stringify({ time: Date.now(), ...data }));

// ---- Topbar, footer and settings ----

const SCREENS = ['lobby', 'menu', 'setup', 'join', 'game'];
let app = null; // the host or guest part: { goBack, rename, showPlayers }
let help = null; // rules text for the help button

function show(screen, { info = null, back = true } = {}) {
  const changed = $(screen).hidden;
  for (const id of SCREENS) $(id).hidden = id !== screen;
  $('back').hidden = !back;
  $('brand-logo').src = info?.logo ?? 'logo.svg';
  $('brand-name').textContent = info?.name ?? 'Partner Games';
  $('help').hidden = !help;
  if (changed) scrollTo(0, 0);
}

function showCrew(players, tag = () => '') {
  $('crew').replaceChildren(...players.map((p) => el('span', { className: p.online ? 'chip' : 'chip away' },
    badge(players, p),
    el('span', { textContent: `${p.name}${p.gone ? ' (free place)' : p.online ? '' : ' (offline)'}` }),
    ...(tag(p.id) ? [el('small', { textContent: tag(p.id) })] : []))));
}

const showRules = () => modal({
  title: `How to play ${help.name}`,
  body: el('div', { className: 'rules', innerHTML: help.rules }),
  actions: [{ label: 'Got it', value: true, primary: true }],
});

let wakeLock = null;
async function keepAwake() {
  // A locked phone loses the connection.
  const wanted = localStorage.getItem('awake') !== 'no';
  try {
    if (!wanted) { await wakeLock?.release(); wakeLock = null; }
    else if (document.visibilityState === 'visible') wakeLock = await navigator.wakeLock?.request('screen');
  } catch { /* not allowed, fine */ }
}
document.addEventListener('visibilitychange', keepAwake);
document.addEventListener('click', keepAwake, { once: true });

async function showSettings() {
  const name = el('input', { value: localStorage.getItem('name') ?? '', maxLength: 14, autocomplete: 'off' });
  const look = choice('look', [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']],
    localStorage.getItem('look') || 'auto');
  look.addEventListener('change', () => {
    localStorage.setItem('look', look.querySelector(':checked').value);
    window.applyLook();
  });
  const awake = el('input', { type: 'checkbox', checked: localStorage.getItem('awake') !== 'no' });
  awake.addEventListener('change', () => {
    localStorage.setItem('awake', awake.checked ? 'yes' : 'no');
    keepAwake();
  });
  await modal({
    title: 'Settings',
    body: el('div', {},
      el('label', { className: 'field' }, 'Your name', name),
      el('div', { className: 'field' }, el('span', { textContent: 'Look' }), look),
      el('label', { className: 'switch' }, el('span', { textContent: 'Keep the screen on' }), awake)),
    actions: [{ label: 'Done', value: true, primary: true }],
  });
  if (name.value.trim()) app?.rename(name.value.trim());
}

const inFull = () => document.fullscreenElement ?? document.webkitFullscreenElement;
function toggleFull() {
  const page = document.documentElement;
  if (inFull()) (document.exitFullscreen ?? document.webkitExitFullscreen).call(document);
  else (page.requestFullscreen ?? page.webkitRequestFullscreen).call(page);
}
function drawFull() {
  $('fullscreen').innerHTML = iconSvg(inFull() ? 'small' : 'full');
}

$('back').innerHTML = iconSvg('back');
$('show-players').innerHTML = iconSvg('players');
$('help').innerHTML = iconSvg('help');
$('settings').innerHTML = iconSvg('settings');
drawFull();
$('fullscreen').hidden = !(document.fullscreenEnabled ?? document.webkitFullscreenEnabled);
$('back').addEventListener('click', () => app?.goBack());
$('show-players').addEventListener('click', () => app?.showPlayers());
$('help').addEventListener('click', showRules);
$('settings').addEventListener('click', showSettings);
$('fullscreen').addEventListener('click', toggleFull);
document.addEventListener('fullscreenchange', drawFull);
document.addEventListener('webkitfullscreenchange', drawFull);
$('all-games').addEventListener('click', () => modal({
  title: `${GAMES.length} games`,
  body: el('ul', { className: 'covers' }, ...GAMES.map((info) => el('li', {},
    el('img', { src: info.logo, alt: '' }), el('b', { textContent: info.name }),
    el('span', { textContent: info.text }), el('small', { textContent: playersText(info) })))),
  actions: [],
  className: 'wide-modal',
}));
$('about').addEventListener('click', () => modal({
  title: 'About Partner Games',
  body: el('div', { innerHTML: `
    <p>Games to play together in one room. The devices talk directly to each other. No game server, no account.</p>
    <p>These are free fan versions with our own look and words. If you like a game, buy the real one.</p>
    <p>Font: Bricolage Grotesque (OFL). QR codes: jsQR and qrcode-generator.</p>` }),
}));

// The back button of the browser must not leave the page.
// It does the same as the back button in the topbar.
const startHash = location.hash;
history.pushState(null, '');
addEventListener('popstate', () => {
  if (location.hash !== startHash) return; // a new link, see below
  if ($('back').hidden) return history.back();
  history.pushState(null, '');
  if (document.querySelector('dialog.modal')) closeModals();
  else app?.goBack();
});
addEventListener('hashchange', () => location.reload());
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });

// ---- Loading and showing a game, same for host and guests ----

const loaded = new Map(); // game id -> promise of its module

function loadGame(id) {
  if (!loaded.has(id)) {
    const info = GAMES.find((g) => g.id === id);
    if (!info) return Promise.reject(new Error('Unknown game'));
    const promise = import(info.module);
    promise.catch(() => loaded.delete(id)); // so it can try again
    loaded.set(id, promise);
  }
  return loaded.get(id);
}

let table = null; // { gameId, ui }
let latest = null; // newest view; older ones are skipped

async function showView(view, send) {
  latest = view;
  const module = await loadGame(view.gameId);
  if (latest !== view) return;
  const info = GAMES.find((g) => g.id === view.gameId);
  if (table?.gameId !== view.gameId) {
    table?.ui.unmount?.();
    $('table').className = view.gameId;
    $('table').replaceChildren();
    table = { gameId: view.gameId, ui: module.mount($('table'), { send }) };
  }
  help = { name: info.name, rules: module.rules };
  show('game', { info });
  showCrew(view.players, (id) => module.tag?.(view.game, id));
  table.ui.update(view);
}

function closeView() {
  latest = null;
  table?.ui.unmount?.();
  table = null;
  help = null;
  $('table').replaceChildren();
}

// ---- Host: owns the game and talks to all guests ----

function runHost() {
  const saved = readSession(HOST_SESSION);
  const players = (saved?.players ?? [{ id: HOST }]).map(({ id, name, gone }) =>
    ({ id, gone, name: id === HOST ? localStorage.getItem('name') || 'Host' : name, online: id === HOST }));
  const lines = new Map(); // player id -> Lifeline
  const keys = new Map(Object.entries(saved?.keys ?? {})); // player id -> secret, so nobody takes the place of another
  let stage = 'lobby'; // lobby -> menu -> setup -> game
  let gameId = saved?.gameId ?? null;
  let options = saved?.options ?? {};
  let playId = saved?.playId ?? null; // name of this game in the history
  let game = null; // state of the running game
  let module = null; // code of the chosen game

  const infoOf = (id) => GAMES.find((g) => g.id === id);
  const online = () => players.filter((p) => p.online);

  function save() {
    const tickets = Object.fromEntries([...lines].map(([id, line]) => [id, line.tickets]));
    writeSession(HOST_SESSION, { stage, gameId, options, playId, game, players, tickets, keys: Object.fromEntries(keys), room: panel.room() });
  }

  function saveHistory() {
    const over = module.isOver(game);
    const inGame = players.filter((p) => module.plays?.(game, p.id) !== false);
    keepGame({
      id: playId, gameId, options, game, over, result: resultText(game, over), players: inGame.map(({ id, name }) => ({ id, name })),
    });
  }

  // Sends everyone what they may see, and draws the own screen.
  function publish() {
    save();
    drawPlayers();
    $('show-players').hidden = stage === 'lobby';
    if (stage === 'game') {
      saveHistory();
      const viewOf = (id) => ({
        t: 'view', gameId, me: id, players, game: module.viewFor(game, id), over: module.isOver(game),
      });
      for (const [id, line] of lines) line.send(viewOf(id));
      showView(viewOf(HOST), (action) => handle(HOST, action));
      drawAfter();
      return;
    }
    const next = stage === 'setup' ? infoOf(gameId).name : null;
    for (const line of lines.values()) line.send({ t: 'wait', players, stage, next });
    showCrew(players);
    if (stage === 'lobby') drawLobby();
    if (stage === 'menu') drawMenu();
    if (stage === 'setup') drawSetup();
  }

  function handle(id, action) {
    if (stage !== 'game' || typeof action?.t !== 'string') return;
    const error = module.act(game, id, action);
    if (!error) return publish();
    if (id === HOST) table?.ui.error(error);
    else lines.get(id)?.send({ t: 'error', text: error });
  }

  // ---- Players ----

  function connect(id, line) {
    const player = players.find((p) => p.id === id);
    lines.set(id, line);
    line.onsave = save;
    line.onstate = (state) => { player.online = state; publish(); };
    line.onmessage = (msg) => {
      if (msg.t === 'hello') { player.name = cleanName(msg.name); publish(); }
      else if (msg.t === 'leave') removePlayer(id);
      else handle(id, msg);
    };
  }

  function onPeer(peer) {
    peer.onmessage = (msg) => {
      const { id } = msg;
      if (msg.t !== 'hello' || typeof id !== 'string' || id === HOST || !id || id.length > 64) return;
      if (keys.has(id) && keys.get(id) !== msg.key) return peer.close();
      if (typeof msg.key === 'string') keys.set(id, msg.key.slice(0, 64));
      if (!players.some((p) => p.id === id)) {
        const free = stage === 'game' && players.find((p) => p.gone);
        if (free) takeOver(free, { id, name: cleanName(msg.name) });
        else players.push({ id, name: cleanName(msg.name) });
      }
      Object.assign(players.find((p) => p.id === id), { name: cleanName(msg.name), online: true, gone: false });
      lines.get(id)?.end(); // same player, new connection
      const line = new Lifeline();
      connect(id, line);
      line.attach(peer);
    };
  }

  async function askRemove(player) {
    const yes = await modal({
      title: `Remove ${player.name}?`,
      body: 'They can come back if they scan your code again.',
      actions: [{ label: 'Keep', value: false }, { label: 'Remove', value: true, danger: true }],
    });
    if (yes) removePlayer(player.id);
  }

  // Another player gets the place, with all cards and points.
  function takeOver(place, player) {
    const map = { [place.id]: player.id };
    game = swapIds(game, map);
    options = swapIds(options, map);
    const old = players.findIndex((p) => p.id === player.id);
    if (old >= 0) players.splice(old, 1); // they watched until now
    Object.assign(place, { online: true, ...player, gone: false });
    toast(`${player.name} takes over.`);
  }

  function cutLine(id) {
    lines.get(id)?.send({ t: 'removed' });
    lines.get(id)?.end();
    lines.delete(id);
  }

  async function removePlayer(id) {
    const player = players.find((p) => p.id === id);
    if (!player) return;
    cutLine(id);
    const plays = stage === 'game' && !module.isOver(game) && module.plays?.(game, id) !== false;
    if (!plays) {
      players.splice(players.indexOf(player), 1);
      return publish();
    }
    // First the place stays free. Then the host decides.
    Object.assign(player, { gone: true, online: false });
    publish();
    const before = game;
    const others = players.filter((p) => p !== player && p.online && module.plays?.(game, p.id) === false);
    const enough = players.filter((p) => !p.gone).length >= infoOf(gameId).min;
    const canGoOn = enough && module.removePlayer?.(structuredClone(game), id, players.filter((p) => p !== player));
    closeModals();
    const answer = await modal({
      title: `${player.name} left`,
      body: 'The place can stay free. The next person who joins takes it over, with all cards.',
      actions: [
        { label: 'End game', value: 'end', danger: true },
        ...(canGoOn ? [{ label: `Go on without ${player.name}`, value: 'without' }] : []),
        ...others.map((p) => ({ label: `${p.name} takes over`, value: p })),
        { label: 'Find a new player', value: 'wait', primary: true },
      ],
    });
    // Someone may have joined, or the game may be another one now.
    if (stage !== 'game' || !player.gone || !before) return;
    if (answer === 'end') return openMenu();
    if (answer === 'without') {
      players.splice(players.indexOf(player), 1);
      module.removePlayer(game, id, players);
    } else if (answer?.id) takeOver(player, { id: answer.id, name: answer.name });
    else if (answer === 'wait') return showPlayers();
    publish();
  }

  const panel = hostPanel({ onPeer, room: saved?.room });

  function drawPlayers() {
    for (const list of document.querySelectorAll('.player-list')) {
      list.replaceChildren(...players.map((p) => {
        const item = el('li', { className: p.online ? '' : 'away' }, badge(players, p),
          el('span', { textContent: `${p.name}${p.id === HOST ? ' (you)' : ''}` }),
          el('small', { textContent: p.gone ? 'Left, free place' : p.online ? '' : 'Reconnecting…' }));
        if (p.id !== HOST && !p.gone) {
          const remove = el('button', { type: 'button', className: 'icon-button', innerHTML: iconSvg('close') });
          remove.setAttribute('aria-label', `Remove ${p.name}`);
          remove.addEventListener('click', () => askRemove(p));
          item.append(remove);
        }
        return item;
      }));
    }
  }

  async function showPlayers() {
    const list = el('ul', { className: 'player-list' });
    const box = el('div', {}, list, el('h3', { textContent: 'Add a player' }), panel.root);
    const closed = modal({ title: 'Players', body: box, actions: [] });
    drawPlayers();
    panel.open();
    await closed;
    if (stage !== 'lobby') panel.close();
  }

  // ---- Screens ----

  function drawLobby() {
    const missing = online().length < 2;
    $('to-menu').disabled = missing;
    $('to-menu').textContent = 'Choose a game';
    $('lobby-hint').textContent = missing ? 'Waiting for minimum 1 more player to continue and choose a game.' : '';
    show('lobby', { back: false });
  }

  function openLobby() {
    stage = 'lobby';
    $('lobby-pairing').append(panel.root);
    publish();
    panel.open();
  }

  function drawMenu() {
    $('games').replaceChildren(...GAMES.map((info) => {
      const fits = players.length >= info.min && players.length <= info.max;
      const card = el('button', { type: 'button', className: `game-card ${info.id}`, disabled: !fits },
        el('img', { src: info.logo, alt: '' }),
        el('span', {}, el('b', { textContent: info.name }), el('span', { textContent: info.text }),
          el('small', { textContent: fits ? playersText(info) : `Needs ${playersText(info)}` })));
      card.addEventListener('click', () => openSetup(info.id));
      return card;
    }));
    show('menu');
  }

  // Free places only make sense inside of a game.
  function clearPlaces() {
    for (const p of players.filter((p) => p.gone)) players.splice(players.indexOf(p), 1);
  }

  function openMenu() {
    stage = 'menu';
    game = null;
    clearPlaces();
    panel.close();
    closeView();
    publish();
  }

  async function openSetup(id) {
    try {
      const next = await loadGame(id);
      if (stage !== 'menu') return;
      module = next;
      gameId = id;
      stage = 'setup';
      help = { name: infoOf(id).name, rules: module.rules };
      $('options').replaceChildren();
      publish();
    } catch {
      modal({ title: 'The game did not load', body: 'Check your internet connection and try again.' });
    }
  }

  const readOptions = () => Object.fromEntries(new FormData($('setup-form')));

  function drawSetup() {
    const info = infoOf(gameId);
    const before = { ...remembered(gameId), ...readOptions() };
    $('setup-head').replaceChildren(el('img', { src: info.logo, alt: '' }),
      el('h1', { textContent: `Adjust ${info.name} rules` }), el('p', { textContent: info.text }));
    $('options').replaceChildren(...module.options.map(({ name, label, choices, preset }) => {
      const list = choices === 'players' ? players.map((p) => [p.id, p.name, badge(players, p)]) : choices;
      const known = list.some(([key]) => String(key) === String(before[name]));
      return el('div', { className: 'field' }, el('span', { textContent: label }),
        choice(name, list, known ? before[name] : preset?.() ?? list[0][0]));
    }));
    const fits = players.length >= info.min && players.length <= info.max;
    $('start').disabled = !fits;
    $('start').textContent = fits ? 'Start game' : `Needs ${playersText(info)}`;
    show('setup', { info });
  }

  function remembered(id) {
    try { return JSON.parse(localStorage.getItem(`options-${id}`)) ?? {}; } catch { return {}; }
  }

  function startGame(chosen) {
    options = chosen;
    localStorage.setItem(`options-${gameId}`, JSON.stringify(options));
    clearPlaces();
    playId = newId();
    game = module.create({ options, players: players.map((p) => p.id) });
    stage = 'game';
    panel.close();
    publish();
  }

  // ---- History, export and import ----

  const dateText = (time) => new Date(time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

  function showHistory() {
    const list = el('ul', { className: 'history' });
    const draw = () => {
      const games = listGames().filter((g) => infoOf(g.gameId));
      list.replaceChildren(...games.map((entry) => {
        const info = infoOf(entry.gameId);
        const drop = el('button', {
          type: 'button', className: 'icon-button', innerHTML: iconSvg('close'), onclick: () => { dropGame(entry.id); draw(); },
        });
        drop.setAttribute('aria-label', `Delete ${info.name}, ${dateText(entry.time)}`);
        return el('li', {}, el('img', { src: info.logo, alt: '' }),
          el('div', {}, el('b', { textContent: `${info.name}: ${entry.result}` }),
            el('small', { textContent: `${dateText(entry.time)} · ${entry.players.map((p) => p.name).join(', ')}` })),
          drop,
          el('div', { className: 'row' },
            ...(entry.over ? [] : [el('button', { type: 'button', className: 'mini', textContent: 'Continue', onclick: () => openSaved(entry) })]),
            el('button', {
              type: 'button', className: 'mini', textContent: 'Export',
              onclick: () => sendFile(`${entry.gameId}-${new Date(entry.time).toISOString().slice(0, 10)}.json`, packGame(entry)),
            })));
      }));
      if (!games.length) list.replaceChildren(el('li', { className: 'none', textContent: 'No games yet. Each game you play shows up here.' }));
    };
    draw();
    modal({ title: 'Game history', body: list, actions: [] });
  }

  const wrongFile = (text) => modal({ title: 'Import did not work', body: text });

  async function importGame(file) {
    try {
      const entry = unpackGame(await file.text(), GAMES.map((g) => g.id));
      const code = await loadGame(entry.gameId);
      // Fails if the file is broken.
      for (const p of entry.players) code.viewFor(structuredClone(entry.game), p.id);
      const id = newId();
      keepGame({ ...entry, id, result: resultText(entry.game, entry.over) });
      if (entry.over) { toast('Added to the history'); return showHistory(); }
      openSaved({ ...entry, id });
    } catch (error) {
      wrongFile(/^This|^The players/.test(error.message) ? error.message : 'This file is broken.');
    }
  }

  // Asks who sits where, then goes on with a saved game.
  async function openSaved(entry) {
    closeModals();
    const present = players.filter((p) => !p.gone);
    const guess = matchSeats(entry.players, present, HOST);
    const picks = entry.players.map((seat) => {
      const select = el('select', { name: seat.id },
        ...present.map((p) => el('option', { value: p.id, textContent: p.name, selected: guess[seat.id] === p.id })),
        el('option', { value: '', textContent: 'Free, someone joins later', selected: !guess[seat.id] }));
      return el('label', { className: 'field' }, `Place of ${seat.name}`, select);
    });
    const ok = await modal({
      title: `Continue ${infoOf(entry.gameId).name}`,
      body: el('div', {}, el('p', { textContent: 'Who plays now?' }), ...picks),
      actions: [{ label: 'Cancel', value: false }, { label: 'Continue', value: true, primary: true }],
    });
    if (!ok) return;
    const chosen = entry.players.map((seat, i) => ({ seat, to: picks[i].querySelector('select').value }));
    const used = chosen.map((c) => c.to).filter(Boolean);
    if (new Set(used).size < used.length) {
      await modal({ title: 'One place each', body: 'You gave two places to the same player.' });
      return openSaved(entry);
    }
    try {
      const next = await loadGame(entry.gameId);
      // Free places get a new id, so nobody has two places.
      const map = Object.fromEntries(chosen.map(({ seat, to }) => [seat.id, to || newId()]));
      const state = swapIds(entry.game, map);
      next.viewFor(state, HOST);
      clearPlaces();
      for (const { seat, to } of chosen) if (!to) players.push({ id: map[seat.id], name: seat.name, online: false, gone: true });
      module = next;
      gameId = entry.gameId;
      options = swapIds(entry.options ?? {}, map);
      playId = entry.id;
      game = state;
      stage = 'game';
      panel.close();
      publish();
    } catch {
      wrongFile('This game does not fit the current version of the page.');
    }
  }

  $('history').addEventListener('click', showHistory);
  $('import').addEventListener('click', () => {
    const input = el('input', { type: 'file', accept: '.json,application/json' });
    input.onchange = () => input.files[0] && importGame(input.files[0]);
    input.click();
  });

  // Shown to the host when a game is over.
  function drawAfter() {
    const over = module.isOver(game);
    $('after').hidden = !over;
    if (!over) return;
    const again = el('button', { type: 'button', className: 'primary', textContent: module.nextLabel?.(game) ?? 'Play again' });
    again.addEventListener('click', () => {
      const info = infoOf(gameId);
      clearPlaces();
      if (players.length < info.min || players.length > info.max) {
        return modal({ title: 'Wrong number of players', body: `${info.name} needs ${playersText(info)}.` });
      }
      startGame(module.nextOptions?.(game, options, players) ?? options);
    });
    const other = el('button', { type: 'button', textContent: 'Other game', onclick: openMenu });
    $('after').replaceChildren(other, again);
  }

  async function goBack() {
    if (stage === 'menu') openLobby();
    else if (stage === 'setup') { help = null; openMenu(); }
    else if (stage === 'game') {
      const end = module.isOver(game) || await modal({
        title: 'End this game?',
        body: 'All players go back to the game list. They stay connected. You can continue the game later from the history.',
        actions: [{ label: 'Keep playing', value: false }, { label: 'End game', value: true, danger: true }],
      });
      if (end && stage === 'game') openMenu();
    }
  }

  function rename(name) {
    localStorage.setItem('name', name);
    $('host-name').value = name;
    players.find((p) => p.id === HOST).name = cleanName(name);
    publish();
  }

  app = { goBack, rename, showPlayers };
  $('host-name').value = localStorage.getItem('name') ?? '';
  $('host-name').addEventListener('input', (e) => rename(e.target.value));
  $('lobby-form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!$('to-menu').disabled) openMenu();
  });
  $('setup-form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!$('start').disabled) startGame(readOptions());
  });

  // After a refresh: call all players and go on where we were.
  async function restore() {
    for (const p of players.filter((p) => p.id !== HOST && !p.gone)) {
      const line = new Lifeline({ tickets: saved?.tickets?.[p.id] ?? [] });
      connect(p.id, line);
      line.call();
    }
    try {
      if (saved?.stage === 'game' && saved.game) {
        module = await loadGame(gameId);
        module.viewFor(saved.game, HOST); // fails if the save does not fit the code
        game = saved.game;
        stage = 'game';
        return publish();
      }
      if (saved?.stage === 'menu' || saved?.stage === 'setup') return openMenu();
    } catch {
      game = null;
    }
    openLobby();
  }
  restore();
}

// ---- Guest: shows what the host sends ----

// `offer` is the host's code. `room` is set instead when the link is a PeerJS room.
function runGuest(offer, room = null) {
  const makeId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) => n.toString(36)).join('');
  const id = localStorage.getItem('player-id') ?? makeId();
  localStorage.setItem('player-id', id);
  const key = localStorage.getItem('player-key') ?? makeId();
  localStorage.setItem('player-key', key);
  let line = null;
  let active = false;

  function status(title, text = '') {
    closeView();
    $('join-form').hidden = $('join-pairing').hidden = true;
    $('join-status').hidden = false;
    $('join-title').textContent = title;
    $('join-status').textContent = text;
    show('join', { back: active });
  }

  function stop(title, text) {
    active = false;
    localStorage.removeItem(GUEST_SESSION);
    line?.end();
    line = null;
    closeModals();
    showCrew([]);
    status(title, text);
  }

  function start(tickets) {
    active = true;
    line?.end();
    const current = new Lifeline({ tickets, calls: true, dial: room && (() => joinRoom(room)) });
    line = current;
    const hello = () => current.send({ t: 'hello', id, key, name: localStorage.getItem('name') });
    line.onsave = () => writeSession(GUEST_SESSION, { offer, room, tickets: current.tickets });
    line.onstate = (online) => {
      document.body.classList.toggle('offline', !online);
      if (online) { hello(); line.onsave(); }
      else if (!table) status('Reconnecting…', 'Keep this page open. If it takes long, scan the host’s code again.');
    };
    line.onmessage = (msg) => {
      if (msg.t === 'view') {
        showView(msg, (action) => current.send(action))
          .catch(() => modal({ title: 'The game did not load', body: 'Refresh this page to try again.' }));
        $('after').hidden = !msg.over;
        $('after').replaceChildren(el('p', { textContent: 'The host starts the next game.' }));
      }
      if (msg.t === 'wait') {
        const text = msg.next ? `Next game: ${msg.next}` : msg.stage === 'menu'
          ? 'The host is choosing a game.' : 'Waiting for more players.';
        status('You are in!', text);
        showCrew(msg.players);
      }
      if (msg.t === 'error') table?.ui.error(msg.text);
      if (msg.t === 'removed') stop('You are out', 'The host removed you. Scan the host’s code to join again.');
    };
    return line;
  }

  app = {
    showPlayers() {},
    rename(name) {
      localStorage.setItem('name', name);
      $('guest-name').value = name;
      line?.send({ t: 'hello', id, name });
    },
    async goBack() {
      const leave = await modal({
        title: 'Leave the game?',
        body: 'The others may have to stop. You can scan the host’s code to come back.',
        actions: [{ label: 'Stay', value: false }, { label: 'Leave', value: true, danger: true }],
      });
      if (!leave || !active) return;
      line?.send({ t: 'leave' });
      stop('You left', 'Scan the host’s code to join again.');
    },
  };

  // After a refresh: go back in without a new scan.
  const saved = readSession(GUEST_SESSION);
  if (saved?.offer === offer && (room ? saved.room === room : saved.tickets?.length)) {
    start(saved.tickets).call();
    status('Reconnecting…', 'If it takes long, scan the host’s code again.');
    return;
  }

  $('guest-name').value = localStorage.getItem('name') ?? '';
  $('join-form').addEventListener('submit', (e) => {
    e.preventDefault();
    localStorage.setItem('name', $('guest-name').value.trim());
    if (room) {
      start([]).call();
      status('Connecting…', 'If it takes long, check your internet connection.');
      return;
    }
    $('join-form').hidden = true;
    $('join-title').textContent = 'Show this to the host';
    const panel = guestPanel({ offer, onPeer: (peer) => start([]).attach(peer) });
    $('join-pairing').append(panel.root);
    $('join-pairing').hidden = false;
    panel.open();
  });
  show('join', { back: false });
}

const offer = offerFromUrl();
const room = roomFromUrl();
if (offer || room) runGuest(offer, room);
else runHost();
