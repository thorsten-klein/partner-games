// What a computer player sees on the dream pictures.
import { closeness, fit } from './ideas.js';
import { inDream } from './dreams.js';

const POWER = [1, 0.8, 0.5, 0.3, 0.3, 0.25, 0.3]; // big things count more
// How well a picture fits to the name of another picture.
export const dreamFit = (n, name) => inDream(n).reduce((sum, seen, i) => sum + closeness(seen, name) * POWER[i], 0);
// How well it fits to a text of a player.
export const dreamText = (n, text) => inDream(n).reduce((sum, seen, i) => sum + fit(text, [seen]) * POWER[i], 0);
