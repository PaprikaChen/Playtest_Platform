/* Murmur, Playmur's calf: sticker look (toon shading + warm brown outline). Shared by mascot.html and the deck.
   Classic script so it runs from file://. Needs window.THREE. Call window.makeMurmur() for a new one (about 2.1 units tall). */
(function () {
  const T = window.THREE;
  const grad = new T.DataTexture(new Uint8Array([150, 150, 150, 255, 255, 255, 255, 255, 255, 255, 255, 255]), 3, 1); grad.minFilter = grad.magFilter = T.NearestFilter; grad.needsUpdate = true;
  const toon = c => new T.MeshToonMaterial({ color: c, gradientMap: grad });
  const LINE = new T.MeshBasicMaterial({ color: 0x441e15, side: T.BackSide });
  const C = { white: 0xffffff, spot: 0x815e58, line: 0x441e15, horn: 0x4a2418, snout: 0xc98078, cheek: 0xfbbdbe };
  function part(geo, color, line = .045) {
    const m = new T.Mesh(geo, toon(color)); m.castShadow = true;
    if (line) { const o = new T.Mesh(geo, LINE); o.scale.setScalar(1 + line); m.add(o); }
    return m;
  }
  /* a spot: a flattened blob pressed onto a surface at direction n, no outline (the reference spots have none) */
  function spotOn(parent, R, n, w, h, rot = 0) {
    n = new T.Vector3(...n).normalize();
    const s = new T.Mesh(new T.SphereGeometry(1, 20, 14), toon(C.spot));
    s.position.copy(n).multiplyScalar(R * .985); s.lookAt(n.clone().multiplyScalar(10)); s.rotateZ(rot); s.scale.set(w, h, .06); parent.add(s); return s;
  }

  function moo() {
    const g = new T.Group();
    // body: small bean, about half as wide as the face
    const body = part(new T.SphereGeometry(.5, 24, 18), C.white); body.scale.set(1.08, .88, .92); body.position.y = .55; g.add(body);
    spotOn(body, .5, [.15, -.35, 1], .2, .1, .1);      // one oval on the belly
    [-.22, .22].forEach(x => { const l = part(new T.SphereGeometry(.15, 16, 12), C.white); l.scale.set(1, .8, 1); l.position.set(x, .14, .1); g.add(l); });
    // stubby arms: short round nubs; the left one is raised to the cheek, waving
    const arm = (x, y, z, s) => { const a = part(new T.SphereGeometry(.15, 16, 12), C.white); a.scale.set(.9, 1.25, .9); a.position.set(x, y, z); g.add(a); return a; };
    const armL = arm(-.5, 1.0, .3); const armR = arm(.55, .74, .12);
    spotOn(armR, .15, [.6, .3, .7], .13, .1);           // brown on the right arm, as in the reference
    g.userData.armL = armL; g.userData.armR = armR;
    // a little Switch-style console on a cord: blue Joy-Con on the left, red on the right, yellow buttons, dark screen in the middle
    const cord = new T.Mesh(new T.TorusGeometry(.42, .025, 8, 32), toon(C.line)); cord.rotation.x = Math.PI / 2 + .25; cord.position.set(0, .98, .02); g.add(cord);
    const charm = new T.Group(); charm.position.set(.02, .78, .48); charm.rotation.x = -.15; charm.scale.setScalar(1.3); g.add(charm); g.userData.charm = charm;
    const slab = (w, h, d, r, color, line = .07) => { const sh = new T.Shape(), x = -w / 2, y = -h / 2;
      sh.moveTo(x + r, y); sh.lineTo(x + w - r, y); sh.quadraticCurveTo(x + w, y, x + w, y + r); sh.lineTo(x + w, y + h - r); sh.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      sh.lineTo(x + r, y + h); sh.quadraticCurveTo(x, y + h, x, y + h - r); sh.lineTo(x, y + r); sh.quadraticCurveTo(x, y, x + r, y);
      const geo = new T.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelThickness: .012, bevelSize: .012, bevelSegments: 3, curveSegments: 10 }); geo.center(); return part(geo, color, line); };
    const mid = slab(.28, .18, .04, .02, 0x3a3340); charm.add(mid);
    const scr = new T.Mesh(new T.PlaneGeometry(.23, .13), new T.MeshBasicMaterial({ color: 0xbfe0ff })); scr.position.z = .035; charm.add(scr);
    const tiny = new T.Mesh(new T.PlaneGeometry(.06, .035), new T.MeshBasicMaterial({ color: 0xffc24b })); tiny.position.set(-.04, -.02, .036); charm.add(tiny);
    [[-1, 0x3575d4], [1, 0xe8505b]].forEach(([s, col]) => {
      const jc = slab(.085, .2, .05, .04, col); jc.position.set(s * .19, 0, 0); charm.add(jc);
      const stick = new T.Mesh(new T.CylinderGeometry(.018, .018, .02, 12), toon(0x2b2430)); stick.rotation.x = Math.PI / 2; stick.position.set(s * .19, s < 0 ? .045 : -.03, .045); charm.add(stick);
      [[0, .022], [0, -.022], [.022, 0], [-.022, 0]].forEach(([dx, dy]) => { const b = new T.Mesh(new T.CylinderGeometry(.009, .009, .012, 10), toon(0xffc24b)); b.rotation.x = Math.PI / 2; b.position.set(s * .19 + dx, (s < 0 ? -.035 : .04) + dy, .045); charm.add(b); });
    });
    const ring = new T.Mesh(new T.TorusGeometry(.03, .01, 6, 12), toon(0xffc24b)); ring.position.set(0, .12, 0); charm.add(ring);

    // the head: much wider than the body, a soft rounded bun, tilted a little
    const head = new T.Group(); head.position.set(0, 1.48, 0); head.rotation.z = .12; g.add(head); g.userData.head = head;
    const HR = .62;
    const skull = part(new T.SphereGeometry(HR, 32, 24), C.white, .035); skull.scale.set(1.42, 1, 1); head.add(skull);
    // spots: forehead blob left of centre, a big patch round the right eye, a small one low on the left cheek
    spotOn(skull, HR, [-.2, .66, .72], .13, .19, .25); spotOn(skull, HR, [-.1, .5, .86], .08, .1, -.3);
    spotOn(skull, HR, [.62, .1, .76], .21, .18, -.35); spotOn(skull, HR, [.82, -.25, .5], .12, .12, .2);
    spotOn(skull, HR, [-.85, -.4, .38], .1, .13, .4);
    // snout: small horizontal oval, dusty rose, with two short nostril dashes
    const snout = part(new T.SphereGeometry(.2, 24, 16), C.snout, .07); snout.scale.set(1.4, .9, .55); snout.position.set(0, -.12, .6); head.add(snout);
    [-.08, .08].forEach(x => { const n = new T.Mesh(new T.CapsuleGeometry(.018, .04, 4, 8), new T.MeshBasicMaterial({ color: C.line })); n.position.set(x, -.11, .715); head.add(n); });
    // eyes: small, wide apart, at the top corners of the snout, a little droopy (outer ends tip down)
    [-1, 1].forEach(s => {
      const e = new T.Mesh(new T.SphereGeometry(.055, 16, 12), new T.MeshBasicMaterial({ color: 0x2a140c })); e.scale.set(1.35, .75, .5); e.position.set(s * .37, 0, .63); e.rotation.z = s * -.45; head.add(e);
      const ck = new T.Mesh(new T.SphereGeometry(.13, 20, 14), toon(C.cheek)); ck.scale.set(1.25, .8, .25); ck.position.set(s * .5, -.17, .5); ck.lookAt(ck.position.clone().multiplyScalar(3)); head.add(ck);
    });
    // ears: big, round-ended leaves sticking straight out sideways, tips curling up a little
    [-1, 1].forEach(s => {
      const ear = new T.Group(); ear.position.set(s * .78, .22, -.05); ear.rotation.z = s * .18; head.add(ear);
      // a sideways capital D, open at the head end
      const lf = new T.Shape(); lf.moveTo(0, .1); lf.bezierCurveTo(.2, .125, .44, .125, .56, .1); lf.quadraticCurveTo(.625, .085, .6, .03); lf.bezierCurveTo(.56, -.2, .2, -.25, .05, -.02); lf.quadraticCurveTo(.02, .02, 0, .1); // a sideways D: flat top, round belly, narrow where it meets the head
      const lg = new T.ExtrudeGeometry(lf, { depth: .05, bevelEnabled: true, bevelThickness: .05, bevelSize: .04, bevelSegments: 5, curveSegments: 24 });
      lg.translate(-.3, 0, -.025); const lobe = part(lg, C.white, .09); lobe.position.x = s * .3; lobe.scale.x = s; ear.add(lobe);
      const es = new T.Mesh(new T.SphereGeometry(1, 20, 12), toon(C.spot)); es.scale.set(.09, .06, .015); es.position.set(s < 0 ? .02 : .16, s < 0 ? -.07 : .07, .075); es.rotation.z = s < 0 ? .2 : -.15; lobe.add(es); // left ear spot low inside, right ear spot near the tip
      ear.userData.s = s; (g.userData.ears = g.userData.ears || []).push(ear);
      // horns: short, stubby, rounded tips, dark brown
      const horn = new T.Group(); horn.position.set(s * .36, .52, -.05); horn.rotation.z = s * -.28; head.add(horn);
      const hb = part(new T.CylinderGeometry(.05, .14, .2, 20), C.horn, .08); hb.position.y = .08; horn.add(hb);
      const tip = new T.Mesh(new T.SphereGeometry(.055, 14, 10), toon(C.horn)); tip.position.y = .18; horn.add(tip);
    });
    // tail
    const tail = part(new T.CylinderGeometry(.025, .025, .35, 8), C.white, .1); tail.position.set(.1, .45, -.48); tail.rotation.x = -.8; g.add(tail);
    const tuft = part(new T.SphereGeometry(.06, 10, 8), C.spot, .1); tuft.position.set(.1, .38, -.62); g.add(tuft);
    return g;
  }
  window.makeMurmur = moo;
})();
