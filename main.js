// Cubemeadow v3: rendering, input (keyboard/mouse/touch), physics, survival, mobs, dimensions,
// circuits, crafting, multiplayer glue, audio hooks and saving.
(function () {
  const RD = 6, DAY_LENGTH = 600, REACH = 5.5, HALF = 0.3, HEIGHT = 1.8;
  const TOUCH = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
  const TONES = ['#f0c8a0', '#d9a577', '#a9744f', '#6f4a30', '#f3dcc8', '#8fbf8f'];
  const CREATIVE_HOTBAR = [B.GRASS, B.DIRT, B.STONE, B.PLANKS, B.GLASS, B.TORCH, B.NIGHTGLASS, B.LUMEN, I.BLADE];
  const $ = (id) => document.getElementById(id);
  const fl = Math.floor;
  if (TOUCH) document.body.classList.add('touch');

  // ---------- renderer / scene ----------
  const canvas = $('game');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(75, 1, 0.05, RD * CS * 1.6);
  camera.rotation.order = 'YXZ';
  scene.fog = new THREE.Fog(0x8cc4ee, RD * CS * 0.55, RD * CS * 0.95);

  const atlas = makeAtlas();
  const tex = new THREE.CanvasTexture(atlas);
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter;
  const dayU = { value: 1 };
  function patch(mat) {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uDay = dayU;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 aLight;\nuniform float uDay;')
        .replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_COLOR\nvColor.xyz = vColor.xyz * uDay + aLight;\n#endif');
    };
  }
  const material = new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, alphaTest: 0.5 });
  const waterMat = new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, transparent: true, opacity: 0.62, depthWrite: false });
  patch(material); patch(waterMat);

  const outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)), new THREE.LineBasicMaterial({ color: 0x000000 }));
  outline.visible = false; scene.add(outline);
  const sunMesh = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), new THREE.MeshBasicMaterial({ color: 0xfff2a8, fog: false, depthWrite: false }));
  const moonMesh = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshBasicMaterial({ color: 0xdfe6f5, fog: false, depthWrite: false }));
  scene.add(sunMesh); scene.add(moonMesh);
  Mobs.init(scene);

  function resize() {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize); resize();

  // ---------- state ----------
  let world = null, dimEdits = { 0: {}, 1: {} };
  const meshes = new Map(), remotes = new Map();
  const p = { x: 8.5, y: 40, z: 8.5, yaw: 0, pitch: 0, vy: 0, onGround: false, fly: false };
  const stats = { hp: 20, food: 20, air: 10, hurtT: 0, foodT: 0, regenT: 0, starveT: 0, lavaT: 0, drownT: 0 };
  let mode = 'creative', inv = {}, hotbar = CREATIVE_HOTBAR.slice();
  let slot = 0, gameTime = 0.25, hit = null, breakCd = 0, mouseL = false, autosaveT = 0, atkCd = 0;
  let invOpen = false, guestMode = false, lastSpace = 0, paused = true, camMode = 0, warm = 0;
  let portalTimer = 0, portalLock = false, peakY = 40, prevGround = false, prevWater = false, stepT = 0;
  let cropT = 0, spawnT = 0, moodT = 0, bobT = 0;
  const brk = { key: '', t: 0 };
  const keys = {}, joy = { x: 0, y: 0, sprint: false };

  // ---------- UI ----------
  const menu = $('menu'), hud = $('hud'), status = $('status'), toast = $('toast'), debugEl = $('debug');
  const hotbarEl = $('hotbar'), invEl = $('inventory'), fx = $('portalfx'), mpHud = $('mp-hud');
  const hurtfx = $('hurtfx'), waterfx = $('waterfx'), barsEl = $('bars'), brkBar = $('breakbar'), brkFill = $('breakfill');
  const slotEls = [];

  function iconCanvas(id, size) {
    const cv = document.createElement('canvas'); cv.width = cv.height = size;
    const cg = cv.getContext('2d'); cg.imageSmoothingEnabled = false;
    if (id >= 100) drawItemIcon(cg, id, size);
    else { const t = BLOCKS[id].side; cg.drawImage(atlas, (t % ATLAS_N) * TILE, Math.floor(t / ATLAS_N) * TILE, TILE, TILE, 0, 0, size, size); }
    return cv;
  }
  const has = (id, n) => mode === 'creative' || (inv[id] || 0) >= (n || 1);
  function give(id, n) { if (mode === 'survival') inv[id] = (inv[id] || 0) + n; renderHotbar(); }
  function consume(id, n) { if (mode === 'survival') inv[id] = Math.max(0, (inv[id] || 0) - (n || 1)); renderHotbar(); }

  function renderHotbar() {
    hotbarEl.innerHTML = ''; slotEls.length = 0;
    hotbar.forEach((id, i) => {
      const d = document.createElement('div'); d.className = 'slot' + (i === slot ? ' sel' : '');
      const ic = iconCanvas(id, 32); if (mode === 'survival' && !(inv[id] > 0)) ic.style.opacity = '0.3';
      d.appendChild(ic);
      const n = document.createElement('i'); n.textContent = i + 1; d.appendChild(n);
      if (mode === 'survival') { const c = document.createElement('b'); c.textContent = inv[id] || 0; d.appendChild(c); }
      d.onclick = () => selectSlot(i);
      hotbarEl.appendChild(d); slotEls.push(d);
    });
  }
  function selectSlot(i) { slot = (i + 9) % 9; slotEls.forEach((e, k) => e.classList.toggle('sel', k === slot)); }

  let barsKey = '';
  function renderBars() {
    const k = mode + stats.hp + '/' + stats.food + '/' + Math.ceil(stats.air);
    if (k === barsKey) return; barsKey = k;
    if (mode !== 'survival') { barsEl.innerHTML = ''; return; }
    let h = '<div class="bar">', f = '<div class="bar">';
    for (let i = 0; i < 10; i++) {
      const hv = stats.hp - i * 2, fv = stats.food - i * 2;
      h += `<span class="heart ${hv >= 2 ? 'full' : hv === 1 ? 'half' : 'empty'}">&#9829;</span>`;
      f += `<span class="food ${fv >= 2 ? 'full' : fv === 1 ? 'half' : 'empty'}">&#9679;</span>`;
    }
    let a = '';
    if (stats.air < 10) { a = '<div class="bar">'; for (let i = 0; i < 10; i++) a += `<span class="air ${stats.air > i ? 'full' : 'empty'}">&#9675;</span>`; a += '</div>'; }
    barsEl.innerHTML = h + '</div>' + f + '</div>' + a;
  }

  let toastTimer = 0;
  function showToast(msg) { toast.textContent = msg; toast.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('show'), 2200); }
  function setStatus(msg, bad) { status.textContent = msg; status.style.color = bad ? '#ff8a8a' : '#9be26b'; }

  // ----- skins -----
  function mySkin() { return { s: $('skinShirt').value, p: $('skinPants').value, t: +$('skinTone').value, h: +$('skinHat').value }; }
  try {
    const sv = JSON.parse(localStorage.getItem('cubemeadow_skin') || 'null');
    if (sv) { $('skinShirt').value = sv.s; $('skinPants').value = sv.p; $('skinTone').value = sv.t; $('skinHat').value = sv.h; }
  } catch (e) {}
  function myName() { return ($('name').value.trim() || 'Player').slice(0, 12); }
  try { $('name').value = localStorage.getItem('cubemeadow_name') || 'Player' + (10 + Math.floor(Math.random() * 90)); } catch (e) {}
  $('name').addEventListener('change', () => { try { localStorage.setItem('cubemeadow_name', myName()); } catch (e) {} });
  ['skinShirt', 'skinPants', 'skinTone', 'skinHat'].forEach((id) => $(id).addEventListener('change', () => {
    try { localStorage.setItem('cubemeadow_skin', JSON.stringify(mySkin())); } catch (e) {}
    rebuildSelf();
  }));

  function basic(c) { return new THREE.MeshBasicMaterial({ color: new THREE.Color(c) }); }
  function makeLabel(text) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
    const c = cv.getContext('2d'); c.font = 'bold 30px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const w = c.measureText(text).width + 24; c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect((256 - w) / 2, 10, w, 44);
    c.fillStyle = '#fff'; c.fillText(text, 128, 33);
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, fog: false }));
    spr.scale.set(1.6, 0.4, 1); spr.position.set(0, 2.3, 0); return spr;
  }
  function buildAvatar(sk, name) {
    const g = new THREE.Group();
    const mBody = basic(sk.s), mLegs = basic(sk.p), mSkin = basic(TONES[sk.t] || TONES[0]), mDark = basic('#222222');
    const box = (w, h, d, m, x, y, z) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); mesh.position.set(x, y, z); g.add(mesh); return mesh; };
    box(0.25, 0.7, 0.25, mLegs, -0.13, 0.35, 0); box(0.25, 0.7, 0.25, mLegs, 0.13, 0.35, 0);
    box(0.5, 0.7, 0.25, mBody, 0, 1.05, 0);
    box(0.2, 0.7, 0.2, mBody, -0.36, 1.05, 0); box(0.2, 0.7, 0.2, mBody, 0.36, 1.05, 0);
    box(0.46, 0.46, 0.46, mSkin, 0, 1.62, 0); box(0.3, 0.08, 0.02, mDark, 0, 1.64, -0.24);
    if (sk.h === 1) { box(0.5, 0.14, 0.5, mLegs, 0, 1.9, 0); box(0.5, 0.05, 0.2, mLegs, 0, 1.84, -0.3); }
    if (sk.h === 2) { const gold = basic('#f2c230'); box(0.5, 0.1, 0.5, gold, 0, 1.88, 0); [-0.18, 0, 0.18].forEach((x) => box(0.1, 0.16, 0.1, gold, x, 1.99, -0.18)); }
    if (name) g.add(makeLabel(name));
    return g;
  }
  let selfAvatar = null;
  function rebuildSelf() { if (selfAvatar) scene.remove(selfAvatar); selfAvatar = buildAvatar(mySkin(), null); selfAvatar.visible = false; scene.add(selfAvatar); }
  rebuildSelf();

  // ----- inventory + crafting panel -----
  const invGrid = $('invgrid'), craftList = $('craftlist');
  function allIds() {
    const ids = [];
    for (let id = 1; id < BLOCKS.length; id++) if (BLOCKS[id] && !BLOCKS[id].noplace) ids.push(id);
    for (const id in ITEMS) ids.push(+id);
    return ids;
  }
  function renderInventory() {
    invGrid.innerHTML = '';
    const ids = mode === 'creative' ? allIds() : allIds().concat([B.WIRE1, B.LEVER1, B.LAMP1].filter(() => false)).filter((id) => (inv[id] || 0) > 0);
    if (!ids.length) invGrid.innerHTML = '<p class="note">Nothing yet. Break blocks and defeat mobs to collect items.</p>';
    ids.forEach((id) => {
      const d = document.createElement('div'); d.className = 'islot'; d.title = itemName(id);
      d.appendChild(iconCanvas(id, 40));
      const s = document.createElement('span'); s.textContent = itemName(id) + (mode === 'survival' ? ' x' + inv[id] : ''); d.appendChild(s);
      d.onclick = () => { hotbar[slot] = id; renderHotbar(); Sound.sfx('click'); };
      invGrid.appendChild(d);
    });
    craftList.innerHTML = '';
    RECIPES.forEach((r) => {
      const ok = RECIPES && r[2].every(([id, n]) => has(id, n));
      const row = document.createElement('div'); row.className = 'recipe' + (ok ? '' : ' no');
      row.appendChild(iconCanvas(r[0], 28));
      const t = document.createElement('span'); t.textContent = `${itemName(r[0])} x${r[1]}  <-  ` + r[2].map(([id, n]) => `${itemName(id)} x${n}`).join(', '); row.appendChild(t);
      const b = document.createElement('button'); b.textContent = 'Craft'; b.disabled = !ok;
      b.onclick = () => { r[2].forEach(([id, n]) => consume(id, n)); give(r[0], r[1]); Sound.sfx('craft'); renderInventory(); };
      row.appendChild(b); craftList.appendChild(row);
    });
  }
  function openInventory() { invOpen = true; renderInventory(); if (TOUCH) invEl.classList.remove('hidden'); else document.exitPointerLock(); }
  function closeInventory() { invOpen = false; invEl.classList.add('hidden'); lockPointer(); }
  $('inv-close').onclick = closeInventory;

  function refreshMenu() {
    const mpOn = !!Net.role;
    $('btn-continue').disabled = !Save.exists() && !world;
    $('btn-continue').textContent = world ? 'Resume Game' : 'Continue World';
    $('btn-new').disabled = mpOn; $('btn-import').disabled = mpOn;
    $('btn-save').classList.toggle('hidden', !world || guestMode);
    $('btn-export').disabled = !Save.exists() && !world;
    $('btn-delete').disabled = !Save.exists() || mpOn;
    $('btn-host').disabled = mpOn; $('btn-join').disabled = mpOn;
    $('btn-leave').classList.toggle('hidden', !mpOn);
    $('btn-leave').textContent = Net.role === 'host' ? 'Stop Hosting' : 'Leave Game';
    $('codebox').classList.toggle('hidden', Net.role !== 'host'); $('codeval').textContent = Net.code;
    $('btn-mode').textContent = 'Mode: ' + (mode === 'creative' ? 'Creative' : 'Survival');
    $('btn-music').textContent = 'Music: ' + (Sound.on ? 'On' : 'Off');
    mpHud.classList.toggle('hidden', !mpOn);
    mpHud.textContent = mpOn ? `Room ${Net.code}  |  ${1 + remotes.size} online` : '';
  }

  // ---------- saving ----------
  function snapshot() {
    return {
      v: 3, seed: world.seed, dim: world.dim, time: gameTime, slot, hotbar, mode, inv, hp: stats.hp, food: stats.food, savedAt: Date.now(),
      player: { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, fly: p.fly }, dims: dimEdits,
    };
  }
  function saveNow(quiet) {
    if (!world || guestMode) return false;
    const ok = Save.write(snapshot());
    if (!quiet) showToast(ok ? 'World saved' : 'Save failed (storage full?)');
    return ok;
  }

  // ---------- world lifecycle ----------
  function clearMeshes() {
    meshes.forEach((m) => { [m.mesh, m.wmesh].forEach((x) => { if (x) { scene.remove(x); x.geometry.dispose(); } }); });
    meshes.clear();
  }
  function applyDimLook() {
    if (world.dim === 1) { scene.fog.near = RD * CS * 0.2; scene.fog.far = RD * CS * 0.7; }
    else { scene.fog.near = RD * CS * 0.55; scene.fog.far = RD * CS * 0.95; }
  }
  function unstick() { for (let i = 0; i < 80 && collides(); i++) p.y += 1; }
  function setDimension(to) {
    clearMeshes(); Mobs.clear();
    world = new World(world.seed, to, dimEdits[to]);
    applyDimLook(); warm = 90;
  }
  function resetStats() { Object.assign(stats, { hp: 20, food: 20, air: 10, hurtT: 0, foodT: 0, regenT: 0, starveT: 0, lavaT: 0, drownT: 0 }); }

  function startWorld(data, seedText) {
    clearMeshes(); Mobs.clear(); resetStats();
    if (data) {
      dimEdits = data.dims ? { 0: data.dims[0] || {}, 1: data.dims[1] || {} } : { 0: data.edits || {}, 1: {} };
      const dim = data.dim === 1 ? 1 : 0;
      world = new World(data.seed, dim, dimEdits[dim]);
      Object.assign(p, data.player, { vy: 0, onGround: false });
      gameTime = data.time || 0.25;
      if (data.mode) mode = data.mode === 'survival' ? 'survival' : 'creative';
      inv = data.inv && typeof data.inv === 'object' ? data.inv : {};
      if (typeof data.hp === 'number') stats.hp = Math.max(1, Math.min(20, data.hp));
      if (typeof data.food === 'number') stats.food = Math.max(0, Math.min(20, data.food));
      hotbar = (Array.isArray(data.hotbar) && data.hotbar.length === 9 && data.hotbar.every(validSlotId)) ? data.hotbar.slice() : CREATIVE_HOTBAR.slice();
      selectSlot(data.slot | 0);
      unstick();
    } else {
      const seed = seedText ? (/^-?\d+$/.test(seedText) ? parseInt(seedText, 10) : hashString(seedText)) : (Math.random() * 2147483647) | 0;
      dimEdits = { 0: {}, 1: {} };
      world = new World(seed, 0, dimEdits[0]);
      const sp = world.findStandNear(8, 8);
      Object.assign(p, { x: sp.x + 0.5, y: sp.y, z: sp.z + 0.5, yaw: 0, pitch: 0, vy: 0, onGround: false, fly: false });
      gameTime = 0.25;
      inv = mode === 'survival' ? { [I.BLADE]: 1, [I.BREAD]: 3, [B.TORCH]: 4 } : {};
      hotbar = CREATIVE_HOTBAR.slice(); selectSlot(0);
      Save.write(snapshot());
    }
    if (mode === 'survival') p.fly = false;
    renderHotbar(); barsKey = '';
    applyDimLook(); warm = 90; peakY = p.y;
    portalTimer = 0; portalLock = false;
    hud.classList.remove('hidden');
    refreshMenu(); lockPointer();
  }

  function respawn() {
    resetStats();
    if (world.dim !== 0) setDimension(0);
    const sp = world.findStandNear(8, 8);
    p.x = sp.x + 0.5; p.y = sp.y; p.z = sp.z + 0.5; p.vy = 0; peakY = p.y; barsKey = '';
  }

  // ---------- meshing ----------
  function buildChunk(cx, cz) {
    const k = chunkKey(cx, cz), old = meshes.get(k);
    if (old) [old.mesh, old.wmesh].forEach((x) => { if (x) { scene.remove(x); x.geometry.dispose(); } });
    const g = world.buildGeometry(cx, cz);
    const mk = (geo, mat, order) => { if (!geo) return null; const m = new THREE.Mesh(geo, mat); m.position.set(cx * CS, 0, cz * CS); m.renderOrder = order; scene.add(m); return m; };
    meshes.set(k, { mesh: mk(g.solid, material, 0), wmesh: mk(g.water, waterMat, 1), cx, cz });
  }
  function remesh(cx, cz) { if (meshes.has(chunkKey(cx, cz))) buildChunk(cx, cz); }
  function updateChunks(limit) {
    const pcx = fl(p.x / CS), pcz = fl(p.z / CS), need = [];
    for (let dx = -RD; dx <= RD; dx++) for (let dz = -RD; dz <= RD; dz++) {
      const d = dx * dx + dz * dz;
      if (d > RD * RD + 1) continue;
      if (!meshes.has(chunkKey(pcx + dx, pcz + dz))) need.push([d, pcx + dx, pcz + dz]);
    }
    need.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < Math.min(limit, need.length); i++) buildChunk(need[i][1], need[i][2]);
    meshes.forEach((m, k) => {
      if (Math.abs(m.cx - pcx) > RD + 2 || Math.abs(m.cz - pcz) > RD + 2) {
        [m.mesh, m.wmesh].forEach((x) => { if (x) { scene.remove(x); x.geometry.dispose(); } });
        meshes.delete(k);
      }
    });
  }

  // ---------- editing (local + network) ----------
  let batch = null;
  function applyEdit(x, y, z, id) {
    const dirty = world.setBlock(x, y, z, id);
    for (const [cx, cz] of dirty) { if (batch) batch.set(chunkKey(cx, cz), [cx, cz]); else remesh(cx, cz); }
    Net.send({ t: 'blk', d: world.dim, x, y, z, b: id });
  }
  function batched(fn) {
    batch = new Map();
    try { fn(); } finally { const b = batch; batch = null; b.forEach(([cx, cz]) => remesh(cx, cz)); }
  }

  // ---------- physics ----------
  function collides() {
    const x0 = fl(p.x - HALF), x1 = fl(p.x + HALF - 1e-4), y0 = fl(p.y), y1 = fl(p.y + HEIGHT - 1e-4), z0 = fl(p.z - HALF), z1 = fl(p.z + HALF - 1e-4);
    for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (isSolid(world.getBlock(x, y, z))) return true;
    return false;
  }
  function move(axis, d) {
    const n = Math.max(1, Math.ceil(Math.abs(d) / 0.2)), s = d / n;
    for (let i = 0; i < n; i++) {
      p[axis] += s;
      if (collides()) { p[axis] -= s; if (axis === 'y') { if (s < 0) p.onGround = true; p.vy = 0; } return; }
    }
  }

  function hurt(n, src) {
    if (mode !== 'survival' || stats.hurtT > 0 || !world) return;
    stats.hp -= n; stats.hurtT = 0.5; hurtfx.style.opacity = '0.55'; Sound.sfx('hurt');
    if (stats.hp <= 0) { Sound.sfx('death'); showToast(src ? 'You were defeated by ' + src : 'You died'); respawn(); }
  }

  function updatePlayer(dt) {
    const fwdx = -Math.sin(p.yaw), fwdz = -Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    let mx = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + joy.x, mz = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) - joy.y;
    const len = Math.hypot(mx, mz); if (len > 1) { mx /= len; mz /= len; }
    const moving = len > 0.1;
    const sprint = keys.ShiftLeft || keys.ShiftRight || joy.sprint;
    const at = (dy) => world.getBlock(fl(p.x), fl(p.y + dy), fl(p.z));
    const inWater = at(0.2) === B.WATER || at(1) === B.WATER, inLava = at(0.2) === B.LAVA || at(1) === B.LAVA;
    const headWater = world.getBlock(fl(p.x), fl(p.y + 1.62), fl(p.z)) === B.WATER;
    let speed = p.fly ? (sprint ? 20 : 11) : (sprint ? 5.6 : 4.3);
    if ((inWater || inLava) && !p.fly) speed *= 0.55;
    const vx = (fwdx * mz + rx * mx) * speed, vz = (-Math.cos(p.yaw) * mz + rz * mx) * speed;
    if (p.fly) p.vy = ((keys.Space ? 1 : 0) - (keys.KeyC ? 1 : 0)) * speed;
    else if (inWater || inLava) { if (keys.Space) p.vy = Math.min(p.vy + 22 * dt, 3.6); else p.vy = Math.max(p.vy - 9 * dt, -2.4); }
    else { p.vy = Math.max(-50, p.vy - 28 * dt); if (keys.Space && p.onGround) p.vy = 8.6; }
    p.onGround = false;
    move('x', vx * dt); move('z', vz * dt); move('y', p.vy * dt);
    if (p.fly && p.onGround) p.fly = false;
    // fall damage
    if (p.onGround && !prevGround && !p.fly && !inWater) { const drop = peakY - p.y; if (drop > 3.3) hurt(Math.floor(drop - 3), 'a fall'); }
    if (p.onGround || inWater || p.fly) peakY = p.y; else peakY = Math.max(peakY, p.y);
    prevGround = p.onGround;
    if (inWater !== prevWater) { Sound.sfx('splash'); prevWater = inWater; }
    if (p.onGround && moving && !p.fly) { stepT += dt * speed; if (stepT > 2.4) { stepT = 0; Sound.sfx('step'); } }
    if (p.y < -20) { p.y = world.findStandNear(p.x, p.z).y; p.vy = 0; }
    // survival stats
    waterfx.style.opacity = headWater ? '0.4' : '0';
    if (mode === 'survival') {
      stats.hurtT = Math.max(0, stats.hurtT - dt);
      stats.foodT += dt * (sprint && moving ? 2 : 1);
      if (stats.foodT >= 28) { stats.foodT = 0; if (stats.food > 0) stats.food--; }
      if (stats.food >= 18 && stats.hp < 20) { stats.regenT += dt; if (stats.regenT >= 3.5) { stats.regenT = 0; stats.hp++; } } else stats.regenT = 0;
      if (stats.food === 0) { stats.starveT += dt; if (stats.starveT >= 4) { stats.starveT = 0; hurt(1, 'hunger'); } }
      if (headWater) { stats.air -= dt; if (stats.air <= 0) { stats.drownT += dt; if (stats.drownT >= 1) { stats.drownT = 0; hurt(2, 'drowning'); } } }
      else { stats.air = Math.min(10, stats.air + dt * 5); stats.drownT = 0; }
      if (inLava || at(0.2) === B.FLAME) { stats.lavaT += dt; if (stats.lavaT >= 0.5) { stats.lavaT = 0; hurt(inLava ? 3 : 1, inLava ? 'lava' : 'fire'); } }
      renderBars();
    } else { stats.hp = 20; stats.food = 20; stats.air = 10; renderBars(); }
    hurtfx.style.opacity = String(Math.max(0, parseFloat(hurtfx.style.opacity || '0') - dt * 1.5));
  }

  // ---------- gates (portals to Emberdeep) ----------
  const NEIGH = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  function checkFrame(axis, ox, oy, oz) {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) {
      const x = ox + (axis === 0 ? i : 0), z = oz + (axis === 1 ? i : 0), y = oy + j;
      const border = i === 0 || i === 3 || j === 0 || j === 4, id = world.getBlock(x, y, z);
      if (border ? id !== B.NIGHTGLASS : !(id === B.AIR || id === B.WATER || id === B.TALLGRASS)) return false;
    }
    return true;
  }
  function tryLightGate(px, py, pz) {
    for (let axis = 0; axis < 2; axis++) for (let a = 0; a < 4; a++) for (let b = 0; b < 5; b++) {
      const ox = axis === 0 ? px - a : px, oz = axis === 1 ? pz - a : pz, oy = py - b;
      if (!checkFrame(axis, ox, oy, oz)) continue;
      batched(() => { for (let i = 1; i <= 2; i++) for (let j = 1; j <= 3; j++) applyEdit(ox + (axis === 0 ? i : 0), oy + j, oz + (axis === 1 ? i : 0), B.PORTAL); });
      showToast('The gate hums to life'); Sound.sfx('portal'); return true;
    }
    return false;
  }
  function collapseGate(x, y, z) {
    const stack = NEIGH.map((d) => [x + d[0], y + d[1], z + d[2]]); let guard = 0;
    batched(() => {
      while (stack.length && guard++ < 200) {
        const [a, b, c] = stack.pop();
        if (world.getBlock(a, b, c) !== B.PORTAL) continue;
        applyEdit(a, b, c, B.AIR); for (const d of NEIGH) stack.push([a + d[0], b + d[1], c + d[2]]);
      }
    });
  }
  function findGate(x, z) {
    let best = null, bd = 1e9;
    for (let dx = -10; dx <= 10; dx++) for (let dz = -10; dz <= 10; dz++) {
      const d = dx * dx + dz * dz; if (d >= bd) continue;
      for (let y = 1; y < WH - 1; y++) if (world.getBlock(x + dx, y, z + dz) === B.PORTAL) { best = { x: x + dx + 0.5, y, z: z + dz + 0.5 }; bd = d; break; }
    }
    return best;
  }
  function buildGateAt(x, z) {
    const loc = world.findStandNear(x, z);
    x = loc.x; z = loc.z;
    const sy = loc.y, ox = x - 1, oz = z, oy = sy - 1;
    batched(() => {
      for (let xx = ox - 1; xx <= ox + 4; xx++) for (let zz = oz - 1; zz <= oz + 1; zz++) for (let yy = oy; yy <= oy + 5; yy++) {
        const onPlane = zz === oz && xx >= ox && xx <= ox + 3 && yy >= oy && yy <= oy + 4;
        const frame = onPlane && (xx === ox || xx === ox + 3 || yy === oy || yy === oy + 4), inner = onPlane && !frame;
        let id;
        if (frame) id = B.NIGHTGLASS; else if (inner) id = B.PORTAL;
        else if (yy === oy) { const cur = world.getBlock(xx, yy, zz); id = (cur === B.AIR || isLiquid(cur)) ? B.BASALT : -1; }
        else id = B.AIR;
        if (id >= 0 && world.getBlock(xx, yy, zz) !== id) applyEdit(xx, yy, zz, id);
      }
    });
    return { x: ox + 2, y: sy, z: oz + 0.5 };
  }
  function enterDim(to, x, z) {
    setDimension(to);
    const bx = fl(x), bz = fl(z);
    const dest = findGate(bx, bz) || buildGateAt(bx, bz);
    p.x = dest.x; p.y = dest.y; p.z = dest.z; p.vy = 0; peakY = p.y;
    portalLock = true; portalTimer = 0; updateChunks(12);
    showToast(to === 1 ? 'Entering Emberdeep' : 'Back in the Meadow'); Sound.sfx('portal');
  }
  function checkGate(dt) {
    const bx = fl(p.x), bz = fl(p.z);
    const inside = world.getBlock(bx, fl(p.y + 0.1), bz) === B.PORTAL || world.getBlock(bx, fl(p.y + 1.2), bz) === B.PORTAL;
    if (!inside) { portalLock = false; portalTimer = Math.max(0, portalTimer - dt * 2); }
    else if (!portalLock) { portalTimer += dt; if (portalTimer >= 1.6) { portalTimer = 0; enterDim(world.dim ? 0 : 1, p.x, p.z); } }
    fx.style.opacity = String(Math.min(0.85, portalTimer / 1.6));
  }

  // ---------- circuits (spark conduit / lever / lamp) ----------
  const isWire = (id) => id === B.WIRE0 || id === B.WIRE1;
  const isLamp = (id) => id === B.LAMP0 || id === B.LAMP1;
  function updateCircuit(x, y, z) {
    const lampsToCheck = new Map(), seen = new Set();
    const key = (a, b, c) => a + ',' + b + ',' + c;
    const around = [[0, 0, 0]].concat(NEIGH);
    batched(() => {
      for (const o of around) {
        const sx = x + o[0], sy = y + o[1], sz = z + o[2];
        if (isLamp(world.getBlock(sx, sy, sz))) lampsToCheck.set(key(sx, sy, sz), [sx, sy, sz]);
        if (!isWire(world.getBlock(sx, sy, sz)) || seen.has(key(sx, sy, sz))) continue;
        const comp = [], stack = [[sx, sy, sz]]; seen.add(key(sx, sy, sz));
        while (stack.length && comp.length < 400) {
          const c = stack.pop(); comp.push(c);
          for (const d of NEIGH) { const n = [c[0] + d[0], c[1] + d[1], c[2] + d[2]], k = key(...n); if (!seen.has(k) && isWire(world.getBlock(...n))) { seen.add(k); stack.push(n); } }
        }
        let powered = false;
        for (const c of comp) for (const d of NEIGH) if (world.getBlock(c[0] + d[0], c[1] + d[1], c[2] + d[2]) === B.LEVER1) powered = true;
        for (const c of comp) {
          if (world.getBlock(...c) !== (powered ? B.WIRE1 : B.WIRE0)) applyEdit(c[0], c[1], c[2], powered ? B.WIRE1 : B.WIRE0);
          for (const d of NEIGH) { const l = [c[0] + d[0], c[1] + d[1], c[2] + d[2]]; if (isLamp(world.getBlock(...l))) lampsToCheck.set(key(...l), l); }
        }
      }
      lampsToCheck.forEach((l) => {
        let lit = false;
        for (const d of NEIGH) { const id = world.getBlock(l[0] + d[0], l[1] + d[1], l[2] + d[2]); if (id === B.LEVER1 || id === B.WIRE1) lit = true; }
        const want = lit ? B.LAMP1 : B.LAMP0;
        if (world.getBlock(...l) !== want) applyEdit(l[0], l[1], l[2], want);
      });
    });
  }

  // ---------- interaction ----------
  const dirVec = new THREE.Vector3();
  function lookDir() { const cp = Math.cos(p.pitch); dirVec.set(-Math.sin(p.yaw) * cp, Math.sin(p.pitch), -Math.cos(p.yaw) * cp); return dirVec; }
  function raycast() {
    const d = lookDir(), o = { x: p.x, y: p.y + 1.62, z: p.z };
    let x = fl(o.x), y = fl(o.y), z = fl(o.z);
    const sx = d.x > 0 ? 1 : -1, sy = d.y > 0 ? 1 : -1, sz = d.z > 0 ? 1 : -1;
    const td = (dd) => (dd !== 0 ? Math.abs(1 / dd) : Infinity), tdx = td(d.x), tdy = td(d.y), tdz = td(d.z);
    let tmx = d.x !== 0 ? (d.x > 0 ? x + 1 - o.x : o.x - x) * tdx : Infinity;
    let tmy = d.y !== 0 ? (d.y > 0 ? y + 1 - o.y : o.y - y) * tdy : Infinity;
    let tmz = d.z !== 0 ? (d.z > 0 ? z + 1 - o.z : o.z - z) * tdz : Infinity;
    let nx = 0, ny = 0, nz = 0, t = 0;
    for (let i = 0; i < 64; i++) {
      if (tmx < tmy && tmx < tmz) { t = tmx; x += sx; tmx += tdx; nx = -sx; ny = 0; nz = 0; }
      else if (tmy < tmz) { t = tmy; y += sy; tmy += tdy; nx = 0; ny = -sy; nz = 0; }
      else { t = tmz; z += sz; tmz += tdz; nx = 0; ny = 0; nz = -sz; }
      if (t > REACH) return null;
      const id = world.getBlock(x, y, z);
      if (id !== B.AIR && !isLiquid(id)) return { x, y, z, nx, ny, nz, id, t };
    }
    return null;
  }

  const mobCtx = {
    get world() { return world; }, player: p,
    hurtPlayer: (n, s) => hurt(n, s),
    get isNight() { return Math.sin(gameTime * Math.PI * 2) < -0.05; },
    get dim() { return world.dim; },
    fire: (a, b) => { Mobs.shoot(a, b); Sound.sfx('fire'); },
    onDrop: (type) => {
      const rnd = (a, b) => a + ((Math.random() * (b - a + 1)) | 0);
      let d = [];
      if (type === 'pip') d = [[I.RAWMEAT, rnd(1, 2)]];
      else if (type === 'bonewalker') { d = [[I.SEEDS, rnd(1, 2)]]; if (Math.random() < 0.35) d.push([B.WIRE0, 1]); }
      else if (type === 'wisp') d = [[B.WIRE0, rnd(1, 3)]];
      if (mode === 'survival') { d.forEach(([id, n]) => give(id, n)); if (d.length) showToast('+ ' + d.map(([id, n]) => `${n} ${itemName(id)}`).join(', ')); }
    },
  };

  function mobUnderCrosshair() {
    const d = lookDir(), mh = Mobs.raycast({ x: p.x, y: p.y + 1.62, z: p.z }, d, 4);
    return mh && (!hit || mh.t < hit.t) ? mh : null;
  }
  function attack() {
    if (atkCd > 0) return false;
    const mh = mobUnderCrosshair(); if (!mh) return false;
    const d = lookDir(), dmg = hotbar[slot] === I.BLADE ? ITEMS[I.BLADE].damage : 1.5;
    atkCd = 0.4; Sound.sfx('hit');
    Mobs.damage(mh.m, dmg, d.x, d.z, mobCtx);
    return true;
  }

  function breakBlock() {
    if (!hit || BLOCKS[hit.id].unbreakable) return;
    const { x, y, z, id } = hit;
    applyEdit(x, y, z, B.AIR);
    Sound.sfx('break');
    if (mode === 'survival') dropFor(id).forEach(([did, n]) => give(did, n));
    if (id === B.NIGHTGLASS) collapseGate(x, y, z);
    if (isWire(id) || isLamp(id) || id === B.LEVER0 || id === B.LEVER1) updateCircuit(x, y, z);
  }
  function placeBlock() {
    if (!hit) return;
    const id = hotbar[slot];
    if (!has(id)) { showToast('None left'); return; }
    const x = hit.x + hit.nx, y = hit.y + hit.ny, z = hit.z + hit.nz;
    if (y < 0 || y >= WH || !isReplaceable(world.getBlock(x, y, z))) return;
    if (isSolid(id) && p.x + HALF > x && p.x - HALF < x + 1 && p.z + HALF > z && p.z - HALF < z + 1 && p.y + HEIGHT > y && p.y < y + 1) return;
    applyEdit(x, y, z, id); consume(id); Sound.sfx('place');
    if (id === B.NIGHTGLASS) tryLightGate(x, y, z);
    if (isWire(id) || isLamp(id) || id === B.LEVER0) updateCircuit(x, y, z);
  }
  function useItem(id) {
    const it = ITEMS[id];
    if (it && it.food) {
      if (!has(id)) return;
      if (stats.food >= 20 && mode === 'survival') { showToast('Not hungry'); return; }
      consume(id); stats.food = Math.min(20, stats.food + it.food); barsKey = ''; Sound.sfx('eat'); return;
    }
    if (id === I.SEEDS && hit && hit.ny === 1 && (hit.id === B.GRASS || hit.id === B.DIRT)) {
      const x = hit.x, y = hit.y + 1, z = hit.z;
      if (!has(id) || !isReplaceable(world.getBlock(x, y, z))) return;
      applyEdit(x, y, z, B.CROP0); consume(id); Sound.sfx('place');
    }
  }
  function useFurnace() {
    const held = hotbar[slot], res = SMELT[held];
    if (!res) { showToast('Hold sand, cobble, dirt, gravel or raw meat to smelt'); return; }
    if (!has(held)) { showToast('None left'); return; }
    if (mode === 'survival') {
      const fuel = (inv[B.PLANKS] || 0) > 0 ? B.PLANKS : (inv[B.LOG] || 0) > 0 ? B.LOG : 0;
      if (!fuel) { showToast('The furnace needs a Log or Planks as fuel'); return; }
      consume(fuel);
    }
    consume(held); give(res, 1); Sound.sfx('fire'); showToast('Smelted: ' + itemName(res));
  }
  function toggleLever() {
    const to = hit.id === B.LEVER0 ? B.LEVER1 : B.LEVER0;
    applyEdit(hit.x, hit.y, hit.z, to); Sound.sfx('click'); updateCircuit(hit.x, hit.y, hit.z);
  }
  function interactMob(m) {
    if (m.type !== 'folk') return;
    if (hotbar[slot] === B.SUNORE && has(B.SUNORE)) { consume(B.SUNORE); give(I.BREAD, 3); Sound.sfx('craft'); showToast('Trade: 1 Sun Ore for 3 Bread'); }
    else showToast(['Safe travels, traveller!', 'The crops are doing well.', 'Beware the night.', 'I would trade bread for Sun Ore.'][(Math.random() * 4) | 0]);
  }
  function secondary() {
    const mh = mobUnderCrosshair(); if (mh) { interactMob(mh.m); return; }
    if (hit) {
      if (hit.id === B.LEVER0 || hit.id === B.LEVER1) { toggleLever(); return; }
      if (hit.id === B.FURNACE) { useFurnace(); return; }
    }
    const held = hotbar[slot];
    if (held >= 100) useItem(held); else placeBlock();
  }
  function primaryDown() {
    if (attack()) { mouseL = false; return; }
    mouseL = true; breakCd = 0.2; brk.key = ''; brk.t = 0;
    if (mode === 'creative') breakBlock();
  }

  // ---------- farming ----------
  function growCrops() {
    const grow = [];
    meshes.forEach((m) => {
      const d = world.getChunk(m.cx, m.cz);
      for (let i = 0; i < d.length; i++) {
        const id = d[i];
        if ((id === B.CROP0 || id === B.CROP1) && Math.random() < 0.3) {
          const lx = i % CS, lz = ((i / CS) | 0) % CS, y = (i / (CS * CS)) | 0;
          grow.push([m.cx * CS + lx, y, m.cz * CS + lz, id + 1]);
        }
      }
    });
    if (grow.length) batched(() => grow.forEach((g) => applyEdit(g[0], g[1], g[2], g[3])));
  }

  // ---------- mob spawning ----------
  function trySpawn() {
    const night = mobCtx.isNight, ang = Math.random() * 6.283, r = 14 + Math.random() * 12;
    const x = fl(p.x + Math.cos(ang) * r), z = fl(p.z + Math.sin(ang) * r);
    const airAt = (a, b, c) => world.getBlock(a, b, c) === B.AIR;
    if (world.dim === 1) {
      if (Mobs.count(true) >= 5) return;
      const y = 22 + ((Math.random() * 20) | 0);
      if (airAt(x, y, z) && airAt(x, y + 1, z) && airAt(x, y + 2, z)) Mobs.spawn('wisp', x + 0.5, y, z + 0.5);
      return;
    }
    const sy = world.findStand(x, z);
    if (sy >= 0 && world.topAt(x, z) <= sy) {
      if (!night && Mobs.count(false) < 6 && world.getBlock(x, sy - 1, z) === B.GRASS) Mobs.spawn('pip', x + 0.5, sy, z + 0.5);
      else if (night && Mobs.count(true) < 7) Mobs.spawn('bonewalker', x + 0.5, sy, z + 0.5);
    }
    if (Mobs.count(true) < 7 && Math.random() < 0.6) {
      const y = fl(p.y - 8 + Math.random() * 12);
      if (y > 2 && airAt(x, y, z) && airAt(x, y + 1, z) && isSolid(world.getBlock(x, y - 1, z)) && world.skyAt(x, y, z) < 0.45) Mobs.spawn('bonewalker', x + 0.5, y, z + 0.5);
    }
  }

  // ---------- input ----------
  function lockPointer() {
    Sound.start();
    if (TOUCH) { paused = false; menu.classList.add('hidden'); return; }
    try { canvas.requestPointerLock(); } catch (e) {}
  }
  function showMenu() { paused = true; menu.classList.remove('hidden'); if (world) saveNow(true); refreshMenu(); }
  function active() { return !!world && (TOUCH ? (!paused && !invOpen) : document.pointerLockElement === canvas); }

  document.addEventListener('pointerlockchange', () => {
    if (TOUCH) return;
    const locked = document.pointerLockElement === canvas;
    menu.classList.toggle('hidden', locked || invOpen);
    invEl.classList.toggle('hidden', locked || !invOpen);
    if (!locked) { mouseL = false; for (const k in keys) keys[k] = false; if (world) saveNow(true); refreshMenu(); }
  });
  document.addEventListener('pointerlockerror', () => { if (world) setStatus('Click "Resume Game" to start playing.'); });
  document.addEventListener('mousemove', (e) => {
    if (TOUCH || document.pointerLockElement !== canvas) return;
    p.yaw -= e.movementX * 0.0022; p.pitch = Math.max(-1.55, Math.min(1.55, p.pitch - e.movementY * 0.0022));
  });
  document.addEventListener('mousedown', (e) => {
    if (TOUCH || !active()) return;
    if (e.button === 0) primaryDown();
    else if (e.button === 2) secondary();
    else if (e.button === 1 && hit) { const i = hotbar.indexOf(hit.id); if (i >= 0) selectSlot(i); else if (validSlotId(hit.id)) { hotbar[slot] = hit.id; renderHotbar(); } }
  });
  document.addEventListener('mouseup', (e) => { if (e.button === 0) mouseL = false; });
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('wheel', (e) => { if (active()) selectSlot(slot + (e.deltaY > 0 ? 1 : -1)); }, { passive: true });
  document.addEventListener('keydown', (e) => {
    if (invOpen) { if (e.code === 'KeyE' || e.code === 'Escape') { e.preventDefault(); closeInventory(); } return; }
    if (!active()) return;
    keys[e.code] = true;
    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) {
        const now = performance.now();
        if (now - lastSpace < 300 && mode === 'creative') { p.fly = !p.fly; p.vy = 0; showToast(p.fly ? 'Flying on' : 'Flying off'); lastSpace = 0; } else lastSpace = now;
      }
    }
    if (e.code.startsWith('Digit')) { const n = parseInt(e.code.slice(5), 10); if (n >= 1 && n <= 9) selectSlot(n - 1); }
    if (e.code === 'KeyF') { if (mode === 'creative') { p.fly = !p.fly; p.vy = 0; showToast(p.fly ? 'Flying on' : 'Flying off'); } else showToast('Flying is creative-only'); }
    if (e.code === 'KeyE') openInventory();
    if (e.code === 'F5') { e.preventDefault(); camMode = (camMode + 1) % 3; showToast(['First person', 'Third person (back)', 'Third person (front)'][camMode]); }
    if (e.code === 'KeyM') { Sound.toggleMusic(); refreshMenu(); showToast('Music ' + (Sound.on ? 'on' : 'off')); }
    if (e.code === 'F3') { e.preventDefault(); debugEl.classList.toggle('hidden'); }
  });
  document.addEventListener('keyup', (e) => { keys[e.code] = false; });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

  // ----- touch controls -----
  if (TOUCH) {
    const joyEl = $('joy'), knob = $('joyknob'), lookEl = $('touchlook');
    let joyId = null, lookId = null, lx = 0, ly = 0;
    const joyMove = (t) => {
      const r = joyEl.getBoundingClientRect(); let dx = (t.clientX - (r.left + r.width / 2)) / (r.width / 2), dy = (t.clientY - (r.top + r.height / 2)) / (r.height / 2);
      const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
      joy.x = dx; joy.y = dy; joy.sprint = dy < -0.9; knob.style.transform = `translate(${dx * 38}px,${dy * 38}px)`;
    };
    const find = (list, id) => { for (const t of list) if (t.identifier === id) return t; return null; };
    joyEl.addEventListener('touchstart', (e) => { e.preventDefault(); const t = e.changedTouches[0]; joyId = t.identifier; joyMove(t); Sound.start(); }, { passive: false });
    joyEl.addEventListener('touchmove', (e) => { e.preventDefault(); const t = find(e.changedTouches, joyId); if (t) joyMove(t); }, { passive: false });
    const joyEnd = (e) => { if (find(e.changedTouches, joyId)) { joyId = null; joy.x = joy.y = 0; joy.sprint = false; knob.style.transform = ''; } };
    joyEl.addEventListener('touchend', joyEnd); joyEl.addEventListener('touchcancel', joyEnd);
    lookEl.addEventListener('touchstart', (e) => { e.preventDefault(); if (lookId === null) { const t = e.changedTouches[0]; lookId = t.identifier; lx = t.clientX; ly = t.clientY; } }, { passive: false });
    lookEl.addEventListener('touchmove', (e) => {
      e.preventDefault(); const t = find(e.changedTouches, lookId); if (!t) return;
      p.yaw -= (t.clientX - lx) * 0.006; p.pitch = Math.max(-1.55, Math.min(1.55, p.pitch - (t.clientY - ly) * 0.006)); lx = t.clientX; ly = t.clientY;
    }, { passive: false });
    const lookEnd = (e) => { if (find(e.changedTouches, lookId)) lookId = null; };
    lookEl.addEventListener('touchend', lookEnd); lookEl.addEventListener('touchcancel', lookEnd);
    const bind = (id, down, up) => {
      const el = $(id);
      el.addEventListener('touchstart', (e) => { e.preventDefault(); if (active() || id === 'tb-menu' || id === 'tb-inv') down(); }, { passive: false });
      const end = (e) => { e.preventDefault(); if (up) up(); };
      el.addEventListener('touchend', end, { passive: false }); el.addEventListener('touchcancel', end, { passive: false });
    };
    bind('tb-jump', () => { keys.Space = true; const now = performance.now(); if (now - lastSpace < 300 && mode === 'creative') { p.fly = !p.fly; p.vy = 0; } lastSpace = now; }, () => { keys.Space = false; });
    bind('tb-down', () => { keys.KeyC = true; }, () => { keys.KeyC = false; });
    bind('tb-break', primaryDown, () => { mouseL = false; });
    bind('tb-place', secondary);
    bind('tb-inv', () => { if (invOpen) closeInventory(); else if (active()) openInventory(); });
    bind('tb-menu', showMenu);
    bind('tb-cam', () => { camMode = (camMode + 1) % 3; });
  }

  // ---------- multiplayer ----------
  function removeRemote(id) { const r = remotes.get(id); if (!r) return; scene.remove(r.g); remotes.delete(id); refreshMenu(); }
  function clearRemotes() { Array.from(remotes.keys()).forEach(removeRemote); }
  function handleNet(m) {
    if (!world || !m || typeof m !== 'object') return;
    if (m.t === 'p') {
      if (![m.x, m.y, m.z].every(Number.isFinite)) return;
      const sk = Net.cleanSkin(m.sk), skKey = JSON.stringify(sk);
      let r = remotes.get(m.id);
      if (r && r.skKey !== skKey) { scene.remove(r.g); r = null; remotes.delete(m.id); }
      if (!r) {
        const g = buildAvatar(sk, String(m.n || 'Player').slice(0, 12)); scene.add(g); g.position.set(m.x, m.y, m.z);
        r = { g, d: 0, tx: 0, ty: 0, tz: 0, yaw: 0, skKey }; remotes.set(m.id, r); refreshMenu();
      }
      r.d = m.d === 1 ? 1 : 0; r.tx = m.x; r.ty = m.y; r.tz = m.z; r.yaw = Number.isFinite(m.yw) ? m.yw : 0;
    } else if (m.t === 'blk') {
      if (![m.d, m.x, m.y, m.z, m.b].every(Number.isInteger) || (m.d !== 0 && m.d !== 1)) return;
      if (m.y < 0 || m.y >= WH || (m.b !== 0 && !BLOCKS[m.b])) return;
      if (m.d === world.dim) world.setBlock(m.x, m.y, m.z, m.b).forEach(([cx, cz]) => remesh(cx, cz));
      else recordEdit(dimEdits[m.d], m.x, m.y, m.z, m.b);
    } else if (m.t === 'bye') removeRemote(m.id);
  }
  Net.onMessage = handleNet; Net.onCount = refreshMenu;
  Net.onWelcomeReq = () => ({ t: 'welcome', seed: world.seed, time: gameTime, dims: dimEdits, hostName: myName(), at: { d: world.dim, x: p.x, y: p.y, z: p.z } });

  function leaveMultiplayer() {
    const wasGuest = guestMode;
    Net.close(); clearRemotes(); guestMode = false;
    if (wasGuest) { world = null; clearMeshes(); Mobs.clear(); hud.classList.add('hidden'); invOpen = false; invEl.classList.add('hidden'); document.exitPointerLock(); menu.classList.remove('hidden'); paused = true; }
    refreshMenu();
  }
  $('btn-host').onclick = () => {
    if (!Net.available()) { setStatus('Multiplayer library failed to load (check your internet).', true); return; }
    if (Net.role) return;
    Net.name = myName(); Net.skin = mySkin();
    if (!world) startWorld(Save.load() || null, '');
    setStatus('Creating room...');
    Net.host((code) => { setStatus('Room ready. Share the code: ' + code); showToast('Room code: ' + code); refreshMenu(); },
      (err) => { setStatus('Could not host: ' + (err.message || err.type), true); refreshMenu(); });
  };
  $('btn-join').onclick = () => {
    if (!Net.available()) { setStatus('Multiplayer library failed to load (check your internet).', true); return; }
    const code = $('code').value.trim();
    if (code.length < 4) { setStatus('Enter the room code first.', true); return; }
    Net.name = myName(); Net.skin = mySkin();
    if (world && !guestMode) saveNow(true);
    setStatus('Connecting...');
    Net.join(code,
      (m) => {
        guestMode = true; clearRemotes();
        startWorld({ seed: m.seed, dims: m.dims, dim: m.at.d, time: m.time, slot: 0, hotbar: null, inv: {}, player: { x: m.at.x + 1.5, y: m.at.y + 1, z: m.at.z, yaw: 0, pitch: 0, fly: false } });
        setStatus('Joined ' + (m.hostName || 'host') + "'s world.");
      },
      (err) => { setStatus(err.type === 'peer-unavailable' ? 'No room found with that code.' : (err.message || 'Could not connect.'), true); refreshMenu(); },
      () => { showToast('The host left the game'); setStatus('The host left the game.', true); leaveMultiplayer(); });
    refreshMenu();
  };
  $('btn-leave').onclick = () => { leaveMultiplayer(); setStatus('Left multiplayer.'); };
  $('btn-copy').onclick = () => { try { navigator.clipboard.writeText(Net.code); setStatus('Code copied.'); } catch (e) { setStatus('Copy failed; select the code manually.', true); } };
  setInterval(() => {
    if (!world || !Net.role) return;
    Net.send({ t: 'p', n: myName(), sk: mySkin(), d: world.dim, x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), yw: +p.yaw.toFixed(2) });
  }, 100);

  // ---------- menu buttons ----------
  $('btn-continue').onclick = () => {
    if (world) { lockPointer(); return; }
    const d = Save.load(); if (!d) { setStatus('No valid save found.', true); return; }
    startWorld(d);
  };
  $('btn-new').onclick = () => {
    if (Save.exists() && !confirm('Start a new world? This replaces your current save.')) return;
    startWorld(null, $('seed').value.trim());
  };
  $('btn-mode').onclick = () => {
    mode = mode === 'creative' ? 'survival' : 'creative';
    if (mode === 'survival') p.fly = false;
    barsKey = ''; renderHotbar(); refreshMenu(); setStatus('Mode: ' + mode + (world ? ' (applies immediately)' : ' (applies to your next new world)'));
  };
  $('btn-music').onclick = () => { Sound.start(); Sound.toggleMusic(); refreshMenu(); };
  $('volume').oninput = (e) => { Sound.setVolume(+e.target.value); };
  $('btn-save').onclick = () => { setStatus(saveNow(true) ? 'World saved.' : 'Save failed.', false); };
  $('btn-export').onclick = () => { const d = world ? snapshot() : Save.load(); if (d) { Save.exportFile(d); setStatus('Save exported.'); } };
  $('btn-import').onclick = () => $('file').click();
  $('file').onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { const d = await Save.importFile(f); startWorld(d); saveNow(true); } catch (err) { setStatus(err.message, true); }
  };
  $('btn-delete').onclick = () => {
    if (!confirm('Delete your saved world permanently?')) return;
    Save.remove(); world = null; clearMeshes(); Mobs.clear(); hud.classList.add('hidden'); setStatus('Save deleted.'); refreshMenu();
  };
  document.querySelectorAll('.panel button').forEach((b) => b.addEventListener('click', () => { Sound.start(); Sound.sfx('click'); }));
  window.addEventListener('pagehide', () => { if (world) saveNow(true); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && world) saveNow(true); });

  // ---------- main loop ----------
  const sky = new THREE.Color(), skyDay = new THREE.Color(0x8cc4ee), skyNight = new THREE.Color(0x070b1c), skyDusk = new THREE.Color(0xe08a5a), skyEmber = new THREE.Color(0x2a0c0c), skyWater = new THREE.Color(0x1d4f8a);
  let last = performance.now(), fpsT = 0, fpsN = 0, fps = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    fpsT += dt; fpsN++; if (fpsT >= 0.5) { fps = Math.round(fpsN / fpsT); fpsT = 0; fpsN = 0; }
    if (!world) { scene.background = skyDay; renderer.render(scene, camera); return; }

    const act = active();
    if (act) {
      updatePlayer(dt); checkGate(dt);
      gameTime = (gameTime + dt / DAY_LENGTH) % 1;
      atkCd -= dt;
      autosaveT += dt; if (autosaveT >= 15) { autosaveT = 0; saveNow(true); }
      // mining
      if (mouseL && hit && !BLOCKS[hit.id].unbreakable) {
        if (mode === 'creative') { breakCd -= dt; if (breakCd <= 0) { breakBlock(); breakCd = 0.2; } brkBar.classList.add('hidden'); }
        else {
          const key = hit.x + ',' + hit.y + ',' + hit.z;
          if (brk.key !== key) { brk.key = key; brk.t = 0; }
          brk.t += dt; const need = BLOCKS[hit.id].hard;
          brkBar.classList.toggle('hidden', need <= 0.05); brkFill.style.width = Math.min(100, brk.t / Math.max(0.01, need) * 100) + '%';
          if (brk.t >= need) { breakBlock(); brk.key = ''; brk.t = 0; }
        }
      } else { brk.key = ''; brk.t = 0; brkBar.classList.add('hidden'); }
      // world simulation
      cropT += dt; if (cropT > 6) { cropT = 0; growCrops(); }
      spawnT += dt; if (spawnT > 1.5) { spawnT = 0; trySpawn(); }
      while (world.pendingVillagers.length) { const v = world.pendingVillagers.pop(); if (Mobs.list.filter((m) => m.type === 'folk').length < 12) Mobs.spawn('folk', v[0], v[1], v[2]); }
      Mobs.update(dt, mobCtx);
      for (const m of Mobs.list) if (Math.hypot(m.x - p.x, m.z - p.z) > 64) Mobs.remove(m);
      moodT += dt;
      if (moodT > 2) {
        moodT = 0;
        const under = world.dim === 0 && world.topAt(fl(p.x), fl(p.z)) > p.y + 4;
        Sound.setMood(world.dim === 1 ? 'ember' : under ? 'cave' : mobCtx.isNight ? 'night' : 'day');
      }
    }
    updateChunks(warm > 0 ? 8 : (act ? 2 : 4)); if (warm > 0) warm--;

    remotes.forEach((r) => {
      r.g.visible = r.d === world.dim; const k = Math.min(1, dt * 12);
      r.g.position.x += (r.tx - r.g.position.x) * k; r.g.position.y += (r.ty - r.g.position.y) * k; r.g.position.z += (r.tz - r.g.position.z) * k;
      r.g.rotation.y = r.yaw;
    });

    // camera (first / third person)
    const ex = p.x, ey = p.y + 1.62, ez = p.z;
    if (camMode === 0) { camera.position.set(ex, ey, ez); camera.rotation.y = p.yaw; camera.rotation.x = p.pitch; selfAvatar.visible = false; }
    else {
      const d = lookDir(), sgn = camMode === 1 ? -1 : 1; let dist = 4;
      for (let s = 0.3; s <= 4; s += 0.3) if (isSolid(world.getBlock(fl(ex + d.x * sgn * s), fl(ey + d.y * sgn * s), fl(ez + d.z * sgn * s)))) { dist = Math.max(0.3, s - 0.3); break; }
      camera.position.set(ex + d.x * sgn * dist, ey + d.y * sgn * dist, ez + d.z * sgn * dist);
      camera.rotation.y = p.yaw + (camMode === 2 ? Math.PI : 0); camera.rotation.x = camMode === 2 ? -p.pitch : p.pitch;
      selfAvatar.visible = true; selfAvatar.position.set(p.x, p.y, p.z); selfAvatar.rotation.y = p.yaw;
    }
    camera.updateMatrixWorld();

    hit = raycast(); outline.visible = !!hit && camMode !== 2 ? true : !!hit;
    if (hit) outline.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);

    // sky, light and fog
    const headWater = world.getBlock(fl(camera.position.x), fl(camera.position.y), fl(camera.position.z)) === B.WATER;
    if (world.dim === 1) { sky.copy(skyEmber); dayU.value = 0.8; sunMesh.visible = moonMesh.visible = false; }
    else {
      const sun = Math.sin(gameTime * Math.PI * 2), dayF = Math.max(0, Math.min(1, sun * 2 + 0.5));
      sky.copy(skyNight).lerp(skyDay, dayF); sky.lerp(skyDusk, Math.max(0, 1 - Math.abs(sun) * 5) * 0.5);
      dayU.value = 0.3 + 0.7 * dayF;
      const a = gameTime * Math.PI * 2, c = camera.position;
      sunMesh.visible = moonMesh.visible = true;
      sunMesh.position.set(c.x + Math.cos(a) * 85, c.y + Math.sin(a) * 85, c.z + 20); sunMesh.lookAt(c);
      moonMesh.position.set(c.x - Math.cos(a) * 85, c.y - Math.sin(a) * 85, c.z - 20); moonMesh.lookAt(c);
    }
    if (headWater) { sky.copy(skyWater); scene.fog.near = 0.5; scene.fog.far = 14; } else applyDimLook();
    scene.background = sky; scene.fog.color.copy(sky);

    if (!debugEl.classList.contains('hidden')) {
      debugEl.textContent = `Cubemeadow  ${fps} fps\nXYZ ${p.x.toFixed(2)} ${p.y.toFixed(2)} ${p.z.toFixed(2)}\n${world.dim ? 'Emberdeep' : 'Meadow (' + ['plains', 'desert', 'tundra', 'forest'][world.biomeAt(fl(p.x), fl(p.z))] + ')'}  Seed ${world.seed}\nMobs ${Mobs.list.length}  Chunks ${world.chunks.size}  Mode ${mode}${p.fly ? '  FLYING' : ''}`;
    }
    renderer.render(scene, camera);
  }

  // test / debug hook
  window.cubemeadow = {
    p, stats, getWorld: () => world, applyEdit, enterDim, buildGateAt, handleNet, tryLightGate, collapseGate, updateCircuit, growCrops, trySpawn, respawn,
    hurt, give, getInv: () => inv, setMode: (m) => { mode = m; renderHotbar(); }, getMode: () => mode, hotbar: () => hotbar, Mobs, craft: (i) => { const r = RECIPES[i]; r[2].forEach(([id, n]) => consume(id, n)); give(r[0], r[1]); },
    frameTick: (dt) => { updatePlayer(dt); }, setHit: (h) => { hit = h; }, secondary, useFurnace, toggleLever,
  };

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
  refreshMenu();
  if (Save.exists()) setStatus('Saved world found. Press Continue World.');
  requestAnimationFrame(frame);
})();
