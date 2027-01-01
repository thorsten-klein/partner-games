// Makes the cards on the table and in the hand bigger: with buttons, two fingers or the mouse wheel.
// The cards keep this size when the table grows. Then the board moves inside its box: pull it with a finger or the mouse.
const STEP = 1.3;
const BIGGEST = 150; // width of a cell
const SAVED = 'zoom-board'; // this device keeps the size, also after a refresh
const keep = (cell) => { if (cell) localStorage.setItem(SAVED, cell); else localStorage.removeItem(SAVED); };
// A whole card, two cells long, always fits into the box.
const most = ({ box }) => Math.min(BIGGEST, box.clientWidth / 2.2, box.clientHeight / 2.2);

export function withBoardZoom(root, screen) {
  let cell = Number(localStorage.getItem(SAVED)) || null; // width of a cell, or null: show the whole board
  let middle = null; // the place in the middle of the box, in cells
  let last = null; // the card that was placed last
  let pinch = null; // { gap, cell } while two fingers are down

  const parts = () => { const board = root.querySelector('.bd-board'); return board && { board, box: board.parentElement, data: JSON.parse(board.dataset.size) }; };
  const now = ({ board, data }) => board.offsetWidth / data.cols;

  function look({ board, box, data }) {
    middle = { x: data.left + (box.scrollLeft + box.clientWidth / 2 - board.offsetLeft) / (board.offsetWidth / data.cols), y: data.top + (box.scrollTop + box.clientHeight / 2 - board.offsetTop) / (board.offsetHeight / data.rows) };
  }
  // The own cards grow with the board, as far as there is room.
  // In portrait the box of the board gives them some of its height.
  function growHand({ box }, fit) {
    const sheet = box.parentElement;
    const [tall, high] = [root.offsetHeight, box.offsetHeight];
    const upright = innerHeight > innerWidth;
    // Fixed steps, so a bigger board never gives smaller cards.
    for (let n = Math.floor((Math.min(1.6, cell / fit) - 1) / 0.04); n > 0; n--) {
      const size = 1 + n * 0.04;
      sheet.style.setProperty('--hand', size);
      const more = root.offsetHeight - tall;
      if (more <= 0) return;
      if (upright && more <= high * 0.35) { box.style.height = `${high - more}px`; return; }
    }
    sheet.style.removeProperty('--hand');
  }
  function apply() {
    const all = parts();
    if (!all) return;
    const { board, box, data } = all;
    board.style.width = '';
    box.style.height = '';
    box.parentElement.style.removeProperty('--hand');
    box.classList.remove('zoomed');
    const fit = now(all);
    const big = cell !== null && cell > fit * 1.01;
    if (big) {
      box.classList.add('zoomed');
      growHand(all, fit);
      board.style.width = `${cell * data.cols}px`;
      const size = now(all);
      // A new card that is out of sight comes into the middle.
      const [x, y] = data.last ?? [];
      const far = data.last && data.id !== last && middle && (Math.abs(x - middle.x) * size > Math.max(0, box.clientWidth / 2 - size) + 1 || Math.abs(y - middle.y) * size > Math.max(0, box.clientHeight / 2 - size) + 1);
      if (far || !middle) middle = { x: x ?? 1, y: y ?? 0.5 };
      box.scrollLeft = board.offsetLeft + (middle.x - data.left) * size - box.clientWidth / 2;
      box.scrollTop = board.offsetTop + (middle.y - data.top) * size - box.clientHeight / 2;
    }
    last = data.id;
    root.querySelector('[data-board=in]').disabled = big && cell >= most(all) * 0.99;
    for (const name of ['out', 'fit']) root.querySelector(`[data-board=${name}]`).disabled = !big;
    return fit;
  }
  // `point` is the place on the screen that stays where it is: a finger or the mouse.
  function set(size, point = null) {
    const all = parts();
    if (!all) return;
    look(all);
    const old = now(all);
    cell = Math.min(most(all), size);
    if (point) {
      const frame = all.box.getBoundingClientRect();
      const scale = frame.width / all.box.offsetWidth; // the whole table may be zoomed, too
      const move = (1 / old - 1 / Math.max(cell, 1)) / scale;
      middle.x += (point.clientX - frame.left - frame.width / 2) * move;
      middle.y += (point.clientY - frame.top - frame.height / 2) * move;
    }
    const fit = apply();
    if (cell <= fit * 1.01) { cell = null; middle = null; }
    keep(cell);
  }
  const change = (by, point) => { const all = parts(); if (all) set(now(all) * by, point); };

  const onclick = ({ target }) => {
    const button = target.closest('[data-board]');
    if (button?.dataset.board === 'fit') { cell = null; middle = null; keep(cell); }
    if (['in', 'out'].includes(button?.dataset.board)) change(button.dataset.board === 'in' ? STEP : 1 / STEP);
    else apply(); // the screen was drawn again
  };
  const onscroll = ({ target }) => { if (target.matches?.('.bd-box.zoomed')) look(parts()); };
  const gap = ([a, b]) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  const onstart = (e) => { const all = parts(); pinch = e.touches.length === 2 && all?.box.contains(e.target) ? { gap: gap(e.touches), cell: now(all) } : null; };
  const onmove = (e) => {
    if (!pinch || e.touches.length !== 2) return;
    e.preventDefault();
    const [a, b] = e.touches;
    set(pinch.cell * (gap(e.touches) / pinch.gap), { clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 });
  };
  const onwheel = (e) => {
    const all = e.target.closest('.bd-box') && parts();
    if (!all) return;
    const bigger = e.deltaY < 0;
    // Nothing to do? Then the page scrolls as always.
    if (!e.ctrlKey && !bigger && !all.box.classList.contains('zoomed')) return;
    e.preventDefault();
    const by = 1 + Math.min(0.2, Math.max(0.02, Math.abs(e.deltaY) * (e.deltaMode ? 0.03 : 0.0015)));
    change(bigger ? by : 1 / by, e);
  };

  // Pull the board with the mouse. Fingers can do that without help.
  let pull = null; // { x, y, left, top, moved }
  let pulled = false; // the click after pulling is not meant for a card
  const ondown = (e) => {
    pulled = false;
    const box = e.pointerType === 'mouse' && e.button === 0 && e.target.closest('.bd-box');
    if (box) pull = { x: e.clientX, y: e.clientY, left: box.scrollLeft, top: box.scrollTop };
  };
  const ondrag = (e) => {
    const box = pull && parts()?.box;
    if (!box) return;
    const [x, y] = [e.clientX - pull.x, e.clientY - pull.y];
    if (!pulled && Math.hypot(x, y) < 6) return;
    pulled = true;
    box.classList.add('pulled');
    const scale = box.getBoundingClientRect().width / box.offsetWidth;
    box.scrollLeft = pull.left - x / scale;
    box.scrollTop = pull.top - y / scale;
  };
  const onup = () => { pull = null; parts()?.box.classList.remove('pulled'); };
  const noclick = (e) => { if (pulled && e.target.closest('.bd-box')) { e.stopPropagation(); e.preventDefault(); } pulled = false; };
  const nodrag = (e) => { if (e.target.closest('.bd-box')) e.preventDefault(); };
  addEventListener('pointermove', ondrag);
  addEventListener('pointerup', onup);

  const events = [['click', noclick, true], ['click', onclick], ['scroll', onscroll, true], ['pointerdown', ondown], ['dragstart', nodrag], ['touchstart', onstart, { passive: true }], ['touchmove', onmove, { passive: false }], ['wheel', onwheel, { passive: false }]];
  for (const event of events) root.addEventListener(...event);
  addEventListener('resize', apply);
  return {
    ...screen,
    update(view) { screen.update(view); apply(); },
    unmount() {
      for (const event of events) root.removeEventListener(...event);
      removeEventListener('resize', apply);
      removeEventListener('pointermove', ondrag);
      removeEventListener('pointerup', onup);
      screen.unmount();
    },
  };
}
