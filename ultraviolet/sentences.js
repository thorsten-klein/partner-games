// Parts of silly sentences: who, does, how, what.
const list = (text) => text.split('|').map((part) => part.trim());
const plain = (text) => list(text).map((part) => ({ text: part }));
// Gender of the noun, for German endings.
const nouns = (text) => list(text).map((part) => {
  const [gender, noun] = part.split(':');
  return { text: noun, gender };
});

export const SENTENCES = {
  en: [
    plain(`A witch | An astronaut | A penguin | The dentist | A pirate | Grandma | A snowman | A robot | The king |
      A clown | A shark | An octopus | A vampire | A cowboy | A baby | A dinosaur | A mermaid | The postman | A chicken |
      A ninja | A giraffe | A ghost | Santa | A caveman | A hedgehog | A superhero | A spider | An angel | A knight |
      A cat | A snail | A wizard | An elephant | A mummy | A chef | A frog`),
    plain(`buries | kisses | juggles | eats | rides | paints | throws | steals | hugs | washes | climbs on | shaves |
      feeds | kicks | carries | marries | cooks | dreams of | photographs | sits on | pulls | repairs | chases | licks |
      waters | blows up | sells | wakes up | irons | dances with | cuts | hides behind | lifts | sings to | wears | follows`),
    plain(`giant | tiny | burning | hairy | frozen | flying | sad | striped | melting | explosive | round | angry |
      sleeping | smelly | broken | shiny | square | dotted | wet | spiky | happy | upside-down | long | drunk | muscular |
      crowned | thin | bearded | electric | loud | falling | fat | poisonous | curly | invisible | two-headed`),
    plain(`volcano | cake | bicycle | toilet | cactus | umbrella | guitar | tractor | snowball | sausage | piano | rocket |
      banana | moustache | castle | shoe | telephone | mushroom | whale | hot-air balloon | bed | clock | egg | trumpet |
      tree | fish | car | hat | bathtub | pizza | skeleton | cow | moon | lamp | treasure chest | snake`),
  ],
  de: [
    plain(`Eine Hexe | Ein Astronaut | Ein Pinguin | Die Zahnärztin | Ein Pirat | Oma | Ein Schneemann | Ein Roboter |
      Der König | Ein Clown | Ein Hai | Ein Krake | Ein Vampir | Ein Cowboy | Ein Baby | Ein Dino | Eine Meerjungfrau |
      Der Postbote | Ein Huhn | Ein Ninja | Eine Giraffe | Ein Gespenst | Der Weihnachtsmann | Ein Höhlenmensch |
      Ein Igel | Ein Superheld | Eine Spinne | Ein Engel | Ein Ritter | Eine Katze | Eine Schnecke | Ein Zauberer |
      Ein Elefant | Eine Mumie | Ein Koch | Ein Frosch`),
    plain(`vergräbt | küsst | jongliert | isst | reitet | bemalt | wirft | klaut | umarmt | wäscht | besteigt | rasiert |
      füttert | tritt | trägt | heiratet | kocht | sucht | fotografiert | zersägt | zieht | repariert | jagt | leckt |
      gießt | sprengt | verkauft | weckt | bügelt | bestaunt | schneidet | versteckt | hebt | besingt | kitzelt | verfolgt`),
    plain(`riesig | winzig | brennend | haarig | gefroren | fliegend | traurig | gestreift | schmelzend | explosiv | rund |
      wütend | schlafend | stinkend | kaputt | glänzend | eckig | gepunktet | nass | stachelig | fröhlich | umgedreht |
      lang | betrunken | muskulös | gekrönt | dünn | bärtig | elektrisch | laut | fallend | dick | giftig | lockig |
      unsichtbar | zweiköpfig`),
    nouns(`m:Vulkan | f:Torte | n:Fahrrad | n:Klo | m:Kaktus | m:Regenschirm | f:Gitarre | m:Traktor | m:Schneeball |
      f:Wurst | n:Klavier | f:Rakete | f:Banane | m:Schnurrbart | f:Burg | m:Schuh | n:Telefon | m:Pilz | m:Wal |
      m:Heißluftballon | n:Bett | f:Uhr | n:Ei | f:Trompete | m:Baum | m:Fisch | n:Auto | m:Hut | f:Badewanne |
      f:Pizza | n:Skelett | f:Kuh | m:Mond | f:Lampe | f:Schatztruhe | f:Schlange`),
  ],
};

const ENDINGS = { m: ['einen', 'en'], f: ['eine', 'e'], n: ['ein', 'es'] };

export function sentence(lang, [who, does, how, what]) {
  if (lang === 'de') {
    const [article, ending] = ENDINGS[what.gender];
    return `${who.text} ${does.text} ${article} ${how.text}${ending} ${what.text}.`;
  }
  return `${who.text} ${does.text} ${/^[aeiou]/.test(how.text) ? 'an' : 'a'} ${how.text} ${what.text}.`;
}
