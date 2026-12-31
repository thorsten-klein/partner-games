# Partner games

Small browser games for players in the same room. There is no game server.

- [Landmarks](landmarks/): a word game for 2 or more players.

## Play

1. Put this folder on a host with https, for example GitHub Pages.
2. The host opens `landmarks/`. The page shows a QR code.
3. A player scans it with the phone camera and enters a name.
4. The player's phone shows a reply code. The host's camera reads it.
5. Repeat for each player. Then start.

All devices must be in the same wifi. Some guest wifis block links between
devices. Those do not work.

Keep the page open on the host. If a player drops out, use “Add player” and
scan again.

## Run on your computer

```sh
npm start   # needs Python 3
npm test    # needs Node
```

Open `http://localhost:8000/landmarks/`. Enter your computer's wifi address on
the page, so the QR code works for phones. The host must use `localhost` or
https. Browsers block the camera on other addresses.

## Code

- `shared/link.js`: WebRTC link and short codes
- `shared/qr.js`: draws and reads QR codes
- `shared/pairing.js`: pairing screens for any game
- `landmarks/rules.js`: game rules

The host's device runs the game. Only the guide gets the map.

Landmarks is a fan version of the board game by Rodrigo Rego and Danilo Valente
(Floodgate Games). Icons and word lists are our own. Team mode is not included.
