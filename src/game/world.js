import * as THREE from 'three';
import { BASE_PERKS, PALETTE, TEAM, TEAM_META, WORLD, THEMES } from './constants.js';
import { mergeColoredBoxes, remapGeometryColors } from './voxelBuilder.js';

// Shared sun direction for light, shadows, sky halo, water glints and cloud shading
const SUN_DIR = new THREE.Vector3(700, 640, 460).normalize();

const ROCK_DARK = 0xc4baa6;
const SAND_LIGHT = 0xfcebb8;
const LEAF_TONES = [0x62cc5c, 0x56c45a, 0x74d46a, 0x4fb84e];

function _treeHash(x, z) {
  const h = Math.sin(x * 91.7 + z * 47.3) * 15731.743;
  return h - Math.floor(h);
}

// Three tree silhouettes picked deterministically per position so islands don't repeat one stamp
function addVoxelTree(boxes, x, baseY, z, height = 7) {
  const h = _treeHash(x, z);
  const leaf = LEAF_TONES[Math.floor(h * LEAF_TONES.length) % LEAF_TONES.length];
  if (h < 0.4) {
    // Round broadleaf (classic)
    boxes.push({ x, y: baseY + height * 0.5, z, sx: 1.6, sy: height, sz: 1.6, color: PALETTE.wood });
    boxes.push({ x, y: baseY + height + 1.5, z, sx: 5.5, sy: 3.2, sz: 5.5, color: PALETTE.grassDark });
    boxes.push({ x, y: baseY + height + 4.2, z, sx: 3.6, sy: 2.6, sz: 3.6, color: leaf });
  } else if (h < 0.72) {
    // Tiered pine
    boxes.push({ x, y: baseY + height * 0.35, z, sx: 1.3, sy: height * 0.7, sz: 1.3, color: PALETTE.wood });
    let w = 6.2;
    let y = baseY + height * 0.55;
    for (let i = 0; i < 4; i++) {
      boxes.push({ x, y, z, sx: w, sy: 2.0, sz: w, color: i % 2 === 0 ? PALETTE.grassDark : 0x3f9e46 });
      y += 1.9;
      w *= 0.72;
    }
  } else {
    // Wide bushy canopy, slightly offset blobs
    boxes.push({ x, y: baseY + height * 0.45, z, sx: 1.8, sy: height * 0.9, sz: 1.8, color: PALETTE.wood });
    boxes.push({ x: x - 1.2, y: baseY + height + 0.8, z: z + 0.6, sx: 5.0, sy: 3.0, sz: 4.4, color: leaf });
    boxes.push({ x: x + 1.6, y: baseY + height + 1.6, z: z - 0.8, sx: 4.2, sy: 3.2, sz: 4.0, color: PALETTE.grassDark });
    boxes.push({ x: x + 0.2, y: baseY + height + 3.4, z, sx: 3.0, sy: 2.0, sz: 3.0, color: leaf });
  }
}

// Leaning voxel palm tree with a cross of fronds
function addPalm(boxes, x, baseY, z, height = 8) {
  const lean = (_treeHash(z, x) - 0.5) * 0.5;
  const segs = 5;
  for (let i = 0; i < segs; i++) {
    const t = i / segs;
    boxes.push({
      x: x + lean * t * height,
      y: baseY + (i + 0.5) * (height / segs),
      z,
      sx: 1.2 - t * 0.3,
      sy: height / segs + 0.1,
      sz: 1.2 - t * 0.3,
      color: i % 2 === 0 ? PALETTE.wood : 0xa0714b
    });
  }
  const tx = x + lean * height;
  const ty = baseY + height + 0.4;
  boxes.push({ x: tx, y: ty, z, sx: 2.2, sy: 1.2, sz: 2.2, color: 0x3f9e46 });
  boxes.push({ x: tx, y: ty - 0.3, z, sx: 9.0, sy: 0.5, sz: 1.8, color: PALETTE.grass });
  boxes.push({ x: tx, y: ty - 0.3, z, sx: 1.8, sy: 0.5, sz: 9.0, color: PALETTE.grassDark });
}

function buildIslandLighthouse(cx, cz) {
  const boxes = [];
  const colliders = [];

  boxes.push({ x: cx, y: 2.5, z: cz, sx: 92, sy: 6, sz: 82, color: PALETTE.sand });
  boxes.push({ x: cx - 6, y: 8.5, z: cz + 4, sx: 72, sy: 7, sz: 64, color: PALETTE.rock });
  boxes.push({ x: cx - 10, y: 15, z: cz + 2, sx: 52, sy: 7, sz: 46, color: PALETTE.grass });
  colliders.push({ x: cx, z: cz, r: 48, topY: 12 });
  colliders.push({ x: cx - 10, z: cz + 2, r: 28, topY: 20 });

  boxes.push({ x: cx + 48, y: 2.2, z: cz - 6, sx: 26, sy: 3.2, sz: 12, color: PALETTE.wood });

  const lx = cx - 20;
  const lz = cz - 8;
  boxes.push({ x: lx, y: 21, z: lz, sx: 12, sy: 6, sz: 12, color: PALETTE.rockLight });
  boxes.push({ x: lx, y: 28, z: lz, sx: 9, sy: 8, sz: 9, color: PALETTE.white });
  boxes.push({ x: lx, y: 35, z: lz, sx: 8.4, sy: 6, sz: 8.4, color: 0xf03e3e });
  boxes.push({ x: lx, y: 41, z: lz, sx: 7.8, sy: 6, sz: 7.8, color: PALETTE.white });
  boxes.push({ x: lx, y: 46.5, z: lz, sx: 8.6, sy: 5, sz: 8.6, color: 0xffe066 });
  boxes.push({ x: lx, y: 50.5, z: lz, sx: 9.6, sy: 3, sz: 9.6, color: 0xf03e3e });
  colliders.push({ x: lx, z: lz, r: 8, topY: 54 });

  boxes.push({ x: cx + 10, y: 21, z: cz + 10, sx: 14, sy: 6, sz: 10, color: PALETTE.white });
  boxes.push({ x: cx + 10, y: 25, z: cz + 10, sx: 15.5, sy: 2.2, sz: 11.5, color: 0xe86a48 });

  addVoxelTree(boxes, cx + 18, 18, cz - 12, 6);
  addVoxelTree(boxes, cx - 2, 18, cz + 18, 7);
  addVoxelTree(boxes, cx - 24, 18, cz + 14, 5.5);

  // Pedestal for Base A destructible light AA turret
  boxes.push({ x: cx + 14, y: 20.5, z: cz - 14, sx: 8, sy: 5, sz: 8, color: PALETTE.metal });
  return {
    boxes,
    colliders,
    beaconPos: new THREE.Vector3(cx + 2, 18.5, cz - 2),
    turretPos: new THREE.Vector3(cx + 14, 23.0, cz - 14)
  };
}

function buildIslandFortress(cx, cz) {
  const boxes = [];
  const colliders = [];

  boxes.push({ x: cx, y: 3, z: cz, sx: 136, sy: 7, sz: 112, color: PALETTE.sand });
  boxes.push({ x: cx, y: 11, z: cz, sx: 118, sy: 10, sz: 92, color: PALETTE.rock });
  boxes.push({ x: cx, y: 19.5, z: cz, sx: 104, sy: 8, sz: 78, color: PALETTE.rockLight });
  boxes.push({ x: cx, y: 24.5, z: cz, sx: 96, sy: 3, sz: 70, color: PALETTE.grass });
  colliders.push({ x: cx, z: cz, r: 66, topY: 26 });

  boxes.push({ x: cx, y: 26.4, z: cz + 8, sx: 88, sy: 1.0, sz: 18, color: PALETTE.runway });
  for (let i = -32; i <= 32; i += 16) {
    boxes.push({ x: cx + i, y: 27.05, z: cz + 8, sx: 7, sy: 0.3, sz: 1.8, color: PALETTE.runwayMark });
  }

  for (const hx of [-24, 24]) {
    boxes.push({ x: cx + hx, y: 31, z: cz - 18, sx: 20, sy: 10, sz: 16, color: PALETTE.rockLight });
    boxes.push({ x: cx + hx, y: 37, z: cz - 18, sx: 17, sy: 2.5, sz: 16.5, color: PALETTE.white });
    boxes.push({ x: cx + hx, y: 29.5, z: cz - 9.8, sx: 14, sy: 7, sz: 1.0, color: PALETTE.cockpit });
    colliders.push({ x: cx + hx, z: cz - 18, r: 12, topY: 40 });
  }

  boxes.push({ x: cx, y: 34, z: cz - 22, sx: 11, sy: 17, sz: 11, color: PALETTE.white });
  boxes.push({ x: cx, y: 45, z: cz - 22, sx: 14, sy: 5.5, sz: 14, color: PALETTE.cockpit });
  boxes.push({ x: cx, y: 49, z: cz - 22, sx: 15, sy: 2.5, sz: 15, color: PALETTE.metal });
  colliders.push({ x: cx, z: cz - 22, r: 10, topY: 52 });

  addVoxelTree(boxes, cx - 38, 26, cz + 24, 6);
  addVoxelTree(boxes, cx + 38, 26, cz + 24, 7);

  // Pedestal for Base B destructible light AA turret
  boxes.push({ x: cx + 34, y: 28.5, z: cz - 6, sx: 8, sy: 5, sz: 8, color: PALETTE.metal });
  return {
    boxes,
    colliders,
    beaconPos: new THREE.Vector3(cx, 26.5, cz - 4),
    turretPos: new THREE.Vector3(cx + 34, 31.0, cz - 6)
  };
}

function buildIslandAtoll(cx, cz) {
  const boxes = [];
  const colliders = [];

  boxes.push({ x: cx - 22, y: 2.5, z: cz - 12, sx: 54, sy: 6, sz: 58, color: PALETTE.sand });
  boxes.push({ x: cx - 24, y: 7.5, z: cz - 12, sx: 38, sy: 5, sz: 40, color: PALETTE.grass });
  boxes.push({ x: cx + 26, y: 2.5, z: cz + 18, sx: 50, sy: 6, sz: 46, color: PALETTE.sand });
  boxes.push({ x: cx + 26, y: 7.5, z: cz + 18, sx: 32, sy: 5, sz: 30, color: PALETTE.grass });
  boxes.push({ x: cx + 6, y: 1.6, z: cz - 18, sx: 46, sy: 3.8, sz: 18, color: PALETTE.sand });

  colliders.push({ x: cx - 22, z: cz - 12, r: 32, topY: 13 });
  colliders.push({ x: cx + 26, z: cz + 18, r: 28, topY: 13 });

  boxes.push({ x: cx - 26, y: 14.5, z: cz - 16, sx: 10, sy: 9, sz: 10, color: PALETTE.white });
  boxes.push({ x: cx - 14, y: 14.5, z: cz - 16, sx: 10, sy: 9, sz: 10, color: PALETTE.white });
  boxes.push({ x: cx - 20, y: 13, z: cz - 4, sx: 18, sy: 6, sz: 8, color: PALETTE.rockLight });
  colliders.push({ x: cx - 20, z: cz - 14, r: 14, topY: 22 });

  boxes.push({ x: cx + 28, y: 22, z: cz + 18, sx: 4, sy: 24, sz: 4, color: PALETTE.metal });
  boxes.push({ x: cx + 28, y: 35, z: cz + 18, sx: 10, sy: 2.5, sz: 2.5, color: PALETTE.white });
  colliders.push({ x: cx + 28, z: cz + 18, r: 6, topY: 38 });

  addVoxelTree(boxes, cx - 32, 10, cz + 2, 7.5);
  addVoxelTree(boxes, cx + 16, 10, cz + 24, 6.5);
  addVoxelTree(boxes, cx + 36, 10, cz + 10, 7);

  // Pedestal for Base E destructible light AA turret
  boxes.push({ x: cx - 14, y: 12.5, z: cz + 6, sx: 8, sy: 5, sz: 8, color: PALETTE.metal });
  return {
    boxes,
    colliders,
    beaconPos: new THREE.Vector3(cx, 6, cz),
    turretPos: new THREE.Vector3(cx - 14, 15.0, cz + 6)
  };
}

function buildIslandRefinery(cx, cz) {
  const boxes = [];
  const colliders = [];

  boxes.push({ x: cx, y: 2.5, z: cz, sx: 106, sy: 6, sz: 92, color: PALETTE.sand });
  boxes.push({ x: cx + 4, y: 9.0, z: cz - 2, sx: 84, sy: 8, sz: 72, color: PALETTE.rock });
  boxes.push({ x: cx + 6, y: 15.0, z: cz - 2, sx: 68, sy: 5, sz: 58, color: PALETTE.rockLight });
  colliders.push({ x: cx, z: cz, r: 54, topY: 16 });
  colliders.push({ x: cx + 6, z: cz - 2, r: 36, topY: 19 });

  // Industrial harbor pier
  boxes.push({ x: cx - 54, y: 2.2, z: cz + 14, sx: 26, sy: 3.4, sz: 14, color: PALETTE.metalDark });

  // Twin industrial fuel silos + connecting pipe bridge
  for (const [sx, sz] of [[-18, -14], [2, -16]]) {
    boxes.push({ x: cx + sx, y: 25.5, z: cz + sz, sx: 14, sy: 17, sz: 14, color: PALETTE.white });
    boxes.push({ x: cx + sx, y: 29.0, z: cz + sz, sx: 14.6, sy: 3.2, sz: 14.6, color: PALETTE.amber });
    boxes.push({ x: cx + sx, y: 35.0, z: cz + sz, sx: 12, sy: 2.5, sz: 12, color: PALETTE.metal });
    colliders.push({ x: cx + sx, z: cz + sz, r: 10, topY: 37 });
  }
  boxes.push({ x: cx - 8, y: 29.5, z: cz - 15, sx: 16, sy: 2.2, sz: 3.2, color: PALETTE.metalDark });

  // Tall refinery smokestack
  boxes.push({ x: cx + 22, y: 31, z: cz - 14, sx: 7, sy: 28, sz: 7, color: PALETTE.metalDark });
  boxes.push({ x: cx + 22, y: 42, z: cz - 14, sx: 7.6, sy: 3.2, sz: 7.6, color: 0xf03e3e });
  colliders.push({ x: cx + 22, z: cz - 14, r: 6, topY: 46 });

  // Warehouse & trees
  boxes.push({ x: cx - 12, y: 21, z: cz + 14, sx: 20, sy: 7, sz: 12, color: PALETTE.metal });
  addVoxelTree(boxes, cx + 26, 17, cz + 14, 6.5);
  addVoxelTree(boxes, cx - 28, 17, cz + 18, 6);

  // Pedestal for Base B destructible light AA turret
  boxes.push({ x: cx + 18, y: 19.5, z: cz + 12, sx: 8, sy: 5, sz: 8, color: PALETTE.metal });
  return {
    boxes,
    colliders,
    beaconPos: new THREE.Vector3(cx - 2, 17.5, cz + 2),
    turretPos: new THREE.Vector3(cx + 18, 22.0, cz + 12)
  };
}

function buildIslandObservatory(cx, cz) {
  const boxes = [];
  const colliders = [];

  boxes.push({ x: cx, y: 3.0, z: cz, sx: 104, sy: 7, sz: 94, color: PALETTE.sand });
  boxes.push({ x: cx - 4, y: 11.0, z: cz + 2, sx: 82, sy: 10, sz: 74, color: PALETTE.rock });
  boxes.push({ x: cx - 6, y: 19.5, z: cz + 2, sx: 64, sy: 8, sz: 58, color: PALETTE.grass });
  colliders.push({ x: cx, z: cz, r: 52, topY: 16 });
  colliders.push({ x: cx - 6, z: cz + 2, r: 34, topY: 25 });

  // White voxel geodesic radar dome
  boxes.push({ x: cx - 14, y: 28.5, z: cz - 8, sx: 18, sy: 11, sz: 18, color: PALETTE.white });
  boxes.push({ x: cx - 14, y: 36.0, z: cz - 8, sx: 13, sy: 5, sz: 13, color: PALETTE.rockLight });
  boxes.push({ x: cx - 14, y: 39.5, z: cz - 8, sx: 8, sy: 3, sz: 8, color: PALETTE.white });
  colliders.push({ x: cx - 14, z: cz - 8, r: 12, topY: 42 });

  // High communications dish mast
  boxes.push({ x: cx + 14, y: 32, z: cz - 14, sx: 6, sy: 18, sz: 6, color: PALETTE.metal });
  boxes.push({ x: cx + 14, y: 44, z: cz - 14, sx: 16, sy: 8, sz: 3.5, color: PALETTE.white });
  boxes.push({ x: cx + 14, y: 44, z: cz - 12, sx: 4, sy: 4, sz: 3, color: PALETTE.cockpit });
  colliders.push({ x: cx + 14, z: cz - 14, r: 9, topY: 49 });

  // Observation bunker & trees
  boxes.push({ x: cx + 4, y: 26.5, z: cz + 14, sx: 16, sy: 6, sz: 10, color: PALETTE.rockLight });
  boxes.push({ x: cx + 4, y: 27.5, z: cz + 19.2, sx: 12, sy: 2.5, sz: 1, color: PALETTE.cockpit });
  addVoxelTree(boxes, cx - 26, 23, cz + 16, 7);
  addVoxelTree(boxes, cx + 22, 23, cz + 12, 6);

  // Pedestal for Base D destructible light AA turret
  boxes.push({ x: cx - 16, y: 25.5, z: cz + 16, sx: 8, sy: 5, sz: 8, color: PALETTE.metal });
  return {
    boxes,
    colliders,
    beaconPos: new THREE.Vector3(cx + 2, 23.5, cz),
    turretPos: new THREE.Vector3(cx - 16, 28.0, cz + 16)
  };
}

function buildCarrier(cx, cz, ry) {
  const boxes = [];
  const colliders = [];
  const cosY = Math.cos(ry);
  const sinY = Math.sin(ry);

  const addLocal = (lx, ly, lz, sx, sy, sz, color) => {
    boxes.push({
      x: cx + lx * cosY + lz * sinY,
      y: ly,
      z: cz - lx * sinY + lz * cosY,
      sx,
      sy,
      sz,
      ry,
      color
    });
  };

  // Wide naval aircraft carrier hull & clean unobstructed flight deck (deckY = 10.5)
  addLocal(0, 3.6, 0, 30, 8.2, 118, PALETTE.metalDark);
  addLocal(0, 8.6, 0, 36, 3.4, 124, PALETTE.runway);
  // Crisp white centerline runway dashes
  for (let lz = -38; lz <= 38; lz += 19) {
    addLocal(0, 10.42, lz, 2.2, 0.35, 11, PALETTE.runwayMark);
  }
  // White deck side edge lines
  addLocal(-15.5, 10.4, 0, 0.9, 0.3, 112, PALETTE.white);
  addLocal(15.5, 10.4, 0, 0.9, 0.3, 112, PALETTE.white);

  // Starboard bridge superstructure (kept completely clear of central landing lane!)
  addLocal(15.5, 16.0, 10, 7.5, 11, 26, PALETTE.white);
  addLocal(15.5, 23.0, 8, 8.5, 4.2, 14, PALETTE.cockpit);
  addLocal(15.5, 27.5, 10, 2.6, 7.0, 2.6, PALETTE.metal);

  // Hull + starboard bridge colliders (landing lane stays open & forgiving)
  colliders.push({ x: cx, z: cz, r: 44, topY: 10.3 });
  colliders.push({
    x: cx + 15.5 * cosY + 10 * sinY,
    z: cz - 15.5 * sinY + 10 * cosY,
    r: 10,
    topY: 31
  });

  // Twin deck-edge AA turret pedestals (port bow & starboard stern, clear of flight path)
  const turretLocal = [
    [-16.5, 10.8, -40],
    [16.5, 10.8, 42]
  ];
  const turretAnchors = [];
  for (const [lx, ly, lz] of turretLocal) {
    addLocal(lx, ly - 1.2, lz, 6.2, 3.0, 6.2, PALETTE.metal);
    turretAnchors.push(
      new THREE.Vector3(cx + lx * cosY + lz * sinY, ly + 0.4, cz - lx * sinY + lz * cosY)
    );
  }

  return {
    boxes,
    colliders,
    turretAnchors,
    deckY: 10.5,
    runwayYaw: ry
  };
}

function buildOuterRock(cx, cz, scale = 1) {
  const boxes = [
    { x: cx, y: 4 * scale, z: cz, sx: 46 * scale, sy: 9 * scale, sz: 42 * scale, color: PALETTE.sand },
    { x: cx + 3, y: 12 * scale, z: cz - 2, sx: 30 * scale, sy: 12 * scale, sz: 28 * scale, color: PALETTE.rock },
    { x: cx + 4, y: 20 * scale, z: cz - 2, sx: 18 * scale, sy: 8 * scale, sz: 16 * scale, color: PALETTE.grass }
  ];
  return {
    boxes,
    collider: { x: cx, z: cz, r: 24 * scale, topY: 24 * scale }
  };
}

// Tall eroded sea stack: tiers shrink and drift as they rise, crowned with moss + a tree
function buildSeaStack(cx, cz, height, seed) {
  const boxes = [];
  let s = seed;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  boxes.push({ x: cx, y: 1.6, z: cz, sx: 34, sy: 3.6, sz: 30, color: PALETTE.sand });
  let y = 3;
  let w = 24;
  let ox = 0;
  let oz = 0;
  const tiers = Math.max(3, Math.round(height / 11));
  const tierH = height / tiers;
  for (let i = 0; i < tiers; i++) {
    ox += (rnd() - 0.5) * 3;
    oz += (rnd() - 0.5) * 3;
    const col = i % 2 === 0 ? ROCK_DARK : PALETTE.rock;
    boxes.push({ x: cx + ox, y: y + tierH * 0.5, z: cz + oz, sx: w, sy: tierH, sz: w * (0.82 + rnd() * 0.2), color: col });
    // Ledge chunk sticking out for a craggy silhouette
    if (rnd() > 0.4) {
      const side = rnd() > 0.5 ? 1 : -1;
      boxes.push({ x: cx + ox + side * w * 0.5, y: y + tierH * 0.3, z: cz + oz + (rnd() - 0.5) * 6, sx: 5, sy: tierH * 0.6, sz: 7, color: PALETTE.rockLight });
    }
    y += tierH;
    w *= 0.84;
  }
  boxes.push({ x: cx + ox, y: y + 1.2, z: cz + oz, sx: w + 2, sy: 2.4, sz: w * 0.9 + 2, color: PALETTE.grass });
  addVoxelTree(boxes, cx + ox, y + 2.4, cz + oz, 4 + rnd() * 2);
  return {
    boxes,
    colliders: [
      { x: cx, z: cz, r: 17, topY: 4 },
      { x: cx + ox * 0.5, z: cz + oz * 0.5, r: 13, topY: y + 12 }
    ]
  };
}

// Natural stone arch you can thread a plane through (lintel sits ~46u above the sea)
function buildRockArch(cx, cz, ry) {
  const boxes = [];
  const cosY = Math.cos(ry);
  const sinY = Math.sin(ry);
  const add = (lx, ly, lz, sx, sy, sz, color) => {
    boxes.push({ x: cx + lx * cosY + lz * sinY, y: ly, z: cz - lx * sinY + lz * cosY, sx, sy, sz, ry, color });
  };
  add(0, 1.6, 0, 92, 3.6, 30, PALETTE.sand);
  for (const side of [-1, 1]) {
    add(side * 34, 14, 0, 18, 26, 20, ROCK_DARK);
    add(side * 32, 34, 0, 15, 16, 17, PALETTE.rock);
    add(side * 38, 8, 6, 8, 12, 10, PALETTE.rockLight);
  }
  add(0, 49, 0, 84, 10, 16, PALETTE.rock);
  add(-6, 55.5, 0, 60, 3, 13, PALETTE.grass);
  addVoxelTree(boxes, cx + 18 * cosY, 57, cz - 18 * sinY, 4.5);
  const colliders = [];
  for (const side of [-1, 1]) {
    colliders.push({ x: cx + side * 34 * cosY, z: cz - side * 34 * sinY, r: 13, topY: 56 });
  }
  return { boxes, colliders };
}

// Low sandbar with palms (pure scenery / low-altitude cover)
function buildSandbar(cx, cz, ry) {
  const boxes = [];
  const cosY = Math.cos(ry);
  const sinY = Math.sin(ry);
  const P = (lx, lz) => [cx + lx * cosY + lz * sinY, cz - lx * sinY + lz * cosY];
  boxes.push({ x: cx, y: 1.2, z: cz, sx: 70, sy: 2.8, sz: 22, ry, color: PALETTE.sand });
  boxes.push({ x: cx, y: 2.9, z: cz, sx: 40, sy: 1.6, sz: 13, ry, color: SAND_LIGHT });
  for (const lx of [-18, 2, 20]) {
    const [px, pz] = P(lx, (lx % 3) * 2);
    addPalm(boxes, px, 3.6, pz, 7 + Math.abs(lx) * 0.12);
  }
  return { boxes, colliders: [{ x: cx, z: cz, r: 30, topY: 6 }] };
}

// Small decorative voxel islet for Free Mode: sandy beach, stepped grass hill, palms/trees & optional dock
function buildMiniIslet(cx, cz, scale = 1, seed = 1) {
  const boxes = [];
  let s = seed * 1337 + 97;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  const ry = rnd() * Math.PI * 2;
  const cosY = Math.cos(ry);
  const sinY = Math.sin(ry);
  const P = (lx, lz) => [cx + lx * cosY + lz * sinY, cz - lx * sinY + lz * cosY];

  const baseW = 40 * scale;
  const baseD = 32 * scale;
  boxes.push({ x: cx, y: 1.3 * scale, z: cz, sx: baseW, sy: 3.0 * scale, sz: baseD, ry, color: PALETTE.sand });
  boxes.push({
    x: cx + (rnd() - 0.5) * 4 * scale,
    y: 3.4 * scale,
    z: cz + (rnd() - 0.5) * 4 * scale,
    sx: baseW * 0.72,
    sy: 2.6 * scale,
    sz: baseD * 0.7,
    ry,
    color: PALETTE.grass
  });

  // Low stepped rocky/grassy hillock
  const [hx, hz] = P(4 * scale, -2 * scale);
  const hillH = (5.5 + rnd() * 4.5) * scale;
  boxes.push({
    x: hx,
    y: 4.5 * scale + hillH * 0.5,
    z: hz,
    sx: 17 * scale,
    sy: hillH,
    sz: 15 * scale,
    ry: ry + 0.25,
    color: PALETTE.rock
  });
  boxes.push({
    x: hx,
    y: 4.5 * scale + hillH + 1.2 * scale,
    z: hz,
    sx: 15 * scale,
    sy: 2.4 * scale,
    sz: 13 * scale,
    ry: ry + 0.25,
    color: rnd() > 0.5 ? PALETTE.grass : PALETTE.grassDark
  });

  // Trees & tropical palms
  const topY = 4.5 * scale + hillH + 2.4 * scale;
  if (rnd() > 0.35) {
    addVoxelTree(boxes, hx, topY, hz, (5 + rnd() * 2.5) * scale);
  } else {
    addPalm(boxes, hx, topY, hz, (6.5 + rnd() * 2.5) * scale);
  }
  const [p1x, p1z] = P(-10 * scale, 4 * scale);
  addPalm(boxes, p1x, 4.4 * scale, p1z, (6 + rnd() * 2.5) * scale);
  if (rnd() > 0.4) {
    const [p2x, p2z] = P(-5 * scale, -8 * scale);
    addVoxelTree(boxes, p2x, 4.4 * scale, p2z, (4.5 + rnd() * 2) * scale);
  }

  // Occasional small wooden pier jutting into the lagoon
  if (rnd() > 0.5) {
    const [dx, dz] = P(baseW * 0.52, 0);
    boxes.push({ x: dx, y: 1.6, z: dz, sx: 14 * scale, sy: 0.7, sz: 3.4 * scale, ry, color: PALETTE.wood });
  }

  return {
    boxes,
    colliders: [
      { x: cx, z: cz, r: 21 * scale, topY: 6 * scale },
      { x: hx, z: hz, r: 10 * scale, topY: topY + 6 * scale }
    ]
  };
}

function createCloudShaderMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: SUN_DIR.clone() },
      uTopColor: { value: new THREE.Color(0xffffff) },
      uMidColor: { value: new THREE.Color(0xe6f5ff) },
      uBellyColor: { value: new THREE.Color(0x9bd2f2) },
      uFogColor: { value: new THREE.Color(PALETTE.fog) },
      uFogNear: { value: 1750.0 },
      uFogFar: { value: 4700.0 },
      uFade: { value: 1.0 }
    },
    vertexShader: /* glsl */ `
      attribute vec3 color;
      varying vec3 vColor;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      varying float vFogDepth;

      void main() {
        vColor = color;
        vLocalPos = position;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);

        vec4 mvPos = viewMatrix * worldPos;
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uBellyColor;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform float uFade;

      varying vec3 vColor;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      varying float vFogDepth;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);

        // Wrapped subsurface sunlight scattering (airy bright cloud shading, never harsh dark gray!)
        float sunWrap = dot(N, uSunDir) * 0.5 + 0.5;
        float upFactor = N.y * 0.5 + 0.5;

        // Vertical gradient inside each cloud (soft translucent sky-blue belly -> bright white top)
        float hGrad = clamp((vLocalPos.y + 18.0) / 40.0, 0.0, 1.0);

        // Fast analytical vapor variation (replaces 4x 3D value-noise octaves for ~10x faster cloud shading!)
        vec3 p = vLocalPos * 0.12 + vec3(uTime * 0.05, uTime * 0.02, -uTime * 0.04);
        float wisp = 0.5
          + 0.28 * sin(p.x * 1.7 + cos(p.z * 1.3 + p.y))
          + 0.22 * cos(p.y * 1.9 - sin(p.x * 1.1 - p.z * 1.5));

        // Blend airy palette (sky-blue vapor underside -> luminous white crown)
        float lightMix = clamp(sunWrap * 0.52 + upFactor * 0.32 + hGrad * 0.24 + (wisp - 0.5) * 0.22, 0.0, 1.0);
        vec3 col = mix(uBellyColor, uMidColor, smoothstep(0.12, 0.58, lightMix));
        col = mix(col, uTopColor, smoothstep(0.50, 0.88, lightMix));

        // Tint subtly with per-cube height tier + airy Fresnel rim glow
        col = mix(col, col * vColor, 0.45);
        float rim = pow(1.0 - max(dot(N, V), 0.0), 2.4);
        col = mix(col, uTopColor, rim * 0.24);

        // Atmospheric sky fade toward far horizon
        float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
        col = mix(col, uFogColor, fogFactor);

        // Soft airy cloud translucency (slightly thinner on underside & gracefully fades when flying inside)
        float baseAlpha = mix(0.76, 0.94, smoothstep(0.1, 0.75, hGrad * 0.7 + wisp * 0.4));
        float alpha = baseAlpha * uFade * (1.0 - fogFactor * 0.35);

        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: true,
    toneMapped: false
  });
}

function buildSingleSculptedCloud(scale, rand) {
  const boxes = [];
  const u = (6.6 + rand() * 2.8) * scale;
  const occupied = new Set();

  const placeCube = (gx, gy, gz, sizeMul = 1.0, tier = 'mid') => {
    const key = `${gx},${gy},${gz}`;
    if (occupied.has(key)) return;
    occupied.add(key);

    const color =
      tier === 'belly'
        ? 0xd6efff
        : tier === 'mid'
        ? 0xf2faff
        : 0xffffff;

    boxes.push({
      x: gx * u,
      y: gy * u,
      z: gz * u,
      sx: u * sizeMul,
      sy: u * sizeMul,
      sz: u * sizeMul,
      color
    });
  };

  // Same sculpted cumulus style as the original, but each cloud picks its own lobe count,
  // spacing, width and height so the sky never repeats one stamp.
  const lobeCount = 1 + Math.floor(rand() * 3); // 1..3 lobes
  const lobes = [{ ox: 0, oy: 0, oz: 0, tall: rand() > 0.35, wide: rand() > 0.6 }];
  let dir = rand() > 0.5 ? 1 : -1;
  for (let i = 1; i < lobeCount; i++) {
    const prev = lobes[i - 1];
    lobes.push({
      ox: prev.ox + dir * (2 + Math.floor(rand() * 2)),
      oy: rand() > 0.5 ? -1 : 0,
      oz: prev.oz + (rand() > 0.5 ? 1 : -1) * Math.floor(rand() * 2),
      tall: rand() > 0.55,
      wide: rand() > 0.7
    });
    if (rand() > 0.6) dir = -dir;
  }

  for (const lobe of lobes) {
    const { ox, oy, oz, tall, wide } = lobe;
    const halfW = wide ? 3 : 2;

    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        if (Math.abs(dx) === 1 && Math.abs(dz) === 1 && rand() > 0.4) continue;
        placeCube(ox + dx, oy - 1, oz + dz, 1.06, 'belly');
      }
    }
    placeCube(ox, oy - 2, oz, 0.94, 'belly');

    for (let dx = -halfW; dx <= halfW; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        if (Math.abs(dx) === halfW && dz !== 0) continue;
        if (Math.abs(dx) === halfW && rand() > 0.6) continue;
        placeCube(ox + dx, oy, oz + dz, 1.1, 'mid');
      }
    }
    if (rand() > 0.3) placeCube(ox, oy, oz + (rand() > 0.5 ? 2 : -2), 1.02, 'mid');

    placeCube(ox, oy + 1, oz, 1.12, 'top');
    placeCube(ox - 1, oy + 1, oz, 1.02, 'top');
    if (rand() > 0.35) placeCube(ox + 1, oy + 1, oz, 1.0, 'top');
    if (rand() > 0.4) placeCube(ox, oy + 1, oz + (rand() > 0.5 ? 1 : -1), 1.0, 'top');

    if (tall) {
      const px = ox + (rand() > 0.5 ? 0 : -1);
      placeCube(px, oy + 2, oz, 1.06, 'top');
      if (rand() > 0.4) placeCube(px, oy + 3, oz, 0.94, 'top');
    }
  }

  // 0-2 small detached satellite puffs floating below-offset
  const satellites = rand() > 0.3 ? (rand() > 0.6 ? 2 : 1) : 0;
  for (let s = 0; s < satellites; s++) {
    const sx = (rand() > 0.5 ? -1 : 1) * (3 + Math.floor(rand() * 2));
    const sy = -2 - Math.floor(rand() * 2);
    const sz = rand() > 0.5 ? 2 : -2;
    placeCube(sx, sy, sz, 0.96, 'belly');
    placeCube(sx + 1, sy, sz, 0.9, 'mid');
    placeCube(sx, sy + 1, sz, 0.94, 'top');
  }

  let ex = 0;
  let ey = 0;
  let ez = 0;
  for (const b of boxes) {
    ex = Math.max(ex, Math.abs(b.x) + u * 0.5);
    ey = Math.max(ey, Math.abs(b.y) + u * 0.5);
    ez = Math.max(ez, Math.abs(b.z) + u * 0.5);
  }

  const geo = mergeColoredBoxes(boxes, { ao: false });
  return { geo, radius: Math.max(ex, ey, ez), rx: ex, ry: ey, rz: ez };
}

function buildClouds() {
  const group = new THREE.Group();
  const cloudList = [];

  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // More clouds than before (mid combat layer + high majestic layer), spread over the compact map
  const specs = [];
  const placed = [];
  const tryPlace = (count, yMin, yMax, sMin, sMax, minGap, maxR) => {
    let guard = 0;
    while (count > 0 && guard++ < 800) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * maxR;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const y = yMin + rand() * (yMax - yMin);
      if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < minGap && Math.abs(p.y - y) < 90)) continue;
      placed.push({ x, y, z });
      specs.push({ x, y, z, s: sMin + rand() * (sMax - sMin) });
      count--;
    }
  };
  tryPlace(15, 118, 160, 0.9, 1.2, 210, 1050);
  // High deck (was 8): a few more, a bit lower and bigger, so you can climb over them (ceiling 420m)
  tryPlace(12, 240, 300, 1.4, 1.8, 290, 1150);

  for (let i = 0; i < specs.length; i++) {
    const sp = specs[i];
    const built = buildSingleSculptedCloud(sp.s, rand);
    const mat = createCloudShaderMaterial();
    const mesh = new THREE.Mesh(built.geo, mat);
    mesh.position.set(sp.x, sp.y, sp.z);
    mesh.rotation.y = rand() * Math.PI * 2;
    mesh.castShadow = sp.y < 200;
    group.add(mesh);

    cloudList.push({
      mesh,
      mat,
      baseY: sp.y,
      r: built.radius,
      rx: built.rx,
      ry: built.ry,
      rz: built.rz,
      cosY: Math.cos(mesh.rotation.y),
      sinY: Math.sin(mesh.rotation.y),
      speed: 2.2 + rand() * 2.0, // slow, calm wind drift across the sky
      bobPhase: rand() * Math.PI * 2,
      fade: 1.0
    });
  }

  return { group, list: cloudList };
}

class CaptureBase {
  constructor(id, name, pos, beaconPos, turretPos, scene) {
    this.id = id;
    this.name = name;
    this.perk = BASE_PERKS[id];
    this.position = pos.clone();
    this.beaconPos = beaconPos.clone();
    this.turretPos = turretPos.clone();
    this.turretWorldPos = turretPos.clone().add(new THREE.Vector3(0, 3.0, 0));
    this.radius = WORLD.BASE_CAPTURE_RADIUS;
    this.owner = TEAM.NEUTRAL;
    this.capturingTeam = TEAM.NEUTRAL;
    this.progress = 0;
    this.contested = false;
    this.blueWeight = 0;
    this.redWeight = 0;
    this.blueCount = 0;
    this.redCount = 0;
    this.pulseTime = 0;
    this.lastQuarter = 0;

    // Turn-inertia grace period, regen delay & low-pass fly-by capture bursts
    this.presenceTimers = new Map();
    this.insideSet = new Set();
    this.flybyCooldowns = new Map();
    this.regenDelayTimer = 0;
    this.impulseFlash = 0;
    this.impulseFlashColor = TEAM_META[TEAM.NEUTRAL].primary;

    // Destructible light AA defense turret (activates when captured!)
    this.turretMaxHp = WORLD.BASE_TURRET_MAX_HP;
    this.turretHp = 0;
    this.turretAlive = false;
    this.turretFireTimer = 0;
    this.turretBrokenTimer = 0;
    this.turretEmpTimer = 0;
    this.turretHitFlash = 0;
    this.turretSmokeTimer = 0;

    this.group = new THREE.Group();
    this._buildVisuals();
    scene.add(this.group);
    this.updateVisuals(0);
  }

  _buildVisuals() {
    // 1. Clean subtle boundary ring at sea level
    const ringGeo = new THREE.RingGeometry(this.radius - 3.0, this.radius, 56);
    ringGeo.rotateX(-Math.PI / 2);
    this.groundRingMat = new THREE.MeshBasicMaterial({
      color: TEAM_META[TEAM.NEUTRAL].primary,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.58,
      toneMapped: false
    });
    this.groundRing = new THREE.Mesh(ringGeo, this.groundRingMat);
    this.groundRing.position.set(this.position.x, 1.4, this.position.z);
    this.group.add(this.groundRing);

    // 2. Voxel beacon tower: stepped plinth, lattice mast, progress bars, flag + glowing diamond crown
    this.pylonGroup = new THREE.Group();
    this.pylonGroup.position.copy(this.beaconPos);

    const boxes = [];
    const B = (x, y, z, sx, sy, sz, color) => boxes.push({ x, y, z, sx, sy, sz, color });
    // Plinth
    B(0, 0.8, 0, 13, 1.6, 13, PALETTE.rockLight);
    B(0, 2.2, 0, 10, 1.2, 10, PALETTE.white);
    B(0, 3.3, 0, 7.5, 1.0, 7.5, PALETTE.metal);
    // Lattice mast: 4 corner posts + cross bands
    for (const [px, pz] of [[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]]) {
      B(px, 28, pz, 0.7, 49, 0.7, PALETTE.metal);
    }
    for (let y = 7; y <= 51; y += 5.2) {
      B(0, y + 2.6, 0, 4.1, 0.35, 4.1, PALETTE.metalDark);
    }
    B(0, 28, 0, 1.4, 49, 1.4, PALETTE.white);
    // Top cap
    B(0, 52.8, 0, 5.2, 1.2, 5.2, PALETTE.metalDark);
    B(0, 54.0, 0, 3.0, 1.2, 3.0, PALETTE.white);
    const towerMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15 });
    const tower = new THREE.Mesh(mergeColoredBoxes(boxes), towerMat);
    tower.castShadow = true;
    tower.receiveShadow = true;
    this.pylonGroup.add(tower);

    // Team-colored corner lamps on the plinth (glow via bloom)
    this.lampMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const lampGeo = new THREE.BoxGeometry(1.1, 1.1, 1.1);
    for (const [lx, lz] of [[-5.6, -5.6], [5.6, -5.6], [-5.6, 5.6], [5.6, 5.6]]) {
      const lamp = new THREE.Mesh(lampGeo, this.lampMat);
      lamp.position.set(lx, 2.2, lz);
      this.pylonGroup.add(lamp);
    }

    // Progress bars (8 segments) wrapped around the lattice
    this.segments = [];
    const barGeo = new THREE.BoxGeometry(5.0, 3.4, 5.0);
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: PALETTE.white,
        roughness: 0.35,
        emissive: 0x000000,
        emissiveIntensity: 0.35
      });
      const bar = new THREE.Mesh(barGeo, mat);
      bar.position.y = 9 + i * 5.2;
      bar.castShadow = true;
      this.pylonGroup.add(bar);
      this.segments.push({ mesh: bar, mat });
    }

    // Flag with the base letter, recolored to the owner's team
    this.flagCanvas = document.createElement('canvas');
    this.flagCanvas.width = 128;
    this.flagCanvas.height = 80;
    this.flagTex = new THREE.CanvasTexture(this.flagCanvas);
    this.flagTex.colorSpace = THREE.SRGBColorSpace;
    this.flagTex.magFilter = THREE.NearestFilter;
    const flagGeo = new THREE.PlaneGeometry(11, 6.8, 6, 1);
    flagGeo.translate(5.5 + 2.1, 0, 0);
    this.flag = new THREE.Mesh(
      flagGeo,
      new THREE.MeshStandardMaterial({ map: this.flagTex, side: THREE.FrontSide, roughness: 0.8 })
    );
    this.flag.position.y = 50.6;
    this.flag.castShadow = true;
    // Back face shares the waving vertices but uses mirrored UVs so the letter never reads backwards
    const backGeo = new THREE.BufferGeometry();
    backGeo.setAttribute('position', flagGeo.attributes.position);
    backGeo.setAttribute('normal', flagGeo.attributes.normal);
    const uvs = flagGeo.attributes.uv.array.slice();
    for (let i = 0; i < uvs.length; i += 2) uvs[i] = 1 - uvs[i];
    backGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    backGeo.setIndex(flagGeo.index);
    const flagBack = new THREE.Mesh(
      backGeo,
      new THREE.MeshStandardMaterial({ map: this.flagTex, side: THREE.BackSide, roughness: 0.8 })
    );
    this.flag.add(flagBack);
    this.flagBasePos = flagGeo.attributes.position.array.slice();
    this.pylonGroup.add(this.flag);
    this._flagOwner = null;
    this._drawFlag();

    const crownGeo = new THREE.BoxGeometry(8.5, 8.5, 8.5);
    this.crownMat = new THREE.MeshStandardMaterial({
      color: TEAM_META[TEAM.NEUTRAL].primary,
      emissive: TEAM_META[TEAM.NEUTRAL].primary,
      emissiveIntensity: 0.35,
      roughness: 0.25
    });
    this.crown = new THREE.Mesh(crownGeo, this.crownMat);
    this.crown.position.y = 60;
    this.crown.rotation.set(Math.PI * 0.25, 0, Math.PI * 0.25);
    this.crown.castShadow = true;
    this.pylonGroup.add(this.crown);

    this.group.add(this.pylonGroup);

    // 3. Destructible light AA turret: armored ring, team-colored head with stripe, twin barrels
    this.turretMount = new THREE.Group();
    this.turretMount.position.copy(this.turretPos);

    const ring = new THREE.Mesh(
      new THREE.BoxGeometry(6.4, 0.8, 6.4),
      new THREE.MeshStandardMaterial({ color: PALETTE.metalDark, roughness: 0.5 })
    );
    ring.position.y = 0.4;
    ring.castShadow = true;
    this.turretMount.add(ring);

    this.turretHeadMat = new THREE.MeshStandardMaterial({
      color: TEAM_META[TEAM.NEUTRAL].primary,
      roughness: 0.42
    });
    const head = new THREE.Mesh(new THREE.BoxGeometry(5.0, 3.0, 5.0), this.turretHeadMat);
    head.position.y = 2.2;
    head.castShadow = true;
    this.turretMount.add(head);
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(5.1, 0.6, 5.1),
      new THREE.MeshStandardMaterial({ color: PALETTE.white, roughness: 0.4 })
    );
    stripe.position.y = 2.9;
    this.turretMount.add(stripe);
    const hatch = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.6, 2.2),
      new THREE.MeshStandardMaterial({ color: PALETTE.cockpit, roughness: 0.3 })
    );
    hatch.position.set(0, 4.0, 0.8);
    this.turretMount.add(hatch);

    this.turretGunPivot = new THREE.Group();
    this.turretGunPivot.position.y = 2.6;
    const barrelMat = new THREE.MeshStandardMaterial({ color: PALETTE.metalDark, roughness: 0.4 });
    const tipMat = new THREE.MeshStandardMaterial({ color: PALETTE.metal, roughness: 0.4 });
    const bGeo = new THREE.BoxGeometry(0.8, 0.8, 7.2);
    const tGeo = new THREE.BoxGeometry(1.15, 1.15, 0.9);
    for (const bx of [-1.05, 1.05]) {
      const barrel = new THREE.Mesh(bGeo, barrelMat);
      barrel.position.set(bx, 0, -3.4);
      const tip = new THREE.Mesh(tGeo, tipMat);
      tip.position.set(bx, 0, -7.0);
      this.turretGunPivot.add(barrel, tip);
    }
    this.turretMount.add(this.turretGunPivot);

    this.turretMount.visible = false;
    this.group.add(this.turretMount);
  }

  _drawFlag() {
    const ctx = this.flagCanvas.getContext('2d');
    const owner = this.owner;
    const bg = owner === TEAM.NEUTRAL ? '#e2e8f0' : TEAM_META[owner].hex;
    const fg = owner === TEAM.NEUTRAL ? '#475569' : '#ffffff';
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 128, 80);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(0, 0, 128, 8);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(0, 72, 128, 8);
    ctx.fillStyle = fg;
    ctx.font = '900 60px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.id, 64, 43);
    this.flagTex.needsUpdate = true;
    this._flagOwner = owner;
  }

  activateTurret(teamId) {
    this.turretHp = this.turretMaxHp;
    this.turretAlive = true;
    this.turretBrokenTimer = 0;
    this.turretEmpTimer = 0;
    this.turretFireTimer = 0.5;
    this.turretHeadMat.color.setHex(TEAM_META[teamId].primary);
    this.turretHeadMat.emissive.setHex(0x000000);
    this.turretMount.visible = true;
  }

  deactivateTurret() {
    this.turretHp = 0;
    this.turretAlive = false;
    this.turretEmpTimer = 0;
    this.turretMount.visible = false;
  }

  disableTurretEMP(duration, effects = null) {
    if (!this.turretAlive || this.owner === TEAM.NEUTRAL) return false;
    this.turretEmpTimer = Math.max(this.turretEmpTimer, duration);
    effects?.spawnEmpSparks(this.turretWorldPos, 10);
    return true;
  }

  damageTurret(amount, effects) {
    if (!this.turretAlive || this.owner === TEAM.NEUTRAL) return false;
    this.turretHp -= amount;
    this.turretHitFlash = 0.09;
    if (this.turretHp <= 0) {
      this.turretHp = 0;
      this.turretAlive = false;
      this.turretMount.visible = false;
      this.turretBrokenTimer = WORLD.BASE_TURRET_BREAK_DURATION;
      effects?.spawnExplosion(
        this.turretWorldPos,
        [TEAM_META[this.owner].primary, PALETTE.metal, PALETTE.white],
        0.95
      );
      return true;
    }
    return false;
  }

  getTeamProgress(teamId) {
    if (teamId === TEAM.BLUE) return Math.max(0, this.progress);
    if (teamId === TEAM.RED) return Math.max(0, -this.progress);
    return 0;
  }

  hasAircraftPresence(aircraftId) {
    const inside = this.insideSet.has(aircraftId);
    const rem = this.presenceTimers.get(aircraftId) || 0;
    return {
      active: inside || rem > 0,
      inside,
      graceRemaining: inside ? WORLD.BASE_GRACE_TIME : rem
    };
  }

  clearPresence(aircraftId) {
    this.insideSet.delete(aircraftId);
    this.presenceTimers.delete(aircraftId);
  }

  _resolveOwnershipTransitions(prevOwner, activeBluePlanes, activeRedPlanes, creditAircraft, onBaseEvent) {
    if (this.progress >= 1 && this.owner !== TEAM.BLUE) {
      this.owner = TEAM.BLUE;
      this.activateTurret(TEAM.BLUE);
      const credited = new Set();
      let playerCredited = false;
      for (const p of activeBluePlanes) {
        if (p.isPlayer) playerCredited = true;
        else p.captures += 1;
        credited.add(p.id);
      }
      if (creditAircraft && creditAircraft.team === TEAM.BLUE && !credited.has(creditAircraft.id)) {
        if (creditAircraft.isPlayer) playerCredited = true;
        else creditAircraft.captures += 1;
      }
      onBaseEvent?.(this, 'captured', TEAM.BLUE, prevOwner, { playerCredited });
      return 'captured';
    } else if (this.progress <= -1 && this.owner !== TEAM.RED) {
      this.owner = TEAM.RED;
      this.activateTurret(TEAM.RED);
      const credited = new Set();
      let playerCredited = false;
      for (const p of activeRedPlanes) {
        if (p.isPlayer) playerCredited = true;
        else p.captures += 1;
        credited.add(p.id);
      }
      if (creditAircraft && creditAircraft.team === TEAM.RED && !credited.has(creditAircraft.id)) {
        if (creditAircraft.isPlayer) playerCredited = true;
        else creditAircraft.captures += 1;
      }
      onBaseEvent?.(this, 'captured', TEAM.RED, prevOwner, { playerCredited });
      return 'captured';
    } else if (this.owner === TEAM.BLUE && this.progress <= 0) {
      this.owner = TEAM.NEUTRAL;
      this.deactivateTurret();
      onBaseEvent?.(this, 'neutralized', TEAM.RED, TEAM.BLUE);
      return 'neutralized';
    } else if (this.owner === TEAM.RED && this.progress >= 0) {
      this.owner = TEAM.NEUTRAL;
      this.deactivateTurret();
      onBaseEvent?.(this, 'neutralized', TEAM.BLUE, TEAM.RED);
      return 'neutralized';
    }
    return null;
  }

  applyCaptureImpulse(teamId, delta, sourceAircraft, reason, onBaseEvent, effects = null) {
    if (teamId !== TEAM.BLUE && teamId !== TEAM.RED) return 0;
    if (
      (teamId === TEAM.BLUE && this.owner === TEAM.BLUE && this.progress >= 1) ||
      (teamId === TEAM.RED && this.owner === TEAM.RED && this.progress <= -1)
    ) {
      return 0;
    }

    const prevOwner = this.owner;
    const prevProgress = this.progress;
    const signedDelta = teamId === TEAM.BLUE ? Math.abs(delta) : -Math.abs(delta);
    this.progress = THREE.MathUtils.clamp(this.progress + signedDelta, -1, 1);

    const applied = Math.abs(this.progress - prevProgress);
    if (applied <= 0.0001) return 0;

    // Pause passive enemy base regen whenever an attacker hits the objective
    if (this.owner !== TEAM.NEUTRAL && this.owner !== teamId) {
      this.regenDelayTimer = WORLD.BASE_REGEN_DELAY;
    }

    this.impulseFlash = 0.72;
    this.impulseFlashColor = TEAM_META[teamId].primary;

    if (effects && reason === 'flyby') {
      const burstPos = this.beaconPos.clone();
      burstPos.y += 48;
      effects.spawnRepairBurst(burstPos);
    }

    onBaseEvent?.(this, 'impulse', teamId, prevOwner, {
      reason,
      delta: applied,
      source: sourceAircraft
    });

    this._resolveOwnershipTransitions(prevOwner, [], [], sourceAircraft, onBaseEvent);
    return applied;
  }

  update(dt, aircraftList, onBaseEvent, weapons = null, effects = null, shipList = null) {
    let blueW = 0;
    let redW = 0;
    const bluePlanes = [];
    const redPlanes = [];
    this.insideSet.clear();

    // Tick down fly-by cooldowns
    for (const [id, cd] of this.flybyCooldowns.entries()) {
      const next = cd - dt;
      if (next <= 0) this.flybyCooldowns.delete(id);
      else this.flybyCooldowns.set(id, next);
    }

    const maxGraceDistSq = (this.radius * 1.65) * (this.radius * 1.65);
    const maxGraceY = WORLD.BASE_CAPTURE_MAX_Y + 75;
    const flybyRadiusSq = WORLD.BASE_FLYBY_RADIUS * WORLD.BASE_FLYBY_RADIUS;

    for (const a of aircraftList) {
      if (!a.alive) {
        this.presenceTimers.delete(a.id);
        this.flybyCooldowns.delete(a.id);
        continue;
      }

      const dx = a.position.x - this.position.x;
      const dz = a.position.z - this.position.z;
      const distSq = dx * dx + dz * dz;
      const inside = distSq <= this.radius * this.radius && a.position.y <= WORLD.BASE_CAPTURE_MAX_Y;

      let countsForCapture = false;
      if (inside) {
        this.insideSet.add(a.id);
        this.presenceTimers.set(a.id, WORLD.BASE_GRACE_TIME);
        countsForCapture = true;
      } else {
        const rem = this.presenceTimers.get(a.id);
        if (rem !== undefined) {
          if (distSq > maxGraceDistSq || a.position.y > maxGraceY) {
            this.presenceTimers.delete(a.id);
          } else {
            const nextRem = rem - dt;
            if (nextRem > 0) {
              this.presenceTimers.set(a.id, nextRem);
              countsForCapture = true;
            } else {
              this.presenceTimers.delete(a.id);
            }
          }
        }
      }

      if (countsForCapture) {
        if (a.team === TEAM.BLUE) {
          blueW += a.def.captureWeight;
          bluePlanes.push(a);
        } else {
          redW += a.def.captureWeight;
          redPlanes.push(a);
        }
      }

      // Low-pass Fly-By over the base beacon grants an instant capture burst!
      if (inside && a.position.y <= WORLD.BASE_FLYBY_MAX_Y && !this.flybyCooldowns.has(a.id)) {
        const bdx = a.position.x - this.beaconPos.x;
        const bdz = a.position.z - this.beaconPos.z;
        if (bdx * bdx + bdz * bdz <= flybyRadiusSq) {
          const alreadyOwnedFull =
            (a.team === TEAM.BLUE && this.owner === TEAM.BLUE && this.progress >= 1) ||
            (a.team === TEAM.RED && this.owner === TEAM.RED && this.progress <= -1);
          if (!alreadyOwnedFull) {
            this.flybyCooldowns.set(a.id, WORLD.BASE_FLYBY_COOLDOWN);
            const bonus =
              WORLD.BASE_FLYBY_BONUS * (0.85 + Math.min(a.def.captureWeight, 2.2) * 0.15);
            this.applyCaptureImpulse(a.team, bonus, a, 'flyby', onBaseEvent, effects);
          }
        }
      }
    }

    // Boats (patrulleros) capture bases too; destroyers and submarines do NOT capture bases
    if (shipList) {
      const boatCapR = this.radius + 10;
      const boatCapRSq = boatCapR * boatCapR;
      for (const s of shipList) {
        if (!s.alive || s.type !== 'boat' || !s.def.captureWeight) {
          this.presenceTimers.delete(s.id);
          continue;
        }
        const dx = s.position.x - this.position.x;
        const dz = s.position.z - this.position.z;
        const inside = dx * dx + dz * dz <= boatCapRSq;
        if (inside) {
          this.insideSet.add(s.id);
          this.presenceTimers.set(s.id, 1.5);
          if (s.team === TEAM.BLUE) {
            blueW += s.def.captureWeight;
            bluePlanes.push(s);
          } else if (s.team === TEAM.RED) {
            redW += s.def.captureWeight;
            redPlanes.push(s);
          }
        } else {
          this.presenceTimers.delete(s.id);
        }
      }
    }

    // Autonomous Enjambre drones inside the capture cylinder contribute capture weight too!
    if (weapons?.drones) {
      for (const d of weapons.drones) {
        if (!d.active || d.pos.y > WORLD.BASE_CAPTURE_MAX_Y) continue;
        const ddx = d.pos.x - this.position.x;
        const ddz = d.pos.z - this.position.z;
        if (ddx * ddx + ddz * ddz <= this.radius * this.radius) {
          if (d.team === TEAM.BLUE) blueW += d.captureWeight;
          else if (d.team === TEAM.RED) redW += d.captureWeight;
        }
      }
    }

    this.blueWeight = blueW;
    this.redWeight = redW;
    this.blueCount = bluePlanes.length;
    this.redCount = redPlanes.length;
    this.contested = blueW > 0 && redW > 0;

    if (this.turretBrokenTimer > 0) {
      this.turretBrokenTimer = Math.max(0, this.turretBrokenTimer - dt);
    }
    if (this.regenDelayTimer > 0) {
      this.regenDelayTimer = Math.max(0, this.regenDelayTimer - dt);
    }

    const net = blueW - redW;
    const prevOwner = this.owner;
    const prevAbs = Math.abs(this.progress);

    if (Math.abs(net) > 0.01) {
      const clampedNet = Math.sign(net) * Math.min(Math.abs(net), 4.0);
      // Bonus neutralization/capture speed if the defender's AA turret was destroyed!
      const isAttackingEnemy =
        (this.owner === TEAM.BLUE && net < 0) || (this.owner === TEAM.RED && net > 0);
      if (isAttackingEnemy) {
        this.regenDelayTimer = WORLD.BASE_REGEN_DELAY;
      }
      const speedMult =
        isAttackingEnemy && this.turretBrokenTimer > 0 ? WORLD.BASE_TURRET_BREAK_BOOST : 1.0;

      this.progress = THREE.MathUtils.clamp(
        this.progress + clampedNet * WORLD.BASE_CAPTURE_RATE * speedMult * dt,
        -1,
        1
      );
      this.capturingTeam = net > 0 ? TEAM.BLUE : TEAM.RED;

      // Subtle 25/50/75% audio tick cue when actively moving progress
      const curQuarter = Math.floor(Math.abs(this.progress) * 4);
      const prevQuarter = Math.floor(prevAbs * 4);
      if (curQuarter !== prevQuarter && curQuarter >= 1 && curQuarter <= 3) {
        onBaseEvent?.(this, 'tick', this.capturingTeam, prevOwner, curQuarter);
      }

      this._resolveOwnershipTransitions(prevOwner, bluePlanes, redPlanes, null, onBaseEvent);
    } else {
      this.capturingTeam = TEAM.NEUTRAL;
      if (this.regenDelayTimer <= 0 && blueW === 0 && redW === 0) {
        if (this.owner === TEAM.BLUE && this.progress < 1) {
          this.progress = Math.min(1, this.progress + 0.025 * dt);
        } else if (this.owner === TEAM.RED && this.progress > -1) {
          this.progress = Math.max(-1, this.progress - 0.025 * dt);
        }
      }
    }

    // Update base light AA turret targeting & firing
    this._updateTurret(dt, aircraftList, weapons, effects);
    this.updateVisuals(dt);
  }

  _updateTurret(dt, aircraftList, weapons, effects) {
    if (this.turretHitFlash > 0) {
      this.turretHitFlash -= dt;
    }

    if (!this.turretAlive || this.owner === TEAM.NEUTRAL) {
      // Rising wisps of smoke for a few seconds after turret is destroyed
      if (this.turretBrokenTimer > 0 && effects) {
        this.turretSmokeTimer += dt;
        if (this.turretSmokeTimer >= 0.24) {
          this.turretSmokeTimer = 0;
          effects.spawnSmoke(this.turretWorldPos, this.turretBrokenTimer > 11);
        }
      }
      return;
    }

    // EMP-disabled base AA turret sparks and stays offline until timer expires
    if (this.turretEmpTimer > 0) {
      this.turretEmpTimer = Math.max(0, this.turretEmpTimer - dt);
      this.turretHeadMat.emissive.setHex(
        Math.sin(this.pulseTime * 22) > 0 ? 0x22b8cf : 0x0b4f6c
      );
      this.turretGunPivot.rotation.x = 0.12;
      if (effects) {
        this.turretSmokeTimer += dt;
        if (this.turretSmokeTimer >= 0.28) {
          this.turretSmokeTimer = 0;
          effects.spawnEmpSparks(this.turretWorldPos, 4);
        }
      }
      return;
    }

    this.turretHeadMat.emissive.setHex(this.turretHitFlash > 0 ? 0x777777 : 0x000000);

    if (this.turretFireTimer > 0) this.turretFireTimer -= dt;

    // Look for nearest visible enemy aircraft within moderate defense range (~215u; stealthed Espectro is invisible!)
    const maxRange = 215;
    let target = null;
    let bestDistSq = maxRange * maxRange;
    for (const a of aircraftList) {
      if (!a.alive || a.team === this.owner || a.stealthTimer > 0) continue;
      const dSq = a.position.distanceToSquared(this.turretWorldPos);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        target = a;
      }
    }

    if (target) {
      const dist = Math.sqrt(bestDistSq);
      const aaSpeed = 420;
      const lead = target.position.clone().addScaledVector(target.velocity, (dist / aaSpeed) * 0.55);
      const dir = lead.sub(this.turretWorldPos);
      const horiz = Math.hypot(dir.x, dir.z);

      // Smooth turret tracking so fast fly-bys and tight turns can out-maneuver base AA
      const desiredYaw = Math.atan2(-dir.x, -dir.z);
      let yawDiff = desiredYaw - this.turretMount.rotation.y;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      this.turretMount.rotation.y += THREE.MathUtils.clamp(yawDiff, -dt * 2.4, dt * 2.4);
      this.turretGunPivot.rotation.x = THREE.MathUtils.clamp(
        Math.atan2(dir.y, Math.max(1, horiz)),
        0.05,
        1.35
      );

      if (this.turretFireTimer <= 0 && weapons) {
        this.turretFireTimer = 0.92 + Math.random() * 0.25; // calmer, less oppressive AA cadence
        dir.normalize();
        // ~45% base miss probability (higher if target is boosting/dodging) so tracers zip past instead of laser-hitting
        const missChance = target.boosting || target.evadeTimer > 0 || Math.abs(target.bank || 0) > 0.55 ? 0.62 : 0.45;
        if (Math.random() < missChance) {
          const missAng = (Math.random() < 0.5 ? -1 : 1) * (0.12 + Math.random() * 0.1);
          const missY = (Math.random() - 0.5) * 0.16;
          const ca = Math.cos(missAng);
          const sa = Math.sin(missAng);
          const nx = dir.x * ca - dir.z * sa;
          const nz = dir.x * sa + dir.z * ca;
          dir.set(nx, dir.y + missY, nz).normalize();
        }
        const muzzle = this.turretWorldPos.clone().addScaledVector(dir, 5.0);
        weapons.spawnAABullet(this.owner, muzzle, dir, {
          damage: 7,
          speed: aaSpeed,
          spread: 0.085,
          label: `AA BASE ${this.id}`
        });
        effects?.spawnMuzzleFlash(muzzle, new THREE.Vector3());
      }
    } else {
      this.turretMount.rotation.y += dt * 0.4;
      this.turretGunPivot.rotation.x = 0.42;
    }
  }

  updateVisuals(dt) {
    this.pulseTime += dt;
    if (this.impulseFlash > 0) {
      this.impulseFlash = Math.max(0, this.impulseFlash - dt * 1.45);
    }

    this.crown.rotation.y += dt * (1.1 + this.impulseFlash * 4.5);
    this.crown.position.y = 60 + Math.sin(this.pulseTime * 2.4) * 2.2;

    const ownerColor = TEAM_META[this.owner].primary;
    const displayColor =
      this.impulseFlash > 0.25
        ? this.impulseFlashColor
        : this.contested
          ? Math.sin(this.pulseTime * 8) > 0
            ? PALETTE.amber
            : PALETTE.white
          : ownerColor;

    this.groundRingMat.color.setHex(displayColor);
    this.groundRingMat.opacity = 0.56 + this.impulseFlash * 0.36;
    this.crownMat.color.setHex(displayColor);
    this.crownMat.emissive.setHex(displayColor);

    const fillCount = Math.round(Math.abs(this.progress) * this.segments.length);
    const fillColor = this.progress >= 0 ? TEAM_META[TEAM.BLUE].primary : TEAM_META[TEAM.RED].primary;
    for (let i = 0; i < this.segments.length; i++) {
      const lit = i < fillCount;
      this.segments[i].mat.color.setHex(lit ? fillColor : 0xf1f5f9);
      this.segments[i].mat.emissive.setHex(lit ? fillColor : 0x000000);
    }

    // Plinth lamps glow in the current display color; flag repaints when the owner changes and waves
    this.lampMat.color.setHex(displayColor).multiplyScalar(this.owner === TEAM.NEUTRAL && !this.contested ? 1.0 : 1.45);
    if (this._flagOwner !== this.owner) this._drawFlag();
    const fp = this.flag.geometry.attributes.position;
    const base = this.flagBasePos;
    for (let i = 0; i < fp.count; i++) {
      const x = base[i * 3] - 2.1;
      fp.array[i * 3 + 2] = Math.sin(this.pulseTime * 3.2 - x * 0.55) * x * 0.09;
    }
    fp.needsUpdate = true;
  }
}

class CarrierStation {
  constructor({ id, name, team, capturable = false, position, turretAnchors, deckY, runwayYaw, scene }) {
    this.id = id;
    this.name = name;
    this.capturable = capturable;
    this.initialTeam = team;
    this.owner = team;
    this.team = team;
    this.position = position.clone();
    this.carrierPos = position.clone();
    this.deckY = deckY ?? 10.5;
    this.runwayYaw = runwayYaw ?? 0;
    this.radius = capturable ? WORLD.CARRIER_CAPTURE_RADIUS : 140;
    this.landingRadius = 64;
    this.defenseRadius = capturable ? 185 : 210;
    this.maxAltitude = 240;
    this.resupplyDuration = 2.6;

    // Capture state (active only when capturable === true)
    this.progress = team === TEAM.BLUE ? 1 : team === TEAM.RED ? -1 : 0;
    this.capturingTeam = TEAM.NEUTRAL;
    this.contested = false;
    this.blueWeight = 0;
    this.redWeight = 0;
    this.blueCount = 0;
    this.redCount = 0;
    this.presenceTimers = new Map();
    this.insideSet = new Set();
    this.flybyCooldowns = new Map();
    this.regenDelayTimer = 0;
    this.impulseFlash = 0;
    this.impulseFlashColor = TEAM_META[TEAM.NEUTRAL].primary;

    this.turrets = [];
    this.fireTimer = 0;
    this.pulseTime = 0;

    this.group = new THREE.Group();
    this._buildVisuals(turretAnchors);
    scene.add(this.group);
    this._syncTeamColors();
  }

  _buildVisuals(turretAnchors) {
    const cosY = Math.cos(this.runwayYaw);
    const sinY = Math.sin(this.runwayYaw);

    // 1. Sea-level carrier capture / recharge boundary ring
    const ringGeo = new THREE.RingGeometry(this.radius - 2.8, this.radius, 56);
    ringGeo.rotateX(-Math.PI / 2);
    this.ringMat = new THREE.MeshBasicMaterial({
      color: TEAM_META[this.owner].primary,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.48,
      toneMapped: false
    });
    this.groundRing = new THREE.Mesh(ringGeo, this.ringMat);
    this.groundRing.position.set(this.position.x, 1.25, this.position.z);
    this.group.add(this.groundRing);

    // 2. Dynamic team-colored bow/stern flight-deck stripes (change color on capture!)
    this.teamAccentMat = new THREE.MeshStandardMaterial({
      color: TEAM_META[this.owner].primary,
      emissive: TEAM_META[this.owner].primary,
      emissiveIntensity: 0.25,
      roughness: 0.35
    });
    for (const lz of [-54, 54]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(28, 0.45, 7), this.teamAccentMat);
      stripe.position.set(
        this.position.x + lz * sinY,
        this.deckY + 0.15,
        this.position.z + lz * cosY
      );
      stripe.rotation.y = this.runwayYaw;
      this.group.add(stripe);
    }

    // Bridge crown beacon
    this.crownMat = new THREE.MeshStandardMaterial({
      color: TEAM_META[this.owner].primary,
      emissive: TEAM_META[this.owner].primary,
      emissiveIntensity: 0.45,
      roughness: 0.25
    });
    this.crown = new THREE.Mesh(new THREE.BoxGeometry(5.5, 5.5, 5.5), this.crownMat);
    this.crown.position.set(
      this.position.x + 15.5 * cosY + 10 * sinY,
      36.5,
      this.position.z - 15.5 * sinY + 10 * cosY
    );
    this.crown.rotation.set(Math.PI * 0.25, 0, Math.PI * 0.25);
    this.group.add(this.crown);

    // 3. Floating voxel "+" recharge emblem hovering above the starboard bridge
    this.emblem = new THREE.Group();
    this.emblemBaseY = 46;
    this.emblem.position.set(
      this.position.x + 15.5 * cosY + 10 * sinY,
      this.emblemBaseY,
      this.position.z - 15.5 * sinY + 10 * cosY
    );
    this.embMat = new THREE.MeshStandardMaterial({
      color: 0x38d9a9,
      emissive: 0x12b886,
      emissiveIntensity: 0.45,
      roughness: 0.3
    });
    const barA = new THREE.Mesh(new THREE.BoxGeometry(9.5, 2.8, 2.8), this.embMat);
    const barB = new THREE.Mesh(new THREE.BoxGeometry(2.8, 9.5, 2.8), this.embMat);
    this.emblem.add(barA, barB);
    this.group.add(this.emblem);

    // 4. Animated twin-barrel deck AA turrets
    const headGeo = new THREE.BoxGeometry(5.0, 3.2, 5.0);
    this.turretHeadMat = new THREE.MeshStandardMaterial({
      color: TEAM_META[this.owner].primary,
      roughness: 0.45
    });
    const barrelGeo = new THREE.BoxGeometry(0.9, 0.9, 7.0);
    const barrelMat = new THREE.MeshStandardMaterial({ color: PALETTE.metalDark, roughness: 0.4 });

    for (const anchor of turretAnchors) {
      const mount = new THREE.Group();
      mount.position.copy(anchor);
      const head = new THREE.Mesh(headGeo, this.turretHeadMat);
      head.position.y = 1.7;
      head.castShadow = true;
      mount.add(head);

      const gunPivot = new THREE.Group();
      gunPivot.position.y = 2.3;
      const bL = new THREE.Mesh(barrelGeo, barrelMat);
      bL.position.set(-1.05, 0, -3.2);
      const bR = new THREE.Mesh(barrelGeo, barrelMat);
      bR.position.set(1.05, 0, -3.2);
      gunPivot.add(bL, bR);
      mount.add(gunPivot);

      this.group.add(mount);
      this.turrets.push({ mount, gunPivot, origin: anchor.clone().add(new THREE.Vector3(0, 3.0, 0)) });
    }
  }

  _syncTeamColors() {
    this.team = this.owner;
    const ownerColor = TEAM_META[this.owner].primary;
    this.teamAccentMat.color.setHex(ownerColor);
    this.teamAccentMat.emissive.setHex(ownerColor);
    this.turretHeadMat.color.setHex(ownerColor);

    if (this.owner === TEAM.NEUTRAL) {
      this.embMat.color.setHex(0xe2e8f0);
      this.embMat.emissive.setHex(0x64748b);
    } else if (this.owner === TEAM.BLUE) {
      this.embMat.color.setHex(0x38d9a9);
      this.embMat.emissive.setHex(0x12b886);
    } else {
      this.embMat.color.setHex(0xff8787);
      this.embMat.emissive.setHex(0xc92a2a);
    }

    for (const t of this.turrets) {
      t.mount.visible = !this.capturable || this.owner !== TEAM.NEUTRAL;
    }
  }

  hasAircraftPresence(aircraftId) {
    const inside = this.insideSet.has(aircraftId);
    const rem = this.presenceTimers.get(aircraftId) || 0;
    return {
      active: inside || rem > 0,
      inside,
      graceRemaining: inside ? WORLD.BASE_GRACE_TIME : rem
    };
  }

  clearPresence(aircraftId) {
    this.insideSet.delete(aircraftId);
    this.presenceTimers.delete(aircraftId);
  }

  isInsideApproach(pos) {
    if (pos.y > this.maxAltitude) return false;
    const dx = pos.x - this.position.x;
    const dz = pos.z - this.position.z;
    return dx * dx + dz * dz <= this.radius * this.radius;
  }

  canTouchDown(pos, pitch) {
    const dx = pos.x - this.position.x;
    const dz = pos.z - this.position.z;
    if (dx * dx + dz * dz > this.landingRadius * this.landingRadius) return false;
    return pos.y <= this.deckY + 14.5 && pos.y >= this.deckY - 4 && pitch > -0.75;
  }

  isInsideRestricted(pos) {
    if (this.capturable) return false; // Only starting Home Carriers are protected anti-camp zones!
    if (pos.y > 290) return false;
    const dx = pos.x - this.position.x;
    const dz = pos.z - this.position.z;
    return dx * dx + dz * dz <= this.defenseRadius * this.defenseRadius;
  }

  reset() {
    this.owner = this.initialTeam;
    this.team = this.initialTeam;
    this.progress = this.initialTeam === TEAM.BLUE ? 1 : this.initialTeam === TEAM.RED ? -1 : 0;
    this.capturingTeam = TEAM.NEUTRAL;
    this.contested = false;
    this.blueWeight = 0;
    this.redWeight = 0;
    this.blueCount = 0;
    this.redCount = 0;
    this.presenceTimers.clear();
    this.insideSet.clear();
    this.flybyCooldowns.clear();
    this.regenDelayTimer = 0;
    this.impulseFlash = 0;
    this._syncTeamColors();
  }

  update(dt, aircraftList, onCarrierEvent, weapons, effects, time) {
    this.pulseTime += dt;
    if (this.impulseFlash > 0) this.impulseFlash = Math.max(0, this.impulseFlash - dt * 1.45);

    this.emblem.rotation.y += dt * 1.05;
    this.emblem.position.y = this.emblemBaseY + Math.sin(time * 2.2) * 1.8;
    this.crown.rotation.y += dt * (1.2 + this.impulseFlash * 4.0);

    // 1. Capture progression for Capturable Fleet Carriers (Home Carriers can never be captured!)
    if (this.capturable) {
      let blueW = 0;
      let redW = 0;
      const bluePlanes = [];
      const redPlanes = [];
      this.insideSet.clear();

      for (const [id, cd] of this.flybyCooldowns.entries()) {
        const next = cd - dt;
        if (next <= 0) this.flybyCooldowns.delete(id);
        else this.flybyCooldowns.set(id, next);
      }

      const maxGraceDistSq = (this.radius * 1.6) * (this.radius * 1.6);
      const maxGraceY = WORLD.BASE_CAPTURE_MAX_Y + 70;
      const flybyRadiusSq = 68 * 68;

      for (const a of aircraftList) {
        if (!a.alive) {
          this.presenceTimers.delete(a.id);
          this.flybyCooldowns.delete(a.id);
          continue;
        }
        const dx = a.position.x - this.position.x;
        const dz = a.position.z - this.position.z;
        const distSq = dx * dx + dz * dz;
        const inside = distSq <= this.radius * this.radius && a.position.y <= WORLD.BASE_CAPTURE_MAX_Y;

        let counts = false;
        if (inside) {
          this.insideSet.add(a.id);
          this.presenceTimers.set(a.id, WORLD.BASE_GRACE_TIME);
          counts = true;
        } else {
          const rem = this.presenceTimers.get(a.id);
          if (rem !== undefined) {
            if (distSq > maxGraceDistSq || a.position.y > maxGraceY) {
              this.presenceTimers.delete(a.id);
            } else {
              const nextRem = rem - dt;
              if (nextRem > 0) {
                this.presenceTimers.set(a.id, nextRem);
                counts = true;
              } else {
                this.presenceTimers.delete(a.id);
              }
            }
          }
        }

        if (counts) {
          if (a.team === TEAM.BLUE) {
            blueW += a.def.captureWeight;
            bluePlanes.push(a);
          } else {
            redW += a.def.captureWeight;
            redPlanes.push(a);
          }
        }

        // Low fly-by sweep over a neutral/enemy carrier deck gives +22% instant capture impulse!
        if (inside && a.position.y <= 78 && !this.flybyCooldowns.has(a.id) && distSq <= flybyRadiusSq) {
          const alreadyOwnedFull =
            (a.team === TEAM.BLUE && this.owner === TEAM.BLUE && this.progress >= 1) ||
            (a.team === TEAM.RED && this.owner === TEAM.RED && this.progress <= -1);
          if (!alreadyOwnedFull) {
            this.flybyCooldowns.set(a.id, WORLD.BASE_FLYBY_COOLDOWN);
            const signed = a.team === TEAM.BLUE ? 0.22 : -0.22;
            const prevOwner = this.owner;
            this.progress = THREE.MathUtils.clamp(this.progress + signed, -1, 1);
            this.regenDelayTimer = WORLD.BASE_REGEN_DELAY;
            this.impulseFlash = 0.75;
            this.impulseFlashColor = TEAM_META[a.team].primary;
            effects?.spawnRepairBurst(this.emblem.position);
            onCarrierEvent?.(this, 'flyby', a.team, prevOwner, { source: a, delta: 0.22 });
          }
        }
      }

      // Autonomous Enjambre drones also help capture Fleet Carriers!
      if (weapons?.drones) {
        for (const d of weapons.drones) {
          if (!d.active || d.pos.y > WORLD.BASE_CAPTURE_MAX_Y) continue;
          const ddx = d.pos.x - this.position.x;
          const ddz = d.pos.z - this.position.z;
          if (ddx * ddx + ddz * ddz <= this.radius * this.radius) {
            if (d.team === TEAM.BLUE) blueW += d.captureWeight;
            else if (d.team === TEAM.RED) redW += d.captureWeight;
          }
        }
      }

      this.blueWeight = blueW;
      this.redWeight = redW;
      this.blueCount = bluePlanes.length;
      this.redCount = redPlanes.length;
      this.contested = blueW > 0 && redW > 0;
      if (this.regenDelayTimer > 0) this.regenDelayTimer = Math.max(0, this.regenDelayTimer - dt);

      const net = blueW - redW;
      const prevOwner = this.owner;
      const prevAbs = Math.abs(this.progress);

      if (Math.abs(net) > 0.01) {
        const clampedNet = Math.sign(net) * Math.min(Math.abs(net), 4.0);
        const isAttacking =
          (this.owner === TEAM.BLUE && net < 0) || (this.owner === TEAM.RED && net > 0);
        if (isAttacking) this.regenDelayTimer = WORLD.BASE_REGEN_DELAY;

        this.progress = THREE.MathUtils.clamp(
          this.progress + clampedNet * WORLD.BASE_CAPTURE_RATE * 1.15 * dt,
          -1,
          1
        );
        this.capturingTeam = net > 0 ? TEAM.BLUE : TEAM.RED;

        const curQuarter = Math.floor(Math.abs(this.progress) * 4);
        const prevQuarter = Math.floor(prevAbs * 4);
        if (curQuarter !== prevQuarter && curQuarter >= 1 && curQuarter <= 3) {
          onCarrierEvent?.(this, 'tick', this.capturingTeam, prevOwner, curQuarter);
        }
      } else {
        this.capturingTeam = TEAM.NEUTRAL;
        if (this.regenDelayTimer <= 0 && blueW === 0 && redW === 0) {
          if (this.owner === TEAM.BLUE && this.progress < 1) {
            this.progress = Math.min(1, this.progress + 0.025 * dt);
          } else if (this.owner === TEAM.RED && this.progress > -1) {
            this.progress = Math.max(-1, this.progress - 0.025 * dt);
          }
        }
      }

      // Check ownership transitions
      if (this.progress >= 1 && this.owner !== TEAM.BLUE) {
        this.owner = TEAM.BLUE;
        this._syncTeamColors();
        for (const p of bluePlanes) p.captures += 1;
        onCarrierEvent?.(this, 'captured', TEAM.BLUE, prevOwner);
      } else if (this.progress <= -1 && this.owner !== TEAM.RED) {
        this.owner = TEAM.RED;
        this._syncTeamColors();
        for (const p of redPlanes) p.captures += 1;
        onCarrierEvent?.(this, 'captured', TEAM.RED, prevOwner);
      } else if (this.owner === TEAM.BLUE && this.progress <= 0) {
        this.owner = TEAM.NEUTRAL;
        this._syncTeamColors();
        onCarrierEvent?.(this, 'neutralized', TEAM.RED, TEAM.BLUE);
      } else if (this.owner === TEAM.RED && this.progress >= 0) {
        this.owner = TEAM.NEUTRAL;
        this._syncTeamColors();
        onCarrierEvent?.(this, 'neutralized', TEAM.BLUE, TEAM.RED);
      }
    }

    // Dynamic ring & crown color feedback
    const ownerColor = TEAM_META[this.owner].primary;
    const displayColor =
      this.impulseFlash > 0.25
        ? this.impulseFlashColor
        : this.contested
          ? Math.sin(this.pulseTime * 8) > 0
            ? PALETTE.amber
            : PALETTE.white
          : ownerColor;
    this.ringMat.color.setHex(displayColor);
    this.ringMat.opacity = 0.45 + this.impulseFlash * 0.38;
    this.crownMat.color.setHex(displayColor);
    this.crownMat.emissive.setHex(displayColor);

    // 2. Deck AA Turrets (fierce anti-camp on Home Carriers; lighter contestable AA on captured Fleet Carriers)
    if (this.owner === TEAM.NEUTRAL) return;

    let intruder = null;
    let bestDistSq = this.defenseRadius * this.defenseRadius;
    for (const a of aircraftList) {
      if (!a.alive || a.team === this.owner) continue;
      if (a.position.y > 260) continue;
      const dSq = a.position.distanceToSquared(this.position);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        intruder = a;
      }
    }

    if (this.fireTimer > 0) this.fireTimer -= dt;

    if (intruder) {
      const dist = Math.sqrt(bestDistSq);
      const aaSpeed = this.capturable ? 450 : 520;
      const lead = intruder.position.clone().addScaledVector(intruder.velocity, (dist / aaSpeed) * 0.78);

      for (const t of this.turrets) {
        const dir = lead.clone().sub(t.origin);
        const horiz = Math.hypot(dir.x, dir.z);
        t.mount.rotation.y = Math.atan2(-dir.x, -dir.z);
        t.gunPivot.rotation.x = THREE.MathUtils.clamp(Math.atan2(dir.y, Math.max(1, horiz)), 0.05, 1.35);
      }

      if (this.fireTimer <= 0 && weapons) {
        this.fireTimer = this.capturable ? 0.85 : 0.26;
        for (const t of this.turrets) {
          const dir = lead.clone().sub(t.origin).normalize();
          const muzzle = t.origin.clone().addScaledVector(dir, 5.2);
          weapons.spawnAABullet(this.owner, muzzle, dir, {
            damage: this.capturable ? 7 : 18,
            speed: aaSpeed,
            spread: this.capturable ? 0.06 : 0.04,
            label: `AA ${this.name.toUpperCase()}`
          });
          effects?.spawnMuzzleFlash(muzzle, new THREE.Vector3());
        }
      }
    } else {
      for (let i = 0; i < this.turrets.length; i++) {
        this.turrets[i].mount.rotation.y += dt * (i === 0 ? 0.35 : -0.35);
        this.turrets[i].gunPivot.rotation.x = 0.45;
      }
    }
  }
}

const MAX_SHORES = 32;

export class World {
  constructor(scene) {
    this.scene = scene;
    this.colliders = [];
    this.bases = [];
    this.carriers = [];
    this.homeCarriers = {};
    this.spawns = {};
    this.waterTime = 0;

    this._setupSkyAndLighting();
    this._buildArchipelago();
    this._buildFreeIslets();
    this._buildOcean(this.shores, this.freeShores);
    this._buildWaterFoamDetails();
    const builtClouds = buildClouds();
    this.clouds = builtClouds.group;
    this.cloudList = builtClouds.list;
    this.scene.add(this.clouds);
  }

  _setupSkyAndLighting() {
    this.scene.background = new THREE.Color(PALETTE.skyHorizon);
    // Compact map: fog tuned so far islands soften but the whole arena stays readable
    this.scene.fog = new THREE.Fog(PALETTE.fog, 1700, 4600);

    // Shader sky dome: same bright gradient as before + a warm sun halo and horizon haze
    const skyGeo = new THREE.SphereGeometry(4800, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uTop: { value: new THREE.Color(PALETTE.skyTop) },
        uHorizon: { value: new THREE.Color(PALETTE.skyHorizon) },
        uBelow: { value: new THREE.Color(0x1697b8) },
        uSunDir: { value: SUN_DIR.clone() },
        uSunColor: { value: new THREE.Color(0xfff1c9) }
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop;
        uniform vec3 uHorizon;
        uniform vec3 uBelow;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          vec3 col;
          if (d.y >= 0.0) {
            col = mix(uHorizon, uTop, pow(clamp(d.y / 0.46, 0.0, 1.0), 0.58));
          } else {
            col = mix(uHorizon, uBelow, clamp(-d.y / 0.146, 0.0, 1.0));
          }
          float s = max(dot(d, uSunDir), 0.0);
          col += uSunColor * (pow(s, 6.0) * 0.16 + pow(s, 48.0) * 0.35);
          float haze = pow(1.0 - abs(d.y), 10.0);
          col = mix(col, uHorizon * 1.04, haze * 0.35);
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      toneMapped: false
    });
    this.skyMat = skyMat;
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.skyDome.renderOrder = -10;
    this.scene.add(this.skyDome);

    // Voxel sun cube kept (style), now HDR-bright so bloom gives it a glow, and pinned to the sun direction
    const sunMat = new THREE.MeshBasicMaterial({ fog: false });
    sunMat.color.setRGB(2.6, 2.45, 2.0);
    this.sunVisual = new THREE.Mesh(new THREE.BoxGeometry(120, 120, 120), sunMat);
    this.sunVisual.position.copy(SUN_DIR).multiplyScalar(2600);
    this.sunVisual.rotation.set(0.3, 0.5, 0.2);
    this.scene.add(this.sunVisual);

    // Sky-to-turquoise bounce light keeps shadows lively (never muddy)
    const hemi = new THREE.HemisphereLight(0xeef8ff, 0x3ec2d6, 0.78);
    this.hemiLight = hemi;
    this.scene.add(hemi);

    // Warm, slightly lower sun => longer, more readable voxel shadows
    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 2.55);
    this.sunLight.position.copy(SUN_DIR).multiplyScalar(1700);
    this.sunLight.target.position.set(0, 0, 0);
    this.scene.add(this.sunLight.target);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 200;
    this.sunLight.shadow.camera.far = 3400;
    const d = 1150;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0006;
    this.sunLight.shadow.normalBias = 0.5;
    this.sunLight.shadow.intensity = 0.9;
    this.scene.add(this.sunLight);

    // Cool sky rim-fill from the opposite side to carve voxel faces
    const rimLight = new THREE.DirectionalLight(0x9ee0ff, 0.55);
    this.rimLight = rimLight;
    rimLight.position.set(-580, 380, -520);
    this.scene.add(rimLight);
  }

  _bakeShoreField(shores = []) {
    const shoreA = [];
    const shoreB = [];
    for (let i = 0; i < MAX_SHORES; i++) {
      const s = shores[i];
      shoreA.push(s ? new THREE.Vector4(s.x, s.z, s.hx, s.hz) : new THREE.Vector4(1e5, 1e5, 1, 1));
      shoreB.push(s ? new THREE.Vector2(Math.cos(s.ry), Math.sin(s.ry)) : new THREE.Vector2(1, 0));
    }

    const count = Math.min(shores.length, MAX_SHORES);
    const N = 256;
    const EXT = 1260;
    const step = (EXT * 2) / N;
    const halfDiag = step * 0.7072;
    const data = new Uint8Array(N * N);
    for (let j = 0; j < N; j++) {
      const pz = -EXT + (j + 0.5) * step;
      for (let i = 0; i < N; i++) {
        const px = -EXT + (i + 0.5) * step;
        let sd = 1e5;
        for (let k = 0; k < count; k++) {
          const a = shoreA[k];
          const cs = shoreB[k];
          const dx0 = px - a.x;
          const dz0 = pz - a.y;
          const dx = dx0 * cs.x - dz0 * cs.y;
          const dz = dx0 * cs.y + dz0 * cs.x;
          const qx = Math.abs(dx) - a.z + 4;
          const qz = Math.abs(dz) - a.w + 4;
          const r = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - 4;
          if (r < sd) sd = r;
        }
        data[j * N + i] = Math.max(0, Math.min(255, Math.floor(sd - halfDiag)));
      }
    }
    const tex = new THREE.DataTexture(data, N, N, THREE.RedFormat, THREE.UnsignedByteType);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return { count, shoreA, shoreB, tex };
  }

  _buildOcean(shores = [], freeShores = []) {
    // Stylized Voronoi caustic water + lagoon shallows, animated shore foam,
    // cartoon sun glints, sky Fresnel and real received shadows (planes/clouds/islands).
    const geo = new THREE.PlaneGeometry(9600, 9600, 64, 64);
    geo.rotateX(-Math.PI / 2);

    this._conquestShores = this._bakeShoreField(shores);
    this._freeShores = this._bakeShoreField(freeShores);

    this.oceanUniforms = THREE.UniformsUtils.merge([
      THREE.UniformsLib.lights,
      {
        uTime: { value: 0 },
        uBaseColor: { value: new THREE.Color(PALETTE.ocean) },
        uDeepColor: { value: new THREE.Color(PALETTE.oceanDeep) },
        uShallowColor: { value: new THREE.Color(0x7ee8e0) },
        uFoamColor: { value: new THREE.Color(PALETTE.oceanFoam) },
        uSkyColor: { value: new THREE.Color(0xc4ecff) },
        uSunDir: { value: SUN_DIR.clone() },
        uSunColor: { value: new THREE.Color(0xfff6dc) },
        uFogColor: { value: new THREE.Color(PALETTE.fog) },
        uFogNear: { value: 1750.0 },
        uFogFar: { value: 4700.0 },
        uShoreCount: { value: this._conquestShores.count },
        receiveShadow: { value: true }
      }
    ]);
    // Arrays and textures are assigned after merge (merge clones values; keep these as plain references)
    this.oceanUniforms.uShoreA = { value: this._conquestShores.shoreA };
    this.oceanUniforms.uShoreB = { value: this._conquestShores.shoreB };
    this.oceanUniforms.uShoreTex = { value: this._conquestShores.tex };

    const vertexShader = /* glsl */ `
      #include <common>
      #include <shadowmap_pars_vertex>
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vFogDepth;

      void main() {
        vec3 objectNormal = vec3(0.0, 1.0, 0.0);
        vec3 transformedNormal = normalMatrix * objectNormal;
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        // Gentle ocean breathing swell
        float swell = sin(worldPosition.x * 0.015 + uTime * 1.1) * 0.45
                    + cos(worldPosition.z * 0.017 + uTime * 0.9) * 0.40;
        worldPosition.y += swell;
        vWorldPos = worldPosition.xyz;

        vec4 mvPos = viewMatrix * worldPosition;
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
        #include <shadowmap_vertex>
      }
    `;

    const fragmentShader = /* glsl */ `
      #include <common>
      #include <packing>
      #include <lights_pars_begin>
      #include <shadowmap_pars_fragment>
      #include <shadowmask_pars_fragment>

      #define MAX_SHORES ${MAX_SHORES}
      uniform float uTime;
      uniform vec3 uBaseColor;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uFoamColor;
      uniform vec3 uSkyColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform int uShoreCount;
      uniform vec4 uShoreA[MAX_SHORES];
      uniform vec2 uShoreB[MAX_SHORES];
      uniform sampler2D uShoreTex;

      varying vec3 vWorldPos;
      varying float vFogDepth;

      vec2 hash22(vec2 p) {
        p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
        return fract(sin(p) * 43758.5453123);
      }

      float causticWeb(vec2 uv, float time, float warpAmt) {
        vec2 p = uv;
        p += vec2(
          sin(uv.y * 1.45 + time * 0.65),
          cos(uv.x * 1.35 - time * 0.58)
        ) * warpAmt;
        vec2 i = floor(p);
        vec2 f = fract(p);
        float d1 = 8.0;
        float d2 = 8.0;
        for (int y = -1; y <= 1; y++) {
          for (int x = -1; x <= 1; x++) {
            vec2 neighbor = vec2(float(x), float(y));
            vec2 rnd = hash22(i + neighbor);
            vec2 pt = 0.5 + 0.37 * sin(time * 0.72 + 6.28318 * rnd);
            vec2 diff = neighbor + pt - f;
            float d = dot(diff, diff);
            if (d < d1) { d2 = d1; d1 = d; }
            else if (d < d2) { d2 = d; }
          }
        }
        return sqrt(d2) - sqrt(d1);
      }

      float shoreDist(vec2 p) {
        float sd = 1e5;
        for (int i = 0; i < MAX_SHORES; i++) {
          if (i >= uShoreCount) break;
          vec4 a = uShoreA[i];
          vec2 cs = uShoreB[i];
          vec2 d = p - a.xy;
          d = vec2(d.x * cs.x - d.y * cs.y, d.x * cs.y + d.y * cs.x);
          vec2 q = abs(d) - a.zw + 4.0;
          float r = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 4.0;
          sd = min(sd, r);
        }
        return sd;
      }

      void main() {
        vec2 wp = vWorldPos.xz;
        float dist = vFogDepth;
        float t = uTime;
        float detailFade = 1.0 - smoothstep(650.0, 1650.0, dist);

        // Open sea deepens beyond the arena, framing the playable archipelago
        float radial = length(wp);
        vec3 base = mix(uBaseColor, uDeepColor * 0.92, smoothstep(950.0, 1900.0, radial) * 0.6);

        // Shore distance: baked coarse field everywhere; exact SDF loop only near the coast
        float sd = 200.0;
        if (uShoreCount > 0 && radial < 1260.0) {
          float coarse = texture2D(uShoreTex, wp / 2520.0 + 0.5).r * 255.0;
          sd = coarse < 48.0 ? shoreDist(wp) : coarse;
        }
        float shallow = 1.0 - smoothstep(0.0, 80.0, sd);
        base = mix(base, uShallowColor, shallow * shallow * 0.9);

        // Only evaluate expensive Voronoi caustics where detailFade is visible
        float topMask = 0.0;
        float deepMask = 0.0;
        if (detailFade > 0.01) {
          vec2 topUV = wp * 0.044 + vec2(t * 0.075, t * 0.045);
          float widthVar = 0.007 * sin(wp.x * 0.018 + wp.y * 0.015 + t * 0.35);
          float topEdge = causticWeb(topUV, t * 0.65, 0.24);
          topMask = smoothstep(0.056 + widthVar, 0.022 + widthVar, topEdge);
          // Fast secondary deep ripple layer (replaces a full second 3x3 Voronoi pass)
          float w1 = sin(wp.x * 0.095 - t * 0.8 + cos(wp.y * 0.08 + t * 0.6));
          float w2 = cos(wp.y * 0.09 + t * 0.7 - sin(wp.x * 0.075 - t * 0.5));
          deepMask = smoothstep(0.55, 0.96, abs(w1 * w2));
        }

        vec3 col = base;
        col = mix(col, uDeepColor, deepMask * 0.3 * detailFade * (1.0 - shallow * 0.6));
        col = mix(col, uFoamColor, topMask * (0.46 + shallow * 0.3) * detailFade);

        // Shore foam only near islands
        if (sd < 34.0) {
          float wobble = sin(wp.x * 0.11 + t * 1.3) * 1.2 + cos(wp.y * 0.13 - t) * 1.0;
          float lip = 1.0 - smoothstep(1.8 + wobble, 3.4 + wobble, sd);
          float wave = sin(sd * 0.24 + t * 2.0);
          float rings = smoothstep(0.8, 0.92, wave) * (1.0 - smoothstep(5.0, 30.0, sd));
          float foam = max(lip, rings * 0.75) * step(-6.0, sd);
          col = mix(col, vec3(1.0), foam * 0.92);
        }

        // Stylized micro-normal for sun glints + sky Fresnel
        vec2 g = vec2(
          cos(wp.x * 0.061 + t * 1.3) * 0.5 + cos((wp.x + wp.y) * 0.043 - t * 0.9) * 0.35 + (topMask - 0.5) * 0.4,
          cos(wp.y * 0.053 - t * 1.1) * 0.5 + cos((wp.x - wp.y) * 0.047 + t * 0.8) * 0.35
        );
        vec3 N = normalize(vec3(-g.x * 0.14, 1.0, -g.y * 0.14));
        vec3 V = normalize(cameraPosition - vWorldPos);
        float fres = pow(1.0 - max(dot(N, V), 0.0), 4.0);
        col = mix(col, uSkyColor, fres * 0.4);

        float shadow = radial < 1350.0 ? getShadowMask() : 1.0;
        if (detailFade > 0.01) {
          vec3 R = reflect(-V, N);
          float spec = pow(max(dot(R, uSunDir), 0.0), 520.0);
          float glint = smoothstep(0.4, 0.75, spec) * detailFade * (0.25 + topMask * 0.9);
          col += uSunColor * glint * 1.35 * shadow;
        }

        // Cool, slightly tinted shadows on the water (planes & clouds read their altitude)
        col = mix(col * vec3(0.5, 0.64, 0.78), col, shadow);

        float fogFactor = smoothstep(uFogNear, uFogFar, dist);
        col = mix(col, uFogColor, fogFactor);

        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `;

    const mat = new THREE.ShaderMaterial({
      uniforms: this.oceanUniforms,
      vertexShader,
      fragmentShader,
      lights: true,
      toneMapped: false
    });

    this.ocean = new THREE.Mesh(geo, mat);
    this.ocean.position.y = WORLD.WATER_Y;
    this.ocean.receiveShadow = true;
    this.scene.add(this.ocean);
  }

  _buildWaterFoamDetails() {
    // Shoreline foam now lives in the ocean shader (follows the real island outlines)
    this.foamRings = [];

    // Minimalist white foam wake strips trailing behind every carrier
    this.carrierWakes = [];
    const wakeGeo = new THREE.BoxGeometry(1, 0.25, 1);
    const wakeMat = new THREE.MeshBasicMaterial({
      color: PALETTE.oceanFoam,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      toneMapped: false
    });

    for (const c of this.carriers) {
      const backDir = new THREE.Vector3(Math.sin(c.runwayYaw), 0, Math.cos(c.runwayYaw));
      const rightDir = new THREE.Vector3(Math.cos(c.runwayYaw), 0, -Math.sin(c.runwayYaw));
      for (let i = 0; i < 6; i++) {
        const w = new THREE.Mesh(wakeGeo, wakeMat.clone());
        w.rotation.y = c.runwayYaw;
        this.scene.add(w);
        this.carrierWakes.push({
          mesh: w,
          basePos: new THREE.Vector3(c.position.x, 0.45, c.position.z),
          backDir,
          rightDir,
          offset: i / 6
        });
      }
    }
  }

  _buildArchipelago() {
    const allBoxes = [];

    // Compact diamond of 4 Control Points (A, B, C, D), ~470u apart.
    // B sits on the blue side, D on the red side, A and C are the contested flanks.
    // Bases spread out (≈530m from the centre, was ≈330m) so the whole map gets used
    const LAYOUT = {
      A: new THREE.Vector3(-338, 0, -405),
      B: new THREE.Vector3(-405, 0, 338),
      C: new THREE.Vector3(338, 0, 405),
      D: new THREE.Vector3(405, 0, -338)
    };

    const islandA = buildIslandLighthouse(LAYOUT.A.x, LAYOUT.A.z);
    allBoxes.push(...islandA.boxes);
    this.colliders.push(...islandA.colliders);
    this.bases.push(new CaptureBase('A', 'Faro', LAYOUT.A, islandA.beaconPos, islandA.turretPos, this.scene));

    const islandB = buildIslandRefinery(LAYOUT.B.x, LAYOUT.B.z);
    allBoxes.push(...islandB.boxes);
    this.colliders.push(...islandB.colliders);
    this.bases.push(new CaptureBase('B', 'Refinería', LAYOUT.B, islandB.beaconPos, islandB.turretPos, this.scene));

    const islandC = buildIslandFortress(LAYOUT.C.x, LAYOUT.C.z);
    allBoxes.push(...islandC.boxes);
    this.colliders.push(...islandC.colliders);
    this.bases.push(new CaptureBase('C', 'Fortaleza', LAYOUT.C, islandC.beaconPos, islandC.turretPos, this.scene));

    const islandD = buildIslandObservatory(LAYOUT.D.x, LAYOUT.D.z);
    allBoxes.push(...islandD.boxes);
    this.colliders.push(...islandD.colliders);
    this.bases.push(new CaptureBase('D', 'Observatorio', LAYOUT.D, islandD.beaconPos, islandD.turretPos, this.scene));

    // Central atoll (no base): a landmark and low-altitude cover in the middle of the diamond
    const atoll = buildIslandAtoll(0, 0);
    allBoxes.push(...atoll.boxes.filter((b) => b.color !== PALETTE.metal || b.sy !== 5));
    this.colliders.push(...atoll.colliders);

    // 4 Carriers: 2 permanent Home Carriers + 2 capturable Fleet Carriers on the outer flanks
    const carrierSpecs = [
      // Pushed outward with the bases so no carrier sits on top of a capture zone
      { id: 'HOME_BLUE', name: 'Portaaviones Azul', team: TEAM.BLUE, capturable: false, pos: new THREE.Vector3(-760, 0, 620) },
      { id: 'HOME_RED', name: 'Portaaviones Rojo', team: TEAM.RED, capturable: false, pos: new THREE.Vector3(760, 0, -620) },
      { id: 'P1', name: 'Portaaviones Norte', team: TEAM.NEUTRAL, capturable: true, pos: new THREE.Vector3(-560, 0, -700) },
      { id: 'P2', name: 'Portaaviones Sur', team: TEAM.NEUTRAL, capturable: true, pos: new THREE.Vector3(560, 0, 700) }
    ];

    for (const sp of carrierSpecs) {
      const yaw = Math.atan2(-sp.pos.x, -sp.pos.z) + Math.PI;
      const built = buildCarrier(sp.pos.x, sp.pos.z, yaw);
      allBoxes.push(...built.boxes);
      this.colliders.push(...built.colliders);
      const station = new CarrierStation({
        id: sp.id,
        name: sp.name,
        team: sp.team,
        capturable: sp.capturable,
        position: sp.pos,
        turretAnchors: built.turretAnchors,
        deckY: built.deckY,
        runwayYaw: built.runwayYaw,
        scene: this.scene
      });
      this.carriers.push(station);
      if (!sp.capturable) {
        this.homeCarriers[sp.team] = station;
        this.spawns[sp.team] = {
          position: new THREE.Vector3(sp.pos.x, 62, sp.pos.z),
          yaw
        };
      }
    }

    // Scenery ring: sea stacks, a stone arch, sandbars and rocks — each one different
    const scenic = [
      buildSeaStack(877, 77, 54, 101),
      buildSeaStack(-877, -77, 48, 202),
      buildSeaStack(-75, 857, 40, 303),
      buildSeaStack(75, -857, 58, 404),
      buildSeaStack(-540, 20, 34, 505),
      buildSeaStack(-500, 90, 46, 606),
      buildRockArch(520, -40, 0.7),
      buildSandbar(-270, 590, 0.4),
      buildSandbar(270, -590, -2.3)
    ];
    for (const sc of scenic) {
      allBoxes.push(...sc.boxes);
      this.colliders.push(...sc.colliders);
    }
    for (const [rx, rz, s] of [
      [-770, -560, 1.1],
      [770, 560, 1.15],
      [-860, 330, 0.85],
      [860, -330, 0.9]
    ]) {
      const rock = buildOuterRock(rx, rz, s);
      allBoxes.push(...rock.boxes);
      this.colliders.push(rock.collider);
    }

    // Shore outlines for the water shader: every large box that touches the sea surface
    this.shores = [];
    for (const b of allBoxes) {
      const bottom = b.y - b.sy * 0.5;
      const top = b.y + b.sy * 0.5;
      if (bottom <= 0.8 && top > 0.4 && b.sx >= 12 && b.sz >= 10) {
        this.shores.push({ x: b.x, z: b.z, hx: b.sx * 0.5, hz: b.sz * 0.5, ry: b.ry || 0 });
      }
    }

    const terrainGeo = mergeColoredBoxes(allBoxes, { jitter: 0.045, trackBase: true });
    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.82,
      metalness: 0.03
    });
    this.terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    this.terrainMesh.castShadow = true;
    this.terrainMesh.receiveShadow = true;
    this.scene.add(this.terrainMesh);
  }

  // Scenic decorative mini-islands for Free Mode (no bases/carriers, low-profile landmarks + stone arches)
  _buildFreeIslets() {
    const boxes = [];
    this.freeColliders = [];

    const pieces = [
      // Charming tropical mini-islets around the dogfight sea
      buildMiniIslet(-290, -180, 1.05, 11),
      buildMiniIslet(310, 175, 0.95, 22),
      buildMiniIslet(-245, 305, 0.85, 33),
      buildMiniIslet(265, -310, 1.0, 44),
      buildMiniIslet(-535, -45, 1.1, 55),
      buildMiniIslet(525, -25, 0.9, 66),
      // Low palm sandbars for speed & altitude reference
      buildSandbar(45, 125, 0.45),
      buildSandbar(-115, -455, -1.9),
      buildSandbar(145, 485, 0.85),
      // Two natural stone arches you can thread your plane through
      buildRockArch(0, -165, 0.25),
      buildRockArch(-410, 385, -0.7),
      // Perimeter sea stacks framing the horizon
      buildSeaStack(690, -420, 44, 707),
      buildSeaStack(-695, 415, 40, 808),
      buildSeaStack(645, 455, 48, 909),
      buildSeaStack(-645, -460, 42, 1010),
      buildSeaStack(15, -690, 50, 1111)
    ];

    for (const p of pieces) {
      boxes.push(...p.boxes);
      if (p.colliders) this.freeColliders.push(...p.colliders);
    }

    for (const [rx, rz, sc] of [
      [510, -510, 0.72],
      [-510, 520, 0.78],
      [760, 75, 0.7],
      [-760, -85, 0.75]
    ]) {
      const rock = buildOuterRock(rx, rz, sc);
      boxes.push(...rock.boxes);
      this.freeColliders.push(rock.collider);
    }

    this.freeShores = [];
    for (const b of boxes) {
      const bottom = b.y - b.sy * 0.5;
      const top = b.y + b.sy * 0.5;
      if (bottom <= 0.8 && top > 0.4 && b.sx >= 12 && b.sz >= 10) {
        this.freeShores.push({ x: b.x, z: b.z, hx: b.sx * 0.5, hz: b.sz * 0.5, ry: b.ry || 0 });
      }
    }

    const geo = mergeColoredBoxes(boxes, { jitter: 0.045, trackBase: true });
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.82,
      metalness: 0.03
    });
    this.freeIsletsMesh = new THREE.Mesh(geo, mat);
    this.freeIsletsMesh.castShadow = true;
    this.freeIsletsMesh.receiveShadow = true;
    this.freeIsletsMesh.visible = false;
    this.scene.add(this.freeIsletsMesh);
  }

  resetBases() {
    for (const b of this.bases) {
      b.owner = TEAM.NEUTRAL;
      b.capturingTeam = TEAM.NEUTRAL;
      b.progress = 0;
      b.contested = false;
      b.blueWeight = 0;
      b.redWeight = 0;
      b.blueCount = 0;
      b.redCount = 0;
      b.presenceTimers.clear();
      b.insideSet.clear();
      b.flybyCooldowns.clear();
      b.regenDelayTimer = 0;
      b.impulseFlash = 0;
      b.turretBrokenTimer = 0;
      b.deactivateTurret();
      b.updateVisuals(0);
    }
    for (const c of this.carriers) {
      c.reset();
    }
  }

  getTeamPerks(teamId) {
    return {
      radar: this.bases[0]?.owner === teamId,
      repair: this.bases[1]?.owner === teamId,
      fortress: this.bases[2]?.owner === teamId,
      arms: this.bases[3]?.owner === teamId,
      fuel: false // 4-base map (A-D): the old Base E boost perk no longer exists
    };
  }

  getForwardBase() {
    return this.bases[2] || this.bases[0];
  }

  canForwardSpawn(teamId) {
    const baseC = this.getForwardBase();
    return !!(baseC && baseC.owner === teamId && !baseC.contested);
  }

  // Apply a match ambience (THEMES in constants.js): sky, fog, sun/moon, lights, ocean, clouds and
  // the baked island/tree colours. Returns the theme's tone-mapping exposure for the renderer.
  applyTheme(name) {
    const th = THEMES[name] || THEMES.day;
    this.themeName = THEMES[name] ? name : 'day';
    const C = (hex) => new THREE.Color(hex);

    SUN_DIR.set(th.sunDir[0], th.sunDir[1], th.sunDir[2]).normalize();

    this.scene.background = C(th.skyHorizon);
    this.scene.fog.color.setHex(th.fog);

    const su = this.skyMat.uniforms;
    su.uTop.value.setHex(th.skyTop);
    su.uHorizon.value.setHex(th.skyHorizon);
    su.uBelow.value.setHex(th.skyBelow);
    su.uSunColor.value.setHex(th.skySun);
    su.uSunDir.value.copy(SUN_DIR);

    this.sunVisual.material.color.setRGB(th.sunVisual[0], th.sunVisual[1], th.sunVisual[2]);
    this.sunLight.color.setHex(th.sunColor);
    this.sunLight.intensity = th.sunIntensity;
    this.sunLight.position.copy(SUN_DIR).multiplyScalar(1700);
    this.hemiLight.color.setHex(th.hemi[0]);
    this.hemiLight.groundColor.setHex(th.hemi[1]);
    this.hemiLight.intensity = th.hemi[2];
    this.rimLight.color.setHex(th.rim[0]);
    this.rimLight.intensity = th.rim[1];

    const ou = this.oceanUniforms;
    if (ou) {
      ou.uBaseColor.value.setHex(th.ocean);
      ou.uDeepColor.value.setHex(th.oceanDeep);
      ou.uFoamColor.value.setHex(th.oceanFoam);
      ou.uShallowColor.value.setHex(th.oceanShallow);
      ou.uSkyColor.value.setHex(th.oceanSky);
      ou.uSunColor.value.setHex(th.oceanSun);
      ou.uSunDir.value.copy(SUN_DIR);
      ou.uFogColor.value.setHex(th.fog);
    }

    for (const c of this.cloudList || []) {
      const u = c.mat.uniforms;
      u.uTopColor.value.setHex(th.cloudTop);
      u.uMidColor.value.setHex(th.cloudMid);
      u.uBellyColor.value.setHex(th.cloudBelly);
      u.uFogColor.value.setHex(th.fog);
      u.uSunDir.value.copy(SUN_DIR);
    }

    if (this.terrainMesh) remapGeometryColors(this.terrainMesh.geometry, th.veg);
    if (this.freeIsletsMesh) remapGeometryColors(this.freeIsletsMesh.geometry, th.veg);
    return th.exposure;
  }

  getCloudDensity(pos) {
    if (!this.cloudList || pos.y < 60) return 0;

    let maxDensity = 0;
    for (const c of this.cloudList) {
      const cp = c.mesh.position;
      const wx = pos.x - cp.x;
      const wz = pos.z - cp.z;
      // Into the cloud's local (rotated) frame, then ellipsoid distance using its real extents
      const lx = (wx * c.cosY - wz * c.sinY) / c.rx;
      const lz = (wx * c.sinY + wz * c.cosY) / c.rz;
      const ly = (pos.y - cp.y) / (c.ry * 1.15);
      const dn = Math.sqrt(lx * lx + ly * ly + lz * lz);
      if (dn < 1) {
        const density = 1 - dn;
        if (density > maxDensity) maxDensity = density;
      }
    }
    return maxDensity;
  }

  setFreeMode(on) {
    this.freeMode = !!on;
    if (this.terrainMesh) this.terrainMesh.visible = !this.freeMode;
    if (this.freeIsletsMesh) this.freeIsletsMesh.visible = this.freeMode;
    for (const b of this.bases) b.group.visible = !this.freeMode;
    for (const c of this.carriers) c.group.visible = !this.freeMode;
    for (const wk of this.carrierWakes) wk.mesh.visible = !this.freeMode;
    const sf = this.freeMode ? this._freeShores : this._conquestShores;
    if (this.oceanUniforms && sf) {
      this.oceanUniforms.uShoreCount.value = sf.count;
      this.oceanUniforms.uShoreA.value = sf.shoreA;
      this.oceanUniforms.uShoreB.value = sf.shoreB;
      this.oceanUniforms.uShoreTex.value = sf.tex;
    }
  }

  getGroundHeight(x, z, padding = 0) {
    let h = WORLD.WATER_Y;
    const list = this.freeMode ? this.freeColliders : this.colliders;
    for (const c of list || []) {
      const dx = x - c.x;
      const dz = z - c.z;
      const r = c.r + padding;
      if (dx * dx + dz * dz <= r * r) {
        if (c.topY > h) h = c.topY;
      }
    }
    return h;
  }

  getSpawnPoint(teamId, slotIndex = 0, spawnMode = 'carrier') {
    if (this.freeMode) {
      // Open-sky 10v10 formation spawns on opposing flanks facing the center dogfight zone
      const side = teamId === TEAM.BLUE ? 1 : -1;
      const spreadX = ((slotIndex % 5) - 2) * 85 + (Math.random() - 0.5) * 30;
      const spreadZ = side * (310 + Math.floor(slotIndex / 5) * 75) + (Math.random() - 0.5) * 35;
      const alt = 105 + (slotIndex % 4) * 28 + (Math.random() - 0.5) * 14;
      const pos = new THREE.Vector3(spreadX, alt, spreadZ);
      const yaw = side === 1 ? 0 : Math.PI;
      return { position: pos, yaw };
    }
    if ((spawnMode === 'baseB' || spawnMode === 'baseC') && this.canForwardSpawn(teamId)) {
      const fwdBase = this.getForwardBase();
      const home = this.spawns[teamId];
      // Spawn cleanly on the friendly side of Fortaleza at mid-altitude, facing enemy territory
      const toEnemy = new THREE.Vector3(-home.position.x, 0, -home.position.z).normalize();
      const right = new THREE.Vector3(-toEnemy.z, 0, toEnemy.x);
      const lateral = ((slotIndex % 3) - 1) * 32;
      const pos = fwdBase.position
        .clone()
        .addScaledVector(toEnemy, -85)
        .addScaledVector(right, lateral);
      pos.y = 88 + (slotIndex % 2) * 14;
      const yaw = Math.atan2(-toEnemy.x, -toEnemy.z);
      return { position: pos, yaw };
    }

    const home = this.spawns[teamId];
    const spreadX = ((slotIndex % 5) - 2) * 34;
    const spreadY = (Math.floor(slotIndex / 5) % 2) * 18;
    const spreadZ = (Math.floor(slotIndex / 10) - 0.5) * 42 + ((slotIndex % 3) - 1) * 18;

    const pos = home.position.clone();
    pos.x += spreadX;
    pos.y += spreadY + 8;
    pos.z += spreadZ;

    const dir = new THREE.Vector3(0 - pos.x, 0, 0 - pos.z).normalize();
    const yaw = Math.atan2(-dir.x, -dir.z);
    return { position: pos, yaw };
  }

  getSupplyZones(teamId) {
    if (this.freeMode) return [];
    return this.carriers.filter((c) => c.owner === teamId);
  }

  getSupplyZone(teamId, pos = null) {
    const list = this.getSupplyZones(teamId);
    if (list.length === 0) return null;
    if (!pos || list.length === 1) return list[0];
    let best = list[0];
    let bestSq = pos.distanceToSquared(best.position);
    for (let i = 1; i < list.length; i++) {
      const sq = pos.distanceToSquared(list[i].position);
      if (sq < bestSq) {
        bestSq = sq;
        best = list[i];
      }
    }
    return best;
  }

  getEnemySupplyZone(teamId) {
    // Only the opposing team's permanent starting Home Carrier is a restricted anti-camp zone!
    const enemyTeam = teamId === TEAM.BLUE ? TEAM.RED : TEAM.BLUE;
    return this.homeCarriers[enemyTeam] || null;
  }

  update(
    dt,
    aircraftList,
    onCaptureEvent,
    cameraPos = null,
    weapons = null,
    effects = null,
    onCarrierEvent = null,
    shipList = null
  ) {
    this.waterTime += dt;

    // Slow, serene wind drift for every individual cloud + smooth fade as camera flies through
    const wrapLimit = WORLD.HALF_SIZE;
    for (const c of this.cloudList) {
      const p = c.mesh.position;
      p.x += c.speed * 0.82 * dt;
      p.z += c.speed * 0.36 * dt;
      if (p.x > wrapLimit) p.x -= wrapLimit * 2;
      if (p.z > wrapLimit) p.z -= wrapLimit * 2;
      p.y = c.baseY + Math.sin(this.waterTime * 0.42 + c.bobPhase) * 2.4;

      c.mat.uniforms.uTime.value = this.waterTime;

      // Smoothly soften cloud opacity when camera passes right through it
      let targetFade = 1.0;
      if (cameraPos) {
        const dist = p.distanceTo(cameraPos);
        if (dist < c.r * 1.35) {
          targetFade = THREE.MathUtils.clamp((dist - c.r * 0.45) / (c.r * 0.9), 0.14, 1.0);
        }
      }
      c.fade += (targetFade - c.fade) * Math.min(1, dt * 6);
      c.mat.uniforms.uFade.value = c.fade;
    }

    // Keep sky dome centered on camera so edge-of-map spawns never clip the horizon
    if (cameraPos && this.skyDome) {
      this.skyDome.position.set(cameraPos.x, 0, cameraPos.z);
      // Sun cube rides with the camera so it sits "at infinity" exactly where the light comes from
      this.sunVisual.position.copy(SUN_DIR).multiplyScalar(2600).add(cameraPos);
    }

    // Animate Wind-Waker-style caustic water shader
    if (this.oceanUniforms) {
      this.oceanUniforms.uTime.value = this.waterTime;
    }

    if (this.freeMode) return;

    // Gentle lapping shoreline foam around every island
    for (const r of this.foamRings) {
      const wave = (Math.sin(this.waterTime * 1.5 + r.phase) + 1) * 0.5;
      const scaleMult = 1.0 + wave * 0.08;
      r.mesh.scale.set(r.rx * scaleMult, 1, r.rz * scaleMult);
      r.mat.opacity = 0.16 + (1 - wave) * 0.22;
    }

    // Scrolling wake foam behind both carriers
    for (const wk of this.carrierWakes) {
      const prog = (this.waterTime * 0.2 + wk.offset) % 1;
      const dist = 48 + prog * 95;
      wk.mesh.position
        .copy(wk.basePos)
        .addScaledVector(wk.backDir, dist);
      const width = 18 + prog * 24;
      wk.mesh.scale.set(width, 1, 4.5 + prog * 3.5);
      wk.mesh.material.opacity = (1 - prog) * 0.34;
    }

    // If an aircraft physically enters a new base, immediately clear lingering turn-inertia from other bases
    for (const a of aircraftList) {
      if (!a.alive || a.position.y > WORLD.BASE_CAPTURE_MAX_Y) continue;
      let physicallyInsideBase = null;
      for (const baseObj of this.bases) {
        const dx = a.position.x - baseObj.position.x;
        const dz = a.position.z - baseObj.position.z;
        if (dx * dx + dz * dz <= baseObj.radius * baseObj.radius) {
          physicallyInsideBase = baseObj;
          break;
        }
      }
      if (physicallyInsideBase) {
        for (const baseObj of this.bases) {
          if (baseObj !== physicallyInsideBase) baseObj.clearPresence(a.id);
        }
      }
    }

    for (const baseObj of this.bases) {
      baseObj.update(dt, aircraftList, onCaptureEvent, weapons, effects, shipList);
    }

    for (const carrier of this.carriers) {
      carrier.update(dt, aircraftList, onCarrierEvent, weapons, effects, this.waterTime);
    }
  }
}
