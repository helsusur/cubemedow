// Cubemeadow: rendering, input, physics, interaction, saving.
(function () {
  const RD = 6;                       // render distance in chunks
  const DAY_LENGTH = 600;             // seconds per day
  const REACH = 6;
  const HOTBAR = [B.GRASS, B.DIRT, B.STONE, B.SAND, B.LOG, B.LEAVES, B.PLANKS, B.BRICK, B.GLASS];

  // ---------- renderer / scene ----------
  const canvas = document.getElementById('game');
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
  const meshes = new Map();           // chunk key -> { mesh, cx, cz }
  const p = { x: 8.5, y: 40, z: 8.5, yaw: 0, pitch: 0, vy: 0, onGround: false, fly: false };
  let slot = 0, gameTime = 0.25, playing = false, hit = null, breakCd = 0, mouseL = false, autosaveT = 0;
  const keys = {};

  // ---------- UI ----------
  const $ = (id) => document.getElementById(id);
  const menu = $('menu'), hud = $('hud'), status = $('status'), toast = $('toast'), debugEl = $('debug');
  const hotbarEl = $('hotbar');
  const slotEls = [];
  HOTBAR.forEach((id, i) => {
    const d = document.createElement('div'); d.className = 'slot';
    const cv = document.createElement('canvas'); cv.width = cv.height = 32;
    const cg = cv.getContext('2d'); cg.imageSmoothingEnabled = false;
    const t = id === B.GRASS ? 1 : BLOCKS[id].side;
    cg.drawImage(atlas, (t % 4) * 16, ((t / 4) | 0) * 16, 16, 16, 0, 0, 32, 32);
    const n = document.createElement('i'); n.textContent = i + 1;
    d.appendChild(cv); d.appendChild(n); hotbarEl.appendChild(d); slotEls.push(d);
  });
  function selectSlot(i) {
    slot = (i + HOTBAR.length) % HOTBAR.length;
    slotEls.forEach((e, k) => e.classList.toggle('sel', k === slot));
  }
  selectSlot(0);

  let toastTimer = 0;
  function showToast(msg) {
    toast.textContent = msg; toast.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('show'), 1800);
  }
  function setStatus(msg, bad) { status.textContent = msg; status.style.color = bad ? '#ff8a8a' : '#9be26b'; }

  function refreshMenu() {
    $('btn-continue').disabled = !Save.exists() && !world;
    $('btn-continue').textContent = playing || world ? 'Resume Game' : 'Continue World';
    $('btn-save').classList.toggle('hidden', !world);
    $('btn-export').disabled = !Save.exists() && !world;
    $('btn-delete').disabled = !Save.exists();
  }

  // ---------- saving ----------
  function snapshot() {
    return {
      v: 1, seed: world.seed, time: gameTime, slot, savedAt: Date.now(),
      player: { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, fly: p.fly },
      edits: world.edits,
    };
  }
  function saveNow(quiet) {
    if (!world) return false;
    const ok = Save.write(snapshot());
    if (!quiet) showToast(ok ? 'World saved' : 'Save failed (storage full?)');
    return ok;
  }

  // ---------- world lifecycle ----------
  function clearMeshes() {
    meshes.forEach((m) => { if (m.mesh) { scene.remove(m.mesh); m.mesh.geometry.dispose(); } });
    meshes.clear();
  }

  function startWorld(data, seedText) {
    clearMeshes();
    if (data) {
      world = new World(data.seed);
      world.edits = data.edits;
      Object.assign(p, data.player, { vy: 0, onGround: false });
      gameTime = data.time || 0.25;
      selectSlot(data.slot | 0);
    } else {
      const seed = seedText ? (/^-?\d+$/.test(seedText) ? parseInt(seedText, 10) : hashString(seedText)) : (Math.random() * 2147483647) | 0;
      world = new World(seed);
      const sy = world.surfaceY(8, 8) + 1;
      Object.assign(p, { x: 8.5, y: sy, z: 8.5, yaw: 0, pitch: 0, vy: 0, onGround: false, fly: false });
      gameTime = 0.25;
      selectSlot(0);
      Save.write(snapshot());
    }
    playing = true;
    hud.classList.remove('hidden');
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

  // ---------- physics ----------
  const HALF = 0.3, HEIGHT = 1.8;
  function collides() {
    const x0 = Math.floor(p.x - HALF), x1 = Math.floor(p.x + HALF - 1e-4);
    const y0 = Math.floor(p.y), y1 = Math.floor(p.y + HEIGHT - 1e-4);
    const z0 = Math.floor(p.z - HALF), z1 = Math.floor(p.z + HALF - 1e-4);
    for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++)
      if (world.getBlock(x, y, z) !== B.AIR) return true;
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
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    let mx = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), mz = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
    const len = Math.hypot(mx, mz) || 1; mx /= len; mz /= len;
    const sprint = keys.ShiftLeft || keys.ShiftRight;
    const speed = p.fly ? (sprint ? 20 : 11) : (sprint ? 5.6 : 4.3);
    const vx = (fx * mz + rx * mx) * speed, vz = (fz * mz + rz * mx) * speed;

    if (p.fly) {
      p.vy = ((keys.Space ? 1 : 0) - (keys.KeyC ? 1 : 0)) * speed;
    } else {
      p.vy = Math.max(-50, p.vy - 28 * dt);
      if (keys.Space && p.onGround) p.vy = 8.6;
    }
    p.onGround = false;
    move('x', vx * dt); move('z', vz * dt); move('y', p.vy * dt);
    if (p.fly && p.onGround) p.fly = false;
    if (p.y < -20) { p.y = world.surfaceY(Math.floor(p.x), Math.floor(p.z)) + 2; p.vy = 0; }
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

  function applyEdit(x, y, z, id) {
    const dirty = world.setBlock(x, y, z, id);
    dirty.forEach(([cx, cz]) => { if (meshes.has(chunkKey(cx, cz))) buildChunk(cx, cz); });
  }
  function breakBlock() {
    if (hit) applyEdit(hit.x, hit.y, hit.z, B.AIR);
  }
  function placeBlock() {
    if (!hit) return;
    const x = hit.x + hit.nx, y = hit.y + hit.ny, z = hit.z + hit.nz;
    if (y < 0 || y >= WH || world.getBlock(x, y, z) !== B.AIR) return;
    const overlap = p.x + HALF > x && p.x - HALF < x + 1 && p.z + HALF > z && p.z - HALF < z + 1 && p.y + HEIGHT > y && p.y < y + 1;
    if (overlap) return;
    applyEdit(x, y, z, HOTBAR[slot]);
  }

  // ---------- input ----------
  function lockPointer() { try { canvas.requestPointerLock(); } catch (e) {} }
  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === canvas;
    menu.classList.toggle('hidden', locked);
    if (!locked) { mouseL = false; if (world) saveNow(true); refreshMenu(); }
  });
  document.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement !== canvas) return;
    p.yaw -= e.movementX * 0.0022;
    p.pitch = Math.max(-1.55, Math.min(1.55, p.pitch - e.movementY * 0.0022));
  });
  document.addEventListener('mousedown', (e) => {
    if (document.pointerLockElement !== canvas || !world) return;
    if (e.button === 0) { mouseL = true; breakBlock(); breakCd = 0.22; }
    else if (e.button === 2) placeBlock();
    else if (e.button === 1 && hit) { const i = HOTBAR.indexOf(hit.id); if (i >= 0) selectSlot(i); }
  });
  document.addEventListener('mouseup', (e) => { if (e.button === 0) mouseL = false; });
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('wheel', (e) => {
    if (document.pointerLockElement === canvas) selectSlot(slot + (e.deltaY > 0 ? 1 : -1));
  }, { passive: true });
  document.addEventListener('keydown', (e) => {
    if (document.pointerLockElement !== canvas) return;
    keys[e.code] = true;
    if (e.code === 'Space') e.preventDefault();
    if (e.code.startsWith('Digit')) { const n = parseInt(e.code.slice(5), 10); if (n >= 1 && n <= 9) selectSlot(n - 1); }
    if (e.code === 'KeyF') { p.fly = !p.fly; p.vy = 0; showToast(p.fly ? 'Flying on' : 'Flying off'); }
    if (e.code === 'F3') { e.preventDefault(); debugEl.classList.toggle('hidden'); }
  });
  document.addEventListener('keyup', (e) => { keys[e.code] = false; });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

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
  $('btn-save').onclick = () => { setStatus(saveNow(true) ? 'World saved.' : 'Save failed.', !Save.exists()); };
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
    Save.remove(); world = null; playing = false; clearMeshes(); hud.classList.add('hidden');
    setStatus('Save deleted.'); refreshMenu();
  };
  window.addEventListener('pagehide', () => { if (world) saveNow(true); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && world) saveNow(true); });

  // ---------- main loop ----------
  const sky = new THREE.Color(), skyDay = new THREE.Color(0x8cc4ee), skyNight = new THREE.Color(0x070b1c), skyDusk = new THREE.Color(0xe08a5a);
  let last = performance.now(), fpsT = 0, fpsN = 0, fps = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    fpsT += dt; fpsN++; if (fpsT >= 0.5) { fps = Math.round(fpsN / fpsT); fpsT = 0; fpsN = 0; }

    if (world) {
      const active = document.pointerLockElement === canvas;
      if (active) {
        updatePlayer(dt);
        gameTime = (gameTime + dt / DAY_LENGTH) % 1;
        autosaveT += dt;
        if (autosaveT >= 15) { autosaveT = 0; saveNow(true); }
        if (mouseL) { breakCd -= dt; if (breakCd <= 0) { breakBlock(); breakCd = 0.22; } }
      }
      updateChunks(active ? 2 : 4);

      camera.position.set(p.x, p.y + 1.62, p.z);
      camera.rotation.y = p.yaw; camera.rotation.x = p.pitch;
      camera.updateMatrixWorld();

      hit = raycast();
      outline.visible = !!hit;
      if (hit) outline.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);

      // day / night
      const sun = Math.sin(gameTime * Math.PI * 2);               // 1 at noon (t=.25), -1 at midnight
      const dayF = Math.max(0, Math.min(1, sun * 2 + 0.5));
      sky.copy(skyNight).lerp(skyDay, dayF);
      const dusk = Math.max(0, 1 - Math.abs(sun) * 5) * 0.5;
      sky.lerp(skyDusk, dusk);
      scene.background = sky; scene.fog.color.copy(sky);
      material.color.setScalar(0.28 + 0.72 * dayF);

      if (!debugEl.classList.contains('hidden')) {
        debugEl.textContent = `Cubemeadow  ${fps} fps\nXYZ ${p.x.toFixed(2)} ${p.y.toFixed(2)} ${p.z.toFixed(2)}\nChunk ${Math.floor(p.x / CS)}, ${Math.floor(p.z / CS)}  Seed ${world.seed}\nTime ${(gameTime * 24).toFixed(1)}h  ${p.fly ? 'FLYING' : ''}`;
      }
    } else {
      scene.background = skyDay;
    }
    renderer.render(scene, camera);
  }

  refreshMenu();
  if (Save.exists()) setStatus('Saved world found. Press Continue World.');
  requestAnimationFrame(frame);
})();
