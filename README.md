<img src="logo.svg" alt="Partner Games logo" width="140">

# Partner Games

**Play now: <https://thorsten-klein.github.io/partner-games/>**

Cooperative browser games for players in the same room. No game server, no account.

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

## Play

1. Put this folder on a host with https, for example GitHub Pages.
2. One player opens the page. It shows a QR code.
3. The others scan it with the phone camera and enter a name.
4. Each phone then shows a response code. The host scans it with “Scan QR code”.
   No camera? Copy or share the codes as text.
5. The host chooses a game and adjusts its rules.

All devices must be in the same wifi. Some guest wifis block links between
devices. Those do not work.

You can refresh the page at any time. Players come back without a new scan.
If that fails, for example after a long phone lock, scan the code again.

Someone has to leave? Their place can stay free. The next person who joins
takes it over. The game history keeps your games. You can continue them later,
or export a game as a file and import it on another device.

## Run on your computer

```sh
npm start   # needs Python 3
npm test    # needs Node
```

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
- `<game>/rules.js`: rules, without any page code
- `<game>/game.js`: options, help text and screen

The host's device runs the game. Each player only gets what they may see.

### Add a game

1. Make a folder with `rules.js`, `game.js`, `logo.svg` and `rules.test.js`.
2. Add it to `games.js`.

The tests include test players. They play whole games and only use their own view.

## Notes

These are free fan versions with our own look, words and missions. If you like a
game, buy the real one. Not included: team mode in Landmarks, equipment cards in
Bomb Busters, the original missions of The Crew and extra cards in The Gang.

## License

[MIT](LICENSE). The font and the QR code libraries have their own licenses. See
`shared/fonts` and `shared/vendor`.
