// Mobs: simple box-built creatures with basic physics and AI. All names and designs are original.
//  pip         - small passive critter, wanders and flees
//  bonewalker  - hostile, spawns at night and in dark caves, chases and strikes
//  wisp        - floating hostile in Emberdeep that throws fire orbs
//  folk        - friendly villager (Wanderfolk), wanders near home; trade with a Sun Ore
const MOB_TYPES = {
  pip:        { hp: 6,  hw: 0.25, h: 0.55, speed: 1.9, hostile: false, name: 'Pip' },
  bonewalker: { hp: 10, hw: 0.3,  h: 1.8,  speed: 2.5, hostile: true,  name: 'Bonewalker' },
  wisp:       { hp: 8,  hw: 0.4,  h: 0.8,  speed: 2.2, hostile: true,  name: 'Wisp', fly: true },
  folk:       { hp: 20, hw: 0.3,  h: 1.8,  speed: 1.1, hostile: false, name: 'Wanderfolk' },
};

const Mobs = {
  list: [], shots: [], scene: null,

  init(scene) { this.scene = scene; },

  box(g, w, h, d, color, x, y, z, mats) {
    const m = new THREE.MeshBasicMaterial({ color });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z); g.add(mesh); mats.push(m); return mesh;
  },

  build(type) {
    const g = new THREE.Group(), mats = [], b = (...a) => this.box(g, ...a, mats);
    if (type === 'pip') {
      b(0.34, 0.28, 0.5, 0xc9a07a, 0, 0.3, 0); b(0.26, 0.24, 0.24, 0xd9b48f, 0, 0.42, -0.3);
      b(0.07, 0.22, 0.07, 0xc9a07a, -0.07, 0.62, -0.28); b(0.07, 0.22, 0.07, 0xc9a07a, 0.07, 0.62, -0.28);
      b(0.14, 0.14, 0.14, 0xffffff, 0, 0.32, 0.3); b(0.04, 0.04, 0.02, 0x111111, -0.07, 0.45, -0.43); b(0.04, 0.04, 0.02, 0x111111, 0.07, 0.45, -0.43);
    } else if (type === 'bonewalker') {
      b(0.22, 0.8, 0.22, 0xd8d4c4, -0.13, 0.4, 0); b(0.22, 0.8, 0.22, 0xd8d4c4, 0.13, 0.4, 0);
      b(0.5, 0.75, 0.25, 0xe6e2d2, 0, 1.18, 0); b(0.16, 0.7, 0.16, 0xd8d4c4, -0.36, 1.2, -0.1); b(0.16, 0.7, 0.16, 0xd8d4c4, 0.36, 1.2, -0.1);
      b(0.46, 0.46, 0.46, 0xf0ecdc, 0, 1.78, 0); b(0.1, 0.1, 0.02, 0x201818, -0.1, 1.8, -0.24); b(0.1, 0.1, 0.02, 0x201818, 0.1, 1.8, -0.24); b(0.2, 0.05, 0.02, 0x201818, 0, 1.66, -0.24);
    } else if (type === 'wisp') {
      b(0.7, 0.7, 0.7, 0xf4f0ff, 0, 0.4, 0); b(0.12, 0.12, 0.02, 0x3a2a60, -0.16, 0.5, -0.36); b(0.12, 0.12, 0.02, 0x3a2a60, 0.16, 0.5, -0.36); b(0.28, 0.07, 0.02, 0x3a2a60, 0, 0.28, -0.36);
      for (const [x, z] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]]) b(0.1, 0.5, 0.1, 0xc9bfff, x, -0.1, z);
    } else {
      b(0.22, 0.7, 0.22, 0x5a4636, -0.12, 0.35, 0); b(0.22, 0.7, 0.22, 0x5a4636, 0.12, 0.35, 0);
      b(0.56, 0.85, 0.34, 0x8a5a9a, 0, 1.1, 0); b(0.5, 0.2, 0.2, 0xe0b88a, 0, 1.15, -0.2); b(0.44, 0.48, 0.44, 0xe0b88a, 0, 1.75, 0);
      b(0.1, 0.22, 0.1, 0xd0a074, 0, 1.7, -0.26); b(0.08, 0.08, 0.02, 0x1d3a1d, -0.1, 1.8, -0.23); b(0.08, 0.08, 0.02, 0x1d3a1d, 0.1, 1.8, -0.23); b(0.5, 0.08, 0.5, 0x5a3a6a, 0, 2.02, 0);
    }
    return { g, mats };
  },

  spawn(type, x, y, z) {
    const T = MOB_TYPES[type];
    const { g, mats } = this.build(type);
    g.position.set(x, y, z); this.scene.add(g);
    const m = { type, T, g, mats, x, y, z, vx: 0, vy: 0, vz: 0, hp: T.hp, yaw: Math.random() * 6.28, onGround: false, t: Math.random() * 5, cd: 1, flash: 0, home: [x, z], dead: false, tx: 0, tz: 0 };
    this.list.push(m);
    return m;
  },

  remove(m) { m.dead = true; this.scene.remove(m.g); },
  clear() { this.list.forEach((m) => this.scene.remove(m.g)); this.list.length = 0; this.shots.forEach((s) => this.scene.remove(s.mesh)); this.shots.length = 0; },

  hits(world, m, x, y, z) {
    const hw = m.T.hw, x0 = Math.floor(x - hw), x1 = Math.floor(x + hw), z0 = Math.floor(z - hw), z1 = Math.floor(z + hw);
    const y0 = Math.floor(y), y1 = Math.floor(y + m.T.h - 0.01);
    for (let yy = y0; yy <= y1; yy++) for (let zz = z0; zz <= z1; zz++) for (let xx = x0; xx <= x1; xx++) if (isSolid(world.getBlock(xx, yy, zz))) return true;
    return false;
  },

  physics(world, m, dt) {
    const inLiquid = isLiquid(world.getBlock(Math.floor(m.x), Math.floor(m.y + 0.3), Math.floor(m.z)));
    if (m.T.fly) { m.vy *= 0.9; }
    else m.vy = Math.max(-30, m.vy - (inLiquid ? 6 : 26) * dt);
    if (inLiquid && !m.T.fly) m.vy = Math.max(m.vy, -1.5) + 12 * dt;
    // horizontal with step-up
    for (const ax of ['x', 'z']) {
      const d = (ax === 'x' ? m.vx : m.vz) * dt;
      if (!d) continue;
      const nx = ax === 'x' ? m.x + d : m.x, nz = ax === 'z' ? m.z + d : m.z;
      if (!this.hits(world, m, nx, m.y, nz)) { m.x = nx; m.z = nz; }
      else if (m.onGround && !m.T.fly && !this.hits(world, m, nx, m.y + 1.01, nz)) { m.x = nx; m.z = nz; m.y += 1.01; }
      else { m.blocked = true; }
    }
    m.onGround = false;
    const ny = m.y + m.vy * dt;
    if (!this.hits(world, m, m.x, ny, m.z)) m.y = ny;
    else { if (m.vy < 0) m.onGround = true; m.vy = 0; }
    m.vx *= m.onGround ? 0.8 : 0.98; m.vz *= m.onGround ? 0.8 : 0.98;
  },

  // ctx: { world, player:{x,y,z}, hurtPlayer(n), isNight, dim, onDrop(type, mob), fire(from,to) }
  update(dt, ctx) {
    const { world, player } = ctx;
    for (const m of this.list) {
      if (m.dead) continue;
      m.t += dt; m.cd -= dt; m.blocked = false;
      const dx = player.x - m.x, dz = player.z - m.z, dy = (player.y + 0.9) - (m.y + m.T.h / 2), dist = Math.hypot(dx, dz);
      let wantX = 0, wantZ = 0, speed = m.T.speed;
      if (m.type === 'pip') {
        if (dist < 5) { wantX = -dx / (dist || 1); wantZ = -dz / (dist || 1); speed *= 1.6; }
        else if (m.t > 0) { if (m.t > 3) { m.t = -(1 + Math.random() * 3); m.yaw = Math.random() * 6.28; m.walk = Math.random() < 0.6; } if (m.walk) { wantX = -Math.sin(m.yaw); wantZ = -Math.cos(m.yaw); } }
      } else if (m.type === 'folk') {
        if (m.t > 4) { m.t = -(2 + Math.random() * 4); m.yaw = Math.atan2(m.home[0] - m.x, m.home[1] - m.z) + Math.PI + (Math.random() - 0.5) * 3; m.walk = Math.random() < 0.6; if (Math.hypot(m.home[0] - m.x, m.home[1] - m.z) > 9) m.yaw = Math.atan2(-(m.home[0] - m.x), -(m.home[1] - m.z)); }
        if (m.walk && m.t < 0) { wantX = -Math.sin(m.yaw); wantZ = -Math.cos(m.yaw); }
        if (dist < 3) { wantX = wantZ = 0; m.yaw = Math.atan2(-dx, -dz); }
      } else if (m.type === 'bonewalker') {
        if (dist < 20) { wantX = dx / (dist || 1); wantZ = dz / (dist || 1); m.yaw = Math.atan2(-dx, -dz); }
        if (dist < 1.3 && Math.abs(dy) < 1.8 && m.cd <= 0) { m.cd = 1.0; ctx.hurtPlayer(2, 'bonewalker'); }
        if (ctx.dim === 0 && !ctx.isNight && world.topAt(Math.floor(m.x), Math.floor(m.z)) <= Math.floor(m.y) + 1) { m.burn = (m.burn || 0) + dt; if (m.burn > 1) { m.burn = 0; this.damage(m, 2, 0, 0, ctx); } }
        if (m.blocked && m.onGround) m.vy = 8;
      } else if (m.type === 'wisp') {
        const want = player.y + 3.5, hd = dist - 9;
        m.vy += (want - m.y) * 0.8 * dt;
        if (dist < 40) { const s = Math.max(-1, Math.min(1, hd / 6)); wantX = dx / (dist || 1) * s; wantZ = dz / (dist || 1) * s; m.yaw = Math.atan2(-dx, -dz); }
        if (dist < 30 && m.cd <= 0) { m.cd = 3 + Math.random() * 1.5; ctx.fire({ x: m.x, y: m.y + 0.4, z: m.z }, { x: player.x, y: player.y + 1.0, z: player.z }); }
      }
      m.vx += (wantX * speed - m.vx) * Math.min(1, dt * 6);
      m.vz += (wantZ * speed - m.vz) * Math.min(1, dt * 6);
      if (m.type === 'pip' || m.type === 'folk') { if (wantX || wantZ) { m.yaw = Math.atan2(-wantX, -wantZ); if (m.blocked && m.onGround) m.vy = 7; } }
      this.physics(world, m, dt);
      if (m.y < -10) this.remove(m);
      m.g.position.set(m.x, m.y + (m.type === 'wisp' ? Math.sin(m.t * 3) * 0.1 : 0), m.z);
      m.g.rotation.y = m.yaw;
      if (m.flash > 0) { m.flash -= dt; const c = m.flash > 0 ? 0xff4444 : null; if (c === null) m.mats.forEach((mt, i) => { if (mt.userData.c !== undefined) mt.color.setHex(mt.userData.c); }); else m.mats.forEach((mt) => { if (mt.userData.c === undefined) mt.userData.c = mt.color.getHex(); mt.color.setHex(c); }); }
    }
    this.list = this.list.filter((m) => !m.dead);
    // projectiles
    for (const s of this.shots) {
      s.life -= dt; s.mesh.position.x += s.vx * dt; s.mesh.position.y += s.vy * dt; s.mesh.position.z += s.vz * dt;
      const p = s.mesh.position, bl = world.getBlock(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z));
      if (Math.hypot(p.x - player.x, p.z - player.z) < 0.6 && p.y > player.y - 0.2 && p.y < player.y + 1.9) { ctx.hurtPlayer(3, 'fire orb'); s.life = 0; }
      else if (isSolid(bl)) s.life = 0;
    }
    this.shots = this.shots.filter((s) => { if (s.life <= 0) { this.scene.remove(s.mesh); return false; } return true; });
  },

  shoot(from, to) {
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, d = Math.hypot(dx, dy, dz) || 1, v = 9;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), new THREE.MeshBasicMaterial({ color: 0xff9a2a }));
    mesh.position.set(from.x, from.y, from.z); this.scene.add(mesh);
    this.shots.push({ mesh, vx: dx / d * v, vy: dy / d * v, vz: dz / d * v, life: 5 });
  },

  damage(m, n, kx, kz, ctx) {
    m.hp -= n; m.flash = 0.2; m.vx += kx * 6; m.vz += kz * 6; m.vy = Math.max(m.vy, 4);
    if (m.hp <= 0 && !m.dead) { this.remove(m); if (ctx && ctx.onDrop) ctx.onDrop(m.type, m); return true; }
    return false;
  },

  // Ray vs mob boxes. Returns {m, t} for the nearest within maxT.
  raycast(o, d, maxT) {
    let best = null;
    for (const m of this.list) {
      if (m.dead) continue;
      const hw = m.T.hw + 0.05, min = [m.x - hw, m.y, m.z - hw], max = [m.x + hw, m.y + m.T.h, m.z + hw];
      let t0 = 0, t1 = maxT, ok = true;
      for (let i = 0; i < 3; i++) {
        const oi = [o.x, o.y, o.z][i], di = [d.x, d.y, d.z][i];
        if (Math.abs(di) < 1e-8) { if (oi < min[i] || oi > max[i]) { ok = false; break; } }
        else { let a = (min[i] - oi) / di, b = (max[i] - oi) / di; if (a > b) { const t = a; a = b; b = t; } t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) { ok = false; break; } }
      }
      if (ok && (!best || t0 < best.t)) best = { m, t: t0 };
    }
    return best;
  },

  count(hostile) { let n = 0; for (const m of this.list) if (!m.dead && m.T.hostile === hostile) n++; return n; },
};
