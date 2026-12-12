# עיר השירותים (Service City)

A co-op chaos game in the Overcooked genre for the Tikshuv 11th-grade course, unit 8: lessons 27-29 (ports, TCP and UDP, DNS, HTTP/HTTPS, FTP, mail, DHCP).
One to four players share one computer. Empty seats are filled by bots.

The floating city "עננה" has 11 islands. Each island is one lesson:
- **The ruler's lesson:** the ruler teaches inside the island itself. Every player answers the checks with their own keys.
- **The shift:** the mini-game, with three levels (bronze, silver and gold).
- **The ruler's challenge:** 7 questions. A player who answers 5 or more correctly (70%) gets the key that opens the next island.

| # | Island | Topic | What you do |
|---|---|---|---|
| 1 | נמל הרציפים | Ports | Sort crates onto the dock with the right port number |
| 2 | גשר לחיצת היד | TCP handshake | SYN, SYN-ACK, ACK on the beat build the bridge |
| 3 | מסילת המקטעים | Segments and acks | Put segments back in order and ring the ACK bell |
| 4 | אצטדיון השידור החי | UDP | Live broadcast: late is better thrown away |
| 5 | הספרייה התלויה | DNS | Root, then TLD, then domain; cache; fake answers |
| 6 | שדרת הדפים | HTTP/HTTPS | Build requests, lock them against the eavesdropper |
| 7 | מגדל ההובלה | FTP | Control channel 21, data channel 20, TFTP |
| 8 | מרכז הדואר המרחף | SMTP, POP3, IMAP | Sort letters by domain, sync IMAP, throw spam in the bin |
| 9 | תחנת הרכבל | DHCP | DORA, leases, APIPA, relay |
| 10 | מגדל הבקרה | DHCP in a router | Put the commands in the right order: pool, network, default-router |
| 11 | המרכזייה | Everything together | DHCP, then DNS, then TCP, then HTTPS, then server 443 |

The frame around the islands:
- A map with a hovercraft.
- A garage with hats and paint.
- An album of hidden cards (one on every island).
- Ruler hats, won at gold.
- Free time is capped at 10 minutes on the map, then a "maintenance window" flies you to the next island.

Progress is saved in the browser (localStorage) for each player name.

## Controls (keyboard and mouse only, no gamepad needed)
| Player | Move | Grab (hold to throw) | Work | Dash |
|---|---|---|---|---|
| A | WASD | E | R | Q |
| B | Arrows | . | , | / |
| C | IJKL | O | P | U |
| D | Numpad 8456 | 9 | + | 7 |
| Mouse | Left click walks | Right click | Hold right | Middle |

Gamepads also work (A grab, X work, B dash). Esc pauses.

## Run locally
    npm install
    npm run dev      # http://localhost:5216/

Test hooks:

    ?crew=kbA,kbB&bots=1&island=N&level=0..2&mode=play|lesson|quiz&auto&all&speed=4

- `auto`: everyone plays as a bot and answers on their own.
- `all`: opens every island.
- `speed`: simulation steps per frame, for slow test browsers.

To run one island automatically against the preview build: `bash tools/runisl.sh N`

Built with Three.js, TypeScript and Vite. The characters and stations were modelled in Blender (`art/blender`, list in `art/ASSETS.md`). Music and sound are synthesised in code (`src/core/audio.ts`).
