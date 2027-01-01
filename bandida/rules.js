// Bandida: the rules of Bandido with objects, alarms and three goals.
import { newGame as start } from '../bandido/rules.js';

export * from '../bandido/rules.js';
export const newGame = (setup) => start({ mode: 'catch', ...setup });
