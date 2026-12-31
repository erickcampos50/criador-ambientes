import { opaque } from "../domain/openings.js";
import { pitched } from "../domain/constructions.js";
import { isFree, porous, ventilated } from "../domain/openings.js";
import { edges, strips } from "../domain/footprint.js";
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

export function init(el, select, stop) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true }),
    canvas = renderer.domElement;
  el.prepend(canvas);
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  let scene = new T.Scene(),
    cam = new T.OrthographicCamera(-5, 5, 5, -5, 0.01, 500);
  cam.position.set(25, 27, 46);
  let controls = new OrbitControls(cam, canvas);
  controls.enablePan = false;
  controls.minZoom = 0.45;
  controls.maxZoom = 4;
  controls.autoRotateSpeed = 0.65;
  controls.maxPolarAngle = 1.53;
  controls.minPolarAngle = 0.03;
  controls.addEventListener("start", stop);
  const sky = new T.HemisphereLight(0xfffaff, 0xc5cad6, 1.9),
    sun = new T.DirectionalLight(0xfff3de, 2.2);
  sun.position.set(-18, 32, 18);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  scene.add(sky, sun);
  const cube = new T.BoxGeometry(1, 1, 1);
  let model = new T.Group();
  scene.add(model);
  let grid = new T.GridHelper(90, 180, 0x8ea29f, 0x8ea29f);
  grid.material.transparent = true;
  grid.material.opacity = 0.15;
  grid.position.y = -0.22;
  scene.add(grid);
  let floor = new T.Mesh(
    new T.PlaneGeometry(110, 110),
    new T.ShadowMaterial({ opacity: 0.135 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.21;
  floor.receiveShadow = true;
  scene.add(floor);
  let dim = 8,
    H = 3,
    dirty = true,
    aim;
  function size() {
    let w = el.clientWidth,
      h = el.clientHeight;
    if (!w || !h) return;
    if (
      canvas.clientWidth !== w ||
      canvas.clientHeight !== h ||
      !canvas.style.width
    )
      renderer.setSize(w, h);
    let sy = Math.max(dim * 0.68, (dim * 0.67 * h) / w);
    cam.left = (-sy * w) / h;
    cam.right = -cam.left;
    cam.top = sy;
    cam.bottom = -sy;
    cam.updateProjectionMatrix();
    dirty = true;
  }
  // Resizing clears the WebGL buffer. Redraw before the next paint while dragging.
  new ResizeObserver(() => {
    size();
    renderer.render(scene, cam);
    dirty = false;
  }).observe(el);
  controls.addEventListener("change", () => (dirty = true));
  let prev,
    ray = new T.Raycaster();
  canvas.onpointerdown = (e) => {
    aim = null;
    prev = [e.clientX, e.clientY];
  };
  canvas.onpointerup = (e) => {
    if (!prev || Math.hypot(e.clientX - prev[0], e.clientY - prev[1]) > 5)
      return;
    let r = canvas.getBoundingClientRect();
    ray.setFromCamera(
      {
        x: ((e.clientX - r.left) / r.width) * 2 - 1,
        y: 1 - ((e.clientY - r.top) / r.height) * 2,
      },
      cam,
    );
    let obj = ray.intersectObjects(model.children, true)[0]?.object;
    if (obj) select(...obj.userData.hit);
  };
  let last = 0;
  renderer.setAnimationLoop((ms) => {
    let dt = Math.min(0.08, (ms - last) / 1000);
    last = ms;
    if (aim) {
      cam.position.lerp(aim, 1 - Math.exp(-dt * 8));
      if (cam.position.distanceTo(aim) < 0.04) aim = null;
    }
    controls.update(dt);
    if (dirty) {
      renderer.render(scene, cam);
      dirty = false;
    }
  });
  function focus(i = 0, top = false) {
    let a = (i * Math.PI) / 2 + (top ? 0.001 : 0.22);
    aim = new T.Vector3(50 * Math.sin(a), top ? 2300 : 23, 50 * Math.cos(a))
      .normalize()
      .multiplyScalar(58)
      .add(controls.target);
    cam.zoom = 1;
    cam.updateProjectionMatrix();
    dirty = true;
  }
  function build(m, sel, idx, cut, grouped = false) {
    model.traverse((o) => {
      o.material?.dispose();
    });
    model.clear();
    let w = m.largura,
      d = m.profundidade,
      h = m.altura,
      roof = m.topo !== "Em aberto" && !cut,
      high = m.topo.includes("Pavimento"),
      slope = pitched[m.topo],
      e = roof ? (high ? h : slope ? 0.38 + d * 0.1 : 0.14) : 0;
    if (!grouped) {
      H = h + e;
      dim = Math.max(
        Math.hypot(w, d) + 0.45 + Math.max(...m.paredes.map((p) => p.avanco)),
        0.7 * Math.hypot(w, d) + H * 0.87,
      );
      let dy = H * 0.46 - controls.target.y;
      cam.position.y += dy;
      controls.target.y += dy;
      let sc = sun.shadow.camera;
      sc.left = sc.bottom = -dim;
      sc.right = sc.top = dim;
      sc.far = 120;
      sc.updateProjectionMatrix();
      sun.shadow.bias = -0.00018;
      sun.shadow.normalBias = 0.012;
    }
    function box(parent, hit, x, y, z, b, t, l, col) {
      if (Math.min(b, t, l) <= 0.0001) return;
      let mesh = new T.Mesh(
        cube,
        new T.MeshStandardMaterial({ color: col, roughness: 0.87 }),
      );
      mesh.scale.set(b, t, l);
      mesh.position.set(x, y, z);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.hit = hit;
      parent.add(mesh);
      return mesh;
    }
    const ink = 0x314448,
      accent = 0xe46232;
    const pieces = strips({ ...m, x: 0, y: 0 });
    for (const piece of pieces) {
      const { x, y, largura: b, profundidade: t } = piece;
      const X = x + b / 2 - w / 2,
        Z = d / 2 - y - t / 2;
      box(model, [-1], X, -0.112, Z, b, 0.19, t, 0x8a918e);
      box(model, [-1], X, -0.024, Z, b, 0.045, t, 0xd7b893);
      if (!grouped)
        for (let k = 0.26; k < t; k += 0.26)
          box(model, [-1], X, 0, Z + k - t / 2, b, 0.003, 0.009, 0xba9975);
    }
    const contour = edges(m);
    m.paredes.forEach((p, i) => {
      const e = contour[i],
        L = e.length,
        g = new T.Group();
      model.add(g);
      g.rotation.y = (e.dir * Math.PI) / 2;
      g.position.set((e.x + e.u - w) / 2, 0, (d - e.y - e.v) / 2);
      let wall = [i],
        paint = sel === i && idx === -1 ? 0xaddcd4 : 0xf7f2e6;
      function part(x, b, base, t) {
        box(g, wall, x + b / 2 - L / 2, base + t / 2, 0.06, b, t, 0.12, paint);
      }
      for (const rect of opaque(L, h, p.aberturas, 0.06)) part(...rect);
      for (let o of [...p.aberturas].sort((a, b) => a.x - b.x)) {
        let j = p.aberturas.indexOf(o),
          hit = [i, j],
          b = o.largura,
          t = o.altura,
          z = o.peitoril,
          x = o.x + b / 2 - L / 2,
          y = z + t / 2;
        let f = sel === i && idx === j ? accent : ink;
        if (ventilated(o)) {
          // The clear area is pickable without adding a leaf, glass or shadows.
          if (!grouped) {
            const pick = box(g, hit, x, y, 0.06, b, t, 0.01, 0xf9a34b);
            pick.castShadow = pick.receiveShadow = false;
            pick.material.transparent = true;
            pick.material.opacity = sel === i && idx === j ? 0.14 : 0;
            pick.material.depthWrite = false;
          }
          if (porous(o)) {
            const screen = o.tipo === "Cobogó",
              color =
                sel === i && idx === j ? accent : screen ? 0xae6944 : 0x426a71;
            const rows = Math.min(
              grouped ? 5 : 26,
              Math.max(2, Math.round(t / (screen ? 0.24 : 0.075))),
            );
            const cols = screen
              ? Math.min(grouped ? 5 : 36, Math.max(2, Math.round(b / 0.24)))
              : 1;
            const ratio = screen
              ? Math.sqrt(o.livrePct / 100)
              : o.livrePct / 100;
            const bar = Math.max(0.008, (t / rows) * (1 - ratio));
            const post = screen
              ? Math.max(0.008, (b / cols) * (1 - ratio))
              : 0.025;
            for (let k = 0; k <= rows; k++)
              box(g, hit, x, z + (k * t) / rows, 0.06, b, bar, 0.13, color);
            for (let k = 0; k <= cols; k++)
              box(
                g,
                hit,
                x - b / 2 + (k * b) / cols,
                y,
                0.06,
                post,
                t,
                0.13,
                color,
              );
          }
          continue;
        }
        for (let s of [-1, 1]) {
          box(g, hit, x + s * (b / 2 - 0.025), y, 0.061, 0.05, t, 0.178, f);
          box(g, hit, x, y + s * (t / 2 - 0.025), 0.061, b, 0.05, 0.178, f);
        }
        if (o.tipo === "Janela") {
          let glass = box(
            g,
            hit,
            x,
            y,
            0.065,
            b - 0.08,
            t - 0.08,
            0.025,
            0x66b8c1,
          );
          glass.material.transparent = true;
          glass.material.opacity = 0.68;
          glass.castShadow = false;
          box(g, hit, x, y, 0.07, 0.04, t, 0.105, f);
          box(g, hit, x, z, 0.08, b + 0.05, 0.045, 0.26, 0xd1d5d3);
        } else {
          box(g, hit, x, y, 0.062, b - 0.08, t - 0.08, 0.065, 0xbd6437);
          if (!grouped)
            for (let k = 0.15; k < t - 0.08; k += 0.19)
              box(g, hit, x, z + k, 0.096, b - 0.11, 0.009, 0.004, 0x904322);
          box(g, hit, x + b * 0.31, y, 0.15, 0.045, 0.22, 0.065, ink);
        }
      }

      // Break the cap wherever a full-height opening meets the top.
      let cursor = -0.06;
      const cap = (end) =>
        box(
          g,
          wall,
          (cursor + end - L) / 2,
          h + 0.006,
          0.06,
          end - cursor,
          0.025,
          0.125,
          sel === i ? 0x0d9488 : 0xdedcd4,
        );
      for (const o of p.aberturas
        .filter((o) => isFree(o) && o.altura + o.peitoril >= h - 0.00001)
        .sort((a, b) => a.x - b.x)) {
        cap(o.x);
        cursor = o.x + o.largura;
      }
      cap(L + 0.06);
      if (p.avanco) {
        if (p.protecao === "Brise") {
          for (let k = 0; k < 5; k++)
            box(
              g,
              [i, -2],
              0,
              h - 0.2 - k * 0.27,
              p.avanco / 2 + 0.12,
              L,
              0.04,
              p.avanco,
              0x46747a,
            );
          return;
        }
        let q =
          p.protecao === "Marquise" ? p.avanco : p.avanco / Math.cos(0.085);
        let shade = new T.Group();
        g.add(shade);
        shade.position.set(0, h - 0.055, 0.115);
        shade.rotation.x = p.protecao === "Marquise" ? 0 : 0.085;
        box(
          shade,
          [i, -2],
          0,
          0,
          q / 2,
          L + 0.22,
          0.067,
          q,
          sel === i && idx === -2 ? 0x398d86 : 0x405963,
        );
        if (!grouped)
          for (let k = -L / 2; k <= L / 2; k += 0.22)
            box(shade, [i, -2], k, 0.04, q / 2, 0.021, 0.019, q, 0x63828a);
      }
    });
    if (roof) {
      for (const piece of pieces) {
        const { x, y, largura: b, profundidade: t } = piece;
        const X = x + b / 2 - w / 2,
          Z = d / 2 - y - t / 2,
          hit = [-2];
        if (slope) {
          if (slope.lining !== "Sem forro")
            box(
              model,
              hit,
              X,
              h + 0.035,
              Z,
              b,
              0.07,
              t,
              slope.lining === "Forro de madeira"
                ? 0xbd9366
                : slope.lining === "Laje"
                  ? 0xb0b4b2
                  : 0xfffdf7,
            );
          const [tile, rib] = {
            Fibrocimento: [0x838e94, 0xa4adb1],
            Cerâmica: [0xb15835, 0xe38d60],
            Metálica: [0x668599, 0x9cb2c3],
            "Sanduíche com EPS": [0xd1dad8, 0xf1f3ef],
          }[slope.tile];

          const g = new T.Group();
          model.add(g);
          g.rotation.x = Math.atan(0.1);
          g.position.set(X, h + 0.34 + 0.1 * (y + t / 2), Z);
          box(g, hit, 0, 0, 0, b, 0.07, t * Math.hypot(1, 0.1), tile);
          if (slope.tile === "Cerâmica")
            for (let dz = -t / 2 + 0.2; dz < t / 2; dz += 0.32)
              box(g, hit, 0, 0.04, dz, b, 0.02, 0.027, 0x904626);
          for (let pos = -b / 2 + 0.06; pos < b / 2; pos += 0.125)
            box(g, hit, pos, 0.04, 0, 0.05, 0.035, t * Math.hypot(1, 0.1), rib);
        } else {
          box(model, hit, X, h + 0.09, Z, b, 0.16, t, 0xb0b4b2);
          if (m.topo === "Laje com isolamento")
            box(model, hit, X, h + 0.19, Z, b, 0.04, t, 0xf4f2df);
          if (m.topo === "Laje com forro de gesso")
            box(model, hit, X, h + 0.31, Z, b, 0.13, t, 0xb0b4b2);
          if (high) box(model, hit, X, h + h / 2 + 0.17, Z, b, h, t, 0xc7d8dc);
        }
      }
    }
    if (!grouped) size();
  }
  function row(levels, floor, active, mode) {
    let root = model,
      z = 0,
      list = [];
    root.traverse((o) => {
      o.material?.dispose();
    });
    root.clear();
    levels.forEach((rs, k) => {
      if (mode !== 0 || floor === k)
        rs.forEach((r, n) => list.push({ r, n, k, z: mode ? z : 0 }));
      z += Math.max(2.4, ...rs.map((r) => r.altura));
    });
    let bounds = new T.Box3();
    for (let { r, n, k, z } of list) {
      model = new T.Group();
      root.add(model);
      build(r, -1, -1, true, true);
      model.position.set(r.x + r.largura / 2, z, -r.y - r.profundidade / 2);
      model.traverse((o) => {
        if (o.material) {
          o.userData.hit = [-3, n, k];
          if (k === floor && n === active)
            o.material.color.lerp(new T.Color(0x00bca4), 0.55);
          if (k !== floor && mode === 2) {
            o.material.transparent = true;
            o.material.opacity = 0.14;
            o.material.depthWrite = false;
            o.castShadow = false;
            o.raycast = () => {};
          }
        }
      });
      bounds.union(new T.Box3().setFromObject(model));
    }
    model = root;
    let center = bounds.getCenter(new T.Vector3());
    root.children.forEach((g) => {
      g.position.x -= center.x;
      g.position.z -= center.z;
    });
    cam.position.y += center.y - controls.target.y;
    controls.target.y = center.y;
    dim = Math.max(5, bounds.getSize(new T.Vector3()).length() + 1);
    const sc = sun.shadow.camera;
    sc.left = sc.bottom = -dim;
    sc.right = sc.top = dim;
    sc.updateProjectionMatrix();
    size();
  }
  return {
    row,
    build,
    focus,
    facade(i) {
      let a = (i * Math.PI) / 2;
      aim = controls.target
        .clone()
        .add(new T.Vector3(50 * Math.sin(a), 2.1, 50 * Math.cos(a)));
      dirty = true;
    },
    spin(v) {
      aim = null;
      controls.autoRotate = v;
    },
    zoom(s) {
      cam.zoom = T.MathUtils.clamp(cam.zoom * s, 0.45, 4);
      cam.updateProjectionMatrix();
      dirty = true;
    },
  };
}
