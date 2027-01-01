// Remembers on this device which missions, airports, levels and packs the players have won.
// An option of a game with levels has `finished(game, rules)`. It gives the values that are done after a win.
const key = (gameId) => `done-${gameId}`;
const read = (gameId) => { try { return JSON.parse(localStorage.getItem(key(gameId))) ?? []; } catch { return []; } };

const wonIn = (module, game, rules) => (game?.won === true
  ? module.options.flatMap((option) => option.finished?.(game, rules ?? {}) ?? []).map(String) : []);

export function keepLevels(module, { gameId, game, rules }) {
  const before = read(gameId);
  const all = [...new Set([...before, ...wonIn(module, game, rules)])];
  if (all.length > before.length) localStorage.setItem(key(gameId), JSON.stringify(all));
}

// `saved` are games from the history. They count, too.
export function doneLevels(module, gameId, saved = []) {
  for (const entry of saved) if (entry.gameId === gameId) keepLevels(module, { gameId, game: entry.game, rules: entry.options });
  return read(gameId);
}
