// Friendly names for new players, like "Grumpy Waffle".
// Together they fit into 14 letters: 6 + space + 7.
import { lang } from './lang.js';

export const MAX_NAME = 14;

export const FIRST = `Angry Bossy Bouncy Cheesy Clumsy Cosmic Cranky Crispy Disco Dizzy Epic Fancy Fluffy Flying
  Frozen Fuzzy Giant Goofy Greasy Groovy Grumpy Hungry Itchy Jazzy Jumpy Lazy Loud Magic Mighty Moody Nerdy Noisy
  Nutty Posh Royal Rusty Salty Sassy Secret Shy Silly Sleepy Sneaky Soggy Spicy Sticky Tiny Turbo Wacky Wobbly
  Zesty`.split(/\s+/);

export const SECOND = `Avocado Bagel Banana Burrito Cactus Coconut Crumpet Donut Emu Ferret Gherkin Gnome Goblin Goose
  Hamster Kazoo Llama Lobster Monocle Moose Muffin Mustard Nacho Narwhal Ninja Noodle Nugget Pancake Penguin Pickle
  Pigeon Pirate Potato Pretzel Pudding Puffin Pug Raccoon Radish Ravioli Shrimp Slipper Sloth Sock Spoon Taco Teapot
  Toaster Tofu Turnip Unicorn Viking Waffle Walrus Wizard Wombat Yak Yeti`.split(/\s+/);

// German nouns bring their gender: m, f or n. The adjective gets the right ending.
export const FIRST_DE = `Bunt Dick Doof Dreist Eitel Faul Fett Fies Fix Flink Forsch Frech Froh Grell Irr Kess Kühn Lässig Laut
  Lieb Mutig Nass Nett Plump Rasch Rund Schräg Schick Schlau Schrill Stolz Süß Toll Wild Wirr Zäh Zart Zahm`.split(/\s+/);
export const SECOND_DE = `m:Dackel m:Donut m:Drache m:Elch m:Gnom m:Hamster m:Igel m:Keks m:Kaktus m:Kobold m:Koala m:Knödel m:Mops m:Ninja m:Pirat
  m:Pinguin m:Toaster m:Troll m:Yeti m:Zwerg f:Banane f:Brezel f:Ente f:Eule f:Gans f:Gurke f:Hummel f:Möwe f:Nudel f:Qualle f:Robbe
  f:Socke f:Tomate f:Unke f:Waffel f:Wurst n:Alpaka n:Einhorn n:Faultier n:Lama n:Müsli n:Radio n:Sofa n:Toast n:Walross n:Wiesel n:Zebra`
  .split(/\s+/);
const ENDING = { m: 'er', f: 'e', n: 'es' };

const pick = (list, random) => list[Math.floor(random() * list.length)];
export function randomName(random = Math.random, language = lang) {
  if (language !== 'de') return `${pick(FIRST, random)} ${pick(SECOND, random)}`;
  for (;;) {
    const [gender, noun] = pick(SECOND_DE, random).split(':');
    const first = pick(FIRST_DE, random);
    const name = `${first === 'Eitel' ? 'Eitl' : first}${ENDING[gender]} ${noun}`;
    if (name.length <= MAX_NAME) return name;
  }
}
