// Bridge Rush — Towering 3D Mega-Boss System (3 Archetypes, Telegraphed Lane Attacks, Rage Phase, Multi-Stage Death)
import * as THREE from '../../vendor/three.module.min.js';

const DEFAULT_BRIDGE = {
  width: 10,
  laneX: [-2.4, 2.4],
  clampX: 4.0,
  spawnZ: -105,
  despawnZ: 12,
  baseSpeed: 20.5,
};

const DEFAULT_BOSS_TYPES = {
  crimson_mech: {
    id: 'crimson_mech',
    name: 'Crimson Mech',
    ruName: 'КРАСНЫЙ МЕХ-ТИТАН',
    level: 1,
    baseHp: 6500,
    speed: 3.8,
    radius: 2.1,
    scale: 1.0,
    color: 0xd91c36,
    accentColor: 0xffaf2d,
    rageThreshold: 0.5,
    attackInterval: 2.45,
    rageAttackInterval: 1.55,
    telegraphDuration: 0.75,
    hazardDamage: 5,
    contactDamage: 30,
    coins: 80,
    score: 1000,
  },
  saw_juggernaut: {
    id: 'saw_juggernaut',
    name: 'Saw Juggernaut',
    ruName: 'ДЖАГГЕРНАУТ-ПИЛА',
    level: 2,
    baseHp: 12500,
    speed: 4.5,
    radius: 2.25,
    scale: 1.12,
    color: 0x8f1537,
    accentColor: 0xff48b9,
    rageThreshold: 0.5,
    attackInterval: 2.2,
    rageAttackInterval: 1.4,
    telegraphDuration: 0.75,
    hazardDamage: 7,
    contactDamage: 40,
    coins: 140,
    score: 1800,
  },
  cyber_dragon: {
    id: 'cyber_dragon',
    name: 'Cyber Dragon',
    ruName: 'КИБЕР-ДРАКОН',
    level: 3,
    baseHp: 21000,
    speed: 5.2,
    radius: 2.4,
    scale: 1.22,
    color: 0xb81466,
    accentColor: 0x23f0ff,
    rageThreshold: 0.5,
    attackInterval: 1.95,
    rageAttackInterval: 1.25,
    telegraphDuration: 0.75,
    hazardDamage: 9,
    contactDamage: 50,
    coins: 220,
    score: 3000,
  },
};

const ARENA_Z = -24;
const SPAWN_Z = -62;
const BREACH_Z = -2;
const DEATH_DURATION = 1.55;
const HAZARD_POOL_SIZE = 6;
const DEBRIS_COUNT = 22;
const BLAST_SPHERE_COUNT = 6;
const BLAST_RING_COUNT = 5;

const _tmpColor = new THREE.Color();
const _hitFlashColor = new THREE.Color(0xffd8b0);
const _rageCoreColorA = new THREE.Color(0xe61c48);
const _rageCoreColorB = new THREE.Color(0xffb86c);

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function enableShadows(obj, cast = true, receive = true) {
  obj.castShadow = cast;
  obj.receiveShadow = receive;
  return obj;
}

function registerFlashMat(list, mat) {
  list.push({
    mat,
    baseEmissive: mat.emissive ? mat.emissive.clone() : new THREE.Color(0x000000),
    baseEmissiveIntensity: mat.emissiveIntensity ?? 0,
  });
  return mat;
}

// ============================================================================
// HARD-SURFACE 3D SCULPTING HELPERS (Beveled Armor, Extruded Buzzsaws, Pistons)
// ============================================================================
function makeBeveledPolyGeo(points2D, depth, bevel = 0.06, bevelSegs = 2) {
  const shape = new THREE.Shape();
  shape.moveTo(points2D[0][0], points2D[0][1]);
  for (let i = 1; i < points2D.length; i++) {
    shape.lineTo(points2D[i][0], points2D[i][1]);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: bevelSegs,
    curveSegments: 8,
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  return geo;
}

function makeChamferPlateGeo(w, h, d, chamfer = 0.14, bevel = 0.045) {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const c = Math.min(chamfer, hw * 0.45, hh * 0.45);
  return makeBeveledPolyGeo(
    [
      [-hw + c, -hh],
      [hw - c, -hh],
      [hw, -hh + c],
      [hw, hh - c],
      [hw - c, hh],
      [-hw + c, hh],
      [-hw, hh - c],
      [-hw, -hh + c],
    ],
    Math.max(0.04, d - bevel * 2),
    bevel,
    1
  );
}

function makeExtrudedBuzzsawGeo(outerR, rootR, teethCount, thickness = 0.14) {
  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teethCount;
  for (let i = 0; i < teethCount; i++) {
    const a0 = i * step;
    const aTip = a0 + step * 0.64;
    const aGullet = a0 + step * 0.84;
    const x0 = Math.cos(a0) * rootR;
    const y0 = Math.sin(a0) * rootR;
    const xTip = Math.cos(aTip) * outerR;
    const yTip = Math.sin(aTip) * outerR;
    const xGul = Math.cos(aGullet) * (rootR * 0.91);
    const yGul = Math.sin(aGullet) * (rootR * 0.91);
    if (i === 0) shape.moveTo(x0, y0);
    else shape.lineTo(x0, y0);
    shape.lineTo(xTip, yTip);
    shape.lineTo(xGul, yGul);
  }
  shape.closePath();

  // Weight-relief cooling cutout holes around blade body
  const holeCount = 6;
  const holeRingR = rootR * 0.58;
  const holeR = rootR * 0.13;
  for (let i = 0; i < holeCount; i++) {
    const a = (i / holeCount) * Math.PI * 2;
    const hole = new THREE.Path();
    hole.absarc(Math.cos(a) * holeRingR, Math.sin(a) * holeRingR, holeR, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.018,
    bevelSegments: 1,
    curveSegments: 8,
  });
  geo.translate(0, 0, -thickness * 0.5);
  // Orient circular blade in YZ plane so teeth slice forward (+Z) when rotating around X!
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function makePistonAssembly(length, cylR, rodR, housingMat, chromeMat) {
  const piston = new THREE.Group();
  const housingLen = length * 0.56;
  const rodLen = length * 0.54;

  const housing = enableShadows(
    new THREE.Mesh(new THREE.CylinderGeometry(cylR, cylR * 1.06, housingLen, 10), housingMat)
  );
  housing.position.y = length * 0.22;
  piston.add(housing);

  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(cylR * 1.24, cylR * 1.24, length * 0.09, 10),
    housingMat
  );
  collar.position.y = -length * 0.04;
  piston.add(collar);

  const rod = enableShadows(
    new THREE.Mesh(new THREE.CylinderGeometry(rodR, rodR, rodLen, 8), chromeMat)
  );
  rod.position.y = -length * 0.23;
  piston.add(rod);

  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(cylR * 0.85, cylR * 0.85, cylR * 1.6, 8), housingMat);
  topCap.rotation.z = Math.PI / 2;
  topCap.position.y = length * 0.5;
  piston.add(topCap);

  const botCap = new THREE.Mesh(new THREE.CylinderGeometry(rodR * 1.35, rodR * 1.35, cylR * 1.5, 8), chromeMat);
  botCap.rotation.z = Math.PI / 2;
  botCap.position.y = -length * 0.5;
  piston.add(botCap);

  return piston;
}

function makeTriangleMembraneGeo(pts3D) {
  const geo = new THREE.BufferGeometry();
  const verts = new Float32Array(pts3D.length * 3);
  for (let i = 0; i < pts3D.length; i++) {
    verts[i * 3] = pts3D[i][0];
    verts[i * 3 + 1] = pts3D[i][1];
    verts[i * 3 + 2] = pts3D[i][2];
  }
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

// Merge static child meshes sharing the same material inside an articulated limb/torso group
// while leaving dynamic animated sub-groups (e.g. spinning cannons/saws, head, jaw, wings) untouched!
function batchGroupByMaterial(container, skipSet = null) {
  container.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(container.matrixWorld).invert();
  const relMat = new THREE.Matrix4();
  const buckets = new Map();
  const toRemove = [];

  function collect(node) {
    if (skipSet && skipSet.has(node)) return;
    if (node !== container && node.isMesh && node.geometry && !Array.isArray(node.material)) {
      const mat = node.material;
      let bucket = buckets.get(mat);
      if (!bucket) {
        bucket = { mat, geos: [], castShadow: false, receiveShadow: false };
        buckets.set(mat, bucket);
      }
      const g = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone();
      relMat.multiplyMatrices(invRoot, node.matrixWorld);
      g.applyMatrix4(relMat);
      if (!g.attributes.normal) g.computeVertexNormals();
      bucket.geos.push(g);
      if (node.castShadow) bucket.castShadow = true;
      if (node.receiveShadow) bucket.receiveShadow = true;
      toRemove.push(node);
      return;
    }
    const children = node.children;
    for (let i = 0; i < children.length; i++) {
      collect(children[i]);
    }
  }

  collect(container);

  // Only replace materials that actually have >= 2 meshes to merge
  for (const bucket of buckets.values()) {
    if (bucket.geos.length < 2) {
      for (const g of bucket.geos) g.dispose();
      continue;
    }
    let totalVerts = 0;
    for (const g of bucket.geos) totalVerts += g.attributes.position.count;
    const posArr = new Float32Array(totalVerts * 3);
    const normArr = new Float32Array(totalVerts * 3);
    let offset = 0;
    for (const g of bucket.geos) {
      const p = g.attributes.position.array;
      const n = g.attributes.normal.array;
      posArr.set(p, offset);
      normArr.set(n, offset);
      offset += p.length;
      g.dispose();
    }
    const mergedGeo = new THREE.BufferGeometry();
    mergedGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    mergedGeo.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
    const mergedMesh = new THREE.Mesh(mergedGeo, bucket.mat);
    mergedMesh.castShadow = bucket.castShadow;
    mergedMesh.receiveShadow = bucket.receiveShadow;
    container.add(mergedMesh);
  }

  // Remove original merged meshes (only for buckets with >= 2)
  const mergedMats = new Set();
  for (const bucket of buckets.values()) {
    if (bucket.geos.length >= 2) mergedMats.add(bucket.mat);
  }
  for (let i = 0; i < toRemove.length; i++) {
    const m = toRemove[i];
    if (!mergedMats.has(m.material)) continue;
    if (m.parent) m.parent.remove(m);
  }
}

function buildRageAura(accentHex) {
  const auraGroup = new THREE.Group();
  auraGroup.visible = false;

  const ringMatA = new THREE.MeshBasicMaterial({
    color: 0xe61c48,
    transparent: true,
    opacity: 0.44,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const ringMatB = new THREE.MeshBasicMaterial({
    color: accentHex,
    transparent: true,
    opacity: 0.38,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(2.58, 0.055, 8, 36), ringMatA);
  ring1.position.y = 3.2;
  ring1.rotation.x = Math.PI * 0.42;
  auraGroup.add(ring1);

  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(2.92, 0.042, 8, 36), ringMatB);
  ring2.position.y = 3.2;
  ring2.rotation.x = -Math.PI * 0.36;
  ring2.rotation.y = Math.PI * 0.25;
  auraGroup.add(ring2);

  // Orbiting rage energy shards (restrained crisp accents)
  const shardGeo = new THREE.OctahedronGeometry(0.17, 0);
  const shards = [];
  for (let i = 0; i < 6; i++) {
    const shard = new THREE.Mesh(shardGeo, i % 2 === 0 ? ringMatA : ringMatB);
    const angle = (i / 6) * Math.PI * 2;
    shard.position.set(Math.cos(angle) * 2.75, 2.4 + (i % 3) * 0.8, Math.sin(angle) * 2.75);
    auraGroup.add(shard);
    shards.push({ mesh: shard, angle, baseY: shard.position.y });
  }

  return { group: auraGroup, ring1, ring2, shards, ringMatA, ringMatB };
}

function buildGroundRing(colorHex) {
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(new THREE.RingGeometry(2.35, 2.68, 36), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.07;
  return { mesh, mat };
}

// ============================================================================
// ARCHETYPE 1: КРАСНЫЙ МЕХ-ТИТАН (Level 1)
// Heavy sloped crimson-steel (#8C1624) & dark gunmetal (#252A34) armored war mech:
// chest radiator vents, recessed guarded reactor core, sculpted battle-visor helm,
// multi-plate brushed-gold pauldrons, hydraulic piston legs w/ multi-toed stomp-feet,
// and twin spinning 4-barrel rotary cannon arms w/ ammo drums & muzzle brakes!
// ============================================================================
function buildCrimsonMech(def) {
  const root = new THREE.Group();
  const hitFlashMats = [];
  const spinParts = [];

  const primaryMat = registerFlashMat(
    hitFlashMats,
    new THREE.MeshStandardMaterial({
      color: 0x8c1624,
      roughness: 0.34,
      metalness: 0.62,
      emissive: 0x1a0307,
      emissiveIntensity: 0.16,
    })
  );
  const darkCrimsonMat = registerFlashMat(
    hitFlashMats,
    new THREE.MeshStandardMaterial({
      color: 0x5c0e18,
      roughness: 0.4,
      metalness: 0.66,
      emissive: 0x120205,
      emissiveIntensity: 0.12,
    })
  );
  const darkMat = registerFlashMat(
    hitFlashMats,
    new THREE.MeshStandardMaterial({
      color: 0x252a34,
      roughness: 0.38,
      metalness: 0.78,
      emissive: 0x05070c,
      emissiveIntensity: 0.1,
    })
  );
  const deepCavityMat = new THREE.MeshStandardMaterial({
    color: 0x12151c,
    roughness: 0.65,
    metalness: 0.55,
  });
  const chromeMat = registerFlashMat(
    hitFlashMats,
    new THREE.MeshStandardMaterial({
      color: 0x9aa4b4,
      roughness: 0.2,
      metalness: 0.9,
      emissive: 0x080a0f,
      emissiveIntensity: 0.08,
    })
  );
  const goldMat = registerFlashMat(
    hitFlashMats,
    new THREE.MeshStandardMaterial({
      color: 0xc8962e,
      roughness: 0.26,
      metalness: 0.84,
      emissive: 0x261700,
      emissiveIntensity: 0.16,
    })
  );
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x1ce0f5,
    emissive: 0x18c8e8,
    emissiveIntensity: 1.35,
    roughness: 0.18,
    metalness: 0.2,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0xff2e4c,
    emissive: 0xff2442,
    emissiveIntensity: 1.6,
    roughness: 0.14,
    metalness: 0.15,
  });

  // Shared sculpted geometries for Mech legs & arms
  const thighArmorGeo = makeBeveledPolyGeo(
    [[-0.44, 0.52], [0.44, 0.52], [0.36, -0.52], [-0.36, -0.52]],
    0.86,
    0.06,
    2
  );
  const kneeShieldGeo = makeBeveledPolyGeo(
    [[-0.44, 0.26], [0.44, 0.26], [0.5, 0.0], [0.34, -0.34], [-0.34, -0.34], [-0.5, 0.0]],
    0.34,
    0.05,
    2
  );
  const shinGreaveGeo = makeBeveledPolyGeo(
    [[-0.44, 0.52], [0.44, 0.52], [0.58, -0.52], [-0.58, -0.52]],
    1.02,
    0.07,
    2
  );
  const toeClawGeo = makeBeveledPolyGeo(
    [[-0.18, 0.2], [0.18, 0.2], [0.24, -0.14], [-0.24, -0.14]],
    0.72,
    0.04,
    1
  );

  // Hydraulic Piston Legs + Multi-Toed Mech Stomp-Feet
  const makeLeg = (side) => {
    const leg = new THREE.Group();
    leg.position.set(side * 1.12, 2.08, 0);

    // Hip gimbal drum
    const hipAxle = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.85, 12), darkMat));
    hipAxle.rotation.z = Math.PI / 2;
    hipAxle.position.set(side * -0.18, 0.06, 0);
    leg.add(hipAxle);

    const hipCap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.16, 10), goldMat);
    hipCap.rotation.z = Math.PI / 2;
    hipCap.position.set(side * 0.44, 0.06, 0);
    leg.add(hipCap);

    // Sloped armored thigh + twin hydraulic pistons
    const thigh = enableShadows(new THREE.Mesh(thighArmorGeo, darkMat));
    thigh.position.set(0, -0.46, 0.04);
    leg.add(thigh);

    const thighPlate = enableShadows(new THREE.Mesh(makeChamferPlateGeo(0.76, 0.88, 0.26, 0.12, 0.035), primaryMat));
    thighPlate.position.set(0, -0.42, 0.44);
    thighPlate.rotation.x = -0.1;
    leg.add(thighPlate);

    const outerPiston = makePistonAssembly(0.96, 0.11, 0.062, darkMat, chromeMat);
    outerPiston.position.set(side * 0.46, -0.5, -0.14);
    outerPiston.rotation.x = 0.12;
    leg.add(outerPiston);

    const rearPiston = makePistonAssembly(1.02, 0.12, 0.068, darkMat, chromeMat);
    rearPiston.position.set(0, -0.95, -0.52);
    rearPiston.rotation.x = -0.16;
    leg.add(rearPiston);

    // Sculpted hexagonal knee shield w/ gold chevron crest
    const kneeJoint = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.96, 10), chromeMat);
    kneeJoint.rotation.z = Math.PI / 2;
    kneeJoint.position.set(0, -1.0, 0.0);
    leg.add(kneeJoint);

    const kneeArmor = enableShadows(new THREE.Mesh(kneeShieldGeo, primaryMat));
    kneeArmor.position.set(0, -1.0, 0.46);
    kneeArmor.rotation.x = -0.12;
    leg.add(kneeArmor);

    const kneeTrim = enableShadows(new THREE.Mesh(makeChamferPlateGeo(0.58, 0.14, 0.12, 0.04, 0.02), goldMat));
    kneeTrim.position.set(0, -0.84, 0.62);
    leg.add(kneeTrim);

    // Flared sloped shin greave + twin ankle pistons
    const shin = enableShadows(new THREE.Mesh(shinGreaveGeo, primaryMat));
    shin.position.set(0, -1.48, 0.06);
    leg.add(shin);

    const shinCenter = enableShadows(new THREE.Mesh(makeChamferPlateGeo(0.34, 0.88, 0.24, 0.06, 0.03), darkCrimsonMat));
    shinCenter.position.set(0, -1.48, 0.56);
    shinCenter.rotation.x = -0.08;
    leg.add(shinCenter);

    for (const ps of [-1, 1]) {
      const anklePiston = makePistonAssembly(0.68, 0.085, 0.05, darkMat, chromeMat);
      anklePiston.position.set(ps * 0.46, -1.62, -0.25);
      anklePiston.rotation.x = 0.24;
      leg.add(anklePiston);
    }

    // Heavy Multi-Toed Mech Stomp-Foot (central block + 2 splayed front claws + rear heel spur)
    const ankleBlock = enableShadows(new THREE.Mesh(makeChamferPlateGeo(1.06, 0.34, 0.96, 0.18, 0.04), darkMat));
    ankleBlock.position.set(0, -1.9, 0.02);
    leg.add(ankleBlock);

    for (const ts of [-1, 1]) {
      const frontToe = enableShadows(new THREE.Mesh(toeClawGeo, darkMat));
      frontToe.position.set(ts * 0.34, -1.92, 0.68);
      frontToe.rotation.y = ts * 0.16;
      leg.add(frontToe);

      const toeGuard = enableShadows(new THREE.Mesh(makeChamferPlateGeo(0.34, 0.14, 0.46, 0.06, 0.02), primaryMat));
      toeGuard.position.set(ts * 0.36, -1.78, 0.62);
      toeGuard.rotation.y = ts * 0.16;
      toeGuard.rotation.x = 0.18;
      leg.add(toeGuard);
    }
    const centerToe = enableShadows(new THREE.Mesh(toeClawGeo, darkCrimsonMat));
    centerToe.scale.set(0.85, 0.9, 1.05);
    centerToe.position.set(0, -1.93, 0.78);
    leg.add(centerToe);

    const heelSpur = enableShadows(new THREE.Mesh(makeChamferPlateGeo(0.62, 0.26, 0.66, 0.12, 0.03), darkMat));
    heelSpur.position.set(0, -1.93, -0.64);
    leg.add(heelSpur);

    return leg;
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  root.add(leftLeg, rightLeg);

  // Pelvis + Heavy Sloped Armored Torso
  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 2.08;
  root.add(bodyGroup);

  const pelvisCore = enableShadows(
    new THREE.Mesh(
      makeBeveledPolyGeo([[-1.15, 0.42], [1.15, 0.42], [0.85, -0.32], [-0.85, -0.32]], 1.48, 0.07, 2),
      darkMat
    )
  );
  pelvisCore.position.y = 0.18;
  bodyGroup.add(pelvisCore);

  // Beveled front armored codpiece + side hip skirt plates
  const codpiece = enableShadows(
    new THREE.Mesh(
      makeBeveledPolyGeo([[-0.42, 0.36], [0.42, 0.36], [0.28, -0.44], [-0.28, -0.44]], 0.36, 0.05, 2),
      primaryMat
    )
  );
  codpiece.position.set(0, 0.12, 0.8);
  codpiece.rotation.x = -0.14;
  bodyGroup.add(codpiece);

  for (const side of [-1, 1]) {
    const skirt = enableShadows(new THREE.Mesh(makeChamferPlateGeo(0.66, 0.64, 0.22, 0.1, 0.03), darkCrimsonMat));
    skirt.position.set(side * 1.18, 0.14, 0.32);
    skirt.rotation.z = side * -0.22;
    skirt.rotation.y = side * -0.25;
    bodyGroup.add(skirt);

    const waistPiston = makePistonAssembly(0.86, 0.12, 0.07, darkMat, chromeMat);
    waistPiston.position.set(side * 0.78, 0.82, 0.34);
    waistPiston.rotation.z = side * 0.2;
    bodyGroup.add(waistPiston);
  }

  const waistSpine = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.94, 0.78, 10), darkMat));
  waistSpine.position.y = 0.78;
  bodyGroup.add(waistSpine);

  // Sloped Heavy Octagonal Armored Chest Hull
  const chestHullGeo = makeBeveledPolyGeo(
    [
      [-1.12, -0.96],
      [1.12, -0.96],
      [1.68, -0.22],
      [1.56, 0.84],
      [0.98, 1.14],
      [-0.98, 1.14],
      [-1.56, 0.84],
      [-1.68, -0.22],
    ],
    1.86,
    0.1,
    2
  );
  const chestHull = enableShadows(new THREE.Mesh(chestHullGeo, primaryMat));
  chestHull.position.y = 2.02;
  bodyGroup.add(chestHull);

  // Sloped upper breastplate + collar gorget
  const upperBreast = enableShadows(
    new THREE.Mesh(
      makeBeveledPolyGeo(
        [[-1.32, 0.0], [1.32, 0.0], [1.05, 0.74], [-1.05, 0.74]],
        0.58,
        0.07,
        2
      ),
      darkCrimsonMat
    )
  );
  upperBreast.position.set(0, 2.38, 0.86);
  upperBreast.rotation.x = -0.28;
  bodyGroup.add(upperBreast);

  const collarShield = enableShadows(new THREE.Mesh(makeChamferPlateGeo(1.75, 0.42, 0.48, 0.14, 0.04), darkMat));
  collarShield.position.set(0, 3.1, 0.56);
  collarShield.rotation.x = -0.3;
  bodyGroup.add(collarShield);

  const collarTrim = enableShadows(new THREE.Mesh(makeChamferPlateGeo(1.52, 0.1, 0.12, 0.03, 0.015), goldMat));
  collarTrim.position.set(0, 3.26, 0.74);
  bodyGroup.add(collarTrim);

  // Chest Radiator Vents (twin recessed angled louver bays left & right of reactor!)
  for (const side of [-1, 1]) {
    const ventBay = new THREE.Group();
    ventBay.position.set(side * 1.08, 1.98, 0.96);
    ventBay.rotation.y = side * 0.2;
    ventBay.rotation.x = -0.1;

    const frame = enableShadows(new THREE.Mesh(makeChamferPlateGeo(0.68, 0.88, 0.2, 0.08, 0.025), darkMat));
    ventBay.add(frame);

    const cavity = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.7), deepCavityMat);
    cavity.position.z = 0.09;
    ventBay.add(cavity);

    for (let v = 0; v < 4; v++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.07, 0.14), chromeMat);
      slat.position.set(0, -0.24 + v * 0.16, 0.1);
      slat.rotation.x = 0.42;
      ventBay.add(slat);
    }
    bodyGroup.add(ventBay);
  }

  // Recessed Glowing Reactor Core Behind Protective Bars (+Z center chest)
  const coreBezel = enableShadows(new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.14, 10, 16), darkMat));
  coreBezel.position.set(0, 2.02, 1.06);
  bodyGroup.add(coreBezel);

  const coreBack = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.2, 14), deepCavityMat);
  coreBack.rotation.x = Math.PI / 2;
  coreBack.position.set(0, 2.02, 0.98);
  bodyGroup.add(coreBack);

  const coreMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.44, 1), coreMat);
  coreMesh.position.set(0, 2.02, 1.08);
  bodyGroup.add(coreMesh);
  spinParts.push({ mesh: coreMesh, axis: 'z', speed: 2.2 });

  const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.045, 8, 16), goldMat);
  coreRing.position.set(0, 2.02, 1.15);
  bodyGroup.add(coreRing);

  // 3 Protective Roll-Cage Bars bolted across the recessed reactor core
  for (const bx of [-0.24, 0, 0.24]) {
    const guardBar = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 1.06, 8), darkMat));
    guardBar.position.set(bx, 2.02, 1.24);
    bodyGroup.add(guardBar);
  }

  // Armored Back Thruster Pack & Exhaust Smokestacks
  const backPack = enableShadows(new THREE.Mesh(makeChamferPlateGeo(2.05, 1.75, 0.88, 0.26, 0.07), darkMat));
  backPack.position.set(0, 2.15, -1.16);
  bodyGroup.add(backPack);

  for (const side of [-1, 1]) {
    const stack = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 1.55, 10), darkMat));
    stack.position.set(side * 0.88, 3.05, -1.18);
    stack.rotation.x = -0.22;
    bodyGroup.add(stack);

    const stackTip = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.24, 10), chromeMat);
    stackTip.position.set(side * 0.88, 3.8, -1.35);
    stackTip.rotation.x = -0.22;
    bodyGroup.add(stackTip);
  }

  // Multi-Plate Angled Shoulder Pauldrons with Brushed Gold Trim (#C8962E)
  const pauldronBaseGeo = makeBeveledPolyGeo(
    [[-0.74, -0.58], [0.74, -0.48], [0.88, 0.36], [0.24, 0.72], [-0.66, 0.56]],
    1.56,
    0.08,
    2
  );
  const pauldronUpperGeo = makeBeveledPolyGeo(
    [[-0.62, -0.2], [0.74, -0.05], [0.52, 0.44], [-0.52, 0.38]],
    1.68,
    0.06,
    2
  );
  for (const side of [-1, 1]) {
    const pGroup = new THREE.Group();
    pGroup.position.set(side * 2.12, 2.86, 0.02);
    pGroup.rotation.z = side * -0.18;

    const shoulderDrum = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 1.15, 12), darkMat));
    shoulderDrum.rotation.z = Math.PI / 2;
    shoulderDrum.position.set(side * -0.32, -0.22, 0);
    pGroup.add(shoulderDrum);

    const basePlate = enableShadows(new THREE.Mesh(pauldronBaseGeo, primaryMat));
    if (side < 0) basePlate.scale.x = -1;
    pGroup.add(basePlate);

    const upperPlate = enableShadows(new THREE.Mesh(pauldronUpperGeo, darkCrimsonMat));
    if (side < 0) upperPlate.scale.x = -1;
    upperPlate.position.set(side * 0.08, 0.38, 0);
    pGroup.add(upperPlate);

    // Brushed gold layered trim strips + front bolt studs
    const goldCrest = enableShadows(new THREE.Mesh(makeChamferPlateGeo(1.18, 0.16, 1.78, 0.06, 0.025), goldMat));
    goldCrest.position.set(side * 0.1, 0.62, 0);
    goldCrest.rotation.z = side * -0.08;
    pGroup.add(goldCrest);

    const sideTrim = enableShadows(new THREE.Mesh(makeChamferPlateGeo(0.18, 0.96, 1.48, 0.06, 0.02), goldMat));
    sideTrim.position.set(side * 0.84, -0.04, 0);
    pGroup.add(sideTrim);

    bodyGroup.add(pGroup);
  }

  // Sculpted Armored Head with Glowing Narrow Battle-Visor & Twin Comms Antennae
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 3.55, 0.18);
  bodyGroup.add(headGroup);

  const neckCol = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.52, 10), darkMat));
  neckCol.position.y = -0.36;
  headGroup.add(neckCol);

  const helmetCrownGeo = makeBeveledPolyGeo(
    [
      [-0.64, -0.44],
      [0.64, -0.44],
      [0.74, 0.12],
      [0.52, 0.56],
      [-0.52, 0.56],
      [-0.74, 0.12],
    ],
    1.28,
    0.08,
    2
  );
  const helmet = enableShadows(new THREE.Mesh(helmetCrownGeo, primaryMat));
  headGroup.add(helmet);

  // Sloped armored visor brow + recessed dark optic bay + glowing narrow battle-visor
  const browArmor = enableShadows(new THREE.Mesh(makeChamferPlateGeo(1.42, 0.24, 0.56, 0.12, 0.03), darkMat));
  browArmor.position.set(0, 0.28, 0.52);
  browArmor.rotation.x = 0.22;
  headGroup.add(browArmor);

  const crestRidge = enableShadows(new THREE.Mesh(makeChamferPlateGeo(0.28, 0.34, 1.32, 0.06, 0.03), goldMat));
  crestRidge.position.set(0, 0.54, 0.02);
  headGroup.add(crestRidge);

  const visorRecess = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.28, 0.14), deepCavityMat);
  visorRecess.position.set(0, 0.06, 0.65);
  headGroup.add(visorRecess);

  // Angled glowing narrow battle-visor (V-slit silhouette)
  for (const side of [-1, 1]) {
    const visorHalf = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.14, 0.12), visorMat);
    visorHalf.position.set(side * 0.26, 0.07, 0.71);
    visorHalf.rotation.z = side * 0.1;
    visorHalf.rotation.y = side * 0.16;
    headGroup.add(visorHalf);

    // Sculpted cheek guard plates
    const cheek = enableShadows(new THREE.Mesh(makeChamferPlateGeo(0.32, 0.42, 0.54, 0.06, 0.025), darkCrimsonMat));
    cheek.position.set(side * 0.56, -0.22, 0.48);
    cheek.rotation.y = side * 0.26;
    headGroup.add(cheek);

    // Tactical comms ear-pod + twin angled antennae
    const earPod = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.22, 10), darkMat));
    earPod.rotation.z = Math.PI / 2;
    earPod.position.set(side * 0.78, 0.06, -0.08);
    headGroup.add(earPod);

    const antBase = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.34, 6), goldMat);
    antBase.position.set(side * 0.84, 0.34, -0.14);
    antBase.rotation.z = side * -0.18;
    headGroup.add(antBase);

    const antWhip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.045, side > 0 ? 1.05 : 0.78, 6), chromeMat);
    antWhip.position.set(side * 0.92, side > 0 ? 0.82 : 0.7, -0.22);
    antWhip.rotation.z = side * -0.14;
    antWhip.rotation.x = -0.18;
    headGroup.add(antWhip);
  }

  // Chin vent faceplate
  const chinGuard = enableShadows(new THREE.Mesh(makeChamferPlateGeo(0.68, 0.34, 0.36, 0.08, 0.03), darkMat));
  chinGuard.position.set(0, -0.24, 0.62);
  headGroup.add(chinGuard);

  // Twin Detailed 4-Barrel Rotary Cannon Arms with Ammo Drums & Muzzle Brakes
  const cannonReceiverGeo = makeBeveledPolyGeo(
    [[-0.48, -0.44], [0.48, -0.44], [0.56, 0.22], [0.38, 0.48], [-0.38, 0.48], [-0.56, 0.22]],
    1.88,
    0.06,
    2
  );
  const makeCannonArm = (side) => {
    const arm = new THREE.Group();
    arm.position.set(side * 2.38, 2.36, 0.06);

    // Armored upper bicep + exposed hydraulic actuator
    const upperFrame = enableShadows(new THREE.Mesh(makeChamferPlateGeo(0.76, 1.02, 0.8, 0.14, 0.04), darkMat));
    upperFrame.position.y = -0.48;
    arm.add(upperFrame);

    const bicepPiston = makePistonAssembly(0.86, 0.095, 0.055, darkMat, chromeMat);
    bicepPiston.position.set(side * 0.44, -0.52, -0.15);
    arm.add(bicepPiston);

    const elbowDrum = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.88, 12), chromeMat));
    elbowDrum.rotation.z = Math.PI / 2;
    elbowDrum.position.set(0, -1.04, 0.0);
    arm.add(elbowDrum);

    // Beveled armored cannon receiver housing
    const receiver = enableShadows(new THREE.Mesh(cannonReceiverGeo, primaryMat));
    receiver.position.set(0, -1.16, 0.72);
    arm.add(receiver);

    const topRail = enableShadows(new THREE.Mesh(makeChamferPlateGeo(0.46, 0.22, 1.65, 0.06, 0.02), darkMat));
    topRail.position.set(0, -0.66, 0.78);
    arm.add(topRail);

    // Spinning 4-Barrel Rotary Cannon Cluster + Clamp Rings + Slotted Muzzle Brake!
    const rotaryCluster = new THREE.Group();
    rotaryCluster.position.set(0, -1.16, 1.65);

    const barrelOffsets = [
      [-0.2, 0.2],
      [0.2, 0.2],
      [0.2, -0.2],
      [-0.2, -0.2],
    ];
    for (let b = 0; b < 4; b++) {
      const [bx, by] = barrelOffsets[b];
      const barrel = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 1.95, 8), darkMat));
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(bx, by, 0.96);
      rotaryCluster.add(barrel);

      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.09, 0.22, 8), chromeMat);
      tip.rotation.x = Math.PI / 2;
      tip.position.set(bx, by, 1.92);
      rotaryCluster.add(tip);
    }

    // Central drive shaft + 2 circular barrel clamp discs + ventilated muzzle brake collar
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.85, 8), chromeMat);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = 0.9;
    rotaryCluster.add(shaft);

    for (const cz of [0.35, 1.15]) {
      const clampDisc = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.14, 14), chromeMat));
      clampDisc.rotation.x = Math.PI / 2;
      clampDisc.position.z = cz;
      rotaryCluster.add(clampDisc);
    }

    const muzzleBrake = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.36, 0.34, 12), darkMat));
    muzzleBrake.rotation.x = Math.PI / 2;
    muzzleBrake.position.z = 1.76;
    rotaryCluster.add(muzzleBrake);

    const muzzleRing = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.04, 8, 16), visorMat);
    muzzleRing.position.z = 1.95;
    rotaryCluster.add(muzzleRing);

    arm.add(rotaryCluster);
    batchGroupByMaterial(rotaryCluster);
    spinParts.push({ mesh: rotaryCluster, axis: 'z', speed: side * 8.5 });

    // Side Cylindrical Ammo Drum Magazine w/ Brushed-Gold Bands + Feed Chute
    const ammoDrum = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.72, 14), darkMat));
    ammoDrum.rotation.z = Math.PI / 2;
    ammoDrum.position.set(side * 0.68, -1.2, 0.56);
    arm.add(ammoDrum);

    for (const bandX of [-0.22, 0.22]) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.1, 14), goldMat);
      band.rotation.z = Math.PI / 2;
      band.position.set(side * 0.68 + bandX, -1.2, 0.56);
      arm.add(band);
    }

    const feedChute = enableShadows(new THREE.Mesh(makeChamferPlateGeo(0.42, 0.26, 0.42, 0.04, 0.02), goldMat));
    feedChute.position.set(side * 0.42, -1.04, 0.58);
    feedChute.rotation.z = side * -0.45;
    arm.add(feedChute);

    return arm;
  };

  const leftArm = makeCannonArm(-1);
  const rightArm = makeCannonArm(1);
  bodyGroup.add(leftArm, rightArm);

  // Batch static meshes per material within each articulated rig segment for mobile 60fps draw calls!
  const mechSpinSet = new Set(spinParts.map((s) => s.mesh));
  batchGroupByMaterial(leftLeg);
  batchGroupByMaterial(rightLeg);
  batchGroupByMaterial(headGroup);
  batchGroupByMaterial(leftArm, mechSpinSet);
  batchGroupByMaterial(rightArm, mechSpinSet);
  batchGroupByMaterial(bodyGroup, new Set([headGroup, leftArm, rightArm, ...mechSpinSet]));

  const groundRing = buildGroundRing(0xd91c3e);
  root.add(groundRing.mesh);

  const rageAura = buildRageAura(0xc8962e);
  root.add(rageAura.group);

  return {
    root,
    bodyGroup,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    coreMesh,
    coreMat,
    visorMat,
    baseCoreColor: new THREE.Color(0x18c8e8),
    baseVisorColor: new THREE.Color(0xff2442),
    hitFlashMats,
    spinParts,
    rageAura,
    groundRing,
    muzzleLeft: new THREE.Vector3(-2.38, 3.25, 3.45),
    muzzleRight: new THREE.Vector3(2.38, 3.25, 3.45),
    height: 6.45,
  };
}

// ============================================================================
// ARCHETYPE 2: ДЖАГГЕРНАУТ-ПИЛА (Level 2)
// Sloped ironclad dreadnought hull with glowing furnace grate, horned siege helmet,
// massive gauntlets wielding ACTUAL extruded jagged toothed circular buzzsaw blades,
// plus a dorsal spinning spine-saw!
// ============================================================================
function buildSawJuggernaut(def) {
  const root = new THREE.Group();
  const hitFlashMats = [];
  const spinParts = [];

  const primaryMat = registerFlashMat(
    hitFlashMats,
    new THREE.MeshStandardMaterial({
      color: 0x6e1326,
      roughness: 0.36,
      metalness: 0.7,
      emissive: 0x180309,
      emissiveIntensity: 0.16,
    })
  );
  const darkMat = registerFlashMat(
    hitFlashMats,
    new THREE.MeshStandardMaterial({
      color: 0x20242d,
      roughness: 0.38,
      metalness: 0.82,
      emissive: 0x05060a,
      emissiveIntensity: 0.1,
    })
  );
  const deepCavityMat = new THREE.MeshStandardMaterial({
    color: 0x101116,
    roughness: 0.75,
    metalness: 0.4,
  });
  const sawSteelMat = registerFlashMat(
    hitFlashMats,
    new THREE.MeshStandardMaterial({
      color: 0xb9c3d1,
      roughness: 0.18,
      metalness: 0.92,
      emissive: 0x120d10,
      emissiveIntensity: 0.12,
    })
  );
  const bronzeMat = registerFlashMat(
    hitFlashMats,
    new THREE.MeshStandardMaterial({
      color: 0xc97a1c,
      roughness: 0.28,
      metalness: 0.78,
      emissive: 0x261200,
      emissiveIntensity: 0.18,
    })
  );
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xff6a14,
    emissive: 0xff4e08,
    emissiveIntensity: 1.55,
    roughness: 0.2,
    metalness: 0.2,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0xffb82b,
    emissive: 0xff9214,
    emissiveIntensity: 1.65,
    roughness: 0.16,
  });

  // Heavy Ironclad Stomping Siege Legs with Piston Struts & Clawed Boots
  const shinBumperGeo = makeBeveledPolyGeo(
    [[-0.56, 0.56], [0.56, 0.56], [0.68, -0.54], [-0.68, -0.54]],
    1.18,
    0.07,
    2
  );
  const makeLeg = (side) => {
    const leg = new THREE.Group();
    leg.position.set(side * 1.24, 1.98, 0);

    const upper = enableShadows(new THREE.Mesh(makeChamferPlateGeo(1.04, 1.02, 1.1, 0.18, 0.05), darkMat));
    upper.position.y = -0.44;
    leg.add(upper);

    const legPiston = makePistonAssembly(1.05, 0.13, 0.075, darkMat, sawSteelMat);
    legPiston.position.set(side * 0.56, -0.68, -0.14);
    leg.add(legPiston);

    const kneeRam = enableShadows(
      new THREE.Mesh(
        makeBeveledPolyGeo([[-0.48, 0.3], [0.48, 0.3], [0.58, -0.16], [0.0, -0.42], [-0.58, -0.16]], 0.38, 0.05, 1),
        bronzeMat
      )
    );
    kneeRam.position.set(0, -0.96, 0.58);
    leg.add(kneeRam);

    const shin = enableShadows(new THREE.Mesh(shinBumperGeo, primaryMat));
    shin.position.set(0, -1.36, 0.08);
    leg.add(shin);

    // 3-claw heavy iron stomp boot
    const footBase = enableShadows(new THREE.Mesh(makeChamferPlateGeo(1.32, 0.36, 1.22, 0.2, 0.04), darkMat));
    footBase.position.set(0, -1.82, 0.08);
    leg.add(footBase);

    for (const ts of [-1, 0, 1]) {
      const spikeToe = enableShadows(new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.68, 5), sawSteelMat));
      spikeToe.rotation.x = Math.PI / 2;
      spikeToe.position.set(ts * 0.44, -1.82, 0.86);
      leg.add(spikeToe);
    }

    return leg;
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  root.add(leftLeg, rightLeg);

  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 1.98;
  root.add(bodyGroup);

  // Sloped Ironclad Dreadnought Armored Hull (bunker trapezoid silhouette!)
  const waistBlock = enableShadows(new THREE.Mesh(makeChamferPlateGeo(3.25, 0.96, 2.05, 0.32, 0.08), darkMat));
  waistBlock.position.y = 0.62;
  bodyGroup.add(waistBlock);

  const hullGeo = makeBeveledPolyGeo(
    [
      [-1.78, -0.98],
      [1.78, -0.98],
      [2.12, 0.12],
      [1.58, 1.22],
      [-1.58, 1.22],
      [-2.12, 0.12],
    ],
    2.18,
    0.12,
    2
  );
  const hull = enableShadows(new THREE.Mesh(hullGeo, primaryMat));
  hull.position.y = 2.08;
  bodyGroup.add(hull);

  // Sloped upper ironclad carapace brow & armored cowling arch
  const carapace = enableShadows(
    new THREE.Mesh(
      makeBeveledPolyGeo([[-1.42, 0.0], [1.42, 0.0], [0.95, 0.82], [-0.95, 0.82]], 2.02, 0.1, 2),
      darkMat
    )
  );
  carapace.position.set(0, 3.2, -0.05);
  bodyGroup.add(carapace);

  // Glowing Recessed Furnace Grate on Front (+Z)
  const furnaceFrame = enableShadows(new THREE.Mesh(makeChamferPlateGeo(1.78, 1.34, 0.38, 0.18, 0.04), darkMat));
  furnaceFrame.position.set(0, 1.92, 1.18);
  bodyGroup.add(furnaceFrame);

  const furnaceCavity = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.98, 0.22), deepCavityMat);
  furnaceCavity.position.set(0, 1.92, 1.22);
  bodyGroup.add(furnaceCavity);

  const coreMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 0.28, 12), coreMat);
  coreMesh.rotation.x = Math.PI / 2;
  coreMesh.position.set(0, 1.92, 1.24);
  bodyGroup.add(coreMesh);

  // 6 heavy vertical iron grate bars + horizontal tie-bar bolted across furnace
  for (let i = 0; i < 6; i++) {
    const gx = -0.58 + i * 0.232;
    const bar = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.06, 6), sawSteelMat));
    bar.position.set(gx, 1.92, 1.44);
    bodyGroup.add(bar);
  }
  const crossBar = enableShadows(new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.12, 0.12), bronzeMat));
  crossBar.position.set(0, 1.92, 1.46);
  bodyGroup.add(crossBar);

  // Layered Sloped Shoulder Ram-Pauldrons + Twin Industrial Exhaust Stacks
  const ramShoulderGeo = makeBeveledPolyGeo(
    [[-0.75, -0.68], [0.75, -0.52], [0.85, 0.42], [0.15, 0.78], [-0.72, 0.46]],
    2.1,
    0.09,
    2
  );
  for (const side of [-1, 1]) {
    const bumper = enableShadows(new THREE.Mesh(ramShoulderGeo, primaryMat));
    if (side < 0) bumper.scale.x = -1;
    bumper.position.set(side * 2.28, 2.52, 0.08);
    bumper.rotation.z = side * -0.18;
    bodyGroup.add(bumper);

    const trim = enableShadows(new THREE.Mesh(makeChamferPlateGeo(1.18, 0.22, 2.18, 0.08, 0.03), bronzeMat));
    trim.position.set(side * 2.34, 3.04, 0.08);
    trim.rotation.z = side * -0.18;
    bodyGroup.add(trim);

    // Shoulder spikes
    for (const sz of [-0.55, 0.55]) {
      const spike = enableShadows(new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.58, 6), sawSteelMat));
      spike.position.set(side * 2.56, 3.32, sz);
      spike.rotation.z = side * -0.32;
      bodyGroup.add(spike);
    }

    // Back furnace smokestacks with ember tips
    const stack = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 1.85, 10), darkMat));
    stack.position.set(side * 1.18, 3.72, -1.02);
    stack.rotation.x = -0.24;
    bodyGroup.add(stack);

    const heatCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.28, 10), bronzeMat);
    heatCollar.position.set(side * 1.18, 4.35, -1.18);
    heatCollar.rotation.x = -0.24;
    bodyGroup.add(heatCollar);
  }

  // Horned Siege Helmet (recessed menacing armored brow, jaw grille, curved metallic horns)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 3.22, 1.05);
  bodyGroup.add(headGroup);

  const helmGeo = makeBeveledPolyGeo(
    [[-0.72, -0.45], [0.72, -0.45], [0.84, 0.08], [0.56, 0.52], [-0.56, 0.52], [-0.84, 0.08]],
    1.12,
    0.07,
    2
  );
  const helm = enableShadows(new THREE.Mesh(helmGeo, darkMat));
  headGroup.add(helm);

  const helmBrow = enableShadows(new THREE.Mesh(makeChamferPlateGeo(1.48, 0.24, 0.58, 0.1, 0.03), primaryMat));
  helmBrow.position.set(0, 0.32, 0.42);
  helmBrow.rotation.x = 0.25;
  headGroup.add(helmBrow);

  const jawGrille = enableShadows(new THREE.Mesh(makeChamferPlateGeo(1.06, 0.36, 0.42, 0.08, 0.03), bronzeMat));
  jawGrille.position.set(0, -0.24, 0.48);
  headGroup.add(jawGrille);

  for (const side of [-1, 1]) {
    // Fierce glowing amber optics
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.15, 0.14), visorMat);
    eye.position.set(side * 0.34, 0.08, 0.58);
    eye.rotation.z = side * 0.22;
    headGroup.add(eye);

    // Curved segmented metallic siege horn (base -> mid -> razor tip)
    const hornGroup = new THREE.Group();
    hornGroup.position.set(side * 0.72, 0.24, 0.12);
    hornGroup.rotation.z = side * -0.58;
    hornGroup.rotation.x = 0.36;

    const h1 = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.52, 8), bronzeMat));
    h1.position.y = 0.22;
    hornGroup.add(h1);

    const h2 = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.48, 8), sawSteelMat));
    h2.position.set(side * -0.1, 0.64, 0.12);
    h2.rotation.z = side * 0.34;
    h2.rotation.x = 0.22;
    hornGroup.add(h2);

    const hTip = enableShadows(new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.52, 8), sawSteelMat));
    hTip.position.set(side * -0.26, 1.05, 0.26);
    hTip.rotation.z = side * 0.58;
    hTip.rotation.x = 0.38;
    hornGroup.add(hTip);

    headGroup.add(hornGroup);
  }

  // ACTUAL Extruded Jagged Toothed Circular Buzzsaw Builder
  const dorsalBladeGeo = makeExtrudedBuzzsawGeo(1.12, 0.84, 12, 0.16);
  const armBladeGeo = makeExtrudedBuzzsawGeo(1.48, 1.12, 14, 0.18);

  const makeBuzzsawAssembly = (bladeGeo, hubR) => {
    const saw = new THREE.Group();
    const blade = enableShadows(new THREE.Mesh(bladeGeo, sawSteelMat));
    saw.add(blade);

    const hub = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(hubR, hubR, 0.34, 12), primaryMat));
    hub.rotation.z = Math.PI / 2;
    saw.add(hub);

    const arborBolt = new THREE.Mesh(new THREE.CylinderGeometry(hubR * 0.48, hubR * 0.48, 0.42, 6), bronzeMat);
    arborBolt.rotation.z = Math.PI / 2;
    saw.add(arborBolt);

    const heatRim = new THREE.Mesh(new THREE.TorusGeometry(hubR * 1.62, 0.04, 8, 22), coreMat);
    heatRim.rotation.y = Math.PI / 2;
    saw.add(heatRim);

    return saw;
  };

  // Dorsal Spinning Spine-Saw protruding from armored cowling!
  const dorsalCowling = enableShadows(new THREE.Mesh(makeChamferPlateGeo(0.72, 0.78, 1.65, 0.14, 0.04), darkMat));
  dorsalCowling.position.set(0, 4.02, -0.22);
  bodyGroup.add(dorsalCowling);

  const dorsalSaw = makeBuzzsawAssembly(dorsalBladeGeo, 0.32);
  dorsalSaw.position.set(0, 4.46, -0.18);
  bodyGroup.add(dorsalSaw);
  spinParts.push({ mesh: dorsalSaw, axis: 'x', speed: 9.5, isSaw: true });

  // Massive Crusher Gauntlet Arms Wielding Giant Jagged Buzzsaw Blades
  const gauntletGeo = makeBeveledPolyGeo(
    [[-0.52, -0.48], [0.52, -0.48], [0.6, 0.28], [0.36, 0.56], [-0.36, 0.56], [-0.6, 0.28]],
    1.88,
    0.07,
    2
  );
  const makeSawArm = (side) => {
    const arm = new THREE.Group();
    arm.position.set(side * 2.52, 2.18, 0.14);

    const upperArm = enableShadows(new THREE.Mesh(makeChamferPlateGeo(0.86, 1.06, 0.96, 0.14, 0.04), darkMat));
    upperArm.position.y = -0.48;
    arm.add(upperArm);

    const armPiston = makePistonAssembly(0.95, 0.12, 0.07, darkMat, sawSteelMat);
    armPiston.position.set(side * 0.48, -0.58, -0.2);
    arm.add(armPiston);

    const gauntlet = enableShadows(new THREE.Mesh(gauntletGeo, primaryMat));
    gauntlet.position.set(0, -1.14, 0.76);
    arm.add(gauntlet);

    // Reinforced bronze arbor yoke & steel splash-shield hood
    const yoke = enableShadows(new THREE.Mesh(makeChamferPlateGeo(0.64, 0.74, 1.15, 0.1, 0.03), darkMat));
    yoke.position.set(side * -0.24, -1.12, 1.62);
    arm.add(yoke);

    const splashGuard = enableShadows(
      new THREE.Mesh(
        makeBeveledPolyGeo([[-0.18, -0.55], [0.22, -0.42], [0.28, 0.65], [-0.22, 0.85]], 1.48, 0.04, 1),
        bronzeMat
      )
    );
    splashGuard.position.set(side * -0.22, -0.68, 1.72);
    splashGuard.rotation.x = 0.24;
    arm.add(splashGuard);

    // Slight cant (0.2 rad) so both the gleaming cut-out blade face & 14 razor teeth read boldly on 9:16 mobile!
    const sawMount = new THREE.Group();
    sawMount.position.set(side * 0.24, -1.14, 2.48);
    sawMount.rotation.z = side * 0.2;
    const sawBlade = makeBuzzsawAssembly(armBladeGeo, 0.42);
    sawMount.add(sawBlade);
    arm.add(sawMount);
    spinParts.push({ mesh: sawBlade, axis: 'x', speed: 13.5, isSaw: true });

    return arm;
  };

  const leftArm = makeSawArm(-1);
  const rightArm = makeSawArm(1);
  bodyGroup.add(leftArm, rightArm);

  const sawSpinSet = new Set(spinParts.map((s) => s.mesh));
  batchGroupByMaterial(leftLeg);
  batchGroupByMaterial(rightLeg);
  batchGroupByMaterial(headGroup);
  batchGroupByMaterial(leftArm, sawSpinSet);
  batchGroupByMaterial(rightArm, sawSpinSet);
  batchGroupByMaterial(bodyGroup, new Set([headGroup, leftArm, rightArm, ...sawSpinSet]));

  const groundRing = buildGroundRing(0xe83396);
  root.add(groundRing.mesh);

  const rageAura = buildRageAura(0xff6a14);
  root.add(rageAura.group);

  return {
    root,
    bodyGroup,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    coreMesh,
    coreMat,
    visorMat,
    baseCoreColor: new THREE.Color(0xff4e08),
    baseVisorColor: new THREE.Color(0xff9214),
    hitFlashMats,
    spinParts,
    rageAura,
    groundRing,
    muzzleLeft: new THREE.Vector3(-2.55, 3.0, 2.75),
    muzzleRight: new THREE.Vector3(2.55, 3.0, 2.75),
    height: 6.65,
  };
}

// ============================================================================
// ARCHETYPE 3+: КИБЕР-ДРАКОН / МЕГА-ТАНК (Level 3+)
// Sculpted angular stealth-obsidian (#1C1F2B) & deep crimson/magenta cyber-dragon:
// horned articulated draconic skull w/ visor eyes & metallic fangs, segmented
// armored spine/neck plates, twin armored hover-tank thruster pods w/ nozzles,
// ribbed dark-carbon mechanical wings w/ thin neon energy membranes (NO flat slabs!),
// and twin underslung plasma rail-cannons!
// ============================================================================
function buildCyberDragon(def) {
  const root = new THREE.Group();
  const hitFlashMats = [];
  const spinParts = [];

  const obsidianMat = registerFlashMat(
    hitFlashMats,
    new THREE.MeshStandardMaterial({
      color: 0x1c1f2b,
      roughness: 0.28,
      metalness: 0.82,
      emissive: 0x080714,
      emissiveIntensity: 0.16,
    })
  );
  const carbonMat = registerFlashMat(
    hitFlashMats,
    new THREE.MeshStandardMaterial({
      color: 0x141720,
      roughness: 0.36,
      metalness: 0.78,
      emissive: 0x04050a,
      emissiveIntensity: 0.1,
    })
  );
  const primaryMat = registerFlashMat(
    hitFlashMats,
    new THREE.MeshStandardMaterial({
      color: 0x7c1244,
      roughness: 0.3,
      metalness: 0.72,
      emissive: 0x260418,
      emissiveIntensity: 0.22,
    })
  );
  const fangChromeMat = registerFlashMat(
    hitFlashMats,
    new THREE.MeshStandardMaterial({
      color: 0xcbd4e2,
      roughness: 0.16,
      metalness: 0.94,
      emissive: 0x0e1218,
      emissiveIntensity: 0.1,
    })
  );
  const cyanNeonMat = new THREE.MeshStandardMaterial({
    color: 0x18d8ee,
    emissive: 0x16c4e0,
    emissiveIntensity: 1.45,
    roughness: 0.16,
    metalness: 0.2,
  });
  const magentaNeonMat = new THREE.MeshStandardMaterial({
    color: 0xe83396,
    emissive: 0xd92684,
    emissiveIntensity: 1.45,
    roughness: 0.16,
    metalness: 0.2,
  });
  // Thin translucent cyber energy membrane stretched strictly between dark-carbon wing ribs!
  const wingMembraneMat = new THREE.MeshBasicMaterial({
    color: 0xd92684,
    transparent: true,
    opacity: 0.26,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const wingVeinMat = new THREE.MeshBasicMaterial({
    color: 0x18d8ee,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // Twin Armored Hover-Tank Thruster Pods with Exhaust Nozzles
  const podSideProfileGeo = makeBeveledPolyGeo(
    [
      [-1.72, -0.44],
      [1.38, -0.44],
      [1.86, 0.08],
      [1.32, 0.52],
      [-1.36, 0.52],
      [-1.82, 0.06],
    ],
    1.14,
    0.07,
    2
  );
  podSideProfileGeo.rotateY(Math.PI / 2);

  const makeTreadPod = (side) => {
    const pod = new THREE.Group();
    pod.position.set(side * 1.56, 0.96, 0);

    const hull = enableShadows(new THREE.Mesh(podSideProfileGeo, obsidianMat));
    pod.add(hull);

    // Sloped crimson upper skirt & side intake louvers
    const skirt = enableShadows(new THREE.Mesh(makeChamferPlateGeo(1.26, 0.26, 2.55, 0.12, 0.03), primaryMat));
    skirt.position.set(0, 0.52, -0.08);
    pod.add(skirt);

    const frontGlacis = enableShadows(new THREE.Mesh(makeChamferPlateGeo(0.98, 0.56, 0.22, 0.1, 0.03), primaryMat));
    frontGlacis.position.set(0, 0.22, 1.62);
    frontGlacis.rotation.x = 0.72;
    pod.add(frontGlacis);

    // Crisp recessed cyan trim strip along outer flank
    const trimStrip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 2.55), cyanNeonMat);
    trimStrip.position.set(side * 0.62, -0.08, -0.05);
    pod.add(trimStrip);

    // Twin Vectored Underslung Hover Exhaust Nozzles + Rear Afterburner Nozzle
    for (const tz of [-0.88, 0.72]) {
      const bell = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 0.34, 12), carbonMat));
      bell.position.set(0, -0.58, tz);
      pod.add(bell);

      const nozzleRing = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.045, 8, 16), fangChromeMat);
      nozzleRing.rotation.x = Math.PI / 2;
      nozzleRing.position.set(0, -0.73, tz);
      pod.add(nozzleRing);

      const jetCore = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.16, 0.18, 10), cyanNeonMat);
      jetCore.position.set(0, -0.74, tz);
      pod.add(jetCore);
    }

    const rearNozzle = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 0.46, 12), carbonMat));
    rearNozzle.rotation.x = Math.PI / 2;
    rearNozzle.position.set(0, 0.04, -1.86);
    pod.add(rearNozzle);

    const rearGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.08, 10), magentaNeonMat);
    rearGlow.rotation.x = Math.PI / 2;
    rearGlow.position.set(0, 0.04, -2.06);
    pod.add(rearGlow);

    return pod;
  };

  const leftLeg = makeTreadPod(-1);
  const rightLeg = makeTreadPod(1);
  root.add(leftLeg, rightLeg);

  // Sculpted Angular Cyber-Dragon Torso & Segmented Spine
  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 1.68;
  root.add(bodyGroup);

  const deckBridge = enableShadows(new THREE.Mesh(makeChamferPlateGeo(3.25, 0.62, 2.25, 0.34, 0.07), obsidianMat));
  deckBridge.position.y = 0.26;
  bodyGroup.add(deckBridge);

  const dragonTorsoGeo = makeBeveledPolyGeo(
    [
      [-0.98, -1.05],
      [0.98, -1.05],
      [1.56, 0.06],
      [1.36, 1.05],
      [0.64, 1.28],
      [-0.64, 1.28],
      [-1.36, 1.05],
      [-1.56, 0.06],
    ],
    1.95,
    0.1,
    2
  );
  const torso = enableShadows(new THREE.Mesh(dragonTorsoGeo, obsidianMat));
  torso.position.y = 1.72;
  bodyGroup.add(torso);

  // 3 Overlapping Angled Crimson Cyber-Dragon Rib Armor Plates
  for (let i = 0; i < 3; i++) {
    const w = 2.95 - i * 0.24;
    const rib = enableShadows(
      new THREE.Mesh(
        makeBeveledPolyGeo(
          [[-w * 0.5, -0.14], [w * 0.5, -0.14], [w * 0.44, 0.16], [-w * 0.44, 0.16]],
          2.08,
          0.04,
          1
        ),
        primaryMat
      )
    );
    rib.position.set(0, 1.02 + i * 0.56, 0.06);
    rib.rotation.x = -0.12;
    bodyGroup.add(rib);
  }

  // Recessed Spinning Cyber Reactor Core (+Z sternum)
  const coreFrame = enableShadows(new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.13, 8, 6), carbonMat));
  coreFrame.position.set(0, 1.82, 1.12);
  bodyGroup.add(coreFrame);

  const coreMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.54, 0), cyanNeonMat);
  coreMesh.position.set(0, 1.82, 1.16);
  bodyGroup.add(coreMesh);
  spinParts.push({ mesh: coreMesh, axis: 'y', speed: 3.4 });

  const coreOrbitRing = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.055, 8, 24), magentaNeonMat);
  coreOrbitRing.position.set(0, 1.82, 1.18);
  bodyGroup.add(coreOrbitRing);
  spinParts.push({ mesh: coreOrbitRing, axis: 'z', speed: -4.2 });

  // Segmented Armored Spine / Dorsal Neck Plates (4 overlapping plates + spine fins!)
  for (let s = 0; s < 4; s++) {
    const seg = new THREE.Group();
    const frac = s / 3;
    seg.position.set(0, 2.35 + frac * 0.92, -0.78 + frac * 0.65);
    seg.rotation.x = 0.42 - frac * 0.25;

    const plate = enableShadows(
      new THREE.Mesh(makeChamferPlateGeo(1.18 - frac * 0.26, 0.34, 0.72, 0.12, 0.03), s % 2 === 0 ? obsidianMat : primaryMat)
    );
    seg.add(plate);

    const dorsalFin = enableShadows(
      new THREE.Mesh(
        makeBeveledPolyGeo([[-0.08, 0.0], [0.08, 0.0], [0.04, 0.62], [-0.04, 0.62]], 0.46, 0.02, 1),
        carbonMat
      )
    );
    dorsalFin.position.set(0, 0.38, -0.14);
    dorsalFin.rotation.x = -0.52;
    seg.add(dorsalFin);

    bodyGroup.add(seg);
  }

  // Horned Articulated Draconic Skull with Glowing Visor Eyes & Metallic Fangs
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 3.42, 0.56);
  bodyGroup.add(headGroup);

  // Sculpted angular dragon cranium & tapered armored snout
  const skullGeo = makeBeveledPolyGeo(
    [
      [-0.78, -0.26],
      [0.78, -0.26],
      [0.88, 0.18],
      [0.54, 0.62],
      [-0.54, 0.62],
      [-0.88, 0.18],
    ],
    1.42,
    0.07,
    2
  );
  const skull = enableShadows(new THREE.Mesh(skullGeo, obsidianMat));
  skull.position.set(0, 0.28, 0.16);
  headGroup.add(skull);

  const snoutGeo = makeBeveledPolyGeo(
    [[-0.58, -0.18], [0.58, -0.18], [0.42, 0.28], [-0.42, 0.28]],
    1.36,
    0.05,
    2
  );
  const snout = enableShadows(new THREE.Mesh(snoutGeo, primaryMat));
  snout.position.set(0, 0.28, 1.38);
  headGroup.add(snout);

  const snoutTip = enableShadows(new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.56, 4), obsidianMat));
  snoutTip.rotation.x = Math.PI / 2;
  snoutTip.rotation.y = Math.PI / 4;
  snoutTip.position.set(0, 0.26, 2.24);
  headGroup.add(snoutTip);

  const noseRidge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 1.48), cyanNeonMat);
  noseRidge.position.set(0, 0.58, 1.24);
  headGroup.add(noseRidge);

  // 6 Gleaming Metallic Upper Fangs
  const fangGeo = new THREE.ConeGeometry(0.075, 0.34, 5);
  for (const side of [-1, 1]) {
    for (let f = 0; f < 3; f++) {
      const fang = new THREE.Mesh(fangGeo, fangChromeMat);
      fang.rotation.x = Math.PI;
      fang.position.set(side * (0.44 - f * 0.08), 0.0, 1.05 + f * 0.42);
      fang.scale.y = f === 2 ? 1.25 : 0.92;
      headGroup.add(fang);
    }
  }

  // Articulated Mechanical Lower Jaw with Metallic Fangs & Recessed Plasma Throat!
  const jaw = new THREE.Group();
  jaw.position.set(0, -0.02, 0.55);

  const lowerJawGeo = makeBeveledPolyGeo(
    [[-0.46, -0.18], [0.46, -0.18], [0.54, 0.1], [-0.54, 0.1]],
    1.36,
    0.04,
    1
  );
  const jawMesh = enableShadows(new THREE.Mesh(lowerJawGeo, obsidianMat));
  jawMesh.position.set(0, -0.16, 0.72);
  jaw.add(jawMesh);

  for (const side of [-1, 1]) {
    for (const fz of [0.85, 1.22]) {
      const lowFang = new THREE.Mesh(fangGeo, fangChromeMat);
      lowFang.position.set(side * 0.34, 0.04, fz);
      lowFang.scale.set(0.82, 0.85, 0.82);
      jaw.add(lowFang);
    }
  }

  const throatGlow = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), cyanNeonMat);
  throatGlow.position.set(0, 0.0, 0.54);
  jaw.add(throatGlow);
  headGroup.add(jaw);

  // Slanted Glowing Visor Eyes + Swept Segmented Cyber-Dragon Horns + Cheek Spikes
  for (const side of [-1, 1]) {
    const eyeBrow = enableShadows(new THREE.Mesh(makeChamferPlateGeo(0.54, 0.14, 0.74, 0.04, 0.02), carbonMat));
    eyeBrow.position.set(side * 0.58, 0.58, 0.78);
    eyeBrow.rotation.z = side * -0.22;
    headGroup.add(eyeBrow);

    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.44), cyanNeonMat);
    eye.position.set(side * 0.58, 0.44, 0.86);
    eye.rotation.z = side * 0.24;
    eye.rotation.y = side * 0.22;
    headGroup.add(eye);

    // Swept multi-segment dragon horn (obsidian base -> crimson mid -> chrome/neon tip)
    const hornRoot = new THREE.Group();
    hornRoot.position.set(side * 0.64, 0.72, -0.18);
    hornRoot.rotation.x = -0.78;
    hornRoot.rotation.z = side * -0.34;

    const seg1 = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.78, 6), obsidianMat));
    seg1.position.y = 0.36;
    hornRoot.add(seg1);

    const ringGlow = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.032, 6, 12), magentaNeonMat);
    ringGlow.rotation.x = Math.PI / 2;
    ringGlow.position.y = 0.74;
    hornRoot.add(ringGlow);

    const seg2 = enableShadows(new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.15, 6), fangChromeMat));
    seg2.position.set(side * -0.06, 1.28, -0.12);
    seg2.rotation.x = -0.2;
    hornRoot.add(seg2);

    headGroup.add(hornRoot);

    // Lower swept cheek horn
    const cheekSpike = enableShadows(new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.76, 5), primaryMat));
    cheekSpike.position.set(side * 0.88, 0.02, -0.04);
    cheekSpike.rotation.x = -0.95;
    cheekSpike.rotation.z = side * -0.58;
    headGroup.add(cheekSpike);
  }

  // Twin Underslung Plasma Rail-Cannons (beveled stealth shrouds + dual carbon rails + coils!)
  const shroudGeo = makeBeveledPolyGeo(
    [[-0.44, -0.42], [0.44, -0.42], [0.54, 0.14], [0.34, 0.44], [-0.34, 0.44], [-0.54, 0.14]],
    1.56,
    0.05,
    2
  );
  const makePlasmaArm = (side) => {
    const arm = new THREE.Group();
    arm.position.set(side * 2.12, 2.02, 0.16);

    // Underslung armored pylon hanger
    const pylon = enableShadows(new THREE.Mesh(makeChamferPlateGeo(0.42, 0.72, 1.05, 0.08, 0.03), carbonMat));
    pylon.position.set(side * -0.32, 0.34, -0.08);
    pylon.rotation.z = side * 0.38;
    arm.add(pylon);

    const shroud = enableShadows(new THREE.Mesh(shroudGeo, primaryMat));
    arm.add(shroud);

    // Dual parallel dark-carbon electromagnetic accelerator rails
    const railGeo = makeChamferPlateGeo(0.42, 0.18, 2.65, 0.05, 0.02);
    const railTop = enableShadows(new THREE.Mesh(railGeo, carbonMat));
    railTop.position.set(0, 0.25, 1.38);
    arm.add(railTop);

    const railBot = enableShadows(new THREE.Mesh(railGeo, carbonMat));
    railBot.position.set(0, -0.25, 1.38);
    arm.add(railBot);

    // Recessed glowing magnetic induction coils along barrel channel
    const plasmaCore = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.42, 8), cyanNeonMat);
    plasmaCore.rotation.x = Math.PI / 2;
    plasmaCore.position.set(0, 0, 1.38);
    arm.add(plasmaCore);

    for (const cz of [0.85, 1.45, 2.05]) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.035, 6, 12), fangChromeMat);
      coil.position.z = cz;
      arm.add(coil);
    }

    const damper = makePistonAssembly(1.05, 0.08, 0.048, carbonMat, fangChromeMat);
    damper.rotation.x = Math.PI / 2;
    damper.position.set(side * 0.42, 0, 0.85);
    arm.add(damper);

    const muzzleHalo = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.045, 8, 16), magentaNeonMat);
    muzzleHalo.position.set(0, 0, 2.74);
    arm.add(muzzleHalo);
    spinParts.push({ mesh: muzzleHalo, axis: 'z', speed: side * 5.8 });

    return arm;
  };

  const leftArm = makePlasmaArm(-1);
  const rightArm = makePlasmaArm(1);
  bodyGroup.add(leftArm, rightArm);

  // Sleek Ribbed Dark-Carbon Mechanical Wings with Thin Neon Energy Membranes (NO solid slabs!)
  const makeWing = (side) => {
    const wing = new THREE.Group();
    wing.position.set(side * 1.24, 2.48, -0.96);

    // Wing root mechanical knuckle
    const rootHub = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.56, 10), obsidianMat));
    rootHub.rotation.z = Math.PI / 2;
    wing.add(rootHub);

    // Key articulated 3D wing skeleton joint coordinates (dramatic swept wingspan fitting 9:16 frame cleanly!)
    const pRoot = [0, 0, 0];
    const pElbow = [side * 1.28, 1.05, -0.32];
    const pTip = [side * 3.38, 1.56, -0.74];
    const pRib1 = [side * 2.82, 0.48, -0.6];
    const pRib2 = [side * 2.02, -0.5, -0.44];
    const pRib3 = [side * 1.06, -0.96, -0.24];

    const addCarbonBone = (a, b, rStart, rEnd, mat = carbonMat) => {
      const va = new THREE.Vector3(a[0], a[1], a[2]);
      const vb = new THREE.Vector3(b[0], b[1], b[2]);
      const dir = new THREE.Vector3().subVectors(vb, va);
      const len = dir.length();
      const bone = enableShadows(new THREE.Mesh(new THREE.CylinderGeometry(rEnd, rStart, len, 6), mat));
      bone.position.copy(va).addScaledVector(dir, 0.5);
      bone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      wing.add(bone);
    };

    // Heavy leading-edge carbon wing spars + armored elbow claw
    addCarbonBone(pRoot, pElbow, 0.17, 0.14, obsidianMat);
    addCarbonBone(pElbow, pTip, 0.14, 0.055, carbonMat);

    const elbowJoint = enableShadows(new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), primaryMat));
    elbowJoint.position.set(pElbow[0], pElbow[1], pElbow[2]);
    wing.add(elbowJoint);

    const elbowClaw = enableShadows(new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.54, 5), fangChromeMat));
    elbowClaw.position.set(pElbow[0] + side * 0.12, pElbow[1] + 0.34, pElbow[2] + 0.08);
    elbowClaw.rotation.z = side * -0.42;
    wing.add(elbowClaw);

    // 4 Tapered dark-carbon mechanical wing finger ribs fanning from elbow!
    addCarbonBone(pElbow, pRib1, 0.095, 0.04, carbonMat);
    addCarbonBone(pElbow, pRib2, 0.09, 0.038, carbonMat);
    addCarbonBone(pElbow, pRib3, 0.085, 0.035, carbonMat);
    // Subtle glowing cyan vein along primary leading edge
    addCarbonBone(pElbow, pTip, 0.032, 0.018, wingVeinMat);

    // Thin translucent triangular neon energy membranes stretched cleanly BETWEEN ribs!
    const mem1 = new THREE.Mesh(makeTriangleMembraneGeo([pElbow, pTip, pRib1]), wingMembraneMat);
    const mem2 = new THREE.Mesh(makeTriangleMembraneGeo([pElbow, pRib1, pRib2]), wingMembraneMat);
    const mem3 = new THREE.Mesh(makeTriangleMembraneGeo([pElbow, pRib2, pRib3]), wingMembraneMat);
    const mem4 = new THREE.Mesh(makeTriangleMembraneGeo([pRoot, pElbow, pRib3]), wingMembraneMat);
    wing.add(mem1, mem2, mem3, mem4);

    return wing;
  };

  const wingLeft = makeWing(-1);
  const wingRight = makeWing(1);
  bodyGroup.add(wingLeft, wingRight);

  const dragonSpinSet = new Set(spinParts.map((s) => s.mesh));
  batchGroupByMaterial(leftLeg);
  batchGroupByMaterial(rightLeg);
  batchGroupByMaterial(jaw);
  batchGroupByMaterial(headGroup, new Set([jaw]));
  batchGroupByMaterial(leftArm, dragonSpinSet);
  batchGroupByMaterial(rightArm, dragonSpinSet);
  batchGroupByMaterial(wingLeft);
  batchGroupByMaterial(wingRight);
  batchGroupByMaterial(
    bodyGroup,
    new Set([headGroup, leftArm, rightArm, wingLeft, wingRight, ...dragonSpinSet])
  );

  const groundRing = buildGroundRing(0x18c8e8);
  root.add(groundRing.mesh);

  const rageAura = buildRageAura(0x18c8e8);
  root.add(rageAura.group);

  return {
    root,
    bodyGroup,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    wingLeft,
    wingRight,
    jaw,
    isHover: true,
    coreMesh,
    coreMat: cyanNeonMat,
    visorMat: magentaNeonMat,
    baseCoreColor: new THREE.Color(0x16c4e0),
    baseVisorColor: new THREE.Color(0xd92684),
    hitFlashMats,
    spinParts,
    rageAura,
    groundRing,
    muzzleLeft: new THREE.Vector3(-2.12, 3.7, 2.9),
    muzzleRight: new THREE.Vector3(2.12, 3.7, 2.9),
    height: 7.0,
  };
}

// ============================================================================
// POOLED LANE HAZARDS (Telegraph Red Danger Strips, Laser Beams, Thrown Orbs/Saws)
// ============================================================================
function createHazardSlot(parentGroup) {
  const group = new THREE.Group();
  group.visible = false;
  parentGroup.add(group);

  // 1) Telegraph flashing red danger strip flat on bridge (grounded contrast, zero milky washout)
  const telegraphGroup = new THREE.Group();
  telegraphGroup.visible = false;
  group.add(telegraphGroup);

  const stripMat = new THREE.MeshBasicMaterial({
    color: 0xd91838,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const stripMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), stripMat);
  stripMesh.rotation.x = -Math.PI / 2;
  stripMesh.position.y = 0.085;
  telegraphGroup.add(stripMesh);

  const borderMat = new THREE.MeshBasicMaterial({
    color: 0xff4566,
    transparent: true,
    opacity: 0.68,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const leftBorder = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 1), borderMat);
  leftBorder.position.y = 0.11;
  const rightBorder = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 1), borderMat);
  rightBorder.position.y = 0.11;
  telegraphGroup.add(leftBorder, rightBorder);

  // Scrolling chevron warning bars along the lane
  const chevrons = [];
  const chevGeo = new THREE.PlaneGeometry(0.72, 0.56);
  for (let i = 0; i < 4; i++) {
    const chev = new THREE.Mesh(chevGeo, borderMat);
    chev.rotation.x = -Math.PI / 2;
    chev.position.y = 0.105;
    telegraphGroup.add(chev);
    chevrons.push(chev);
  }

  // Charging energy orb at boss origin
  const chargeMat = new THREE.MeshBasicMaterial({
    color: 0xe62048,
    transparent: true,
    opacity: 0.58,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const chargeOrb = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), chargeMat);
  telegraphGroup.add(chargeOrb);

  // 2) Active Laser / Shockwave Beam (sleek high-contrast core, restrained bloom)
  const beamGroup = new THREE.Group();
  beamGroup.visible = false;
  group.add(beamGroup);

  const beamCoreMat = new THREE.MeshBasicMaterial({
    color: 0xffd6e0,
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const beamOuterMat = new THREE.MeshBasicMaterial({
    color: 0xd91844,
    transparent: true,
    opacity: 0.5,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const beamCore = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1, 10), beamCoreMat);
  beamCore.rotation.x = Math.PI / 2;
  beamCore.position.y = 1.05;
  beamGroup.add(beamCore);

  const beamOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 1, 12), beamOuterMat);
  beamOuter.rotation.x = Math.PI / 2;
  beamOuter.position.y = 1.05;
  beamGroup.add(beamOuter);

  // Surging ground shockwave arch riding down the laser
  const waveWallMat = new THREE.MeshBasicMaterial({
    color: 0xe62655,
    transparent: true,
    opacity: 0.68,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const waveWall = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.16, 8, 20, Math.PI), waveWallMat);
  waveWall.position.y = 0.12;
  beamGroup.add(waveWall);

  // 3) Thrown Projectile / Rolling Saw / Armored Energy Mortar
  const orbGroup = new THREE.Group();
  orbGroup.visible = false;
  group.add(orbGroup);

  const orbCoreMat = new THREE.MeshStandardMaterial({
    color: 0x8c1628,
    emissive: 0xd91e3e,
    emissiveIntensity: 1.25,
    roughness: 0.26,
    metalness: 0.72,
  });
  const orbRingMat = new THREE.MeshBasicMaterial({
    color: 0xe89624,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const orbSphere = new THREE.Mesh(new THREE.IcosahedronGeometry(0.76, 1), orbCoreMat);
  orbSphere.position.y = 0.95;
  orbGroup.add(orbSphere);

  const orbRing = new THREE.Mesh(new THREE.TorusGeometry(1.04, 0.09, 8, 20), orbRingMat);
  orbRing.rotation.x = Math.PI / 2;
  orbRing.position.y = 0.95;
  orbGroup.add(orbRing);

  // Ground shadow/glow marker beneath projectile
  const orbGlow = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 1.08, 20),
    new THREE.MeshBasicMaterial({
      color: 0xd91c3e,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  orbGlow.rotation.x = -Math.PI / 2;
  orbGlow.position.y = 0.09;
  orbGroup.add(orbGlow);

  return {
    inUse: false,
    id: 0,
    type: 'lane_beam', // 'lane_beam' | 'orb_throw'
    phase: 'telegraph', // 'telegraph' | 'active'
    timer: 0,
    telegraphDuration: 0.75,
    activeDuration: 0.52,
    x: 0,
    y: 1.0,
    z: -24,
    startZ: -24,
    endZ: 4.5,
    speed: 34,
    width: 3.2,
    halfWidth: 1.6,
    radius: 1.5,
    damage: 5,
    hitPlayer: false,
    consumed: false,
    group,
    telegraphGroup,
    stripMesh,
    stripMat,
    leftBorder,
    rightBorder,
    borderMat,
    chevrons,
    chargeOrb,
    chargeMat,
    beamGroup,
    beamCore,
    beamOuter,
    beamCoreMat,
    beamOuterMat,
    waveWall,
    waveWallMat,
    orbGroup,
    orbSphere,
    orbRing,
    orbCoreMat,
    orbRingMat,
  };
}

// ============================================================================
// POOLED MULTI-STAGE DEATH EXPLOSION VFX
// ============================================================================
function createDeathFxPool(parentGroup) {
  const fxGroup = new THREE.Group();
  fxGroup.visible = false;
  parentGroup.add(fxGroup);

  const blastColors = [0xff8c1a, 0xd91c3e, 0x18c8e8, 0xe83396, 0xffd47a];
  const spheres = [];
  const sphereGeo = new THREE.SphereGeometry(1, 14, 12);
  for (let i = 0; i < BLAST_SPHERE_COUNT; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: blastColors[i % blastColors.length],
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(sphereGeo, mat);
    mesh.visible = false;
    fxGroup.add(mesh);
    spheres.push({ mesh, mat, active: false, age: 0, duration: 0.5, maxScale: 4 });
  }

  const rings = [];
  const ringGeo = new THREE.TorusGeometry(1, 0.11, 8, 28);
  const ringColors = [0xe89624, 0xd92684, 0x18c8e8, 0x9ad926, 0xffd47a];
  for (let i = 0; i < BLAST_RING_COUNT; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: ringColors[i % ringColors.length],
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.visible = false;
    fxGroup.add(mesh);
    rings.push({ mesh, mat, active: false, age: 0, duration: 0.65, maxScale: 12 });
  }

  const debris = [];
  const debrisGeo = makeChamferPlateGeo(0.52, 0.36, 0.46, 0.08, 0.03);
  for (let i = 0; i < DEBRIS_COUNT; i++) {
    const mat = new THREE.MeshStandardMaterial({
      color: i % 3 === 0 ? 0x8c1624 : i % 3 === 1 ? 0x252a34 : 0xc8962e,
      emissive: i % 2 === 0 ? 0x7a2208 : 0x16060c,
      emissiveIntensity: 0.45,
      roughness: 0.36,
      metalness: 0.72,
    });
    const mesh = new THREE.Mesh(debrisGeo, mat);
    mesh.visible = false;
    fxGroup.add(mesh);
    debris.push({
      mesh,
      mat,
      active: false,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      rz: 0,
    });
  }

  return { group: fxGroup, spheres, rings, debris };
}

// ============================================================================
// MAIN FACTORY
// ============================================================================
export function createBoss({ scene, state, events, config = {}, onSummon = null } = {}) {
  const bridgeCfg = config?.BRIDGE || DEFAULT_BRIDGE;
  const bossTypesCfg = config?.BOSS_TYPES || DEFAULT_BOSS_TYPES;
  const laneOptions = Array.isArray(bridgeCfg.laneX) && bridgeCfg.laneX.length >= 2
    ? bridgeCfg.laneX
    : [-2.4, 2.4];
  const clampX = Number.isFinite(bridgeCfg.clampX) ? bridgeCfg.clampX : 4.0;

  const group = new THREE.Group();
  group.name = 'BridgeRush_BossRoot';
  if (scene) {
    scene.add(group);
  }

  // Lazy-cached 3D boss rigs (zero leak across levels/retries)
  const modelCache = new Map();
  function getOrCreateRig(archetypeId, def) {
    if (modelCache.has(archetypeId)) {
      return modelCache.get(archetypeId);
    }
    let rig;
    if (archetypeId === 'crimson_mech') {
      rig = buildCrimsonMech(def);
    } else if (archetypeId === 'saw_juggernaut') {
      rig = buildSawJuggernaut(def);
    } else {
      rig = buildCyberDragon(def);
    }
    rig.root.visible = false;
    group.add(rig.root);
    modelCache.set(archetypeId, rig);
    return rig;
  }

  // Pooled hazards + death explosion VFX
  const hazardSlots = [];
  for (let i = 0; i < HAZARD_POOL_SIZE; i++) {
    hazardSlots.push(createHazardSlot(group));
  }
  const deathFx = createDeathFxPool(group);

  let nextBossId = 1;
  let nextHazardId = 1;
  let activeBoss = null;
  let activeRig = null;

  // Pre-allocated descriptor arrays returned by getters
  const activeHazardsOut = [];
  const allHazardsOut = [];

  function resolveBossDef(levelNum) {
    const lvl = Math.max(1, Math.floor(Number(levelNum) || 1));
    let key;
    if (lvl === 1) {
      key = 'crimson_mech';
    } else if (lvl === 2) {
      key = 'saw_juggernaut';
    } else {
      key = 'cyber_dragon';
    }

    const base = {
      ...DEFAULT_BOSS_TYPES[key],
      ...(bossTypesCfg[key] || {}),
    };

    // Scale smoothly across Levels 1..5 and Endless 6+
    const extraLevels = Math.max(0, lvl - base.level);
    const hpScale = lvl <= 3 ? 1 : Math.pow(1.42, lvl - 3);
    const baseHpScaled = Math.round((base.baseHp || 6500) * hpScale);
    const scale = Math.min(1.36, (base.scale || 1.0) + extraLevels * 0.04);

    // Compute balanced boss HP so active squads (30-120 soldiers across any weapon tier
    // & Drive Overdrive levels) hit a thrilling 8-13s TTK while shop upgrades speed up kills!
    const squadCount = state && Number.isFinite(state.squadCount) ? state.squadCount : 1;
    const weaponsCfg = config?.WEAPONS;
    const weaponCfg = weaponsCfg && state?.weaponId ? weaponsCfg[state.weaponId] : null;
    const unitDps = weaponCfg
      ? (weaponCfg.damage || 10) * (weaponCfg.pellets || 1) * (weaponCfg.fireRate || 3.5)
      : 35;
    const driveTiers = Array.isArray(config?.DRIVE_TIERS) ? config.DRIVE_TIERS : null;
    const driveIdx = state && Number.isFinite(state.driveLevel) ? Math.floor(state.driveLevel) : 0;
    const driveFireMult =
      driveIdx > 0 && driveTiers && driveTiers[driveIdx - 1]
        ? driveTiers[driveIdx - 1].fireRateMult || 1
        : driveIdx >= 2
          ? 1.32
          : driveIdx === 1
            ? 1.16
            : 1.0;
    const weaponBossEff =
      state?.weaponId === 'shotgun'
        ? 0.76
        : state?.weaponId === 'flamethrower'
          ? 0.86
          : 1.0;
    const effectiveDriveMult = 1 + (driveFireMult - 1) * 0.45;
    const baselineDps = clamp(squadCount, 12, 120) * unitDps * weaponBossEff * effectiveDriveMult * 0.74;
    const targetKillSec = 9.7 + Math.min(1.5, (lvl - 1) * 0.38);
    const adaptiveHp = baselineDps * targetKillSec;
    const maxHpCap = Math.round(baseHpScaled * 24);
    const maxHp = Math.round(clamp(adaptiveHp, baseHpScaled, maxHpCap) / 50) * 50;

    let ruName = base.ruName;
    if (lvl === 4) {
      ruName = 'МЕГА-ТАНК КИБЕР-ДРАКОН';
    } else if (lvl >= 5) {
      ruName = `КИБЕР-ДРАКОН MK-${lvl - 2}`;
    }

    return {
      ...base,
      archetypeId: key,
      level: lvl,
      ruName,
      maxHp,
      scale,
      // Aggressive Adrenaline-pass strafing speed & punchy 0.75s telegraph barrage cadence
      speed: (base.speed || 3.2) * 1.35 + extraLevels * 0.28,
      attackInterval: Math.max(1.7, (base.attackInterval || 3.0) * 0.76 - extraLevels * 0.08),
      rageAttackInterval: Math.max(1.85, (base.rageAttackInterval || 2.0) * 0.96 - extraLevels * 0.04),
      telegraphDuration: Math.min(0.75, Math.max(0.68, base.telegraphDuration || 0.75)),
      hazardDamage: Math.min(8, Math.round((base.hazardDamage || 5) + extraLevels * 1.0)),
      contactDamage: Math.round((base.contactDamage || 30) + extraLevels * 6),
      coins: Math.round((base.coins || 80) * (1 + extraLevels * 0.35)),
      score: Math.round((base.score || 1000) * (1 + extraLevels * 0.4)),
    };
  }

  function clearHazards() {
    for (let i = 0; i < hazardSlots.length; i++) {
      const h = hazardSlots[i];
      h.inUse = false;
      h.hitPlayer = false;
      h.consumed = false;
      h.group.visible = false;
      h.telegraphGroup.visible = false;
      h.beamGroup.visible = false;
      h.orbGroup.visible = false;
    }
  }

  function clearDeathFx() {
    deathFx.group.visible = false;
    for (let i = 0; i < deathFx.spheres.length; i++) {
      deathFx.spheres[i].active = false;
      deathFx.spheres[i].mesh.visible = false;
    }
    for (let i = 0; i < deathFx.rings.length; i++) {
      deathFx.rings[i].active = false;
      deathFx.rings[i].mesh.visible = false;
    }
    for (let i = 0; i < deathFx.debris.length; i++) {
      deathFx.debris[i].active = false;
      deathFx.debris[i].mesh.visible = false;
    }
  }

  function resetRigTransforms(rig) {
    if (!rig) return;
    rig.root.position.set(0, 0, SPAWN_Z);
    rig.root.rotation.set(0, 0, 0);
    rig.bodyGroup.rotation.set(0, 0, 0);
    rig.headGroup.rotation.set(0, 0, 0);
    rig.leftArm.rotation.set(0, 0, 0);
    rig.rightArm.rotation.set(0, 0, 0);
    rig.leftLeg.rotation.set(0, 0, 0);
    rig.rightLeg.rotation.set(0, 0, 0);
    if (rig.wingLeft) rig.wingLeft.rotation.set(0, 0, 0);
    if (rig.wingRight) rig.wingRight.rotation.set(0, 0, 0);
    if (rig.jaw) rig.jaw.rotation.set(0, 0, 0);
    rig.rageAura.group.visible = false;
    rig.coreMat.color.copy(rig.baseCoreColor);
    rig.coreMat.emissive.copy(rig.baseCoreColor);
    rig.coreMat.emissiveIntensity = 1.35;
    rig.visorMat.emissive.copy(rig.baseVisorColor);
    rig.visorMat.emissiveIntensity = 1.55;
    for (let i = 0; i < rig.hitFlashMats.length; i++) {
      const entry = rig.hitFlashMats[i];
      entry.mat.emissive.copy(entry.baseEmissive);
      entry.mat.emissiveIntensity = entry.baseEmissiveIntensity;
    }
  }

  function hideAllRigs() {
    for (const rig of modelCache.values()) {
      rig.root.visible = false;
    }
  }

  function syncStateFromBoss() {
    if (!state) return;
    if (activeBoss && (activeBoss.alive || activeBoss.phase === 'dying')) {
      state.bossActive = true;
      state.bossHp = Math.max(0, Math.ceil(activeBoss.hp));
      state.bossMaxHp = activeBoss.maxHp;
      state.bossName = activeBoss.ruName;
      state.bossRage = activeBoss.inRage;
    } else {
      state.bossActive = false;
      state.bossHp = 0;
      state.bossMaxHp = 1;
      state.bossName = '';
      state.bossRage = false;
    }
  }

  function spawnBlastSphere(index, x, y, z, maxScale, duration) {
    const s = deathFx.spheres[index % deathFx.spheres.length];
    s.active = true;
    s.age = 0;
    s.duration = duration;
    s.maxScale = maxScale;
    s.mesh.position.set(x, y, z);
    s.mesh.scale.setScalar(0.35);
    s.mat.opacity = 0.72;
    s.mesh.visible = true;
    deathFx.group.visible = true;
  }

  function spawnBlastRing(index, x, y, z, maxScale, duration, tiltX = Math.PI / 2, tiltZ = 0) {
    const r = deathFx.rings[index % deathFx.rings.length];
    r.active = true;
    r.age = 0;
    r.duration = duration;
    r.maxScale = maxScale;
    r.mesh.position.set(x, y, z);
    r.mesh.rotation.set(tiltX, 0, tiltZ);
    r.mesh.scale.setScalar(0.4);
    r.mat.opacity = 0.56;
    r.mesh.visible = true;
    deathFx.group.visible = true;
  }

  function launchDeathDebris(cx, cy, cz) {
    deathFx.group.visible = true;
    for (let i = 0; i < deathFx.debris.length; i++) {
      const d = deathFx.debris[i];
      const angle = (i / deathFx.debris.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const spd = 6 + Math.random() * 9;
      d.active = true;
      d.mesh.position.set(
        cx + (Math.random() - 0.5) * 2.2,
        cy + 1.2 + Math.random() * 3.0,
        cz + (Math.random() - 0.5) * 1.6
      );
      d.mesh.scale.setScalar(0.75 + Math.random() * 0.85);
      d.vx = Math.cos(angle) * spd;
      d.vy = 6 + Math.random() * 9;
      d.vz = Math.sin(angle) * spd * 0.65;
      d.rx = (Math.random() - 0.5) * 10;
      d.ry = (Math.random() - 0.5) * 10;
      d.rz = (Math.random() - 0.5) * 10;
      d.mesh.visible = true;
    }
  }

  function acquireHazardSlot() {
    for (let i = 0; i < hazardSlots.length; i++) {
      if (!hazardSlots[i].inUse) return hazardSlots[i];
    }
    return null;
  }

  function startLaneAttack(overrideLaneX = null, overrideType = null) {
    if (!activeBoss || !activeBoss.alive) return false;
    const slot = acquireHazardSlot();
    if (!slot) return false;

    // Choose a fair dodgeable lane so player always has ample room on the bridge
    let targetLaneX;
    if (overrideLaneX !== null) {
      targetLaneX = overrideLaneX;
    } else {
      const squadX = state && Number.isFinite(state.squadX) ? state.squadX : 0;
      // 65% track player's current half-lane, 35% alternate lane/center for dynamic pacing
      if (Math.random() < 0.65) {
        if (Math.abs(squadX) < 0.9 && activeBoss.inRage) {
          targetLaneX = 0;
        } else {
          targetLaneX = squadX >= 0 ? laneOptions[1] : laneOptions[0];
        }
      } else {
        const candidates = activeBoss.inRage ? [laneOptions[0], 0, laneOptions[1]] : laneOptions;
        targetLaneX = candidates[Math.floor(Math.random() * candidates.length)];
      }
      // Avoid picking the exact same lane twice if another slot is already telegraphing there
      for (let i = 0; i < hazardSlots.length; i++) {
        const other = hazardSlots[i];
        if (other.inUse && Math.abs(other.x - targetLaneX) < 1.2) {
          targetLaneX = targetLaneX >= 0 ? laneOptions[0] : laneOptions[1];
          break;
        }
      }
    }

    const attackType =
      overrideType ||
      (activeBoss.attackCounter % 2 === 0 ? 'lane_beam' : 'orb_throw');
    activeBoss.attackCounter++;

    const isBeam = attackType === 'lane_beam';
    const laneWidth = isBeam ? 3.2 : 2.5;
    const telegraphDur = activeBoss.inRage
      ? Math.max(0.68, activeBoss.def.telegraphDuration * 0.92)
      : activeBoss.def.telegraphDuration;

    slot.inUse = true;
    slot.id = nextHazardId++;
    slot.type = attackType;
    slot.phase = 'telegraph';
    slot.timer = 0;
    slot.telegraphDuration = telegraphDur;
    slot.activeDuration = isBeam ? 0.52 : 1.35;
    slot.x = clamp(targetLaneX, -clampX + 1.2, clampX - 1.2);
    slot.y = 1.0;
    slot.startZ = activeBoss.z + 1.8;
    slot.endZ = 4.5;
    slot.z = slot.startZ;
    slot.speed = isBeam ? 56 : (activeBoss.inRage ? 41 : 34);
    slot.width = laneWidth;
    slot.halfWidth = laneWidth * 0.5;
    slot.radius = laneWidth * 0.48;
    slot.damage = activeBoss.def.hazardDamage;
    slot.hitPlayer = false;
    slot.consumed = false;

    // Position and show red flashing danger strip immediately
    const stripLen = Math.max(4, slot.endZ - slot.startZ);
    const midZ = (slot.startZ + slot.endZ) * 0.5;

    slot.group.visible = true;
    slot.telegraphGroup.visible = true;
    slot.beamGroup.visible = false;
    slot.orbGroup.visible = false;

    slot.stripMesh.position.set(slot.x, 0.085, midZ);
    slot.stripMesh.scale.set(slot.width, stripLen, 1);

    slot.leftBorder.position.set(slot.x - slot.halfWidth, 0.11, midZ);
    slot.leftBorder.scale.set(1, 1, stripLen);

    slot.rightBorder.position.set(slot.x + slot.halfWidth, 0.11, midZ);
    slot.rightBorder.scale.set(1, 1, stripLen);

    for (let i = 0; i < slot.chevrons.length; i++) {
      slot.chevrons[i].scale.set(slot.width * 0.82, 1, 1);
    }

    slot.chargeOrb.position.set(activeBoss.x, 3.1 * activeBoss.scale, activeBoss.z + 2.2);
    slot.chargeOrb.scale.setScalar(0.25);

    // Trigger boss wind-up pose
    activeBoss.telegraphPoseTimer = telegraphDur;
    activeBoss.telegraphTargetX = slot.x;
    syncBossTelegraphField();

    return true;
  }

  function syncBossTelegraphField() {
    if (!activeBoss) return;
    let firstTelegraph = null;
    for (let i = 0; i < hazardSlots.length; i++) {
      const s = hazardSlots[i];
      if (s.inUse && s.phase === 'telegraph') {
        firstTelegraph = {
          id: s.id,
          type: s.type,
          active: true,
          damaging: false,
          isTelegraph: true,
          state: 'telegraph',
          x: s.x,
          y: s.y,
          z: s.z,
          zMin: s.startZ,
          zMax: s.endZ,
          width: s.width,
          halfWidth: s.halfWidth,
          radius: s.radius,
          damage: s.damage,
        };
        break;
      }
    }
    activeBoss.telegraph = firstTelegraph;
  }

  function updateHazards(dt) {
    for (let i = 0; i < hazardSlots.length; i++) {
      const h = hazardSlots[i];
      if (!h.inUse) continue;

      h.timer += dt;

      if (h.phase === 'telegraph') {
        const progress = clamp(h.timer / h.telegraphDuration, 0, 1);
        const flash = 0.5 + 0.5 * Math.sin(h.timer * (28 + progress * 26));

        // Update strip back edge to follow boss if boss moved forward slightly
        if (activeBoss && activeBoss.alive) {
          h.startZ = activeBoss.z + 1.8;
          const stripLen = Math.max(4, h.endZ - h.startZ);
          const midZ = (h.startZ + h.endZ) * 0.5;
          h.stripMesh.position.set(h.x, 0.085, midZ);
          h.stripMesh.scale.set(h.width, stripLen, 1);
          h.leftBorder.position.set(h.x - h.halfWidth, 0.11, midZ);
          h.leftBorder.scale.set(1, 1, stripLen);
          h.rightBorder.position.set(h.x + h.halfWidth, 0.11, midZ);
          h.rightBorder.scale.set(1, 1, stripLen);

          // Scrolling warning chevrons moving rapidly from boss toward player (+Z)
          for (let c = 0; c < h.chevrons.length; c++) {
            const frac = ((c / h.chevrons.length) + h.timer * 2.55) % 1;
            const cz = lerp(h.startZ + 0.8, h.endZ - 0.5, frac);
            h.chevrons[c].position.set(h.x, 0.105, cz);
          }

          // Charge orb pulses & grows at boss weapon
          h.chargeOrb.position.set(
            lerp(activeBoss.x, h.x, 0.35),
            2.9 * activeBoss.scale,
            activeBoss.z + 2.3
          );
          const orbScale = 0.35 + progress * 1.35 + flash * 0.2;
          h.chargeOrb.scale.setScalar(orbScale);
          h.chargeMat.opacity = 0.5 + progress * 0.5;
        }

        // Flash red danger strip cleanly without milky washout
        h.stripMat.opacity = 0.16 + flash * (0.24 + progress * 0.14);
        h.borderMat.opacity = 0.42 + flash * 0.36;
        _tmpColor.setHex(progress > 0.72 && flash > 0.65 ? 0xff5a75 : 0xd91838);
        h.stripMat.color.copy(_tmpColor);

        if (h.timer >= h.telegraphDuration) {
          // Transition from telegraph -> LIVE ATTACK!
          h.phase = 'active';
          h.timer = 0;
          h.z = h.startZ;
          h.telegraphGroup.visible = false;

          if (activeBoss) {
            activeBoss.fireRecoilTimer = 0.28;
          }
          events?.emit('shake', { amount: h.type === 'lane_beam' ? 0.32 : 0.2, duration: 0.18 });

          if (h.type === 'lane_beam') {
            const beamLen = Math.max(4, h.endZ - h.startZ);
            const midZ = (h.startZ + h.endZ) * 0.5;
            h.beamGroup.visible = true;
            h.beamCore.position.set(h.x, 1.05, midZ);
            h.beamCore.scale.set(1, beamLen, 1);
            h.beamOuter.position.set(h.x, 1.05, midZ);
            h.beamOuter.scale.set(1, beamLen, 1);
            h.waveWall.position.set(h.x, 0.12, h.startZ);
            h.waveWall.scale.set(h.width * 0.46, 1.1, 1);
            h.beamCoreMat.opacity = 0.82;
            h.beamOuterMat.opacity = 0.5;
            h.waveWallMat.opacity = 0.68;
          } else {
            h.orbGroup.visible = true;
            h.orbGroup.position.set(h.x, 0, h.startZ);
            h.orbSphere.rotation.set(0, 0, 0);
          }
        }
      } else {
        // Active hazard moving / sweeping down lane
        if (h.type === 'lane_beam') {
          h.z = Math.min(h.endZ + 1.5, h.z + h.speed * dt);
          const fade = clamp(1 - h.timer / h.activeDuration, 0, 1);
          const pulse = 0.85 + 0.28 * Math.sin(h.timer * 48);

          h.beamCore.scale.x = pulse * fade;
          h.beamCore.scale.z = pulse * fade;
          h.beamOuter.scale.x = (1.05 + (1 - fade) * 0.45) * pulse;
          h.beamOuter.scale.z = (1.05 + (1 - fade) * 0.45) * pulse;
          h.beamCoreMat.opacity = fade * 0.82;
          h.beamOuterMat.opacity = fade * 0.5;
          h.waveWall.position.set(h.x, 0.12, h.z);
          h.waveWallMat.opacity = fade * 0.68;

          if (h.timer >= h.activeDuration) {
            h.inUse = false;
            h.group.visible = false;
            h.beamGroup.visible = false;
          }
        } else {
          // Thrown spinning energy orb / flying saw rolling down the lane
          h.z += h.speed * dt;
          h.orbGroup.position.set(h.x, 0, h.z);
          h.orbSphere.rotation.x += dt * 11;
          h.orbSphere.rotation.y += dt * 6;
          h.orbRing.rotation.z += dt * 15;
          const bob = Math.abs(Math.sin(h.timer * 14)) * 0.22;
          h.orbSphere.position.y = 0.95 + bob;
          h.orbRing.position.y = 0.95 + bob;

          if (h.z >= h.endZ + 2.5 || h.consumed || h.timer >= 3.5) {
            h.inUse = false;
            h.group.visible = false;
            h.orbGroup.visible = false;
          }
        }
      }
    }
    syncBossTelegraphField();
  }

  function enterRagePhase() {
    if (!activeBoss || activeBoss.inRage || !activeBoss.alive) return;
    activeBoss.inRage = true;
    activeBoss.bossPhase = 2;
    activeBoss.attackCooldown = Math.min(activeBoss.attackCooldown, 0.55);
    activeBoss.strafeHoldTimer = 0;

    if (activeRig) {
      activeRig.rageAura.group.visible = true;
    }

    syncStateFromBoss();

    // Shockwave burst around boss as it goes into Rage overdrive
    spawnBlastRing(3, activeBoss.x, 0.35, activeBoss.z, 10.5, 0.55, Math.PI / 2, 0);

    events?.emit('boss:phase', {
      boss: activeBoss,
      id: activeBoss.id,
      phase: 2,
      rage: true,
      name: activeBoss.name,
      ruName: activeBoss.ruName,
      text: 'ЯРОСТЬ БОССА!',
      hp: activeBoss.hp,
      maxHp: activeBoss.maxHp,
      x: activeBoss.x,
      y: activeBoss.y,
      z: activeBoss.z,
    });

    // Summon an aggressive mini escort pack of 4–6 red runners charging out from the boss!
    const escortCount = clamp(4 + Math.min(2, activeBoss.level - 1), 4, 6);
    const summonX = clamp(activeBoss.x, -2.0, 2.0);
    const summonZ = Math.min(-18, activeBoss.z + 2.5);
    const summonPayload = {
      type: 'runner',
      count: escortCount,
      x: summonX,
      centerX: summonX,
      z: summonZ,
      spreadX: 2.7,
      spreadZ: 2.4,
      formation: 'wedge',
      hpMult: 1 + Math.max(0, activeBoss.level - 1) * 0.2,
      source: 'boss_rage',
      boss: activeBoss,
      bossId: activeBoss.id,
      level: activeBoss.level,
    };
    events?.emit('boss:summon', summonPayload);
    if (typeof onSummon === 'function') {
      try {
        onSummon(summonPayload);
      } catch (err) {
        console.error('[Boss] onSummon callback error:', err);
      }
    }

    events?.emit('shake', { amount: 0.65, hitStop: 0.04 });
  }

  function triggerBossDeath() {
    if (!activeBoss || !activeBoss.alive) return;
    activeBoss.alive = false;
    activeBoss.active = false;
    activeBoss.phase = 'dying';
    activeBoss.hp = 0;
    activeBoss.deathTimer = 0;
    activeBoss.deathStage = 0;
    activeBoss.pendingBarrages.length = 0;

    // Immediately clear hazards so dead boss never hurts player
    clearHazards();

    const coinMult = state && Number.isFinite(state.coinMult) ? state.coinMult : 1;
    const rewardCoins = Math.round(activeBoss.def.coins * coinMult);
    const rewardScore = activeBoss.def.score;

    if (state) {
      state.bossHp = 0;
      state.kills = (state.kills || 0) + 1;
      state.score = (state.score || 0) + rewardScore;
      state.runCoins = (state.runCoins || 0) + rewardCoins;
      state.coins = (state.coins || 0) + rewardCoins;
    }

    // Burst 1/5 (immediate core breach) + hitStop + 0.35x slow-mo cue!
    spawnBlastSphere(0, activeBoss.x, 3.0 * activeBoss.scale, activeBoss.z + 1.0, 4.2, 0.48);
    spawnBlastRing(0, activeBoss.x, 2.2 * activeBoss.scale, activeBoss.z, 10.5, 0.56, Math.PI / 2, 0.12);

    events?.emit('boss:kill', {
      boss: activeBoss,
      id: activeBoss.id,
      type: activeBoss.archetypeId,
      name: activeBoss.name,
      ruName: activeBoss.ruName,
      text: 'БОСС ПОВЕРЖЕН!',
      level: activeBoss.level,
      x: activeBoss.x,
      y: 2.8 * activeBoss.scale,
      z: activeBoss.z,
      coins: rewardCoins,
      score: rewardScore,
      slowMo: true,
      slowMoScale: 0.35,
      slowMoDuration: 0.55,
    });
    events?.emit('shake', { amount: 0.78, hitStop: 0.045 });
  }

  function updateDeathSequence(dt) {
    if (!activeBoss || activeBoss.phase !== 'dying') return;

    activeBoss.deathTimer += dt;
    const t = activeBoss.deathTimer;
    // Dramatic 0.35x slow-mo motion during initial detonation window (avoids double-slowing if loop already scales dt)
    const fxDt = t < 0.65 ? (dt < 0.01 ? dt * 0.78 : dt * 0.35) : dt;

    // Epic 5-Burst Chain Detonation with staggered hitStops!
    if (activeBoss.deathStage === 0 && t >= 0.16) {
      // Burst 2/5: Left weapon / cannon detonation
      activeBoss.deathStage = 1;
      spawnBlastSphere(1, activeBoss.x - 2.0, 3.4 * activeBoss.scale, activeBoss.z + 0.9, 3.9, 0.46);
      spawnBlastRing(1, activeBoss.x - 1.4, 3.0 * activeBoss.scale, activeBoss.z + 0.4, 9.2, 0.54, Math.PI * 0.38, 0.35);
      events?.emit('shake', { amount: 0.56, hitStop: 0.022 });
    } else if (activeBoss.deathStage === 1 && t >= 0.34) {
      // Burst 3/5: Right weapon / saw detonation
      activeBoss.deathStage = 2;
      spawnBlastSphere(2, activeBoss.x + 2.0, 3.2 * activeBoss.scale, activeBoss.z + 0.7, 4.2, 0.48);
      spawnBlastRing(2, activeBoss.x + 1.4, 2.8 * activeBoss.scale, activeBoss.z + 0.2, 11.2, 0.58, Math.PI * 0.44, -0.32);
      events?.emit('shake', { amount: 0.64, hitStop: 0.024 });
    } else if (activeBoss.deathStage === 2 && t >= 0.56) {
      // Burst 4/5: Upper reactor & armor blow-off + 22 debris chunks
      activeBoss.deathStage = 3;
      spawnBlastSphere(3, activeBoss.x, 4.0 * activeBoss.scale, activeBoss.z + 0.5, 5.8, 0.54);
      spawnBlastRing(3, activeBoss.x, 3.2 * activeBoss.scale, activeBoss.z, 13.5, 0.62, Math.PI * 0.52, 0.18);
      launchDeathDebris(activeBoss.x, 0.8, activeBoss.z);
      events?.emit('shake', { amount: 0.76, hitStop: 0.032 });
    } else if (activeBoss.deathStage === 3 && t >= 0.84) {
      // Burst 5/5: MASSIVE FINAL CORE NOVA DETONATION!
      activeBoss.deathStage = 4;
      spawnBlastSphere(4, activeBoss.x, 3.2 * activeBoss.scale, activeBoss.z, 8.6, 0.62);
      spawnBlastSphere(5, activeBoss.x, 2.4 * activeBoss.scale, activeBoss.z + 0.8, 6.4, 0.52);
      spawnBlastRing(4, activeBoss.x, 1.8 * activeBoss.scale, activeBoss.z, 18.0, 0.68, Math.PI / 2, 0.06);
      spawnBlastRing(0, activeBoss.x, 3.2 * activeBoss.scale, activeBoss.z, 13.5, 0.58, Math.PI * 0.22, -0.25);
      events?.emit('shake', { amount: 1.0, hitStop: 0.055 });
      if (activeRig) {
        activeRig.root.visible = false;
      }
    }

    // Animate staggering, molten flash, collapse, and dissolve before final blast
    if (activeRig && activeRig.root.visible) {
      const shakeAmp = 0.25 + t * 0.35;
      activeRig.root.position.set(
        activeBoss.x + (Math.random() - 0.5) * shakeAmp,
        Math.max(0, activeBoss.y - t * 0.7),
        activeBoss.z - t * 1.1
      );
      activeRig.bodyGroup.rotation.x = -t * 0.65;
      activeRig.bodyGroup.rotation.z = Math.sin(t * 28) * 0.14;
      activeRig.leftArm.rotation.x = -0.8 - t * 0.9;
      activeRig.rightArm.rotation.x = -0.8 - t * 0.9;

      const meltFlash = 0.5 + 0.5 * Math.sin(t * 42);
      for (let i = 0; i < activeRig.hitFlashMats.length; i++) {
        const entry = activeRig.hitFlashMats[i];
        entry.mat.emissive.setHex(meltFlash > 0.5 ? 0xffaa33 : 0xff2b55);
        entry.mat.emissiveIntensity = 1.4 + meltFlash * 2.0;
      }

      if (t > 0.62) {
        const shrink = clamp(1 - (t - 0.62) / 0.22, 0.01, 1);
        activeRig.root.scale.setScalar(activeBoss.scale * shrink);
      }
    }

    updateFxPool(fxDt);

    // Complete death & victory trigger
    if (t >= DEATH_DURATION) {
      const killedLevel = activeBoss.level;
      const killedName = activeBoss.ruName;
      clearDeathFx();
      hideAllRigs();
      activeBoss = null;
      activeRig = null;
      syncStateFromBoss();

      // Emit level:complete in campaign mode if game.js/levels.js has not already transitioned phase
      if (!state || (state.mode !== 'endless' && state.phase === 'playing')) {
        events?.emit('level:complete', {
          level: killedLevel,
          bossName: killedName,
          score: state?.score || 0,
          coins: state?.runCoins || 0,
        });
      }
    }
  }

  function updateFxPool(fxDt) {
    if (!deathFx.group.visible) return;
    let anyActive = false;

    // Update explosion spheres
    for (let i = 0; i < deathFx.spheres.length; i++) {
      const s = deathFx.spheres[i];
      if (!s.active) continue;
      s.age += fxDt;
      const p = clamp(s.age / s.duration, 0, 1);
      const easeOut = 1 - Math.pow(1 - p, 3);
      s.mesh.scale.setScalar(0.35 + easeOut * s.maxScale);
      s.mat.opacity = (1 - p) * 0.72;
      if (p >= 1) {
        s.active = false;
        s.mesh.visible = false;
      } else {
        anyActive = true;
      }
    }

    // Update explosion shockwave rings (used for death chain bursts, Rage entry, & Breach slams)
    for (let i = 0; i < deathFx.rings.length; i++) {
      const r = deathFx.rings[i];
      if (!r.active) continue;
      r.age += fxDt;
      const p = clamp(r.age / r.duration, 0, 1);
      const easeOut = 1 - Math.pow(1 - p, 2);
      r.mesh.scale.setScalar(0.4 + easeOut * r.maxScale);
      r.mat.opacity = (1 - p) * 0.56;
      if (p >= 1) {
        r.active = false;
        r.mesh.visible = false;
      } else {
        anyActive = true;
      }
    }

    // Update flying armored debris chunks
    for (let i = 0; i < deathFx.debris.length; i++) {
      const d = deathFx.debris[i];
      if (!d.active) continue;
      anyActive = true;
      d.vy -= 22 * fxDt;
      d.mesh.position.x += d.vx * fxDt;
      d.mesh.position.y += d.vy * fxDt;
      d.mesh.position.z += d.vz * fxDt;
      if (d.mesh.position.y < 0.25) {
        d.mesh.position.y = 0.25;
        d.vy = Math.abs(d.vy) * 0.35;
        d.vx *= 0.72;
        d.vz *= 0.72;
      }
      d.mesh.rotation.x += d.rx * fxDt;
      d.mesh.rotation.y += d.ry * fxDt;
      d.mesh.rotation.z += d.rz * fxDt;
    }

    if (!anyActive) {
      deathFx.group.visible = false;
    }
  }

  function applyBreachDamage() {
    if (!activeBoss || !activeBoss.alive || !state) return;
    if (state.phase && state.phase !== 'playing') return;
    const prevCount = Number.isFinite(state.squadCount) ? Math.max(0, state.squadCount) : 0;
    const contactDmg = Math.max(
      activeBoss.def.contactDamage || 30,
      Math.ceil(Math.max(1, prevCount) * 0.55)
    );
    const nextCount = Math.max(0, prevCount - contactDmg);
    const dealt = prevCount - nextCount;
    state.squadCount = nextCount;

    activeBoss.fireRecoilTimer = 0.35;
    spawnBlastRing(0, activeBoss.x, 0.35, -0.5, 6.5, 0.45, Math.PI / 2, 0);

    events?.emit('player:hit', {
      damage: dealt || contactDmg,
      source: 'boss_breach',
      x: state.squadX || 0,
      y: 1.0,
      z: 0,
    });
    events?.emit('squad:change', {
      count: nextCount,
      delta: -dealt,
      source: 'boss_breach',
    });
    events?.emit('shake', { amount: 0.85, duration: 0.38 });
    events?.emit('popup', {
      x: state.squadX || 0,
      y: 3.4,
      z: 0,
      text: `-${dealt || contactDmg} РАЗДАВЛЕН!`,
      color: '#ff2b55',
      scale: 1.5,
    });

    if (nextCount <= 0) {
      if (state.phase === 'playing') {
        state.phase = 'gameover';
      }
      events?.emit('game:over', {
        reason: 'boss_breach',
        level: activeBoss.level,
        score: state.score || 0,
      });
    }
  }

  function animateRig(dt) {
    if (!activeBoss || !activeRig || !activeBoss.alive) return;

    const rig = activeRig;
    const t = activeBoss.elapsed;
    const isEntering = activeBoss.phase === 'entering';
    const paceRate = activeBoss.inRage ? 1.45 : 1.0;

    // 1) Hit recoil & hit flash decay (rate-limited pulses so armor details stay vivid under rapid fire)
    if (activeBoss.hitRecoil > 0) {
      activeBoss.hitRecoil = Math.max(0, activeBoss.hitRecoil - dt * 3.2);
    }
    if (activeBoss.hitFlashCooldown > 0) {
      activeBoss.hitFlashCooldown = Math.max(0, activeBoss.hitFlashCooldown - dt);
    }
    if (activeBoss.hitFlashTimer > 0) {
      activeBoss.hitFlashTimer = Math.max(0, activeBoss.hitFlashTimer - dt);
      const flashAlpha = clamp(activeBoss.hitFlashTimer / 0.055, 0, 1);
      for (let i = 0; i < rig.hitFlashMats.length; i++) {
        const entry = rig.hitFlashMats[i];
        entry.mat.emissive.copy(entry.baseEmissive).lerp(_hitFlashColor, flashAlpha * 0.44);
        entry.mat.emissiveIntensity = lerp(entry.baseEmissiveIntensity, 0.52, flashAlpha);
      }
    } else if (activeBoss.hitFlashDirty) {
      activeBoss.hitFlashDirty = false;
      for (let i = 0; i < rig.hitFlashMats.length; i++) {
        const entry = rig.hitFlashMats[i];
        entry.mat.emissive.copy(entry.baseEmissive);
        entry.mat.emissiveIntensity = entry.baseEmissiveIntensity;
      }
    }

    // 2) Walk / Hover locomotion
    activeBoss.walkCycle += dt * (isEntering ? 7.2 : 4.2 * paceRate);
    const stepSin = Math.sin(activeBoss.walkCycle);
    const stepBob = rig.isHover
      ? 0.25 + Math.sin(t * 3.8 * paceRate) * 0.22
      : Math.abs(stepSin) * (isEntering ? 0.36 : 0.16);

    // Subtle stomp micro-shake during entrance march
    if (isEntering && !rig.isHover) {
      const prevSin = Math.sin(activeBoss.walkCycle - dt * 7.2);
      if ((prevSin > 0 && stepSin <= 0) || (prevSin < 0 && stepSin >= 0)) {
        events?.emit('shake', { amount: 0.12, duration: 0.1 });
      }
    }

    if (rig.isHover) {
      rig.leftLeg.position.y = 0.95 + Math.sin(t * 4.5) * 0.08;
      rig.rightLeg.position.y = 0.95 + Math.sin(t * 4.5 + 0.8) * 0.08;
    } else {
      const legAmp = isEntering ? 0.48 : 0.22;
      rig.leftLeg.rotation.x = stepSin * legAmp;
      rig.rightLeg.rotation.x = -stepSin * legAmp;
    }

    // 3) Root position + micro squash recoil
    const recoilZ = -activeBoss.hitRecoil * 0.65;
    const squashY = 1 - activeBoss.hitRecoil * 0.07;
    const squashXZ = 1 + activeBoss.hitRecoil * 0.05;
    rig.root.position.set(activeBoss.x, activeBoss.y + stepBob, activeBoss.z + recoilZ);
    rig.root.scale.set(
      activeBoss.scale * squashXZ,
      activeBoss.scale * squashY,
      activeBoss.scale * squashXZ
    );

    // Aggressive banking into lateral dash-strafes
    rig.bodyGroup.rotation.z = clamp(-activeBoss.vx * 0.018, -0.22, 0.22);
    rig.bodyGroup.rotation.x = activeBoss.hitRecoil * -0.14;

    // 4) Head tracks player squad menacingly
    const squadX = state && Number.isFinite(state.squadX) ? state.squadX : 0;
    const lookDx = squadX - activeBoss.x;
    const lookDz = Math.max(4, -activeBoss.z);
    const targetYaw = clamp(Math.atan2(lookDx, lookDz), -0.45, 0.45);
    rig.headGroup.rotation.y = lerp(rig.headGroup.rotation.y, targetYaw, clamp(dt * 6, 0, 1));

    // 5) Weapon arms & dragon jaw / wings animation
    if (activeBoss.telegraphPoseTimer > 0) {
      activeBoss.telegraphPoseTimer = Math.max(0, activeBoss.telegraphPoseTimer - dt);
      // Raise cannons / rev saws / open cyber-dragon jaw wide!
      rig.leftArm.rotation.x = lerp(rig.leftArm.rotation.x, -0.58, clamp(dt * 10, 0, 1));
      rig.rightArm.rotation.x = lerp(rig.rightArm.rotation.x, -0.58, clamp(dt * 10, 0, 1));
      if (rig.jaw) {
        rig.jaw.rotation.x = lerp(rig.jaw.rotation.x, 0.58, clamp(dt * 10, 0, 1));
      }
      if (rig.wingLeft && rig.wingRight) {
        rig.wingLeft.rotation.y = lerp(rig.wingLeft.rotation.y, -0.35, clamp(dt * 8, 0, 1));
        rig.wingRight.rotation.y = lerp(rig.wingRight.rotation.y, 0.35, clamp(dt * 8, 0, 1));
      }
    } else if (activeBoss.fireRecoilTimer > 0) {
      activeBoss.fireRecoilTimer = Math.max(0, activeBoss.fireRecoilTimer - dt);
      rig.leftArm.rotation.x = lerp(rig.leftArm.rotation.x, 0.32, clamp(dt * 18, 0, 1));
      rig.rightArm.rotation.x = lerp(rig.rightArm.rotation.x, 0.32, clamp(dt * 18, 0, 1));
      if (rig.jaw) {
        rig.jaw.rotation.x = lerp(rig.jaw.rotation.x, 0.72, clamp(dt * 16, 0, 1));
      }
    } else {
      const idleArm = Math.sin(activeBoss.walkCycle) * 0.14;
      rig.leftArm.rotation.x = lerp(rig.leftArm.rotation.x, idleArm, clamp(dt * 6, 0, 1));
      rig.rightArm.rotation.x = lerp(rig.rightArm.rotation.x, -idleArm, clamp(dt * 6, 0, 1));
      if (rig.jaw) {
        rig.jaw.rotation.x = lerp(rig.jaw.rotation.x, 0.08 + Math.sin(t * 4) * 0.05, clamp(dt * 6, 0, 1));
      }
      if (rig.wingLeft && rig.wingRight) {
        const flap = Math.sin(t * (activeBoss.inRage ? 7.5 : 4.2)) * 0.24;
        rig.wingLeft.rotation.y = flap;
        rig.wingRight.rotation.y = -flap;
      }
    }

    // 6) Spinning parts (buzzsaws, cores, muzzle halos)
    const spinBoost =
      (activeBoss.inRage ? 1.85 : 1.0) * (activeBoss.telegraphPoseTimer > 0 ? 1.65 : 1.0);
    for (let i = 0; i < rig.spinParts.length; i++) {
      const part = rig.spinParts[i];
      part.mesh.rotation[part.axis] += part.speed * spinBoost * dt;
    }

    // 7) Core & Rage Aura pulsing (grounded restrained intensities — zero blinding glare!)
    if (activeBoss.inRage) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 14);
      rig.coreMat.color.copy(_rageCoreColorA).lerp(_rageCoreColorB, pulse * 0.45);
      rig.coreMat.emissive.copy(rig.coreMat.color);
      rig.coreMat.emissiveIntensity = 1.45 + pulse * 0.85;
      rig.visorMat.emissiveIntensity = 1.6 + pulse * 0.7;

      rig.rageAura.group.visible = true;
      rig.rageAura.ring1.rotation.z += dt * 3.8;
      rig.rageAura.ring2.rotation.z -= dt * 4.6;
      const auraScale = 0.96 + pulse * 0.1;
      rig.rageAura.group.scale.setScalar(auraScale);
      for (let i = 0; i < rig.rageAura.shards.length; i++) {
        const s = rig.rageAura.shards[i];
        const a = s.angle + t * 3.2;
        s.mesh.position.x = Math.cos(a) * 2.75;
        s.mesh.position.z = Math.sin(a) * 2.75;
        s.mesh.position.y = s.baseY + Math.sin(t * 6 + i) * 0.32;
        s.mesh.rotation.y += dt * 4;
      }

      rig.groundRing.mat.color.setHex(0xe61c48);
      rig.groundRing.mat.opacity = 0.3 + pulse * 0.18;
      rig.groundRing.mesh.scale.setScalar(1.06 + pulse * 0.1);
    } else {
      const pulse = 0.5 + 0.5 * Math.sin(t * 5.2);
      rig.coreMat.emissiveIntensity = 1.2 + pulse * 0.4;
      rig.groundRing.mat.opacity = 0.22 + pulse * 0.14;
      rig.groundRing.mesh.scale.setScalar(1.0 + pulse * 0.05);
    }
  }

  // ==========================================================================
  // PUBLIC API
  // ==========================================================================
  function spawnBoss(level = 1, opts = {}) {
    clearHazards();
    clearDeathFx();
    hideAllRigs();

    const def = resolveBossDef(level);
    const maxHp = opts && Number.isFinite(opts.hp) && opts.hp > 0 ? Math.round(opts.hp) : def.maxHp;

    activeRig = getOrCreateRig(def.archetypeId, def);
    resetRigTransforms(activeRig);

    const startZ = opts && Number.isFinite(opts.spawnZ) ? opts.spawnZ : SPAWN_Z;
    const arenaZ = opts && Number.isFinite(opts.arenaZ) ? opts.arenaZ : ARENA_Z;

    activeBoss = {
      id: nextBossId++,
      type: def.archetypeId,
      archetypeId: def.archetypeId,
      name: def.name,
      ruName: def.ruName,
      level: def.level,
      def,
      active: true,
      alive: true,
      phase: 'entering', // 'entering' | 'fighting' | 'dying'
      bossPhase: 1,      // 1 = normal, 2 = RAGE
      inRage: false,
      hp: maxHp,
      maxHp,
      x: 0,
      y: 0,
      z: startZ,
      vx: 0,
      arenaZ,
      scale: def.scale,
      radius: (def.radius || 2.2) * (0.92 + def.scale * 0.12),
      width: 4.8 * def.scale,
      halfWidth: 2.4 * def.scale,
      height: activeRig.height * def.scale,
      elapsed: 0,
      walkCycle: 0,
      pacePhase: 0,
      paceDir: Math.random() < 0.5 ? -1 : 1,
      strafeTargetX: (Math.random() < 0.5 ? -1 : 1) * 2.4,
      strafeHoldTimer: 0.15,
      attackCooldown: 0.5,
      attackCounter: 0,
      pendingBarrages: [],
      breachCooldown: 0,
      hitFlashTimer: 0,
      hitFlashCooldown: 0,
      hitFlashDirty: false,
      hitRecoil: 0,
      telegraphPoseTimer: 0,
      telegraphTargetX: 0,
      fireRecoilTimer: 0,
      deathTimer: 0,
      deathStage: 0,
      telegraph: null,
    };

    activeRig.root.position.set(0, 0, startZ);
    activeRig.root.scale.setScalar(def.scale);
    activeRig.root.visible = true;

    syncStateFromBoss();

    events?.emit('boss:spawn', {
      boss: activeBoss,
      id: activeBoss.id,
      type: activeBoss.archetypeId,
      name: activeBoss.name,
      ruName: activeBoss.ruName,
      level: activeBoss.level,
      hp: activeBoss.hp,
      maxHp: activeBoss.maxHp,
      x: activeBoss.x,
      y: activeBoss.y,
      z: activeBoss.z,
    });
    events?.emit('shake', { amount: 0.42, duration: 0.3 });

    return activeBoss;
  }

  function hitBoss(damage, hitPos = null) {
    if (!activeBoss || !activeBoss.alive) {
      return { hit: false, killed: false, hp: 0, maxHp: 1, phase: 0 };
    }
    const dmg = Number(damage);
    if (!Number.isFinite(dmg) || dmg <= 0) {
      return {
        hit: false,
        killed: false,
        hp: activeBoss.hp,
        maxHp: activeBoss.maxHp,
        phase: activeBoss.bossPhase,
      };
    }

    activeBoss.hp = Math.max(0, activeBoss.hp - dmg);
    if (activeBoss.hitFlashCooldown <= 0) {
      activeBoss.hitFlashTimer = 0.055;
      activeBoss.hitFlashCooldown = 0.18;
      activeBoss.hitFlashDirty = true;
      activeBoss.hitRecoil = Math.min(0.28, activeBoss.hitRecoil + 0.11);
    }

    if (state) {
      state.bossHp = Math.ceil(activeBoss.hp);
    }

    events?.emit('boss:hit', {
      boss: activeBoss,
      id: activeBoss.id,
      damage: dmg,
      hp: activeBoss.hp,
      maxHp: activeBoss.maxHp,
      x: hitPos?.x ?? activeBoss.x,
      y: hitPos?.y ?? 2.6 * activeBoss.scale,
      z: hitPos?.z ?? activeBoss.z + 1.4,
    });

    const rageThreshold = activeBoss.def.rageThreshold ?? 0.5;
    if (
      activeBoss.hp > 0 &&
      !activeBoss.inRage &&
      activeBoss.hp <= activeBoss.maxHp * rageThreshold
    ) {
      enterRagePhase();
    }

    let killed = false;
    if (activeBoss.hp <= 0) {
      killed = true;
      triggerBossDeath();
    }

    return {
      hit: true,
      killed,
      hp: activeBoss ? activeBoss.hp : 0,
      maxHp: activeBoss ? activeBoss.maxHp : 1,
      phase: activeBoss ? activeBoss.bossPhase : 0,
    };
  }

  function update(dt) {
    if (!activeBoss) return;
    const safeDt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.05);
    if (safeDt <= 0) return;

    // Respect paused / menu / gameover states except let death fireworks finish cleanly
    if (state && (state.phase === 'paused' || state.phase === 'menu')) {
      return;
    }

    activeBoss.elapsed += safeDt;

    if (activeBoss.phase === 'dying') {
      updateDeathSequence(safeDt);
      return;
    }

    if (!activeBoss.alive) return;

    if (activeBoss.phase === 'entering') {
      // Aggressive high-speed sprint charge down to arena distance (z = -24)
      const marchSpeed = 24.5;
      activeBoss.z += marchSpeed * safeDt;
      activeBoss.vx = 0;

      if (activeBoss.z >= activeBoss.arenaZ) {
        activeBoss.z = activeBoss.arenaZ;
        activeBoss.phase = 'fighting';
        activeBoss.attackCooldown = 0.48;
        events?.emit('shake', { amount: 0.36, hitStop: 0.02 });
      }
    } else if (activeBoss.phase === 'fighting') {
      const rageMult = activeBoss.inRage ? 1.55 : 1.0;

      // 1) Aggressive fast dash-strafing across bridge lanes
      const paceBound = Math.min(3.0, clampX - 0.95);
      const distToTarget = Math.abs(activeBoss.strafeTargetX - activeBoss.x);
      if (distToTarget < 0.32) {
        activeBoss.strafeHoldTimer -= safeDt;
        if (activeBoss.strafeHoldTimer <= 0) {
          activeBoss.paceDir = activeBoss.x >= 0 ? -1 : 1;
          const flankX = activeBoss.paceDir * (paceBound * (0.78 + Math.random() * 0.22));
          // Occasional center feint in Rage Phase to keep aim dynamic
          activeBoss.strafeTargetX =
            activeBoss.inRage && Math.random() < 0.28 ? 0 : flankX;
          activeBoss.strafeHoldTimer = activeBoss.inRage
            ? 0.16 + Math.random() * 0.2
            : 0.28 + Math.random() * 0.28;
        }
      }
      const prevX = activeBoss.x;
      const dx = activeBoss.strafeTargetX - activeBoss.x;
      const maxStrafeSpeed = (7.2 + activeBoss.def.speed * 0.75) * rageMult;
      const desiredVx = clamp(dx * (4.8 * rageMult), -maxStrafeSpeed, maxStrafeSpeed);
      activeBoss.vx = lerp(activeBoss.vx, desiredVx, clamp(safeDt * 12 * rageMult, 0, 1));
      activeBoss.x = clamp(prevX + activeBoss.vx * safeDt, -paceBound, paceBound);

      // 2) Steady forward pressure from z = -24 toward z = -2
      const creepBase = 0.92 + Math.max(0, activeBoss.level - 1) * 0.08;
      const creepSpeed = creepBase * (activeBoss.inRage ? 1.42 : 1.0);
      if (activeBoss.z < BREACH_Z) {
        activeBoss.z = Math.min(BREACH_Z, activeBoss.z + creepSpeed * safeDt);
      }

      // 3) Breach check: if boss reaches z >= -2 before dying, deals heavy squad wipe damage!
      if (activeBoss.z >= BREACH_Z) {
        activeBoss.z = BREACH_Z;
        activeBoss.breachCooldown -= safeDt;
        if (activeBoss.breachCooldown <= 0) {
          applyBreachDamage();
          activeBoss.breachCooldown = 0.9;
        }
      }

      // 4) Tick queued staggered follow-up sweeps (Rage double-lane sweeps!)
      if (activeBoss.pendingBarrages.length > 0 && activeBoss.z < -4.5) {
        for (let i = activeBoss.pendingBarrages.length - 1; i >= 0; i--) {
          const bq = activeBoss.pendingBarrages[i];
          bq.delay -= safeDt;
          if (bq.delay <= 0) {
            activeBoss.pendingBarrages.splice(i, 1);
            startLaneAttack(bq.laneX, bq.type);
          }
        }
      }

      // 5) Punchy 0.75s red telegraph barrages + staggered double-lane sweeps in Rage Phase
      activeBoss.attackCooldown -= safeDt;
      if (activeBoss.attackCooldown <= 0 && activeBoss.z < -4.5) {
        let activeHazardCount = 0;
        for (let i = 0; i < hazardSlots.length; i++) {
          if (hazardSlots[i].inUse) activeHazardCount++;
        }
        // Never overlap a new barrage onto an unfinished double-lane sweep (guarantees >=1 clean safe lane!)
        if (activeBoss.pendingBarrages.length > 0 || activeHazardCount > 0) {
          activeBoss.attackCooldown = 0.22;
        } else {
          const spawned = startLaneAttack();
          if (spawned) {
            if (activeBoss.inRage) {
              // Staggered double-lane sweep (+0.44s later) on an adjacent lane — always leaves 1 safe lane!
              const firstX = activeBoss.telegraphTargetX;
              let sweepX;
              if (Math.abs(firstX) < 0.75) {
                sweepX = Math.random() < 0.5 ? laneOptions[0] : laneOptions[1];
              } else {
                sweepX = 0;
              }
              const followType = activeBoss.attackCounter % 2 === 0 ? 'lane_beam' : 'orb_throw';
              activeBoss.pendingBarrages.push({
                delay: 0.44,
                laneX: sweepX,
                type: followType,
              });
            }
            activeBoss.attackCooldown = activeBoss.inRage
              ? activeBoss.def.rageAttackInterval
              : activeBoss.def.attackInterval;
          } else {
            activeBoss.attackCooldown = 0.32;
          }
        }
      }
    }

    updateHazards(safeDt);
    updateFxPool(safeDt);
    animateRig(safeDt);
    syncStateFromBoss();
  }

  function getActive() {
    if (!activeBoss || !activeBoss.alive) return null;
    return activeBoss;
  }

  function buildHazardView(h) {
    const isDamaging = h.phase === 'active' && !h.hitPlayer && !h.consumed;
    return {
      id: h.id,
      type: h.type,
      active: isDamaging,
      damaging: isDamaging,
      isTelegraph: h.phase === 'telegraph',
      state: h.phase,
      x: h.x,
      y: h.y,
      z: h.z,
      zMin: h.startZ,
      zMax: h.endZ,
      width: h.width,
      halfWidth: h.halfWidth,
      radius: h.radius,
      damage: h.damage,
      get hitPlayer() {
        return h.hitPlayer;
      },
      set hitPlayer(val) {
        h.hitPlayer = Boolean(val);
        if (h.hitPlayer) h.consumed = true;
      },
      get consumed() {
        return h.consumed;
      },
      set consumed(val) {
        h.consumed = Boolean(val);
        if (h.consumed) h.hitPlayer = true;
      },
      consume() {
        h.hitPlayer = true;
        h.consumed = true;
      },
    };
  }

  // Returns ONLY live/damaging hazards (safe for collision.js direct hit checks)
  function getActiveHazards() {
    activeHazardsOut.length = 0;
    for (let i = 0; i < hazardSlots.length; i++) {
      const h = hazardSlots[i];
      if (!h.inUse || h.phase !== 'active' || h.hitPlayer || h.consumed) continue;
      activeHazardsOut.push(buildHazardView(h));
    }
    return activeHazardsOut;
  }

  // Returns both telegraphs and active hazards (useful for demo_mode.js smart dodging!)
  function getAllHazards() {
    allHazardsOut.length = 0;
    for (let i = 0; i < hazardSlots.length; i++) {
      const h = hazardSlots[i];
      if (!h.inUse || h.consumed) continue;
      allHazardsOut.push(buildHazardView(h));
    }
    return allHazardsOut;
  }

  function reset() {
    clearHazards();
    clearDeathFx();
    hideAllRigs();
    activeBoss = null;
    activeRig = null;
    syncStateFromBoss();
  }

  function dispose() {
    reset();
    const disposedGeos = new Set();
    const disposedMats = new Set();
    group.traverse((obj) => {
      if (obj.geometry && !disposedGeos.has(obj.geometry)) {
        disposedGeos.add(obj.geometry);
        obj.geometry.dispose();
      }
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (let i = 0; i < mats.length; i++) {
          if (mats[i] && !disposedMats.has(mats[i])) {
            disposedMats.add(mats[i]);
            mats[i].dispose();
          }
        }
      }
    });
    if (scene && group.parent === scene) {
      scene.remove(group);
    }
    modelCache.clear();
  }

  return {
    group,
    spawnBoss,
    update,
    getActive,
    getActiveHazards,
    getAllHazards,
    hitBoss,
    reset,
    dispose,
  };
}

export default createBoss;
