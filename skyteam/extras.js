// Extra help: what the fields do. The same words as in the rules.
import { html } from '../shared/screen.js';

export const extras = [{
  name: 'fields', label: 'Explain the fields', button: 'What is what?',
  draw: () => html`<ul class="x-lines">
    <li><b>Axis:</b> the difference tilts the plane to the higher die. At 3 you crash. It stays tilted for the next round.</li>
    <li><b>Engines:</b> the sum is your speed. Gray: you stay. Blue: you fly 1 space. Orange: 2 spaces.</li>
    <li><b>Radio:</b> removes one plane. A 1 means your space, a 2 the next one, and so on. Never fly out of a space that still has a plane.</li>
    <li><b>Gear</b> (pilot) and <b>flaps</b> (copilot) must all be open to land. Each one moves a speed mark.</li>
    <li><b>Brakes</b> (pilot): 2, 4, 6, in this order.</li>
    <li><b>Coffee:</b> any die gives a cup. A cup changes a die by 1.</li></ul>`,
}];
