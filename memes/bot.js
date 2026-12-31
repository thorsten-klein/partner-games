import { judgeBot } from '../shared/judge-bot.js';
import { SCENES } from './scenes.js';

export const think = judgeBot((prompt) => SCENES[prompt.scene].parts.map(([name]) => name));
