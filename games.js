// All games. `module` exports the parts that landmarks/game.js exports.
const game = (id, name, text, min, max) =>
  ({ id, name, text, min, max, module: `./${id}/game.js`, logo: `./${id}/logo.svg` });

export const GAMES = [
  game('landmarks', 'Landmarks', 'Guide your team over an island with one-word clues.', 2, 10),
  game('mind', 'The Mind', 'Play your cards in order. Without a word.', 2, 4),
  game('bombbusters', 'Bomb Busters', 'Find matching wires and cut them. Stay calm.', 2, 5),
  game('hanabi', 'Hanabi', 'Build fireworks with cards that only the others see.', 2, 5),
  game('duet', 'Codenames Duet', 'Two sides, two secret keys, 15 agents to find.', 2, 8),
  game('justone', 'Just One', 'Write a clue that nobody else writes.', 3, 7),
  game('crew', 'The Crew', 'Win the right tricks in space, with little radio.', 2, 5),
  game('gang', 'The Gang', 'Rank your poker hands together. Crack three vaults.', 3, 6),
];

export const playersText = ({ min, max }) => (min === max ? `${min} players` : `${min}–${max} players`);
