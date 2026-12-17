// Cubemeadow: rendering, input, physics, dimensions, multiplayer glue, saving.
(function () {
  const RD = 6;                       // render distance in chunks
  const DAY_LENGTH = 600;             // seconds per day
  const REACH = 6;
  const HALF = 0.3, HEIGHT = 1.8;
  const DEFAULT_HOTBAR = [B.GRASS, B.DIRT, B.STONE, B.PLANKS, B.LOG, B.GLASS, B.BRICK, B.NIGHTGLASS, B.LUMEN];
  const $ = (id) => document.getElementById(id);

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
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  const material = new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, alphaTest: 0.5, side: THREE.FrontSide });

  const outline = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)),
    new THREE.LineBasicMaterial({ color: 0x000000 })
  );
  outline.visible = false;
  scene.add(outline);

  function resize() {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  // ---------- state ----------
  let world = null;
  let dimEdits = { 0: {}, 1: {} };
  const meshes = new Map();
  const remotes = new Map();          // multiplayer avatars
  const p = { x: 8.5, y: 40, z: 8.5, yaw: 0, pitch: 0, vy: 0, onGround: false, fly: false };
  let hotbar = DEFAULT_HOTBAR.slice();
  let slot = 0, gameTime = 0.25, hit = null, breakCd = 0, mouseL = false, autosaveT = 0;
  let invOpen = false, guestMode = false, lastSpace = 0;
  let portalTimer = 0, portalLock = false;
  const keys = {};

  // ---------- UI ----------
  const menu = $('menu'), hud = $('hud'), status = $('status'), toast = $('toast'), debugEl = $('debug');
  const hotbarEl = $('hotbar'), invEl = $('inventory'), fx = $('portalfx'), mpHud = $('mp-hud');
  const slotEls = [];

  function iconCanvas(id, size) {
    const cv = document.createElement('canvas'); cv.width = cv.height = size;
    const cg = cv.getContext('2d'); cg.imageSmoothingEnabled = false;
    const t = BLOCKS[id].side;
    cg.drawImage(atlas, (t % ATLAS_N) * TILE, Math.floor(t / ATLAS_N) * TILE, TILE, TILE, 0, 0, size, size);
    return cv;
  }
  function renderHotbar() {
    hotbarEl.innerHTML = ''; slotEls.length = 0;
    hotbar.forEach((id, i) => {
      const d = document.createElement('div'); d.className = 'slot' + (i === slot ? ' sel' : '');
      d.appendChild(iconCanvas(id, 32));
      const n = document.createElement('i'); n.textContent = i + 1; d.appendChild(n);
      hotbarEl.appendChild(d); slotEls.push(d);
    });
  }
  function selectSlot(i) {
    slot = (i + 9) % 9;
    slotEls.forEach((e, k) => e.classList.toggle('sel', k === slot));
  }
  renderHotbar();

  const invGrid = $('invgrid');
  for (let id = 1; id < BLOCKS.length; id++) {
    const def = BLOCKS[id];
    if (!def || def.noplace) continue;
    const d = document.createElement('div'); d.className = 'islot'; d.title = def.name;
    d.appendChild(iconCanvas(id, 40));
    const s = document.createElement('span'); s.textContent = def.name; d.appendChild(s);
    d.onclick = () => { hotbar[slot] = id; renderHotbar(); };
    invGrid.appendChild(d);
  }

  let toastTimer = 0;
  function showToast(msg) {
    toast.textContent = msg; toast.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('show'), 2200);
  }
  function setStatus(msg, bad) { status.textContent = msg; status.style.color = bad ? '#ff8a8a' : '#9be26b'; }

  function myName() { return ($('name').value.trim() || 'Player').slice(0, 12); }
  try { $('name').value = localStorage.getItem('cubemeadow_name') || 'Player' + (10 + Math.floor(Math.random() * 90)); } catch (e) {}
  $('name').addEventListener('change', () => { try { localStorage.setItem('cubemeadow_name', myName()); } catch (e) {} });

  function refreshMenu() {
    const mp = !!Net.role;
    $('btn-continue').disabled = !Save.exists() && !world;
    $('btn-continue').textContent = world ? 'Resume Game' : 'Continue World';
    $('btn-new').disabled = mp;
    $('btn-import').disabled = mp;
    $('btn-save').classList.toggle('hidden', !world || guestMode);
    $('btn-export').disabled = !Save.exists() && !world;
    $('btn-delete').disabled = !Save.exists() || mp;
    $('btn-host').disabled = mp;
    $('btn-join').disabled = mp;
    $('btn-leave').classList.toggle('hidden', !mp);
    $('btn-leave').textContent = Net.role === 'host' ? 'Stop Hosting' : 'Leave Game';
    $('codebox').classList.toggle('hidden', Net.role !== 'host');
    $('codeval').textContent = Net.code;
    mpHud.classList.toggle('hidden', !mp);
    mpHud.textContent = mp ? `Room ${Net.code}  |  ${1 + remotes.size} online` : '';
  }

  // ---------- saving ----------
  function snapshot() {
    return {
      v: 2, seed: world.seed, dim: world.dim, time: gameTime, slot, hotbar, savedAt: Date.now(),
      player: { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, fly: p.fly },
      dims: dimEdits,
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
    meshes.forEach((m) => { if (m.mesh) { scene.remove(m.mesh); m.mesh.geometry.dispose(); } });
    meshes.clear();
  }

  function applyDimLook() {
    if (world.dim === 1) { scene.fog.near = RD * CS * 0.2; scene.fog.far = RD * CS * 0.7; }
    else { scene.fog.near = RD * CS * 0.55; scene.fog.far = RD * CS * 0.95; }
  }

  function unstick() { for (let i = 0; i < 80 && collides(); i++) p.y += 1; }

  function startWorld(data, seedText) {
    clearMeshes();
    if (data) {
      dimEdits = data.dims ? { 0: data.dims[0] || {}, 1: data.dims[1] || {} } : { 0: data.edits || {}, 1: {} };
      const dim = data.dim === 1 ? 1 : 0;
      world = new World(data.seed, dim, dimEdits[dim]);
      Object.assign(p, data.player, { vy: 0, onGround: false });
      gameTime = data.time || 0.25;
      hotbar = (Array.isArray(data.hotbar) && data.hotbar.length === 9 && data.hotbar.every((id) => BLOCKS[id] && !BLOCKS[id].noplace))
        ? data.hotbar.slice() : DEFAULT_HOTBAR.slice();
      renderHotbar(); selectSlot(data.slot | 0);
      unstick();
    } else {
      const seed = seedText ? (/^-?\d+$/.test(seedText) ? parseInt(seedText, 10) : hashString(seedText)) : (Math.random() * 2147483647) | 0;
      dimEdits = { 0: {}, 1: {} };
      world = new World(seed, 0, dimEdits[0]);
      const sy = world.findStand(8, 8);
      Object.assign(p, { x: 8.5, y: sy, z: 8.5, yaw: 0, pitch: 0, vy: 0, onGround: false, fly: false });
      gameTime = 0.25;
      hotbar = DEFAULT_HOTBAR.slice(); renderHotbar(); selectSlot(0);
      Save.write(snapshot());
    }
    applyDimLook();
    portalTimer = 0; portalLock = false;
    hud.classList.remove('hidden');
    refreshMenu();
    lockPointer();
  }

  // ---------- meshing ----------
  function buildChunk(cx, cz) {
    const k = chunkKey(cx, cz);
    const old = meshes.get(k);
    if (old && old.mesh) { scene.remove(old.mesh); old.mesh.geometry.dispose(); }
    const geo = world.buildGeometry(cx, cz);
    let mesh = null;
    if (geo) { mesh = new THREE.Mesh(geo, material); mesh.position.set(cx * CS, 0, cz * CS); scene.add(mesh); }
    meshes.set(k, { mesh, cx, cz });
  }
  function remesh(cx, cz) { if (meshes.has(chunkKey(cx, cz))) buildChunk(cx, cz); }

  function updateChunks(limit) {
    const pcx = Math.floor(p.x / CS), pcz = Math.floor(p.z / CS);
    const need = [];
    for (let dx = -RD; dx <= RD; dx++) for (let dz = -RD; dz <= RD; dz++) {
      const d = dx * dx + dz * dz;
      if (d > RD * RD + 1) continue;
      if (!meshes.has(chunkKey(pcx + dx, pcz + dz))) need.push([d, pcx + dx, pcz + dz]);
    }
    need.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < Math.min(limit, need.length); i++) buildChunk(need[i][1], need[i][2]);
    meshes.forEach((m, k) => {
      if (Math.abs(m.cx - pcx) > RD + 2 || Math.abs(m.cz - pcz) > RD + 2) {
        if (m.mesh) { scene.remove(m.mesh); m.mesh.geometry.dispose(); }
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
    const x0 = Math.floor(p.x - HALF), x1 = Math.floor(p.x + HALF - 1e-4);
    const y0 = Math.floor(p.y), y1 = Math.floor(p.y + HEIGHT - 1e-4);
    const z0 = Math.floor(p.z - HALF), z1 = Math.floor(p.z + HALF - 1e-4);
    for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++)
      if (isSolid(world.getBlock(x, y, z))) return true;
    return false;
  }
  function move(axis, d) {
    const n = Math.max(1, Math.ceil(Math.abs(d) / 0.2)), s = d / n;
    for (let i = 0; i < n; i++) {
      p[axis] += s;
      if (collides()) {
        p[axis] -= s;
        if (axis === 'y') { if (s < 0) p.onGround = true; p.vy = 0; }
        return;
      }
    }
  }

  function updatePlayer(dt) {
    const fx_ = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    let mx = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), mz = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
    const len = Math.hypot(mx, mz) || 1; mx /= len; mz /= len;
    const sprint = keys.ShiftLeft || keys.ShiftRight;
    const speed = p.fly ? (sprint ? 20 : 11) : (sprint ? 5.6 : 4.3);
    const vx = (fx_ * mz + rx * mx) * speed, vz = (fz * mz + rz * mx) * speed;

    if (p.fly) {
      p.vy = ((keys.Space ? 1 : 0) - (keys.KeyC ? 1 : 0)) * speed;
    } else {
      p.vy = Math.max(-50, p.vy - 28 * dt);
      if (keys.Space && p.onGround) p.vy = 8.6;
    }
    p.onGround = false;
    move('x', vx * dt); move('z', vz * dt); move('y', p.vy * dt);
    if (p.fly && p.onGround) p.fly = false;
    if (p.y < -20) { p.y = world.findStand(Math.floor(p.x), Math.floor(p.z)); p.vy = 0; }
  }

  // ---------- gates (portals to Emberdeep) ----------
  const NEIGH = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];

  function checkFrame(axis, ox, oy, oz) {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) {
      const x = ox + (axis === 0 ? i : 0), z = oz + (axis === 1 ? i : 0), y = oy + j;
      const border = i === 0 || i === 3 || j === 0 || j === 4;
      const id = world.getBlock(x, y, z);
      if (border ? id !== B.NIGHTGLASS : id !== B.AIR) return false;
    }
    return true;
  }
  function tryLightGate(px, py, pz) {
    for (let axis = 0; axis < 2; axis++) for (let a = 0; a < 4; a++) for (let b = 0; b < 5; b++) {
      const ox = axis === 0 ? px - a : px, oz = axis === 1 ? pz - a : pz, oy = py - b;
      if (!checkFrame(axis, ox, oy, oz)) continue;
      batched(() => {
        for (let i = 1; i <= 2; i++) for (let j = 1; j <= 3; j++)
          applyEdit(ox + (axis === 0 ? i : 0), oy + j, oz + (axis === 1 ? i : 0), B.PORTAL);
      });
      showToast('The gate hums to life');
      return true;
    }
    return false;
  }
  function collapseGate(x, y, z) {
    const stack = NEIGH.map((d) => [x + d[0], y + d[1], z + d[2]]);
    let guard = 0;
    batched(() => {
      while (stack.length && guard++ < 200) {
        const [a, b, c] = stack.pop();
        if (world.getBlock(a, b, c) !== B.PORTAL) continue;
        applyEdit(a, b, c, B.AIR);
        for (const d of NEIGH) stack.push([a + d[0], b + d[1], c + d[2]]);
      }
    });
  }

  function findGate(x, z) {
    let best = null, bd = 1e9;
    for (let dx = -10; dx <= 10; dx++) for (let dz = -10; dz <= 10; dz++) {
      const d = dx * dx + dz * dz;
      if (d >= bd) continue;
      for (let y = 1; y < WH - 1; y++) {
        if (world.getBlock(x + dx, y, z + dz) === B.PORTAL) { best = { x: x + dx + 0.5, y, z: z + dz + 0.5 }; bd = d; break; }
      }
    }
    return best;
  }
  function buildGateAt(x, z) {
    const sy = world.findStand(x, z), ox = x - 1, oz = z, oy = sy - 1;
    batched(() => {
      for (let xx = ox - 1; xx <= ox + 4; xx++) for (let zz = oz - 1; zz <= oz + 1; zz++) for (let yy = oy; yy <= oy + 5; yy++) {
        const onPlane = zz === oz && xx >= ox && xx <= ox + 3 && yy >= oy && yy <= oy + 4;
        const frame = onPlane && (xx === ox || xx === ox + 3 || yy === oy || yy === oy + 4);
        const inner = onPlane && !frame;
        let id;
        if (frame) id = B.NIGHTGLASS;
        else if (inner) id = B.PORTAL;
        else if (yy === oy) id = world.getBlock(xx, yy, zz) === B.AIR ? B.BASALT : -1;
        else id = B.AIR;
        if (id >= 0 && world.getBlock(xx, yy, zz) !== id) applyEdit(xx, yy, zz, id);
      }
    });
    return { x: ox + 2, y: sy, z: oz + 0.5 };
  }

  function enterDim(to, x, z) {
    clearMeshes();
    world = new World(world.seed, to, dimEdits[to]);
    applyDimLook();
    const bx = Math.floor(x), bz = Math.floor(z);
    const dest = findGate(bx, bz) || buildGateAt(bx, bz);
    p.x = dest.x; p.y = dest.y; p.z = dest.z; p.vy = 0;
    portalLock = true; portalTimer = 0;
    updateChunks(12);
    showToast(to === 1 ? 'Entering Emberdeep' : 'Back in the Meadow');
  }

  function checkGate(dt) {
    const bx = Math.floor(p.x), bz = Math.floor(p.z);
    const inside = world.getBlock(bx, Math.floor(p.y + 0.1), bz) === B.PORTAL || world.getBlock(bx, Math.floor(p.y + 1.2), bz) === B.PORTAL;
    if (!inside) { portalLock = false; portalTimer = Math.max(0, portalTimer - dt * 2); }
    else if (!portalLock) {
      portalTimer += dt;
      if (portalTimer >= 1.6) { portalTimer = 0; enterDim(world.dim ? 0 : 1, p.x, p.z); }
    }
    fx.style.opacity = String(Math.min(0.85, portalTimer / 1.6));
  }

  // ---------- interaction ----------
  const dirVec = new THREE.Vector3();
  function raycast() {
    camera.getWorldDirection(dirVec);
    const o = { x: p.x, y: p.y + 1.62, z: p.z };
    const d = { x: dirVec.x, y: dirVec.y, z: dirVec.z };
    let x = Math.floor(o.x), y = Math.floor(o.y), z = Math.floor(o.z);
    const sx = d.x > 0 ? 1 : -1, sy = d.y > 0 ? 1 : -1, sz = d.z > 0 ? 1 : -1;
    const td = (dd) => (dd !== 0 ? Math.abs(1 / dd) : Infinity);
    const tdx = td(d.x), tdy = td(d.y), tdz = td(d.z);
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
      if (id !== B.AIR) return { x, y, z, nx, ny, nz, id };
    }
    return null;
  }

  function breakBlock() {
    if (!hit || BLOCKS[hit.id].unbreakable) return;
    const { x, y, z, id } = hit;
    applyEdit(x, y, z, B.AIR);
    if (id === B.NIGHTGLASS) collapseGate(x, y, z);
  }
  function placeBlock() {
    if (!hit) return;
    const x = hit.x + hit.nx, y = hit.y + hit.ny, z = hit.z + hit.nz;
    if (y < 0 || y >= WH || world.getBlock(x, y, z) !== B.AIR) return;
    const overlap = p.x + HALF > x && p.x - HALF < x + 1 && p.z + HALF > z && p.z - HALF < z + 1 && p.y + HEIGHT > y && p.y < y + 1;
    if (overlap) return;
    const id = hotbar[slot];
    applyEdit(x, y, z, id);
    if (id === B.NIGHTGLASS) tryLightGate(x, y, z);
  }

  // ---------- inventory ----------
  function openInventory() { invOpen = true; document.exitPointerLock(); }
  function closeInventory() { invOpen = false; invEl.classList.add('hidden'); lockPointer(); }

  // ---------- input ----------
  function lockPointer() { try { canvas.requestPointerLock(); } catch (e) {} }
  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === canvas;
    menu.classList.toggle('hidden', locked || invOpen);
    invEl.classList.toggle('hidden', locked || !invOpen);
    if (!locked) { mouseL = false; for (const k in keys) keys[k] = false; if (world) saveNow(true); refreshMenu(); }
  });
  document.addEventListener('pointerlockerror', () => { if (world) setStatus('Click "Resume Game" to start playing.'); });
  document.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement !== canvas) return;
    p.yaw -= e.movementX * 0.0022;
    p.pitch = Math.max(-1.55, Math.min(1.55, p.pitch - e.movementY * 0.0022));
  });
  document.addEventListener('mousedown', (e) => {
    if (document.pointerLockElement !== canvas || !world) return;
    if (e.button === 0) { mouseL = true; breakBlock(); breakCd = 0.22; }
    else if (e.button === 2) placeBlock();
    else if (e.button === 1 && hit) { const i = hotbar.indexOf(hit.id); if (i >= 0) selectSlot(i); else if (!BLOCKS[hit.id].noplace) { hotbar[slot] = hit.id; renderHotbar(); } }
  });
  document.addEventListener('mouseup', (e) => { if (e.button === 0) mouseL = false; });
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('wheel', (e) => {
    if (document.pointerLockElement === canvas) selectSlot(slot + (e.deltaY > 0 ? 1 : -1));
  }, { passive: true });
  document.addEventListener('keydown', (e) => {
    if (invOpen) { if (e.code === 'KeyE' || e.code === 'Escape') { e.preventDefault(); closeInventory(); } return; }
    if (document.pointerLockElement !== canvas) return;
    keys[e.code] = true;
    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) {
        const now = performance.now();
        if (now - lastSpace < 300) { p.fly = !p.fly; p.vy = 0; showToast(p.fly ? 'Flying on' : 'Flying off'); lastSpace = 0; }
        else lastSpace = now;
      }
    }
    if (e.code.startsWith('Digit')) { const n = parseInt(e.code.slice(5), 10); if (n >= 1 && n <= 9) selectSlot(n - 1); }
    if (e.code === 'KeyF') { p.fly = !p.fly; p.vy = 0; showToast(p.fly ? 'Flying on' : 'Flying off'); }
    if (e.code === 'KeyE') openInventory();
    if (e.code === 'F3') { e.preventDefault(); debugEl.classList.toggle('hidden'); }
  });
  document.addEventListener('keyup', (e) => { keys[e.code] = false; });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

  // ---------- multiplayer ----------
  function makeLabel(text) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
    const c = cv.getContext('2d');
    c.font = 'bold 30px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const w = c.measureText(text).width + 24;
    c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect((256 - w) / 2, 10, w, 44);
    c.fillStyle = '#fff'; c.fillText(text, 128, 33);
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, fog: false }));
    spr.scale.set(1.6, 0.4, 1); spr.position.set(0, 2.15, 0);
    return spr;
  }
  function makeRemote(id, name) {
    const g = new THREE.Group();
    let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0;
    const hue = Math.abs(h) % 360;
    const mBody = new THREE.MeshBasicMaterial({ color: new THREE.Color(`hsl(${hue},60%,50%)`) });
    const mLegs = new THREE.MeshBasicMaterial({ color: new THREE.Color(`hsl(${hue},40%,30%)`) });
    const mSkin = new THREE.MeshBasicMaterial({ color: 0xf0c8a0 });
    const mDark = new THREE.MeshBasicMaterial({ color: 0x222222 });
    const box = (w, hh, d, m, x, y, z) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), m); mesh.position.set(x, y, z); g.add(mesh); };
    box(0.25, 0.7, 0.25, mLegs, -0.13, 0.35, 0); box(0.25, 0.7, 0.25, mLegs, 0.13, 0.35, 0);
    box(0.5, 0.7, 0.25, mBody, 0, 1.05, 0);
    box(0.2, 0.7, 0.2, mBody, -0.36, 1.05, 0); box(0.2, 0.7, 0.2, mBody, 0.36, 1.05, 0);
    box(0.46, 0.46, 0.46, mSkin, 0, 1.62, 0); box(0.3, 0.08, 0.02, mDark, 0, 1.64, -0.24);
    g.add(makeLabel(name));
    scene.add(g);
    return { g, d: 0, tx: 0, ty: 0, tz: 0, yaw: 0 };
  }
  function removeRemote(id) {
    const r = remotes.get(id);
    if (!r) return;
    scene.remove(r.g); remotes.delete(id); refreshMenu();
  }
  function clearRemotes() { for (const id of Array.from(remotes.keys())) removeRemote(id); }

  function handleNet(m) {
    if (!world || !m || typeof m !== 'object') return;
    if (m.t === 'p') {
      if (![m.x, m.y, m.z].every(Number.isFinite)) return;
      let r = remotes.get(m.id);
      if (!r) { r = makeRemote(String(m.id), String(m.n || 'Player').slice(0, 12)); remotes.set(m.id, r); r.g.position.set(m.x, m.y, m.z); refreshMenu(); }
      r.d = m.d === 1 ? 1 : 0; r.tx = m.x; r.ty = m.y; r.tz = m.z; r.yaw = Number.isFinite(m.yw) ? m.yw : 0;
    } else if (m.t === 'blk') {
      if (![m.d, m.x, m.y, m.z, m.b].every(Number.isInteger) || (m.d !== 0 && m.d !== 1)) return;
      if (m.y < 0 || m.y >= WH || (m.b !== 0 && !BLOCKS[m.b])) return;
      if (m.d === world.dim) world.setBlock(m.x, m.y, m.z, m.b).forEach(([cx, cz]) => remesh(cx, cz));
      else recordEdit(dimEdits[m.d], m.x, m.y, m.z, m.b);
    } else if (m.t === 'bye') removeRemote(m.id);
  }
  Net.onMessage = handleNet;
  Net.onCount = refreshMenu;
  Net.onWelcomeReq = () => ({
    t: 'welcome', seed: world.seed, time: gameTime, dims: dimEdits, hostName: myName(),
    at: { d: world.dim, x: p.x, y: p.y, z: p.z },
  });

  function leaveMultiplayer() {
    const wasGuest = guestMode;
    Net.close(); clearRemotes(); guestMode = false;
    if (wasGuest) {
      world = null; clearMeshes(); hud.classList.add('hidden'); invOpen = false; invEl.classList.add('hidden');
      document.exitPointerLock(); menu.classList.remove('hidden');
    }
    refreshMenu();
  }

  $('btn-host').onclick = () => {
    if (!Net.available()) { setStatus('Multiplayer library failed to load (check your internet).', true); return; }
    if (Net.role) return;
    Net.name = myName();
    if (!world) { startWorld(Save.load() || null, ''); }
    setStatus('Creating room...');
    Net.host((code) => { setStatus('Room ready. Share the code: ' + code); showToast('Room code: ' + code); refreshMenu(); },
      (err) => { setStatus('Could not host: ' + (err.message || err.type), true); refreshMenu(); });
  };
  $('btn-join').onclick = () => {
    if (!Net.available()) { setStatus('Multiplayer library failed to load (check your internet).', true); return; }
    const code = $('code').value.trim();
    if (code.length < 4) { setStatus('Enter the room code first.', true); return; }
    Net.name = myName();
    if (world && !guestMode) saveNow(true);
    setStatus('Connecting...');
    Net.join(code,
      (m) => {
        guestMode = true; clearRemotes();
        startWorld({ seed: m.seed, dims: m.dims, dim: m.at.d, time: m.time, slot: 0, hotbar: null,
          player: { x: m.at.x + 1.5, y: m.at.y + 1, z: m.at.z, yaw: 0, pitch: 0, fly: false } });
        setStatus("Joined " + (m.hostName || 'host') + "'s world.");
      },
      (err) => { setStatus(err.type === 'peer-unavailable' ? 'No room found with that code.' : (err.message || 'Could not connect.'), true); refreshMenu(); },
      () => { showToast('The host left the game'); setStatus('The host left the game.', true); leaveMultiplayer(); }
    );
    refreshMenu();
  };
  $('btn-leave').onclick = () => { leaveMultiplayer(); setStatus('Left multiplayer.'); };
  $('btn-copy').onclick = () => { try { navigator.clipboard.writeText(Net.code); setStatus('Code copied.'); } catch (e) { setStatus('Copy failed; select the code manually.', true); } };

  setInterval(() => {
    if (!world || !Net.role) return;
    Net.send({ t: 'p', n: myName(), d: world.dim, x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), yw: +p.yaw.toFixed(2) });
  }, 100);

  // ---------- menu buttons ----------
  $('btn-continue').onclick = () => {
    if (world) { lockPointer(); return; }
    const d = Save.load();
    if (!d) { setStatus('No valid save found.', true); return; }
    startWorld(d);
  };
  $('btn-new').onclick = () => {
    if (Save.exists() && !confirm('Start a new world? This replaces your current save.')) return;
    startWorld(null, $('seed').value.trim());
  };
  $('btn-save').onclick = () => { setStatus(saveNow(true) ? 'World saved.' : 'Save failed.', false); };
  $('btn-export').onclick = () => {
    const d = world ? snapshot() : Save.load();
    if (d) { Save.exportFile(d); setStatus('Save exported.'); }
  };
  $('btn-import').onclick = () => $('file').click();
  $('file').onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try { const d = await Save.importFile(f); startWorld(d); saveNow(true); }
    catch (err) { setStatus(err.message, true); }
  };
  $('btn-delete').onclick = () => {
    if (!confirm('Delete your saved world permanently?')) return;
    Save.remove(); world = null; clearMeshes(); hud.classList.add('hidden');
    setStatus('Save deleted.'); refreshMenu();
  };
  window.addEventListener('pagehide', () => { if (world) saveNow(true); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && world) saveNow(true); });

  // ---------- main loop ----------
  const sky = new THREE.Color(), skyDay = new THREE.Color(0x8cc4ee), skyNight = new THREE.Color(0x070b1c), skyDusk = new THREE.Color(0xe08a5a), skyEmber = new THREE.Color(0x2a0c0c);
  let last = performance.now(), fpsT = 0, fpsN = 0, fps = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    fpsT += dt; fpsN++; if (fpsT >= 0.5) { fps = Math.round(fpsN / fpsT); fpsT = 0; fpsN = 0; }

    if (world) {
      const active = document.pointerLockElement === canvas;
      if (active) {
        updatePlayer(dt);
        checkGate(dt);
        gameTime = (gameTime + dt / DAY_LENGTH) % 1;
        autosaveT += dt;
        if (autosaveT >= 15) { autosaveT = 0; saveNow(true); }
        if (mouseL) { breakCd -= dt; if (breakCd <= 0) { breakBlock(); breakCd = 0.22; } }
      }
      updateChunks(active ? 2 : 4);

      remotes.forEach((r) => {
        r.g.visible = r.d === world.dim;
        const k = Math.min(1, dt * 12);
        r.g.position.x += (r.tx - r.g.position.x) * k;
        r.g.position.y += (r.ty - r.g.position.y) * k;
        r.g.position.z += (r.tz - r.g.position.z) * k;
        r.g.rotation.y = r.yaw;
      });

      camera.position.set(p.x, p.y + 1.62, p.z);
      camera.rotation.y = p.yaw; camera.rotation.x = p.pitch;
      camera.updateMatrixWorld();

      hit = raycast();
      outline.visible = !!hit;
      if (hit) outline.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);

      if (world.dim === 1) {
        sky.copy(skyEmber);
        material.color.setRGB(0.95, 0.72, 0.6);
      } else {
        const sun = Math.sin(gameTime * Math.PI * 2);
        const dayF = Math.max(0, Math.min(1, sun * 2 + 0.5));
        sky.copy(skyNight).lerp(skyDay, dayF);
        sky.lerp(skyDusk, Math.max(0, 1 - Math.abs(sun) * 5) * 0.5);
        material.color.setScalar(0.28 + 0.72 * dayF);
      }
      scene.background = sky; scene.fog.color.copy(sky);

      if (!debugEl.classList.contains('hidden')) {
        debugEl.textContent = `Cubemeadow  ${fps} fps\nXYZ ${p.x.toFixed(2)} ${p.y.toFixed(2)} ${p.z.toFixed(2)}\nDimension ${world.dim ? 'Emberdeep' : 'Meadow'}  Seed ${world.seed}\nChunk ${Math.floor(p.x / CS)}, ${Math.floor(p.z / CS)}  ${p.fly ? 'FLYING' : ''}`;
      }
    } else {
      scene.background = skyDay;
    }
    renderer.render(scene, camera);
  }

  // small hook for debugging / automated tests
  window.cubemeadow = { p, getWorld: () => world, applyEdit, enterDim, buildGateAt, handleNet, tryLightGate, collapseGate, hotbar: () => hotbar };

  refreshMenu();
  if (Save.exists()) setStatus('Saved world found. Press Continue World.');
  requestAnimationFrame(frame);
})();
