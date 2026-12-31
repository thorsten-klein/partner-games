// Saved games: a history, files to send, and places that others can take over.

const PREFIX = 'saved-game:';
const MAX_SAVED = 40;
export const MAX_FILE = 3_000_000;

// Gives places in a game to other players. `map` is { old id: new id }.
// Ids can be anywhere in a game, as keys and as values.
export function swapIds(value, map) {
  if (typeof value === 'string') return Object.hasOwn(map, value) ? map[value] : value;
  if (Array.isArray(value)) return value.map((v) => swapIds(v, map));
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, v]) => [swapIds(key, map), swapIds(v, map)]));
}

// Suggests who sits where: same person, then same name, then anyone who is left.
// Returns { place id: player id or null }.
export function matchSeats(seats, players, host = 'host') {
  const free = [...players];
  const found = Object.fromEntries(seats.map((seat) => [seat.id, null]));
  const take = (test) => {
    for (const seat of seats) {
      if (found[seat.id]) continue;
      const i = free.findIndex((player) => test(seat, player));
      if (i >= 0) found[seat.id] = free.splice(i, 1)[0].id;
    }
  };
  // Every host has the same id, so there the name must fit too.
  take((seat, player) => seat.id === player.id && (seat.id !== host || seat.name === player.name));
  take((seat, player) => seat.name.toLowerCase() === player.name.toLowerCase());
  take((seat, player) => seat.id === player.id);
  take(() => true);
  return found;
}

export function resultText(game, over) {
  if (!over) return 'Not finished';
  if (game.won === true || game.result?.won === true) return 'Won';
  if (game.won === false || game.result?.won === false) return 'Lost';
  if (typeof game.score === 'number') return `${game.score} points`;
  return 'Finished';
}

export const packGame = (entry) => JSON.stringify({ app: 'partner-games', version: 1, ...entry });

// Reads a file. Throws if it is not one of our games.
export function unpackGame(text, gameIds) {
  if (text.length > MAX_FILE) throw new Error('This file is too big.');
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('This is not a saved game.'); }
  const { app, version, gameId, game, options, players, over, time } = data ?? {};
  if (app !== 'partner-games' || !game || typeof game !== 'object' || !Array.isArray(players)) {
    throw new Error('This is not a saved game.');
  }
  if (version !== 1 || !gameIds.includes(gameId)) throw new Error('This game needs a newer version of the page.');
  if (!players.length || players.some((p) => typeof p?.id !== 'string' || typeof p?.name !== 'string')) {
    throw new Error('The players are missing in this file.');
  }
  return {
    gameId, game, options: options ?? {}, over: Boolean(over), time: Number(time) || 0,
    players: players.map(({ id, name }) => ({ id, name: name.slice(0, 14) })),
  };
}

// ---- History in the browser ----

export function listGames(store = localStorage) {
  const keys = Array.from({ length: store.length }, (_, i) => store.key(i)).filter((key) => key.startsWith(PREFIX));
  return keys.flatMap((key) => {
    try { return [{ ...JSON.parse(store.getItem(key)), id: key.slice(PREFIX.length) }]; } catch { return []; }
  }).sort((a, b) => b.time - a.time);
}

export const dropGame = (id, store = localStorage) => store.removeItem(PREFIX + id);

export function keepGame({ id, ...entry }, store = localStorage) {
  const old = listGames(store).filter((g) => g.id !== id);
  while (old.length >= MAX_SAVED) dropGame(old.pop().id, store);
  for (;;) {
    try {
      store.setItem(PREFIX + id, JSON.stringify({ time: Date.now(), ...entry }));
      return;
    } catch {
      // No room left: the oldest game goes away.
      if (!old.length) return;
      dropGame(old.pop().id, store);
    }
  }
}

export async function sendFile(name, text) {
  const file = new File([text], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try { return await navigator.share({ files: [file], title: name }); } catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file);
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
