// Bridge Rush — Sculpted 3D Weapon Models, Companions & Squad Firing Controller
// Owns detailed weapon pickup meshes, armored companion meshes, firing cooldowns, and smart bullet-capped volley descriptors.

import * as THREE from '../../vendor/three.module.min.js';

const DEFAULT_WEAPONS = {
  pistol: {
    id: 'pistol',
    name: 'Pistol',
    ruName: 'ПИСТОЛЕТ',
    tier: 1,
    damage: 10,
    fireRate: 3.5,
    bulletSpeed: 72,
    spread: 0.03,
    pellets: 1,
    color: 0x23f0ff,
    pierce: 1,
    aoe: 0,
    bulletScale: 1.0,
    recoil: 0.08,
  },
  smg: {
    id: 'smg',
    name: 'SMG',
    ruName: 'АВТОМАТ SMG',
    tier: 2,
    damage: 9,
    fireRate: 7.0,
    bulletSpeed: 78,
    spread: 0.07,
    pellets: 1,
    color: 0x4df7ff,
    pierce: 1,
    aoe: 0,
    bulletScale: 0.9,
    recoil: 0.06,
  },
  shotgun: {
    id: 'shotgun',
    name: 'Shotgun',
    ruName: 'ДРОБОВИК',
    tier: 3,
    damage: 11,
    fireRate: 2.2,
    bulletSpeed: 68,
    spread: 0.22,
    pellets: 5,
    color: 0xffaf2d,
    pierce: 1,
    aoe: 0,
    bulletScale: 1.05,
    recoil: 0.22,
  },
  gold_minigun: {
    id: 'gold_minigun',
    name: 'Gold Minigun',
    ruName: 'ЗОЛОТОЙ МИНИГАН',
    tier: 4,
    damage: 12,
    fireRate: 13.0,
    bulletSpeed: 88,
    spread: 0.11,
    pellets: 1,
    color: 0xffd23f,
    pierce: 1,
    aoe: 0,
    bulletScale: 1.15,
    recoil: 0.10,
  },
  flamethrower: {
    id: 'flamethrower',
    name: 'Flamethrower',
    ruName: 'ОГНЕМЁТ',
    tier: 5,
    damage: 8,
    fireRate: 14.0,
    bulletSpeed: 42,
    spread: 0.20,
    pellets: 2,
    color: 0xff5a1f,
    pierce: 2,
    aoe: 1.3,
    bulletScale: 1.45,
    recoil: 0.04,
  },
  plasma_laser: {
    id: 'plasma_laser',
    name: 'Plasma Laser',
    ruName: 'ПЛАЗМА-ЛАЗЕР',
    tier: 6,
    damage: 26,
    fireRate: 5.5,
    bulletSpeed: 105,
    spread: 0.02,
    pellets: 1,
    color: 0xff48b9,
    pierce: 4,
    aoe: 0,
    bulletScale: 1.35,
    recoil: 0.14,
  },
  rocket_launcher: {
    id: 'rocket_launcher',
    name: 'Rocket Launcher',
    ruName: 'РАКЕТНИЦА',
    tier: 7,
    damage: 55,
    fireRate: 1.8,
    bulletSpeed: 54,
    spread: 0.04,
    pellets: 1,
    color: 0xff9f1c,
    pierce: 1,
    aoe: 3.2,
    bulletScale: 1.8,
    recoil: 0.30,
  },
};

const DEFAULT_BUFFS = {
  mini_tank: { damage: 45, fireRate: 1.4, aoe: 2.4, color: 0x23f0ff },
  battle_drone: { damage: 14, fireRate: 6.0, aoe: 0, color: 0xff48b9 },
  frenzy_x3: { fireRateMult: 2.2, damageMult: 1.35, color: 0xff48b9 },
};

const WEAPON_PROJECTILE_TYPE = {
  pistol: 'bullet',
  smg: 'bullet',
  shotgun: 'bullet',
  gold_minigun: 'bullet',
  flamethrower: 'flame',
  plasma_laser: 'plasma',
  rocket_launcher: 'rocket',
};

const WEAPON_BASE_RADIUS = {
  bullet: 0.22,
  flame: 0.44,
  plasma: 0.28,
  rocket: 0.38,
};

const WEAPON_PROJECTILE_LIFE = {
  bullet: 2.2,
  flame: 1.05, // ~44 units at speed 42 — comfortably reaches Boss at z=-24 while fading naturally
  plasma: 1.8,
  rocket: 2.6,
};

// Per-weapon upper caps for visual projectiles per single volley so even 120 soldiers
// with Frenzy x2.2 stay well inside the 350-projectile InstancedMesh pool at 60fps.
const WEAPON_VOLLEY_CAP = {
  pistol: 25,
  smg: 22,
  shotgun: 25,
  gold_minigun: 16,
  flamethrower: 16,
  plasma_laser: 20,
  rocket_launcher: 12,
};

const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);

function extractPos(entry, fallbackX = 0) {
  if (!entry) return { x: fallbackX, y: 0.9, z: 0 };
  if (Array.isArray(entry)) {
    return {
      x: Number.isFinite(entry[0]) ? entry[0] : fallbackX,
      y: Number.isFinite(entry[1]) ? entry[1] : 0.9,
      z: Number.isFinite(entry[2]) ? entry[2] : 0,
    };
  }
  return {
    x: Number.isFinite(entry.x) ? entry.x : fallbackX,
    y: Number.isFinite(entry.y) ? entry.y : 0.9,
    z: Number.isFinite(entry.z) ? entry.z : 0,
  };
}

function createSharedMaterials() {
  return {
    // Grounded high-contrast metallic PBR finishes (calibrated for exposure 0.86)
    matteGunmetal: new THREE.MeshStandardMaterial({
      color: 0x2b303a,
      roughness: 0.54,
      metalness: 0.64,
    }),
    darkCarbon: new THREE.MeshStandardMaterial({
      color: 0x191d26,
      roughness: 0.68,
      metalness: 0.28,
    }),
    brushedSteel: new THREE.MeshStandardMaterial({
      color: 0x7a8596,
      roughness: 0.30,
      metalness: 0.84,
    }),
    polishedSteel: new THREE.MeshStandardMaterial({
      color: 0xb8c5d6,
      roughness: 0.18,
      metalness: 0.92,
    }),
    gripRubber: new THREE.MeshStandardMaterial({
      color: 0x14171e,
      roughness: 0.88,
      metalness: 0.08,
    }),
    satinGold: new THREE.MeshStandardMaterial({
      color: 0xd4a024,
      emissive: 0x332000,
      emissiveIntensity: 0.14,
      roughness: 0.25,
      metalness: 0.85,
    }),
    darkGold: new THREE.MeshStandardMaterial({
      color: 0x946b16,
      emissive: 0x201300,
      emissiveIntensity: 0.10,
      roughness: 0.36,
      metalness: 0.82,
    }),
    brass: new THREE.MeshStandardMaterial({
      color: 0xc79938,
      roughness: 0.28,
      metalness: 0.86,
    }),
    copper: new THREE.MeshStandardMaterial({
      color: 0xb5673b,
      roughness: 0.34,
      metalness: 0.80,
    }),
    // Restrained luminous accents (crisp highlights, zero whiteout bloom)
    goldGlow: new THREE.MeshStandardMaterial({
      color: 0xf0b93a,
      emissive: 0xd99216,
      emissiveIntensity: 1.05,
      roughness: 0.22,
      metalness: 0.35,
    }),
    goldAura: new THREE.MeshBasicMaterial({
      color: 0xe6a82e,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    cyanAccent: new THREE.MeshStandardMaterial({
      color: 0x18d4ee,
      emissive: 0x10b8d8,
      emissiveIntensity: 1.15,
      roughness: 0.22,
      metalness: 0.18,
    }),
    magentaAccent: new THREE.MeshStandardMaterial({
      color: 0xe03a9e,
      emissive: 0xc92a8a,
      emissiveIntensity: 1.15,
      roughness: 0.22,
      metalness: 0.18,
    }),
    limeOptic: new THREE.MeshStandardMaterial({
      color: 0xb8f228,
      emissive: 0x8ec418,
      emissiveIntensity: 0.95,
      roughness: 0.25,
      metalness: 0.15,
    }),
    // Specialized industrial & military surfaces
    orangeTank: new THREE.MeshStandardMaterial({
      color: 0xd95816,
      emissive: 0x260c00,
      emissiveIntensity: 0.12,
      roughness: 0.38,
      metalness: 0.28,
    }),
    hazardYellow: new THREE.MeshStandardMaterial({
      color: 0xd9a61e,
      roughness: 0.44,
      metalness: 0.20,
    }),
    gaugeFace: new THREE.MeshStandardMaterial({
      color: 0xdce4ee,
      roughness: 0.35,
      metalness: 0.10,
    }),
    flameCore: new THREE.MeshStandardMaterial({
      color: 0xffaa28,
      emissive: 0xe65300,
      emissiveIntensity: 1.35,
      roughness: 0.2,
      metalness: 0.0,
    }),
    pumpWood: new THREE.MeshStandardMaterial({
      color: 0xb86624,
      roughness: 0.54,
      metalness: 0.14,
    }),
    shellRed: new THREE.MeshStandardMaterial({
      color: 0xb01e2e,
      roughness: 0.42,
      metalness: 0.16,
    }),
    oliveDrab: new THREE.MeshStandardMaterial({
      color: 0x445a30,
      roughness: 0.58,
      metalness: 0.24,
    }),
    warheadCrimson: new THREE.MeshStandardMaterial({
      color: 0xb82038,
      emissive: 0x2a050c,
      emissiveIntensity: 0.18,
      roughness: 0.34,
      metalness: 0.36,
    }),
    opticGlass: new THREE.MeshStandardMaterial({
      color: 0x0c1a2a,
      roughness: 0.10,
      metalness: 0.85,
    }),
    // Companion tactical armor finishes (matching upgraded spec-ops squad palette)
    tankCobalt: new THREE.MeshStandardMaterial({
      color: 0x1a5fd1,
      emissive: 0x051536,
      emissiveIntensity: 0.14,
      roughness: 0.36,
      metalness: 0.46,
    }),
    tankCobaltDark: new THREE.MeshStandardMaterial({
      color: 0x123c8a,
      roughness: 0.44,
      metalness: 0.52,
    }),
    tankSteelPlate: new THREE.MeshStandardMaterial({
      color: 0x3c4658,
      roughness: 0.42,
      metalness: 0.70,
    }),
    droneArmor: new THREE.MeshStandardMaterial({
      color: 0x1e2434,
      roughness: 0.36,
      metalness: 0.68,
    }),
    dronePlateBlue: new THREE.MeshStandardMaterial({
      color: 0x1d56b8,
      roughness: 0.34,
      metalness: 0.52,
    }),
    rotorBlur: new THREE.MeshBasicMaterial({
      color: 0x22c8e6,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    magentaBlur: new THREE.MeshBasicMaterial({
      color: 0xd93698,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  };
}

function addPart(
  parent,
  geometry,
  material,
  { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, castShadow = true } = {}
) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  if (rx || ry || rz) mesh.rotation.set(rx, ry, rz);
  if (sx !== 1 || sy !== 1 || sz !== 1) mesh.scale.set(sx, sy, sz);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = false;
  parent.add(mesh);
  return mesh;
}

export function createWeapons({ config, state, events } = {}) {
  const mats = createSharedMaterials();
  const geoCache = new Map();

  function getGeo(key, factory) {
    let geo = geoCache.get(key);
    if (!geo) {
      geo = factory();
      geoCache.set(key, geo);
    }
    return geo;
  }

  const box = (w, h, d) => getGeo(`b:${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
  const cyl = (rt, rb, h, seg = 8) =>
    getGeo(`c:${rt},${rb},${h},${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg));
  const cone = (r, h, seg = 8) =>
    getGeo(`n:${r},${h},${seg}`, () => new THREE.ConeGeometry(r, h, seg));
  const sphere = (r, ws = 10, hs = 8) =>
    getGeo(`s:${r},${ws},${hs}`, () => new THREE.SphereGeometry(r, ws, hs));
  const torus = (r, t, rs = 8, ts = 20) =>
    getGeo(`t:${r},${t},${rs},${ts}`, () => new THREE.TorusGeometry(r, t, rs, ts));
  const circle = (r, seg = 16) =>
    getGeo(`d:${r},${seg}`, () => new THREE.CircleGeometry(r, seg));

  // Cached LatheGeometry oriented along +Y (profile y increasing => outward normals)
  const latheY = (key, points, seg = 14) =>
    getGeo(`ly:${key}`, () => {
      const vecs = points.map(([r, y]) => new THREE.Vector2(r, y));
      const g = new THREE.LatheGeometry(vecs, seg);
      g.computeVertexNormals();
      return g;
    });

  // Cached LatheGeometry oriented along -Z (positive y in profile -> negative z forward; y increasing => outward normals)
  const latheZ = (key, points, seg = 12) =>
    getGeo(`lz:${key}`, () => {
      const vecs = points.map(([r, y]) => new THREE.Vector2(r, y));
      const g = new THREE.LatheGeometry(vecs, seg);
      g.rotateX(-Math.PI / 2);
      g.computeVertexNormals();
      return g;
    });

  // Merge static direct mesh children of a group by shared material to cut draw calls 4-6x with zero visual loss
  function mergeStaticChildren(group, cachePrefix) {
    const byMat = new Map();
    const animatedSet = new Set();
    const ud = group.userData || {};
    for (const val of Object.values(ud)) {
      if (val && val.isObject3D) animatedSet.add(val);
      if (Array.isArray(val)) {
        for (const item of val) {
          if (item && item.isObject3D) animatedSet.add(item);
        }
      }
    }

    const directMeshes = [];
    for (let i = 0; i < group.children.length; i++) {
      const child = group.children[i];
      if (!child.isMesh || animatedSet.has(child) || child.userData?.keepSeparate) continue;
      directMeshes.push(child);
    }

    for (let i = 0; i < directMeshes.length; i++) {
      const m = directMeshes[i];
      const bucketKey = `${m.material.uuid}:${m.castShadow ? 1 : 0}`;
      let list = byMat.get(bucketKey);
      if (!list) {
        list = { mat: m.material, castShadow: m.castShadow, meshes: [] };
        byMat.set(bucketKey, list);
      }
      list.meshes.push(m);
    }

    let bucketIdx = 0;
    for (const bucket of byMat.values()) {
      bucketIdx++;
      if (bucket.meshes.length < 2) continue;
      const geoKey = `mrg:${cachePrefix}:${bucketIdx}`;
      const mergedGeo = getGeo(geoKey, () => {
        const chunks = [];
        let totalVerts = 0;
        for (let i = 0; i < bucket.meshes.length; i++) {
          const m = bucket.meshes[i];
          m.updateMatrix();
          const src = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
          src.applyMatrix4(m.matrix);
          if (!src.getAttribute('normal')) src.computeVertexNormals();
          const posArr = src.getAttribute('position').array;
          const normArr = src.getAttribute('normal').array;
          chunks.push({ posArr, normArr, count: posArr.length / 3 });
          totalVerts += posArr.length / 3;
          src.dispose();
        }
        const positions = new Float32Array(totalVerts * 3);
        const normals = new Float32Array(totalVerts * 3);
        let offset = 0;
        for (let i = 0; i < chunks.length; i++) {
          positions.set(chunks[i].posArr, offset * 3);
          normals.set(chunks[i].normArr, offset * 3);
          offset += chunks[i].count;
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
        g.computeBoundingSphere();
        return g;
      });

      for (let i = 0; i < bucket.meshes.length; i++) {
        group.remove(bucket.meshes[i]);
      }
      const mergedMesh = new THREE.Mesh(mergedGeo, bucket.mat);
      mergedMesh.castShadow = bucket.castShadow;
      mergedMesh.receiveShadow = false;
      group.add(mergedMesh);
    }
  }

  // Cached chamfered-side profile extruded along X (centered on X) for sloped hulls & receivers
  const extrudeX = (key, pts2d, width, bevel = 0.015) =>
    getGeo(`ex:${key}`, () => {
      const shape = new THREE.Shape();
      shape.moveTo(pts2d[0][0], pts2d[0][1]);
      for (let i = 1; i < pts2d.length; i++) {
        shape.lineTo(pts2d[i][0], pts2d[i][1]);
      }
      shape.closePath();
      const depth = Math.max(0.01, width - bevel * 2);
      const g = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: bevel > 0,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelSegments: 2,
      });
      // Map 2D (x -> z, y -> y) and center along X
      g.translate(0, 0, -depth * 0.5);
      g.rotateY(-Math.PI / 2);
      g.computeVertexNormals();
      return g;
    });

  let fireCooldown = 0.05;
  let tankCooldown = 0.35;
  let droneCooldown = 0.18;
  let shooterCursor = 0;
  let lastWeaponId = null;

  function resolveWeapon(weaponId) {
    const id =
      weaponId && (config?.WEAPONS?.[weaponId] || DEFAULT_WEAPONS[weaponId])
        ? weaponId
        : 'pistol';
    const base = DEFAULT_WEAPONS[id] || DEFAULT_WEAPONS.pistol;
    const cfg = config?.WEAPONS?.[id];
    const merged = cfg ? { ...base, ...cfg, id } : { ...base };
    if (!merged.projectileType) {
      merged.projectileType = WEAPON_PROJECTILE_TYPE[id] || 'bullet';
    }
    return merged;
  }

  function getCurrentWeapon() {
    return resolveWeapon(state?.weaponId || 'pistol');
  }

  // ---------------------------------------------------------------------------
  // 7 Sculpted 3D Low-Poly Weapon Models (oriented forward toward -Z)
  // ---------------------------------------------------------------------------

  function buildPistol() {
    const g = new THREE.Group();
    g.name = 'weapon_pistol';

    // Sculpted chamfered brushed-steel upper slide
    const slideGeo = extrudeX(
      'pistol_slide',
      [
        [-0.44, 0.03],
        [0.36, 0.03],
        [0.39, 0.19],
        [0.32, 0.24],
        [-0.40, 0.24],
        [-0.45, 0.18],
      ],
      0.18,
      0.016
    );
    addPart(g, slideGeo, mats.brushedSteel);

    // Matte gunmetal lower frame & dustcover
    addPart(g, box(0.155, 0.10, 0.76), mats.matteGunmetal, { y: -0.01, z: -0.02 });
    // Rear slide cocking serrations
    const serGeo = box(0.192, 0.12, 0.022);
    for (let i = 0; i < 4; i++) {
      addPart(g, serGeo, mats.matteGunmetal, { y: 0.13, z: 0.14 + i * 0.052 });
    }
    // Recessed ejection port on right side + polished breech
    addPart(g, box(0.03, 0.075, 0.16), mats.darkCarbon, { x: 0.085, y: 0.16, z: -0.02 });
    addPart(g, box(0.025, 0.05, 0.11), mats.polishedSteel, { x: 0.082, y: 0.16, z: -0.02 });

    // Underbarrel tactical rail & compact laser unit
    addPart(g, box(0.11, 0.065, 0.24), mats.darkCarbon, { y: -0.085, z: -0.25 });
    addPart(g, cyl(0.022, 0.022, 0.04, 8), mats.cyanAccent, {
      y: -0.085,
      z: -0.375,
      rx: Math.PI / 2,
      castShadow: false,
    });

    // Recessed glowing cyan rail strip & crisp front/rear sights
    const rail = addPart(g, box(0.048, 0.024, 0.56), mats.cyanAccent, {
      y: 0.246,
      z: -0.04,
      castShadow: false,
    });
    addPart(g, box(0.036, 0.048, 0.048), mats.matteGunmetal, { y: 0.26, z: -0.37 });
    addPart(g, box(0.12, 0.048, 0.05), mats.matteGunmetal, { y: 0.26, z: 0.30 });
    addPart(g, box(0.192, 0.026, 0.44), mats.cyanAccent, {
      y: 0.06,
      z: -0.14,
      castShadow: false,
    });

    // Fluted polished steel muzzle & compensated brake
    addPart(g, cyl(0.056, 0.062, 0.16, 10), mats.matteGunmetal, {
      y: 0.13,
      z: -0.50,
      rx: Math.PI / 2,
    });
    addPart(g, cyl(0.042, 0.042, 0.07, 10), mats.polishedSteel, {
      y: 0.13,
      z: -0.58,
      rx: Math.PI / 2,
    });
    // Rear hammer spur
    addPart(g, box(0.045, 0.07, 0.07), mats.brushedSteel, { y: 0.16, z: 0.40, rx: -0.4 });

    // Ergonomic angled grip with textured side panels & extended metallic mag base
    addPart(g, box(0.145, 0.41, 0.22), mats.matteGunmetal, {
      y: -0.22,
      z: 0.22,
      rx: 0.25,
    });
    addPart(g, box(0.162, 0.31, 0.16), mats.gripRubber, {
      y: -0.22,
      z: 0.22,
      rx: 0.25,
    });
    addPart(g, box(0.155, 0.065, 0.24), mats.brushedSteel, {
      y: -0.42,
      z: 0.28,
      rx: 0.25,
    });
    addPart(g, box(0.16, 0.024, 0.245), mats.cyanAccent, {
      y: -0.455,
      z: 0.29,
      rx: 0.25,
      castShadow: false,
    });
    // Trigger guard & curved trigger blade
    addPart(g, box(0.065, 0.03, 0.21), mats.matteGunmetal, { y: -0.15, z: 0.02 });
    addPart(g, box(0.065, 0.12, 0.03), mats.matteGunmetal, { y: -0.09, z: -0.08 });
    addPart(g, box(0.026, 0.085, 0.028), mats.brushedSteel, { y: -0.09, z: 0.04, rx: 0.35 });

    g.userData = {
      weaponId: 'pistol',
      accent: rail,
      animate(dt, t = 0) {
        const pulse = 0.94 + Math.sin(t * 5) * 0.06;
        rail.scale.set(pulse, 1, 1);
      },
    };
    mergeStaticChildren(g, 'pistol');
    return g;
  }

  function buildSmg() {
    const g = new THREE.Group();
    g.name = 'weapon_smg';

    // Layered beveled matte-gunmetal upper receiver & carbon lower
    const upperGeo = extrudeX(
      'smg_upper',
      [
        [-0.38, 0.04],
        [0.42, 0.04],
        [0.44, 0.18],
        [0.37, 0.23],
        [-0.34, 0.23],
        [-0.40, 0.17],
      ],
      0.19,
      0.015
    );
    addPart(g, upperGeo, mats.matteGunmetal);
    addPart(g, box(0.165, 0.11, 0.68), mats.darkCarbon, { y: -0.01, z: 0.05 });

    // Brushed-steel ejection port, bolt & side charging handle
    addPart(g, box(0.03, 0.07, 0.18), mats.brushedSteel, { x: 0.095, y: 0.14, z: 0.02 });
    addPart(g, cyl(0.022, 0.022, 0.10, 8), mats.polishedSteel, {
      x: -0.12,
      y: 0.15,
      z: -0.22,
      rz: Math.PI / 2,
    });

    // VENTED BARREL JACKET: cylindrical dark gunmetal shroud w/ 5 cooling collars over brushed steel barrel
    addPart(g, cyl(0.038, 0.042, 0.56, 10), mats.brushedSteel, {
      y: 0.11,
      z: -0.60,
      rx: Math.PI / 2,
    });
    // Perforated outer barrel jacket ribs & ventilated top/side slots
    addPart(g, cyl(0.074, 0.078, 0.36, 10), mats.matteGunmetal, {
      y: 0.11,
      z: -0.54,
      rx: Math.PI / 2,
    });
    const ventRingGeo = torus(0.077, 0.012, 6, 12);
    for (let i = 0; i < 4; i++) {
      addPart(g, ventRingGeo, mats.brushedSteel, { y: 0.11, z: -0.40 - i * 0.088 });
    }
    // Dark vent slots punched cleanly along sides & top of the jacket
    const ventSlotGeo = box(0.162, 0.028, 0.042);
    for (let i = 0; i < 4; i++) {
      addPart(g, ventSlotGeo, mats.darkCarbon, { y: 0.11, z: -0.42 - i * 0.082 });
    }
    // Stepped tactical muzzle compensator / flash hider
    const compGeo = latheZ(
      'smg_comp',
      [
        [0.036, 0.0],
        [0.064, 0.02],
        [0.064, 0.09],
        [0.048, 0.11],
        [0.062, 0.14],
        [0.056, 0.21],
        [0.032, 0.21],
      ],
      10
    );
    addPart(g, compGeo, mats.brushedSteel, { y: 0.11, z: -0.74 });

    // Forward vertical angled foregrip under jacket
    addPart(g, box(0.085, 0.21, 0.09), mats.gripRubber, { y: -0.08, z: -0.46, rx: -0.15 });

    // Iconic forward-tilted extended magazine w/ brass witness strip & cyan baseplate
    addPart(g, box(0.10, 0.48, 0.16), mats.darkCarbon, {
      y: -0.25,
      z: -0.14,
      rx: -0.18,
    });
    addPart(g, box(0.108, 0.30, 0.045), mats.brass, {
      y: -0.24,
      z: -0.14,
      rx: -0.18,
    });
    addPart(g, box(0.112, 0.05, 0.172), mats.brushedSteel, {
      y: -0.48,
      z: -0.18,
      rx: -0.18,
    });
    addPart(g, box(0.114, 0.024, 0.175), mats.cyanAccent, {
      y: -0.508,
      z: -0.186,
      rx: -0.18,
      castShadow: false,
    });

    // Ergonomic rear pistol grip & trigger guard
    addPart(g, box(0.125, 0.34, 0.17), mats.gripRubber, {
      y: -0.20,
      z: 0.25,
      rx: 0.24,
    });
    addPart(g, box(0.06, 0.028, 0.19), mats.matteGunmetal, { y: -0.14, z: 0.08 });

    // Twin-bar collapsible steel tactical stock + rubber buttpad
    const barGeo = cyl(0.018, 0.018, 0.40, 8);
    addPart(g, barGeo, mats.brushedSteel, { x: -0.065, y: 0.13, z: 0.60, rx: Math.PI / 2 });
    addPart(g, barGeo, mats.brushedSteel, { x: 0.065, y: 0.13, z: 0.60, rx: Math.PI / 2 });
    addPart(g, box(0.14, 0.26, 0.075), mats.gripRubber, { y: 0.06, z: 0.80 });
    addPart(g, box(0.15, 0.07, 0.09), mats.matteGunmetal, { y: 0.16, z: 0.78 });

    // Top Picatinny rail + framed holographic reflex sight
    addPart(g, box(0.08, 0.028, 0.62), mats.brushedSteel, { y: 0.24, z: 0.0 });
    addPart(g, box(0.14, 0.055, 0.22), mats.matteGunmetal, { y: 0.275, z: 0.04 });
    // Sight protective hood pillars + top bridge
    addPart(g, box(0.022, 0.11, 0.15), mats.darkCarbon, { x: -0.062, y: 0.34, z: 0.04 });
    addPart(g, box(0.022, 0.11, 0.15), mats.darkCarbon, { x: 0.062, y: 0.34, z: 0.04 });
    addPart(g, box(0.145, 0.024, 0.15), mats.darkCarbon, { y: 0.39, z: 0.04 });
    const optic = addPart(g, box(0.045, 0.045, 0.02), mats.cyanAccent, {
      y: 0.335,
      z: 0.02,
      castShadow: false,
    });
    // Subtle recessed tactical cyan side indicator
    addPart(g, box(0.20, 0.026, 0.42), mats.cyanAccent, {
      y: 0.08,
      z: -0.06,
      castShadow: false,
    });

    g.userData = {
      weaponId: 'smg',
      accent: optic,
      animate(dt, t = 0) {
        const s = 0.90 + Math.sin(t * 7) * 0.12;
        optic.scale.set(s, s, 1);
      },
    };
    mergeStaticChildren(g, 'smg');
    return g;
  }

  function buildShotgun() {
    const g = new THREE.Group();
    g.name = 'weapon_shotgun';

    // Heavy twin side-by-side brushed-steel barrels
    const barrelGeo = cyl(0.060, 0.064, 1.10, 10);
    addPart(g, barrelGeo, mats.brushedSteel, { x: -0.072, y: 0.12, z: -0.35, rx: Math.PI / 2 });
    addPart(g, barrelGeo, mats.brushedSteel, { x: 0.072, y: 0.12, z: -0.35, rx: Math.PI / 2 });

    // Ventilated top sighting rib + brass bead front sight
    addPart(g, box(0.06, 0.03, 0.92), mats.matteGunmetal, { y: 0.19, z: -0.32 });
    addPart(g, sphere(0.024, 8, 6), mats.brass, { y: 0.215, z: -0.84 });

    // Ported muzzle choke collars + heavy barrel clamps
    const collarGeo = cyl(0.074, 0.072, 0.11, 10);
    addPart(g, collarGeo, mats.matteGunmetal, { x: -0.072, y: 0.12, z: -0.86, rx: Math.PI / 2 });
    addPart(g, collarGeo, mats.matteGunmetal, { x: 0.072, y: 0.12, z: -0.86, rx: Math.PI / 2 });
    addPart(g, box(0.26, 0.12, 0.06), mats.matteGunmetal, { y: 0.05, z: -0.68 });

    // Full-length underbarrel tubular magazine w/ knurled brushed-steel end cap
    addPart(g, cyl(0.050, 0.050, 0.86, 10), mats.matteGunmetal, {
      y: -0.025,
      z: -0.27,
      rx: Math.PI / 2,
    });
    addPart(g, cyl(0.058, 0.058, 0.08, 10), mats.brushedSteel, {
      y: -0.025,
      z: -0.73,
      rx: Math.PI / 2,
    });
    // Twin steel pump action bars flanking the magazine tube
    const barGeo = box(0.022, 0.024, 0.42);
    addPart(g, barGeo, mats.polishedSteel, { x: -0.075, y: -0.025, z: -0.08 });
    addPart(g, barGeo, mats.polishedSteel, { x: 0.075, y: -0.025, z: -0.08 });

    // Sculpted ribbed tactical pump grip sliding on the underbarrel tube
    const pump = new THREE.Group();
    pump.position.set(0, -0.035, -0.32);
    addPart(pump, cyl(0.112, 0.105, 0.42, 10), mats.pumpWood, { rx: Math.PI / 2 });
    addPart(pump, box(0.22, 0.12, 0.38), mats.pumpWood, { y: -0.03 });
    const ribGeo = box(0.235, 0.135, 0.032);
    for (let i = -2; i <= 2; i++) {
      addPart(pump, ribGeo, mats.darkCarbon, { y: -0.03, z: i * 0.072 });
    }
    // Front hand-stop lip on pump
    addPart(pump, box(0.16, 0.08, 0.045), mats.matteGunmetal, { y: -0.10, z: -0.19 });
    g.add(pump);

    // Sculpted beveled matte-gunmetal heavy receiver
    const recGeo = extrudeX(
      'shotgun_rec',
      [
        [-0.02, -0.08],
        [0.46, -0.08],
        [0.50, 0.14],
        [0.42, 0.21],
        [-0.02, 0.21],
      ],
      0.24,
      0.018
    );
    addPart(g, recGeo, mats.matteGunmetal);
    // Top rail & polished steel bolt port
    addPart(g, box(0.11, 0.03, 0.36), mats.brushedSteel, { y: 0.22, z: 0.22 });
    addPart(g, box(0.03, 0.08, 0.17), mats.polishedSteel, { x: 0.12, y: 0.11, z: 0.16 });

    // Side-saddle rack holding 4 crimson shotgun shells with shiny brass bases!
    const shellBodyGeo = cyl(0.026, 0.026, 0.11, 8);
    const shellBrassGeo = cyl(0.028, 0.028, 0.038, 8);
    addPart(g, box(0.025, 0.065, 0.34), mats.darkCarbon, { x: -0.135, y: 0.07, z: 0.23 });
    addPart(g, box(0.025, 0.065, 0.34), mats.darkCarbon, { x: 0.135, y: 0.07, z: 0.23 });
    for (let i = 0; i < 4; i++) {
      const sz = 0.095 + i * 0.088;
      addPart(g, shellBodyGeo, mats.shellRed, { x: -0.155, y: 0.075, z: sz });
      addPart(g, shellBrassGeo, mats.brass, { x: -0.155, y: 0.135, z: sz });
      addPart(g, shellBodyGeo, mats.shellRed, { x: 0.155, y: 0.075, z: sz });
      addPart(g, shellBrassGeo, mats.brass, { x: 0.155, y: 0.135, z: sz });
    }

    // Trigger guard + contoured ergonomic stock + cheek riser + thick rubber recoil pad
    addPart(g, box(0.07, 0.03, 0.20), mats.darkCarbon, { y: -0.16, z: 0.34 });
    addPart(g, box(0.15, 0.21, 0.50), mats.darkCarbon, { y: -0.07, z: 0.68, rx: -0.22 });
    addPart(g, box(0.165, 0.08, 0.28), mats.pumpWood, { y: 0.04, z: 0.66, rx: -0.16 });
    addPart(g, box(0.165, 0.25, 0.065), mats.gripRubber, { y: -0.13, z: 0.94, rx: -0.22 });

    g.userData = {
      weaponId: 'shotgun',
      pump,
      animate(dt, t = 0) {
        pump.position.z = -0.32 + Math.sin(t * 4) * 0.035;
      },
    };
    mergeStaticChildren(pump, 'shotgun_pump');
    mergeStaticChildren(g, 'shotgun');
    return g;
  }

  function buildGoldMinigun() {
    const g = new THREE.Group();
    g.name = 'weapon_gold_minigun';

    // HEAVY RECEIVER & STEPPED ROTARY MOTOR HOUSING (satin gold #D4A024 + matte gunmetal #2B303A)
    const motorGeo = latheZ(
      'minigun_motor',
      [
        [0.0, -0.32],
        [0.18, -0.32],
        [0.24, -0.25],
        [0.27, -0.16],
        [0.27, 0.24],
        [0.23, 0.32],
        [0.19, 0.34],
      ],
      14
    );
    addPart(g, motorGeo, mats.satinGold, { y: 0.04, z: 0.32 });

    // Heavy matte-gunmetal receiver armor plates & structural side rails
    addPart(g, box(0.56, 0.16, 0.44), mats.matteGunmetal, { y: 0.04, z: 0.26 });
    addPart(g, cyl(0.282, 0.282, 0.10, 14), mats.matteGunmetal, {
      y: 0.04,
      z: 0.14,
      rx: Math.PI / 2,
    });
    addPart(g, cyl(0.282, 0.282, 0.08, 14), mats.darkGold, {
      y: 0.04,
      z: 0.44,
      rx: Math.PI / 2,
    });
    // Rear hydraulic drive cap w/ brushed steel bolts
    addPart(g, cyl(0.14, 0.18, 0.14, 10), mats.brushedSteel, {
      y: 0.04,
      z: 0.66,
      rx: Math.PI / 2,
    });

    // RIBBED COOLING SHROUD wrapping the breech/rear barrel assembly (solid thick-walled tube!)
    const shroudTubeGeo = latheZ(
      'minigun_shroud',
      [
        [0.215, 0.19],  // inner front rim (decreasing y => inward wall!)
        [0.222, -0.19], // inner rear rim
        [0.255, -0.19], // outer rear rim (increasing y => outward wall!)
        [0.245, 0.19],  // outer front rim
        [0.215, 0.19],
      ],
      14
    );
    addPart(g, shroudTubeGeo, mats.matteGunmetal, { y: 0.04, z: -0.18 });
    const shroudRibGeo = torus(0.252, 0.018, 6, 16);
    for (let i = 0; i < 4; i++) {
      addPart(g, shroudRibGeo, i % 2 === 0 ? mats.satinGold : mats.brushedSteel, {
        y: 0.04,
        z: -0.04 - i * 0.092,
      });
    }
    // 4 longitudinal cooling shroud struts
    const strutGeo = box(0.036, 0.036, 0.40);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      addPart(g, strutGeo, mats.matteGunmetal, {
        x: Math.cos(a) * 0.25,
        y: 0.04 + Math.sin(a) * 0.25,
        z: -0.18,
      });
    }

    // Iconic top chainsaw carry handle w/ brushed steel uprights & knurled rubber grip
    const postGeo = box(0.06, 0.22, 0.075);
    addPart(g, postGeo, mats.matteGunmetal, { y: 0.32, z: 0.06 });
    addPart(g, postGeo, mats.matteGunmetal, { y: 0.32, z: 0.46 });
    addPart(g, cyl(0.042, 0.042, 0.46, 10), mats.satinGold, {
      y: 0.43,
      z: 0.26,
      rx: Math.PI / 2,
    });
    addPart(g, cyl(0.048, 0.048, 0.24, 10), mats.gripRubber, {
      y: 0.43,
      z: 0.26,
      rx: Math.PI / 2,
    });

    // Rear dual spade trigger grips
    addPart(g, box(0.06, 0.24, 0.09), mats.gripRubber, { x: -0.11, y: -0.10, z: 0.68, rx: 0.22 });
    addPart(g, box(0.06, 0.24, 0.09), mats.gripRubber, { x: 0.11, y: -0.10, z: 0.68, rx: 0.22 });
    addPart(g, box(0.28, 0.055, 0.07), mats.brushedSteel, { y: -0.20, z: 0.70 });

    // UNDERSLUNG AMMO DRUM + ARTICULATED BRASS AMMO BELT FEED
    addPart(g, cyl(0.22, 0.22, 0.28, 14), mats.matteGunmetal, {
      y: -0.27,
      z: 0.26,
      rz: Math.PI / 2,
    });
    addPart(g, cyl(0.185, 0.185, 0.30, 12), mats.darkGold, {
      y: -0.27,
      z: 0.26,
      rz: Math.PI / 2,
    });
    addPart(g, cyl(0.085, 0.085, 0.32, 10), mats.brushedSteel, {
      y: -0.27,
      z: 0.26,
      rz: Math.PI / 2,
    });
    // Articulated brass bullet belt curving cleanly from drum into right receiver feed chute
    const shellLinkGeo = cyl(0.017, 0.017, 0.11, 6);
    const linkClampGeo = box(0.04, 0.025, 0.05);
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      const bx = 0.16 + Math.sin(t * Math.PI) * 0.12;
      const by = -0.24 + t * 0.28;
      const bz = 0.22 + (t - 0.5) * 0.06;
      addPart(g, shellLinkGeo, mats.brass, { x: bx, y: by, z: bz, rx: Math.PI / 2, rz: -0.25 });
      if (i % 2 === 0) {
        addPart(g, linkClampGeo, mats.darkCarbon, { x: bx + 0.01, y: by, z: bz });
      }
    }
    // Feed chute collar on receiver side
    addPart(g, box(0.12, 0.10, 0.18), mats.satinGold, { x: 0.26, y: 0.04, z: 0.24 });

    // SPINNING 6-BARREL SATIN-GOLD ROTARY CLUSTER
    const barrelsGroup = new THREE.Group();
    barrelsGroup.name = 'barrels';
    barrelsGroup.position.set(0, 0.04, 0);
    const barrelGeo = cyl(0.036, 0.038, 1.04, 10);
    const muzzleTipGeo = cyl(0.041, 0.036, 0.07, 8);
    const barrelRadius = 0.132;
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const bx = Math.cos(angle) * barrelRadius;
      const by = Math.sin(angle) * barrelRadius;
      addPart(barrelsGroup, barrelGeo, mats.satinGold, {
        x: bx,
        y: by,
        z: -0.52,
        rx: Math.PI / 2,
      });
      addPart(barrelsGroup, muzzleTipGeo, mats.brushedSteel, {
        x: bx,
        y: by,
        z: -1.04,
        rx: Math.PI / 2,
      });
    }
    // Central brushed-steel rotor spindle
    addPart(barrelsGroup, cyl(0.056, 0.056, 1.0, 10), mats.matteGunmetal, {
      z: -0.50,
      rx: Math.PI / 2,
    });
    // 3 stepped heavy barrel clamp discs (breech, mid, flared muzzle stabilizer)
    const clampGeo = cyl(0.192, 0.192, 0.058, 12);
    const muzzleClampGeo = cyl(0.205, 0.194, 0.08, 12);
    addPart(barrelsGroup, clampGeo, mats.darkGold, { z: -0.44, rx: Math.PI / 2 });
    addPart(barrelsGroup, clampGeo, mats.matteGunmetal, { z: -0.70, rx: Math.PI / 2 });
    addPart(barrelsGroup, muzzleClampGeo, mats.satinGold, { z: -0.94, rx: Math.PI / 2 });
    g.add(barrelsGroup);

    // REFINED SATIN-GOLD GLOW RING (restrained luminous rim — zero whiteout!)
    const glowRing = new THREE.Group();
    glowRing.name = 'glowRing';
    glowRing.position.set(0, 0.04, -0.64);
    addPart(glowRing, torus(0.32, 0.022, 8, 28), mats.goldGlow, {
      castShadow: false,
    });
    addPart(glowRing, torus(0.36, 0.032, 6, 24), mats.goldAura, {
      castShadow: false,
    });
    g.add(glowRing);

    g.userData = {
      weaponId: 'gold_minigun',
      barrels: barrelsGroup,
      glowRing,
      animate(dt, t = 0) {
        barrelsGroup.rotation.z += dt * 11.5;
        glowRing.rotation.z -= dt * 3.0;
        const pulse = 1 + Math.sin(t * 6.5) * 0.06;
        glowRing.scale.set(pulse, pulse, 1);
      },
    };
    mergeStaticChildren(barrelsGroup, 'minigun_barrels');
    mergeStaticChildren(g, 'gold_minigun');
    return g;
  }

  function buildFlamethrower() {
    const g = new THREE.Group();
    g.name = 'weapon_flamethrower';

    // TWIN SIDE-BY-SIDE PRESSURIZED ORANGE FUEL TANKS w/ dome caps & hazard stripes
    const tankCylGeo = cyl(0.125, 0.125, 0.56, 12);
    const tankCapGeo = sphere(0.125, 10, 8);
    const tankBandGeo = cyl(0.132, 0.132, 0.055, 12);
    const strapGeo = cyl(0.136, 0.136, 0.04, 12);

    const tankXs = [-0.138, 0.138];
    for (let i = 0; i < tankXs.length; i++) {
      const tx = tankXs[i];
      addPart(g, tankCylGeo, mats.orangeTank, { x: tx, y: 0.21, z: 0.20, rx: Math.PI / 2 });
      addPart(g, tankCapGeo, mats.orangeTank, { x: tx, y: 0.21, z: -0.08 });
      addPart(g, tankCapGeo, mats.orangeTank, { x: tx, y: 0.21, z: 0.48 });
      addPart(g, tankBandGeo, mats.hazardYellow, { x: tx, y: 0.21, z: 0.10, rx: Math.PI / 2 });
      addPart(g, strapGeo, mats.matteGunmetal, { x: tx, y: 0.21, z: 0.00, rx: Math.PI / 2 });
      addPart(g, strapGeo, mats.matteGunmetal, { x: tx, y: 0.21, z: 0.38, rx: Math.PI / 2 });
      // Brass tank valve stems at front
      addPart(g, cyl(0.032, 0.038, 0.09, 8), mats.brass, {
        x: tx,
        y: 0.21,
        z: -0.22,
        rx: Math.PI / 2,
      });
    }
    // Copper crossover fuel manifold linking both tanks into the ignition barrel
    addPart(g, cyl(0.028, 0.028, 0.30, 8), mats.copper, { y: 0.21, z: -0.24, rz: Math.PI / 2 });
    addPart(g, cyl(0.030, 0.030, 0.22, 8), mats.copper, { y: 0.10, z: -0.24 });

    // DETAILED ANALOG PRESSURE GAUGE mounted above manifold!
    const gaugeGroup = new THREE.Group();
    gaugeGroup.position.set(0, 0.35, -0.22);
    gaugeGroup.rotation.x = -0.35; // angled slightly back for crisp visibility
    addPart(gaugeGroup, cyl(0.078, 0.078, 0.045, 14), mats.brushedSteel, { rx: Math.PI / 2 });
    addPart(gaugeGroup, circle(0.064, 14), mats.gaugeFace, { z: 0.024, castShadow: false });
    addPart(gaugeGroup, circle(0.064, 14), mats.gaugeFace, { z: -0.024, ry: Math.PI, castShadow: false });
    // Pressure needle (oscillates subtly in animate!)
    const gaugeNeedle = addPart(gaugeGroup, box(0.012, 0.054, 0.012), mats.shellRed, {
      y: 0.015,
      z: 0.028,
      rz: -0.5,
      castShadow: false,
    });
    // Side brass shutoff valve wheel
    addPart(g, torus(0.062, 0.013, 6, 12), mats.shellRed, { x: 0.26, y: 0.04, z: -0.04, ry: Math.PI / 2 });
    addPart(g, cyl(0.018, 0.018, 0.08, 8), mats.brass, { x: 0.22, y: 0.04, z: -0.04, rz: Math.PI / 2 });
    g.add(gaugeGroup);

    // Industrial matte-gunmetal frame, cradle plate & twin ergonomic handles
    addPart(g, box(0.32, 0.16, 0.72), mats.matteGunmetal, { y: 0.01, z: 0.18 });
    addPart(g, box(0.12, 0.32, 0.15), mats.gripRubber, { y: -0.21, z: 0.38, rx: 0.20 });
    addPart(g, box(0.11, 0.25, 0.13), mats.gripRubber, { y: -0.19, z: -0.14, rx: -0.14 });
    // Flexible rubber fuel hose looping under receiver
    addPart(g, torus(0.14, 0.026, 6, 14), mats.gripRubber, { y: -0.08, z: 0.12, ry: Math.PI / 2 });

    // Perforated brushed-steel heat-shield barrel jacket
    addPart(g, cyl(0.072, 0.082, 0.56, 10), mats.matteGunmetal, {
      y: 0.01,
      z: -0.38,
      rx: Math.PI / 2,
    });
    const shieldRingGeo = torus(0.095, 0.014, 6, 12);
    for (let i = 0; i < 3; i++) {
      addPart(g, shieldRingGeo, mats.brushedSteel, { y: 0.01, z: -0.28 - i * 0.13 });
    }

    // LATHED WIDE FLARED TRUMPET FLAME NOZZLE w/ rolled rim & molten core
    const nozzleGeo = latheZ(
      'flame_nozzle',
      [
        [0.072, 0.0],
        [0.088, 0.04],
        [0.105, 0.14],
        [0.165, 0.26],
        [0.195, 0.31],
        [0.182, 0.33],
        [0.135, 0.27],
      ],
      14
    );
    addPart(g, nozzleGeo, mats.matteGunmetal, { y: 0.01, z: -0.62 });
    addPart(g, cyl(0.12, 0.065, 0.12, 10), mats.flameCore, {
      y: 0.01,
      z: -0.88,
      rx: Math.PI / 2,
      castShadow: false,
    });

    // Lower copper pilot igniter pipe & flickering flame cone
    addPart(g, cyl(0.016, 0.016, 0.32, 6), mats.copper, { y: -0.15, z: -0.78, rx: Math.PI / 2 });
    addPart(g, box(0.032, 0.09, 0.032), mats.brushedSteel, { y: -0.11, z: -0.94 });
    const pilotFlame = addPart(g, cone(0.058, 0.18, 8), mats.flameCore, {
      y: -0.02,
      z: -0.96,
      castShadow: false,
    });

    g.userData = {
      weaponId: 'flamethrower',
      pilotFlame,
      gaugeNeedle,
      animate(dt, t = 0) {
        const flicker = 0.85 + Math.sin(t * 24) * 0.18 + Math.cos(t * 37) * 0.10;
        pilotFlame.scale.set(0.95, Math.max(0.58, flicker), 0.95);
        gaugeNeedle.rotation.z = -0.55 + Math.sin(t * 9) * 0.18;
      },
    };
    mergeStaticChildren(g, 'flamethrower');
    return g;
  }

  function buildPlasmaLaser() {
    const g = new THREE.Group();
    g.name = 'weapon_plasma_laser';

    // Sculpted angular DARK CARBON SHROUD body (#191D26) + matte gunmetal side armor
    const bodyGeo = extrudeX(
      'plasma_body',
      [
        [-0.18, -0.08],
        [0.48, -0.08],
        [0.54, 0.08],
        [0.44, 0.24],
        [-0.14, 0.24],
        [-0.24, 0.14],
      ],
      0.24,
      0.018
    );
    addPart(g, bodyGeo, mats.darkCarbon);
    // Brushed-steel cheek plates & dorsal cooling heatsink fins
    addPart(g, box(0.275, 0.12, 0.44), mats.matteGunmetal, { y: 0.08, z: 0.18 });
    const finGeo = box(0.21, 0.045, 0.032);
    for (let i = 0; i < 4; i++) {
      addPart(g, finGeo, mats.brushedSteel, { y: 0.255, z: 0.02 + i * 0.085 });
    }

    // Angular rear stock, power battery cell & ergonomic grip
    addPart(g, box(0.16, 0.22, 0.34), mats.darkCarbon, { y: 0.01, z: 0.68 });
    addPart(g, box(0.17, 0.24, 0.05), mats.gripRubber, { y: 0.01, z: 0.86 });
    addPart(g, box(0.12, 0.34, 0.16), mats.gripRubber, { y: -0.22, z: 0.34, rx: 0.25 });
    // Recessed glowing cyan power cell window
    addPart(g, box(0.285, 0.075, 0.22), mats.cyanAccent, {
      y: 0.08,
      z: 0.22,
      castShadow: false,
    });

    // DARK CARBON OUTER RAIL SHROUD + GLOWING RECESSED MAGNETIC RAILS
    const shroudArmGeo = box(0.14, 0.075, 0.96);
    const innerSteelGeo = box(0.085, 0.036, 0.92);
    const recessedGlowGeo = box(0.052, 0.024, 0.90);

    // Upper armored shroud + recessed glowing cyan underside rail
    addPart(g, shroudArmGeo, mats.darkCarbon, { y: 0.175, z: -0.40 });
    addPart(g, innerSteelGeo, mats.brushedSteel, { y: 0.132, z: -0.40 });
    addPart(g, recessedGlowGeo, mats.cyanAccent, { y: 0.112, z: -0.40, castShadow: false });

    // Lower armored shroud + recessed glowing cyan upperside rail
    addPart(g, shroudArmGeo, mats.darkCarbon, { y: -0.095, z: -0.40 });
    addPart(g, innerSteelGeo, mats.brushedSteel, { y: -0.052, z: -0.40 });
    addPart(g, recessedGlowGeo, mats.cyanAccent, { y: -0.032, z: -0.40, castShadow: false });

    // Angled nose forks at muzzle tips
    addPart(g, box(0.15, 0.055, 0.14), mats.matteGunmetal, { y: 0.18, z: -0.88, rx: 0.14 });
    addPart(g, box(0.15, 0.055, 0.14), mats.matteGunmetal, { y: -0.10, z: -0.88, rx: -0.14 });

    // Central focused glowing cyan plasma beam core running cleanly inside the recessed channel
    const plasmaCore = addPart(g, cyl(0.034, 0.034, 0.88, 10), mats.cyanAccent, {
      y: 0.04,
      z: -0.40,
      rx: Math.PI / 2,
      castShadow: false,
    });

    // 3 Framed Magenta Magnetic Accelerator Coils (gunmetal outer clamp + glowing inner ring)
    const rings = [];
    const ringGeo = torus(0.132, 0.020, 8, 18);
    const yokeGeo = box(0.28, 0.055, 0.045);
    const ringZs = [-0.24, -0.50, -0.76];
    for (let i = 0; i < ringZs.length; i++) {
      addPart(g, yokeGeo, mats.matteGunmetal, { y: 0.04, z: ringZs[i] });
      const ring = addPart(g, ringGeo, mats.magentaAccent, {
        y: 0.04,
        z: ringZs[i],
        castShadow: false,
      });
      rings.push(ring);
    }

    // Compact holographic railgun sight
    addPart(g, box(0.10, 0.09, 0.22), mats.matteGunmetal, { y: 0.29, z: -0.18 });
    addPart(g, cyl(0.032, 0.032, 0.04, 8), mats.limeOptic, {
      y: 0.29,
      z: -0.29,
      rx: Math.PI / 2,
      castShadow: false,
    });

    g.userData = {
      weaponId: 'plasma_laser',
      plasmaCore,
      rings,
      animate(dt, t = 0) {
        const corePulse = 0.90 + Math.sin(t * 10) * 0.14;
        plasmaCore.scale.set(corePulse, 1, corePulse);
        for (let i = 0; i < rings.length; i++) {
          const rs = 0.94 + Math.sin(t * 8 - i * 1.1) * 0.08;
          rings[i].scale.set(rs, rs, 1);
        }
      },
    };
    mergeStaticChildren(g, 'plasma_laser');
    return g;
  }

  function buildRocketLauncher() {
    const g = new THREE.Group();
    g.name = 'weapon_rocket_launcher';

    // Twin heavy military olive-drab parallel launch tubes w/ reinforcement ribs
    const tubeGeo = cyl(0.132, 0.132, 1.14, 12);
    const ribGeo = torus(0.136, 0.014, 6, 14);
    const tubeXs = [-0.148, 0.148];
    for (let i = 0; i < tubeXs.length; i++) {
      const tx = tubeXs[i];
      addPart(g, tubeGeo, mats.oliveDrab, { x: tx, y: 0.08, z: 0.0, rx: Math.PI / 2 });
      addPart(g, ribGeo, mats.matteGunmetal, { x: tx, y: 0.08, z: -0.44 });
      addPart(g, ribGeo, mats.matteGunmetal, { x: tx, y: 0.08, z: 0.04 });
      addPart(g, ribGeo, mats.matteGunmetal, { x: tx, y: 0.08, z: 0.44 });
    }

    // LATHED FLARED REAR EXHAUST VENTURI CONES & FRONT SATIN-GOLD MUZZLE COLLARS
    // Inner surface decreases y (inward-facing hollow bell); outer surface increases y (outward-facing!)
    const exhaustBellGeo = latheZ(
      'rocket_exhaust',
      [
        [0.102, -0.06],
        [0.112, -0.20],
        [0.172, -0.31],
        [0.192, -0.30],
        [0.168, -0.25],
        [0.118, -0.14],
        [0.138, -0.08],
        [0.128, -0.02],
      ],
      14
    );
    const muzzleCollarGeo = latheZ(
      'rocket_muzzle',
      [
        [0.132, 0.0],
        [0.158, 0.05],
        [0.172, 0.14],
        [0.158, 0.16],
        [0.124, 0.12],
        [0.120, 0.02],
      ],
      14
    );
    for (let i = 0; i < tubeXs.length; i++) {
      const tx = tubeXs[i];
      addPart(g, muzzleCollarGeo, mats.satinGold, { x: tx, y: 0.08, z: -0.55 });
      addPart(g, exhaustBellGeo, mats.matteGunmetal, { x: tx, y: 0.08, z: 0.54 });
      // Satin gold rim ring on exhaust bell
      addPart(g, torus(0.184, 0.015, 6, 16), mats.darkGold, { x: tx, y: 0.08, z: 0.84 });
    }

    // Twin satin-gold binding clamps w/ brushed-steel bolts
    const strapGeo = box(0.58, 0.15, 0.12);
    const boltGeo = cyl(0.022, 0.022, 0.18, 6);
    addPart(g, strapGeo, mats.satinGold, { y: 0.08, z: -0.24 });
    addPart(g, strapGeo, mats.satinGold, { y: 0.08, z: 0.28 });
    addPart(g, boltGeo, mats.brushedSteel, { y: 0.08, z: -0.24 });
    addPart(g, boltGeo, mats.brushedSteel, { y: 0.08, z: 0.28 });

    // Twin sculpted ogive crimson warheads peeking menacingly from the launch tubes (inc y => outward normals!)
    const warheadGeo = latheZ(
      'rocket_warhead',
      [
        [0.092, -0.08],
        [0.098, 0.0],
        [0.086, 0.11],
        [0.048, 0.22],
        [0.0, 0.30],
      ],
      12
    );
    const fuseTipGeo = cone(0.036, 0.075, 8);
    const leftHead = addPart(g, warheadGeo, mats.warheadCrimson, { x: -0.148, y: 0.08, z: -0.58 });
    const rightHead = addPart(g, warheadGeo, mats.warheadCrimson, { x: 0.148, y: 0.08, z: -0.58 });
    addPart(g, fuseTipGeo, mats.satinGold, { x: -0.148, y: 0.08, z: -0.90, rx: -Math.PI / 2 });
    addPart(g, fuseTipGeo, mats.satinGold, { x: 0.148, y: 0.08, z: -0.90, rx: -Math.PI / 2 });

    // DETAILED SIDE OPTICAL TARGETING SIGHT ASSEMBLY
    addPart(g, box(0.14, 0.055, 0.14), mats.matteGunmetal, { x: 0.28, y: 0.14, z: -0.16 });
    addPart(g, cyl(0.068, 0.062, 0.36, 10), mats.matteGunmetal, {
      x: 0.37,
      y: 0.18,
      z: -0.16,
      rx: Math.PI / 2,
    });
    addPart(g, cyl(0.080, 0.072, 0.10, 10), mats.brushedSteel, {
      x: 0.37,
      y: 0.18,
      z: -0.34,
      rx: Math.PI / 2,
    });
    // Recessed dark glass + glowing cyan target reticle + rear rubber eyecup
    addPart(g, circle(0.062, 12), mats.opticGlass, { x: 0.37, y: 0.18, z: -0.392, ry: Math.PI });
    addPart(g, torus(0.042, 0.008, 6, 14), mats.cyanAccent, {
      x: 0.37,
      y: 0.18,
      z: -0.395,
      castShadow: false,
    });
    addPart(g, cyl(0.052, 0.064, 0.09, 10), mats.gripRubber, {
      x: 0.37,
      y: 0.18,
      z: 0.05,
      rx: Math.PI / 2,
    });
    // Top laser rangefinder box on sight
    addPart(g, box(0.07, 0.055, 0.18), mats.darkCarbon, { x: 0.37, y: 0.26, z: -0.18 });
    addPart(g, cyl(0.018, 0.018, 0.03, 8), mats.limeOptic, {
      x: 0.37,
      y: 0.26,
      z: -0.28,
      rx: Math.PI / 2,
      castShadow: false,
    });

    // Under-mounted firing box, padded shoulder rest & dual ergonomic grips
    addPart(g, box(0.16, 0.09, 0.56), mats.matteGunmetal, { y: -0.06, z: 0.04 });
    addPart(g, box(0.12, 0.26, 0.14), mats.gripRubber, { y: -0.21, z: -0.18, rx: -0.14 });
    addPart(g, box(0.12, 0.28, 0.14), mats.gripRubber, { y: -0.22, z: 0.16, rx: 0.18 });
    // Curved shoulder saddle pad
    addPart(g, box(0.18, 0.07, 0.28), mats.gripRubber, { y: -0.08, z: 0.42 });

    g.userData = {
      weaponId: 'rocket_launcher',
      warheads: [leftHead, rightHead],
      animate(dt, t = 0) {
        const pulse = 1 + Math.sin(t * 5) * 0.035;
        leftHead.scale.set(pulse, 1, pulse);
        rightHead.scale.set(pulse, 1, pulse);
      },
    };
    mergeStaticChildren(g, 'rocket_launcher');
    return g;
  }

  function createPickupMesh(weaponId) {
    switch (weaponId) {
      case 'smg':
        return buildSmg();
      case 'shotgun':
        return buildShotgun();
      case 'gold_minigun':
        return buildGoldMinigun();
      case 'flamethrower':
        return buildFlamethrower();
      case 'plasma_laser':
        return buildPlasmaLaser();
      case 'rocket_launcher':
        return buildRocketLauncher();
      case 'pistol':
      default:
        return buildPistol();
    }
  }

  // ---------------------------------------------------------------------------
  // 2 Detailed 3D Companion Models: 'mini_tank' & 'battle_drone' (facing -Z)
  // ---------------------------------------------------------------------------

  function buildMiniTank() {
    const g = new THREE.Group();
    g.name = 'companion_mini_tank';

    // 1) CRAWLER TRACKS + VISIBLE ROAD WHEELS + ARMORED SIDE TRACK GUARDS (flush on y = 0)
    const trackUpperGeo = box(0.28, 0.08, 1.30);
    const trackLowerGeo = box(0.28, 0.06, 1.18);
    const trackEndGeo = cyl(0.165, 0.165, 0.28, 10);
    const roadWheelGeo = cyl(0.105, 0.105, 0.30, 10);
    const hubCapGeo = cyl(0.052, 0.052, 0.315, 8);
    const guardTopGeo = box(0.35, 0.055, 1.48);
    const guardSkirtGeo = box(0.06, 0.16, 1.34);

    const trackXs = [-0.50, 0.50];
    for (let s = 0; s < trackXs.length; s++) {
      const tx = trackXs[s];
      const sign = tx < 0 ? -1 : 1;

      // Rubber track top/bottom runs & front/rear drive sprockets
      addPart(g, trackUpperGeo, mats.gripRubber, { x: tx, y: 0.31, z: 0.0 });
      addPart(g, trackLowerGeo, mats.gripRubber, { x: tx, y: 0.03, z: 0.0 });
      addPart(g, trackEndGeo, mats.gripRubber, { x: tx, y: 0.175, z: -0.60, rz: Math.PI / 2 });
      addPart(g, trackEndGeo, mats.gripRubber, { x: tx, y: 0.175, z: 0.60, rz: Math.PI / 2 });

      // 5 clearly visible road wheels + brushed steel hubs beneath cut-away skirts
      for (let i = 0; i < 5; i++) {
        const wz = -0.52 + i * 0.26;
        addPart(g, roadWheelGeo, mats.matteGunmetal, { x: tx, y: 0.135, z: wz, rz: Math.PI / 2 });
        addPart(g, hubCapGeo, mats.brushedSteel, { x: tx, y: 0.135, z: wz, rz: Math.PI / 2 });
      }

      // Armored side track guard fender + upper skirt plate (cut high so road wheels show clearly!)
      addPart(g, guardTopGeo, mats.tankSteelPlate, { x: tx + sign * 0.015, y: 0.38, z: 0.0 });
      addPart(g, guardSkirtGeo, mats.tankCobaltDark, { x: tx + sign * 0.165, y: 0.31, z: 0.0 });
      // Sloped front & rear mudguard flaps
      addPart(g, box(0.35, 0.05, 0.18), mats.tankSteelPlate, {
        x: tx + sign * 0.015,
        y: 0.32,
        z: -0.77,
        rx: 0.55,
      });
      addPart(g, box(0.35, 0.05, 0.16), mats.tankSteelPlate, {
        x: tx + sign * 0.015,
        y: 0.33,
        z: 0.76,
        rx: -0.48,
      });
    }

    // 2) SLOPED ARMORED COBALT HULL (extruded angled tank chassis!)
    const hullGeo = extrudeX(
      'tank_hull',
      [
        [-0.72, 0.26], // front lower nose
        [-0.56, 0.16], // belly front
        [0.62, 0.16],  // belly rear
        [0.70, 0.34],  // rear deck lip
        [0.64, 0.55],  // upper rear engine deck
        [-0.44, 0.55], // upper glacis top edge
      ],
      0.86,
      0.024
    );
    addPart(g, hullGeo, mats.tankCobalt);

    // Extra sloped glacis reactive armor plate + front tow hooks
    addPart(g, box(0.68, 0.05, 0.32), mats.tankCobaltDark, {
      y: 0.42,
      z: -0.58,
      rx: 0.78,
    });
    addPart(g, box(0.08, 0.06, 0.10), mats.brushedSteel, { x: -0.26, y: 0.27, z: -0.74 });
    addPart(g, box(0.08, 0.06, 0.10), mats.brushedSteel, { x: 0.26, y: 0.27, z: -0.74 });

    // Armored dual headlights w/ crisp cyan lenses
    const headlampHousing = box(0.14, 0.085, 0.09);
    const headlampLens = box(0.10, 0.05, 0.025);
    addPart(g, headlampHousing, mats.matteGunmetal, { x: -0.32, y: 0.45, z: -0.62 });
    addPart(g, headlampHousing, mats.matteGunmetal, { x: 0.32, y: 0.45, z: -0.62 });
    addPart(g, headlampLens, mats.cyanAccent, { x: -0.32, y: 0.45, z: -0.67, castShadow: false });
    addPart(g, headlampLens, mats.cyanAccent, { x: 0.32, y: 0.45, z: -0.67, castShadow: false });

    // Rear engine deck cooling louver grille + twin armored steel exhaust mufflers
    const louverGeo = box(0.56, 0.028, 0.055);
    for (let i = 0; i < 3; i++) {
      addPart(g, louverGeo, mats.darkCarbon, { y: 0.565, z: 0.36 + i * 0.095 });
    }
    const mufflerGeo = cyl(0.052, 0.058, 0.26, 8);
    addPart(g, mufflerGeo, mats.matteGunmetal, { x: -0.24, y: 0.48, z: 0.72, rx: -0.42 });
    addPart(g, mufflerGeo, mats.matteGunmetal, { x: 0.24, y: 0.48, z: 0.72, rx: -0.42 });
    addPart(g, cyl(0.036, 0.036, 0.06, 8), mats.brushedSteel, {
      x: -0.24,
      y: 0.58,
      z: 0.77,
      rx: -0.42,
    });
    addPart(g, cyl(0.036, 0.036, 0.06, 8), mats.brushedSteel, {
      x: 0.24,
      y: 0.58,
      z: 0.77,
      rx: -0.42,
    });

    // 3) DETAILED ROTATING ARMORED TURRET (commander hatch, coax barrel & lathed cannon!)
    const turret = new THREE.Group();
    turret.name = 'turret';
    turret.position.set(0, 0.57, -0.02);

    // Chamfered faceted armored turret hull (8-sided sloped dome + rear bustle rack)
    addPart(turret, cyl(0.31, 0.43, 0.27, 8), mats.tankCobalt, { y: 0.135, ry: Math.PI / 8 });
    // Sloped turret cheek armor plates
    addPart(turret, box(0.20, 0.20, 0.36), mats.tankCobaltDark, {
      x: -0.34,
      y: 0.12,
      z: -0.04,
      ry: 0.28,
      rz: -0.18,
    });
    addPart(turret, box(0.20, 0.20, 0.36), mats.tankCobaltDark, {
      x: 0.34,
      y: 0.12,
      z: -0.04,
      ry: -0.28,
      rz: 0.18,
    });
    // Rear turret bustle storage rack
    addPart(turret, box(0.52, 0.18, 0.22), mats.tankSteelPlate, { y: 0.15, z: 0.38 });
    // Side triple smoke-grenade launchers
    const smokeGeo = cyl(0.026, 0.026, 0.13, 6);
    for (let i = -1; i <= 1; i++) {
      addPart(turret, smokeGeo, mats.matteGunmetal, {
        x: -0.42,
        y: 0.18,
        z: -0.12 + i * 0.06,
        rx: 0.75,
        rz: 0.35,
      });
    }

    // Commander cupola + hinged circular hatch + periscope optic block
    addPart(turret, cyl(0.145, 0.165, 0.08, 10), mats.tankCobaltDark, { x: -0.10, y: 0.30, z: 0.06 });
    // Slightly propped armored commander hatch lid
    addPart(turret, cyl(0.135, 0.135, 0.032, 10), mats.tankSteelPlate, {
      x: -0.10,
      y: 0.355,
      z: 0.08,
      rx: -0.22,
    });
    addPart(turret, box(0.09, 0.055, 0.08), mats.matteGunmetal, { x: 0.14, y: 0.295, z: -0.08 });
    addPart(turret, box(0.07, 0.03, 0.02), mats.cyanAccent, {
      x: 0.14,
      y: 0.295,
      z: -0.125,
      castShadow: false,
    });

    // Armored gun mantlet + glowing front rangefinder visor
    addPart(turret, box(0.36, 0.19, 0.18), mats.tankSteelPlate, { y: 0.13, z: -0.36 });
    addPart(turret, box(0.16, 0.045, 0.03), mats.cyanAccent, {
      x: -0.10,
      y: 0.235,
      z: -0.36,
      castShadow: false,
    });

    // Main LATHED tank cannon barrel (tapered steel + fume extractor bulge + slotted muzzle brake)
    const cannonGeo = latheZ(
      'tank_cannon',
      [
        [0.095, 0.0],
        [0.082, 0.18],
        [0.104, 0.24], // fume extractor rear shoulder
        [0.104, 0.42], // fume extractor front shoulder
        [0.072, 0.46],
        [0.066, 0.72],
        [0.096, 0.75], // muzzle brake flare
        [0.096, 0.88],
        [0.056, 0.88],
      ],
      12
    );
    const barrel = addPart(turret, cannonGeo, mats.brushedSteel, { y: 0.135, z: -0.40 });
    addPart(turret, torus(0.096, 0.015, 6, 12), mats.cyanAccent, {
      y: 0.135,
      z: -1.21,
      castShadow: false,
    });

    // COAXIAL MACHINE GUN BARREL mounted beside the main cannon in the mantlet!
    const coaxBarrel = addPart(turret, cyl(0.024, 0.028, 0.46, 8), mats.matteGunmetal, {
      x: 0.145,
      y: 0.135,
      z: -0.62,
      rx: Math.PI / 2,
    });
    addPart(turret, cyl(0.032, 0.032, 0.06, 8), mats.polishedSteel, {
      x: 0.145,
      y: 0.135,
      z: -0.84,
      rx: Math.PI / 2,
    });

    // Rear whip antenna with restrained cyan beacon orb
    addPart(turret, cyl(0.012, 0.016, 0.46, 6), mats.brushedSteel, {
      x: 0.21,
      y: 0.42,
      z: 0.26,
      rx: -0.14,
      castShadow: false,
    });
    addPart(turret, sphere(0.036, 8, 6), mats.cyanAccent, {
      x: 0.21,
      y: 0.65,
      z: 0.30,
      castShadow: false,
    });

    g.add(turret);

    g.userData = {
      companionType: 'mini_tank',
      turret,
      barrel,
      coaxBarrel,
      animate(dt, t = 0) {
        turret.rotation.y = Math.sin(t * 2.1) * 0.26;
      },
    };
    mergeStaticChildren(turret, 'mini_tank_turret');
    mergeStaticChildren(g, 'mini_tank_hull');
    return g;
  }

  function buildBattleDrone() {
    const g = new THREE.Group();
    g.name = 'companion_battle_drone';

    const body = new THREE.Group();
    g.add(body);

    // 1) ARMORED HEXAGONAL STEALTH CHASSIS
    addPart(body, cyl(0.36, 0.40, 0.18, 6), mats.droneArmor, { y: 0.02, ry: Math.PI / 6 });
    // Beveled cobalt upper armored carapace + cooling vents
    addPart(body, cyl(0.24, 0.33, 0.10, 6), mats.dronePlateBlue, { y: 0.15, ry: Math.PI / 6 });
    addPart(body, box(0.24, 0.03, 0.22), mats.matteGunmetal, { y: 0.21, z: 0.05 });
    // Rear tail stabilizer fin + battery pack
    addPart(body, box(0.22, 0.10, 0.24), mats.matteGunmetal, { y: 0.04, z: 0.36 });
    addPart(body, box(0.04, 0.14, 0.18), mats.dronePlateBlue, { y: 0.13, z: 0.40, rx: -0.25 });

    // 2) PROMINENT ARMORED OPTIC SENSOR EYE (front nose gimbal!)
    const opticGroup = new THREE.Group();
    opticGroup.position.set(0, 0.01, -0.35);
    addPart(opticGroup, box(0.26, 0.15, 0.14), mats.matteGunmetal);
    addPart(opticGroup, cyl(0.068, 0.074, 0.06, 12), mats.brushedSteel, {
      z: -0.06,
      rx: Math.PI / 2,
    });
    addPart(opticGroup, sphere(0.058, 12, 8), mats.opticGlass, { z: -0.08 });
    const opticIris = addPart(opticGroup, torus(0.042, 0.011, 6, 16), mats.cyanAccent, {
      z: -0.125,
      castShadow: false,
    });
    addPart(opticGroup, sphere(0.018, 8, 6), mats.magentaAccent, {
      z: -0.132,
      castShadow: false,
    });
    body.add(opticGroup);

    // Restrained underside stabilizer core ring
    const coreRing = addPart(body, torus(0.17, 0.022, 8, 18), mats.magentaAccent, {
      y: -0.09,
      rx: Math.PI / 2,
      castShadow: false,
    });

    // 3) 4 SHROUDED ROTOR DUCTS (Quad-rotor X-frame: FL, FR, RL, RR — solid thick-walled shrouds!)
    const rotors = [];
    const ductOuterGeo = latheY(
      'drone_duct',
      [
        [0.195, 0.055],  // inner top lip (decreasing y => inward-facing duct bore!)
        [0.198, -0.055], // inner bottom lip
        [0.232, -0.055], // outer bottom flare (increasing y => outward-facing shroud!)
        [0.228, 0.035],
        [0.214, 0.055],  // beveled top outer edge
        [0.195, 0.055],
      ],
      16
    );
    const ductRimGeo = torus(0.212, 0.016, 6, 16);
    const ductAccentGeo = torus(0.231, 0.009, 6, 16);
    const bladeGeo1 = box(0.35, 0.014, 0.046);
    const bladeGeo2 = box(0.046, 0.014, 0.35);
    const hubGeo = cyl(0.040, 0.042, 0.07, 8);
    const blurGeo = circle(0.192, 14);
    const thrusterGeo = circle(0.11, 12);
    const armGeo = box(0.56, 0.055, 0.075);

    const ductCoords = [
      { x: -0.47, z: -0.34, armAngle: -0.62 }, // Front-Left
      { x: 0.47, z: -0.34, armAngle: 0.62 },   // Front-Right
      { x: -0.47, z: 0.34, armAngle: 0.62 },   // Rear-Left
      { x: 0.47, z: 0.34, armAngle: -0.62 },   // Rear-Right
    ];

    for (let i = 0; i < ductCoords.length; i++) {
      const { x: dx, z: dz, armAngle } = ductCoords[i];

      // Angled structural rotor strut connecting hex chassis to duct
      addPart(body, armGeo, mats.matteGunmetal, {
        x: dx * 0.52,
        y: 0.05,
        z: dz * 0.52,
        ry: armAngle,
      });

      // Armored thick-walled shrouded rotor duct + beveled top rim + subtle cyan nav ring
      addPart(body, ductOuterGeo, mats.matteGunmetal, { x: dx, y: 0.06, z: dz });
      addPart(body, ductRimGeo, mats.brushedSteel, { x: dx, y: 0.115, z: dz, rx: Math.PI / 2 });
      addPart(body, ductAccentGeo, mats.cyanAccent, {
        x: dx,
        y: 0.06,
        z: dz,
        rx: Math.PI / 2,
        castShadow: false,
      });
      // Translucent rotor blur disc + subtle downward magenta thruster wash
      addPart(body, blurGeo, mats.rotorBlur, {
        x: dx,
        y: 0.07,
        z: dz,
        rx: -Math.PI / 2,
        castShadow: false,
      });
      addPart(body, thrusterGeo, mats.magentaBlur, {
        x: dx,
        y: 0.0,
        z: dz,
        rx: Math.PI / 2,
        castShadow: false,
      });

      // Spinning crossed propeller blades
      const rotor = new THREE.Group();
      rotor.position.set(dx, 0.085, dz);
      addPart(rotor, bladeGeo1, mats.polishedSteel, { castShadow: false });
      addPart(rotor, bladeGeo2, mats.polishedSteel, { castShadow: false });
      addPart(rotor, hubGeo, mats.matteGunmetal, { castShadow: false });
      mergeStaticChildren(rotor, 'drone_rotor');
      body.add(rotor);
      rotors.push(rotor);
    }

    // 4) TWIN ARMORED SIDE WEAPON PODS (underslung flank pods w/ twin plasma blasters!)
    const podBodyGeo = box(0.14, 0.13, 0.44);
    const podStripeGeo = box(0.148, 0.032, 0.28);
    const gunGeo = cyl(0.030, 0.036, 0.34, 8);
    const tipGeo = cyl(0.038, 0.038, 0.06, 8);

    const podXs = [-0.30, 0.30];
    for (let i = 0; i < podXs.length; i++) {
      const px = podXs[i];
      // Pylon mount bracket
      addPart(body, box(0.06, 0.10, 0.16), mats.brushedSteel, { x: px * 0.85, y: -0.05, z: -0.02 });
      // Armored side weapon pod housing
      addPart(body, podBodyGeo, mats.droneArmor, { x: px, y: -0.11, z: -0.04 });
      addPart(body, podStripeGeo, mats.dronePlateBlue, { x: px, y: -0.11, z: -0.02 });
      // Forward micro-blaster barrel + magenta accelerator muzzle
      addPart(body, gunGeo, mats.brushedSteel, { x: px, y: -0.11, z: -0.36, rx: Math.PI / 2 });
      addPart(body, tipGeo, mats.magentaAccent, {
        x: px,
        y: -0.11,
        z: -0.53,
        rx: Math.PI / 2,
        castShadow: false,
      });
    }

    g.userData = {
      companionType: 'battle_drone',
      body,
      rotors,
      coreRing,
      opticIris,
      animate(dt, t = 0) {
        for (let i = 0; i < rotors.length; i++) {
          rotors[i].rotation.y += dt * 28 * (i % 2 === 0 ? 1 : -1);
        }
        body.position.y = Math.sin(t * 5.2) * 0.075;
        body.rotation.z = Math.sin(t * 2.6) * 0.065;
        const pulse = 0.94 + Math.sin(t * 8) * 0.08;
        coreRing.scale.set(pulse, pulse, 1);
        opticIris.scale.set(pulse, pulse, 1);
      },
    };
    body.userData = { coreRing };
    mergeStaticChildren(body, 'battle_drone_body');
    return g;
  }

  function createCompanionMesh(type) {
    if (type === 'mini_tank' || (typeof type === 'string' && type.includes('tank'))) {
      return buildMiniTank();
    }
    return buildBattleDrone();
  }

  // ---------------------------------------------------------------------------
  // Firing Cooldowns, Smart Bullet Capping (>25 Squad), & Companion Volleys
  // ---------------------------------------------------------------------------

  function getFiringPattern(unitPositions, dt) {
    const safeDt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);
    const descriptors = [];

    // Do not fire when squad is eliminated or empty
    if (state && typeof state.squadCount === 'number' && state.squadCount <= 0) {
      return descriptors;
    }
    const positions = Array.isArray(unitPositions) ? unitPositions : [];
    if (positions.length === 0) {
      return descriptors;
    }

    const weapon = getCurrentWeapon();
    if (lastWeaponId !== weapon.id) {
      lastWeaponId = weapon.id;
      // Fire nearly immediately on upgrading weapons for instant dopamine punch
      fireCooldown = Math.min(fireCooldown, 0.035);
    }

    const frenzyCfg = config?.MEME_BUFFS?.frenzy_x3 || DEFAULT_BUFFS.frenzy_x3;
    const isFrenzy = (state?.frenzyTimer || 0) > 0;
    const frenzyRateMult = isFrenzy ? (frenzyCfg.fireRateMult || 2.2) : 1.0;
    const frenzyDmgMult = isFrenzy ? (frenzyCfg.damageMult || 1.35) : 1.0;

    const fireRateMult = Math.max(0.2, Number.isFinite(state?.fireRateMult) ? state.fireRateMult : 1.0);
    const damageMult = Math.max(0.1, Number.isFinite(state?.damageMult) ? state.damageMult : 1.0) * frenzyDmgMult;

    const effectiveSquadCount = Math.max(
      positions.length,
      Number.isFinite(state?.squadCount) ? Math.floor(state.squadCount) : positions.length,
    );

    const clampX = config?.BRIDGE?.clampX ?? 4.0;

    // 1) Main Squad Firing Volley
    const effectiveFireRate = Math.max(0.4, (weapon.fireRate || 3.5) * fireRateMult * frenzyRateMult);
    const shotInterval = 1 / effectiveFireRate;
    fireCooldown -= safeDt;

    if (fireCooldown <= 0) {
      // Catch up cleanly on slow frames via damage multiplier instead of multiplying projectile count
      const shotsDue = clamp(1 + Math.floor(-fireCooldown / shotInterval), 1, 3);
      fireCooldown += shotsDue * shotInterval;
      if (fireCooldown < 0) fireCooldown = 0;

      const pellets = Math.max(1, Math.round(weapon.pellets || 1));
      const projType = weapon.projectileType || WEAPON_PROJECTILE_TYPE[weapon.id] || 'bullet';
      const baseSpeed = weapon.bulletSpeed || 72;
      const spread = weapon.spread || 0.03;
      const baseScale = weapon.bulletScale || 1.0;
      const baseRadius = (WEAPON_BASE_RADIUS[projType] || 0.22) * Math.max(0.85, baseScale);
      const projLife = WEAPON_PROJECTILE_LIFE[projType] || 2.2;

      // Dynamic visual bullet budget:
      // - Strictly capped at <= 25 when squad > 25
      // - Also rate-throttled for rapid-fire weapons (e.g. minigun/flamethrower in 2.2x Frenzy)
      //   so sustained active count stays safely under the 350-projectile pool at 60fps!
      const weaponCap = WEAPON_VOLLEY_CAP[weapon.id] || 25;
      const rateCap = Math.max(6, Math.floor(210 / Math.max(1.5, effectiveFireRate)));
      const maxVisualBullets = Math.min(25, weaponCap, rateCap);

      const rawTotalBullets = effectiveSquadCount * pellets;
      const targetVisualBullets = Math.min(rawTotalBullets, maxVisualBullets);

      // Decide how many distinct soldiers emit this volley and pellets per emitting soldier
      let emitters;
      let pelletsPerEmitter;
      if (pellets > 1 && effectiveSquadCount <= Math.floor(maxVisualBullets / pellets)) {
        emitters = Math.min(positions.length, effectiveSquadCount);
        pelletsPerEmitter = pellets;
      } else if (pellets > 1) {
        // Large squad with multi-pellet weapon (shotgun/flamethrower): spread emitters across crowd
        pelletsPerEmitter = Math.min(pellets, weapon.id === 'shotgun' ? 3 : 2);
        emitters = Math.max(1, Math.min(positions.length, Math.floor(targetVisualBullets / pelletsPerEmitter)));
      } else {
        pelletsPerEmitter = 1;
        emitters = Math.max(1, Math.min(positions.length, targetVisualBullets));
      }

      const actualEmitted = emitters * pelletsPerEmitter;
      // Full DPS conservation: scale per-bullet damage so 100 soldiers hit like 100 soldiers!
      const compressionRatio = rawTotalBullets / Math.max(1, actualEmitted);
      const perBulletDamage = (weapon.damage || 10) * damageMult * shotsDue * compressionRatio;

      // Subtle beefier visual scale when bullets represent multiple soldiers
      const compressionScaleBoost = compressionRatio > 1.15
        ? 1 + Math.min(0.28, Math.log2(compressionRatio) * 0.1)
        : 1.0;
      const finalScale = baseScale * compressionScaleBoost;

      // Rotate stride across unitPositions so muzzle flashes & streams sweep across the entire crowd
      const stride = positions.length / emitters;
      let sumX = 0;
      let sumY = 0;
      let sumZ = 0;

      for (let i = 0; i < emitters; i++) {
        const idx = (Math.floor(i * stride) + shooterCursor) % positions.length;
        const origin = extractPos(positions[idx], state?.squadX || 0);
        const ox = origin.x;
        const oy = origin.y;
        const oz = origin.z - 0.38;

        sumX += ox;
        sumY += oy;
        sumZ += oz;

        for (let p = 0; p < pelletsPerEmitter; p++) {
          let angle;
          if (pelletsPerEmitter > 1 && weapon.id === 'shotgun') {
            // Crisp shotgun fan arc across [-spread, +spread] with light organic jitter
            const frac = (p / (pelletsPerEmitter - 1)) * 2 - 1;
            angle = frac * spread + (Math.random() - 0.5) * 0.04;
          } else {
            angle = (Math.random() - 0.5) * 2 * spread;
          }

          const speedJitter = projType === 'flame' ? (0.88 + Math.random() * 0.24) : 1.0;
          const speed = baseSpeed * speedJitter;
          const vx = Math.sin(angle) * speed;
          const vz = -Math.cos(angle) * speed;

          // Extra sparkle variation for iconic weapons
          let color = weapon.color ?? 0x23f0ff;
          if (weapon.id === 'gold_minigun' && (i + p) % 3 === 0) {
            color = 0xfff08a;
          } else if (weapon.id === 'plasma_laser' && isFrenzy && (i + p) % 2 === 0) {
            color = 0x23f0ff;
          } else if (weapon.id === 'flamethrower' && (i + p) % 2 === 0) {
            color = 0xffae22;
          }

          const knockback =
            weapon.id === 'shotgun'
              ? 1.35
              : projType === 'rocket'
                ? 2.2
                : projType === 'plasma'
                  ? 0.9
                  : projType === 'flame'
                    ? 0.35
                    : 0.55;

          descriptors.push({
            x: ox + (Math.random() - 0.5) * 0.08,
            y: oy + (projType === 'flame' ? (Math.random() - 0.5) * 0.14 : 0),
            z: oz,
            vx,
            vy: 0,
            vz,
            speed,
            damage: perBulletDamage,
            radius: baseRadius,
            scale: finalScale,
            bulletScale: finalScale,
            pierce: weapon.pierce ?? 1,
            aoe: weapon.aoe ?? 0,
            knockback,
            color,
            type: projType,
            weaponId: weapon.id,
            life: projLife,
            source: 'squad',
          });
        }
      }

      shooterCursor = (shooterCursor + Math.max(1, Math.floor(stride))) % Math.max(1, positions.length);

      if (events && typeof events.emit === 'function') {
        events.emit('shoot', {
          weaponId: weapon.id,
          weapon,
          count: actualEmitted,
          x: sumX / emitters,
          y: sumY / emitters,
          z: sumZ / emitters,
          recoil: weapon.recoil || 0.08,
          color: weapon.color ?? 0x23f0ff,
          isFrenzy,
        });
      }
    }

    // 2) Mini-Tank Companion Independent Cannon Volley
    if (state?.hasTank) {
      const tankCfg = config?.MEME_BUFFS?.mini_tank || DEFAULT_BUFFS.mini_tank;
      const tankRate = (tankCfg.fireRate || 1.4) * (isFrenzy ? 1.65 : 1.0);
      const tankInterval = 1 / Math.max(0.4, tankRate);
      tankCooldown -= safeDt;

      if (tankCooldown <= 0) {
        tankCooldown = tankInterval;
        const tankPos = state?.tankPos;
        const tx = tankPos && Number.isFinite(tankPos.x)
          ? tankPos.x
          : clamp((state?.squadX || 0) - 2.0, -clampX, clampX);
        const ty = tankPos && Number.isFinite(tankPos.y) ? tankPos.y + 0.65 : 0.72;
        const tz = (tankPos && Number.isFinite(tankPos.z) ? tankPos.z : 0.2) - 1.05;
        const squadScale = 1 + Math.min(2.5, effectiveSquadCount * 0.035);
        const shellSpeed = 58;

        descriptors.push({
          x: tx,
          y: ty,
          z: tz,
          vx: 0,
          vy: 0,
          vz: -shellSpeed,
          speed: shellSpeed,
          damage: (tankCfg.damage || 45) * damageMult * squadScale,
          radius: 0.42,
          scale: 1.5,
          bulletScale: 1.5,
          pierce: 1,
          aoe: tankCfg.aoe || 2.4,
          color: tankCfg.color ?? 0x23f0ff,
          type: 'rocket',
          weaponId: 'mini_tank',
          life: 2.3,
          source: 'mini_tank',
        });
      }
    }

    // 3) Battle-Drone Companion Independent Twin-Blaster Volley
    if (state?.hasDrone) {
      const droneCfg = config?.MEME_BUFFS?.battle_drone || DEFAULT_BUFFS.battle_drone;
      const droneRate = (droneCfg.fireRate || 6.0) * (isFrenzy ? 1.7 : 1.0);
      const droneInterval = 1 / Math.max(0.5, droneRate);
      droneCooldown -= safeDt;

      if (droneCooldown <= 0) {
        droneCooldown = droneInterval;
        const dronePos = state?.dronePos;
        const dx = dronePos && Number.isFinite(dronePos.x)
          ? dronePos.x
          : clamp((state?.squadX || 0) + 1.9, -clampX, clampX);
        const dy = dronePos && Number.isFinite(dronePos.y) ? dronePos.y - 0.1 : 2.05;
        const dz = (dronePos && Number.isFinite(dronePos.z) ? dronePos.z : 0.1) - 0.55;
        const squadScale = 1 + Math.min(2.2, effectiveSquadCount * 0.025);
        const boltSpeed = 92;
        const boltDamage = (droneCfg.damage || 14) * damageMult * squadScale;

        for (let s = -1; s <= 1; s += 2) {
          descriptors.push({
            x: dx + s * 0.30,
            y: dy,
            z: dz,
            vx: (Math.random() - 0.5) * 1.2,
            vy: 0,
            vz: -boltSpeed,
            speed: boltSpeed,
            damage: boltDamage,
            radius: 0.25,
            scale: 1.05,
            bulletScale: 1.05,
            pierce: 2,
            aoe: droneCfg.aoe || 0,
            color: s < 0 ? 0x23f0ff : (droneCfg.color ?? 0xff48b9),
            type: 'plasma',
            weaponId: 'battle_drone',
            life: 1.8,
            source: 'battle_drone',
          });
        }
      }
    }

    return descriptors;
  }

  function reset() {
    fireCooldown = 0.05;
    tankCooldown = 0.35;
    droneCooldown = 0.18;
    shooterCursor = 0;
    lastWeaponId = null;
  }

  function dispose() {
    for (const geo of geoCache.values()) {
      geo.dispose();
    }
    geoCache.clear();
    for (const mat of Object.values(mats)) {
      mat.dispose();
    }
  }

  return {
    getCurrentWeapon,
    createPickupMesh,
    createCompanionMesh,
    getFiringPattern,
    reset,
    getWeaponById: resolveWeapon,
    dispose,
  };
}
