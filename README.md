# Cubemeadow

An original, browser-based voxel sandbox game. No build step: open `index.html` (or host the repo on GitHub Pages).

## Features
- Infinite seeded terrain: grass, beaches, snowy peaks, gravel patches, sun ore, trees, day/night cycle
- **Emberdeep**: a second dimension (a glowing cavern world with a floor, ceiling, stalactites and lumen crystals)
- **Gates**: build a 4 wide x 5 tall frame of Nightglass (2x3 hole inside). Placing the last block lights it. Stand inside for about 1.5 seconds to travel. Breaking a frame block collapses the gate.
- 26 block types and an inventory (press E)
- Flying: double-tap Space (or press F). Space = up, C = down, Shift = faster
- **Multiplayer by room code** (peer-to-peer, no server): one player clicks Host Game and shares the 6-character code, friends click Join Game and type it. Block edits, positions and dimensions sync live.
- **Progress saving**: autosave every 15 s and on pause/tab close (localStorage), plus Export/Import of save files. Saves include both dimensions, the hotbar and your position.

## Controls
| Key | Action |
|-----|--------|
| WASD / Space / Shift | Move / jump / sprint |
| Double-tap Space or F | Toggle fly (Space up, C down) |
| Left / Right / Middle click | Break / place / pick block |
| 1-9 or mouse wheel | Select hotbar slot |
| E | Open the block inventory |
| F3 | Debug overlay |
| Esc | Pause menu (save, export, import, multiplayer) |

## Multiplayer notes
- Uses WebRTC through the free PeerJS signalling service, so everyone needs internet access.
- The host's browser is the server: if the host leaves, the game ends for guests.
- Guests play in the host's world. Their own saved world is not touched, and guests cannot save.
- Some strict networks (school/corporate firewalls) block peer-to-peer connections.

## Files
`index.html`, `style.css`, `noise.js`, `blocks.js`, `world.js`, `save.js`, `net.js`, `main.js`
