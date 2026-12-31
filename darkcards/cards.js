// Our own cards. "_" is the gap. For adults, but never against groups of people.
const lines = (text) => text.trim().split('\n').map((line) => line.trim());
const prompts = (text) => lines(text).map((line) => ({ text: line, pick: Math.max(1, line.split('_').length - 1) }));

export const CARDS = {
  en: {
    prompts: prompts(`
      My therapist says I must stop thinking about _.
      The new perfume by a famous star smells like _.
      Grandpa's last words were: "Never trust _."
      Our marriage was fine until _.
      What did I find under the hotel bed? _.
      Science has proved it: _ makes you live longer.
      Kids today do not know the joy of _.
      I got fired because of _.
      The museum of modern art now shows _.
      On our first date we talked only about _.
      Step 1: _. Step 2: _. Step 3: profit.
      What keeps me awake at 3 a.m.? _.
      The airline says sorry for _ on board.
      My superpower? _.
      This year's Christmas dinner was ruined by _.
      The autopsy showed clear signs of _.
      The new yoga trend: _ with a view.
      What is that smell? _.
      In my will I leave you _.
      The doctor put on his gloves and said: "Time for _."
      Nothing says "I love you" like _.
      The secret ingredient of my chili is _.
      I never knew true fear until I met _.
      Our start-up is like a taxi app, but for _.
      The funeral got weird when someone brought _.
      _: now in family size.
      What do aliens think of us? They saw _ and left.
      My autobiography is called "_ and Me".
      I swapped _ for _ and never looked back.
      Breaking news: man arrested with _ in his trousers.`),
    answers: lines(`
      a surprisingly warm toilet seat
      Grandma's secret browser history
      an urn that is not quite empty
      crying in the supermarket
      a lifetime supply of expired yogurt
      one single hairy meatball
      the last shred of my dignity
      a midlife crisis on a scooter
      passive-aggressive sticky notes
      naked gardening
      an open casket with a photo booth
      a clown who does house calls
      gas station sushi
      the wrong hole in the pyjamas
      a cactus used as a pillow
      three raccoons in a wedding dress
      an awkward hug that lasts too long
      sending it to the family chat by mistake
      a mild case of death
      my ex and their new, better looking dog
      the sound of wet socks
      a discount vasectomy
      an emotional support chainsaw
      licking the battery to see if it works
      two minutes of disappointing passion
      a taxidermy hamster named Kevin
      dying alone, but with good wifi
      an unpaid internship in hell
      the forbidden drawer
      a sauna full of tax advisers
      eating the candle because it smelled of vanilla
      a coffin with cup holders
      a motivational speech from a goose
      a used bandage in the salad
      the neighbours and their very loud Sunday
      waxing the wrong area
      a romantic weekend at the landfill
      my collection of toenails
      a ghost with commitment issues
      farting in a full elevator
      a piñata filled with bills
      an inflatable mother-in-law
      reading the comments
      a very personal tattoo with a spelling mistake
      sweating in places I did not know I had
      a cult with a really good buffet
      drinking alone, but with a paper umbrella
      a suspicious stain in the shape of a duck
      the cold hands of the doctor
      an exorcism for the printer
      being left on read by my own mother
      a hearse with a party horn
      warm mayonnaise
      a strip show at the retirement home
      feelings
      lying about having read the terms
      a swim in the hotel pool at noon, after all the kids
      a knife with sentimental value
      the slow death of my houseplants
      handcuffs without a key
      a very disappointed grandfather
      premature applause
      a burial at sea in a kiddie pool
      a parrot that heard everything
      unsolicited life advice
      an escape room without an exit
      two left feet, neither of them mine
      the skeleton in my actual closet
      cheap wine and worse decisions
      a haunted bidet
      a hug from someone holding a fish
      my browser tabs reading my eulogy
      a diet of wine and regret
      the kidney I sold for concert tickets
      a mime who screams at night
      googling my symptoms
      a threesome with two bored accountants
      the smell of a new grave in the morning
      a surprise party for someone who left
      pretending to work since 2009
      a bouncy castle at a funeral
      a love letter to the wrong boss
      an apology cake with "it was you" on it
      a gym membership older than my children
      my dentist's private photo album
      the devil, but as a life coach
      a sock with a dark past
      a bath in cold gravy
      an unexpected item in the bagging area
      a will written on a napkin
      falling asleep during the act
      a cat that knows what you did
      a colonoscopy with an audience
      dancing like the police is watching
      a second-hand toothbrush
      a midnight snack from the pet shop
      an honest obituary
      the great cheese incident
      too much tongue
      a slightly haunted baby monitor
      aggressive cuddling
      one last cigarette at the gas station
      silence, and then a wet slap
      a potato that looks like my ex
      the box we never talk about`),
  },
  de: {
    prompts: prompts(`
      Mein Therapeut sagt, ich soll aufhören, an Folgendes zu denken: _.
      Omas letzte Worte: "Vergesst mir nicht: _."
      Unsere Ehe lief gut. Dann kam: _.
      Was lag unter dem Hotelbett? _.
      Die Wissenschaft sagt: Das verlängert das Leben: _.
      Mein Kündigungsgrund: _.
      Neu im Museum für moderne Kunst: _.
      Einziges Thema beim ersten Date: _.
      Schritt 1: _. Schritt 2: _. Schritt 3: Gewinn.
      Was hält mich nachts um drei wach? _.
      Durchsage im ICE: "Grund für die Verspätung ist: _."
      Meine Superkraft? _.
      Das hat Weihnachten ruiniert: _.
      Der Gerichtsmediziner notiert: Todesursache: _.
      Der neue Wellness-Trend: _.
      Was riecht hier so? _.
      In meinem Testament steht für dich nur: _.
      Der Arzt zieht die Handschuhe an und sagt nur: "_."
      Nichts sagt so sehr "Ich liebe dich" wie das: _.
      Die Geheimzutat in Muttis Kartoffelsalat: _.
      Jetzt auch in der Familienpackung: _.
      Der Elternabend eskaliert. Thema: _.
      Bei der Beerdigung plötzlich: _.
      Unser Start-up in drei Worten: _.
      Der Nachbar beschwert sich schon wieder. Diesmal: _.
      Meine Autobiografie heißt: "_".
      Das Internet war eine gute Idee. Aber dann: _.
      Neu im Kleingartenverein verboten: _.
      Erst _, dann _. Typischer Dienstag.
      Mann am Flughafen festgenommen. In der Hose: _.`),
    answers: lines(`
      eine erstaunlich warme Klobrille
      Omas Browserverlauf
      eine nicht ganz leere Urne
      Weinen an der Supermarktkasse
      ein Lebensvorrat abgelaufener Joghurt
      eine einzelne haarige Frikadelle
      der letzte Rest meiner Würde
      eine Midlife-Crisis auf dem E-Roller
      ein passiv-aggressiver Zettel im Treppenhaus
      nackt im Schrebergarten
      ein offener Sarg mit Fotobox
      ein Clown, der Hausbesuche macht
      Sushi von der Tankstelle
      das falsche Loch im Schlafanzug
      ein Kaktus als Kopfkissen
      drei Waschbären im Brautkleid
      eine viel zu lange Umarmung
      aus Versehen in die Familiengruppe geschickt
      ein leichter Fall von Tod
      mein Ex und sein hübscherer Hund
      das Geräusch nasser Socken
      eine Vasektomie im Sonderangebot
      eine Kettensäge zur seelischen Unterstützung
      an der Batterie lecken, ob sie noch geht
      zwei Minuten enttäuschende Leidenschaft
      ein ausgestopfter Hamster namens Günther
      einsam sterben, aber mit gutem WLAN
      ein unbezahltes Praktikum in der Hölle
      die verbotene Schublade
      eine Sauna voller Steuerberater
      die Kerze essen, weil sie nach Vanille riecht
      ein Sarg mit Getränkehalter
      die Motivationsrede einer Gans
      ein gebrauchtes Pflaster im Salat
      die sehr lauten Nachbarn am Sonntag
      an der falschen Stelle gewachst
      ein romantisches Wochenende auf dem Wertstoffhof
      meine Sammlung von Zehennägeln
      ein Gespenst mit Bindungsangst
      ein Furz im vollen Aufzug
      eine Piñata voller Rechnungen
      eine aufblasbare Schwiegermutter
      die Kommentarspalte
      ein intimes Tattoo mit Rechtschreibfehler
      Schweiß an völlig neuen Stellen
      eine Sekte mit richtig gutem Buffet
      allein trinken, aber mit Schirmchen
      ein Fleck in Form einer Ente
      die kalten Hände des Arztes
      ein Exorzismus für den Drucker
      von der eigenen Mutter blockiert
      ein Leichenwagen mit Partyhupe
      warme Mayonnaise
      ein Strip im Seniorenheim
      Gefühle
      die AGB wirklich gelesen haben
      das Hotelbecken, nachdem alle Kinder drin waren
      ein Messer mit Erinnerungswert
      der langsame Tod meiner Zimmerpflanzen
      Handschellen ohne Schlüssel
      ein sehr enttäuschter Opa
      verfrühter Applaus
      eine Seebestattung im Planschbecken
      ein Papagei, der alles gehört hat
      ungefragte Lebenstipps
      ein Escape Room ohne Ausgang
      zwei linke Füße, beide nicht von mir
      die Leiche im Keller, wörtlich
      billiger Wein und schlechtere Entscheidungen
      ein Bidet, in dem es spukt
      eine Umarmung von jemandem mit Fisch in der Hand
      eine Grabrede mit PowerPoint
      eine Diät aus Wein und Reue
      die Niere, die ich für Konzertkarten verkauft habe
      ein Pantomime, der nachts schreit
      Symptome googeln
      ein Dreier mit zwei müden Buchhaltern
      der Duft eines frischen Grabes am Morgen
      eine Überraschungsparty ohne Gast
      seit 2009 nur so tun, als ob
      eine Hüpfburg auf der Beerdigung
      der Liebesbrief an den falschen Chef
      ein Kuchen mit der Aufschrift "Du warst es"
      das Fitnessabo, älter als meine Kinder
      das private Fotoalbum meines Zahnarztes
      der Teufel als Lebensberater
      eine Socke mit dunkler Vergangenheit
      ein Bad in kalter Bratensoße
      ein unerwarteter Gegenstand im Darm
      ein Testament auf einem Bierdeckel
      mittendrin eingeschlafen
      eine Katze, die weiß, was du getan hast
      eine Darmspiegelung mit Publikum
      tanzen, als ob die Polizei zuschaut
      eine Zahnbürste aus zweiter Hand
      ein Mitternachtssnack aus der Zoohandlung
      eine ehrliche Todesanzeige
      der große Käse-Vorfall
      zu viel Zunge
      ein Babyfon mit fremder Stimme
      aggressives Kuscheln
      eine letzte Zigarette an der Zapfsäule
      Stille, und dann ein nasses Klatschen
      eine Kartoffel, die aussieht wie mein Ex
      die Kiste, über die wir nie reden`),
  },
};
