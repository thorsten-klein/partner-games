// Makes a game as big as the screen allows. The buttons change that by hand.
const STEP = 1.2;
const LIMITS = [0.5, 4];
const MAX_FIT = 2.4;

// Games with pictures. They have two more buttons, only for the pictures.
const WITH_PICTURES = ['dixit', 'mysterium', 'memes', 'belratti'];
const PICTURE_LIMITS = [0.6, 4];
// The groups of pictures. games.css uses the names.
const GROUPS = { hand: '.hand-strip .dream-card', dream: '.dreams .dream-card', vision: '.vision', big: '.dream-big', part: '.part:not(:has(.upright))', item: '.part:has(.upright)', row: '.my-row button', card: '.be-hand > *, .be-table > *', mine: '.be-mine .be-card', themes: '.be-themes', meme: '.meme' };

export function createZoom({ stage, table, buttons, pictures }) {
  let fitted = 1; // the size that fills the screen
  let own = 1; // what the player adds with the buttons
  let pics = 1; // the size of the pictures, the text stays as it is
  let game = null;

  // The table is always as wide as the screen. So a bigger size wraps the parts,
  // and nobody has to scroll to the side.
  function set(size) {
    table.style.width = `${Math.floor((stage.clientWidth - 1) / size)}px`;
    table.style.zoom = size;
    table.style.setProperty('--zoom', size);
    table.classList.toggle('zoomed', own > 1);
    table.classList.toggle('slim', own > 1 && stage.clientWidth / size < 320); // fewer parts in a row, see games.css
    table.classList.toggle('narrow', own > 1 && innerWidth > innerHeight && stage.clientWidth / size < 640); // one column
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
    if (pics !== 1) drawPictures(pics);
    showFit();
    buttons.bigger.disabled = own >= LIMITS[1] || used < own;
  }

  const space = () => {
    const footer = document.getElementById('footer').getBoundingClientRect().height;
    const padding = parseFloat(getComputedStyle(stage.parentElement).paddingBottom);
    return innerHeight - (stage.getBoundingClientRect().top + scrollY) - footer - padding - 1;
  };
  const height = () => table.getBoundingClientRect().height;

  // Back to the start: for the text and for the pictures.
  const showFit = () => { buttons.fit.hidden = own === 1 && pics === 1; };

  function drawPictures(size) {
    table.classList.remove('pics');
    if (size !== 1) {
      // Each group grows from the size that it has without this. So the first click never makes it smaller.
      for (const [name, pictures] of Object.entries(GROUPS)) {
        const widths = [...table.querySelectorAll(pictures)].map((node) => parseFloat(getComputedStyle(node).width) || 0);
        if (widths.length) table.style.setProperty(`--w-${name}`, `${Math.max(...widths) * size}px`);
      }
      table.classList.add('pics');
    }
    pictures.bigger.disabled = size >= PICTURE_LIMITS[1];
    pictures.smaller.disabled = size <= PICTURE_LIMITS[0];
  }
  function changePictures(factor) {
    pics = factor === null ? 1 : Math.min(PICTURE_LIMITS[1], Math.max(PICTURE_LIMITS[0], pics * factor));
    if (Math.abs(pics - 1) < 0.02) pics = 1;
    localStorage.setItem(`pics-${game}`, pics);
    drawPictures(pics);
    showFit();
  }
  pictures.bigger.onclick = () => changePictures(1.25);
  pictures.smaller.onclick = () => changePictures(1 / 1.25);

  // Looks for the biggest size where everything is visible without scrolling.
  function fit() {
    if (!game || !stage.clientWidth) return;
    const narrowest = innerWidth > innerHeight ? 780 : 340;
    let low = 1;
    let high = Math.max(1, Math.min(MAX_FIT, stage.clientWidth / narrowest));
    const goal = space();
    drawPictures(1); // the size of the text does not depend on the pictures
    const works = (size) => { fitted = size; set(size); return height() <= goal; };
    if (!works(high)) {
      for (let i = 0; i < 6; i++) {
        const middle = (low + high) / 2;
        if (works(middle)) low = middle; else high = middle;
      }
      fitted = low;
    }
    drawPictures(pics);
    apply();
  }

  function change(factor) {
    own = factor === null ? 1 : Math.min(LIMITS[1], Math.max(LIMITS[0], used * factor));
    if (Math.abs(own - 1) < 0.02) own = 1;
    localStorage.setItem(`zoom-${game}`, own);
    if (own === 1) fit(); else apply();
  }
  buttons.bigger.onclick = () => change(STEP);
  buttons.smaller.onclick = () => change(1 / STEP);
  buttons.fit.onclick = () => { changePictures(null); change(null); };

  // New pictures on the table? Then look at their size again.
  new MutationObserver(() => { if (game && pics !== 1) drawPictures(pics); }).observe(table, { childList: true, subtree: true });
  addEventListener('resize', fit);
  // More to show, like a longer text? Then make it fit again.
  // It only gets smaller here, so the table does not jump all the time.
  new ResizeObserver(() => {
    if (!game) return;
    if (own === 1 && fitted > 1.01 && height() > space() + 1) fit();
    else if (used > 1 && tooWide()) apply();
  }).observe(table);

  return {
    start(id) {
      if (id === game) return;
      game = id;
      own = Number(localStorage.getItem(`zoom-${id}`)) || 1;
      pictures.bar.hidden = !WITH_PICTURES.includes(id);
      pics = (!pictures.bar.hidden && Number(localStorage.getItem(`pics-${id}`))) || 1;
      fit();
    },
    stop() { game = null; pictures.bar.hidden = true; },
  };
}
