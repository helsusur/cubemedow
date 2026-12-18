# Cubemeadow

An original, browser-based voxel sandbox game. No build step: open `index.html` (or host the repo on GitHub Pages).

## What's in it
- **World:** infinite seeded terrain with 4 biomes (plains, forest, desert, tundra), rivers, oceans and lakes with swimmable water, caves and caverns, lava pools, ore (Sun Ore, Skygem Ore), cacti, flowers, tall grass, trees
- **Villages:** huts, farms and wells with Wanderfolk villagers (trade 1 Sun Ore for 3 Bread)
- **Emberdeep:** a second dimension (lava lakes, glowing rock, floating Wisps). Build a 4x5 Nightglass frame to open a gate.
- **Modes:** Creative (infinite blocks, flying) and Survival (health, hunger, drowning, fall/lava/fire damage, mining time, drops, respawn)
- **Crafting + furnace:** E opens the inventory and crafting list. Furnace smelts sand, cobble, dirt, gravel and raw meat (needs a log or planks as fuel in survival)
- **Farming:** plant Seeds on grass or dirt, they ripen over time, harvest for Bread
- **Combat:** Ember Blade; mobs are Pips (passive), Bonewalkers (hostile at night and in dark caves) and Wisps (throw fire orbs)
- **Circuits:** Lever -> Spark Conduit -> Lamp
- **Lighting:** day/night with sun and moon, dark caves, torches, lava and lamps give off light
- **Music + sound:** an original generative soundtrack that changes with the day, night, caves and Emberdeep, plus sound effects (all synthesized, no audio files). M toggles music.
- **Touch support:** on-screen stick, look-drag and buttons on phones and tablets
- **Camera angles:** F5 cycles first person / third person back / third person front
- **Skins:** shirt, pants, skin tone and hat, visible to other players
- **Multiplayer by room code** (peer-to-peer): Host Game gives a 6-character code, friends type it in Join Game. Block edits, positions, skins and dimensions sync.
- **Saving:** autosave every 15 s and on pause/close (localStorage) plus Export/Import. Stores both dimensions, mode, inventory, health and hunger.
- **Speed:** a service worker caches the game and its libraries so later loads are fast and work offline; the game keeps generated chunks in memory and pre-generates the area around you on load.

## Controls
| Key | Action |
|-----|--------|
| WASD / Space / Shift | Move / jump (swim up) / sprint |
| Double-tap Space or F | Fly (creative only), C = down |
| Left click | Break / attack (hold to mine in survival) |
| Right click | Place / use / eat / plant / flip lever / smelt / talk |
| 1-9, wheel | Hotbar |
| E | Inventory and crafting |
| F5 | Camera angle |
| M | Music on/off |
| F3 | Debug overlay |
| Esc | Pause menu |

## Multiplayer notes
- Uses WebRTC through the free PeerJS signalling service, so everyone needs internet.
- The host's browser is the server: if the host leaves, the game ends for guests.
- Guests play in the host's world and cannot save; their own save is untouched.
- Mobs run separately on each player's computer (they are not shared).
- Some strict networks (school/corporate firewalls) block peer-to-peer connections.

## Files
`index.html`, `style.css`, `noise.js`, `blocks.js`, `world.js`, `audio.js`, `mobs.js`, `save.js`, `net.js`, `main.js`, `sw.js`
