// Makes a game as big as the screen allows. The buttons change that by hand.
const STEP = 1.2;
const LIMITS = [0.5, 4];
const PICTURE_STEP = 1.1;
const MAX_FIT = 2.4;
const MOST_TRIES = 3; // how often the page fits itself again after a change
const CALM = 500; // ms without a new size, then it may try again

// Two more buttons change only the pictures and cards. In these games each group of pictures
// gets its own width. In all others the cards grow as they are, see "pictures and cards" in games.css.
const BY_WIDTH = new Set(['dixit', 'mysterium', 'belratti']);
const PICTURE_LIMITS = [0.6, 4];
// In these games the cards grow by themselves into the free room. In the others a board fills it.
const GROWS = new Set(['bombbusters', 'crew', 'deepsea', 'gang', 'justone', 'mind', 'thegame', 'tippitoppi']);
// In these games the cards never change their size while you play. More to show? Then the page scrolls.
const STEADY = new Set(['hanabi']);
const SPARE = 0.88; // the part of the screen for the start, so most later things fit, too
const BAR_HIGH = 160; // the bars of a phone can take this much of the height
const GROW_SIZES = [1.9, 1.75, 1.6, 1.45, 1.35, 1.25, 1.17, 1.1, 1.05, 1];
// Text and buttons do not grow with the page. So the cards get the room.
const textSize = (fitted) => Math.max(0.72, 0.9 / fitted);
// The groups of pictures. games.css uses the names.
const GROUPS = { hand: '.hand-strip .dream-card', dream: '.dreams .dream-card', vision: '.vision', big: '.dream-big', part: '.part:not(:has(.upright))', item: '.part:has(.upright)', row: '.my-row button', card: '.be-hand > *, .be-table > *', mine: '.be-mine .be-card', themes: '.be-themes' };

// What grows in the other games.
const CARDS = ['.card', '.wire', '.chip-face', '.word-card', '.kcard', '.clover', '.tg-pile', '.kp-mission', '.kp-card', '.ta-board', '#board', '.pa-back', '.pa-banner', '.pa-avatar', '.note', '.answer', '.prompt', '.die', '.sky', '.uv-frame', '.uv-sheet', '.ad-board', '.bd-board'].join();

// How wide is a scrollbar here? On phones it is 0, as it lies on top of the page.
function barWidth() {
  const box = document.createElement('div');
  box.style.cssText = 'position: absolute; visibility: hidden; width: 99px; height: 99px; overflow: scroll';
  document.body.append(box);
  const width = box.offsetWidth - box.clientWidth;
  box.remove();
  return width;
}

export function createZoom({ stage, table, buttons, pictures }) {
  let fitted = 1; // the size that fills the screen
  let own = 1; // what the player adds with the buttons
  let pics = 1; // the size of the pictures, the text stays as it is. 1 means: not chosen by the player
  let grown = 1; // how much the cards grow by themselves, until the player chooses a size
  let fitWide = 0; // the room of the last fit
  let fitHigh = 0;
  let game = null;
  const footer = document.getElementById('footer');

  // The room for the table. It always leaves a place for the scrollbar. Or the page could blink:
  // the bar comes, the table gets smaller and fits, the bar goes, the table gets bigger, and so on.
  const bar = barWidth();
  const wide = () => stage.clientWidth - (document.documentElement.clientWidth === innerWidth ? bar : 0);

  // The table is always as wide as the screen. So a bigger size wraps the parts,
  // and nobody has to scroll to the side.
  function set(size) {
    table.style.width = `${Math.floor((wide() - 1) / size)}px`;
    table.style.zoom = size;
    table.style.setProperty('--zoom', size);
    table.style.setProperty('--text', textSize(fitted));
    table.style.setProperty('--own', size / fitted); // what the player adds to the size that fits
    table.classList.toggle('zoomed', own > 1);
    table.classList.toggle('slim', own > 1 && wide() / size < 320); // fewer parts in a row, see games.css
    table.classList.toggle('narrow', own > 1 && innerWidth > innerHeight && wide() / size < 640); // one column
  }
  const tooWide = () => table.scrollWidth > table.clientWidth + 2;
  // How many parts are too small for their text? Boxes that scroll do not count.
  const cutOff = () => [...table.querySelectorAll('*')].filter((node) => node instanceof HTMLElement && node.clientWidth && node.scrollWidth > node.clientWidth + 2
    && !['auto', 'scroll'].includes(getComputedStyle(node).overflowX)).length;
  let used = 1; // the part of `own` that fits

  function apply() {
    used = own;
    if (own > 1) {
      // Some parts cannot wrap, like a board. So the size stops before something is cut off.
      const top = scrollY;
      set(fitted);
      const before = cutOff();
      set(fitted * used);
      while (used > 1 && (tooWide() || cutOff() > before)) { used = Math.max(1, used * 0.94); set(fitted * used); }
      scrollTo(scrollX, top);
    } else set(fitted * own);
    if (pics !== 1 || grown !== 1) showPictures();
    showFit();
    buttons.bigger.disabled = own >= LIMITS[1] || used < own;
  }

  const space = () => {
    const padding = Number.parseFloat(getComputedStyle(stage.parentElement).paddingBottom);
    return innerHeight - (stage.getBoundingClientRect().top + scrollY) - footer.getBoundingClientRect().height - padding - 1;
  };
  const height = () => table.getBoundingClientRect().height;

  // Back to the start: for the text and for the pictures.
  const showFit = () => { buttons.fit.hidden = own === 1 && pics === 1; };

  const byWidth = () => BY_WIDTH.has(game);
  function growCards(size) {
    table.style.setProperty('--pics', size * grown);
    // Rows with a fixed number of cards: fewer in a row, and each one gets bigger by that.
    for (const n of [3, 4, 5]) {
      const inRow = size > 1 ? Math.max(1, Math.floor(n / size + 0.01)) : n;
      table.style.setProperty(`--in${n}`, inRow);
      table.style.setProperty(`--grow${n}`, size > 1 ? n / inRow : size);
    }
    table.classList.add('cards-zoom');
  }
  function growGroups(size) {
    // Each group grows from the size that it has without this. So the first click never makes it smaller.
    for (const [name, group] of Object.entries(GROUPS)) {
      const widths = [...table.querySelectorAll(group)].map((node) => Number.parseFloat(getComputedStyle(node).width) || 0);
      if (widths.length) table.style.setProperty(`--w-${name}`, `${Math.max(...widths) * size}px`);
    }
    table.classList.add('pics');
  }
  function drawPictures(size) {
    table.classList.remove('pics', 'cards-zoom');
    if (size * grown !== 1 && !byWidth()) growCards(size);
    else if (size !== 1) growGroups(size);
    pictures.bigger.disabled = size >= PICTURE_LIMITS[1];
    pictures.smaller.disabled = size <= PICTURE_LIMITS[0];
  }
  // Draws the size of the player. On a smaller screen it is less, so nobody scrolls to the side.
  function showPictures() {
    let size = pics;
    drawPictures(size);
    while (!byWidth() && size > 1 && tooWide()) { size = Math.max(1, size * 0.94); drawPictures(size); }
    for (const box of table.querySelectorAll('.board-box')) {
      box.scrollLeft = middle * box.scrollWidth - box.clientWidth / 2;
    }
  }
  // A big board moves inside its box. This is the part in the middle of the box, from 0 to 1.
  let middle = 0.5;
  table.addEventListener('scroll', ({ target }) => {
    if (target.matches?.('.board-box') && target.scrollWidth > target.clientWidth) middle = (target.scrollLeft + target.clientWidth / 2) / target.scrollWidth;
  }, true);

  function changePictures(factor) {
    // Where cards grow by themselves, 1 is a size like any other. So it must not look like "not chosen".
    const normal = GROWS.has(game) ? 1.001 : 1;
    const limited = (size) => { const next = Math.min(PICTURE_LIMITS[1], Math.max(PICTURE_LIMITS[0], size)); return Math.abs(next - 1) < 0.02 ? normal : next; };
    // The chosen size replaces the automatic one. Or the cards would change after each turn.
    const before = pics * grown;
    if (factor !== null) grown = 1;
    pics = factor === null ? 1 : limited(before * factor);
    drawPictures(pics);
    if (factor > 1 && !byWidth()) growMore(before);
    const last = pictures.bigger.disabled;
    showPictures();
    pictures.bigger.disabled = last;
    localStorage.setItem(`pics-${game}`, pics);
    showFit();
  }
  // Each click must show something, but nothing may be cut off.
  function growMore(before) {
    const areas = () => [...table.querySelectorAll(CARDS)].reduce((sum, node) => { const box = node.getBoundingClientRect(); return sum + box.width * box.height; }, 0);
    const target = pics;
    drawPictures(before);
    const [old, cut] = [areas(), cutOff()];
    const fits = () => !tooWide() && cutOff() <= cut;
    for (let size = target; ; size *= PICTURE_STEP) {
      pics = Math.min(PICTURE_LIMITS[1], size);
      drawPictures(pics);
      if (!old || !fits() || areas() > old * 1.02 || pics === PICTURE_LIMITS[1]) break;
    }
    const wanted = pics;
    while (pics > before && !fits()) { pics = Math.max(before, pics * 0.94); drawPictures(pics); }
    if (pics < wanted || (old && areas() <= old * 1.02)) pictures.bigger.disabled = true;
  }
  pictures.bigger.onclick = () => changePictures(PICTURE_STEP);
  pictures.smaller.onclick = () => changePictures(1 / PICTURE_STEP);

  // Looks for the biggest size where everything is visible without scrolling.
  function fit() {
    if (!game || wide() <= 0) return;
    // The player chose a size, and only the height is new, like when the address bar of a phone hides.
    const chosen = pics !== 1 || own !== 1;
    if (fitWide === wide() && (chosen || (STEADY.has(game) && Math.abs(innerHeight - fitHigh) < BAR_HIGH))) { showPictures(); apply(); return; }
    fitWide = wide();
    fitHigh = innerHeight;
    const narrowest = innerWidth > innerHeight ? 780 : 340;
    let low = 1;
    let high = Math.max(1, Math.min(MAX_FIT, wide() / narrowest));
    const goal = space() * (STEADY.has(game) ? SPARE : 1);
    grown = 1;
    drawPictures(1); // the size of the text does not depend on the pictures
    const works = (size) => { fitted = size; set(size); return height() <= goal; };
    if (!works(high)) {
      for (let i = 0; i < 6; i++) {
        const middle = (low + high) / 2;
        if (works(middle)) low = middle; else high = middle;
      }
      fitted = low;
    }
    if (pics === 1) grow(goal);
    showPictures();
    apply();
  }

  // Gives the free room to the cards.
  function grow(goal) {
    grown = 1;
    if (!GROWS.has(game)) return;
    set(fitted);
    drawPictures(1);
    const cut = cutOff();
    grown = GROW_SIZES.find((size) => {
      grown = size;
      drawPictures(1);
      return height() <= goal && !tooWide() && cutOff() <= cut;
    }) ?? 1;
  }

  function change(factor) {
    own = factor === null ? 1 : Math.min(LIMITS[1], Math.max(LIMITS[0], used * factor));
    if (Math.abs(own - 1) < 0.02) own = 1;
    localStorage.setItem(`zoom-${game}`, own);
    if (own === 1) fit(); else apply();
  }
  buttons.bigger.onclick = () => change(STEP);
  buttons.smaller.onclick = () => change(1 / STEP);
  buttons.fit.onclick = () => { fitWide = 0; changePictures(null); change(null); };

  let tries = 0;
  let seen = 0; // when the table got its last new size

  // New pictures on the table? Then look at their size again.
  new MutationObserver(() => {
    tries = 0;
    if (game && (pics !== 1 || grown !== 1)) showPictures();
  }).observe(table, { childList: true, subtree: true });
  addEventListener('resize', fit);
  // More to show, like a longer text? Then make it fit again.
  // It only gets smaller here, so the table does not jump all the time.
  // A new size calls this again. So it stops after a few tries, or the page could blink forever.
  new ResizeObserver(() => {
    if (!game) return;
    const now = performance.now();
    if (now - seen > CALM) tries = 0;
    seen = now;
    const tooTall = !STEADY.has(game) && own === 1 && pics === 1 && (fitted > 1.01 || grown > 1.01) && height() > space() + 1;
    if (!tooTall && !(used > 1 && tooWide())) return;
    tries += 1;
    if (tries > MOST_TRIES) return;
    if (tooTall) fit(); else apply();
  }).observe(table);

  return {
    start(id) {
      if (id === game) return;
      game = id;
      middle = 0.5;
      fitWide = 0;
      own = Number(localStorage.getItem(`zoom-${id}`)) || 1;
      pictures.bar.hidden = false;
      pics = Number(localStorage.getItem(`pics-${id}`)) || 1;
      fit();
    },
    stop() { game = null; pictures.bar.hidden = true; },
  };
}
