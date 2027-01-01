// 192 museum paintings across 7 distinct color moods, so players can associate by subject and by color mood.
import { html, raw } from '../shared/screen.js';

const THINGS = `duck cat dog horse cow pig elephant giraffe lion monkey penguin owl fox frog turtle snake octopus crab fish whale shark snail butterfly bee ladybug spider hedgehog bat rooster peacock flamingo rabbit
  cactus pine palm clover rose sunflower mushroom maple apple banana grapes strawberry lemon melon carrot corn egg cheese bread croissant pizza burger hotdog sushi cookie cake icecream donut chocolate honey coffee wineglass
  beer spoon cutlery knife vase plant sofa bed chair door window bathtub toilet broom basket toiletpaper soap key lock hammer saw screwdriver magnet anchor chain ladder extinguisher candle idea flashlight battery television
  radio camera phone laptop wristwatch alarmclock hourglass abacus book letter parcel pencil scissors pin ruler map compass telescope microscope stethoscope pill plaster glasses crown tophat shoe heels glove sock dress shirt handbag
  umbrella ring balloon gift teddy kite dice pawn target football basketball tennis bowling boxing skate fishing trophy guitar trumpet violin drum piano bell masks palette circus carousel wheel car bus tractor bicycle
  train plane rocket sailboat helicopter canoe house castle church tower liberty tent bridge factory volcano island moon sun goldstar rainbow lightning snowflake fire drop cloud wave bomb dagger shield bow skull ghost`.split(/\s+/);
export const PAINTINGS = THINGS.length;
export const nameOfPainting = (n) => THINGS[n];

export const MOODS = ['crimson', 'gold', 'emerald', 'cobalt', 'violet', 'tangerine', 'pearl'];
export const colorOfPainting = (n) => MOODS[(n * 5 + Math.floor(n / 7)) % MOODS.length];

const number = (n) => String(n + 1).padStart(3, '0');

function paintingFile(n) {
  return `./belratti/paintings/${number(n)}.webp`;
}

export const painting = (n) => html`<span class="painting mood-${colorOfPainting(n)}"><img src="${raw(paintingFile(n))}" alt="" draggable="false"></span>`;
