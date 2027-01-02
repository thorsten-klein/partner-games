// Connects players, lets the host choose a game, and runs it.
// It stays one page, because leaving a page cuts the connections.
import { hostPanel, guestPanel, offerFromUrl } from './shared/pairing.js';
import { Lifeline } from './shared/lifeline.js';
import { MAX_NAME, randomName } from './shared/names.js';
import { LEAST, askWith, gotPicture, openPack, packSize, pictureData, savePack } from './shared/pack.js';
import { createZoom } from './shared/zoom.js';
import { joinRoom, roomFromUrl } from './shared/room.js';
import { createExtras, extraData, isOn, switches, waits } from './shared/extras.js';
import { askFirst, bigPictures, setting, signal } from './shared/device.js';
import { getAllFresh, keepPictures } from './shared/fresh.js';
import { doneLevels, keepLevels } from './shared/levels.js';
import { watchPictures } from './shared/loading.js';
import { createLookUp } from './shared/lookup.js';
import { createNotes } from './shared/notes.js';
import { createViewer } from './shared/viewer.js';
import { createTips } from './shared/tips.js';
import { createStory, keepStory } from './shared/story.js';
import { badge, choice, closeModals, el, iconSvg, modal, toast, watchKeyboard } from './shared/ui.js';
import { dropGame, keepGame, listGames, matchSeats, packGame, resultText, sendFile, swapIds, unpackGame } from './shared/saves.js';
import { withArt } from './shared/art.js';
import { LANGUAGES, keepNames, lang, setLang, tr, translatePage } from './shared/lang.js';
import { PAUSE, createBots } from './shared/bots.js';
import { MAX_LIST, MAX_TEXT, createChat } from './shared/chat.js';
import { HOST } from './shared/agree.js';
import { cleanRoles, dealRoles, mountRoles, pickRole } from './shared/roles.js';
import { GAMES, playersText } from './games.js';
import { searchField, shelf } from './shared/shelf.js';

const $ = (id) => document.getElementById(id);
const HOST_SESSION = 'host-session';
const GUEST_SESSION = 'guest-session';
const MAX_AGE = 12 * 60 * 60 * 1000; // an old session is not opened again

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

const cleanName = (name) => (typeof name === 'string' ? name.trim().slice(0, MAX_NAME) : '') || randomName();

// Puts a button next to a name field. Each tap writes another random name into it.
function withGenerate(input) {
  const button = el('button', { type: 'button', className: 'generate', textContent: 'Generate', title: tr('Another random name') });
  const row = el('span', { className: 'name-row' });
  input.replaceWith(row); // does nothing if the field is not on the page yet
  row.append(input, button);
  button.addEventListener('click', () => {
    const before = input.value;
    while (input.value === before) input.value = randomName();
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  return row;
}

watchPictures();

// The fixed texts of index.html.
if (lang !== 'en') {
  document.documentElement.lang = lang;
  for (const part of document.querySelectorAll('body > :not(script)')) {
    for (const node of [part, ...part.querySelectorAll('*')]) {
      for (const key of ['aria-label', 'title']) if (node.hasAttribute(key)) node.setAttribute(key, tr(node.getAttribute(key)));
      for (const text of node.childNodes) if (text.nodeType === 3) text.data = tr(text.data);
    }
  }
}

// The name on this device. New players get a made-up one.
function ownName() {
  const name = localStorage.getItem('name')?.trim() || randomName();
  localStorage.setItem('name', name);
  return name;
}

function remembered(id) {
  try { return JSON.parse(localStorage.getItem(`options-${id}`)) ?? {}; } catch { return {}; }
}

function readSession(key) {
  try {
    const session = JSON.parse(localStorage.getItem(key));
    return session && Date.now() - session.time < MAX_AGE ? session : null;
  } catch { return null; }
}
const writeSession = (key, data) =>
  localStorage.setItem(key, JSON.stringify({ time: Date.now(), ...data }));

// ---- Topbar, footer and settings ----

const SCREENS = ['lobby', 'menu', 'setup', 'roles', 'join', 'game'];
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

const decidedStyle = el('style');
document.head.append(decidedStyle);
// `decided` is true or false when all choose at the same time, else null.
// Who is done gets a tick, who still thinks turns grey. Also inside the game.
// The own name gets "(You)" behind it, on this device only.
function withYou(players, me) {
  keepNames(players);
  return players.map((p) => (p.id === me ? { ...p, name: tr(`${p.name} (You)`), plain: p.name } : p));
}

function doneStyle(done, who) {
  if (done === true) return `${who}::before{display:block}`;
  if (done === false) return `${who}{opacity:.5;filter:grayscale(1)}`;
  return '';
}

function presenceNote(p) {
  if (p.gone) return ' (free place)';
  if (p.online) return '';
  return ' (offline)';
}

function chipClass(player, tag) {
  return ['chip', !player.online && 'away', ['Turn', 'Picks'].includes(tag) && 'active'].filter(Boolean).join(' ');
}

function showCrew(players, tag = () => '', decided = () => null) {
  keepNames(players);
  decidedStyle.textContent = players.map((p) => [`[data-who="${CSS.escape(p.id)}"]`, decided(p.id)])
    .map(([who, done]) => doneStyle(done, who)).join('');
  $('crew').replaceChildren(...players.map((p) => who(p.id, el('span', { className: chipClass(p, tag(p.id)) },
    badge(players, p),
    el('span', { textContent: `${p.plain ?? p.name}${presenceNote(p)}` }),
    ...(p.plain ? [el('b', { className: 'you', textContent: '(You)' })] : []),
    ...(tag(p.id) ? [el('small', { textContent: tag(p.id) })] : [])))));
}

function who(id, node) {
  node.dataset.who = id;
  return node;
}

const showRules = () => modal({
  title: `How to play ${help.name}`,
  body: el('div', { className: 'rules', innerHTML: withArt(translatePage(help.rules)) }),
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
watchKeyboard();
document.addEventListener('click', keepAwake, { once: true });

const FLAGS = {
  en: '<svg viewBox="0 0 38 20" aria-hidden="true"><path fill="#fff" d="M0 0h38v20H0z"/><path stroke="#b22234" stroke-width="1.540" d="M0 .77h38M0 3.850h38M0 6.920h38M0 10h38M0 13.080h38M0 16.150h38M0 19.230h38"/><path fill="#3c3b6e" d="M0 0h15.200v10.770H0z"/><path stroke="#fff" stroke-width="1.100" stroke-linecap="round" stroke-dasharray="0 3" d="M1.600 1.600h13M3.100 3.500h11M1.600 5.400h13M3.100 7.300h11M1.600 9.200h13"/></svg>',
  de: '<svg viewBox="0 0 38 20" aria-hidden="true"><path d="M0 0h38v6.670H0z"/><path fill="#d00" d="M0 6.670h38v6.670H0z"/><path fill="#ffce00" d="M0 13.330h38V20H0z"/></svg>',
};

// The choices of one rule. `locked` ones are grey.
function ruleField({ name, label, hint, choices, preset, many }, value, locked = false, done = []) {
  const known = (many ? String(value).split(',') : [String(value)]).some((part) => choices.some(([key]) => String(key) === part));
  const row = choice(name, choices, known ? value : preset?.() ?? choices[0][0], many);
  for (const input of row.querySelectorAll('input')) {
    input.disabled = locked;
    if (!done.includes(input.value)) continue;
    const tick = el('i', { className: 'done', innerHTML: withArt(':tick:') });
    tick.setAttribute('role', 'img');
    tick.setAttribute('aria-label', tr('Completed'));
    input.nextElementSibling.append(tick);
  }
  const field = el('div', { className: 'field' }, el('span', { textContent: label }), row, ...(hint ? [el('small', { className: 'hint', textContent: hint })] : []));
  field.classList.toggle('locked', locked);
  field.classList.toggle('x-switch', name.startsWith('x_'));
  field.dataset.rule = name;
  return field;
}

function rulesNote(fixed) {
  if (app.setRule) {
    if (fixed) return 'Grey rules can only change before a new game.';
    return 'You can change these rules now.';
  }
  return 'Only the host can change these rules.';
}

// The rules of the running game. Only the host changes them, and only those with `live`.
function gameRules() {
  if (!latest || !table) return [];
  const { module } = table;
  const { rules } = latest;
  const field = (option) => {
    const node = ruleField(option, rules[option.name], !app.setRule || !option.live || latest.over, option.finished && doneLevels(module, latest.gameId));
    node.addEventListener('change', () => {
      const value = node.querySelector(':checked').value;
      if (app.setRule(option, value)) return;
      toast('It is too late for this value.');
      for (const input of node.querySelectorAll('input')) input.checked = input.value === String(latest.rules[option.name]);
    });
    return node;
  };
  const fixed = module.options.some((o) => !o.live);
  return [el('h3', { textContent: 'This game' }),
    el('p', { className: 'hint', textContent: rulesNote(fixed) }),
    ...module.options.map(field), el('h3', { textContent: 'Extra help' }), ...switches(module).map(field), el('h3', { textContent: 'This device' })];
}

// A switch for this device.
function deviceSwitch(name, label, standard, after = () => {}) {
  const input = el('input', { type: 'checkbox', checked: (setting(name) ?? standard) === 'yes' });
  input.dataset.device = name;
  input.addEventListener('change', () => { localStorage.setItem(name, input.checked ? 'yes' : 'no'); after(); });
  return el('label', { className: 'switch' }, el('span', { textContent: label }), input);
}

// How long computer players think, in ms. They run on the device of the host.
const botPause = () => Number(setting('bot-pause')) || PAUSE;

function botSlider() {
  const input = el('input', { type: 'range', id: 'bot-pause', min: 0.3, max: 10, step: 0.1, value: botPause() / 1000 });
  const shown = el('output', {});
  const show = () => {
    shown.textContent = `${Number(input.value).toLocaleString(lang, { minimumFractionDigits: 1 })} s`;
    input.setAttribute('aria-valuetext', shown.textContent);
  };
  input.addEventListener('input', () => { localStorage.setItem('bot-pause', Math.round(input.value * 1000)); show(); });
  show();
  return el('div', { className: 'slider' }, el('label', { htmlFor: 'bot-pause', textContent: 'Time for each computer move' }), shown, input);
}

async function showSettings() {
  const name = el('input', { value: ownName(), maxLength: MAX_NAME, autocomplete: 'off' });
  const look = choice('look', [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']],
    localStorage.getItem('look') || 'auto');
  look.addEventListener('change', () => {
    localStorage.setItem('look', look.querySelector(':checked').value);
    window.applyLook();
  });
  const language = choice('language', LANGUAGES.map(([id, name]) => [id, name, el('i', { className: 'flag', innerHTML: FLAGS[id] })]), lang);
  language.addEventListener('change', () => {
    if (name.value.trim()) app?.rename(name.value.trim());
    setLang(language.querySelector(':checked').value);
  });
  const bell = choice('signal', [['off', 'Off'], ['sound', 'Sound'], ['buzz', 'Vibrate'], ['both', 'Both']], setting('signal') ?? 'off');
  bell.addEventListener('change', () => { localStorage.setItem('signal', bell.querySelector(':checked').value); signal(); });
  const redraw = () => drawTools();
  const reload = el('button', { type: 'button', id: 'force-reload', textContent: 'Force reload' });
  reload.onclick = async () => {
    reload.disabled = true;
    reload.textContent = tr('Loading …');
    if (await getAllFresh()) return location.reload();
    reload.disabled = false;
    reload.textContent = tr('Force reload');
    toast('No connection. Try again later.');
  };
  await modal({
    title: 'Settings',
    body: el('div', {},
      ...gameRules(),
      el('label', { className: 'field' }, 'Your name', withGenerate(name)),
      el('div', { className: 'field' }, el('span', { textContent: 'Language' }), language),
      el('div', { className: 'field' }, el('span', { textContent: 'Look' }), look),
      el('div', { className: 'field' }, el('span', { textContent: 'Signal when it is your turn' }), bell),
      ...(app?.setRule ? [botSlider()] : []),
      deviceSwitch('awake', 'Keep the screen on', 'yes', keepAwake),
      deviceSwitch('ask', 'Confirm each turn explicitly', 'no'),
      ...(table?.gameId === 'belratti' ? [deviceSwitch('big', 'Press long on a picture to see it big', 'no')] : []),
      deviceSwitch('show-story', 'Button for the history', 'yes', redraw),
      deviceSwitch('show-notes', 'Button for private notes', 'yes', redraw),
      el('div', { className: 'reload' }, reload, el('p', { className: 'hint', textContent: 'Gets all files of the website again. Your game goes on.' }))),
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

for (const id of ['host-name', 'guest-name']) {
  $(id).addEventListener('focus', (e) => e.target.select());
  withGenerate($(id));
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

function listOfGames() {
  const search = searchField();
  return el('div', {}, search, shelf(el('ul', { className: 'covers' }), GAMES, (info, ...content) => el('li', {}, ...content), playersText, search));
}
const gameSearch = searchField(); // stays the same when the shelf is drawn again
$('shelf').before(gameSearch);
$('all-games').addEventListener('click', () => modal({
  title: `${GAMES.length} games`,
  body: listOfGames(),
  actions: [],
  className: 'wide-modal',
}));
$('about').addEventListener('click', () => modal({
  title: 'About Partner Games',
  body: el('div', { innerHTML: translatePage(`
    <p>Games to play together in one room. The devices talk directly to each other. No game server, no account.</p>
    <p>These are free fan versions with our own look and words. If you like a game, buy the real one.</p>`) }),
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

void keepPictures();

const loaded = new Map(); // game id -> promise of its module

// After an update, the browser may still keep some old files. They do not fit the new ones.
// Then get all files again and refresh the page. Players keep their places.
async function getNewFiles(error, id) {
  const mixed = error instanceof SyntaxError || error instanceof TypeError || error instanceof ReferenceError;
  // Once for each error: if it comes again, old files are not the reason.
  const tried = JSON.parse(sessionStorage.getItem('files-tried') ?? '[]');
  if (!mixed || tried.includes(error.message)) return false;
  sessionStorage.setItem('files-tried', JSON.stringify([...tried, error.message]));
  const used = performance.getEntriesByType('resource').map((entry) => entry.name).filter((url) => url.startsWith(location.origin) && /\.(js|css)$/.test(url));
  const own = ['game', 'rules', 'bot'].map((name) => new URL(`./${id}/${name}.js`, document.baseURI).href);
  await Promise.all([...new Set([...used, ...own])].map((url) => fetch(url, { cache: 'reload' }).catch(() => null)));
  location.reload();
  return true;
}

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

for (const [id, icon] of [['zoom-in', 'plus'], ['zoom-fit', 'full'], ['zoom-out', 'minus'], ['pics-in', 'pics-in'], ['pics-out', 'pics-out']]) $(id).innerHTML = iconSvg(icon);
const zoom = createZoom({
  stage: $('stage'), table: $('table'), buttons: { bigger: $('zoom-in'), fit: $('zoom-fit'), smaller: $('zoom-out') },
  pictures: { bar: $('pics'), bigger: $('pics-in'), smaller: $('pics-out') },
});

const story = createStory({ button: $('story') });
let myTurn = null; // does the table wait for me? null: not known yet
const extras = createExtras({ bar: $('extras'), onUndo: () => table?.sendNow({ t: 'take-back' }) });
bigPictures($('table'));
createViewer($('table'));
createTips($('table'));
const lookUp = createLookUp({ button: $('look-up') });
const notes = createNotes({ button: $('notes'), table: $('table') });

let sendChat = () => {};
const chat = createChat({ button: $('chat'), bubble: $('chat-bubble'), send: (msg) => sendChat(msg) });

async function showView(from, send) {
  try { await drawView(from, send); } catch (error) {
    if (!await getNewFiles(error, from.gameId)) throw error;
  }
}
async function drawView(from, send) {
  const view = { ...from, players: withYou(from.players, from.me) };
  latest = view;
  const module = await loadGame(view.gameId);
  if (latest !== view) return;
  const info = GAMES.find((g) => g.id === view.gameId);
  if (table?.gameId !== view.gameId) {
    table?.ui.unmount?.();
    $('table').className = view.gameId;
    $('table').replaceChildren();
    table = { gameId: view.gameId, module, ui: module.mount($('table'), { send: askFirst(send, module.risky) }), sendNow: send };
    myTurn = null;
  }
  help = { name: info.name, rules: module.rules };
  show('game', { info });
  showCrew(view.players, (id) => module.tag?.(view.game, id), (id) => module.decided?.(view.game, id));
  table.ui.update(view);
  keepLevels(module, view);
  extras.update({ module, view });
  chat.quick(Boolean(view.extras.phrases));
  zoom.start(view.gameId);
  const turn = waits(module, view.game, view.me);
  if (turn && myTurn === false) signal();
  myTurn = turn;
  drawTools();
}

// The page where all pick their roles, see shared/roles.js.
let rolePage = null;
let sendRole = () => {};
async function showRoles(from, send) {
  closeView();
  const view = { ...from, players: withYou(from.players, from.me) };
  latest = view;
  const module = await loadGame(view.gameId);
  if (latest !== view) return;
  const info = GAMES.find((g) => g.id === view.gameId);
  const list = module.roles(view.rules, view.players.length);
  help = { name: info.name, rules: module.rules };
  sendRole = send;
  rolePage ??= mountRoles($('roles'), { send: (action) => sendRole(action) });
  show('roles', { info });
  showCrew(view.players, (id) => list.find((r) => r.id === view.picks[id])?.name);
  rolePage.update({ ...view, list });
}

// The round buttons. Players can hide them.
function drawTools() {
  if (!latest || !table) return;
  const { module } = table;
  const view = latest;
  lookUp.update(module.lookUp?.(view) ?? null);
  story.update(setting('show-story') === 'no' ? null : { module, story: view.story, players: view.players, me: view.me });
  notes.update({ kind: setting('show-notes') === 'no' ? null : module.notes?.(view.game) ?? null, play: view.play });
}

function closeView() {
  latest = null;
  table?.ui.unmount?.();
  table = null;
  help = null;
  zoom.stop();
  lookUp.update(null);
  story.update(null);
  notes.update(null);
  extras.update(null);
  $('table').replaceChildren();
}

// ---- Host: owns the game and talks to all guests ----

function stateNote(p) {
  if (p.gone) return 'Left, free place';
  if (p.bot) return 'Computer';
  if (p.online) return '';
  return 'Reconnecting…';
}

function runHost() {
  const saved = readSession(HOST_SESSION);
  const players = (saved?.players ?? [{ id: HOST }]).map(({ id, name, gone, bot, was }) =>
    ({ id, gone, bot, was, name: id === HOST ? ownName() : name, online: id === HOST || (Boolean(bot) && !gone) }));
  const lines = new Map(); // player id -> Lifeline
  const keys = new Map(Object.entries(saved?.keys ?? {})); // player id -> secret, so nobody takes the place of another
  let stage = 'lobby'; // lobby -> menu -> setup -> roles (not in all games) -> game
  let roles = null; // { options, picks } while all pick their roles
  let gameId = saved?.gameId ?? null;
  let options = saved?.options ?? {};
  let playId = saved?.playId ?? null; // name of this game in the history
  let game = null; // state of the running game
  let module = null; // code of the chosen game
  let messages = saved?.messages ?? []; // the chat
  let chatOff = Boolean(saved?.chatOff); // the host can turn the chat off for all

  let past = []; // { id, game } before the last moves of people, for taking back

  const infoOf = (id) => GAMES.find((g) => g.id === id);
  const online = () => players.filter((p) => p.online);

  function save() {
    const tickets = Object.fromEntries([...lines].map(([id, line]) => [id, line.tickets]));
    writeSession(HOST_SESSION, { stage, gameId, options, roles, playId, game, players, tickets, keys: Object.fromEntries(keys), messages, chatOff, memories: bots.memories(), room: panel.room() });
  }

  function saveHistory() {
    const over = module.isOver(game);
    const inGame = players.filter((p) => module.plays?.(game, p.id) !== false);
    keepGame({
      id: playId, gameId, options, game, over, result: resultText(game, over), players: inGame.map(({ id, name, bot }) => ({ id, name, bot })),
    });
  }

  // ---- Chat and computer players ----

  function sendMessages() {
    for (const line of lines.values()) line.send({ t: 'chat', messages, players, off: chatOff });
    chat.update({ messages, players: withYou(players, HOST), me: HOST });
    chat.show(stage !== 'lobby' && players.length > 1);
    chat.power({ on: !chatOff, toggle: switchChat });
  }
  function switchChat() {
    chatOff = !chatOff;
    const text = chatOff ? 'The chat is off.' : 'The chat is on.';
    for (const line of lines.values()) line.send({ t: 'toast', text });
    toast(text);
    save();
    sendMessages();
  }
  function talk(id, text) {
    if (chatOff) return;
    const name = players.find((p) => p.id === id)?.name ?? '';
    messages = [...messages, { n: (messages.at(-1)?.n ?? 0) + 1, id, name, text, at: Date.now() }].slice(-MAX_LIST);
    save();
    sendMessages();
  }
  function onChat(id, text) {
    const clean = typeof text === 'string' ? text.trim().slice(0, MAX_TEXT) : '';
    if (clean) talk(id, clean);
  }
  sendChat = (msg) => onChat(HOST, msg.text);

  const bots = createBots({
    seats: () => (stage === 'game' && !module.isOver(game) ? players.filter((p) => p.bot && !p.gone).map((p) => p.id) : []),
    viewOf: (id) => module.viewFor(game, id),
    nameOf: (id) => players.find((p) => p.id === id)?.name ?? '',
    move: (id, action) => handle(id, action),
    talk,
    pause: botPause,
  });
  const hasBots = () => players.some((p) => p.bot);
  const loadBot = (id) => import(`./${id}/bot.js`);

  function addBot() {
    const used = new Set(players.map((p) => p.name));
    let name = randomName();
    while (used.has(name)) name = randomName();
    const player = { id: `bot-${newId()}`, name, bot: true, online: true };
    const free = stage === 'game' && botCode && players.find((p) => p.gone);
    if (free) takeOver(free, player);
    else players.push(player);
    publish();
  }
  let botCode = null;

  // Sends everyone what they may see, and draws the own screen.
  function publish() {
    if (stage === 'game') keepStory(module, game);
    save();
    drawPlayers();
    $('show-players').hidden = stage === 'lobby';
    if (stage === 'game') {
      saveHistory();
      const viewOf = (id) => ({
        t: 'view', gameId, me: id, players, game: module.viewFor(game, id), over: module.isOver(game),
        play: playId, story: game.story ?? [], rules: options,
        extras: { ...extraData(module, game, options, id), undo: isOn(options, 'undo') && canUndo(id) },
      });
      for (const [id, line] of lines) line.send(viewOf(id));
      void showView(viewOf(HOST), (action) => handle(HOST, action));
      drawAfter();
      sendMessages();
      bots.wake();
      return;
    }
    if (stage === 'roles') return publishRoles();
    const next = stage === 'setup' ? infoOf(gameId).name : null;
    for (const line of lines.values()) line.send({ t: 'wait', players, stage, next });
    showCrew(withYou(players, HOST));
    sendMessages();
    if (stage === 'lobby') drawLobby();
    if (stage === 'menu') drawMenu();
    if (stage === 'setup') drawSetup();
  }

  // ---- Roles ----

  const roleList = () => module.roles(roles.options, players.length);
  const ids = () => players.map((p) => p.id);
  const fits = (info) => players.length >= info.min && players.length <= info.max;

  function openRoles(chosen) {
    clearPlaces();
    roles = { options: chosen, picks: chosen.roles ?? {} };
    game = null;
    past = [];
    stage = 'roles';
    panel.close();
    publish();
  }

  function publishRoles() {
    roles.picks = cleanRoles(roles.picks, roleList(), ids());
    const viewOf = (id) => ({ t: 'roles', gameId, me: id, players, rules: roles.options, picks: roles.picks, host: id === HOST, fits: fits(infoOf(gameId)) });
    for (const [id, line] of lines) line.send(viewOf(id));
    void showRoles(viewOf(HOST), (action) => handle(HOST, action));
    sendMessages();
  }

  function onRole(id, { t, role, seat }) {
    if (t === 'start-roles' && id === HOST) {
      if (fits(infoOf(gameId))) void startGame({ ...roles.options, roles: dealRoles(roles.picks, roleList(), ids()) });
      return;
    }
    if (t !== 'role') return;
    // The host also picks for the computer players.
    const forBot = id === HOST && players.some((p) => p.bot && p.id === seat);
    const error = pickRole(roles.picks, roleList(), forBot ? seat : id, role);
    if (!error) publish();
    else if (id === HOST) rolePage?.error(error);
    else lines.get(id)?.send({ t: 'error', text: error });
  }

  function handle(id, action) {
    if (stage === 'roles') return onRole(id, action);
    if (stage !== 'game' || typeof action?.t !== 'string') return;
    if (action.t === 'take-back') return takeBack(id);
    const person = !players.find((p) => p.id === id)?.bot;
    const before = isOn(options, 'undo') && !module.realtime && person && action.t !== 'time' && structuredClone(game);
    const error = module.act(game, id, action);
    if (!error) {
      if (before) past = [...past.slice(-9), { id, game: before }];
      publish();
      return null;
    }
    if (id === HOST) table?.ui.error(error);
    else lines.get(id)?.send({ t: 'error', text: error });
    return error;
  }

  // The last person who moved can take it back. The host can do it for everybody.
  const canUndo = (id) => past.length > 0 && !module.realtime && (id === HOST || past.at(-1).id === id);
  function takeBack(id) {
    if (!isOn(options, 'undo') || !canUndo(id)) return;
    const last = past.pop();
    game = last.game;
    bots.start(botCode); // computer players forget what did not happen
    const text = `${players.find((p) => p.id === last.id)?.name ?? ''} took a move back.`;
    toast(text);
    for (const line of lines.values()) line.send({ t: 'toast', text });
    publish();
  }

  // Changes a rule in the running game. Returns false if that is too late.
  function setRule({ name, live }, value) {
    if (stage !== 'game' || !live || live(game, value) === false) return false;
    options = { ...options, [name]: value };
    localStorage.setItem(`options-${gameId}`, JSON.stringify(options));
    if (name === 'x_undo') past = [];
    publish();
    return true;
  }

  // ---- Players ----

  function connect(id, line) {
    const player = players.find((p) => p.id === id);
    lines.set(id, line);
    line.onsave = save;
    line.onstate = (state) => { player.online = state; publish(); };
    line.onmessage = (msg) => {
      if (msg.t === 'hello') { player.name = nameFor(player, msg.name); publish(); }
      else if (msg.t === 'leave') void removePlayer(id);
      else if (msg.t === 'chat') onChat(id, msg.text);
      else if (msg.t === 'picture') lines.get(id)?.send({ t: 'picture', n: msg.n, url: pictureData(msg.n) });
      else handle(id, msg);
    };
  }

  function onPeer(peer) {
    peer.onmessage = (msg) => {
      const { id } = msg;
      if (msg.t !== 'hello' || typeof id !== 'string' || id === HOST || !id || id.length > 64) return;
      if (keys.has(id) && keys.get(id) !== msg.key) return peer.close();
      if (players.some((p) => p.id === id && p.bot)) return peer.close();
      if (typeof msg.key === 'string') keys.set(id, msg.key.slice(0, 64));
      if (!players.some((p) => p.id === id)) {
        const free = stage === 'game' && players.find((p) => p.gone);
        if (free) takeOver(free, { id, name: cleanName(msg.name) });
        else players.push({ id, name: cleanName(msg.name) });
      }
      const player = players.find((p) => p.id === id);
      Object.assign(player, { name: nameFor(player, msg.name), online: true, gone: false });
      lines.get(id)?.end(); // same player, new connection
      const line = new Lifeline();
      connect(id, line);
      line.attach(peer);
    };
  }

  // The host may have given a new name while this player was away. `was` is the name before.
  // Did the player pick another one since then? Then that one counts.
  function nameFor(player, sent) {
    const name = cleanName(sent);
    if (player.was === undefined || name === player.name) return name;
    if (name === player.was) {
      lines.get(player.id)?.send({ t: 'name', name: player.name });
      return player.name;
    }
    delete player.was;
    return name;
  }

  // The host gives a player another name. The device of the player keeps it.
  async function askName(player) {
    const input = el('input', { value: player.name, maxLength: MAX_NAME, autocomplete: 'off', enterKeyHint: 'done' });
    const form = el('form', { className: 'rename-form' }, el('label', {}, tr('New name'), withGenerate(input)));
    const done = modal({ title: `Rename ${player.name}`, body: form, className: 'rename',
      actions: [{ label: 'Cancel', value: false }, { label: 'Save', value: true, primary: true }] });
    form.addEventListener('submit', (e) => { e.preventDefault(); form.closest('dialog').querySelector('.primary').click(); });
    input.focus();
    input.select();
    if (!await done || !players.includes(player)) return;
    const name = input.value.trim();
    if (!name || name === player.name) return;
    if (player.id === HOST) return rename(name);
    if (!player.bot) player.was = player.name;
    player.name = cleanName(name);
    lines.get(player.id)?.send({ t: 'name', name: player.name });
    publish();
  }

  async function askRemove(player) {
    if (player.bot) return removePlayer(player.id);
    const yes = await modal({
      title: `Remove ${player.name}?`,
      body: 'They can come back if they scan your code again.',
      actions: [{ label: 'Keep', value: false }, { label: 'Remove', value: true, danger: true }],
    });
    if (yes) void removePlayer(player.id);
  }

  // Another player gets the place, with all cards and points.
  function takeOver(place, player) {
    past = [];
    const map = { [place.id]: player.id };
    game = swapIds(game, map);
    options = swapIds(options, map);
    const old = players.findIndex((p) => p.id === player.id);
    if (old >= 0) players.splice(old, 1); // they watched until now
    Object.assign(place, { online: true, bot: false, ...player, gone: false });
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
      past = [];
    } else if (answer?.id) takeOver(player, { id: answer.id, name: answer.name });
    else if (answer === 'wait') return showPlayers();
    publish();
  }

  const panel = hostPanel({ onPeer, room: saved?.room });

  function drawPlayers() {
    keepNames(players);
    for (const list of document.querySelectorAll('.player-list')) {
      list.replaceChildren(...players.map((p) => {
        const item = el('li', { className: p.online ? '' : 'away' }, badge(players, p),
          el('span', { textContent: `${p.name}${p.id === HOST ? ' (You)' : ''}` }),
          el('small', { textContent: stateNote(p) }));
        if (!p.gone) {
          const change = el('button', { type: 'button', className: 'icon-button', innerHTML: iconSvg('pencil') });
          change.setAttribute('aria-label', tr(`Rename ${p.name}`));
          change.addEventListener('click', () => askName(p));
          item.append(change);
        }
        if (p.id !== HOST && !p.gone) {
          const remove = el('button', { type: 'button', className: 'icon-button', innerHTML: iconSvg('close') });
          remove.setAttribute('aria-label', tr(`Remove ${p.name}`));
          remove.addEventListener('click', () => askRemove(p));
          item.append(remove);
        }
        return item;
      }));
    }
  }

  const botButton = () => el('button', { type: 'button', className: 'add-bot', textContent: 'Add a computer player', onclick: addBot });

  async function showPlayers() {
    const list = el('ul', { className: 'player-list' });
    const box = el('div', {}, list, botButton(), el('h3', { textContent: 'Add a player' }), panel.root);
    const closed = modal({ title: 'Players', body: box, actions: [] });
    drawPlayers();
    void panel.open();
    await closed;
    if (stage !== 'lobby') panel.close();
  }

  // ---- Screens ----

  function drawLobby() {
    const missing = online().length < 2;
    $('to-menu').disabled = missing;
    $('to-menu').textContent = tr('Choose a game');
    $('lobby-hint').textContent = tr(missing ? 'Waiting for minimum 1 more player to continue.' : '');
    show('lobby', { back: false });
  }

  function openLobby() {
    stage = 'lobby';
    $('lobby-pairing').append(panel.root);
    publish();
    void panel.open();
  }

  function drawMenu() {
    const list = el('div', { id: 'games' });
    const place = (info, ...content) => el('button', { type: 'button', className: `game-card ${info.id}`, disabled: !fits(info), onclick: () => openSetup(info.id) }, ...content);
    $('shelf').replaceChildren(shelf(list, GAMES, place, playersText, gameSearch));
    show('menu');
  }

  // Free places only make sense inside of a game.
  function clearPlaces() {
    for (const p of players.filter((p) => p.gone)) players.splice(players.indexOf(p), 1);
  }

  function openMenu() {
    gameSearch.value = '';
    closeGame('menu');
  }
  function closeGame(next) {
    stage = next;
    past = [];
    game = null;
    bots.stop();
    clearPlaces();
    panel.close();
    closeView();
    publish();
  }

  async function openSetup(id) {
    try {
      const [next, nextBot] = await Promise.all([loadGame(id), loadBot(id)]);
      if (stage !== 'menu') return;
      module = next;
      botCode = nextBot;
      gameId = id;
      stage = 'setup';
      help = { name: infoOf(id).name, rules: module.rules };
      $('options').replaceChildren();
      publish();
    } catch (error) {
      if (await getNewFiles(error, id)) return;
      void modal({ title: 'The game did not load', body: 'Check your internet connection and try again.' });
    }
  }

  // Several values of one rule become a list like "a,b".
  const readOptions = () => {
    const data = new FormData($('setup-form'));
    return Object.fromEntries([...new Set(data.keys())].map((name) => [name, data.getAll(name).map(String).join(',')]));
  };

  function drawSetup() {
    const info = infoOf(gameId);
    const before = { ...remembered(gameId), ...readOptions() };
    $('setup-head').replaceChildren(el('img', { src: info.logo, alt: '' }),
      el('h1', { textContent: `Adjust ${info.name} rules` }), el('p', { textContent: info.text }));
    const done = module.options.some((option) => option.finished) ? doneLevels(module, gameId, listGames()) : [];
    const field = (option) => ruleField(option, before[option.name], false, option.finished && done);
    $('options').replaceChildren(...module.options.map(field), el('h2', { textContent: 'Extra help' }),
      el('p', { className: 'hint', textContent: 'You can also change this during the game, in the settings.' }), ...switches(module).map(field));
    $('start').disabled = !fits(info);
    const go = module.roles ? 'Choose roles' : 'Start game';
    $('start').textContent = tr(fits(info) ? go : `Needs ${playersText(info)}`);
    void drawPack();
    show('setup', { info });
  }

  // Own pictures stay on this device. Returns false if there are not enough.
  async function loadPack(entryOptions) {
    if (!module.pack || entryOptions.pictures !== 'own') return true;
    await openPack(module.pack);
    return await packSize(module.pack) >= LEAST;
  }

  async function choosePictures() {
    const input = el('input', { type: 'file', accept: 'image/*', multiple: true });
    input.onchange = async () => {
      toast('Loading pictures…');
      const n = await savePack(module.pack, input.files);
      if (n < LEAST) void modal({ title: 'Not enough pictures', body: `Choose at least ${LEAST} pictures at once. These were ${n}.` });
      void drawPack();
    };
    input.click();
  }
  async function drawPack() {
    const box = $('pack');
    box.hidden = !module.pack || readOptions().pictures !== 'own';
    if (box.hidden) return;
    const n = await packSize(module.pack);
    box.replaceChildren(
      el('p', { textContent: n ? `${n} pictures are on this device.` : `Choose ${LEAST} or more pictures. They stay on this device, and only your players see them.` }),
      el('button', { type: 'button', textContent: n ? 'Choose others' : 'Choose pictures', onclick: choosePictures }));
  }

  // Checks the pictures. Then the players pick their roles, or the game starts.
  async function prepareGame(chosen) {
    if (chosen.pictures === 'own' && hasBots()) return modal({ title: 'Computer players need our pictures', body: 'They cannot see your own pictures. Pick our pictures, or remove the computer players.' });
    if (!await loadPack(chosen)) return modal({ title: 'No pictures yet', body: 'First choose your own pictures.' });
    return module.roles ? openRoles(chosen) : startGame(chosen);
  }

  async function startGame(chosen) {
    options = chosen;
    roles = null;
    localStorage.setItem(`options-${gameId}`, JSON.stringify(options));
    clearPlaces();
    playId = newId();
    past = [];
    game = module.create({ options, players: players.map((p) => p.id), packSize: chosen.pictures === 'own' ? await packSize(module.pack) : 0 });
    stage = 'game';
    bots.start(botCode);
    panel.close();
    publish();
  }

  // ---- History, export and import ----

  const dateText = (time) => new Date(time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

  function showHistory() {
    const list = el('ul', { className: 'history' });
    const draw = () => {
      const games = listGames().filter((g) => infoOf(g.gameId));
      keepNames(games.flatMap((game) => game.players));
      list.replaceChildren(...games.map((entry) => {
        const info = infoOf(entry.gameId);
        const drop = el('button', {
          type: 'button', className: 'icon-button', innerHTML: iconSvg('close'), onclick: () => { dropGame(entry.id); draw(); },
        });
        drop.setAttribute('aria-label', tr(`Delete ${info.name}, ${dateText(entry.time)}`));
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
    void modal({ title: 'Game history', body: list, actions: [] });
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
      void openSaved({ ...entry, id });
    } catch (error) {
      void wrongFile(/^This|^The players/.test(error.message) ? error.message : 'This file is broken.');
    }
  }

  // Asks who sits where, then goes on with a saved game.
  async function openSaved(entry) {
    closeModals();
    keepNames(entry.players);
    const present = players.filter((p) => !p.gone && !p.bot);
    const guess = matchSeats(entry.players.filter((seat) => !seat.bot), present, HOST);
    const picks = entry.players.map((seat) => {
      const select = el('select', { name: seat.id },
        ...present.map((p) => el('option', { value: p.id, textContent: p.name, selected: guess[seat.id] === p.id })),
        el('option', { value: 'computer', textContent: 'A computer player', selected: Boolean(seat.bot) }),
        el('option', { value: '', textContent: 'Free, someone joins later', selected: !guess[seat.id] && !seat.bot }));
      return el('label', { className: 'field' }, `Place of ${seat.name}`, select);
    });
    const ok = await modal({
      title: `Continue ${infoOf(entry.gameId).name}`,
      body: el('div', {}, el('p', { textContent: 'Who plays now?' }), ...picks),
      actions: [{ label: 'Cancel', value: false }, { label: 'Continue', value: true, primary: true }],
    });
    if (!ok) return;
    const chosen = entry.players.map((seat, i) => ({ seat, to: picks[i].querySelector('select').value }));
    const used = chosen.map((c) => c.to).filter((to) => to && to !== 'computer');
    if (new Set(used).size < used.length) {
      await modal({ title: 'One place each', body: 'You gave two places to the same player.' });
      return openSaved(entry);
    }
    try {
      const [next, nextBot] = await Promise.all([loadGame(entry.gameId), loadBot(entry.gameId)]);
      // Free places get a new id, so nobody has two places.
      const map = Object.fromEntries(chosen.map(({ seat, to }) => [seat.id, to === 'computer' ? `bot-${newId()}` : to || newId()]));
      const state = swapIds(entry.game, map);
      next.viewFor(state, HOST);
      clearPlaces();
      for (const bot of players.filter((p) => p.bot)) players.splice(players.indexOf(bot), 1);
      for (const { seat, to } of chosen) {
        if (!to) players.push({ id: map[seat.id], name: seat.name, online: false, gone: true });
        if (to === 'computer') players.push({ id: map[seat.id], name: seat.name, bot: true, online: true });
      }
      module = next;
      gameId = entry.gameId;
      options = swapIds(entry.options ?? {}, map);
      if (!await loadPack(options)) toast('Your own pictures are missing on this device.');
      playId = entry.id;
      past = [];
      game = state;
      stage = 'game';
      botCode = nextBot;
      bots.start(botCode);
      panel.close();
      publish();
    } catch {
      void wrongFile('This game does not fit the current version of the page.');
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
      if (!fits(info)) {
        return modal({ title: 'Wrong number of players', body: `${info.name} needs ${playersText(info)}.` });
      }
      void prepareGame(module.nextOptions?.(game, options, players) ?? options);
    });
    const other = el('button', { type: 'button', textContent: 'Other game', onclick: openMenu });
    $('after').replaceChildren(other, again);
  }

  async function goBack() {
    if (stage === 'menu') openLobby();
    else if (stage === 'setup') { help = null; openMenu(); }
    else if (stage === 'roles') { roles = null; closeGame('setup'); }
    else if (stage === 'game') {
      const end = module.isOver(game) || await modal({
        title: 'End this game?',
        body: 'You go back to the page of this game. All players stay connected. You can continue the game later from the history.',
        actions: [{ label: 'Keep playing', value: false }, { label: 'End game', value: true, danger: true }],
      });
      if (!end || stage !== 'game') return;
      $('options').replaceChildren(); // the page of this game comes first, then the list
      closeGame('setup');
    }
  }

  function rename(name) {
    localStorage.setItem('name', name);
    $('host-name').value = name;
    players.find((p) => p.id === HOST).name = cleanName(name);
    publish();
  }

  app = { goBack, rename, showPlayers, setRule };
  $('add-bot').addEventListener('click', addBot);
  $('host-name').value = ownName();
  // An empty field gets a new name.
  $('host-name').addEventListener('change', (e) => { if (!e.target.value.trim()) rename(randomName()); });
  $('host-name').addEventListener('input', (e) => rename(e.target.value));
  $('lobby-form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!$('to-menu').disabled) openMenu();
  });
  $('setup-form').addEventListener('change', drawPack);
  $('setup-form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!$('start').disabled) void prepareGame(readOptions());
  });

  // After a refresh: call all players and go on where we were.
  async function restore() {
    for (const p of players.filter((p) => p.id !== HOST && !p.gone && !p.bot)) {
      const line = new Lifeline({ tickets: saved?.tickets?.[p.id] ?? [] });
      connect(p.id, line);
      void line.call();
    }
    try {
      if (saved?.stage === 'game' && saved.game) {
        [module, botCode] = await Promise.all([loadGame(gameId), loadBot(gameId)]);
        bots.start(botCode, saved.memories);
        await loadPack(options);
        module.viewFor(saved.game, HOST); // fails if the save does not fit the code
        game = saved.game;
        stage = 'game';
        return publish();
      }
      if (saved?.stage === 'roles' && saved.roles) {
        [module, botCode] = await Promise.all([loadGame(gameId), loadBot(gameId)]);
        await loadPack(saved.roles.options);
        ({ roles } = saved);
        stage = 'roles';
        return publish();
      }
      if (saved?.stage === 'menu' || saved?.stage === 'setup') return openMenu();
    } catch {
      game = null;
    }
    openLobby();
  }
  void restore();
}

// ---- Guest: shows what the host sends ----

function waitingText(msg) {
  if (msg.next) return `Next game: ${msg.next}`;
  if (msg.stage === 'menu') return 'The host is choosing a game.';
  return 'Waiting for more players.';
}

// `offer` is the host's code. `room` is set instead when the link is a PeerJS room.
function runGuest(offer, room = null) {
  const makeId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) => n.toString(36)).join('');
  const id = localStorage.getItem('player-id') ?? makeId();
  localStorage.setItem('player-id', id);
  const key = localStorage.getItem('player-key') ?? makeId();
  localStorage.setItem('player-key', key);
  let line = null;
  let active = false;
  sendChat = (msg) => line?.send(msg);
  askWith((n) => line?.send({ t: 'picture', n }));

  function status(title, text = '') {
    closeView();
    $('join-form').hidden = $('join-pairing').hidden = true;
    $('join-status').hidden = false;
    $('join-title').textContent = tr(title);
    $('join-status').textContent = tr(text);
    show('join', { back: active });
  }

  function stop(title, text) {
    active = false;
    localStorage.removeItem(GUEST_SESSION);
    line?.end();
    line = null;
    closeModals();
    showCrew([]);
    chat.show(false);
    status(title, text);
  }

  function start(tickets) {
    active = true;
    line?.end();
    const current = new Lifeline({ tickets, calls: true, dial: room && (() => joinRoom(room)) });
    line = current;
    const hello = () => current.send({ t: 'hello', id, key, name: ownName() });
    line.onsave = () => writeSession(GUEST_SESSION, { offer, room, tickets: current.tickets });
    line.onstate = (online) => {
      document.body.classList.toggle('offline', !online);
      if (online) { hello(); line.onsave(); }
      else if (!table) status('Reconnecting…', 'Keep this page open. If it takes long, scan the host’s code again.');
    };
    line.onmessage = (msg) => {
      if (msg.t === 'view') {
        showView(msg, (action) => current.send(action))
          .catch(async (error) => await getNewFiles(error, msg.gameId) || modal({ title: 'The game did not load', body: 'Refresh this page to try again.' }));
        $('after').hidden = !msg.over;
        $('after').replaceChildren(el('p', { textContent: 'The host starts the next game.' }));
      }
      if (msg.t === 'roles') {
        showRoles(msg, (action) => current.send(action))
          .catch(async (error) => await getNewFiles(error, msg.gameId) || modal({ title: 'The game did not load', body: 'Refresh this page to try again.' }));
      }
      if (msg.t === 'wait') {
        const text = waitingText(msg);
        status('You are in!', text);
        showCrew(withYou(msg.players, id));
      }
      if (msg.t === 'picture') gotPicture(msg.n, msg.url);
      if (msg.t === 'chat') {
        chat.update({ messages: msg.messages, players: withYou(msg.players, id), me: id });
        chat.show(!msg.off);
      }
      if (msg.t === 'toast') toast(msg.text);
      if (msg.t === 'name') {
        localStorage.setItem('name', msg.name);
        $('guest-name').value = msg.name;
        toast(`The host calls you ${msg.name} now.`);
      }
      if (msg.t === 'error') (table?.ui ?? rolePage)?.error(msg.text);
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
    void start(saved.tickets).call();
    status('Reconnecting…', 'If it takes long, scan the host’s code again.');
    return;
  }

  $('guest-name').value = ownName();
  $('join-form').addEventListener('submit', (e) => {
    e.preventDefault();
    localStorage.setItem('name', $('guest-name').value.trim());
    if (room) {
      void start([]).call();
      status('Connecting…', 'If it takes long, check your internet connection.');
      return;
    }
    $('join-form').hidden = true;
    $('join-title').textContent = tr('Show this to the host');
    const panel = guestPanel({ offer, onPeer: (peer) => start([]).attach(peer) });
    $('join-pairing').append(panel.root);
    $('join-pairing').hidden = false;
    void panel.open();
  });
  show('join', { back: false });
}

const offer = offerFromUrl();
const room = roomFromUrl();
if (offer || room) runGuest(offer, room);
else runHost();
