// 192 simple paintings: one thing on a colored canvas.
import { html, picture } from '../shared/screen.js';

const THINGS = `duck cat dog horse cow pig elephant giraffe lion monkey penguin owl fox frog turtle snake octopus crab fish whale shark snail butterfly bee ladybug spider hedgehog bat rooster peacock flamingo rabbit
  cactus pine palm clover rose sunflower mushroom maple apple banana grapes strawberry lemon melon carrot corn egg cheese bread croissant pizza burger hotdog sushi cookie cake icecream donut chocolate honey coffee wineglass
  beer spoon cutlery knife vase plant sofa bed chair door window bathtub toilet broom basket toiletpaper soap key lock hammer saw screwdriver magnet anchor chain ladder extinguisher candle idea flashlight battery television
  radio camera phone laptop wristwatch alarmclock hourglass abacus book letter parcel pencil scissors pin ruler map compass telescope microscope stethoscope pill plaster glasses crown tophat shoe heels glove sock dress shirt handbag
  umbrella ring balloon gift teddy kite dice pawn target football basketball tennis bowling boxing skate fishing trophy guitar trumpet violin drum piano bell masks palette circus carousel wheel car bus tractor bicycle
  train plane rocket sailboat helicopter canoe house castle church tower liberty tent bridge factory volcano island moon sun goldstar rainbow lightning snowflake fire drop cloud wave bomb dagger shield bow skull ghost`.split(/\s+/);
export const PAINTINGS = THINGS.length;
export const nameOfPainting = (n) => THINGS[n];

const CANVAS = [
  ['#f7c873', '#e58f4e'], ['#8ecae6', '#457b9d'], ['#cdeac0', '#6ba368'], ['#f4acb7', '#c9546c'], ['#d9c6f0', '#8d6cc0'],
  ['#f1ede3', '#c9bfa7'], ['#ffd6a5', '#d9738c'], ['#a8dadc', '#3f8f8b'], ['#e9e29c', '#b7a43c'], ['#c3cbd6', '#6b7a90'], ['#f6b48f', '#b34e36'],
];

export const painting = (n) => {
  const [light, dark] = CANVAS[(n * 5 + Math.floor(n / 11)) % CANVAS.length];
  return html`<span class="painting" style="--a:${light};--b:${dark};--turn:${(n * 37) % 360}deg">${picture(THINGS[n])}</span>`;
};
