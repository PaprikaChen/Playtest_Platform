/* Playmur demo-day world v2: an archipelago of game islands in golden hour.
   One island per stop. Classic script (no modules) so it runs from file://. Needs vendor/three.global.min.js. */
(function () {
  const T = window.THREE;
  function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function jitter(geo, amt, seed, keepAbove) {
    const p = geo.attributes.position, map = new Map(), r = rng(seed);
    for (let i = 0; i < p.count; i++) {
      const k = `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`;
      if (!map.has(k)) map.set(k, [(r() - .5) * amt, (r() - .5) * amt, (r() - .5) * amt]);
      const d = map.get(k);
      p.setXYZ(i, p.getX(i) + d[0], p.getY(i) + (keepAbove !== undefined && p.getY(i) > keepAbove ? 0 : d[1]), p.getZ(i) + d[2]);
    }
    geo.computeVertexNormals();
    return geo;
  }
  const cache = new Map();
  const mat = (c, o = {}) => { const k = c + JSON.stringify(o); if (!cache.has(k)) cache.set(k, new T.MeshStandardMaterial({ color: c, flatShading: true, roughness: .9, metalness: 0, ...o })); return cache.get(k); };
  const C = {
    grass: 0xd6eebe, grass2: 0xbfe0a6, lip: 0xb5d896, snow: 0xfdf7f4,
    rock: [0xe2b296, 0xcf9488, 0xa98199, 0x8a7299], // strata top → bottom, warm to dusk
    stone: 0xf1e6e0, wood: 0x9a6a55, ink: 0x3d1c26, lantern: 0xffc24b, blue: 0x3575d4, cloud: 0xfff6f0,
    plat: 0xc7d8f7, flower: [0xffc24b, 0xf6a6b8, 0xffffff],
  };
  const sh = m => { m.castShadow = true; m.receiveShadow = true; return m; };
  const mesh = (g, c, o) => sh(new T.Mesh(g, typeof c === 'number' ? mat(c, o) : c));

  /* island: grass cap with an overhanging lip, banded strata, hanging debris */
  function island(r, depth, seed, o = {}) {
    const g = new T.Group(), R = rng(seed), seg = o.seg || 12;
    const top = o.top ?? C.grass;
    const cap = mesh(jitter(new T.CylinderGeometry(r * 1.02, r * .98, .7, seg, 1), .3, seed, .2), [mat(top), mat(top), mat(C.lip)]);
    g.add(cap);
    const lip = mesh(jitter(new T.CylinderGeometry(r * 1.05, r * .9, .5, seg, 1), .25, seed + 9), C.lip); lip.position.y = -.45; g.add(lip);
    let y = -.6, rr = r * .95;
    const bands = o.bands || 4;
    for (let i = 0; i < bands; i++) {
      const h = depth / bands * (1 - i * .08), nr = rr * (i === bands - 1 ? .08 : .74);
      const b = mesh(jitter(new T.CylinderGeometry(rr, nr, h, seg, 2), r * .13, seed + 20 + i), C.rock[Math.min(i, 3)]);
      b.position.y = y - h / 2; g.add(b); y -= h * .96; rr = nr;
    }
    // little floating rocks below
    for (let i = 0; i < (o.debris ?? 4); i++) {
      const s = .25 + R() * .55 * r / 6;
      const d = mesh(jitter(new T.DodecahedronGeometry(s, 0), s * .3, seed + 40 + i), C.rock[1 + (i % 3)]);
      const a = R() * 6.28, dd = r * (.7 + R() * .6);
      d.position.set(Math.cos(a) * dd, -depth * (.35 + R() * .5), Math.sin(a) * dd); g.add(d);
    }
    g.userData.r = r;
    return g;
  }
  function tree(h, seed, kind = 'round') {
    const g = new T.Group(), R = rng(seed);
    const tr = mesh(new T.CylinderGeometry(.1 * h / 2, .16 * h / 2, h * .45, 5), C.wood); tr.position.y = h * .22; g.add(tr);
    if (kind === 'pine') {
      for (let i = 0; i < 3; i++) { const c = mesh(jitter(new T.ConeGeometry(h * (.36 - i * .08), h * .42, 7), .05, seed + i), i % 2 ? C.grass2 : 0xa8d28f); c.position.y = h * (.5 + i * .2); g.add(c); }
    } else {
      [[0, .78, 0, .38], [.2, .62, .12, .26], [-.2, .66, -.1, .28]].forEach(([x, y, z, s], i) => {
        const b = mesh(jitter(new T.IcosahedronGeometry(h * s, 0), .06 * h, seed + i), [0xb7dd98, 0xa3d18b, 0xc6e6a8][i]); b.position.set(x * h, y * h, z * h); g.add(b);
      });
    }
    g.rotation.y = R() * 6;
    return g;
  }
  function flowers(parent, r, n, seed) {
    const R = rng(seed);
    for (let i = 0; i < n; i++) {
      const a = R() * 6.28, d = R() * r * .85;
      const f = new T.Mesh(new T.IcosahedronGeometry(.09 + R() * .06, 0), mat(C.flower[i % 3], { emissive: C.flower[i % 3], emissiveIntensity: .15 }));
      f.position.set(Math.cos(a) * d, .42, Math.sin(a) * d); parent.add(f);
    }
  }
  function rocks(parent, r, n, seed) {
    const R = rng(seed);
    for (let i = 0; i < n; i++) {
      const s = .25 + R() * .4, m = mesh(jitter(new T.DodecahedronGeometry(s, 0), .08, seed + i), C.stone);
      const a = R() * 6.28, d = r * (.3 + R() * .6); m.position.set(Math.cos(a) * d, .4, Math.sin(a) * d); parent.add(m);
    }
  }
  function waterfall(parent, x, z, h) {
    const m = new T.Mesh(new T.PlaneGeometry(.9, h), new T.MeshBasicMaterial({ color: 0xe8f4ff, transparent: true, opacity: .55, depthWrite: false, side: T.DoubleSide }));
    m.position.set(x, -h / 2 + .1, z); m.lookAt(x * 3, -h / 2, z * 3); parent.add(m);
  }
  const cloudMat = new T.MeshLambertMaterial({ color: 0xffffff, emissive: 0xffd9c2, emissiveIntensity: .32, flatShading: true });
  function cloud(seed, s = 1) {
    const g = new T.Group(), R = rng(seed), n = 3 + Math.floor(R() * 3);
    for (let i = 0; i < n; i++) {
      const m = new T.Mesh(jitter(new T.IcosahedronGeometry(1, 1), .12, seed + i), cloudMat);
      const k = (.8 + R() * .9) * s; m.scale.set(k * 1.4, k * .7, k);
      m.position.set((i - n / 2) * 1.3 * s + R() * .6, R() * .4 * s, (R() - .5) * 1.2 * s); g.add(m);
    }
    return g;
  }
  function lantern(scale = 1) {
    const g = new T.Group();
    const post = mesh(new T.CylinderGeometry(.05, .06, 1.2, 5), C.ink); post.position.y = .6; g.add(post);
    const arm = mesh(new T.BoxGeometry(.38, .05, .05), C.ink); arm.position.set(.17, 1.18, 0); g.add(arm);
    const glow = new T.Mesh(new T.OctahedronGeometry(.32, 0), new T.MeshStandardMaterial({ color: C.lantern, emissive: C.lantern, emissiveIntensity: 2.2, flatShading: true }));
    glow.position.set(.34, .96, 0); g.add(glow);
    const halo = new T.Mesh(new T.SphereGeometry(.8, 16, 12), new T.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: .28, depthWrite: false }));
    halo.position.copy(glow.position); g.add(halo);
    const l = new T.PointLight(0xffb84a, 5, 6, 1.6); l.position.copy(glow.position); g.add(l);
    g.scale.setScalar(scale); g.userData.glow = glow;
    return g;
  }
  /* a little person: capsule body, round head with rosy cheeks, hair, optional arms and props */
  const SKIN = [0xf3c9a8, 0xd9a27e, 0xa8715a, 0xf7d9c0], HAIR = [0x3d2a24, 0x6b4a3a, 0x1e1a1d, 0xc98a4a];
  function person(shirt, seed, o = {}) {
    const g = new T.Group(), R = rng(seed), lift = o.seated ? .32 : 0, skin = SKIN[Math.floor(R() * 4)];
    const body = mesh(new T.CylinderGeometry(.24, .34, .74, 10), shirt); body.position.y = .37 + lift; g.add(body);
    const top = mesh(new T.SphereGeometry(.24, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), shirt); top.position.y = .74 + lift; g.add(top);
    if (o.seated) [-.12, .12].forEach(x => { const l = mesh(new T.CylinderGeometry(.09, .09, .5, 6), 0x5a5f7a); l.rotation.x = Math.PI / 2; l.position.set(x, .4, .22); g.add(l); });
    const head = new T.Group(); head.position.y = 1.1 + lift; g.add(head);
    head.add(mesh(new T.IcosahedronGeometry(.34, 1), skin));
    const hair = mesh(new T.SphereGeometry(.355, 10, 6, 0, Math.PI * 2, 0, Math.PI * .5), HAIR[Math.floor(R() * 4)]); hair.position.set(0, .06, -.06); hair.rotation.x = -.75; head.add(hair);
    [-.11, .11].forEach(x => { const e = new T.Mesh(new T.SphereGeometry(.04, 6, 4), mat(0x1d1410)); e.position.set(x, .02, .31); head.add(e); });
    [-.2, .2].forEach(x => { const c = new T.Mesh(new T.SphereGeometry(.06, 6, 4), mat(0xff9aa8, { emissive: 0xff9aa8, emissiveIntensity: .2 })); c.position.set(x, -.08, .27); c.scale.z = .4; head.add(c); });
    const arms = [];
    if (o.arms) [-1, 1].forEach(s => {
      const a = new T.Group(); a.position.set(s * .27, .7 + lift, 0); g.add(a);
      const arm = mesh(new T.CylinderGeometry(.07, .07, .46, 6), shirt); arm.position.y = -.23; a.add(arm);
      const hand = mesh(new T.SphereGeometry(.08, 6, 4), skin); hand.position.y = -.47; a.add(hand);
      a.userData.s = s; a.userData.hand = hand; arms.push(a);
    });
    const pose = p => arms.forEach(a => { const s = a.userData.s;
      if (p === 'up') { a.rotation.set(0, 0, s * 2.7); }
      else if (p === 'forward') { a.rotation.set(-1.15, 0, -s * .25); }
      else if (p === 'thumb') { a.rotation.set(s > 0 ? -2.2 : -.2, 0, s > 0 ? .3 : .15); }
      else a.rotation.set(0, 0, s * .18); });
    pose(o.arms);
    if (o.clipboard) {
      const cb = new T.Group(); cb.position.set(0, .62 + lift, .36); cb.rotation.x = -.7; g.add(cb);
      cb.add(mesh(new T.BoxGeometry(.46, .6, .03), 0xb98a6e));
      const paper = mesh(new T.BoxGeometry(.38, .5, .035), 0xffffff); paper.position.z = .005; cb.add(paper);
      const pen = mesh(new T.CylinderGeometry(.02, .02, .32, 5), C.blue); pen.position.set(.16, .08, .06); pen.rotation.z = .8; cb.add(pen);
    }
    g.userData = { head, arms, pose, body };
    return g;
  }
  function stool() { const g = new T.Group(); const t = mesh(new T.CylinderGeometry(.3, .3, .1, 8), C.wood); t.position.y = .32; g.add(t); const l = mesh(new T.CylinderGeometry(.06, .08, .3, 5), C.wood); l.position.y = .15; g.add(l); return g; }
  function desk(w = 1.1) { const g = new T.Group(); const t = mesh(new T.BoxGeometry(w, .08, .7), 0xf3e6e0); t.position.y = .72; g.add(t); [[-w / 2 + .07, -.28], [w / 2 - .07, -.28], [-w / 2 + .07, .28], [w / 2 - .07, .28]].forEach(([x, z]) => { const l = mesh(new T.BoxGeometry(.06, .7, .06), C.wood); l.position.set(x, .36, z); g.add(l); }); return g; }

  /* screens are little canvases, so they can show a real picture */
  function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; }
  const scrMat = tex => new T.MeshBasicMaterial({ map: tex, toneMapped: false });
  const rr = (x, a, b, w, h, r) => { x.beginPath(); x.roundRect(a, b, w, h, r); x.fill(); };
  const TEX = {};
  TEX.game = () => TEX._g || (TEX._g = canvasTex(256, 160, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#8fc4ff'); g.addColorStop(1, '#ffe3c2'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = '#fff'; [[40, 30, 26], [180, 22, 20]].forEach(([a, b, r]) => { x.beginPath(); x.ellipse(a, b, r, r * .45, 0, 0, 7); x.fill(); });
    x.fillStyle = '#c7d8f7'; [[14, 118, 60], [96, 92, 52], [170, 66, 56]].forEach(([a, b, ww]) => rr(x, a, b, ww, 14, 7));
    x.fillStyle = '#ffc24b'; x.beginPath(); x.arc(196, 52, 7, 0, 7); x.fill();
    x.fillStyle = '#5c96ff'; rr(x, 34, 94, 22, 24, 4); x.fillStyle = '#1d1410'; x.fillRect(40, 101, 3, 6); x.fillRect(48, 101, 3, 6);
  }));
  TEX.video = () => TEX._v || (TEX._v = canvasTex(256, 160, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#5a4a7a'); g.addColorStop(1, '#2c2340'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = 'rgba(255,255,255,.85)'; x.beginPath(); x.moveTo(112, 52); x.lineTo(146, 72); x.lineTo(112, 92); x.fill();
    x.fillStyle = 'rgba(255,255,255,.3)'; x.fillRect(14, 132, 228, 6); x.fillStyle = '#ff8a8a'; x.fillRect(14, 132, 150, 6); x.beginPath(); x.arc(164, 135, 8, 0, 7); x.fill();
    x.fillStyle = '#fff'; x.font = 'bold 18px sans-serif'; x.fillText('47:12 / 52:40', 14, 122);
  }));
  TEX.timeline = () => TEX._t || (TEX._t = canvasTex(256, 160, (x, w, h) => {
    x.fillStyle = '#fffaf6'; x.fillRect(0, 0, w, h);
    const g = x.createLinearGradient(0, 0, 0, 100); g.addColorStop(0, '#8fc4ff'); g.addColorStop(1, '#ffe3c2'); x.fillStyle = g; rr(x, 12, 10, 232, 96, 8);
    x.fillStyle = '#c7d8f7'; rr(x, 40, 76, 60, 10, 5); rr(x, 130, 60, 60, 10, 5); x.fillStyle = '#5c96ff'; rr(x, 60, 56, 16, 18, 3);
    x.fillStyle = '#3575d4'; x.fillRect(14, 132, 228, 5);
    x.fillStyle = '#ffc24b'; [34, 88, 150, 206].forEach(a => { x.beginPath(); x.arc(a, 134, 9, 0, 7); x.fill(); });
  }));
  TEX.done = () => TEX._d || (TEX._d = canvasTex(128, 128, (x, w, h) => {
    x.fillStyle = '#3575d4'; x.beginPath(); x.arc(64, 64, 60, 0, 7); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 5; x.beginPath(); x.arc(64, 64, 50, 0, 7); x.stroke();
    x.fillStyle = '#fff'; x.font = '900 34px Nunito, sans-serif'; x.textAlign = 'center'; x.fillText('Done', 64, 76);
  }));
  TEX.scroll = () => TEX._s || (TEX._s = canvasTex(96, 128, (x, w, h) => {
    x.fillStyle = '#fbefd6'; x.fillRect(0, 0, w, h); x.fillStyle = '#c9a77a'; for (let i = 0; i < 6; i++) x.fillRect(14, 22 + i * 16, i % 2 ? 50 : 68, 5);
  }));
  function monitor(tex, w = 1.1) {
    const g = new T.Group();
    const st = mesh(new T.BoxGeometry(.1, .4, .1), C.ink); st.position.y = .2; g.add(st);
    const box = mesh(new T.BoxGeometry(w, w * .64, .08), 0x2b2430); box.position.y = .4 + w * .32; g.add(box);
    const s = new T.Mesh(new T.PlaneGeometry(w * .92, w * .56), scrMat(tex)); s.position.set(0, .4 + w * .32, .045); g.add(s);
    g.userData.screen = s; return g;
  }
  function laptop(tex) {
    const g = new T.Group();
    g.add(mesh(new T.BoxGeometry(.62, .04, .42), 0xd8d2dc));
    const lid = new T.Group(); lid.position.set(0, .02, -.2); lid.rotation.x = -.25; g.add(lid);
    const l = mesh(new T.BoxGeometry(.62, .4, .03), 0xd8d2dc); l.position.y = .2; lid.add(l);
    const s = new T.Mesh(new T.PlaneGeometry(.56, .35), scrMat(tex)); s.position.set(0, .2, .017); lid.add(s);
    return g;
  }
  function gamepad(c = 0x5a5f7a) {
    const g = new T.Group();
    const b = mesh(new T.BoxGeometry(.38, .09, .2), c); g.add(b);
    [-.17, .17].forEach(x => { const h = mesh(new T.CylinderGeometry(.08, .08, .09, 8), c); h.position.set(x, 0, .05); g.add(h); });
    [[.08, 0xe8505b], [.13, 0xffc24b]].forEach(([x, col]) => { const k = mesh(new T.CylinderGeometry(.025, .025, .03, 6), col); k.position.set(x, .055, -.02); g.add(k); });
    const d = mesh(new T.BoxGeometry(.08, .03, .025), 0x2b2430); d.position.set(-.1, .055, -.02); g.add(d);
    return g;
  }
  function chair(c = 0xf6a6b8) {
    const g = new T.Group();
    const seat = mesh(new T.BoxGeometry(.7, .14, .7), c); seat.position.y = .5; g.add(seat);
    const back = mesh(new T.BoxGeometry(.7, .8, .14), c); back.position.set(0, .95, -.3); g.add(back);
    [[-.28, -.28], [.28, -.28], [-.28, .28], [.28, .28]].forEach(([x, z]) => { const l = mesh(new T.CylinderGeometry(.04, .04, .45, 5), C.wood); l.position.set(x, .22, z); g.add(l); });
    return g;
  }
  function sofa(w = 2.8, c = 0xf6a6b8) {
    const g = new T.Group();
    const base = mesh(new T.BoxGeometry(w, .45, 1), c); base.position.y = .32; g.add(base);
    const back = mesh(new T.BoxGeometry(w, .8, .3), c); back.position.set(0, .75, -.38); g.add(back);
    [-1, 1].forEach(s => { const a = mesh(new T.BoxGeometry(.3, .62, 1), c); a.position.set(s * (w / 2 - .1), .5, 0); g.add(a); });
    for (let i = 0; i < 3; i++) { const cu = mesh(new T.BoxGeometry(w / 3 - .18, .14, .8), 0xfde3e8); cu.position.set((i - 1) * (w / 3 - .1), .6, .05); g.add(cu); }
    return g;
  }
  function beanbag(c) { const m = mesh(jitter(new T.IcosahedronGeometry(.7, 1), .08, 5), c); m.scale.set(1.1, .55, 1.1); m.position.y = .38; return m; }
  function robot() {
    const g = new T.Group();
    const body = mesh(new T.BoxGeometry(.9, .9, .7), 0xe9edf5); body.position.y = .75; g.add(body);
    const wheel = mesh(new T.CylinderGeometry(.35, .35, .3, 10), 0x8f9fc9); wheel.position.y = .25; g.add(wheel);
    const head = new T.Group(); head.position.y = 1.55; g.add(head);
    head.add(mesh(new T.BoxGeometry(.8, .6, .6), 0xe9edf5));
    const face = new T.Mesh(new T.PlaneGeometry(.62, .4), new T.MeshBasicMaterial({ color: 0x24304a })); face.position.z = .305; head.add(face);
    [-.14, .14].forEach(x => { const e = new T.Mesh(new T.CircleGeometry(.065, 10), new T.MeshBasicMaterial({ color: 0x7fd6ff, toneMapped: false })); e.position.set(x, .03, .31); head.add(e); });
    const ant = mesh(new T.CylinderGeometry(.025, .025, .3, 5), C.ink); ant.position.y = .45; head.add(ant);
    const bulb = new T.Mesh(new T.SphereGeometry(.08, 8, 6), new T.MeshStandardMaterial({ color: C.lantern, emissive: C.lantern, emissiveIntensity: 2 })); bulb.position.y = .62; head.add(bulb);
    const arms = [-1, 1].map(s => { const a = new T.Group(); a.position.set(s * .52, 1.05, 0); g.add(a); const m = mesh(new T.CylinderGeometry(.07, .07, .6, 6), 0x8f9fc9); m.position.y = -.3; a.add(m); const h = mesh(new T.SphereGeometry(.11, 6, 4), 0x8f9fc9); h.position.y = -.62; a.add(h); a.rotation.x = -1; return a; });
    g.userData = { head, arms };
    return g;
  }
  function padlock() {
    const g = new T.Group();
    const body = mesh(new T.BoxGeometry(1, .85, .4), 0xffc24b, { metalness: .2, roughness: .5 }); body.position.y = .42; g.add(body);
    const hole = mesh(new T.CylinderGeometry(.09, .09, .42, 8), C.ink); hole.rotation.x = Math.PI / 2; hole.position.y = .48; g.add(hole);
    const shackle = mesh(new T.TorusGeometry(.32, .08, 6, 14, Math.PI), 0x8a7299); shackle.position.y = .86; g.add(shackle);
    g.userData.shackle = shackle; return g;
  }

  /* merge every single-material mesh in a static group into one mesh per material (fewer draw calls) */
  function bake(group) {
    group.updateMatrixWorld(true);
    const inv = new T.Matrix4().copy(group.matrixWorld).invert(), by = new Map(), drop = [];
    group.traverse(o => {
      if (!o.isMesh || Array.isArray(o.material) || o.material.transparent) return;
      const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone());
      g.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      if (!by.has(o.material)) by.set(o.material, []);
      by.get(o.material).push(g.attributes.position.array); drop.push(o);
    });
    drop.forEach(o => o.parent.remove(o));
    by.forEach((arrs, m) => {
      const n = arrs.reduce((a, b) => a + b.length, 0), all = new Float32Array(n); let k = 0;
      arrs.forEach(a => { all.set(a, k); k += a.length; });
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(all, 3)); g.computeVertexNormals();
      group.add(sh(new T.Mesh(g, m)));
    });
    return group;
  }
  function blocky(c) { return mesh(new T.BoxGeometry(1, 1, 1), c); }

  window.PlaymurWorld2 = function (canvas) {
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.02;
    renderer.outputColorSpace = T.SRGBColorSpace;
    const scene = new T.Scene();
    scene.fog = new T.Fog(0xf5d6c0, 60, 260);
    const camera = new T.PerspectiveCamera(42, 16 / 9, .1, 900);
    const hemi = new T.HemisphereLight(0xfff0de, 0xb3a2c8, 1.35); scene.add(hemi);
    const sun = new T.DirectionalLight(0xffc286, 3.1); sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -.0004; sun.shadow.radius = 4;
    Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 220 });
    scene.add(sun); scene.add(sun.target);
    const fill = new T.DirectionalLight(0xc9b8ff, .5); fill.position.set(60, 30, -40); scene.add(fill);
    function aimSun(c) { sun.position.set(c.x - 70, c.y + 34, c.z + 22); sun.target.position.copy(c); }

    const S = 1.8, V = (x, y, z) => new T.Vector3(x * S, y, z * S); // spread the archipelago out
    const K = 1.3; // islands are drawn 1.3× bigger so each holds a small scene
    const I = {}; // island centers
    const lanterns = [];
    const put = (o, x, y, z, k = K) => { o.position.set(x, y, z); o.scale.setScalar(k); scene.add(o); return o; };
    const at = (g, o, x, z, ry = 0, y = .35) => { o.position.set(x, y, z); o.rotation.y = ry; g.add(o); return o; };
    const face = (x, z) => Math.atan2(x, z); // rotation.y that makes +z point along (x, z)

    /* 1 HUB: a tester on a beanbag talks while playing; the words float over to the developer's desk.
          On the far side, a tester at a desk answers the questions afterwards (stop 7). */
    I.hub = new T.Vector3(0, 0, 0);
    let hubTalker, hubDev, hubAnswerer;
    { const g = put(island(8, 9, 11), 0, 0, 0);
      const t = tree(5.5, 3); t.position.set(-3.2, .35, -2.2); g.add(t);
      [[-5.6, 1.4, 2.6, 'pine'], [-4.8, -4.2, 3, 'pine'], [-1, -6.2, 2.4, 'pine'], [6, -3.8, 2, 'round']].forEach(([x, z, h, k], i) => { const tt = tree(h, 30 + i, k); tt.position.set(x, .35, z); g.add(tt); });
      rocks(g, 8, 5, 50); flowers(g, 7, 40, 7);
      const l = lantern(2.1); l.position.set(-.6, .35, -.6); g.add(l); lanterns.push(l);
      waterfall(g, 6.9, 3.2, 9);
      // tester on a beanbag with a laptop
      at(g, beanbag(0x9fd3ff), -2.4, 4, 0);
      hubTalker = at(g, person(0xffc24b, 7, { seated: true, arms: 'forward' }), -2.4, 4.05, face(.6, .5), .45);
      const lp = laptop(TEX.game()); lp.position.set(0, .8, .55); lp.rotation.y = Math.PI; hubTalker.add(lp);
      // the developer's corner: rug, desk, monitor showing the timeline
      const rug = mesh(new T.CylinderGeometry(1.9, 1.9, .05, 20), 0xfde3e8); rug.position.set(3.6, .4, 1.2); g.add(rug);
      const dd = face(.95, -.3), dvx = Math.sin(dd), dvz = Math.cos(dd);
      const dk = at(g, desk(1.6), 3.2, 1.3, dd);
      const mon = monitor(TEX.timeline(), 1.2); mon.position.set(0, .76, -.1); dk.add(mon);
      at(g, stool(), 3.2 + dvx * .95, 1.3 + dvz * .95, dd);
      hubDev = at(g, person(0xb7dd98, 12, { seated: true, arms: 'forward' }), 3.2 + dvx * .95, 1.3 + dvz * .95, dd + Math.PI, .4);
      const mug = mesh(new T.CylinderGeometry(.09, .08, .18, 8), 0xffffff); mug.position.set(.55, .85, .15); dk.add(mug);
      // far side: a tester at a desk with a laptop, answering the questions
      const dk2 = at(g, desk(1.2), 2.6, -3.9, face(-.5, .87));
      const lp2 = laptop(TEX.timeline()); lp2.position.set(0, .78, 0); dk2.add(lp2);
      at(g, chair(0xffc24b), 2.6 - .5 * .7, -3.9 + .87 * .7, face(.5, -.87));
      hubAnswerer = at(g, person(0xf6a6b8, 21, { seated: true, arms: 'forward' }), 2.6 - .5 * .7, -3.9 + .87 * .7, face(.5, -.87), .6);
    }
    // speech bubbles drifting from the tester to the developer's screen
    const talkBubbles = [];
    { const bm = new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: .35, flatShading: true });
      const dm = new T.MeshBasicMaterial({ color: C.blue });
      for (let i = 0; i < 4; i++) { const b = new T.Group(); const s = new T.Mesh(new T.SphereGeometry(.5, 12, 8), bm); s.scale.set(1.25, .8, .35); b.add(s);
        const tail = new T.Mesh(new T.ConeGeometry(.16, .35, 5), bm); tail.position.set(-.35, -.42, 0); tail.rotation.z = .7; b.add(tail);
        [-.24, 0, .24].forEach(x => { const d = new T.Mesh(new T.SphereGeometry(.07, 6, 4), dm); d.position.set(x, 0, .18); b.add(d); });
        scene.add(b); talkBubbles.push(b); } }

    /* 2 PEAK: a snowy climbing mountain; a little climber hops up the ledges */
    I.peak = V(42, 2, -34);
    const peakLedges = [];
    { const g = put(island(7, 8, 21, { top: C.grass }), I.peak.x, I.peak.y, I.peak.z);
      const m = mesh(jitter(new T.ConeGeometry(5.6, 17, 9, 5), .9, 22), C.rock[0]); m.position.y = 8.6; g.add(m);
      [[-3.2, 1.2, 3.4, 9, 24], [3, -1.6, 3.1, 7, 25]].forEach(([x, z, rr, h, sd]) => { const c = mesh(jitter(new T.ConeGeometry(rr, h, 8, 3), .5, sd), C.rock[1]); c.position.set(x, h / 2 + .3, z); g.add(c); const cap = mesh(jitter(new T.ConeGeometry(rr * .38, h * .3, 8, 1), .15, sd + 1), C.snow); cap.position.set(x, h * .86 + .3, z); g.add(cap); });
      const snow = mesh(jitter(new T.ConeGeometry(2.9, 6.2, 9, 2), .3, 23), C.snow); snow.position.y = 14.4; g.add(snow);
      for (let i = 0; i < 7; i++) {
        const a = i * 1.15 + .3, rr = 5.3 - i * .55, y = 1.6 + i * 2;
        const L = mesh(jitter(new T.BoxGeometry(2.1, .45, 1.4), .12, 60 + i), i > 4 ? C.snow : C.stone);
        L.position.set(Math.cos(a) * rr, y, Math.sin(a) * rr); L.rotation.y = -a; g.add(L); peakLedges.push(L);
      }
      const flag = mesh(new T.CylinderGeometry(.05, .05, 2, 5), C.ink); flag.position.y = 18.2; g.add(flag);
      const cloth = mesh(new T.BoxGeometry(1.1, .65, .05), 0xe8505b); cloth.position.set(.56, 18.8, 0); g.add(cloth);
      [[-4.5, 3, 2.4], [4, 4, 2], [-3, -5, 2.6]].forEach(([x, z, h], i) => { const tt = tree(h, 70 + i, 'pine'); tt.position.set(x, .35, z); g.add(tt); });
    }
    const climber = person(0x9fd3ff, 33, { arms: 'down' }); climber.scale.setScalar(1.7); scene.add(climber);

    /* 2b SURVEY: testers at little desks, stuck on the questionnaire */
    I.survey = V(30, -3, -62);
    const surveyFolk = [];
    { const g = put(island(7.5, 7, 91), I.survey.x, I.survey.y, I.survey.z);
      const spots = [[-3.4, 1.6, .5, 0xf6a6b8], [-.6, -1.6, -.3, 0x9fd3ff], [2.2, 1.9, .2, 0xffc24b], [3.6, -1.8, -.6, 0xb7dd98]];
      spots.forEach(([x, z, ry, shirt], i) => {
        const u = new T.Group(); u.position.set(x, .35, z); u.rotation.y = ry; u.scale.setScalar(1.45); g.add(u);
        const d = desk(); d.position.z = .62; u.add(d); u.add(stool());
        const p = person(shirt, 200 + i, { seated: true, clipboard: true }); u.add(p); surveyFolk.push(p);
      });
      [[-5, -3, 2.4, 'pine'], [5.2, 3.4, 2.2, 'round'], [-1.5, 4.8, 1.8, 'round']].forEach(([x, z, h, k], i) => { const tt = tree(h, 95 + i, k); tt.position.set(x, .35, z); g.add(tt); });
      flowers(g, 6.5, 30, 96); rocks(g, 7, 4, 97);
      const board = mesh(new T.BoxGeometry(2.4, 1.6, .1), 0xffffff); board.position.set(-1.2, 2.2, -4.2); g.add(board);
      for (let k = 0; k < 4; k++) { const ln = mesh(new T.BoxGeometry(1.8, .06, .02), 0xd8cfd2); ln.position.set(-1.2, 2.6 - k * .3, -4.13); g.add(ln); }
      [-2.1, -.3].forEach(x => { const leg = mesh(new T.BoxGeometry(.08, 1.6, .08), C.wood); leg.position.set(x, 1.1, -4.3); g.add(leg); });
    }

    /* 3 BLOCKS: a cube island where a developer sits buried in recordings */
    I.block = V(8, -6, -84);
    const tapes = [], cups = [];
    let devScreen, devPerson, clockHands;
    { const g = new T.Group(); put(g, I.block.x, I.block.y, I.block.z);
      const R = rng(31), N = 7;
      for (let x = -N; x <= N; x++) for (let z = -N; z <= N; z++) {
        const d = Math.hypot(x, z * 1.1); if (d > N + .3) continue;
        const depth = Math.max(1, Math.round((N - d) * 1.2 + R() * 2));
        for (let y = 0; y < depth; y++) {
          const b = blocky(y === 0 ? (R() < .9 ? C.grass : C.grass2) : (y < 2 ? C.rock[0] : y < 4 ? C.rock[1] : C.rock[2]));
          b.position.set(x, -y, z); g.add(b);
        }
      }
      for (let y = 1; y < 4; y++) { const b = blocky(C.wood); b.position.set(-4, y, -3); b.scale.set(.7, 1, .7); g.add(b); }
      [[0, 4, 0], [1, 4, 0], [-1, 4, 0], [0, 4, 1], [0, 4, -1], [0, 5, 0]].forEach(([x, y, z]) => { const b = blocky(0xa3d18b); b.position.set(x - 4, y, z - 3); g.add(b); });
      bake(g);
      // the developer's desk, facing away from the camera so we see the screen over their shoulder
      const dg = new T.Group(); dg.position.copy(g.position); dg.scale.setScalar(K); scene.add(dg);
      const dir = face(-.64, -.77);
      const dk = at(dg, desk(1.8), 0, -.4, dir + Math.PI, .5);
      const mon = monitor(TEX.video(), 1.3); mon.position.set(0, .76, -.15); dk.add(mon); devScreen = mon.userData.screen;
      const chairG = at(dg, stool(), .64 * .9, -.4 + .77 * .9, dir, .5);
      devPerson = at(dg, person(0xb7dd98, 44, { seated: true, arms: 'forward' }), .64 * .9, -.4 + .77 * .9, dir, .55);
      for (let i = 0; i < 5; i++) { const c = mesh(new T.CylinderGeometry(.11, .09, .2, 8), i % 2 ? 0xffffff : 0xf6a6b8); c.position.set(-.65, .86 + i * .2, .1); dk.add(c); cups.push(c); }
      // piles of recordings around the desk
      const TP = [[-1.9, .6, 9], [-1.6, -1.6, 7], [1.7, -1.4, 8], [2.2, .7, 5], [-.9, 1.7, 4], [.9, -2.6, 6]];
      TP.forEach(([x, z, n], k) => { for (let i = 0; i < n; i++) { const t = mesh(new T.BoxGeometry(.62, .17, .38), [0x2c2340, 0x5a4a7a, 0x3d3550][(i + k) % 3]); t.position.set(x + (R() - .5) * .14, .6 + i * .18, z + (R() - .5) * .14); t.rotation.y = (R() - .5) * .6; dg.add(t); t.userData.home = t.position.clone(); tapes.push(t); } });
      // a clock on a post, hands spinning
      const post = at(dg, mesh(new T.CylinderGeometry(.07, .07, 2.4, 6), C.ink), 2.6, -2.4, 0, 1.7);
      const clock = new T.Group(); clock.position.set(2.6, 3.1, -2.4); clock.rotation.y = face(.64, .77); dg.add(clock);
      const faceM = mesh(new T.CylinderGeometry(.62, .62, .12, 20), 0xffffff); faceM.rotation.x = Math.PI / 2; clock.add(faceM);
      const rim = mesh(new T.TorusGeometry(.62, .07, 6, 20), 0xe8505b); clock.add(rim);
      clockHands = [.48, .32].map((L, i) => { const h = new T.Group(); h.position.z = .08; clock.add(h); const m = mesh(new T.BoxGeometry(.06, L, .03), C.ink); m.position.y = L / 2; h.add(m); return h; });
    }

    /* 4 ARENA: the shared link (a lantern) with testers' own little homes floating around it */
    I.arena = V(-40, -1, -62);
    const testers = [], beams = [];
    { const g = put(island(10, 8, 41, { top: 0xe9d9c6, seg: 16 }), I.arena.x, I.arena.y, I.arena.z);
      const floor = mesh(new T.CylinderGeometry(7.2, 7.2, .2, 32), 0xf3e3cf); floor.position.y = .42; g.add(floor);
      const ring = mesh(new T.TorusGeometry(7.2, .22, 6, 48), C.rock[1]); ring.rotation.x = Math.PI / 2; ring.position.y = .5; g.add(ring);
      for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28, p = mesh(new T.CylinderGeometry(.35, .42, 2.6 + (i % 3) * .5, 6), C.stone); p.position.set(Math.cos(a) * 8.6, 1.6, Math.sin(a) * 8.6); g.add(p); }
      const l = lantern(2.6); l.position.set(0, .5, 0); g.add(l); lanterns.push(l);
      const R = rng(42), dotM = new T.MeshStandardMaterial({ color: 0xfff1c9, emissive: 0xffc24b, emissiveIntensity: 1.4, flatShading: true });
      for (let i = 0; i < 40; i++) { const d = new T.Mesh(new T.IcosahedronGeometry(.17, 0), dotM); d.userData.a = R() * 6.28; d.userData.r = 1.5 + R() * 5.4; d.userData.s = .3 + R() * .5; g.add(d); testers.push(d); }
      // four homes: sofa, desk, bed, café table
      const homes = [[-19, 5, -9, 0xf6a6b8], [-6, 7, -22, 0x9fd3ff], [11, 6, -20, 0xffc24b], [21, 3, -4, 0xb7dd98]];
      const beamM = new T.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: .75, toneMapped: false });
      homes.forEach(([x, y, z, shirt], i) => {
        const hg = put(island(3.2, 3.6, 300 + i, { debris: 2 }), I.arena.x + x, I.arena.y + y, I.arena.z + z, 1.25);
        const ry = face(-x, -z) * 0 + face(20, 40);
        if (i === 0) { at(hg, sofa(2.2, 0xf6a6b8), 0, -.2, ry); const p = at(hg, person(shirt, 310, { seated: true, arms: 'forward' }), 0, 0, ry, .7); const lp = laptop(TEX.game()); lp.position.set(0, .8, .55); lp.rotation.y = Math.PI; p.add(lp); }
        if (i === 1) { const d = at(hg, desk(1.2), 0, -.4, ry); const m = monitor(TEX.game(), .9); m.position.set(0, .76, -.1); d.add(m); at(hg, stool(), .6 * Math.sin(ry), -.4 + .6 * Math.cos(ry), ry); at(hg, person(shirt, 311, { seated: true, arms: 'forward' }), .6 * Math.sin(ry), -.4 + .6 * Math.cos(ry), ry + Math.PI, .4); }
        if (i === 2) { const bed = at(hg, mesh(new T.BoxGeometry(1.6, .45, 2.4), 0xfde3e8), 0, 0, ry, .58); const pil = at(hg, mesh(new T.BoxGeometry(1.1, .25, .5), 0xffffff), -.9 * Math.sin(ry), -.9 * Math.cos(ry), ry, .92); const p = at(hg, person(shirt, 312, { seated: true, arms: 'forward' }), -.3 * Math.sin(ry), -.3 * Math.cos(ry), ry, .5); const lp = laptop(TEX.game()); lp.position.set(0, .8, .55); lp.rotation.y = Math.PI; p.add(lp); }
        if (i === 3) { const tb = at(hg, mesh(new T.CylinderGeometry(.6, .6, .07, 12), 0xffffff), 0, 0, 0, 1.05); at(hg, mesh(new T.CylinderGeometry(.06, .1, .7, 6), C.ink), 0, 0, 0, .7); const lp = laptop(TEX.game()); lp.position.set(.05, 1.1, -.05); lp.rotation.y = ry; hg.add(lp); at(hg, mesh(new T.CylinderGeometry(.09, .07, .16, 8), 0xffffff), -.35, .2, 0, 1.17); at(hg, stool(), -.8 * Math.sin(ry + Math.PI), -.8 * Math.cos(ry + Math.PI), 0); const p = at(hg, person(shirt, 313, { seated: true, arms: 'forward' }), -.8 * Math.sin(ry + Math.PI), -.8 * Math.cos(ry + Math.PI), ry + Math.PI, .4); const umb = at(hg, mesh(new T.ConeGeometry(1.6, .6, 8), 0xe8505b), 0, 0, 0, 3); at(hg, mesh(new T.CylinderGeometry(.04, .04, 2.2, 5), C.ink), 0, 0, 0, 1.9); }
        flowers(hg, 2.6, 8, 320 + i);
        // a beam of light from the home to the lantern
        const from = new T.Vector3(I.arena.x + x, I.arena.y + y + .6, I.arena.z + z), to = new T.Vector3(I.arena.x, I.arena.y + 3.4, I.arena.z);
        const len = from.distanceTo(to), bg = new T.CylinderGeometry(.09, .09, 1, 6); bg.translate(0, .5, 0);
        const bm = new T.Mesh(bg, beamM); bm.position.copy(from); bm.lookAt(to); bm.rotateX(Math.PI / 2); bm.userData.len = len; bm.scale.y = .001; scene.add(bm); beams.push(bm);
      });
    }

    /* 5 HOP: Lantern Hop platforms around a small island; an empty chair and a laptop wait for you */
    I.hop = V(-78, 3, -24);
    const plats = [];
    let player;
    { const g = put(island(5, 6, 51), I.hop.x, I.hop.y, I.hop.z, 1); flowers(g, 4.5, 20, 52);
      const tt = tree(2.6, 53); tt.position.set(-2, .35, -1.5); g.add(tt);
      const dir = face(.75, .66);
      const tb = at(g, desk(1.3), 1.2, 1.4, dir); tb.scale.setScalar(1.5);
      const lp = laptop(TEX.game()); lp.position.set(-.15, .78, 0); tb.add(lp);
      const gp = gamepad(0x3575d4); gp.position.set(.42, .8, .12); gp.rotation.y = .4; tb.add(gp);
      at(g, chair(0xf6a6b8), 1.2 + .75 * 1.2, 1.4 + .66 * 1.2, dir + Math.PI).scale.setScalar(1.5);
      [[5, 1.6, 2.5], [8.2, 3.1, .4], [10.8, 4.7, -2.8], [12, 6.3, -6.4], [10.6, 7.9, -10]].forEach(([x, y, z], i) => {
        const p = mesh(jitter(new T.CylinderGeometry(1.2, 1.05, .55, 8), .06, 5), [mat(C.plat), mat(0xffffff), mat(C.plat)]);
        p.position.set(I.hop.x + x, I.hop.y + y, I.hop.z + z); scene.add(p); plats.push(p);
        if (i === 1 || i === 3) { const l = lantern(1); l.position.copy(p.position).add(new T.Vector3(.4, .28, 0)); scene.add(l); lanterns.push(l); }
      });
      player = new T.Group();
      const body = mesh(new T.BoxGeometry(.8, .72, .7), 0x9fd3ff); body.position.y = .36; player.add(body);
      [-.16, .16].forEach(x => { const e = new T.Mesh(new T.BoxGeometry(.09, .16, .04), mat(0x1d1410)); e.position.set(x, .45, .36); player.add(e); });
      player.userData.body = body; scene.add(player);
    }

    /* 6 HOME: a cosy open-air living room (friends playing together) and a quest board */
    I.farm = V(-58, -4, -112);
    const couch = [], stamps = [];
    { const g = put(island(9, 8, 61), I.farm.x, I.farm.y, I.farm.z);
      const rug = mesh(new T.CylinderGeometry(3.4, 3.4, .05, 24), 0xfde3e8); rug.position.set(.4, .4, .4); rug.scale.z = .8; g.add(rug);
      const dir = face(-.55, -.84); // the sofa faces the TV, so the camera looks over their shoulders at the screen
      at(g, sofa(3.2, 0x9fd3ff), 1.6, 2.2, dir, .35);
      const sx = Math.cos(dir), sz = -Math.sin(dir); // sofa's right-hand axis
      [[-1, 0xf6a6b8, 'forward'], [0, 0xffc24b, 'up'], [1, 0xb7dd98, 'forward']].forEach(([k, shirt, arms], i) => {
        const p = at(g, person(shirt, 120 + i, { seated: true, arms }), 1.6 + sx * k * .95 + Math.sin(dir) * .1, 2.2 + sz * k * .95 + Math.cos(dir) * .1, dir, .7);
        if (arms === 'forward') { const gp = gamepad(i ? 0x3575d4 : 0xe8505b); gp.position.set(0, .64 + .32, .5); p.add(gp); }
        couch.push(p);
      });
      // TV on a low cabinet
      const tvx = 1.6 + Math.sin(dir) * 4.4, tvz = 2.2 + Math.cos(dir) * 4.4;
      const cab = at(g, mesh(new T.BoxGeometry(2.6, .6, .6), 0xc48b84), tvx, tvz, dir, .65);
      const tv = monitor(TEX.game(), 2.2); tv.position.set(tvx, .95, tvz); tv.rotation.y = dir + Math.PI; g.add(tv);
      const tvl = new T.PointLight(0x9fc8ff, 4, 7, 1.5); tvl.position.set(tvx - Math.sin(dir) * 1, 2, tvz - Math.cos(dir) * 1); g.add(tvl);
      // floor lamp, a plant, a snack bowl
      at(g, mesh(new T.CylinderGeometry(.05, .05, 2.4, 5), C.ink), -3.6, 2.4, 0, 1.5);
      const shade = new T.Mesh(new T.ConeGeometry(.5, .6, 8, 1, true), new T.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffc24b, emissiveIntensity: 1, side: T.DoubleSide, flatShading: true })); shade.position.set(-3.6, 2.85, 2.4); g.add(shade);
      const ll = new T.PointLight(0xffb84a, 4, 6, 1.6); ll.position.set(-3.6, 2.5, 2.4); g.add(ll);
      const bowl = at(g, mesh(new T.SphereGeometry(.4, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), 0xffffff), -.6, 1.6, 0, .82);
      for (let i = 0; i < 5; i++) at(g, mesh(new T.IcosahedronGeometry(.11, 0), 0xffc24b), -.6 + Math.cos(i * 1.3) * .2, 1.6 + Math.sin(i * 1.3) * .2, 0, .86);
      [[5.6, -4.8, 2.6], [-6, 4.6, 2.4], [4.2, 5.4, 2]].forEach(([x, z, h], i) => { const tt = tree(h, 64 + i); tt.position.set(x, .35, z); g.add(tt); });
      flowers(g, 8, 30, 66);
      waterfall(g, -7.8, 3.6, 8);
      // the quest board, facing the stop-10 camera
      const qb = new T.Group(); qb.position.set(-3.4, .35, -4.2); qb.rotation.y = face(-.5, .87); g.add(qb);
      [-1.9, 1.9].forEach(x => { const p = mesh(new T.BoxGeometry(.22, 3.6, .22), C.wood); p.position.set(x, 1.8, 0); qb.add(p); });
      const plank = mesh(new T.BoxGeometry(4.4, 2.5, .16), 0xc48b84); plank.position.y = 2.25; qb.add(plank);
      const roofB = mesh(new T.BoxGeometry(4.9, .2, .7), C.wood); roofB.position.set(0, 3.65, .1); qb.add(roofB);
      for (let i = 0; i < 4; i++) {
        const sc = new T.Mesh(new T.PlaneGeometry(.85, 1.15), new T.MeshStandardMaterial({ map: TEX.scroll(), roughness: 1 })); sc.position.set(-1.5 + i, 2.25 + (i % 2 ? -.08 : .08), .09); sc.rotation.z = (i % 2 ? .05 : -.04); qb.add(sc);
        const pin = mesh(new T.SphereGeometry(.06, 6, 4), 0xe8505b); pin.position.set(-1.5 + i, 2.75, .12); qb.add(pin);
        const st = new T.Mesh(new T.CircleGeometry(.36, 20), new T.MeshBasicMaterial({ map: TEX.done(), transparent: true, toneMapped: false })); st.position.set(-1.5 + i + .12, 2.05, .13); st.rotation.z = -.25; st.scale.setScalar(.001); qb.add(st); stamps.push(st);
      }
    }

    /* 7 WORKSHOP: a robot puts task blocks on the belt; a person with a magnifier checks them */
    I.shop = V(-8, -5, -136);
    const blocks = [];
    let bot, inspector;
    { const g = put(island(10, 7, 71, { top: 0xe9dccf }), I.shop.x, I.shop.y, I.shop.z);
      const belt = mesh(new T.BoxGeometry(17, .32, 1.6), 0x8f9fc9); belt.position.set(-1, .6, 1); g.add(belt);
      [-7, -4, -1, 2, 5].forEach(x => { const a = mesh(new T.TorusGeometry(1.35, .14, 6, 14, Math.PI), 0xffffff); a.position.set(x, .7, 1); g.add(a); });
      for (let i = 0; i < 35; i++) {
        const gold = i < 27 && i % 3 === 2;
        const b = mesh(new T.BoxGeometry(.56, .56, .56), gold ? C.lantern : 0x5c96ff); g.add(b); blocks.push(b);
        if (i < 27) { const row = Math.floor(i / 9), k = i % 9; b.position.set(6.4 + (k % 3) * .62, .7 + row * .58, -3 + Math.floor(k / 3) * .62); }
      }
      bot = at(g, robot(), -9.6, -.4, face(.4, 1));
      inspector = at(g, person(0xf6a6b8, 77, { arms: 'forward' }), 2.6, -.5, face(0, 1));
      const mg = new T.Group(); mg.position.set(.27, .7 - .5, .45); inspector.add(mg);
      const ringM = mesh(new T.TorusGeometry(.2, .04, 6, 16), C.ink); ringM.position.y = .25; mg.add(ringM);
      const glass = new T.Mesh(new T.CircleGeometry(.18, 16), new T.MeshBasicMaterial({ color: 0xcfe8ff, transparent: true, opacity: .55 })); glass.position.y = .25; mg.add(glass);
      const handle = mesh(new T.CylinderGeometry(.035, .035, .3, 5), C.wood); handle.position.y = -.05; mg.add(handle);
      inspector.userData.mg = mg;
      const basket = at(g, mesh(new T.CylinderGeometry(.9, .7, .7, 10, 1, true), C.wood), 4, -2.2, 0, .7);
      [[-6, -5, 2.2], [-3, -6, 2.6]].forEach(([x, z, h], i) => { const tt = tree(h, 74 + i, 'pine'); tt.position.set(x, .35, z); g.add(tt); });
    }

    /* 8 FOG: next levels on a level-select map, each with a padlock */
    // two rows on a level map: four in front, three behind and a little higher
    const nextPos = [[-42, 0, -366, 4.5], [-4, 2, -372, 4.5], [34, 0, -366, 4.5], [72, 2, -372, 4.5], [-34, 15, -436, 4.5], [15, 17, -442, 4.5], [64, 15, -436, 4.5]];
    I.fog = V(6, 3, -210);
    const nextMats = [], nextLanterns = [], locks = [];
    nextPos.forEach(([x, y, z, s], i) => { const g = put(island(s, s * 1.2, 80 + i), x, y, z, 1.6), ms = []; g.traverse(o => { if (o.isMesh && !o.material.emissive?.getHex()) { o.material = [].concat(o.material).map(m => { const c = m.clone(); c.transparent = true; c.opacity = .55; ms.push(c); return c; }); if (o.material.length === 1) o.material = o.material[0]; o.castShadow = false; } }); nextMats.push(ms); const l = lantern(1.7); l.position.set(-1.6, .35, 0); g.add(l); lanterns.push(l); nextLanterns.push(l);
      const lk = padlock(); lk.scale.setScalar(1.8); lk.position.set(1, .4, 1); lk.rotation.y = face(.2, 1); g.add(lk); locks.push(lk); });
    { const dm = mat(0xfff6ee, { emissive: 0xffd27a, emissiveIntensity: .5 });
      for (let i = 0; i < nextPos.length - 1; i++) { const a = new T.Vector3(...nextPos[i]), b = new T.Vector3(...nextPos[i + 1]); for (let k = 1; k < 12; k++) { const d = new T.Mesh(new T.SphereGeometry(.28, 6, 4), dm); d.position.lerpVectors(a, b, k / 12); d.position.y += .4 + Math.sin(Math.PI * k / 12) * 3; scene.add(d); } } }

    /* TODAY: a small satellite next to the block island. How teams playtest today: watch, record, survey. */
    I.today = V(22, -2, -96);
    const todaySpots = [], todayAnim = {};
    { const c = I.today, ig = put(island(3.4, 3.2, 401, { debris: 2 }), c.x, c.y, c.z); flowers(ig, 2.8, 9, 402); rocks(ig, 2.6, 3, 403);
      const g = new T.Group(); put(g, c.x, c.y, c.z);
      const cd = [.64, .77], fc = face(cd[0], cd[1]), rx = [cd[1], -cd[0]];   // toward the camera; along the row (left → right on screen)
      const spot = (t, d = 0) => [rx[0] * t + cd[0] * d, rx[1] * t + cd[1] * d];
      // 1 watch over a shoulder: a player at a laptop, a watcher with a clipboard behind them
      { const [x, z] = spot(-2.15, -.2), w = new T.Group(); w.position.set(x, .35, z); w.rotation.y = fc + 1.0; g.add(w);
        const dk = desk(1); dk.position.set(0, 0, -.55); w.add(dk); const lp = laptop(TEX.game()); lp.position.set(0, .78, -.05); lp.rotation.y = Math.PI; dk.add(lp);
        const st = stool(); st.position.set(0, 0, .15); w.add(st);
        const pl = person(0x9fd3ff, 61, { seated: true, arms: 'forward' }); pl.position.set(0, .02, .15); pl.rotation.y = Math.PI; w.add(pl);
        const wt = person(0xf6a6b8, 62, { clipboard: true }); wt.position.set(.8, 0, .65); wt.rotation.y = Math.PI * .8; w.add(wt);
        todayAnim.player = pl; todayAnim.watcher = wt; todaySpots.push(w); }
      // 2 record the session: a camera on a tripod pointed at a laptop on an empty desk
      { const [x, z] = spot(0, -.1), w = new T.Group(); w.position.set(x, .35, z); w.rotation.y = fc; g.add(w);
        const dk = desk(.9); dk.position.set(.55, 0, -.2); dk.rotation.y = -Math.PI / 2; w.add(dk); const lp = laptop(TEX.game()); lp.position.set(0, .78, 0); lp.rotation.y = 0; dk.add(lp);
        const tri = new T.Group(); tri.position.set(-.75, 0, -.2); tri.rotation.y = Math.PI / 2; w.add(tri);
        for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3, leg = mesh(new T.CylinderGeometry(.025, .03, 1.15, 5), C.ink); leg.position.set(Math.sin(a) * .2, .55, Math.cos(a) * .2); leg.rotation.set(Math.cos(a) * .32, 0, -Math.sin(a) * .32); tri.add(leg); }
        const body = mesh(new T.BoxGeometry(.32, .26, .44), 0x2b2430); body.position.y = 1.22; tri.add(body);
        const lens = mesh(new T.CylinderGeometry(.1, .12, .2, 10), 0x5a5f7a); lens.rotation.x = Math.PI / 2; lens.position.set(0, 1.22, .3); tri.add(lens);
        const rec = new T.Mesh(new T.SphereGeometry(.045, 8, 6), mat(0xe8505b, { emissive: 0xe8505b, emissiveIntensity: 1.4 })); rec.position.set(.1, 1.39, .12); tri.add(rec);
        todayAnim.rec = rec; todaySpots.push(w); }
      // 3 a survey afterwards: the form on a stool, a gamepad dropped on the grass
      { const [x, z] = spot(2.15, -.2), w = new T.Group(); w.position.set(x, .35, z); w.rotation.y = fc; g.add(w);
        const st = stool(); st.scale.setScalar(1.25); w.add(st);
        const form = canvasTex(160, 200, (x, ww, h) => { x.fillStyle = '#fffaf6'; x.fillRect(0, 0, ww, h); x.fillStyle = '#3575d4'; x.fillRect(0, 0, ww, 18); x.fillStyle = '#3a1f2b'; x.font = '800 15px Nunito, sans-serif'; x.fillText('Survey', 12, 42);
          x.fillStyle = '#c9b6bd'; [[60, 120], [74, 96]].forEach(([y, l]) => x.fillRect(12, y, l, 6)); x.strokeStyle = '#c9b6bd'; x.lineWidth = 2; x.strokeRect(12, 92, 136, 26); x.strokeRect(12, 146, 136, 26);
          x.fillStyle = '#5b4a4f'; x.font = '600 13px Nunito, sans-serif'; x.fillText('it was fine', 20, 110); x.fillText('no', 20, 164); });
        const paper = new T.Mesh(new T.PlaneGeometry(.62, .78), new T.MeshStandardMaterial({ map: form, roughness: .8 })); paper.position.set(0, .66, 0); paper.rotation.x = -Math.PI / 2 + .55; paper.castShadow = true; w.add(paper);
        const pad = gamepad(); pad.position.set(.6, .05, .35); pad.rotation.y = .7; pad.rotation.z = .15; w.add(pad);
        todaySpots.push(w); }
      const dm = mat(0xfff6ee, { emissive: 0xffd27a, emissiveIntensity: .5 }), a = new T.Vector3(I.block.x + 10, I.block.y + 1.5, I.block.z - 6), b = new T.Vector3(c.x - 4.5, c.y + .8, c.z + 1.5);
      for (let k = 1; k < 10; k++) { const d = new T.Mesh(new T.SphereGeometry(.22, 6, 4), dm); d.position.lerpVectors(a, b, k / 10); d.position.y += Math.sin(Math.PI * k / 10) * 1.6; scene.add(d); }
    }

    /* RUNS: a second satellite, between the block island and the arena, for "How a playtest runs".
       Four little stations in a row (upload, play and talk, recall card, developer review), each with a numbered flag. */
    I.runs = new T.Vector3(-30, -3, -164);
    const flags = [], routeDots = [], routeAt = [];
    { const c = I.runs, ig = put(island(4.2, 3.4, 411, { debris: 2 }), c.x, c.y, c.z); flowers(ig, 3.6, 10, 412);
      const g = new T.Group(); put(g, c.x, c.y, c.z);
      const cd = [.34, .94], fc = face(cd[0], cd[1]), rx = [cd[1], -cd[0]];
      const station = (t, d = 0) => { const w = new T.Group(); w.position.set(rx[0] * t + cd[0] * d, .35, rx[1] * t + cd[1] * d); w.rotation.y = fc; g.add(w); return w; };
      // 1 upload: a crate with the ZIP and the questions on top
      { const w = station(-3.3, -.3);
        const zip = canvasTex(128, 128, (x, ww, h) => { x.fillStyle = '#e9c48f'; x.fillRect(0, 0, ww, h); x.strokeStyle = '#b98a5a'; x.lineWidth = 8; x.strokeRect(6, 6, ww - 12, h - 12); x.fillStyle = '#3a1f2b'; x.font = '900 40px Nunito, sans-serif'; x.textAlign = 'center'; x.fillText('ZIP', 64, 78); });
        const crate = new T.Mesh(new T.BoxGeometry(.9, .75, .75), new T.MeshStandardMaterial({ map: zip, roughness: .8 })); crate.position.y = .38; crate.castShadow = true; w.add(crate);
        const q = mesh(new T.BoxGeometry(.5, .02, .62), 0xffffff); q.position.set(.05, .77, 0); q.rotation.y = .3; w.add(q); }
      // 2 play and talk: a tester on a beanbag with a laptop, a speech bubble over their head
      { const w = station(-1.1, .1); w.add(beanbag(0xc9b8ff));
        const pl = person(0xffc24b, 71, { seated: true, arms: 'forward' }); pl.position.set(0, .28, 0); w.add(pl);
        const lp = laptop(TEX.game()); lp.position.set(0, .62, .55); lp.rotation.y = Math.PI; w.add(lp);
        const bub = new T.Group(); bub.position.set(.55, 2.25, 0); w.add(bub);
        const bb = mesh(new T.SphereGeometry(.42, 12, 8), 0xffffff); bb.scale.set(1.25, .8, .45); bub.add(bb);
        [-.2, 0, .2].forEach(x => { const d = mesh(new T.SphereGeometry(.06, 6, 4), C.ink); d.position.set(x, 0, .2); bub.add(d); });
        const tail = mesh(new T.ConeGeometry(.12, .3, 5), 0xffffff); tail.position.set(-.3, -.36, 0); tail.rotation.z = 2.5; bub.add(tail);
        routeDots.bubble = bub; }
      // 3 recall card: a card on an easel with the tester's own words and a replay
      { const w = station(1.1, .1);
        const card = canvasTex(220, 160, (x, ww, h) => { x.fillStyle = '#fffaf6'; x.fillRect(0, 0, ww, h); x.fillStyle = '#9fcbff'; rr(x, 12, 14, 76, 56, 6); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(42, 30); x.lineTo(62, 42); x.lineTo(42, 54); x.fill();
          x.fillStyle = '#3575d4'; x.font = '900 18px Nunito, sans-serif'; x.fillText('0:12', 100, 34); x.fillStyle = '#3a1f2b'; x.font = '800 16px Nunito, sans-serif'; x.fillText('“wait, where', 100, 56); x.fillText('do I jump?”', 100, 76);
          x.fillStyle = '#3575d4'; rr(x, 12, 110, 96, 30, 8); x.fillStyle = '#fff'; x.font = '800 14px Nunito, sans-serif'; x.fillText('Insert quote', 20, 130); x.fillStyle = '#e8dcdf'; rr(x, 118, 110, 90, 30, 8); x.fillStyle = '#5b4a4f'; x.fillText('Replay 10 s', 126, 130); });
        [-.32, .32].forEach(x => { const l = mesh(new T.CylinderGeometry(.03, .04, 1.5, 5), C.wood); l.position.set(x, .72, -.1); l.rotation.x = -.15; w.add(l); });
        const board = new T.Mesh(new T.PlaneGeometry(1.25, .9), new T.MeshStandardMaterial({ map: card, roughness: .8 })); board.position.set(0, 1.05, 0); board.rotation.x = -.12; board.castShadow = true; w.add(board); }
      // 4 developer review: a desk with the timeline on the screen
      { const w = station(3.3, -.3); const dk = desk(1.2); dk.rotation.y = Math.PI; w.add(dk);
        const mon = monitor(TEX.timeline(), 1.05); mon.position.set(0, .76, .1); mon.rotation.y = Math.PI; dk.add(mon);
        const dv = person(0xb7dd98, 72, { seated: true, arms: 'forward' }); dv.position.set(.65, .02, .55); dv.rotation.y = fc * 0 - .9; w.add(dv); }
      // a numbered flag beside each station, and dotted steps between them
      [-3.3, -1.1, 1.1, 3.3].forEach((t, i) => { const p = new T.Vector3(rx[0] * (t - .8) + cd[0] * -1.3, .35, rx[1] * (t - .8) + cd[1] * -1.3); routeAt.push(p.clone().multiplyScalar(K).add(c));
        const f = new T.Group(); f.position.copy(p); g.add(f);
        const pole = mesh(new T.CylinderGeometry(.04, .05, 2.2, 6), 0xfffaf6); pole.position.y = 1.1; f.add(pole);
        const cloth = canvasTex(128, 96, (x, w, h) => { x.fillStyle = '#3575d4'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.font = '900 70px Nunito, sans-serif'; x.textAlign = 'center'; x.fillText(String(i + 1), w / 2 - 6, 74); });
        const fl = new T.Mesh(new T.PlaneGeometry(.8, .6), new T.MeshBasicMaterial({ map: cloth, side: T.DoubleSide, toneMapped: false })); fl.position.set(.42, 1.85, 0); f.add(fl);
        const knob = new T.Mesh(new T.SphereGeometry(.07, 8, 6), mat(0xffc24b, { emissive: 0xffb020, emissiveIntensity: .8 })); knob.position.y = 2.22; f.add(knob);
        f.rotation.y = fc; f.userData.cloth = fl; f.scale.setScalar(.001); flags.push(f); });
      const dm = mat(0xffffff, { emissive: 0x9fcbff, emissiveIntensity: .9 });
      for (let i = 0; i < 3; i++) { const seg = [], a = flags[i].position, b = flags[i + 1].position;
        for (let k = 1; k < 9; k++) { const d = mesh(new T.SphereGeometry(.07, 6, 4), dm); d.position.lerpVectors(a, b, k / 9); d.position.y = .42 + Math.sin(Math.PI * k / 9) * .25; d.visible = false; g.add(d); seg.push(d); }
        routeDots.push(seg); }
      // stepping stones from the block island and on toward the arena
      const sm = mat(0xfff6ee, { emissive: 0xffd27a, emissiveIntensity: .5 });
      [[new T.Vector3(I.block.x - 10, I.block.y + 1.5, I.block.z - 2), new T.Vector3(c.x + 5, c.y + .8, c.z + 1)], [new T.Vector3(c.x - 4, c.y + .8, c.z + 3), new T.Vector3(I.arena.x + 8, I.arena.y + 1, I.arena.z - 10)]].forEach(([a, b]) => {
        for (let k = 1; k < 12; k++) { const d = new T.Mesh(new T.SphereGeometry(.22, 6, 4), sm); d.position.lerpVectors(a, b, k / 12); d.position.y += Math.sin(Math.PI * k / 12) * 2; scene.add(d); } });
    }

    /* MURMUR, the calf: our host, on five stops only. Placed on top of the existing scenes (nothing removed). */
    const MS = K * .85, murmurs = {};
    const addM = (key, c, x, z, dir, top = .35, k = K) => { const m = window.makeMurmur(); m.position.set(c.x + x * k, c.y + top * k, c.z + z * k); m.rotation.y = dir; m.scale.setScalar(MS); m.userData.home = m.position.clone(); scene.add(m); murmurs[key] = m; return m; };
    addM('hello', I.hub, .9, 3.4, face(-.14, .99));
    addM('point', I.block, 1.75, .95, face(.3, .95), .5);
    addM('nod', I.hub, 3.9, -2.5, face(.62, -.78));
    addM('come', I.hop, 3.1, 1.1, face(.47, .88), .35, 1);
    { const c = new T.Vector3(-12, 4, -326); const ig = put(island(2.6, 3, 333, { debris: 2 }), c.x, c.y, c.z, 1.5); flowers(ig, 2.2, 10, 334); addM('map', c, 0, 0, face(.45, .9), .35, 1.5).scale.multiplyScalar(2.2); }
    // stop 5: Murmur floats in the lower-left of the view with a little wand and casts sparkles toward the timeline
    const wand = new T.Group(); murmurs.point.add(wand);
    { const stick = new T.Mesh(new T.CylinderGeometry(.025, .03, .62, 8), new T.MeshStandardMaterial({ color: 0x8a5a3c, roughness: .7 })); stick.position.y = .31; wand.add(stick);
      const sh = new T.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? .07 : .17, a = Math.PI / 2 + i * Math.PI / 5; i ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
      const star = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: .06, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 2 }), new T.MeshStandardMaterial({ color: 0xffd34d, emissive: 0xffb020, emissiveIntensity: .8, roughness: .4 }));
      star.position.set(0, .7, -.03); wand.add(star); wand.userData.star = star; }
    const sparkles = [];
    { const sg = new T.OctahedronGeometry(1, 0); for (let i = 0; i < 14; i++) { const sp = new T.Mesh(sg, new T.MeshBasicMaterial({ color: [0xffc21a, 0xff7fae, 0x5aa8ff][i % 3], transparent: true, depthWrite: false, fog: false, toneMapped: false })); sp.visible = false; scene.add(sp); sparkles.push(sp); } }
    murmurs.point.userData.armR.position.set(.6, 1.15, .2);
    if (murmurs.come) { const a = murmurs.come.userData.armR; a.position.set(.62, .95, .05); }

    /* the ribbon: one timeline that threads every island in order */
    const ribbonPts = [[2, 2.4, 6], [20, 6, -8], [36, 9, -26], [28, 4, -60], [12, 2, -78], [-12, 3, -76], [-34, 4, -64], [-60, 6, -48], [-78, 8, -30], [-82, 5, -70], [-60, 2, -104], [-34, 0, -128], [-8, 1, -140], [6, 6, -180]].map(([x, y, z]) => V(x, y, z));
    const curve = new T.CatmullRomCurve3(ribbonPts, false, 'catmullrom', .5);
    const ribbon = new T.Mesh(new T.TubeGeometry(curve, 900, .13, 8, false), new T.MeshStandardMaterial({ color: 0x6ea2ff, emissive: 0x3575d4, emissiveIntensity: .8, roughness: .4 }));
    scene.add(ribbon);

    /* sea of clouds + a few sky clouds */
    const clouds = new T.Group(); scene.add(clouds);
    const cr = rng(9);
    for (let i = 0; i < 300; i++) { const c = cloud(100 + i, 2 + cr() * 3.4); c.position.set(-260 + cr() * 480, -26 - cr() * 6, 40 - cr() * 520); c.scale.y = .7; clouds.add(c); }
    for (let i = 0; i < 12; i++) { const c = cloud(400 + i, .9 + cr() * 1.2); c.position.set(-200 + cr() * 380, 14 + cr() * 22, -60 - cr() * 360); clouds.add(c); }
    bake(clouds); clouds.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });

    const wpos = o => o.getWorldPosition(new T.Vector3());
    function setPlayer(t) {
      const HOP = 1, REST = .7, CYC = HOP + REST, n = plats.length;
      const tt = t % (CYC * (n - 1)), k = Math.min(n - 2, Math.floor(tt / CYC)), u = Math.min(CYC, tt - k * CYC), a = plats[k].position, b = plats[k + 1].position;
      if (u < REST) player.position.set(a.x, a.y + .28, a.z);
      else { const s = (u - REST) / HOP; player.position.lerpVectors(a, b, s); player.position.y += .28 + Math.sin(Math.PI * s) * 2.2; }
      const d = new T.Vector3().subVectors(b, a); player.rotation.y = Math.atan2(d.x, d.z);
    }
    /* climb: 0..6, which ledge the climber is on (fractions are mid-jump) */
    function setClimber(c) {
      const k = Math.max(0, Math.min(5, Math.floor(c))), u = Math.max(0, Math.min(1, c - k));
      const a = wpos(peakLedges[k]), b = wpos(peakLedges[Math.min(6, k + 1)]);
      const s = Math.max(0, (u - .55) / .45), e = s * s * (3 - 2 * s);
      climber.position.lerpVectors(a, b, e); climber.position.y += .28 * K + Math.sin(Math.PI * e) * 1.8;
      const d = new T.Vector3().subVectors(b, a); climber.rotation.y = Math.atan2(d.x, d.z);
      climber.userData.pose(e > 0 && e < 1 ? 'up' : c >= 6 ? 'thumb' : 'down');
    }
    function setTesters(t, gather) {
      testers.forEach((d, i) => {
        const a = d.userData.a + t * d.userData.s * .4, r = d.userData.r * (1 - gather * .55) + (1 - gather) * 7;
        d.position.set(Math.cos(a) * r, .75 + Math.abs(Math.sin(t * 3 + i)) * .25, Math.sin(a) * r);
      });
    }
    function setFolk(t) {
      surveyFolk.forEach((p, i) => { const h = p.userData.head; h.rotation.z = Math.sin(t * .9 + i * 1.7) * .18; h.rotation.x = .15 + Math.sin(t * .6 + i) * .08; });
      // the hub: talker bobs, bubbles drift to the developer's screen
      hubTalker.userData.head.rotation.z = Math.sin(t * 2.2) * .12;
      hubDev.userData.head.rotation.y = Math.sin(t * .7) * .25;
      hubAnswerer.userData.head.rotation.x = .1 + Math.sin(t * .8) * .08;
      const A = wpos(hubTalker.userData.head).add(new T.Vector3(0, .9, 0)), B = wpos(hubDev.userData.head).add(new T.Vector3(-.4, .8, 0));
      talkBubbles.forEach((b, i) => { const u = ((t * .16 + i / 4) % 1); b.position.lerpVectors(A, B, u); b.position.y += Math.sin(Math.PI * u) * 2.2; const s = Math.min(1, u * 6, (1 - u) * 6) * K; b.scale.setScalar(Math.max(.001, s)); b.lookAt(camera.position); });
      // the living room: players bounce, the middle one cheers
      couch.forEach((p, i) => { p.position.y = .7 + Math.abs(Math.sin(t * 3 + i * 1.3)) * (i === 1 ? .22 : .06); p.userData.head.rotation.z = Math.sin(t * 2 + i) * .15; if (i === 1) p.userData.arms.forEach(a => a.rotation.z = a.userData.s * (2.5 + Math.sin(t * 6) * .3)); });
      // workshop: the robot waves blocks on, the inspector sways the magnifier
      bot.userData.arms.forEach((a, i) => a.rotation.x = -1 + Math.sin(t * 3 + i * 3.14) * .35); bot.userData.head.rotation.y = Math.sin(t * .8) * .3;
      inspector.userData.mg.rotation.z = Math.sin(t * 1.5) * .25; inspector.userData.head.rotation.x = .25;
    }
    function setMurmur(t) {
      const M = murmurs;
      Object.values(M).forEach((m, i) => { if (m === M.point) return; m.position.y = m.userData.home.y + Math.abs(Math.sin(t * 2 + i)) * .05 * MS; m.userData.ears.forEach(e => e.rotation.z = e.userData.s * (.18 + Math.sin(t * 2.6 + i) * .07)); });
      // stop 1 and the finale: waving hi; bigger in the finale so it reads from far away
      Object.entries(M).forEach(([k, m]) => { m.visible = !!state.mOn[k]; });
      const h = M.hello, big = 1 + state.mBig * 4; h.scale.setScalar(MS * big); h.userData.armL.position.set(-.5 - Math.abs(Math.sin(t * 6)) * .04, 1.0 + Math.sin(t * 6) * .04 + state.mBig * .15, .3);
      h.userData.head.rotation.z = .12 + Math.sin(t * 1.2) * .05;
      // stop 5: pinned to the camera, floating in the empty lower-left, waving a wand toward the timeline
      const p = M.point;
      if (p.visible) {
        const D = 13, hh = D * Math.tan(camera.fov * Math.PI / 360), hw = hh * camera.aspect;
        const fwd = new T.Vector3(), up = new T.Vector3(), right = new T.Vector3();
        camera.getWorldDirection(fwd); right.crossVectors(fwd, camera.up).normalize(); up.crossVectors(right, fwd).normalize();
        const base = camera.position.clone().addScaledVector(fwd, D).addScaledVector(right, -.73 * hw).addScaledVector(up, -.54 * hh + Math.sin(t * 1.6) * .03 * hh);
        p.position.copy(base); p.quaternion.copy(camera.quaternion); p.rotateY(.3); p.rotateZ(Math.sin(t * 1.3) * .06);
        p.scale.setScalar(D * .065);
        const sw = Math.sin(t * 3.2);
        p.userData.armR.position.set(.66 + sw * .03, 1.05 + Math.cos(t * 3.2) * .04, .42);
        wand.position.copy(p.userData.armR.position); wand.position.z += .08; wand.rotation.set(.35, 0, -1.05 + sw * .2);
        wand.userData.star.rotation.z = t * 2;
        p.userData.head.rotation.set(0, -.2, .12 + Math.sin(t * 1.2) * .05);
        p.updateMatrixWorld(true);
        const tip = wand.userData.star.getWorldPosition(new T.Vector3());
        const goal = camera.position.clone().addScaledVector(fwd, D).addScaledVector(right, -.25 * hw).addScaledVector(up, -.42 * hh);
        sparkles.forEach((sp, k) => { const u = ((t * .35 + k / sparkles.length) % 1); sp.visible = true;
          sp.position.lerpVectors(tip, goal, u); sp.position.addScaledVector(up, Math.sin(Math.PI * u) * .12 * hh + Math.sin(k * 7.1 + t * 3) * .05 * hh);
          sp.position.addScaledVector(right, Math.sin(k * 3.7) * .12 * hw * u);
          const sc = D * .011 * Math.min(1, u * 5, (1 - u) * 4) * (.7 + .3 * Math.sin(t * 9 + k)); sp.scale.setScalar(Math.max(.001, sc)); sp.rotation.set(t * 2 + k, t * 3, 0); sp.material.opacity = Math.min(1, (1 - u) * 3); });
      } else sparkles.forEach(sp => { sp.visible = false; });
      // stop 7: looks up at the thought bubble and nods
      const n = M.nod; n.userData.head.rotation.x = -.25 + Math.max(0, Math.sin(t * 3)) * .18; n.userData.head.rotation.z = .1;
      // stop 8: pats the empty chair, waves you over
      const c = M.come; c.userData.armL.position.set(-.55, 1.0 + Math.sin(t * 5) * .06, .3 + Math.sin(t * 5) * .05);
      // stop 12: points ahead at the next islands
      const mp = M.map; mp.userData.armR.position.set(.6, 1.25, .3); mp.userData.head.rotation.y = Math.sin(t * .6) * .2;
    }
    function setBlocks(t) {
      for (let i = 27; i < 35; i++) { const u = ((i - 27) / 8 + t * .03) % 1; blocks[i].position.set(-9 + u * 16, 1.05, 1); }
    }
    function resize(w, h) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    function look(pos, target, fov) { camera.position.set(...pos); camera.lookAt(...target); if (fov) { camera.fov = fov; camera.updateProjectionMatrix(); } }
    const state = { gather: 1, ribbon: true, fog: [60, 260], lit: [0, 0, 0, 0, 0, 0, 0], climb: 6, tidy: 0, link: 1, stamps: 4, mBig: 0, mOn: {}, route: 0 };
    let tidyShown = -1;
    function frame(t, focus) {
      aimSun(focus || I.hub);
      setPlayer(t); setTesters(t, state.gather); setBlocks(t); setFolk(t); setClimber(state.climb); setMurmur(t);
      lanterns.forEach((l, i) => { l.userData.glow.rotation.y = t + i; });
      // the developer's mess: tapes lift away, cups go, the screen turns into the timeline
      const td = state.tidy;
      tapes.forEach((tp, i) => { const k = Math.max(0, Math.min(1, td * 1.6 - (i % 9) * .07)); tp.position.copy(tp.userData.home); tp.position.y += k * 3; tp.scale.setScalar(Math.max(.001, 1 - k)); });
      cups.forEach((c, i) => { c.visible = i === 0 || td < .5; });
      const want = td > .5 ? 1 : 0; if (want !== tidyShown) { tidyShown = want; devScreen.material.map = want ? TEX.timeline() : TEX.video(); devScreen.material.needsUpdate = true; }
      devPerson.userData.body.rotation.x = -td * .18; devPerson.userData.head.rotation.x = -td * .25 + (1 - td) * Math.sin(t * 5) * .05;
      clockHands[0].rotation.z = -t * (6 - td * 5.7); clockHands[1].rotation.z = -t * (.5 - td * .48);
      beams.forEach((b, i) => { const k = Math.max(0, Math.min(1, state.link * 1.4 - i * .12)); b.scale.y = Math.max(.001, b.userData.len * k); });
      stamps.forEach((s, i) => { const k = Math.max(0, Math.min(1, state.stamps - i)); const pop = k < 1 ? k * (1 + Math.sin(Math.PI * k) * .5) : 1; s.scale.setScalar(Math.max(.001, pop)); });
      nextMats.forEach((ms, i) => { const k = state.lit[i]; ms.forEach(m => { m.opacity = .55 + .45 * k; m.transparent = k < .99; }); const L = nextLanterns[i]; L.userData.glow.material.emissiveIntensity = .4 + 2 * k; L.children.forEach(c => { if (c.isPointLight) c.intensity = 1 + 6 * k; if (c.material && c.material.opacity !== undefined && c !== L.userData.glow && c.material.transparent) c.material.opacity = .08 + .3 * k; });
        const lk = locks[i]; lk.userData.shackle.position.y = .86 + Math.min(1, k * 2) * .45; lk.userData.shackle.rotation.y = Math.min(1, k * 2) * 1.2; const g = Math.max(0, (k - .55) / .45); lk.scale.setScalar(Math.max(.001, 1.8 * (1 - g))); lk.position.y = .4 + g * 2; });
      // today satellite: the watcher glances between the player and us, the camera's light blinks
      todayAnim.watcher.userData.head.rotation.y = Math.sin(t * .9) * .5; todayAnim.player.userData.head.rotation.x = Math.sin(t * 4) * .04;
      todayAnim.rec.visible = Math.floor(t * 1.6) % 2 === 0;
      // route flags pop in one by one; the dots between them follow
      flags.forEach((f, i) => { const k = Math.max(0, Math.min(1, state.route - i)); const pop = k < 1 ? k * (1 + Math.sin(Math.PI * k) * .35) : 1; f.scale.setScalar(Math.max(.001, pop)); f.userData.cloth.rotation.y = Math.sin(t * 2 + i) * .18; });
      routeDots.forEach((seg, i) => seg.forEach((d, k) => { d.visible = state.route - 1 - i > k / seg.length; }));
      routeDots.bubble.position.y = 2.25 + Math.sin(t * 2.2) * .08; routeDots.bubble.rotation.z = Math.sin(t * 1.4) * .06;
      ribbon.visible = state.ribbon; scene.fog.near = state.fog[0]; scene.fog.far = state.fog[1];
      renderer.render(scene, camera);
    }
    function project(v) {
      const p = (v.isVector3 ? v.clone() : new T.Vector3(...v)).project(camera), el = renderer.domElement;
      return { x: (p.x + 1) / 2 * el.clientWidth, y: (1 - p.y) / 2 * el.clientHeight, behind: p.z > 1 };
    }
    const surveyHeads = () => surveyFolk.map(p => wpos(p.userData.head));
    const heads = { answerer: () => wpos(hubAnswerer.userData.head), climber: () => wpos(climber.userData.head), talker: () => wpos(hubTalker.userData.head), dev: () => wpos(hubDev.userData.head), peakTop: () => wpos(peakLedges[6]) };
    const todayPos = i => wpos(todaySpots[i]); const routePos = i => routeAt[i].clone();
    return { todayPos, routePos, renderer, scene, camera, curve, I, K, state, plats, player, look, frame, resize, project, peakLedges, nextPos, surveyHeads, heads };
  };
})();
