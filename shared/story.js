// What happened so far. A game can export
//   story(game)                the newest public event, or null. Events with the same `id` replace each other.
//   tell(entry, players, me)   the event as html for the list
// Events must not hold secrets: all players get them.
import { el, iconSvg, modal } from './ui.js';

const MAX = 60;

// Host: adds the newest event to the game, once.
export function keepStory(module, game) {
  const entry = module.story?.(game);
  if (!entry) return;
  const list = game.story ?? [];
  const last = list.at(-1);
  if (JSON.stringify(last) === JSON.stringify(entry)) return;
  const same = entry.id !== undefined && last?.id === entry.id;
  game.story = [...(same ? list.slice(0, -1) : list), entry].slice(-MAX);
}

// Each device: a button that opens the list, newest first.
export function createStory({ button }) {
  let now = null; // { module, story, players, me }
  let list = null; // the open list

  button.innerHTML = iconSvg('story');
  const draw = () => {
    if (!list) return;
    list.innerHTML = [...now.story].reverse().map((entry) => `<li>${now.module.tell(entry, now.players, now.me).text}</li>`).join('');
    // Here nobody is waiting, so no name is grey.
    for (const node of list.querySelectorAll('[data-who]')) delete node.dataset.who;
  };
  button.addEventListener('click', async () => {
    list = el('ol', { className: 'happened' });
    draw();
    await modal({ title: 'What happened so far', body: list, actions: [] });
    list = null;
  });
  return {
    update(next) {
      now = next;
      button.hidden = !next?.module.story || !next.story?.length;
      if (next) draw();
    },
  };
}
