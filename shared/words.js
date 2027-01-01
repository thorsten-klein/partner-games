// Words for all word games.
import { lang } from './lang.js';
import { GERMAN } from './words-de.js';

const split = (text) => text.trim().split(/\s+/);

export const WORDS = {
  en: split(`
    Guitar Swamp Entrance Film Plastic Mirror Storm Bridge Candle Pirate Engine Garden Shadow
    Crown Desert Button Whale Clock Letter Volcano Pillow Hammer Circus Honey Rocket Mask
    Island Needle Thunder Castle Doctor Feather Magnet Pepper Robot Silk Tunnel Violin Window
    Anchor Basket Camera Diamond Elephant Forest Ghost Hospital Iron Jungle Kitchen Ladder
    Market Night Ocean Piano Queen River School Tower Umbrella Village Winter Yacht Zebra
    Apple Balloon Cannon Dragon Eagle Factory Glass Hotel Ice Jacket Knight Lemon Museum Nest
    Orange Passport Quarry Rainbow Salt Theater Uniform Vampire Wheel Bread Cactus Dentist
    Egypt Fire Giant Harbor Ink Jazz Kangaroo Library Moon Newspaper Opera Pocket Radio Spider
    Teacher Butter Chess Dance Echo Farm Gold Helmet Insect Judge King Lamp Medicine Noodle
    Oven Paper Rope Snow Train Vacation Wedding Airport Battery Coffee Detective Earthquake
    Festival Gravity Horizon Invention Kiss Lightning Mountain Nurse Olympics Prison Race
    Satellite Tattoo Tiger Tree Wizard Barber Cheese Drum Fashion Grandmother Hunter Lottery
    Marble Parade Puzzle Recipe Sailor Soap Statue Sugar Sword Taxi Temple Tent Treaty Wine
    Wolf Alarm Bakery Beard Cave Chain Curtain Dream Fossil Leather Lighthouse Oil Perfume
    Pyramid Sand Secret Steam Stage Telescope Throne Trophy Vault Wool`),
  de: GERMAN,
};

export const LANGUAGES = [['en', 'English'], ['de', 'Deutsch']];
export const homeLanguage = () => lang;
