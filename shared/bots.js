// Lets computer players move. They only get what `viewFor` gives to their seat,
// so they know as much as a person there. `<game>/bot.js` exports:
//
//   think(view, me, { memory, random, nameOf, lang, now, bots })  returns { action, say }, { wait: ms } or null
// `bots` are the ids of all computer players.
// `quick: true` makes the next move come sooner.
//   early(view, me)                                     optional, true: this player may act before the others
//   watch(view, me, memory, now)                       optional, sees every change
//
// `say` is for the chat: [text, ...values], see chat.js.
import { lang } from './lang.js';
import { shuffle } from './random.js';

export const PAUSE = 1300;
const QUICK = 350; // for many small moves in a row

// `pause` gives the time before a move, in ms. It is asked each time, so it can change during a game.
export function createBots({ seats, viewOf, nameOf, move, talk, pause = () => PAUSE }) {
  let timer = 0;
  let memories = {};
  let bot = null; // code of the current game
  let quick = false; // the last move was only a small one

  function ask(id) {
    memories[id] ??= {};
    try {
      return bot.think(viewOf(id), id, { memory: memories[id], random: Math.random, nameOf, lang, now: Date.now(), bots: seats() });
    } catch (error) {
      console.error('Computer player failed', error);
      return null;
    }
  }

  // Says and does what the player wants. Returns whether it made a move.
  function follow(id, { say, action, quick: small }) {
    if (!action) {
      if (say) talk(id, say);
      return false;
    }
    quick = Boolean(small);
    const error = move(id, action); // a good move calls wake() again
    if (error) console.error('Computer player made a wrong move', action, error);
    else if (say) talk(id, say);
    return !error;
  }

  // One move at a time, so people can follow.
  function step() {
    timer = 0;
    let wait = Infinity;
    const early = (id) => Number(Boolean(bot.early?.(viewOf(id), id)));
    for (const id of shuffle(seats(), Math.random).sort((a, b) => early(b) - early(a))) {
      const idea = ask(id);
      if (!idea) continue;
      if (idea.wait) wait = Math.min(wait, idea.wait);
      if (follow(id, idea)) return;
    }
    if (wait < Infinity) timer = setTimeout(step, wait);
  }

  return {
    // Call this after every change.
    wake() {
      clearTimeout(timer);
      if (!bot) return;
      for (const id of seats()) {
        memories[id] ??= {};
        bot.watch?.(viewOf(id), id, memories[id], Date.now());
      }
      if (seats().length) timer = setTimeout(step, quick ? Math.min(QUICK, pause()) : pause());
    },
    start(code, saved) { bot = code; memories = saved ?? {}; },
    stop() { clearTimeout(timer); bot = null; memories = {}; },
    memories: () => memories,
  };
}
