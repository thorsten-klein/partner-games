// Helps computer players to share a job with people.
export const isBot = (id) => String(id).startsWith('bot-');

// True if this computer player does the job of the group: people go first.
export const leads = (me, group) => !group.some((id) => !isBot(id)) && group.find(isBot) === me;

// For the chat: a word card or a clue stays as it is, in each language.
export const asIs = (word) => ({ is: String(word) });

// A random item of a list. Better ones come up more often.
export function weighted(list, weight, random) {
  let left = random() * list.reduce((n, x) => n + weight(x), 0);
  return list.find((x) => { left -= weight(x); return left <= 0; }) ?? list.at(-1);
}
