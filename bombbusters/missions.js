// Bomb Busters: what is special in each mission, and the cards for it.

// red and yellow: [wires in the bomb, markers shown]. `two`: other numbers for two players.
// `gear: 0`: no equipment. `no`: equipment that is not used here.
// `quiet`: who shows no value at the start: 'all', 'captain' or 'two' (the captain, with two players).
const m = (red, yellow, two, more) => ({ blue: 12, red: [red].flat(), yellow: [yellow].flat(), two, ...more });
export const MISSIONS = [
  m(0, 0, null, { blue: 6, gear: 0 }),
  m(0, 2, null, { blue: 8, gear: 0 }),
  m(1, 0, null, { blue: 10, no: [2, 12] }),
  m(1, 4),
  m(1, [2, 3], { red: [2] }),
  m(1, 4, { red: [2] }),
  m([1, 2], 0, { red: [1, 3] }),
  m([1, 2], [2, 3], { red: [1, 3], yellow: [4] }),
  m(1, 2, { red: [2], yellow: [4] }, { rule: 'order', need: 2 }),
  m(1, 4, null, { rule: 'snip', no: [11], minutes: 15 }),
  m(0, 2, { yellow: [4] }, { rule: 'deadly', quiet: 'captain' }),
  m(1, 4, { red: [2] }, { rule: 'tape' }),
  m(3, 0, null, { rule: 'three', random: true, quiet: 'two' }),
  m(2, [2, 3], { yellow: [4] }, { rule: 'rookie' }),
  m([1, 3], 0, { red: [2, 3] }, { rule: 'boxes' }),
  m(1, [2, 3], { red: [2], yellow: [4] }, { rule: 'order', need: 4 }),
  m([2, 3], 0, { red: [3] }, { rule: 'liar' }),
  m(2, 0, { red: [3] }, { rule: 'bat', gear: 0, quiet: 'all' }),
  m(1, [2, 3], null, { minutes: 15 }),
  m(2, 2, { red: [2, 3], yellow: [4] }, { rule: 'last', no: [2] }),
  m([1, 2], 0, { red: [2] }, { token: 'parity' }),
  m(1, 4, null, { rule: 'missing' }),
  m([1, 3], 0, { red: [2, 3] }, { rule: 'four', gear: 0, deck: 7 }),
  m(2, 0, { red: [3] }, { token: 'count' }),
  m(2, 0, { red: [3] }, { rule: 'whisper' }),
  m(2, 0, null, { rule: 'cards', no: [10] }),
  m(1, 4, null, { rule: 'tokens', no: [7], noDetector: true, quiet: 'two' }),
  m(2, 4, { red: [3] }, { rule: 'careless' }),
  m(3, 0, null, { rule: 'guess', quiet: 'two' }),
  m([1, 2], 4, null, { minutes: 12 }),
  m([2, 3], 0, null, { rule: 'limits' }),
  m(2, 0, { red: [3] }, { rule: 'prank' }),
  m([2, 3], 0, { red: [3] }, { token: 'parity' }),
  m(1, 0, null, { rule: 'secret', min: 3 }),
  m([2, 3], 4, { red: [3] }, { rule: 'locked', no: [2] }),
  m([1, 3], 2, { red: [2, 3], yellow: [4] }, { rule: 'arrow' }),
  m(2, 0, { red: [3] }, { rule: 'joker' }),
  m(2, 0, { red: [3] }, { rule: 'flip' }),
  m([2, 3], 4, { red: [3] }, { rule: 'noble', gear: 0, random: true, deck: 8 }),
  m(3, 0, null, { token: 'count', quiet: 'two' }),
  m([1, 3], 0, { red: [2, 3] }, { rule: 'trip', random: true, no: [13] }),
  m([1, 3], 4, null, { minutes: 15 }),
];

// The equipment. `turn`: only on your own turn. The number is the value that opens it.
export const GEAR = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
export const OWN_TURN = [3, 5, 9, 10, 11];
export const DRAWER = 13; // opens with two yellow wires and brings two more

// Limits of some missions. `ok`: which numbers you may cut. Yellow is always fine.
export const LIMITS = {
  A: { ok: (n) => n % 2 === 0 },
  B: { ok: (n) => n % 2 === 1 },
  C: { ok: (n) => n <= 6 },
  D: { ok: (n) => n >= 7 },
  E: { ok: (n) => n >= 4 && n <= 9 },
  F: { ok: (n) => n < 4 || n > 9 },
  G: { noGear: true },
  H: { noInfo: true },
  I: { noRight: true },
  J: { noLeft: true },
  K: { noSolo: true },
  L: { twice: true },
};
export const FIRST_LIMITS = ['A', 'B', 'C', 'D', 'E'];
