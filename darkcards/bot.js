import { judgeBot } from '../shared/judge-bot.js';

export const think = judgeBot((prompt) => prompt.text.split(/[^\p{L}]+/u).filter((w) => w.length > 3));
