// Makes a game as big as the screen allows. The buttons change that by hand.
const STEP = 1.2;
const LIMITS = [0.5, 4];
const MAX_FIT = 2.4;

export function createZoom({ stage, table, buttons }) {
  let fitted = 1; // the size that fills the screen
  let own = 1; // what the player adds with the buttons
  let game = null;

  // The table keeps its layout width, so zooming does not move things around.
  function apply() {
    table.style.width = `${Math.floor((stage.clientWidth - 1) / fitted)}px`;
    table.style.zoom = fitted * own;
    table.style.setProperty('--zoom', fitted * own);
    stage.classList.toggle('zoomed', own > 1);
    buttons.fit.hidden = own === 1;
  }

  const space = () => {
    const footer = document.getElementById('footer').getBoundingClientRect().height;
    const padding = parseFloat(getComputedStyle(stage.parentElement).paddingBottom);
    return innerHeight - (stage.getBoundingClientRect().top + scrollY) - footer - padding - 1;
  };
  const height = () => table.getBoundingClientRect().height / own;

  // Looks for the biggest size where everything is visible without scrolling.
  function fit() {
    if (!game || !stage.clientWidth) return;
    const narrowest = innerWidth > innerHeight ? 780 : 340;
    let low = 1;
    let high = Math.max(1, Math.min(MAX_FIT, stage.clientWidth / narrowest));
    const goal = space();
    const works = (size) => { fitted = size; apply(); return height() <= goal; };
    if (!works(high)) {
      for (let i = 0; i < 6; i++) {
        const middle = (low + high) / 2;
        if (works(middle)) low = middle; else high = middle;
      }
      fitted = low;
    }
    apply();
  }

  function change(factor) {
    own = factor === null ? 1 : Math.min(LIMITS[1], Math.max(LIMITS[0], own * factor));
    if (Math.abs(own - 1) < 0.02) own = 1;
    localStorage.setItem(`zoom-${game}`, own);
    if (own === 1) fit(); else apply();
  }
  buttons.bigger.onclick = () => change(STEP);
  buttons.smaller.onclick = () => change(1 / STEP);
  buttons.fit.onclick = () => change(null);

  addEventListener('resize', fit);
  // More to show, like a longer text? Then make it fit again.
  // It only gets smaller here, so the table does not jump all the time.
  new ResizeObserver(() => { if (game && fitted > 1.01 && height() > space() + 1) fit(); }).observe(table);

  return {
    start(id) {
      if (id === game) return;
      game = id;
      own = Number(localStorage.getItem(`zoom-${id}`)) || 1;
      fit();
    },
    stop() { game = null; },
  };
}
