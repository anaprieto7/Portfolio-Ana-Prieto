// Space gallery: every project is a group of floating screens with its own light,
// mirrored on a dark floor. On the home page the camera travels from one to the next
// with the scroll. On a case page it flies up to that project's screens.
// Without WebGL, or with reduced motion, the pages show still images instead.
(() => {
  const root = document.documentElement;
  if (!root.classList.contains("scene")) return;

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
  const mix = (a, b, t) => a + (b - a) * t;

  const DARK = "#07090c", FLOOR = -2.35;
  // Screens of each station: image, width / height, height, x, y, z, turn.
  // `width` is the room the whole group needs, `tall` the height of its main screen.
  const STATIONS = {
    retoure24: {
      color: "#ff5b1f", width: 5.9, tall: 3.9,
      screens: [["retoure24", 1800 / 989, 3, 0, 0, 0, 0], ["retoure24-2", 1100 / 674, 2.3, -1, 1.75, -2.2, 0.2], ["retoure24-3", 1100 / 674, 2.3, 2.7, -0.6, -1.7, -0.32]],
    },
    handheld: {
      color: "#c8e02a", width: 6.4, tall: 3.8, phone: true,
      screens: [["handheld", 812 / 1400, 3.7, 0, 0, 0.4, 0], ["handheld-2", 386 / 666, 3, -2.3, 0.2, -1.2, 0.4], ["handheld-3", 436 / 738, 3, 2.3, -0.1, -1.4, -0.4]],
    },
    "wemalo-dashboard": {
      color: "#2f62ff", width: 5.5, tall: 3.4,
      screens: [["wemalo-dashboard", 1440 / 1024, 3.3, 0, 0, 0, 0], ["wemalo-dashboard-2", 1200 / 1001, 2.7, 2.6, 0.9, -2, -0.35]],
    },
    "wemalo-wms": {
      color: "#f0508c", width: 5.5, tall: 3.4,
      screens: [["wemalo-wms", 1440 / 1012, 3.3, 0, 0, 0, 0], ["wemalo-wms-2", 1200 / 909, 2.7, -2.6, 0.9, -2, 0.35]],
    },
    "ai-recovery": {
      color: "#8a5cff", width: 5.7, tall: 3.9,
      screens: [["recovery", 1600 / 1000, 3, 0, 0, 0, 0], ["recovery-2", 1100 / 729, 2.3, -1.1, 1.45, -2.2, 0.2], ["recovery-3", 780 / 1177, 3, 2.7, 0.3, -1.7, -0.32]],
    },
    ana: { color: "#e79a72", width: 2.6, tall: 4.4, screens: [["ana", 723 / 1247, 4.3, 0, 0.2, 0, 0]] },
  };

  function roundedShape(w, h, r) {
    const s = new THREE.Shape(), x = w / 2, y = h / 2, q = Math.PI / 2;
    s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -q, 0);
    s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, q);
    s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, q, 2 * q);
    s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, 2 * q, 3 * q);
    return s;
  }

  // One interface as a solid slab with rounded corners and a metal edge.
  function buildScreen(texture, ratio, h, phone) {
    const w = h * ratio, depth = phone ? 0.2 : 0.11, shape = roundedShape(w, h, phone ? h * 0.072 : 0.09);
    const body = new THREE.Mesh(
      new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 8 }),
      new THREE.MeshStandardMaterial({ color: phone ? "#30343c" : "#dfe5ee", metalness: 0.85, roughness: 0.22, envMapIntensity: 1.3 })
    );
    const face = new THREE.ShapeGeometry(shape, 8), { position, uv } = face.attributes;
    for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / w + 0.5, position.getY(i) / h + 0.5);
    const front = new THREE.Mesh(face, new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
    front.position.z = depth + 0.016;
    const screen = new THREE.Group();
    screen.add(body, front);
    return screen;
  }

  // Texture drawn on a small canvas.
  function paint(w, h, draw) {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    draw(c.getContext("2d"));
    return new THREE.CanvasTexture(c);
  }
  const fade = (gradient, ...steps) => { steps.forEach(([at, color]) => gradient.addColorStop(at, color)); return gradient; };

  async function createGallery(canvas, names) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 760 ? 1.5 : 1.75));
    canvas.addEventListener("webglcontextlost", () => root.classList.remove("scene"));
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);
    scene.fog = new THREE.Fog(DARK, 9, 38);
    scene.add(new THREE.HemisphereLight("#fff", "#223", 1.2));

    // Studio light reflected on the metal edges.
    const studio = paint(256, 128, (g) => {
      g.fillStyle = fade(g.createLinearGradient(0, 0, 0, 128), [0, "#fff"], [0.5, "#8a93a5"], [1, "#15171c"]); g.fillRect(0, 0, 256, 128);
      g.fillStyle = "#fff"; g.fillRect(30, 22, 46, 24); g.fillRect(160, 30, 70, 10);
    });
    studio.mapping = THREE.EquirectangularReflectionMapping; studio.colorSpace = THREE.SRGBColorSpace;
    scene.environment = new THREE.PMREMGenerator(renderer).fromEquirectangular(studio).texture;

    const glowMap = paint(128, 128, (g) => {
      g.fillStyle = fade(g.createRadialGradient(64, 64, 0, 64, 64, 64), [0, "rgba(255,255,255,.95)"], [0.4, "rgba(255,255,255,.32)"], [1, "rgba(255,255,255,0)"]);
      g.fillRect(0, 0, 128, 128);
    });

    const loader = new THREE.TextureLoader(), world = new THREE.Group(), mirror = new THREE.Group();
    const stations = await Promise.all(names.map(async (name) => {
      const spec = STATIONS[name], group = new THREE.Group();
      const textures = await Promise.all(spec.screens.map(([file]) => loader.loadAsync(`assets/scene/${file}.webp`)));
      const screens = spec.screens.map(([, ratio, h, x, y, z, turn], j) => {
        textures[j].colorSpace = THREE.SRGBColorSpace;
        textures[j].anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        const screen = buildScreen(textures[j], ratio, h, spec.phone);
        screen.position.set(x, y, z); screen.userData = { y, turn };
        group.add(screen);
        return screen;
      });
      const glow = new THREE.Mesh(
        new THREE.PlaneGeometry(13, 9),
        new THREE.MeshBasicMaterial({ map: glowMap, color: spec.color, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })
      );
      glow.position.z = -3.4; group.add(glow);
      const twin = group.clone(); // shares its materials, so both fade together
      const light = new THREE.PointLight(spec.color, 40, 14);
      light.position.set(0, 2, -2); group.add(light);
      return { name, spec, group, twin, screens, glow };
    }));
    stations.forEach((s) => { world.add(s.group); mirror.add(s.twin); });
    mirror.scale.y = -1; mirror.position.y = FLOOR * 2;

    // The floor is dark at our feet and dissolves into the light at the horizon.
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 60),
      new THREE.MeshBasicMaterial({
        color: DARK, transparent: true, opacity: 0.9, depthWrite: false, fog: false,
        alphaMap: paint(4, 256, (g) => { g.fillStyle = fade(g.createLinearGradient(0, 0, 0, 256), [0, "#000"], [0.45, "#777"], [0.8, "#fff"]); g.fillRect(0, 0, 4, 256); }),
      })
    );
    floor.rotation.x = -Math.PI / 2; floor.position.y = FLOOR;

    const specks = [];
    for (let i = 0; i < 700; i++) specks.push((Math.random() - 0.5) * 26, Math.random() * 9 + FLOOR, 8 - Math.random() * 86);
    const dust = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ map: glowMap, size: 0.07, transparent: true, opacity: 0.8, depthWrite: false }));
    dust.geometry.setAttribute("position", new THREE.Float32BufferAttribute(specks, 3));

    // Reflection first, the floor over it, then the gallery.
    floor.renderOrder = 1; dust.renderOrder = 4;
    world.traverse((o) => { o.renderOrder = o.material?.blending === THREE.AdditiveBlending ? 2 : 3; });
    scene.add(mirror, floor, world, dust);
    return { renderer, scene, camera, stations, floor, dust };
  }

  // Screens hover a little. `visible` goes from 0 to 1.
  function hover(station, k, time, visible, turn) {
    const { group, twin, screens, glow } = station;
    group.visible = twin.visible = visible > 0.01;
    glow.material.opacity = visible * 0.85;
    group.rotation.y = twin.rotation.y = turn;
    screens.forEach((screen, j) => {
      const { y, turn: base } = screen.userData, copy = twin.children[j];
      for (const part of screen.children) { part.material.transparent = visible < 0.99; part.material.opacity = visible; }
      screen.position.y = y + Math.sin(time * 0.7 + k * 2 + j * 1.7) * 0.07;
      screen.rotation.y = base + Math.sin(time * 0.5 + j + k) * 0.035;
      copy.position.copy(screen.position); copy.rotation.copy(screen.rotation);
    });
  }

  // How far the camera stands so that w x h units fill a box of the canvas,
  // and how much the picture shifts to centre them in it. All boxes in CSS pixels.
  function fit(camera, W, H, box, w, h) {
    const t = 2 * Math.tan((camera.fov * Math.PI) / 360);
    return {
      far: Math.max((h * H) / (box.h * t), (w * H) / (box.w * t)),
      x: (box.x + box.w / 2) / W - 0.5, y: 0.5 - (box.y + box.h / 2) / H,
    };
  }

  const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
  addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    mouse.x = (e.clientX / innerWidth) * 2 - 1; mouse.y = (e.clientY / innerHeight) * 2 - 1;
  });

  // Draws only while the canvas is on screen.
  function animate(canvas, draw) {
    let last = 0, time = 0, running = false;
    const frame = (now) => {
      if (!running) return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now; time += dt;
      mouse.sx += (mouse.x - mouse.sx) * 0.06; mouse.sy += (mouse.y - mouse.sy) * 0.06;
      draw(time, dt); requestAnimationFrame(frame);
    };
    new IntersectionObserver(([entry]) => {
      const start = entry.isIntersecting && !running;
      running = entry.isIntersecting; last = 0;
      if (start) requestAnimationFrame(frame);
    }).observe(canvas);
  }

  /* ---------- Home ---------- */
  async function home(canvas) {
    const { renderer, scene, camera, stations, floor, dust } = await createGallery(canvas, ["retoure24", "handheld", "wemalo-dashboard", "wemalo-wms", "ai-recovery", "ana"]);
    const sections = [...document.querySelectorAll("[data-stop]")], words = sections.map((s) => s.firstElementChild);
    const backdrop = document.querySelector(".backdrop");
    const tints = ["#3d4c5c", "#a83a10", "#66750b", "#1c3fae", "#a02a5b", "#4b2bb3", "#96573a", "#33424f"].map((c) => new THREE.Color(c));
    const last = stations.length; // Ana. The contact section comes after.
    const turns = stations.map((_, i) => (i % 2 ? 0.3 : -0.3));
    stations.forEach((s, i) => {
      s.group.position.set(i % 2 ? -3.4 : 3.4, 0, -i * 12 - 4);
      s.twin.position.copy(s.group.position);
    });

    // One camera stop for each section: position, target and shift of the picture.
    let stops, W = 0, H = 0;
    const resize = () => {
      // The canvas box, not the window: mobile address bars change the window while scrolling.
      if (canvas.clientWidth === W && canvas.clientHeight === H) return;
      W = canvas.clientWidth; H = canvas.clientHeight;
      const narrow = W < 760;
      renderer.setSize(W, H, false);
      camera.aspect = W / H; camera.fov = narrow ? 58 : 42;
      stops = [{ p: [narrow ? 0 : -1.2, 0.9, narrow ? 9 : 6.5], l: [narrow ? 0.6 : 1.2, narrow ? -1.2 : -0.7, -10], x: narrow ? 0 : 0.07, y: narrow ? 0.16 : 0.1 }];
      stations.forEach(({ spec, group }, i) => {
        const text = words[i + 1], shown = innerHeight;
        // Phones: screens above the words. Wider windows: beside them.
        const room = narrow
          ? { x: 12, y: 72, w: W - 24, h: Math.max(150, shown - text.offsetHeight - 22 - 72 - 20) }
          : { x: i % 2 ? 0 : text.offsetLeft + text.offsetWidth + 40, y: H * 0.14, w: (i % 2 ? text.offsetLeft : W - text.offsetLeft - text.offsetWidth) - 40, h: H * 0.72 };
        const main = spec.screens[0], view = fit(camera, W, H, room, narrow ? main[1] * main[2] * 1.06 : spec.width, spec.tall);
        const far = view.far + 0.3;
        stops.push({
          p: [group.position.x + Math.sin(turns[i]) * far, 0.25, group.position.z + Math.cos(turns[i]) * far],
          l: [group.position.x, 0.1, group.position.z], x: view.x, y: view.y,
        });
      });
      stops.push({ p: [0, 2.6, -12 * last + 4], l: [0, 0.2, -12 * last + 40], x: narrow ? 0.06 : 0.27, y: narrow ? 0.24 : 0.06 });
    };
    await document.fonts?.ready;
    resize(); addEventListener("resize", resize);

    // Which stop is in the middle of the window: 2.5 is halfway between the third and the fourth.
    const progress = () => {
      const middle = scrollY + innerHeight / 2, centre = (s) => s.offsetTop + s.offsetHeight / 2;
      let p = 0;
      for (let i = 0; i < sections.length - 1; i++) {
        const a = centre(sections[i]), b = centre(sections[i + 1]);
        if (middle >= a) p = i + clamp((middle - a) / (b - a));
      }
      return p;
    };
    let P = progress();
    const target = new THREE.Vector3(), tint = new THREE.Color();

    animate(canvas, (time, dt) => {
      P += (progress() - P) * (1 - Math.exp(-dt * 5));
      const i = Math.min(stops.length - 2, Math.floor(P)), f = smooth((P - i - 0.12) / 0.76), a = stops[i], b = stops[i + 1];
      const between = (key, n) => mix(a[key][n], b[key][n], f);
      camera.position.set(between("p", 0) + mouse.sx * 0.5, between("p", 1) - mouse.sy * 0.3, between("p", 2));
      camera.lookAt(target.set(between("l", 0), between("l", 1), between("l", 2)));
      camera.setViewOffset(W, H, -mix(a.x, b.x, f) * W, mix(a.y, b.y, f) * H, W, H);
      backdrop.style.setProperty("--glow", `#${tint.copy(tints[i]).lerp(tints[i + 1], f).getHexString()}`);
      words.forEach((w, k) => { w.style.opacity = 1 - smooth((Math.abs(P - k) - 0.28) / 0.24); });

      const start = 1 - smooth((P - 0.4) / 0.35), end = smooth((P - last - 0.45) / 0.4), lookingBack = P > last + 0.5;
      scene.fog.near = 12 + end * 14; scene.fog.far = 40 + end * 40;
      floor.position.z = camera.position.z + (lookingBack ? 28 : -28); floor.rotation.z = lookingBack ? Math.PI : 0;
      stations.forEach((s, k) => {
        // Only the project we are at stays lit. All of them show at the start and at the end.
        const visible = Math.max(1 - smooth((Math.abs(P - k - 1) - 0.4) / 0.35), start, k < last - 1 ? end : 0);
        // On the last stop we look back, so the screens turn to face us.
        hover(s, k, time, visible, turns[k] + smooth((P - last - 0.1) / 0.7) * Math.PI);
      });
      dust.position.y = Math.sin(time * 0.15) * 0.4;
      renderer.render(scene, camera);
    });
    canvas.classList.add("ready");
  }

  /* ---------- Case hero ---------- */
  async function caseHero(canvas) {
    const { renderer, scene, camera, stations: [station], floor, dust } = await createGallery(canvas, [canvas.dataset.gallery]);
    const stage = document.querySelector(".case-stage"), { spec } = station;
    let W, H, view;
    const resize = () => {
      W = canvas.clientWidth; H = canvas.clientHeight;
      renderer.setSize(W, H, false);
      // The hero can be much taller than the window: widen the lens to keep the same depth.
      camera.aspect = W / H; camera.fov = (Math.atan(0.384 * Math.max(1, H / 760)) * 360) / Math.PI;
      const c = canvas.getBoundingClientRect(), s = stage.getBoundingClientRect();
      const main = spec.screens[0];
      view = fit(camera, W, H, { x: s.left - c.left, y: s.top - c.top, w: s.width, h: s.height }, W < 860 ? main[1] * main[2] * 1.12 : spec.width, spec.tall);
    };
    await document.fonts?.ready;
    resize(); new ResizeObserver(resize).observe(canvas);

    animate(canvas, (time) => {
      const arrive = 1 - Math.pow(1 - clamp(time / 1.8), 3), leave = smooth(scrollY / H);
      const turn = mix(0.9, -0.3, arrive) + leave * 0.7;
      const far = (view.far + 0.3) * mix(2.4, 1, arrive) * mix(1, 0.72, leave);
      hover(station, 0, time, arrive, turn);
      camera.position.set(mouse.sx * 0.5, 0.25 - mouse.sy * 0.3 + leave * 1.4, far);
      camera.lookAt(0, 0.1, 0);
      camera.setViewOffset(W, H, -view.x * W, view.y * H, W, H);
      scene.fog.near = far + 4; scene.fog.far = far + 34;
      floor.position.z = far - 28;
      dust.position.y = Math.sin(time * 0.15) * 0.4;
      renderer.render(scene, camera);
    });
    canvas.classList.add("ready");
  }

  const canvas = document.querySelector("canvas[data-gallery]");
  if (!canvas) return;
  (canvas.dataset.gallery === "home" ? home : caseHero)(canvas).catch((error) => {
    console.error(error); root.classList.remove("scene");
  });
})();
