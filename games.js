// All games. `module` exports the parts that landmarks/game.js exports.
// `bot.js` in the same folder is the computer player, see shared/bots.js.
const game = (id, name, text, min, max) =>
  ({ id, name, text, min, max, module: `./${id}/game.js`, logo: `./${id}/logo.${id === 'memes' ? 'svg' : 'webp'}` });

export const GAMES = [
  game('landmarks', 'Landmarks', 'Guide your team over an island with one-word clues.', 2, 10),
  game('mind', 'The Mind', 'Play your cards in order. Without a word.', 2, 4),
  game('bombbusters', 'Bomb Busters', 'Find matching wires and cut them. Stay calm.', 2, 5),
  game('hanabi', 'Hanabi', 'Build fireworks with cards that only the others see.', 2, 5),
  game('sokleever', 'So Kleever', 'Join words with a clue. The others rebuild your clover.', 2, 6),
  game('skyteam', 'Sky Team', 'Pilot and copilot land a plane with dice. In silence.', 2, 2),
  game('duet', 'Codenames Duet', 'Two sides, two secret keys, 15 agents to find.', 2, 8),
  game('justone', 'Just One', 'Write a clue that nobody else writes.', 3, 7),
  game('crew', 'The Crew', 'Win the right tricks in space, with little radio.', 2, 5),
  game('deepsea', 'The Crew: Mission Deep Sea', 'Dive to a sunken city. 96 different tasks, and a sonar.', 2, 5),
  game('gang', 'The Gang', 'Rank your poker hands together. Crack three vaults.', 3, 6),
  game('thegame', 'The Game', 'Four piles, 98 cards. Get rid of them all.', 2, 5),
  game('tippitoppi', 'Tippi Toppi', 'Match colors and numbers to solve all tasks.', 2, 4),
  game('ultraviolet', 'Ultraviolet', 'Draw silly sentences without seeing your lines.', 2, 6),
  game('belratti', 'Belratti', 'Find the real paintings among the fakes.', 3, 7),
  game('paleo', 'Paleo', 'Lead a tribe through the Stone Age. Hunt, craft, survive.', 2, 4),
  game('adventure', 'Roll for Adventure', 'Roll dice, win power stones, and hold off the Lord of Shadows.', 2, 4),
  game('bandido', 'Bandido', 'Close all tunnels together, before the bandit gets out.', 2, 4),
  game('bandida', 'Bandida', 'Catch Bandida, or help her escape. With objects and alarms.', 2, 4),
  game('kompromat', 'Kompromat', 'Two agents, four missions, 21 points. Push your luck.', 2, 2),
  game('targi', 'Targi', 'Trade in the desert and grow your tribe.', 2, 2),
  game('darkcards', 'Dark Cards', 'Fill the gap with the worst answer. For adults.', 3, 8),
  game('memes', 'Meme Cards', 'Find the funniest line for the picture.', 3, 8),
  game('dixit', 'Dixit', 'Tell a tiny story to a dream picture.', 3, 8),
  game('mysterium', 'Mysterium', 'A silent ghost sends dreams. Find out what happened.', 2, 7),
];

export const playersText = ({ min, max }) => (min === max ? `${min} players` : `${min}–${max} players`);
