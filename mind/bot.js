// The Mind: a computer player counts silently. The bigger the gap to its
// lowest card, the longer it waits. Nobody tells it what the others hold.
const FIRST = 1500; // ms before the very next number
const EACH = 450; // ms for each number in between

export function watch(view, me, memory, now) {
  const key = `${view.level}/${view.phase}/${view.pile.length}/${view.stars}`;
  if (memory.key !== key) Object.assign(memory, { key, since: now });
  // Face down: nobody sees the last number. So one clock runs through the whole level.
  if (memory.level !== view.level) Object.assign(memory, { level: view.level, clock: 0, at: now });
  if (memory.running) memory.clock += (now - memory.at) / EACH;
  Object.assign(memory, { at: now, running: view.phase === 'play' });
}

function waitTime(alone, view, memory, now, gap) {
  if (alone) return 0;
  if (view.blind) return Math.ceil((view.hand[0] - memory.clock) * EACH - (now - memory.at));
  return memory.since + FIRST + gap * EACH - now;
}

function playWords(alone, gap) {
  if (alone) return ['Only I have cards left, so I just play.'];
  if (gap > 30) return ['That was a long gap of {0}. I waited, and nobody moved.', gap];
  return null;
}

export function think(view, me, { memory, now }) {
  if (view.phase === 'ready') return view.ready.includes(me) ? null : { action: { t: 'ready' } };
  if (view.phase !== 'play') return null;
  // A star helps everyone, so agree if someone asks for it.
  if (view.votes.length && !view.votes.includes(me)) return { action: { t: 'star' }, say: ['Yes, let us use a star.'] };
  if (!view.hand.length) return null;
  const alone = Object.entries(view.counts).every(([id, n]) => id === me || !n);
  const gap = view.blind ? 0 : view.hand[0] - (view.pile.at(-1) ?? 0);
  const wait = waitTime(alone, view, memory, now, gap);
  if (wait > 0) return { wait };
  return {
    action: { t: 'play' },
    quick: view.blind,
    say: playWords(alone, gap),
  };
}
