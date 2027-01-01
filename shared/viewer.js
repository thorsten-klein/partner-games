// Shows pictures as big as the screen, one after the other. Here people can also select them.
// A tap opens a picture that cannot be selected. For the others it is a double tap,
// or the button, see `details`.
import { tr } from './lang.js';
import { el, iconSvg } from './ui.js';
import { html } from './screen.js';

const MOST = 6; // the biggest zoom in the window

// The button for a game. `group` is the selector of the box with the pictures.
export const details = (group) => html`<button type="button" class="details" data-details="${group}">Show details</button>`;

const PICTURE = ['.dream-card', '.vision', '.dream-big', '.tiny-dream', '.my-face.photo'].join();
const GROUP = ['.dreams', '.visions', '.my-row', '.story', '.x-faces'].join();

const artOf = (node) => (node.matches('img, svg') ? node : node.querySelector('img, svg'));
const buttonOf = (node) => { const button = node?.closest('button'); return button && !button.disabled ? button : null; };
// The page may be drawn again while the window is open. So pictures are found again by their look.
const lookOf = (node) => artOf(node)?.getAttribute('src') ?? artOf(node)?.getAttribute('aria-label') ?? '';

export function createViewer(table) {
  // `where` finds the group again. Without it, people can only look.
  function open(group, first, where = null) {
    if (table.matches('.dixit')) where = null; // here people select on the table only
    const list = (group ? [...group.querySelectorAll(PICTURE)] : [first]).filter(artOf);
    if (!list.length) return;
    const items = list.map((node) => ({ art: artOf(node).cloneNode(true), name: node.matches('.photo') ? node.textContent.trim() : '', look: lookOf(node) }));
    const button = (look) => buttonOf([...table.querySelectorAll(where)].flatMap((box) => [...box.querySelectorAll(PICTURE)]).find((node) => lookOf(node) === look));
    const isChosen = (look) => Boolean(button(look)?.matches('.chosen'));
    const many = where && list.some((node) => node.closest('[data-put]')); // more than one can be selected
    let chosen = new Set(where ? items.map((item) => item.look).filter(isChosen) : []);
    let now = Math.max(0, first ? list.indexOf(first) : items.findIndex((item) => chosen.has(item.look)));

    const make = (className, text, onclick) => el('button', { type: 'button', className, textContent: text, onclick });
    const step = (way, label) => { const node = make('viewer-step', '', () => go(way)); node.classList.toggle('next', way > 0); node.innerHTML = iconSvg('back'); node.setAttribute('aria-label', tr(label)); return node; };
    const title = el('h2');
    const count = el('small');
    const close = el('button', { type: 'button', className: 'icon-button', innerHTML: iconSvg('close'), onclick: () => dialog.close() });
    close.setAttribute('aria-label', tr('Close'));
    const badge = el('b', { className: 'viewer-badge', textContent: 'Selected' });
    const frame = el('div', { className: 'viewer-frame' }); // just as big as the picture, without the black area
    const round = (label, icon, onclick) => { const node = make('', '', onclick); node.innerHTML = iconSvg(icon); node.setAttribute('aria-label', tr(label)); return node; };
    const bigger = round('Bigger', 'plus', () => zoomAt(0, 0, size * 1.5));
    const smaller = round('Smaller', 'minus', () => zoomAt(0, 0, size / 1.5));
    const stage = el('div', { className: 'viewer-picture' }, frame, badge,
      el('div', { className: 'viewer-zoom' }, smaller, bigger));
    const toggle = () => {
      const { look } = items[now];
      if (chosen.has(look)) chosen.delete(look);
      else chosen = new Set(many ? [...chosen, look] : [look]);
      draw();
    };
    const select = make('', '', toggle);
    const apply = make('primary', 'Apply', () => {
      dialog.close();
      const changed = items.map((item) => item.look).filter((look) => chosen.has(look) !== isChosen(look));
      // With a single choice, the new one takes the place of the old one.
      for (const look of many || !chosen.size ? changed : changed.filter((x) => chosen.has(x))) button(look)?.click();
    });
    const dialog = el('dialog', { className: 'modal viewer' },
      el('header', {}, el('div', {}, title, count), close), stage,
      el('footer', {}, ...(items.length > 1 ? [step(-1, 'Picture before')] : []), ...(where ? [select, apply] : [el('span')]), ...(items.length > 1 ? [step(1, 'Next picture')] : [])));
    dialog.setAttribute('aria-label', tr('Picture'));

    function draw() {
      const item = items[now];
      if (frame.firstChild !== item.art) { frame.replaceChildren(item.art); item.art.onload = place; }
      frame.classList.toggle('chosen', chosen.has(item.look));
      badge.hidden = !chosen.has(item.look);
      place();
      title.textContent = item.name || tr('Picture');
      count.textContent = items.length > 1 ? `${now + 1} / ${items.length}` : '';
      select.textContent = tr(chosen.has(item.look) ? `Deselect (${chosen.size})` : `Select (${chosen.size})`);
    }
    function go(way) { size = 1; shift = { x: 0, y: 0 }; now = (now + way + items.length) % items.length; draw(); }

    // Makes the frame as big as the picture can be.
    function place() {
      const { art } = items[now];
      const [width, height] = art.viewBox ? [art.viewBox.baseVal.width, art.viewBox.baseVal.height] : [art.naturalWidth, art.naturalHeight];
      if (!width || !stage.clientWidth) return;
      const scale = Math.min(stage.clientWidth / width, stage.clientHeight / height);
      frame.style.width = `${width * scale}px`;
      frame.style.height = `${height * scale}px`;
      move(shift.x, shift.y);
    }

    // The zoom of the picture. `shift` is how far its middle is away from the middle of the window.
    let size = 1;
    let shift = { x: 0, y: 0 };
    function move(x, y) {
      // The edge of the picture stays at the edge of the window.
      const limit = (value, all, seen) => { const most = Math.max(0, (all * size - seen) / 2); return Math.min(most, Math.max(-most, value)); };
      shift = { x: limit(x, frame.offsetWidth, stage.clientWidth), y: limit(y, frame.offsetHeight, stage.clientHeight) };
      frame.style.translate = `${shift.x}px ${shift.y}px`;
      frame.style.scale = size;
      stage.classList.toggle('zoomed', size > 1);
      // The badge is on top of the picture, but always in sight.
      badge.style.top = `${Math.max(0, (stage.clientHeight - frame.offsetHeight * size) / 2 + shift.y) + 16}px`;
      smaller.disabled = size <= 1;
      bigger.disabled = size >= MOST;
    }
    // The point x, y (seen from the middle of the window) stays where it is.
    function zoomAt(x, y, next) {
      const before = size;
      size = Math.min(MOST, Math.max(1, next));
      const by = size / before;
      move(x - (x - shift.x) * by, y - (y - shift.y) * by);
    }
    const fromMiddle = (point) => { const box = stage.getBoundingClientRect(); return [point.x - box.left - box.width / 2, point.y - box.top - box.height / 2]; };
    stage.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(...fromMiddle({ x: e.clientX, y: e.clientY }), size * Math.exp(-e.deltaY / 400)); }, { passive: false });

    new ResizeObserver(place).observe(stage);

    // A swipe goes to the next picture. So does a tap on the black area: left is back, right is on.
    // A tap on the picture selects it.
    // Two fingers zoom. In a zoomed picture, one finger moves it.
    const fingers = new Map();
    let start = null; // { x, y, onPicture, moved, two }
    stage.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size === 1) start = { x: e.clientX, y: e.clientY, onPicture: frame.contains(e.target), moved: false, two: false };
      else start.two = true;
      stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener('pointermove', (e) => {
      const old = fingers.get(e.pointerId);
      if (!old) return;
      const point = { x: e.clientX, y: e.clientY };
      const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
      fingers.set(e.pointerId, point);
      if (Math.hypot(point.x - start.x, point.y - start.y) > 10) start.moved = true;
      if (other) {
        const wide = (a) => Math.hypot(a.x - other.x, a.y - other.y) || 1;
        zoomAt(...fromMiddle({ x: (point.x + other.x) / 2, y: (point.y + other.y) / 2 }), size * wide(point) / wide(old));
        move(shift.x + (point.x - old.x) / 2, shift.y + (point.y - old.y) / 2);
      } else if (size > 1 && start.moved) move(shift.x + point.x - old.x, shift.y + point.y - old.y);
    });
    stage.addEventListener('pointerup', (e) => {
      if (!fingers.delete(e.pointerId) || fingers.size || start.two) return;
      if (size > 1) return; // in a zoomed picture, only the buttons select and go on
      const way = e.clientX - start.x;
      const several = items.length > 1;
      if (start.moved) { if (several && Math.abs(way) > 40) go(way < 0 ? 1 : -1); }
      else if (start.onPicture) { if (where) toggle(); }
      else if (several) go(e.clientX < stage.clientWidth / 2 ? -1 : 1);
    });
    stage.addEventListener('pointercancel', (e) => { fingers.delete(e.pointerId); });
    dialog.addEventListener('keydown', (e) => { const way = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (way && items.length > 1) go(way); });
    dialog.addEventListener('close', () => dialog.remove());
    draw();
    document.body.append(dialog);
    dialog.showModal();
  }

  // After a tap the window is deaf for a moment. So the second click of a double click presses nothing in it.
  function calm() {
    const dialog = document.querySelector('.viewer');
    const until = performance.now() + 350;
    const stop = (e) => { if (performance.now() < until) { e.stopPropagation(); e.preventDefault(); } };
    for (const name of ['pointerdown', 'pointerup', 'click']) dialog.addEventListener(name, stop, true);
  }

  const DOUBLE = 320; // ms between two taps
  let last = null; // { look, time } of the last tap on a picture to select
  let held = 0; // a tap waits, as a second tap may come
  let waiting = null; // a selection that waits: it must not get lost when the next tap is somewhere else
  let passing = false; // the tap that waited goes on now

  // Opens the picture with its whole group. The page may be new, so both are found again.
  function openAgain(where, look) {
    const group = [...table.querySelectorAll(where)].find((box) => [...box.querySelectorAll(PICTURE)].some((node) => lookOf(node) === look));
    if (group) open(group, [...group.querySelectorAll(PICTURE)].filter(artOf).find((node) => lookOf(node) === look), where);
  }
  // Is this the second of two fast taps on the same picture?
  function isSecond(e, look) {
    const second = last?.look === look && e.timeStamp - last.time < DOUBLE;
    last = second ? null : { look, time: e.timeStamp };
    return second;
  }
  function tapped(e, node, button) {
    const group = node.closest(GROUP);
    if (!group || !table.contains(group)) return;
    const look = lookOf(node);
    const where = group.dataset.case ? `.my-row[data-case="${group.dataset.case}"]` : `.${group.classList[0]}`;
    const second = isSecond(e, look);
    const plays = button.dataset.send !== undefined;
    e.stopPropagation();
    e.preventDefault();
    if (second) waiting = null; else selectNow();
    clearTimeout(held);
    table.classList.remove('waits');
    for (const old of table.querySelectorAll('.held-tap')) old.classList.remove('held-tap');
    if (second) { setTimeout(() => openAgain(where, look)); return; }
    button.classList.add('held-tap'); // shows at once that the tap came
    table.classList.add('waits');
    // The game may be drawn again in between. So the button is found again.
    const play = () => {
      waiting = null;
      table.classList.remove('waits');
      button.classList.remove('held-tap');
      const now = button.isConnected ? button : buttonOf([...table.querySelectorAll(where)].flatMap((box) => [...box.querySelectorAll(PICTURE)]).find((it) => lookOf(it) === look));
      if (plays && now?.dataset.send !== button.dataset.send) return;
      passing = true;
      now?.click();
      passing = false;
    };
    if (!plays) waiting = play;
    // On a slow device the second tap may already wait in line. So it gets one more moment.
    held = setTimeout(() => { held = setTimeout(play, 60); }, DOUBLE);
  }
  function selectNow() {
    if (!waiting) return false;
    clearTimeout(held);
    waiting();
    return true;
  }

  document.addEventListener('click', (e) => {
    if (passing || table.classList.contains('noting') || e.target.closest('.viewer')) return;
    const inside = table.contains(e.target);
    // A tap on another button: first the selection that waits, then this tap on the new page.
    if (waiting && inside && e.target.closest('button') && !e.target.closest(PICTURE)) {
      e.stopPropagation();
      e.preventDefault();
      selectNow();
      document.elementFromPoint(e.clientX, e.clientY)?.closest('button')?.click();
      return;
    }
    const where = inside && e.target.closest('[data-details]')?.dataset.details;
    if (where) {
      const group = table.querySelector(where);
      return open(group, null, group.querySelector('button:enabled') ? where : null); // without buttons, people only look
    }
    if (!inside && !e.target.closest('dialog')) return;
    // Disabled buttons get no taps. So they let them through, and we look what is there.
    table.classList.add('peek');
    const node = (e.detail && inside ? document.elementFromPoint(e.clientX, e.clientY) : e.target)?.closest(PICTURE);
    table.classList.remove('peek');
    if (!node || !artOf(node)) return;
    const button = buttonOf(node);
    if (button) {
      if (e.detail) tapped(e, node, button); // the keyboard plays at once
      return;
    }
    e.stopPropagation();
    e.preventDefault();
    open(node.closest(GROUP), node);
    calm();
  }, true);
}
