// Words for all word games.
import { BIG_GERMAN } from './words-de.js';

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
  de: split(`
    Gitarre Sumpf Eingang Film Plastik Spiegel Sturm Brücke Kerze Pirat Motor Garten Schatten
    Krone Wüste Knopf Wal Uhr Brief Vulkan Kissen Hammer Zirkus Honig Rakete Maske Insel Nadel
    Donner Burg Arzt Feder Magnet Pfeffer Roboter Seide Tunnel Geige Fenster Anker Korb Kamera
    Diamant Elefant Wald Gespenst Krankenhaus Eisen Dschungel Küche Leiter Markt Nacht Ozean
    Klavier Königin Fluss Schule Turm Regenschirm Dorf Winter Yacht Zebra Apfel Ballon Kanone
    Drache Adler Fabrik Glas Hotel Eis Jacke Ritter Zitrone Museum Nest Orange Reisepass
    Steinbruch Regenbogen Salz Theater Uniform Vampir Rad Brot Kaktus Zahnarzt Ägypten Feuer
    Riese Hafen Tinte Jazz Känguru Bibliothek Mond Zeitung Oper Tasche Radio Spinne Lehrer
    Butter Schach Tanz Echo Bauernhof Gold Helm Insekt Richter Lampe Medizin Nudel Ofen Papier
    Seil Schnee Zug Urlaub Hochzeit Flughafen Batterie Kaffee Detektiv Erdbeben Festival
    Schwerkraft Horizont Erfindung Kuss Blitz Berg Olympia Gefängnis Rennen Satellit Tattoo
    Tiger Baum Zauberer Friseur Käse Trommel Mode Großmutter Jäger Lotterie Marmor Parade
    Puzzle Rezept Matrose Seife Statue Zucker Schwert Taxi Tempel Zelt Vertrag Wein Wolf Wecker
    Bäckerei Bart Höhle Kette Vorhang Traum Fossil Leder Leuchtturm Öl Parfüm Pyramide Sand
    Geheimnis Dampf Bühne Teleskop Thron Pokal Tresor Wolle`),
};

WORDS.big = BIG_GERMAN;

export const LANGUAGES = [['en', 'English'], ['de', 'Deutsch']];
// For games that only need many words.
export const WORD_LISTS = [...LANGUAGES, ['big', 'Deutsch, 2500 words']];
export const homeLanguage = () => (navigator.language.startsWith('de') ? 'de' : 'en');
