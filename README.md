<img src="logo.svg" alt="Partner Games logo" width="140">

# Partner Games

**Play now: <https://thorsten-klein.github.io/partner-games/>**

Browser games for players in the same room. No game server, no account.

| Game | Players |
| --- | --- |
| Landmarks | 2–10 |
| The Mind | 2–4 |
| Bomb Busters | 2–5 |
| Hanabi | 2–5 |
| Codenames Duet | 2–8 |
| Just One | 3–7 |
| The Crew | 2–5 |
| The Gang | 3–6 |
| So Kleever | 2–6 |
| Sky Team | 2 |
| The Game | 2–5 |
| Tippi Toppi | 2–4 |
| Mysterium | 2–7 |
| Ultraviolet (team or each for yourself) | 2–6 |
| Dixit (against each other) | 3–8 |
| Belratti | 3–7 |
| Paleo | 2–4 |
| Roll for Adventure | 2–4 |
| Bandido | 2–4 |
| Bandida | 2–4 |
| The Crew: Mission Deep Sea | 2–5 |
| Kompromat (against each other) | 2 |
| Targi (against each other) | 2 |
| Dark Cards (against each other, for adults) | 3–8 |
| Meme Cards (against each other) | 3–8 |

## Play

1. Put this folder on a host with https, for example GitHub Pages.
2. One player opens the page. It shows a QR code.
3. The others scan it with the phone camera and enter a name.
4. The host chooses a game and adjusts its rules.

There are two ways to connect. The host picks one on the first screen.

- **Via Internet** (default): all players scan the same code, also at the same
  time. The free [PeerJS](https://peerjs.com) server helps the devices to find
  each other.
- **Offline Pairing:** works without any server. Each phone shows a response
  code. The host scans it with “Scan QR code”. No camera? Copy or share the
  codes as text. One code is for one player. Then a new code shows up.

In both ways all devices must be in the same wifi. Some guest wifis block
links between devices. Those do not work.

You can refresh the page at any time. Players come back without a new scan.
If that fails, for example after a long phone lock, scan the code again.

Someone has to leave? Their place can stay free. The next person who joins
takes it over. The game history keeps your games. You can continue them later,
or export a game as a file and import it on another device.

### Good to know

- **Computer players:** add them on the first screen. They play every game, so
  you can also play alone. They only use what a person in their seat may know.
- **Chat:** everyone at the table can read it. Computer players explain their
  decisions there.
- **History:** the clock button shows what happened so far.
- **Notes:** the pencil marks cards, words or players with a color and a short
  text. Only you see it.
- **Extra help:** each game has more help, like "Open cards" in The Game. All of
  it is off at first. Turn it on before or during a game.
- **Take back a move:** the host can turn this on.
- **Settings in a game:** the settings button shows the rules of this game. Grey
  rules can only change before a new game.
- **Show details:** in Dixit and Mysterium you can see each picture as big as
  the screen, and select it there.
- **Language:** English or German, in the settings. Each player can choose.
- **Zoom:** the buttons in the left bottom corner make the board bigger or
  smaller.
- **No agreement?** In games where all pick one field, the host can name a
  player who decides.
- **Own pictures:** Dixit can use pictures from your device. Only
  your players see them. Computer players need our pictures.

## Run on your computer

```sh
npm start   # needs Python 3
npm test    # needs Node
```

The browser tests play all games by touch. They use their own servers on your
computer, never the public PeerJS server.

```sh
npm install
npx playwright install chromium firefox webkit   # only once
npm run test:browser
npx playwright test --project=portrait -g hanabi  # only one game
```

GitHub runs all tests after each push, see `.github/workflows/test.yml`.

Open `http://localhost:8000/`. Phones cannot open `localhost`, so this is only
for trying it out. To play with phones, use a host with https.

## Code

- `main.js`: connects players, shows the menu, runs the chosen game
- `games.js`: list of games
- `shared/link.js`: direct link between two browsers (WebRTC)
- `shared/lifeline.js`: brings a link back after a refresh
- `shared/pairing.js`: QR code screens
- `shared/saves.js`: history, export, import and free places
- `shared/screen.js`: draws game screens and sends actions
- `shared/room.js`: “Via Internet”, with PeerJS
- `shared/dreams.js`: draws the pictures for Dixit and Mysterium
- `dixit/themes/`, `mysterium/themes/`: painted picture sets, see below
- `shared/judge.js`: rules for Dark Cards and Meme Cards
- `shared/bots.js`: runs the computer players
- `shared/chat.js`: the chat
- `shared/story.js`: the list of what happened in a game
- `shared/notes.js`: private notes, kept on the device
- `shared/extras.js`, `<game>/extras.js`: the extra help
- `shared/device.js`: sound, big pictures and other settings of one device
- `shared/lang.js` and `shared/de/`: the German texts
- `<game>/rules.js`: rules, without any page code
- `<game>/game.js`: options, help text and screen
- `<game>/bot.js`: how a computer player thinks
- `tests/browser/`: tests in real browsers

The host's device runs the game. Each player only gets what they may see.

### Add a game

1. Make a folder with `rules.js`, `game.js`, `bot.js`, `logo.svg` and `rules.test.js`.
2. Add it to `games.js`.
3. Add the German texts in `shared/de/`. A test lists what is missing.
4. Add a step for it in `tests/browser/people.js`.

The tests include test players. They play whole games and only use their own view.

## New pictures for Mysterium or Dixit

Each theme has its own folder, like `mysterium/themes/manor/`. Each card has a
picture and a text with its prompt: `vision/001.webp` and `vision/001.txt`.
Mysterium has the folders `character`, `location`, `object` and `vision`. A theme
may leave some out. Dixit only has `card`.

1. Put pictures like `vision-001.jpg` in one folder, and the texts in another.
2. Run `node tools/cards.js mysterium/themes/<name> <pictures> <texts>`. It needs
   ImageMagick.
3. Persons, places and items need a `Name:` and a `German:` line in their text.
   Then run `node tools/cards.js mysterium/themes/<name>` again.
4. Add the theme to `mysterium/themes/index.js`.

Computer players use the texts to know what is on a picture.

## Notes

These are free fan versions with our own look, words and missions. If you like a
game, buy the real one. The big German word list comes from
[Bloombine](https://github.com/thorsten-klein/bloombine). The Crew has all 50 missions, Bomb Busters has 1 to 42.
Not included: team mode in Landmarks, missions 43 to 66 of Bomb Busters, and the
original cards of Dixit and Mysterium. The painted pictures are made with AI.

## License

[MIT](LICENSE). The font and the QR code libraries have their own licenses. See
`shared/fonts` and `shared/vendor`.
