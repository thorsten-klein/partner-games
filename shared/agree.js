// Deciding together: a pick only counts when all have made the same one.
// If that takes too long, the host names one player whose pick counts alone.
export const HOST = 'host'; // id of the player who runs the game

// Returns the players who still have to pick this.
export const notYet = (ids, picks, choice, decider) =>
  (ids.includes(decider) ? [decider] : ids).filter((id) => picks[id] !== choice);

// The host names the decider, or takes it back with null. Returns an error text or null.
export function setDecider(state, player, id, ids) {
  if (player !== HOST) return 'Only the host can do this.';
  if (id !== null && !ids.includes(id)) return 'This player cannot decide now.';
  state.decider = id;
  return null;
}
