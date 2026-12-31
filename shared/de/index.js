// German texts. Each line is: English => German. Gaps like {0} may change places.
import { PAGE } from './page.js';
import { GAMES_A } from './games-a.js';
import { GAMES_B } from './games-b.js';
import { GAMES_C } from './games-c.js';

export const DE = new Map([PAGE, GAMES_A, GAMES_B, GAMES_C].flatMap((text) => text.trim().split('\n').filter((line) => line.includes(' => '))
  .map((line) => line.split(' => ').map((part) => part.trim()))));
