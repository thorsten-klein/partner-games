// The 16 border cards are like in the manual. The powers and prices of the
// tribe cards are our own mix, close to the examples in the manual.
// d = dates, s = salt, p = pepper, g = gold

export const GOODS = { d: ['Dates', ':datefruit:'], s: ['Salt', ':salt:'], p: ['Pepper', ':chili:'] };
export const SYMBOLS = {
  well: ['Well', ':drop:'], camel: ['Camel Rider', ':camel:'], oasis: ['Oasis', ':palm:'], targia: ['Targia', ':veiled:'], camp: ['Camp', ':tent:'],
};

const take = (good) => ({ kind: 'take', good, name: GOODS[good][0], icon: GOODS[good][1], text: `Take 1 ${GOODS[good][0].toLowerCase()}.` });
const raid = (goods, points, gold = 0) => ({
  kind: 'raid', name: 'Raid', icon: ':swords:', goods, points, gold,
  text: gold ? `The robber wants ${gold} gold or ${points} points.` : `The robber wants ${goods} goods or ${points} ${points === 1 ? 'point' : 'points'}.`,
});

// Clockwise. Index 0 is number 1, right of the top left corner.
export const BORDER = [
  { kind: 'noble', name: 'Noble', icon: ':crown:', text: 'Lay the card from your hand and pay for it. Or throw it away.' },
  take('d'), take('s'), raid(1, 1),
  { kind: 'trader', name: 'Trader', icon: ':scales:', text: 'Swap 3 equal goods for 1 gold, or 2 equal goods for 1 other. As often as you like.' },
  take('p'), take('d'), raid(2, 1),
  { kind: 'mirage', name: 'Fata Morgana', icon: ':fog:', text: 'Move one of your tribe markers to another free card.' },
  { kind: 'smith', name: 'Silversmith', icon: ':tools:', text: 'Once: 2 equal goods for 1 point, 4 equal for 3. Or 1 gold for 1 point, 2 gold for 3.' },
  take('p'), raid(3, 2),
  { kind: 'caravan', name: 'Caravan', icon: ':camel:', text: 'Draw a goods card and take what it shows.' },
  { kind: 'tribe', name: 'Tribal Expansion', icon: ':wildcard:', text: 'Draw a tribe card. Lay it, keep it or throw it away.' },
  take('s'), raid(0, 3, 1),
];

// 19 goods cards. `any` lets you pick one of the three goods.
export const GOODS_CARDS = [
  { d: 2 }, { d: 2 }, { s: 2 }, { s: 2 }, { p: 2 }, { p: 2 },
  { d: 1, s: 1 }, { d: 1, s: 1 }, { d: 1, p: 1 }, { d: 1, p: 1 }, { s: 1, p: 1 }, { s: 1, p: 1 },
  { any: 1 }, { any: 1 }, { any: 1 }, { g: 1 }, { g: 1 }, { v: 1 }, { v: 1 },
];

const less = (symbol) => ({ id: 'less', symbol, text: `Pay 1 good less for ${SYMBOLS[symbol][0]} cards.` });
const two = (symbol) => ({ id: 'two', symbol, text: `End: 1 point for every 2 ${SYMBOLS[symbol][0]} cards.` });
const more = (good) => ({ id: 'more', good, text: `When a goods card gives you ${GOODS[good][0].toLowerCase()}, take 1 more.` });
const gift = (goods, text) => ({ id: 'gift', goods, text });
const card = (symbol, cost, points, power = null) => ({ symbol, cost, points, power });

export const TRIBE = [
  card('well', { d: 1, s: 1 }, 1, two('camp')),
  card('well', { s: 2, p: 1 }, 1, less('well')),
  card('well', { d: 2, p: 1 }, 1, more('d')),
  card('well', { s: 1, p: 1, g: 1 }, 2, { id: 'robber', text: 'You may place a Targi on the robber’s card.' }),
  card('well', { d: 2, s: 2 }, 2),
  card('well', { d: 1, s: 1, p: 1 }, 1, gift({ g: 1 }, 'Take 1 gold now.')),
  card('well', { p: 2, g: 1 }, 2),
  card('well', { d: 2, s: 1, p: 2 }, 3),
  card('well', { d: 2, s: 2, g: 1 }, 3),
  card('camel', { d: 1, p: 1 }, 1, two('well')),
  card('camel', { d: 1, s: 1, p: 1 }, 1, less('camel')),
  card('camel', { s: 1, p: 2 }, 1, more('p')),
  card('camel', { d: 2, s: 2 }, 1, { id: 'right', text: 'End: 2 points if this card is the last one of a full row.' }),
  card('camel', { s: 2, p: 1, g: 1 }, 2, { id: 'right', text: 'End: 2 points if this card is the last one of a full row.' }),
  card('camel', { d: 2, p: 2 }, 2),
  card('camel', { d: 1, s: 2, p: 1 }, 2),
  card('camel', { d: 1, p: 1, g: 2 }, 3),
  card('camel', { d: 2, s: 2, p: 1 }, 3),
  card('oasis', { s: 1, p: 1 }, 1, two('oasis')),
  card('oasis', { s: 2, d: 1 }, 1, less('oasis')),
  card('oasis', { d: 1, s: 2 }, 1, more('s')),
  card('oasis', { d: 1, s: 1, g: 1 }, 2, { id: 'safe', text: 'The robber takes nothing from you in raids.' }),
  card('oasis', { s: 2, p: 2 }, 2),
  card('oasis', { p: 1, g: 1 }, 1, gift({ d: 1, s: 1, p: 1 }, 'Take 1 of each good now.')),
  card('oasis', { d: 2, g: 1 }, 2),
  card('oasis', { s: 2, p: 2, d: 1 }, 3),
  card('oasis', { d: 1, s: 2, g: 1, p: 1 }, 3),
  card('targia', { d: 2 }, 1, two('camel')),
  card('targia', { p: 2, d: 1 }, 1, less('targia')),
  card('targia', { d: 1, s: 1, p: 1 }, 1, { id: 'raid', text: 'Take 1 point after every raid.' }),
  card('targia', { s: 1, g: 1 }, 1, { id: 'hand', text: 'On your turn you may lay your hand card without the Noble.' }),
  card('targia', { d: 1, s: 1, p: 2 }, 2),
  card('targia', { d: 3 , s: 1 }, 2),
  card('targia', { s: 2, g: 1 }, 2),
  card('targia', { d: 1, s: 1, p: 1, g: 1 }, 3),
  card('targia', { p: 3, s: 2 }, 3),
  card('camp', { s: 2 }, 1, two('targia')),
  card('camp', { p: 1, s: 2 }, 1, less('camp')),
  card('camp', { d: 2, s: 1 }, 1, { id: 'trade', text: 'At the Trader you swap goods 1 for 1.' }),
  card('camp', { d: 1, p: 2 }, 1, { id: 'noble', text: 'Pay 1 good less when you use the Noble.' }),
  card('camp', { d: 1, s: 1, g: 1 }, 1, { id: 'ten', text: 'End: 2 points if you have 10 cards or more.' }),
  card('camp', { d: 1, s: 3 }, 2),
  card('camp', { p: 2, s: 1, d: 1 }, 2),
  card('camp', { d: 2, p: 1, g: 1 }, 3),
  card('camp', { s: 3, p: 2 }, 3),
];
