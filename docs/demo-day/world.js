/* Playmur demo-day world: one low-poly floating game island, reused by every stop.
   Classic script (no modules) so it runs from file:// offline. Needs vendor/three.global.min.js. */
(function () {
  const T = window.THREE;

  // deterministic random
  function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  // jitter vertices so shared positions move together (keeps flat-shaded seams closed)
  function jitter(geo, amt, seed, keepTop) {
    const p = geo.attributes.position, map = new Map(), r = rng(seed);
    for (let i = 0; i < p.count; i++) {
      const k = `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`;
      if (!map.has(k)) map.set(k, [(r() - .5) * amt, (r() - .5) * amt, (r() - .5) * amt]);
      const d = map.get(k);
      p.setXYZ(i, p.getX(i) + d[0], p.getY(i) + (keepTop && p.getY(i) > keepTop ? 0 : d[1]), p.getZ(i) + d[2]);
    }
    geo.computeVertexNormals();
    return geo;
  }
  const mat = (c, o = {}) => new T.MeshStandardMaterial({ color: c, flatShading: true, roughness: .92, metalness: 0, ...o });
  const C = { grass: 0xcfe8c6, grass2: 0xb9ddb4, rock: 0xc9a99b, rock2: 0xb08b7d, plat: 0xbcd6fb, platTop: 0xffffff, lantern: 0xffc24b, player: 0x9fd3ff, ink: 0x3b2620, cloud: 0xffffff, blue: 0x3575d4, tree: 0xa7d6a3 };

  function shadowed(m) { m.castShadow = true; m.receiveShadow = true; return m; }

  function makeIsland(r, depth, seed, top = C.grass) {
    const g = new T.Group();
    const topGeo = jitter(new T.CylinderGeometry(r, r * .96, .9, 11, 1), .35, seed, .3);
    const topM = shadowed(new T.Mesh(topGeo, [mat(top), mat(top), mat(C.rock)]));
    g.add(topM);
    const rockGeo = jitter(new T.ConeGeometry(r * .97, depth, 11, 4), r * .16, seed + 1);
    const rock = shadowed(new T.Mesh(rockGeo, mat(C.rock)));
    rock.rotation.x = Math.PI; rock.position.y = -depth / 2 - .4; g.add(rock);
    // a darker band
    const band = new T.Mesh(jitter(new T.ConeGeometry(r * .7, depth * .55, 9, 2), r * .12, seed + 2), mat(C.rock2));
    band.rotation.x = Math.PI; band.position.y = -depth * .62; g.add(band);
    return g;
  }
  function makeTree(h, seed) {
    const g = new T.Group(), r = rng(seed);
    const trunk = shadowed(new T.Mesh(new T.CylinderGeometry(.12, .16, h * .4, 5), mat(C.rock2)));
    trunk.position.y = h * .2; g.add(trunk);
    for (let i = 0; i < 2; i++) {
      const c = shadowed(new T.Mesh(jitter(new T.ConeGeometry(h * (.42 - i * .1), h * .55, 7), .08, seed + i), mat(i ? C.tree : C.grass2)));
      c.position.y = h * (.55 + i * .28); c.rotation.y = r() * 3; g.add(c);
    }
    return g;
  }
  function makeCloud(seed, s = 1) {
    const g = new T.Group(), r = rng(seed), n = 3 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const m = new T.Mesh(jitter(new T.IcosahedronGeometry(1, 1), .18, seed + i), mat(C.cloud, { roughness: 1 }));
      const k = (.8 + r() * .9) * s;
      m.scale.set(k * 1.3, k * .8, k);
      m.position.set((i - n / 2) * 1.3 * s + r() * .6, r() * .5 * s, (r() - .5) * 1.2 * s);
      g.add(m);
    }
    return g;
  }
  function makePlatform(w = 2.4) {
    const geo = jitter(new T.CylinderGeometry(w / 2, w / 2 * .9, .55, 8), .06, 5);
    return shadowed(new T.Mesh(geo, [mat(C.plat), mat(C.platTop), mat(C.plat)]));
  }
  function makeLantern() {
    const g = new T.Group();
    const post = shadowed(new T.Mesh(new T.CylinderGeometry(.05, .05, 1.1, 5), mat(C.ink)));
    post.position.y = .55; g.add(post);
    const glow = new T.Mesh(new T.IcosahedronGeometry(.32, 1), new T.MeshStandardMaterial({ color: C.lantern, emissive: C.lantern, emissiveIntensity: 1.6, flatShading: true }));
    glow.position.y = 1.35; g.add(glow);
    const halo = new T.Mesh(new T.SphereGeometry(.9, 16, 12), new T.MeshBasicMaterial({ color: C.lantern, transparent: true, opacity: .16, depthWrite: false }));
    halo.position.y = 1.35; g.add(halo);
    const light = new T.PointLight(0xffc24b, 6, 7, 1.6); light.position.y = 1.35; g.add(light);
    g.userData.glow = glow;
    return g;
  }
  function makePlayer() {
    const g = new T.Group();
    const body = shadowed(new T.Mesh(new T.BoxGeometry(.8, .72, .7), mat(C.player)));
    body.position.y = .36; g.add(body);
    const eyeM = mat(0x1d1410);
    [-.16, .16].forEach(x => { const e = new T.Mesh(new T.BoxGeometry(.09, .16, .04), eyeM); e.position.set(x, .45, .36); g.add(e); });
    const cheek = mat(0xf6b0b3);
    [-.28, .28].forEach(x => { const e = new T.Mesh(new T.BoxGeometry(.12, .06, .03), cheek); e.position.set(x, .32, .36); g.add(e); });
    g.userData.body = body;
    return g;
  }
  function makeDoor() {
    const g = new T.Group();
    const frame = shadowed(new T.Mesh(new T.BoxGeometry(1.1, 1.9, .35), mat(0xffffff)));
    frame.position.y = .95; g.add(frame);
    const inner = new T.Mesh(new T.BoxGeometry(.7, 1.5, .4), mat(0x8e6b5e));
    inner.position.y = .8; g.add(inner);
    return g;
  }

  window.PlaymurWorld = function (canvas) {
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = T.SRGBColorSpace;

    const scene = new T.Scene();
    scene.fog = new T.Fog(0xe6f0fc, 45, 170);
    const camera = new T.PerspectiveCamera(40, 16 / 9, .1, 600);

    const hemi = new T.HemisphereLight(0xffffff, 0xb9cbe6, 1.5); scene.add(hemi);
    const sun = new T.DirectionalLight(0xfff1dc, 2.6);
    sun.position.set(-30, 50, 25); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 140 });
    sun.shadow.bias = -.0004; sun.shadow.radius = 4;
    scene.add(sun);

    /* main island */
    const main = makeIsland(9, 9, 11); scene.add(main);
    const r = rng(3);
    [[-4, -3, 2.4], [-5.5, 1, 1.8], [-2.5, -5.5, 2], [3, -5, 1.6], [-6.5, -2.2, 1.4]].forEach(([x, z, h], i) => { const t = makeTree(h, 20 + i); t.position.set(x, .4, z); main.add(t); });
    for (let i = 0; i < 7; i++) { const s = shadowed(new T.Mesh(jitter(new T.DodecahedronGeometry(.4 + r() * .4, 0), .1, 40 + i), mat(0xf2f4f8))); const a = r() * 6.28, d = 3 + r() * 5; s.position.set(Math.cos(a) * d, .5, Math.sin(a) * d); main.add(s); }

    /* Lantern Hop platforms */
    const plats = [[6.5, 1.6, 3.5], [9.8, 3.1, 1.2], [12.6, 4.7, -2], [14.2, 6.3, -5.6], [13.2, 7.9, -9.4]].map(([x, y, z], i) => {
      const p = makePlatform(i === 4 ? 2.8 : 2.4); p.position.set(x, y, z); scene.add(p); return p;
    });
    const lanterns = [1, 3].map(i => { const l = makeLantern(); l.position.copy(plats[i].position).add(new T.Vector3(.5, .28, 0)); scene.add(l); return l; });
    const homeLantern = makeLantern(); homeLantern.position.set(2.5, .45, 3.5); scene.add(homeLantern); lanterns.push(homeLantern);
    const door = makeDoor(); door.position.copy(plats[4].position).add(new T.Vector3(.3, .28, -.2)); door.rotation.y = -.6; scene.add(door);
    const player = makePlayer(); scene.add(player);

    /* timeline ribbon over the level */
    const ribbonPts = [[-8, .9, 5], [-3, 1.1, 6.5], [2, 1.2, 6], [6.5, 2.9, 3.6], [9.8, 4.4, 1.2], [12.6, 6, -2], [14.2, 7.6, -5.6], [13.2, 9.2, -9.4], [16, 10.5, -13], [21, 11.5, -15]].map(a => new T.Vector3(...a));
    const curve = new T.CatmullRomCurve3(ribbonPts, false, 'catmullrom', .4);
    const ribbonMat = new T.MeshStandardMaterial({ color: 0x5c96ff, emissive: 0x3575d4, emissiveIntensity: .9, roughness: .4 });
    const ribbon = new T.Mesh(new T.TubeGeometry(curve, 260, .11, 8, false), ribbonMat);
    ribbon.castShadow = true; scene.add(ribbon);
    const pinMat = new T.MeshStandardMaterial({ color: C.lantern, emissive: C.lantern, emissiveIntensity: 1.2, flatShading: true });
    const pinTs = [.3, .43, .55, .68];
    const pins = pinTs.map(t => { const m = new T.Mesh(new T.IcosahedronGeometry(.28, 0), pinMat); m.position.copy(curve.getPointAt(t)); scene.add(m); return m; });

    /* sea of clouds + sky clouds */
    const clouds = new T.Group(); scene.add(clouds);
    const cr = rng(9);
    for (let i = 0; i < 70; i++) { const c = makeCloud(100 + i, 2 + cr() * 2.5); const a = cr() * 6.28, d = 14 + cr() * 110; c.position.set(Math.cos(a) * d, -12 - cr() * 6, Math.sin(a) * d - 20); clouds.add(c); }
    for (let i = 0; i < 9; i++) { const c = makeCloud(300 + i, 1 + cr() * 1.2); const a = cr() * 6.28, d = 34 + cr() * 40; c.position.set(Math.cos(a) * d, 4 + cr() * 16, Math.sin(a) * d - 30); clouds.add(c); }

    /* workshop island: every AI task rides through the same loop */
    const shop = makeIsland(10, 8, 61); shop.position.set(-34, -2, -34); scene.add(shop);
    const belt = shadowed(new T.Mesh(new T.BoxGeometry(16, .35, 1.6), mat(0x7f97c9))); belt.position.set(-34, -1.15, -33); scene.add(belt);
    const gateX = [-40, -37, -34, -31, -28];
    gateX.forEach(x => { const a = shadowed(new T.Mesh(new T.TorusGeometry(1.35, .14, 6, 14, Math.PI), mat(0xffffff))); a.position.set(x, -1.2, -33); scene.add(a); });
    const blocks = [];
    for (let i = 0; i < 35; i++) {
      const fixed = i % 3 === 2 && blocks.filter(b => b.userData.fixed).length < 11;
      const b = shadowed(new T.Mesh(new T.BoxGeometry(.6, .6, .6), mat(fixed ? C.lantern : 0x5c96ff)));
      b.userData.fixed = fixed; scene.add(b); blocks.push(b);
    }
    function layoutBlocks(t) {
      blocks.forEach((b, i) => {
        if (i < 27) { // the pile: logged tasks
          const row = Math.floor(i / 9), k = i % 9;
          b.position.set(-24.5 + (k % 3) * .66 + row * .2, -.66 + Math.floor(k / 3) * .62 + row * .0, -35.2 + row * .7);
          b.position.y = -.66 + row * .62; b.position.x = -24.6 + (k % 3) * .66; b.position.z = -35.4 + Math.floor(k / 3) * .66;
        } else {
          const u = ((i - 27) / 8 + t * .02) % 1;
          b.position.set(-41.5 + u * 14, -.65, -33);
        }
      });
    }

    /* next levels: islands that aren't built yet */
    const next = [[-38, -3, -78, 5], [-10, 3, -98, 5.5], [16, -1, -82, 5], [40, 4, -104, 6], [62, 0, -76, 4.5]].map(([x, y, z, s], i) => {
      const g = makeIsland(s, s * 1.1, 80 + i); g.position.set(x, y, z); scene.add(g);
      const l = makeLantern(); l.position.set(x, y + .45, z); l.scale.setScalar(1.6); scene.add(l);
      return g;
    });

    function setPlayer(t) {
      const HOP = 1.0, REST = .7, CYC = HOP + REST, n = plats.length;
      const tt = t % (CYC * (n - 1)), k = Math.floor(tt / CYC), u = tt % CYC;
      const a = plats[k].position, b = plats[k + 1].position;
      if (u < REST) { player.position.set(a.x, a.y + .28, a.z); player.userData.body.scale.y = u < .15 ? .8 : 1; }
      else {
        const s = (u - REST) / HOP;
        player.position.lerpVectors(a, b, s); player.position.y += .28 + Math.sin(Math.PI * s) * 2.2;
        player.userData.body.scale.y = 1.08;
      }
      const d = new T.Vector3().subVectors(b, a); player.rotation.y = Math.atan2(d.x, d.z);
    }

    const MOODS = {
      a: { fog: 0xe6f0fc, sky: 0xffffff, ground: 0xb9cbe6, hi: 1.5, sun: 0xfff1dc, si: 2.6, sp: [-30, 50, 25], exp: 1.08 },
      b: { fog: 0xf7dcc2, sky: 0xfff0de, ground: 0xb7a6c8, hi: 1.35, sun: 0xffc286, si: 3.0, sp: [-60, 22, 14], exp: 1.02, grass: 0xdcf0c4, grass2: 0xc6e6b2 },
      d: { fog: 0xe4e2f7, sky: 0xeeeeff, ground: 0x9fc6e2, hi: 1.45, sun: 0xffe2ee, si: 2.5, sp: [38, 32, 22], exp: 1.05 },
      e: { fog: 0xdde3f8, sky: 0xe8f0ff, ground: 0x93bfe6, hi: 1.5, sun: 0xf3e6ff, si: 2.4, sp: [38, 32, 22], exp: 1.06 },
      c: { fog: 0xecdff2, sky: 0xf6eaff, ground: 0x9fd6d6, hi: 1.45, sun: 0xffd3e2, si: 2.5, sp: [38, 32, 22], exp: 1.05 },
    };
    const grassMats = [], grass2Mats = [];
    scene.traverse(o => { if (!o.isMesh) return; [].concat(o.material).forEach(mt => { if (!mt.color) return; const h = mt.color.getHex(); if (h === C.grass) grassMats.push(mt); if (h === C.grass2) grass2Mats.push(mt); }); });
    function mood(k) {
      const m = MOODS[k] || MOODS.a;
      grassMats.forEach(mt => mt.color.setHex(m.grass || C.grass)); grass2Mats.forEach(mt => mt.color.setHex(m.grass2 || C.grass2));
      scene.fog.color.setHex(m.fog); hemi.color.setHex(m.sky); hemi.groundColor.setHex(m.ground); hemi.intensity = m.hi;
      sun.color.setHex(m.sun); sun.intensity = m.si; sun.position.set(...m.sp); renderer.toneMappingExposure = m.exp;
    }
    function resize(w, h) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    function look(pos, target, fov) { camera.position.set(...pos); camera.lookAt(...target); if (fov) { camera.fov = fov; camera.updateProjectionMatrix(); } }
    function frame(t) {
      setPlayer(t); layoutBlocks(t);
      lanterns.forEach((l, i) => { l.userData.glow.position.y = 1.35 + Math.sin(t * 2 + i) * .08; });
      clouds.children.forEach((c, i) => { c.position.x += Math.sin(i) * .002; });
      renderer.render(scene, camera);
    }
    function project(v) {
      const p = (v.isVector3 ? v.clone() : new T.Vector3(...v)).project(camera);
      const el = renderer.domElement;
      return { x: (p.x + 1) / 2 * el.clientWidth, y: (1 - p.y) / 2 * el.clientHeight, behind: p.z > 1 };
    }
    const ribbonGroup = [ribbon, ...pins];
    function show(o) { ribbonGroup.forEach(m => m.visible = o.ribbon !== false); }
    return { renderer, scene, camera, curve, show, mood, pins, pinTs, plats, player, lanterns, look, frame, resize, project };
  };
})();
