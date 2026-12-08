import * as THREE from 'three';
import { TEAM, TEAM_META, WORLD } from './constants.js';
import { mergeColoredBoxes } from './voxelBuilder.js';

// ---------------------------------------------------------------------------------------------
// Naval forces: per team 1 Destructor (2 seats: capitán + artillero), 4 Barcos, 2 Submarinos.
// Ships share the projectile system with the aircraft (weapons.js) and are hit with a hull
// capsule test (segmentDistSq). Torpedoes and depth charges are simulated here.
// ---------------------------------------------------------------------------------------------

export const SHIP_TYPES = {
  destroyer: {
    id: 'destroyer',
    name: 'Destroyer',
    role: 'Tank · Escort',
    hp: 700,
    length: 46,
    beam: 9,
    hitRadius: 5.8,
    maxSpeed: 40,
    accel: 16,
    turnRate: 0.78,
    boostMult: 1.38,
    captureWeight: 0,
    escortRadius: 155,
    respawn: 32,
    tickets: 8,
    camDist: 62,
    camHeight: 22,
    primary: { speed: 370 },
    main: {
      speed: 370,
      damage: 46,
      splashRadius: 12,
      turretDamageMult: 1.8,
      range: 650,
      spread: 0.005,
      boltSize: [1.05, 1.05, 4.8],
      reload: 1.25
    },
    salvo: { reload: 8.5, damage: 56, splashRadius: 18, speed: 390, spread: 0.018 },
    aa: { speed: 620, damage: 6.5, range: 440, spread: 0.018, boltSize: [0.4, 0.4, 5.0], rate: 11.5 },
    depth: { reload: 3.4, damage: 165, radius: 50 },
    // Anti-submarine sonar (was 190m: subs out-ranged it with 740m torpedoes and were never found)
    sonarRange: 250,
    // Mobile resupply: friendly aircraft flying low nearby get repaired and slowly re-armed
    support: { radius: 150, maxAlt: 120, heal: 5, ordnanceEvery: 9 }
  },
  boat: {
    id: 'boat',
    name: 'Patrol Boat',
    role: 'Assault · Capture',
    hp: 210,
    length: 25,
    beam: 6,
    hitRadius: 3.9,
    maxSpeed: 58,
    accel: 28,
    turnRate: 1.48,
    boostMult: 1.45,
    captureWeight: 2.2,
    respawn: 16,
    tickets: 3,
    camDist: 40,
    camHeight: 15,
    primary: { speed: 390 },
    main: {
      speed: 390,
      damage: 26,
      splashRadius: 7,
      turretDamageMult: 1.45,
      range: 520,
      spread: 0.007,
      boltSize: [0.72, 0.72, 3.8],
      reload: 0.48
    },
    rockets: { reload: 6.5, count: 4, damage: 32, splashRadius: 14, speed: 270, range: 540 }
  },
  sub: {
    id: 'sub',
    name: 'Submarine',
    role: 'Hunter · Anti-Ship',
    hp: 145,
    length: 31,
    beam: 5,
    hitRadius: 3.5,
    maxSpeed: 40,
    accel: 18,
    turnRate: 1.15,
    boostMult: 1.0,
    captureWeight: 0,
    respawn: 24,
    tickets: 4,
    camDist: 38,
    camHeight: 13,
    primary: { speed: 112 },
    // Balance: 155 dmg every 3.4s + homing + invisibility made subs the best destroyer killer in the game
    torpedo: { speed: 112, damage: 140, range: 740, reload: 4.2, turnRate: 0.58, salvoReload: 14.0 },
    oxygenDrain: 1 / 24, // 24s max dive -> must surface to breathe (keeps subs counterable)
    oxygenRefill: 1 / 7.5
  }
};

export const NAVAL_ROSTER = [
  { type: 'destroyer', count: 1 },
  { type: 'boat', count: 4 },
  { type: 'sub', count: 2 }
];

const SUB_SURFACE_Y = -1.0;
const SUB_DIVE_Y = -6.1;

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _muzzle = new THREE.Vector3();
const _lead = new THREE.Vector3();
const _ZERO = new THREE.Vector3();

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

// Squared distance between segments P0P1 and Q0Q1 (Ericson, Real-Time Collision Detection)
function segSegDistSq(p0x, p0y, p0z, p1x, p1y, p1z, q0x, q0y, q0z, q1x, q1y, q1z) {
  const d1x = p1x - p0x, d1y = p1y - p0y, d1z = p1z - p0z;
  const d2x = q1x - q0x, d2y = q1y - q0y, d2z = q1z - q0z;
  const rx = p0x - q0x, ry = p0y - q0y, rz = p0z - q0z;
  const a = d1x * d1x + d1y * d1y + d1z * d1z;
  const e = d2x * d2x + d2y * d2y + d2z * d2z;
  const f = d2x * rx + d2y * ry + d2z * rz;
  let s = 0;
  let t = 0;
  if (a <= 1e-8 && e <= 1e-8) {
    return rx * rx + ry * ry + rz * rz;
  }
  if (a <= 1e-8) {
    t = clamp(f / e, 0, 1);
  } else {
    const c = d1x * rx + d1y * ry + d1z * rz;
    if (e <= 1e-8) {
      s = clamp(-c / a, 0, 1);
    } else {
      const b = d1x * d2x + d1y * d2y + d1z * d2z;
      const denom = a * e - b * b;
      s = denom !== 0 ? clamp((b * f - c * e) / denom, 0, 1) : 0;
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = clamp(-c / a, 0, 1);
      } else if (t > 1) {
        t = 1;
        s = clamp((b - c) / a, 0, 1);
      }
    }
  }
  const cx = p0x + d1x * s - (q0x + d2x * t);
  const cy = p0y + d1y * s - (q0y + d2y * t);
  const cz = p0z + d1z * s - (q0z + d2z * t);
  return cx * cx + cy * cy + cz * cz;
}

// ------------------------------------ Voxel models ------------------------------------------

const C = {
  hull: 0x627382,
  hullDark: 0x414d59,
  deck: 0xd8e0e8,
  deckWood: 0xc99c6b,
  white: 0xf7fafc,
  glass: 0x204861,
  glassGlint: 0x86d0f2,
  waterline: 0xc93b32,
  black: 0x283038,
  gun: 0x7a8896,
  gunDark: 0x485460,
  brass: 0xd4a442,
  subHull: 0x323e4a,
  subDeck: 0x5c6b78
};

// ---- Voxel hull generator -------------------------------------------------------------------
// The hulls used to be a handful of huge smooth slabs (a 32 m box), so they never read as voxel
// art like the aircraft do. Hulls are now sampled on a real block grid: stepped bows, V-shaped
// bottoms and round submarine sections come out as visible voxel staircases, and every block gets
// its own slight tone so the grid reads at any distance. Only surface blocks are emitted.

function hash3(x, y, z) {
  const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return h - Math.floor(h);
}

function tint(hex, k) {
  const r = Math.min(255, Math.max(0, Math.round(((hex >> 16) & 255) * k)));
  const g = Math.min(255, Math.max(0, Math.round(((hex >> 8) & 255) * k)));
  const b = Math.min(255, Math.max(0, Math.round((hex & 255) * k)));
  return (r << 16) | (g << 8) | b;
}

function voxelize(out, grid, inside, paint) {
  const { x0, nx, vx, y0, ny, vy, z0, nz, vz } = grid;
  const occ = new Uint8Array(nx * ny * nz);
  const id = (i, j, k) => (k * ny + j) * nx + i;
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        occ[id(i, j, k)] = inside(x0 + (i + 0.5) * vx, y0 + (j + 0.5) * vy, z0 + (k + 0.5) * vz) ? 1 : 0;
      }
    }
  }
  const filled = (i, j, k) => i >= 0 && i < nx && j >= 0 && j < ny && k >= 0 && k < nz && occ[id(i, j, k)] === 1;
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        if (!occ[id(i, j, k)]) continue;
        const top = !filled(i, j + 1, k);
        const exposed =
          top || !filled(i - 1, j, k) || !filled(i + 1, j, k) || !filled(i, j, k - 1) || !filled(i, j, k + 1);
        if (!exposed) continue;
        const x = x0 + (i + 0.5) * vx;
        const y = y0 + (j + 0.5) * vy;
        const z = z0 + (k + 0.5) * vz;
        const base = paint(x, y, z, top, i, j, k);
        // Per-block tone so the voxel grid is always visible (like the aircraft blocks)
        out.push({ x, y, z, sx: vx, sy: vy, sz: vz, color: tint(base, 0.94 + hash3(x, y, z) * 0.1) });
      }
    }
  }
}

function destroyerHull(b, tc) {
  voxelize(
    b,
    { x0: -4.4, nx: 8, vx: 1.1, y0: -1.5, ny: 5, vy: 1.0, z0: -28.2, nz: 45, vz: 1.15 },
    (x, y, z) => {
      const zf = -28.0;
      const za = 23.2;
      if (z < zf || z > za) return false;
      const tb = clamp((z - zf) / 15, 0, 1);
      const ts = clamp((za - z) / 4.5, 0, 1);
      let hw = 4.45 * (0.12 + 0.88 * Math.pow(tb, 0.62)) * (0.86 + 0.14 * ts);
      const deckTop = z < -19 ? 3.5 : 2.5; // raised forecastle
      if (y > deckTop) return false;
      hw *= 0.45 + 0.55 * clamp((y + 1.5) / 2.6, 0, 1); // V-shaped bottom
      return Math.abs(x) <= hw;
    },
    (x, y, z, top, i, j, k) => {
      if (y < -0.6) return C.waterline;
      if (top) return (i + k) % 2 === 0 ? C.deck : tint(C.deck, 0.94);
      if (y > 2.6) return C.white; // forecastle bulwark
      if (y > 1.6) return C.hull;
      if (y > 0.6) return (z > -17.5 && z < -12.5) || (z > 13 && z < 17) ? tc : C.hullDark;
      return C.hull;
    }
  );
}

function boatHull(b, tc, ts) {
  voxelize(
    b,
    { x0: -3.12, nx: 8, vx: 0.78, y0: -1.3, ny: 5, vy: 0.8, z0: -15.4, nz: 31, vz: 0.85 },
    (x, y, z) => {
      const zf = -15.2;
      const za = 10.4;
      if (z < zf || z > za) return false;
      const tb = clamp((z - zf) / 9, 0, 1);
      let hw = 3.1 * (0.1 + 0.9 * Math.pow(tb, 0.55));
      const deckTop = z < -9 ? 2.7 : 1.9; // raised planing bow
      if (y > deckTop) return false;
      hw *= 0.4 + 0.6 * clamp((y + 1.3) / 2.0, 0, 1);
      return Math.abs(x) <= hw;
    },
    (x, y, z, top, i) => {
      if (y < -0.5) return C.waterline;
      if (top) return i % 2 === 0 ? C.deckWood : tint(C.deckWood, 0.9); // planks run fore-aft
      if (y > 1.9) return tc;
      if (y > 1.1) return z > -9.4 && z < -5 ? tc : C.white;
      if (y > 0.3) return ts; // chine stripe
      return C.white;
    }
  );
}

function subHull(b) {
  voxelize(
    b,
    { x0: -2.88, nx: 8, vx: 0.72, y0: -2.0, ny: 6, vy: 0.72, z0: -18.4, nz: 46, vz: 0.8 },
    (x, y, z) => {
      const zf = -18.2;
      const za = 18.0;
      if (z < zf || z > za) return false;
      const tn = clamp((z - zf) / 5.5, 0, 1);
      const tt = clamp((za - z) / 8, 0, 1);
      const prof = Math.sqrt(tn) * (0.25 + 0.75 * Math.sqrt(tt));
      if (prof < 0.05) return false;
      const rx = 2.7 * prof;
      const ry = 1.95 * prof;
      const dy = y - 0.1;
      return (x * x) / (rx * rx) + (dy * dy) / (ry * ry) <= 1;
    },
    (x, y, z, top) => {
      if (top && Math.abs(x) < 1.2) return C.subDeck;
      if (y < -0.5) return C.hullDark;
      return C.subHull;
    }
  );
}

// Voxel ships matching Wingline's aircraft: block-grid hulls + chunky superstructure blocks
function shipBoxes(type, team) {
  const tc = TEAM_META[team].primary;
  const ts = TEAM_META[team].secondary;
  const ta = TEAM_META[team].accent;
  const b = [];
  const box = (x, y, z, sx, sy, sz, color) => b.push({ x, y, z, sx, sy, sz, color });

  if (type === 'destroyer') {
    // 1. Voxel hull (stepped bow, raised forecastle, V bottom, team bands) + deck rails + capstan
    destroyerHull(b, tc);
    box(-4.15, 2.72, 3.0, 0.28, 0.42, 31.0, C.white);
    box(4.15, 2.72, 3.0, 0.28, 0.42, 31.0, C.white);
    box(0, 3.85, -23.0, 1.3, 0.7, 1.3, C.gunDark);
    box(0, 4.0, -27.0, 0.9, 1.2, 0.9, tc); // jackstaff block

    // 2. Layered architectural bridge + wing balconies + panoramic visor
    box(0, 3.85, -8.0, 6.2, 3.0, 7.6, C.white);
    box(0, 4.35, -11.9, 4.4, 1.6, 0.35, C.hull);
    box(0, 6.0, -8.4, 5.0, 1.6, 5.2, C.white);
    box(0, 6.25, -8.6, 7.6, 0.85, 1.7, C.deck); // bridge observation wings
    box(-3.7, 6.8, -8.6, 0.32, 0.55, 1.7, tc);
    box(3.7, 6.8, -8.6, 0.32, 0.55, 1.7, tc);
    box(0, 7.25, -8.4, 4.5, 1.2, 4.6, C.deck);
    box(0, 7.3, -10.75, 4.1, 0.72, 0.22, C.glass);
    box(0, 7.56, -10.82, 2.2, 0.2, 0.12, C.glassGlint);
    box(-2.3, 7.3, -8.8, 0.18, 0.65, 2.8, C.glass);
    box(2.3, 7.3, -8.8, 0.18, 0.65, 2.8, C.glass);
    box(0, 8.0, -8.3, 5.1, 0.34, 5.2, ts); // AA bridge roof (TURRET_LAYOUT y=8.15)

    // 3. Tripod mainmast + crow's nest + yardarms (radar spins at y=14.2, z=-5.6)
    box(0, 10.6, -5.6, 0.6, 6.8, 0.6, C.gunDark);
    box(-1.0, 9.0, -4.7, 0.32, 3.8, 0.32, C.gunDark);
    box(1.0, 9.0, -4.7, 0.32, 3.8, 0.32, C.gunDark);
    box(0, 11.4, -5.6, 1.4, 0.7, 1.4, C.white);
    box(0, 12.6, -5.6, 5.2, 0.28, 0.28, C.white);

    // 4. Twin bold smokestacks with intake trunks, team bands & black caps
    box(0, 3.4, -1.2, 4.2, 1.8, 4.8, C.deck);
    box(0, 5.5, -1.2, 2.9, 5.2, 3.7, C.white);
    box(0, 8.25, -1.2, 3.1, 0.75, 3.9, C.black);
    box(0, 7.1, -1.2, 3.05, 0.85, 3.85, tc);
    box(0, 3.25, 4.2, 3.8, 1.5, 4.2, C.deck);
    box(0, 4.9, 4.2, 2.5, 4.2, 3.2, C.white);
    box(0, 7.15, 4.2, 2.7, 0.65, 3.4, C.black);
    box(0, 6.15, 4.2, 2.65, 0.75, 3.35, tc);

    // 5. Twin side lifeboats / escort torpedo launchers (clean midship volume)
    for (const sx of [-3.35, 3.35]) {
      box(sx, 3.3, 1.4, 1.25, 0.9, 4.4, C.white);
      box(sx, 3.8, 1.4, 1.0, 0.26, 3.6, ta);
    }

    // 6. Aft deckhouse + AA platform (TURRET_LAYOUT y=4.7, z=9.6) + stern depth-charge racks
    box(0, 3.55, 9.6, 5.6, 2.25, 6.2, C.white);
    box(0, 4.6, 9.6, 5.8, 0.28, 6.4, ta);
    for (const sx of [-2.0, 2.0]) {
      box(sx, 2.85, 19.8, 1.25, 0.95, 3.0, C.hullDark);
      box(sx, 3.45, 19.2, 0.9, 0.65, 0.8, C.black);
      box(sx, 3.45, 20.4, 0.9, 0.65, 0.8, C.black);
    }
  } else if (type === 'boat') {
    // 1. Voxel planing hull (raised bow, V bottom, chine stripe, wooden plank deck) + coamings
    boatHull(b, tc, ts);
    box(-2.85, 2.08, 0.5, 0.24, 0.36, 15.8, C.white);
    box(2.85, 2.08, 0.5, 0.24, 0.36, 15.8, C.white);
    box(0, 2.0, -7.2, 2.9, 0.4, 2.9, C.hull); // forward deck gun ring

    // 2. Sculpted stepped pilothouse with panoramic wrap-around glass
    box(0, 3.05, 1.9, 4.4, 2.2, 6.4, C.white);
    box(0, 3.6, -1.35, 3.8, 0.9, 0.24, C.glass);
    box(0, 3.9, -1.42, 2.1, 0.22, 0.12, C.glassGlint);
    box(-2.22, 3.55, 0.7, 0.16, 0.75, 2.8, C.glass);
    box(2.22, 3.55, 0.7, 0.16, 0.75, 2.8, C.glass);
    box(0, 4.35, 2.1, 4.7, 0.42, 6.6, tc);
    box(0, 4.72, 0.6, 2.6, 0.35, 2.2, C.white); // upper navigation brow

    // 3. Twin visible 4-rocket assault pods mounted cleanly on the cabin flanks!
    for (const sx of [-2.65, 2.65]) {
      box(sx, 3.15, 2.4, 1.05, 1.05, 3.4, C.hullDark);
      box(sx, 3.15, 0.65, 0.9, 0.9, 0.24, ta); // bright rocket warhead caps
      box(sx, 3.78, 2.4, 0.85, 0.22, 2.6, tc);
    }

    // 4. Swept mast + compact radome + bright team pennant
    box(0, 5.15, 2.8, 1.1, 0.7, 1.1, C.white); // radome
    box(0, 6.9, 3.6, 0.32, 3.6, 0.32, C.gunDark);
    box(0, 7.6, 3.6, 2.2, 0.22, 0.22, C.white);
    box(0, 8.2, 4.5, 0.16, 0.95, 1.85, ta);

    // 5. Twin stern turbo-jet exhaust pods + rear transom
    box(0, 2.25, 7.9, 4.4, 0.9, 2.8, C.hull);
    box(-1.5, 2.15, 9.3, 1.1, 1.0, 1.4, C.black);
    box(1.5, 2.15, 9.3, 1.1, 1.0, 1.4, C.black);
  } else {
    // 1. Round voxel pressure hull (stepped circular sections, tapered nose and tail)
    subHull(b);

    // 2. Crisp casing deck + flood vents + bow & cruciform stern dive planes
    box(0, 2.38, -0.4, 0.5, 0.14, 18.0, C.white);
    box(0, 0.35, -11.4, 6.8, 0.28, 1.45, C.hullDark); // bow hydroplanes
    box(0, -0.05, 16.0, 6.8, 0.3, 1.5, C.hullDark);   // stern horizontal fins
    box(0, 0.35, 16.0, 0.34, 4.4, 1.5, C.hullDark);   // stern vertical rudder
    box(0, 2.35, 16.0, 0.36, 0.55, 1.3, tc);

    // 3. Streamlined conning tower (sail) + diving planes + bridge slit + dual masts
    box(0, 3.55, -3.2, 2.5, 3.5, 6.4, C.subHull);
    box(0, 3.45, -6.55, 1.7, 2.8, 1.0, C.subHull); // tapered sail leading edge
    box(0, 4.5, -7.1, 1.5, 0.55, 0.18, C.glass);
    box(0, 4.65, -7.14, 0.85, 0.16, 0.1, C.glassGlint);
    box(0, 5.55, -3.2, 2.62, 0.65, 6.6, tc);
    box(0, 5.05, -3.2, 2.58, 0.24, 6.5, C.white);
    box(0, 4.1, -3.5, 5.8, 0.28, 1.4, C.hullDark); // sail fairwater planes
    // Periscope + radar snorkel mast
    box(0, 7.45, -2.5, 0.34, 3.4, 0.34, C.gunDark);
    box(0, 9.05, -2.85, 0.44, 0.44, 0.9, C.white);
    box(0, 6.95, -4.1, 0.26, 2.4, 0.26, C.gunDark);
    box(0, 8.15, -4.1, 0.9, 0.26, 0.26, ta);
  }
  return b;
}

function turretBoxes(kind) {
  const base = [];
  const barrels = [];
  if (kind === 'main') {
    base.push({ x: 0, y: 0.72, z: 0.25, sx: 4.3, sy: 1.48, sz: 4.7, color: C.gun });
    base.push({ x: 0, y: 1.56, z: 0.45, sx: 3.5, sy: 0.34, sz: 3.6, color: C.white });
    base.push({ x: 0, y: 0.95, z: 1.65, sx: 5.0, sy: 0.48, sz: 0.6, color: C.gunDark }); // rangefinder ears
    base.push({ x: 0, y: 0.85, z: -2.05, sx: 2.8, sy: 0.85, sz: 0.45, color: C.hullDark }); // mantlet
    barrels.push({ x: 0.8, y: 0, z: -2.75, sx: 0.52, sy: 0.52, sz: 5.4, color: C.gunDark });
    barrels.push({ x: -0.8, y: 0, z: -2.75, sx: 0.52, sy: 0.52, sz: 5.4, color: C.gunDark });
    barrels.push({ x: 0.8, y: 0, z: -5.35, sx: 0.62, sy: 0.62, sz: 0.4, color: C.black });
    barrels.push({ x: -0.8, y: 0, z: -5.35, sx: 0.62, sy: 0.62, sz: 0.4, color: C.black });
  } else if (kind === 'deck') {
    base.push({ x: 0, y: 0.52, z: 0.2, sx: 2.6, sy: 1.05, sz: 2.6, color: C.gun });
    base.push({ x: 0, y: 1.2, z: -0.95, sx: 2.6, sy: 1.22, sz: 0.32, color: C.white });
    base.push({ x: 0, y: 1.45, z: 0.2, sx: 1.9, sy: 0.25, sz: 1.8, color: C.hullDark });
    barrels.push({ x: 0, y: 0, z: -2.05, sx: 0.48, sy: 0.48, sz: 3.9, color: C.gunDark });
    barrels.push({ x: 0, y: 0, z: -3.95, sx: 0.58, sy: 0.58, sz: 0.35, color: C.black });
  } else {
    base.push({ x: 0, y: 0.45, z: 0, sx: 2.1, sy: 0.9, sz: 2.1, color: C.gun });
    base.push({ x: 0, y: 1.18, z: 0.35, sx: 2.05, sy: 0.92, sz: 0.28, color: C.white });
    barrels.push({ x: 0.46, y: 0, z: -1.55, sx: 0.28, sy: 0.28, sz: 3.1, color: C.gunDark });
    barrels.push({ x: -0.46, y: 0, z: -1.55, sx: 0.28, sy: 0.28, sz: 3.1, color: C.gunDark });
  }
  return { base, barrels };
}

const TURRET_LAYOUT = {
  destroyer: [
    { kind: 'main', x: 0, y: 2.5, z: -15.2, rest: 0, pivotY: 1.0, barrelLen: 5.4 },
    { kind: 'main', x: 0, y: 2.5, z: 15.6, rest: Math.PI, pivotY: 1.0, barrelLen: 5.4 },
    { kind: 'aa', x: 0, y: 4.7, z: 9.6, rest: Math.PI, pivotY: 1.0, barrelLen: 3.2 },
    { kind: 'aa', x: 0, y: 8.15, z: -8.2, rest: 0, pivotY: 0.9, barrelLen: 3.2 }
  ],
  boat: [
    { kind: 'deck', x: 0, y: 2.05, z: -7.2, rest: 0, pivotY: 1.0, barrelLen: 3.9 }
  ],
  sub: []
};

const _shipMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.12 });
const _geoCache = new Map();

function cachedGeo(key, builder) {
  if (!_geoCache.has(key)) _geoCache.set(key, builder());
  return _geoCache.get(key);
}

// --------------------------------------- Ship ----------------------------------------------

export class Ship {
  constructor({ id, type, team, index, scene }) {
    this.id = id;
    this.type = type;
    this.team = team;
    this.index = index;
    this.def = SHIP_TYPES[type];
    this.isShip = true;
    this.isPlayer = false;
    this.playerSeat = null; // 'captain' | 'gunner'
    const tag = team === TEAM.BLUE ? 'BL' : 'RD';
    this.baseCallsign =
      type === 'destroyer' ? `${tag}-DESTROYER` : type === 'boat' ? `${tag}-BOAT ${index + 1}` : `${tag}-SUB ${index + 1}`;

    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.forward = new THREE.Vector3(0, 0, -1);
    this.right = new THREE.Vector3(1, 0, 0);
    this.up = new THREE.Vector3(0, 1, 0);
    this.yaw = 0;
    this.speed = 0;
    this.throttleSet = 0;
    this.alive = false;
    this.hp = this.def.hp;
    this.maxHp = this.def.hp;
    this.kills = 0;
    this.assists = 0;
    this.deaths = 0;
    this.captures = 0;
    this.turretsDestroyed = 0;
    this.respawnTimer = 0;
    this.sinkTimer = 0;
    this.hitFlashTimer = 0;
    this.underFireTimer = 0;
    this.lastAttacker = null;
    this.lastHitTime = -99;
    this.damageHistory = new Map();

    // Submarine & boost state
    this.stealthTimer = type === 'sub' ? 1 : 0;
    this.submerged = false;
    this.depth = 0; // 0 = surfaced, 1 = periscope depth
    this.wantDive = false;
    this.oxygen = 1;
    this.revealTimer = 0;
    this.revealReason = ''; // '' | 'attack' | 'radar' | 'sonar'
    this.radarPingCooldown = 0;
    this.torpAimYaw = 0;
    this.boostEnergy = 1;
    this.boostRegenDelay = 0;
    this.boostExhausted = false;
    this.boosting = false;
    this.abilityReload = 0;
    this.rocketQueue = 0;
    this.rocketTimer = 0;
    this.escortShielded = false;
    this.escortedCount = 0;

    this.controls = { throttle: 0, rudder: 0, boost: false, firePrimary: false, fireSecondary: false, fireTertiary: false };
    this.aimPoint = new THREE.Vector3();
    this.aaAimPoint = new THREE.Vector3();
    this.torpReload = 0;
    this.depthReload = 0;
    this.aaCooldown = 0;
    this.aaSide = 0;
    this.aaHeat = 0;
    this.aaOverheated = false;
    this.aaCoolDelay = 0;
    this.rudderSmooth = 0;
    this.lateralSpeed = 0;
    this.wakeTimer = 0;
    this.smokeTimer = 0;
    this.bobPhase = Math.random() * 10;

    this.ai = {
      waypoint: new THREE.Vector3(),
      retarget: 0,
      shipTarget: null,
      airTarget: null,
      airRetarget: 0,
      burstTimer: 0,
      burstOn: true,
      orbitSign: Math.random() < 0.5 ? -1 : 1,
      orbitAngle: Math.random() * Math.PI * 2,
      stuckTimer: 0,
      reverseTimer: 0,
      aimJitter: new THREE.Vector3(),
      aaJitter: new THREE.Vector3()
    };

    const tm = TEAM_META[team];
    this.visual = { debrisColors: [tm.primary, C.hull, C.white, C.black] };
    this._build(scene);
  }

  get callsign() {
    return this.isPlayer ? this.playerName || 'YOU' : this.baseCallsign;
  }

  _build(scene) {
    this.root = new THREE.Group();
    this.root.visible = false;
    const hullGeo = cachedGeo(`${this.type}-${this.team}`, () =>
      mergeColoredBoxes(shipBoxes(this.type, this.team))
    );
    const hull = new THREE.Mesh(hullGeo, _shipMat);
    hull.castShadow = true;
    hull.receiveShadow = true;
    this.root.add(hull);

    this.turrets = [];
    for (const t of TURRET_LAYOUT[this.type]) {
      const geos = cachedGeo(`turret-${t.kind}`, () => {
        const tb = turretBoxes(t.kind);
        return { base: mergeColoredBoxes(tb.base), barrels: mergeColoredBoxes(tb.barrels) };
      });
      const g = new THREE.Group();
      g.position.set(t.x, t.y, t.z);
      g.rotation.y = t.rest;
      const baseMesh = new THREE.Mesh(geos.base, _shipMat);
      baseMesh.castShadow = true;
      g.add(baseMesh);
      const pivot = new THREE.Group();
      pivot.position.set(0, t.pivotY, 0);
      const barrels = new THREE.Mesh(geos.barrels, _shipMat);
      barrels.castShadow = true;
      pivot.add(barrels);
      g.add(pivot);
      this.root.add(g);
      this.turrets.push({
        ...t,
        group: g,
        pivot,
        barrels,
        yaw: t.rest,
        pitch: 0,
        reload: Math.random() * 0.8,
        recoil: 0
      });
    }

    // Animated mechanical details: spinning Destroyer radar scanner + spinning Submarine brass propeller
    this.radarDish = null;
    this.subProp = null;
    if (this.type === 'destroyer') {
      const radarGeo = cachedGeo('destroyer-radar', () =>
        mergeColoredBoxes([
          { x: 0, y: 0.15, z: 0, sx: 2.8, sy: 0.7, sz: 0.35, color: C.white },
          { x: 0, y: 0.15, z: -0.22, sx: 2.2, sy: 0.42, sz: 0.18, color: C.gunDark },
          { x: 0, y: -0.35, z: 0, sx: 0.55, sy: 0.55, sz: 0.55, color: C.gunDark }
        ])
      );
      this.radarDish = new THREE.Mesh(radarGeo, _shipMat);
      this.radarDish.position.set(0, 14.2, -5.6);
      this.root.add(this.radarDish);
    } else if (this.type === 'sub') {
      const propGeo = cachedGeo('sub-prop', () =>
        mergeColoredBoxes([
          { x: 0, y: 0, z: 0, sx: 0.55, sy: 0.55, sz: 0.6, color: C.brass },
          { x: 0, y: 0, z: 0.15, sx: 2.4, sy: 0.36, sz: 0.16, color: C.brass },
          { x: 0, y: 0, z: 0.15, sx: 0.36, sy: 2.4, sz: 0.16, color: C.brass }
        ])
      );
      this.subProp = new THREE.Mesh(propGeo, _shipMat);
      this.subProp.position.set(0, -0.05, 17.5);
      this.root.add(this.subProp);
    }

    scene.add(this.root);
  }

  isDrivenByAI() {
    return !(this.isPlayer && this.playerSeat === 'captain');
  }

  isAAByAI() {
    if (this.type === 'destroyer') return !(this.isPlayer && this.playerSeat === 'gunner');
    return true; // boats: player fires the deck gun, AA mount stays automatic
  }

  isMainByAI() {
    if (this.type === 'destroyer') return !(this.isPlayer && this.playerSeat === 'captain');
    return !this.isPlayer;
  }

  spawn(world, slot) {
    const home = world.spawns[this.team].position;
    const toCenter = _v1.set(-home.x, 0, -home.z).normalize();
    const right = _v2.set(-toCenter.z, 0, toCenter.x);
    let along = 175;
    let lateral = 0;
    if (this.type === 'destroyer') {
      along = 200;
    } else if (this.type === 'boat') {
      along = 150;
      lateral = [-70, 70, -140, 140][this.index % 4];
    } else {
      along = 245;
      lateral = this.index === 0 ? -105 : 105;
    }
    const pos = new THREE.Vector3(home.x, 0, home.z).addScaledVector(toCenter, along).addScaledVector(right, lateral);
    for (let i = 0; i < 14; i++) {
      if (world.getGroundHeight(pos.x, pos.z, this.def.length * 0.55) <= WORLD.WATER_Y + 0.3) break;
      pos.addScaledVector(toCenter, 22);
      pos.addScaledVector(right, lateral >= 0 ? 6 : -6);
    }
    this.position.copy(pos);
    this.yaw = Math.atan2(-toCenter.x, -toCenter.z);
    this.speed = 0;
    this.throttleSet = 0;
    this.hp = this.maxHp;
    this.alive = true;
    this.sinkTimer = 0;
    this.respawnTimer = 0;
    this.submerged = false;
    this.depth = 0;
    this.wantDive = false;
    this.oxygen = 1;
    this.revealTimer = 0;
    this.revealReason = '';
    this.radarPingCooldown = 0;
    this.stealthTimer = this.type === 'sub' ? 1 : 0;
    this.boostEnergy = 1;
    this.boostRegenDelay = 0;
    this.boostExhausted = false;
    this.boosting = false;
    this.damageHistory.clear();
    this.torpReload = 1.0;
    this.depthReload = 0;
    this.abilityReload = 0;
    this.rocketQueue = 0;
    this.rocketTimer = 0;
    this.escortShielded = false;
    this.escortedCount = 0;
    this.aaHeat = 0;
    this.aaOverheated = false;
    this.aaCoolDelay = 0;
    this.rudderSmooth = 0;
    this.lateralSpeed = 0;
    this.ai.retarget = 0;
    this.ai.shipTarget = null;
    this.ai.airTarget = null;
    this.ai.stuckTimer = 0;
    this.ai.reverseTimer = 0;
    for (const t of this.turrets) {
      t.yaw = t.rest;
      t.pitch = 0;
    }
    this.root.visible = !(this.type === 'sub' && this.team === TEAM.RED);
    this.root.rotation.set(0, this.yaw, 0);
    this._syncBasis();
    this._syncVisual(0, 0);
  }

  isHiddenFrom(viewerTeam) {
    if (this.type !== 'sub' || this.team === viewerTeam) return false;
    return this.revealTimer <= 0;
  }

  // Submerged camouflage: a dived submarine cannot be seen or damaged by anything, unless an
  // enemy Enjambre has it on radar/sonar (revealReason 'radar'). Surfacing ends the cover.
  isCloaked() {
    return this.type === 'sub' && this.alive && this.submerged && !(this.revealTimer > 0 && this.revealReason === 'radar');
  }

  forceSurface(duration = 8.5) {
    if (this.type !== 'sub' || !this.alive || this.isCloaked()) return;
    this.wantDive = false;
    this.revealTimer = Math.max(this.revealTimer, duration);
    this.revealReason = 'sonar';
  }

  _syncBasis() {
    this.forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this.right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
  }

  // Hull capsule vs projectile segment (used by weapons.js)
  segmentDistSq(a, b) {
    const half = this.def.length * 0.42;
    const y = this.position.y + (this.type === 'sub' ? 1.2 : 2.2);
    const fx = this.forward.x * half;
    const fz = this.forward.z * half;
    return segSegDistSq(
      a.x, a.y, a.z, b.x, b.y, b.z,
      this.position.x + fx, y, this.position.z + fz,
      this.position.x - fx, y, this.position.z - fz
    );
  }

  hullPointDistSq(p) {
    return this.segmentDistSq(p, p);
  }

  takeDamage(amount, attacker, now, respawnDelay = 0, ignoreArmor = false) {
    if (!this.alive) return false;
    if (this.isCloaked()) return false; // dived and not spotted by an Enjambre: untouchable
    let dmg = amount;
    // Armor: light aircraft machine-gun rounds deal 40% to steel hulls (drones, cannons, bombs bypass)
    if (!ignoreArmor && amount < 9000 && attacker && !attacker.isShip && !attacker.isTurret && amount < 20) dmg *= 0.4;
    // Destroyer tank hull: resists boats & aircraft fire, while Submarine torpedoes deal full damage
    if (
      this.type === 'destroyer' &&
      !ignoreArmor &&
      amount < 9000 &&
      (!attacker?.isShip || attacker.type === 'boat')
    ) {
      dmg *= 0.72;
    }
    // Escort aura: boats near their allied Destroyer take 25% less damage
    if (this.type === 'boat' && this.escortShielded && amount < 9000) {
      dmg *= 0.75;
    }
    this.hp -= dmg;
    this.hitFlashTimer = 0.08;
    this.underFireTimer = 2.4;
    if (attacker && attacker !== this) {
      this.lastAttacker = attacker;
      this.lastHitTime = now;
      if (attacker.team !== this.team && !attacker.isTurret && amount < 9000 && dmg > 0) {
        const key = attacker.isPlayer ? 'player' : attacker;
        const prev = this.damageHistory.get(key);
        this.damageHistory.set(key, {
          attacker,
          isPlayer: !!attacker.isPlayer,
          damage: (prev ? prev.damage : 0) + dmg,
          time: now
        });
      }
    }
    if (this.hp <= 0) {
      this.hp = 0;
      this.alive = false;
      this.deaths += 1;
      this.respawnTimer = this.def.respawn;
      this.sinkTimer = 7;
      this.submerged = false;
      this.stealthTimer = 0;
      this.revealTimer = 0;
      this.root.visible = true;
      return true;
    }
    return false;
  }

  hideNow() {
    this.alive = false;
    this.root.visible = false;
    this.sinkTimer = 0;
  }

  // World position of a turret pivot + aim helpers
  turretWorldPos(t, out) {
    const cy = Math.cos(this.yaw);
    const sy = Math.sin(this.yaw);
    out.set(
      this.position.x + t.x * cy + t.z * sy,
      this.root.position.y + t.y + t.pivotY,
      this.position.z - t.x * sy + t.z * cy
    );
    return out;
  }

  _aimTurret(t, target, dt, rate, tol = 0.1) {
    const tp = this.turretWorldPos(t, _v1);
    const dx = target.x - tp.x;
    const dy = target.y - tp.y;
    const dz = target.z - tp.z;
    const worldYaw = Math.atan2(-dx, -dz);
    const desiredYaw = wrapAngle(worldYaw - this.yaw);
    const horiz = Math.hypot(dx, dz);
    const maxPitch = t.kind === 'aa' ? 1.35 : t.kind === 'deck' ? 0.9 : 0.45;
    const desiredPitch = clamp(Math.atan2(dy, Math.max(1, horiz)), -0.12, maxPitch);
    const yErr = wrapAngle(desiredYaw - t.yaw);
    const step = rate * dt;
    t.yaw = wrapAngle(t.yaw + clamp(yErr, -step, step));
    const pErr = desiredPitch - t.pitch;
    t.pitch += clamp(pErr, -step, step);
    return Math.abs(yErr) < tol && Math.abs(pErr) < tol;
  }

  _muzzle(t, outPos, outDir) {
    const tp = this.turretWorldPos(t, outPos);
    const wy = this.yaw + t.yaw;
    const cp = Math.cos(t.pitch);
    outDir.set(-Math.sin(wy) * cp, Math.sin(t.pitch), -Math.cos(wy) * cp);
    outPos.addScaledVector(outDir, t.barrelLen);
  }

  _syncVisual(dt, time) {
    let baseY = 0;
    if (this.type === 'sub') baseY = THREE.MathUtils.lerp(SUB_SURFACE_Y, SUB_DIVE_Y, this.depth);
    const speedRatio = clamp(this.speed / this.def.maxSpeed, -0.5, 1.5);
    const bob = Math.sin(time * (1.3 + Math.abs(speedRatio) * 0.6) + this.bobPhase) * (this.type === 'boat' ? 0.24 : 0.14);
    this.root.position.set(this.position.x, baseY + bob, this.position.z);
    // Agile carving heel into turns + subtle bow lift when accelerating/boosting
    const leanScale = this.type === 'boat' ? 0.16 : this.type === 'sub' ? 0.09 : 0.065;
    const lean = -this.rudderSmooth * clamp(speedRatio, -0.6, 1.2) * leanScale;
    const bowLift =
      clamp(speedRatio, -0.25, 1.4) * (this.type === 'boat' ? 0.055 : 0.02) +
      (this.boosting ? (this.type === 'boat' ? 0.032 : 0.015) : 0);
    this.root.rotation.set(
      bowLift + Math.sin(time * 0.9 + this.bobPhase) * 0.012,
      this.yaw,
      lean + Math.sin(time * 1.1 + this.bobPhase * 1.7) * 0.016
    );
    for (const t of this.turrets) {
      t.group.rotation.y = t.yaw;
      t.pivot.rotation.x = t.pitch;
      t.recoil = Math.max(0, t.recoil - dt * 4);
      t.barrels.position.z = t.recoil * 0.9;
    }
    if (this.radarDish) {
      this.radarDish.rotation.y += dt * 2.6;
    }
    if (this.subProp) {
      this.subProp.rotation.z += dt * (4 + Math.abs(this.speed) * 0.55);
    }
  }
}

// ------------------------------------- Naval forces ------------------------------------------

export class NavalForces {
  constructor(scene, effects, weapons) {
    this.scene = scene;
    this.effects = effects;
    this.weapons = weapons;
    this.ships = [];
    this.time = 0;

    let uid = 1000;
    for (const team of [TEAM.BLUE, TEAM.RED]) {
      for (const r of NAVAL_ROSTER) {
        for (let i = 0; i < r.count; i++) {
          this.ships.push(new Ship({ id: uid++, type: r.type, team, index: i, scene }));
        }
      }
    }

    // Torpedoes (simple pooled meshes running just under the surface)
    this.torpedoes = [];
    const torpGeo = mergeColoredBoxes([
      { x: 0, y: 0, z: 0, sx: 0.7, sy: 0.7, sz: 4.2, color: 0x39424b },
      { x: 0, y: 0, z: -2.3, sx: 0.5, sy: 0.5, sz: 0.6, color: 0xc92a2a }
    ]);
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(torpGeo, _shipMat);
      m.visible = false;
      scene.add(m);
      this.torpedoes.push({ active: false, mesh: m, pos: new THREE.Vector3(), dir: new THREE.Vector3(), life: 0, maxLife: 1, owner: null, team: 0, wake: 0 });
    }

    // Depth charges (barrels that sink and detonate)
    this.charges = [];
    const chargeGeo = mergeColoredBoxes([{ x: 0, y: 0, z: 0, sx: 1.1, sy: 1.4, sz: 1.1, color: 0x2a3036 }]);
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(chargeGeo, _shipMat);
      m.visible = false;
      scene.add(m);
      this.charges.push({ active: false, mesh: m, pos: new THREE.Vector3(), timer: 0, owner: null, team: 0 });
    }
  }

  reset(world) {
    for (const s of this.ships) {
      s.kills = 0;
      s.assists = 0;
      s.deaths = 0;
      s.captures = 0;
      s.turretsDestroyed = 0;
      s.damageHistory.clear();
      s.isPlayer = false;
      s.playerSeat = null;
      s.spawn(world, 0);
    }
    for (const t of this.torpedoes) {
      t.active = false;
      t.mesh.visible = false;
    }
    for (const c of this.charges) {
      c.active = false;
      c.mesh.visible = false;
    }
  }

  setFreeMode(on, world = null) {
    this.freeMode = !!on;
    if (this.freeMode) {
      for (const s of this.ships) {
        s.isPlayer = false;
        s.playerSeat = null;
        s.hideNow();
        s.respawnTimer = 0;
      }
      for (const t of this.torpedoes) {
        t.active = false;
        t.mesh.visible = false;
      }
      for (const c of this.charges) {
        c.active = false;
        c.mesh.visible = false;
      }
    } else if (world) {
      this.reset(world);
    }
  }

  // The first alive ship of this type that the player can board (prefers the current one)
  pickShipForPlayer(team, type, current = null) {
    if (current && current.alive && current.type === type && current.team === team) return current;
    let best = null;
    for (const s of this.ships) {
      if (s.team !== team || s.type !== type || !s.alive || s.sinkTimer > 0) continue;
      if (!best || s.hp / s.maxHp > best.hp / best.maxHp) best = s;
    }
    return best;
  }

  availability(team) {
    const out = {};
    for (const r of NAVAL_ROSTER) {
      let alive = 0;
      let minWait = Infinity;
      for (const s of this.ships) {
        if (s.team !== team || s.type !== r.type) continue;
        if (s.alive) alive++;
        else minWait = Math.min(minWait, s.respawnTimer);
      }
      out[r.type] = { alive, total: r.count, wait: alive > 0 ? 0 : minWait === Infinity ? 0 : minWait };
    }
    return out;
  }

  update(dt, ctx) {
    if (this.freeMode) return;
    const { world, aircraft, onDamage, sound, listenerPos, onNavalRecoil } = ctx;
    this.time += dt;
    this._aircraftRef = aircraft;

    // Destroyer Escort Aura: allied boats within 155m get -25% incoming damage + steady hull repair
    for (const s of this.ships) {
      s.escortShielded = false;
      s.escortedCount = 0;
    }
    const escortRSq = SHIP_TYPES.destroyer.escortRadius * SHIP_TYPES.destroyer.escortRadius;
    for (const d of this.ships) {
      if (!d.alive || d.type !== 'destroyer') continue;
      for (const b of this.ships) {
        if (!b.alive || b.type !== 'boat' || b.team !== d.team) continue;
        if (d.position.distanceToSquared(b.position) <= escortRSq) {
          b.escortShielded = true;
          d.escortedCount += 1;
          if (b.hp < b.maxHp) b.hp = Math.min(b.maxHp, b.hp + 4 * dt);
        }
      }
      // Mobile resupply for friendly aircraft: low passes over the destroyer repair the plane and
      // re-arm one right-click charge every few seconds (gives pilots a reason to escort the fleet)
      const sup = d.def.support;
      for (const a of aircraft) {
        if (!a.alive || a.team !== d.team || !a.def?.ordnance) continue;
        if (a.landingState && a.landingState !== 'AIRBORNE') continue;
        const dx = a.position.x - d.position.x;
        const dz = a.position.z - d.position.z;
        if (a.position.y > sup.maxAlt || dx * dx + dz * dz > sup.radius * sup.radius) continue;
        a.heal?.(sup.heal * dt);
        if (a.ordnance < a.def.ordnance.count) {
          a._navalResupply = (a._navalResupply || 0) + dt;
          if (a._navalResupply >= sup.ordnanceEvery) {
            a._navalResupply = 0;
            a.ordnance += 1;
            ctx.onAirResupply?.(a, d);
          }
        } else {
          a._navalResupply = 0;
        }
      }
    }

    for (const s of this.ships) {
      if (!s.alive) {
        if (s.sinkTimer > 0) this._updateSinking(s, dt);
        else if (s.respawnTimer > 0) s.respawnTimer = Math.max(0, s.respawnTimer - dt);
        else if (!ctx.matchEnded) s.spawn(world, 0);
        continue;
      }

      s.hitFlashTimer = Math.max(0, s.hitFlashTimer - dt);
      s.underFireTimer = Math.max(0, s.underFireTimer - dt);
      s.torpReload = Math.max(0, s.torpReload - dt);
      s.depthReload = Math.max(0, s.depthReload - dt);
      s.abilityReload = Math.max(0, s.abilityReload - dt);
      for (const t of s.turrets) t.reload = Math.max(0, t.reload - dt);

      // Boat Base-Pressure Perk: repair inside allied bases, recharge rockets 35% faster inside contested/enemy bases
      if (s.type === 'boat' && world.bases) {
        for (const b of world.bases) {
          const dx = s.position.x - b.position.x;
          const dz = s.position.z - b.position.z;
          const r = (b.radius || 115) + 10;
          if (dx * dx + dz * dz <= r * r) {
            if (b.owner === s.team && !b.contested) {
              if (s.hp < s.maxHp) s.hp = Math.min(s.maxHp, s.hp + 7 * dt);
            } else {
              s.abilityReload = Math.max(0, s.abilityReload - dt * 0.35);
            }
            break;
          }
        }
      }

      if (s.isDrivenByAI()) this._aiDrive(s, dt, world, aircraft);
      if (s.type === 'sub') this._updateDive(s, dt, aircraft);
      this._move(s, dt, world);

      // Weapons & active naval abilities
      if (s.type === 'sub') {
        this._subWeapons(s, dt, world, sound, onNavalRecoil);
      } else {
        this._mainGuns(s, dt, world, aircraft, sound, onNavalRecoil);
        if (s.def.aa) this._aaGuns(s, dt, aircraft, sound);
        if (s.type === 'destroyer') this._depthCharges(s, dt, sound, onNavalRecoil);
      }
      this._navalAbilities(s, dt, world, sound, onNavalRecoil);

      this._wake(s, dt);
      if (s.hp < s.maxHp * 0.45 && !(s.type === 'sub' && s.team === TEAM.RED && s.revealTimer <= 0)) {
        s.smokeTimer += dt;
        if (s.smokeTimer > 0.16) {
          s.smokeTimer = 0;
          _v1.copy(s.position);
          _v1.y = s.root.position.y + 5;
          this.effects.spawnSmoke(_v1, s.hp < s.maxHp * 0.22);
        }
      }
      s._syncVisual(dt, this.time);
    }

    // Submarine stealth & detection:
    // Surfaced subs: revealed by attacking, Destroyer sonar or Enjambre radar/sonar.
    // Submerged subs: ONLY an Enjambre (passive radar or sonar pulse) can reveal them.
    for (const sub of this.ships) {
      if (!sub.alive || sub.type !== 'sub') continue;
      sub.radarPingCooldown = Math.max(0, sub.radarPingCooldown - dt);
      // Diving after an attack lets the submarine vanish faster (radar/sonar lock still holds its full duration)
      const decayMult = sub.submerged && sub.revealReason === 'attack' ? 1.3 : 1.0; // ~5-6s seen after diving
      sub.revealTimer = Math.max(0, sub.revealTimer - dt * decayMult);
      if (sub.revealTimer <= 0) sub.revealReason = '';

      // 1. Destroyer hydrophone / sonar (250m) — only hears subs on the surface
      const sonarR = SHIP_TYPES.destroyer.sonarRange;
      for (const d of this.ships) {
        if (sub.submerged) break;
        if (!d.alive || d.type !== 'destroyer' || d.team === sub.team) continue;
        if (d.position.distanceToSquared(sub.position) < sonarR * sonarR) {
          sub.revealTimer = Math.max(sub.revealTimer, 2.0);
          if (sub.revealReason !== 'radar') sub.revealReason = 'sonar';
        }
      }

      // 2. Enjambre dorsal radar passive sweep (280m): detects enemy subs for 8s
      for (const a of aircraft) {
        if (!a.alive || a.classId !== 'enjambre' || a.team === sub.team) continue;
        const dx = a.position.x - sub.position.x;
        const dz = a.position.z - sub.position.z;
        if (dx * dx + dz * dz < 280 * 280) {
          const freshlyDetected = sub.revealTimer <= 0.5 && sub.radarPingCooldown <= 0;
          sub.revealTimer = Math.max(sub.revealTimer, 8.0);
          sub.revealReason = 'radar'; // Enjambre detection works even below the surface
          if (freshlyDetected) {
            sub.radarPingCooldown = 9.0;
            ctx.onSubDetected?.(a, sub, 8);
          }
        }
      }

      // Once dived, surface-only detections are lost (destroyer sonar, charges). Firing is
      // different: the launch flash keeps the sub on enemy radar/markers for a while even
      // below the surface, then it fades back into anonymity. (Only an Enjambre makes it damageable.)
      if (sub.submerged && sub.revealReason !== 'radar' && sub.revealReason !== 'attack') {
        sub.revealTimer = 0;
        sub.revealReason = '';
      }

      // Invisible to the enemy unless actively revealed
      sub.stealthTimer = sub.revealTimer <= 0 ? 1 : 0;
      // Visually hide enemy (RED) submarines in 3D when unrevealed; player always sees own/allied (BLUE) subs
      sub.root.visible = sub.team === TEAM.BLUE || sub.revealTimer > 0;
    }

    this._separate(dt);
    this._updateTorpedoes(dt, world, onDamage, sound, listenerPos);
    this._updateCharges(dt, onDamage, sound, listenerPos);
  }

  // ---------------------------------- Movement ---------------------------------------------

  _move(s, dt, world) {
    const d = s.def;
    const c = s.controls;
    // Controlled turbo boost for surface ships (boats & destroyers) on Shift
    const canBoost =
      s.type !== 'sub' &&
      d.boostMult > 1 &&
      c.boost &&
      c.throttle > 0.05 &&
      !s.boostExhausted &&
      s.boostEnergy > 0.005;
    s.boosting = canBoost;
    if (canBoost) {
      s.boostEnergy = Math.max(0, s.boostEnergy - dt / 3.8);
      if (s.boostEnergy <= 0.005) {
        s.boostEnergy = 0;
        s.boostExhausted = true;
        s.boostRegenDelay = 2.2;
        s.boosting = false;
      } else {
        s.boostRegenDelay = 1.5;
      }
    } else if (s.type !== 'sub') {
      if (s.boostRegenDelay > 0) {
        s.boostRegenDelay = Math.max(0, s.boostRegenDelay - dt);
      } else if (s.boostEnergy < 1) {
        s.boostEnergy = Math.min(1, s.boostEnergy + dt / 8.5);
        if (s.boostExhausted && s.boostEnergy >= 0.25) {
          s.boostExhausted = false;
        }
      }
    }

    // Smooth responsive rudder + water carving feel
    const rudderRate = s.type === 'boat' ? 9.5 : s.type === 'sub' ? 7.0 : 5.5;
    s.rudderSmooth += (c.rudder - s.rudderSmooth) * (1 - Math.exp(-rudderRate * dt));

    const top = d.maxSpeed * (canBoost ? d.boostMult : 1);
    let target = c.throttle >= 0 ? c.throttle * top : c.throttle * d.maxSpeed * 0.62;
    if (s.type === 'sub' && s.submerged) target *= 0.98;
    const dv = target - s.speed;
    const braking = Math.sign(dv) !== Math.sign(s.speed) && Math.abs(s.speed) > 1;
    const acc = d.accel * (canBoost ? 1.65 : braking ? 2.15 : 1.0);
    s.speed += clamp(dv, -acc * dt, acc * dt);

    // Agile helm even at low speeds (bow-thruster feel so maneuvering around islands feels great)
    const speedFactor = (0.72 + 0.34 * Math.min(1, Math.abs(s.speed) / (d.maxSpeed * 0.45))) * (canBoost ? 1.1 : 1.0);
    const revSign = s.speed >= -2.5 ? 1 : -1;
    s.yaw = wrapAngle(s.yaw + s.rudderSmooth * d.turnRate * speedFactor * revSign * dt);
    s._syncBasis();

    // Subtle lateral water drift on high-speed hard turns (carving feel)
    const driftTarget = -s.rudderSmooth * s.speed * (s.type === 'boat' ? 0.16 : 0.07);
    s.lateralSpeed += (driftTarget - s.lateralSpeed) * (1 - Math.exp(-5.0 * dt));

    const vx = s.forward.x * s.speed + s.right.x * s.lateralSpeed;
    const vz = s.forward.z * s.speed + s.right.z * s.lateralSpeed;
    const nx = s.position.x + vx * dt;
    const nz = s.position.z + vz * dt;
    const half = d.length * 0.42 * Math.sign(s.speed || 1);
    const pad = d.beam * 0.5;
    const isBlocked = (x, z) =>
      world.getGroundHeight(x, z, pad) > WORLD.WATER_Y + 0.3 ||
      world.getGroundHeight(x + s.forward.x * half, z + s.forward.z * half, pad * 0.55) > WORLD.WATER_Y + 0.3;

    if (!isBlocked(nx, nz)) {
      s.position.x = nx;
      s.position.z = nz;
      s.ai.stuckTimer = Math.max(0, s.ai.stuckTimer - dt * 0.6);
    } else if (!isBlocked(nx, s.position.z)) {
      // Smoothly glide along island coastline instead of jarring bounce-stops!
      s.position.x = nx;
      s.speed *= 0.92;
      s.lateralSpeed *= 0.6;
      s.ai.stuckTimer += dt * 0.35;
    } else if (!isBlocked(s.position.x, nz)) {
      s.position.z = nz;
      s.speed *= 0.92;
      s.lateralSpeed *= 0.6;
      s.ai.stuckTimer += dt * 0.35;
    } else {
      s.speed *= -0.15;
      s.lateralSpeed = 0;
      s.ai.stuckTimer += dt;
    }

    const r = Math.hypot(s.position.x, s.position.z);
    const maxR = WORLD.PLAY_RADIUS - 40;
    if (r > maxR) {
      s.position.x *= maxR / r;
      s.position.z *= maxR / r;
      s.speed *= 0.9;
    }
    s.position.y = s.type === 'sub' ? THREE.MathUtils.lerp(SUB_SURFACE_Y, SUB_DIVE_Y, s.depth) : 0;
    s.velocity.set(vx, 0, vz);
  }

  _updateDive(s, dt, aircraft) {
    const d = s.def;
    if (s.oxygen <= 0.02) s.wantDive = false;
    const target = s.wantDive ? 1 : 0;
    s.depth += clamp(target - s.depth, -dt / 0.68, dt / 0.68);
    s.submerged = s.depth > 0.55;
    if (s.depth > 0.05) s.oxygen = Math.max(0, s.oxygen - d.oxygenDrain * dt);
    else s.oxygen = Math.min(1, s.oxygen + d.oxygenRefill * dt);
  }

  _separate(dt) {
    const list = this.ships;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (!b.alive || a.submerged !== b.submerged) continue;
        const dx = a.position.x - b.position.x;
        const dz = a.position.z - b.position.z;
        const minD = (a.def.length + b.def.length) * 0.3;
        const dSq = dx * dx + dz * dz;
        if (dSq > 0.01 && dSq < minD * minD) {
          const dist = Math.sqrt(dSq);
          const push = ((minD - dist) / dist) * 0.5;
          a.position.x += dx * push;
          a.position.z += dz * push;
          b.position.x -= dx * push;
          b.position.z -= dz * push;
          a.speed *= 0.985;
          b.speed *= 0.985;
        }
      }
    }
  }

  _isWater(world, x, z, pad) {
    return world.getGroundHeight(x, z, pad) <= WORLD.WATER_Y + 0.3 && Math.hypot(x, z) < WORLD.PLAY_RADIUS - 70;
  }

  // ------------------------------------ AI driving -----------------------------------------

  _nearestEnemyShip(s, maxRange, surfaceOnly = true) {
    let best = null;
    let bestD = maxRange * maxRange;
    for (const o of this.ships) {
      if (!o.alive || o.team === s.team) continue;
      // Nobody can see or target an unrevealed enemy submarine
      if (o.type === 'sub' && o.revealTimer <= 0) continue;
      if (surfaceOnly && o.submerged && o.depth > 0.72) continue;
      const dSq = s.position.distanceToSquared(o.position);
      if (dSq < bestD) {
        bestD = dSq;
        best = o;
      }
    }
    return best;
  }

  _nearestEnemyPlane(s, aircraft, maxRange) {
    let best = null;
    let bestD = maxRange * maxRange;
    for (const a of aircraft) {
      if (!a.alive || a.team === s.team || a.stealthTimer > 0) continue;
      if (a.landingState && a.landingState !== 'AIRBORNE') continue;
      const dSq = s.position.distanceToSquared(a.position);
      if (dSq < bestD) {
        bestD = dSq;
        best = a;
      }
    }
    return best;
  }

  _aiDrive(s, dt, world, aircraft) {
    const ai = s.ai;
    const c = s.controls;
    ai.retarget -= dt;
    if (ai.retarget <= 0) {
      ai.retarget = 2.6 + Math.random() * 1.6; // fewer course changes: steadier, more human captains
      this._aiChooseWaypoint(s, world);
    }

    // Stuck recovery: back off and swing the bow away
    if (ai.reverseTimer > 0) {
      ai.reverseTimer -= dt;
      c.throttle = -0.8;
      c.rudder = ai.orbitSign;
      return;
    }
    if (ai.stuckTimer > 1.2) {
      ai.stuckTimer = 0;
      ai.reverseTimer = 2.4;
      ai.orbitSign *= -1;
      ai.retarget = 0;
      return;
    }

    // Personal wander around the waypoint so ships never sail on rails
    if (ai.wanderSeed === undefined) ai.wanderSeed = Math.random() * 100;
    const wt = this.time;
    const wr = s.type === 'destroyer' ? 40 : 26;
    const dx = ai.waypoint.x + Math.sin(wt * 0.17 + ai.wanderSeed) * wr - s.position.x;
    const dz = ai.waypoint.z + Math.cos(wt * 0.13 + ai.wanderSeed * 1.7) * wr - s.position.z;
    const dist = Math.hypot(dx, dz);
    const desiredYaw = Math.atan2(-dx, -dz);
    let yawErr = wrapAngle(desiredYaw - s.yaw);

    // Obstacle avoidance: probe ahead + both bows
    const L = s.def.length;
    const pad = s.def.beam * 0.7;
    const probe = (ang, d) => {
      const y = s.yaw + ang;
      return this._isWater(world, s.position.x - Math.sin(y) * d, s.position.z - Math.cos(y) * d, pad);
    };
    const aheadClear = probe(0, L * 0.9) && probe(0, L * 1.9);
    if (!aheadClear) {
      const leftClear = probe(0.55, L * 1.4) && probe(0.9, L * 1.0);
      const rightClear = probe(-0.55, L * 1.4) && probe(-0.9, L * 1.0);
      if (leftClear && !rightClear) yawErr = 1;
      else if (rightClear && !leftClear) yawErr = -1;
      else yawErr = ai.orbitSign;
    }

    let wantRudder = clamp(yawErr * 1.6, -1, 1);
    if (Math.abs(yawErr) < 0.06) wantRudder = 0; // small errors: hold course instead of twitching the wheel
    let wantThrottle = Math.abs(yawErr) > 1.3 ? 0.5 : dist < 40 ? 0.45 : 0.9;
    if (!aheadClear) wantThrottle = Math.min(wantThrottle, 0.5);
    // Human hands on the wheel and the throttle: eased inputs, faster only to avoid land
    if (ai.smRudder === undefined) {
      ai.smRudder = 0;
      ai.smThrottle = 0.6;
    }
    ai.smRudder += (wantRudder - ai.smRudder) * (1 - Math.exp(-(aheadClear ? 2.2 : 6) * dt));
    ai.smThrottle += (wantThrottle - ai.smThrottle) * (1 - Math.exp(-1.1 * dt));
    c.rudder = ai.smRudder;
    c.throttle = ai.smThrottle;
  }

  _aiChooseWaypoint(s, world) {
    const ai = s.ai;
    const range = s.type === 'destroyer' ? 620 : s.type === 'boat' ? 480 : 900;
    const target = this._nearestEnemyShip(s, range, true);
    ai.shipTarget = target;

    if (s.type === 'destroyer' && !target) {
      // Hunt revealed submarines with the depth charges
      for (const o of this.ships) {
        if (o.alive && o.type === 'sub' && o.team !== s.team && o.revealTimer > 0) {
          ai.waypoint.set(o.position.x, 0, o.position.z);
          return;
        }
      }
    }

    // Boats prioritize entering and capturing neutral/enemy/contested bases!
    if (s.type === 'boat') {
      let capBase = null;
      let capScore = -Infinity;
      for (let i = 0; i < world.bases.length; i++) {
        const b = world.bases[i];
        if (b.owner === s.team && !b.contested) continue;
        const d = Math.hypot(b.position.x - s.position.x, b.position.z - s.position.z);
        let sc = -d * 0.002 + (b.contested ? 1.0 : 0.6);
        if (i === s.index % world.bases.length) sc += 0.45;
        if (sc > capScore) {
          capScore = sc;
          capBase = b;
        }
      }
      if (capBase) {
        ai.orbitAngle += 0.45 * ai.orbitSign;
        const capRing = Math.max(76, (capBase.radius || 115) - 22);
        for (let i = 0; i < 12; i++) {
          const a = ai.orbitAngle + i * 0.52 * ai.orbitSign;
          const x = capBase.position.x + Math.cos(a) * capRing;
          const z = capBase.position.z + Math.sin(a) * capRing;
          if (this._isWater(world, x, z, s.def.beam + 6)) {
            ai.waypoint.set(x, 0, z);
            ai.orbitAngle = a;
            return;
          }
        }
      }
    }

    if (target) {
      const standoff = s.type === 'sub' ? 210 : s.type === 'destroyer' ? 300 : 230;
      ai.orbitAngle += 0.35 * ai.orbitSign;
      const base = Math.atan2(s.position.z - target.position.z, s.position.x - target.position.x);
      for (let i = 0; i < 8; i++) {
        const a = base + ai.orbitSign * (0.45 + i * 0.35);
        const x = target.position.x + Math.cos(a) * standoff;
        const z = target.position.z + Math.sin(a) * standoff;
        if (this._isWater(world, x, z, s.def.beam + 8)) {
          ai.waypoint.set(x, 0, z);
          return;
        }
      }
      ai.waypoint.set(target.position.x, 0, target.position.z);
      return;
    }

    // No enemy ships around: patrol the waters of the most valuable base
    let bestBase = world.bases[0];
    let bestScore = -Infinity;
    for (let i = 0; i < world.bases.length; i++) {
      const b = world.bases[i];
      const d = Math.hypot(b.position.x - s.position.x, b.position.z - s.position.z);
      let score = -d * 0.0016;
      if (b.owner !== s.team) score += 1.2;
      if (b.contested) score += 0.8;
      if (i === (s.index + (s.type === 'destroyer' ? 2 : s.type === 'sub' ? 1 : 0)) % world.bases.length) score += 0.7;
      if (score > bestScore) {
        bestScore = score;
        bestBase = b;
      }
    }
    ai.orbitAngle += 0.4 * ai.orbitSign;
    const ring =
      s.type === 'boat'
        ? Math.max(76, (bestBase.radius || 115) - 22)
        : (bestBase.radius || 120) + (s.type === 'destroyer' ? 65 : 40);
    for (let i = 0; i < 12; i++) {
      const a = ai.orbitAngle + i * 0.5 * ai.orbitSign;
      const x = bestBase.position.x + Math.cos(a) * ring;
      const z = bestBase.position.z + Math.sin(a) * ring;
      if (this._isWater(world, x, z, s.def.beam + 10)) {
        ai.waypoint.set(x, 0, z);
        ai.orbitAngle = a;
        return;
      }
    }
    ai.waypoint.set(bestBase.position.x * 0.6, 0, bestBase.position.z * 0.6);
  }

  // ------------------------------------ Weapons --------------------------------------------

  _mainGuns(s, dt, world, aircraft, sound, onNavalRecoil) {
    const spec = s.def.main;
    let wantFire = false;
    let aim = s.aimPoint;
    if (s.isMainByAI()) {
      const ai = s.ai;
      let target = ai.shipTarget && ai.shipTarget.alive && !ai.shipTarget.submerged ? ai.shipTarget : null;
      if (target && s.position.distanceTo(target.position) > spec.range * 0.95) target = null;
      if (!target) target = this._nearestEnemyShip(s, spec.range * 0.95, true);
      let air = false;
      // No ships in range: shell the enemy base AA (knocking it out pushes the capture)
      if (!target && world.bases) {
        for (const b of world.bases) {
          if (!b.turretAlive || b.owner === 0 || b.owner === s.team || !b.turretWorldPos) continue;
          if (s.position.distanceTo(b.turretWorldPos) < spec.range * 0.85) {
            aim = _lead.copy(b.turretWorldPos);
            wantFire = true;
            break;
          }
        }
      }
      // Boats defend themselves: the deck gun's HE shells burst near low-flying planes
      if (!target && !wantFire && s.type === 'boat') {
        const plane = this._nearestEnemyPlane(s, aircraft, 300);
        if (plane && plane.position.y < 150) {
          target = plane;
          air = true;
        }
      }
      // Reaction time: a new target takes a moment to range before the first shot
      if (target !== ai.gunTarget) {
        ai.gunTarget = target;
        ai.acquireTimer = target ? 0.7 + Math.random() * 0.9 : 0;
      }
      ai.acquireTimer = Math.max(0, (ai.acquireTimer || 0) - dt);
      if (target) {
        const dist = s.position.distanceTo(target.position);
        const tHit = dist / spec.speed;
        aim = _lead.copy(target.position).addScaledVector(target.velocity, tHit * (air ? 0.85 : 1));
        if (!air) aim.y = target.position.y + 1.8;
        // Imperfect gunnery: error shrinks with proximity
        if (Math.random() < dt * 1.5) {
          const err = dist * (air ? 0.045 : 0.022);
          ai.aimJitter.set((Math.random() - 0.5) * err, (Math.random() - 0.5) * err * 0.25, (Math.random() - 0.5) * err);
        }
        aim.add(ai.aimJitter);
        wantFire = ai.acquireTimer <= 0;
      }
    } else {
      wantFire = s.controls.firePrimary;
    }

    const byAI = s.isMainByAI();
    for (const t of s.turrets) {
      if (t.kind === 'aa') continue;
      const rate = byAI ? (t.kind === 'main' ? 1.3 : 2.0) : (t.kind === 'main' ? 2.8 : 3.8);
      const tol = byAI ? 0.1 : 0.24;
      const aligned = s._aimTurret(t, aim, dt, rate, tol);
      if (!wantFire || t.reload > 0 || !aligned) continue;
      s._muzzle(t, _muzzle, _dir);
      this.weapons.spawnBullet(s, _muzzle, _dir, spec);
      this.effects.spawnMuzzleFlash(_muzzle, s.velocity, 'naval');
      t.reload = spec.reload * (byAI ? 0.92 + Math.random() * 0.16 : 1.0);
      t.recoil = 1;
      if (s.isPlayer && !byAI) {
        if (sound) sound.playShot('artillado');
        onNavalRecoil?.(s.type === 'destroyer' ? 0.16 : 0.08);
      }
    }
  }

  _navalAbilities(s, dt, world, sound, onNavalRecoil) {
    // 1. DESTRUCTOR: Synchronized Heavy Broadside Salvo (4 explosive HE shells, right-click for Captain)
    if (s.type === 'destroyer') {
      const byAI = s.isMainByAI();
      let fireSalvo = false;
      if (byAI) {
        const tgt = s.ai.shipTarget;
        if (tgt && tgt.alive && !tgt.submerged && s.position.distanceTo(tgt.position) < 580) {
          fireSalvo = true;
        }
      } else {
        fireSalvo = s.controls.fireTertiary;
      }
      if (fireSalvo && s.abilityReload <= 0) {
        const spec = s.def.salvo;
        let firedAny = false;
        for (const t of s.turrets) {
          if (t.kind !== 'main') continue;
          s._muzzle(t, _muzzle, _dir);
          for (const offset of [-0.65, 0.65]) {
            _v1.copy(_muzzle).addScaledVector(s.right, offset);
            this.weapons.spawnBullet(s, _v1, _dir, {
              speed: spec.speed,
              damage: spec.damage,
              range: s.def.main.range + 60,
              splashRadius: spec.splashRadius,
              noProxDetonate: true,
              spread: spec.spread,
              boltSize: [1.35, 1.35, 5.8],
              turretDamageMult: 1.8
            });
          }
          this.effects.spawnMuzzleFlash(_muzzle, s.velocity, 'naval');
          t.recoil = 1.5;
          firedAny = true;
        }
        if (firedAny) {
          s.abilityReload = spec.reload * (byAI ? 1.25 : 1.0);
          if (s.isPlayer && !byAI) {
            if (sound) sound.playShot('artillado');
            onNavalRecoil?.(0.32);
          }
        }
      }
      return;
    }

    // 2. BARCO: 4-Rocket Assault Salvo (smoky fiery naval rockets on F / right-click)
    if (s.type === 'boat') {
      const spec = s.def.rockets;
      const byAI = !s.isPlayer;
      let wantSalvo = false;
      let aiTargetPos = null;
      if (byAI) {
        const tgt = this._nearestEnemyShip(s, spec.range * 0.9, true);
        if (tgt) {
          wantSalvo = true;
          const dist = s.position.distanceTo(tgt.position);
          aiTargetPos = _lead.copy(tgt.position).addScaledVector(tgt.velocity, dist / spec.speed);
          aiTargetPos.y = tgt.position.y + 2.2;
        } else if (world.bases) {
          for (const b of world.bases) {
            if (!b.turretAlive || b.owner === 0 || b.owner === s.team) continue;
            if (s.position.distanceTo(b.turretWorldPos) < spec.range * 0.85) {
              wantSalvo = true;
              aiTargetPos = _lead.copy(b.turretWorldPos);
              break;
            }
          }
        }
      } else {
        wantSalvo = s.controls.fireSecondary;
      }

      if (wantSalvo && s.abilityReload <= 0 && s.rocketQueue === 0) {
        s.abilityReload = spec.reload * (byAI ? 1.35 : 1.0);
        s.rocketQueue = spec.count;
        s.rocketTimer = 0;
      }

      if (s.rocketQueue > 0) {
        s.rocketTimer -= dt;
        if (s.rocketTimer <= 0) {
          s.rocketTimer = 0.11;
          const side = s.rocketQueue % 2 === 0 ? 1 : -1;
          s.rocketQueue -= 1;

          _muzzle
            .copy(s.position)
            .addScaledVector(s.forward, 4.2)
            .addScaledVector(s.right, side * 1.45);
          _muzzle.y = s.root.position.y + 4.4;

          const aimTarget = byAI && aiTargetPos ? aiTargetPos : s.aimPoint;
          _dir.copy(aimTarget).sub(_muzzle);
          if (_dir.lengthSq() < 1) _dir.copy(s.forward);
          else _dir.normalize();
          _dir.y = clamp(_dir.y + 0.025, -0.1, 0.55);
          _dir.normalize();

          this.weapons.spawnRocket(s, _muzzle, _dir, spec);
          this.effects.spawnMuzzleFlash(_muzzle, s.velocity, 'naval');
          if (s.isPlayer) {
            if (sound) sound.playSecondary('rockets');
            onNavalRecoil?.(0.14);
          }
        }
      }
      return;
    }

    // 3. SUBMARINO: Twin-Torpedo Ambush Salvo (F / right-click, reveals longer for balance)
    if (s.type === 'sub') {
      const spec = s.def.torpedo;
      let fireSalvo = false;
      let aimYaw = s.torpAimYaw || s.yaw;
      if (s.isPlayer) {
        fireSalvo = s.controls.fireSecondary;
      } else if (s.abilityReload <= 0) {
        const tgt = this._nearestEnemyShip(s, 420, true);
        if (tgt && (tgt.type === 'destroyer' || tgt.hp > 140)) {
          const dist = s.position.distanceTo(tgt.position);
          _lead.copy(tgt.position).addScaledVector(tgt.velocity, dist / spec.speed);
          const wanted = Math.atan2(-(_lead.x - s.position.x), -(_lead.z - s.position.z));
          if (Math.abs(wrapAngle(wanted - s.yaw)) < 0.72) {
            aimYaw = wanted;
            fireSalvo = true;
          }
        }
      }
      if (fireSalvo && s.abilityReload <= 0) {
        const launchedA = this._launchTorpedo(s, aimYaw - 0.075, spec);
        const launchedB = this._launchTorpedo(s, aimYaw + 0.075, spec);
        if (launchedA || launchedB) {
          s.abilityReload = spec.salvoReload * (s.isPlayer ? 1.0 : 1.35);
          s.torpReload = Math.max(s.torpReload, 2.2);
          // Twin salvo creates a big hydrophone signature (8s reveal) so subs stay counterable!
          s.revealTimer = Math.max(s.revealTimer, 8.0);
          if (s.revealReason !== 'sonar' && s.revealReason !== 'radar') s.revealReason = 'attack';
          _v1.copy(s.position).addScaledVector(s.forward, s.def.length * 0.5 + 2);
          _v1.y = 0.4;
          this.effects.spawnWaterSplash(_v1, 13);
          if (s.isPlayer) {
            if (sound) sound.playSecondary('rockets');
            onNavalRecoil?.(0.22);
          }
        }
      }
    }
  }

  _aaGuns(s, dt, aircraft, sound) {
    const spec = s.def.aa;
    const ai = s.ai;
    s.aaCooldown = Math.max(0, s.aaCooldown - dt);
    let wantFire = false;
    let aim = s.aaAimPoint;
    const byAI = s.isAAByAI();

    if (byAI) {
      ai.airRetarget -= dt;
      if (ai.airRetarget <= 0 || (ai.airTarget && !ai.airTarget.alive)) {
        ai.airRetarget = 0.5;
        ai.airTarget = this._nearestEnemyPlane(s, aircraft, spec.range);
      }
      ai.burstTimer -= dt;
      if (ai.burstTimer <= 0) {
        ai.burstOn = !ai.burstOn;
        ai.burstTimer = ai.burstOn ? 0.7 + Math.random() * 0.8 : 0.35 + Math.random() * 0.5;
      }
      const tgt = ai.airTarget;
      if (tgt && tgt.alive) {
        const dist = s.position.distanceTo(tgt.position);
        if (dist < spec.range) {
          aim = _lead.copy(tgt.position).addScaledVector(tgt.velocity, (dist / spec.speed) * 0.9);
          // Imperfect AI flak: error grows with range and target speed, so planes that keep
          // moving survive a pass instead of melting (AI AA was near-perfect before)
          if (Math.random() < dt * 2.5) {
            const err = dist * 0.03 + (tgt.velocity ? tgt.velocity.length() * 0.06 : 0);
            ai.aaJitter.set((Math.random() - 0.5) * err, (Math.random() - 0.5) * err, (Math.random() - 0.5) * err);
          }
          aim.add(ai.aaJitter);
          wantFire = ai.burstOn;
        }
      }
    } else {
      // Destroyer player AA gunner heat & overheat system:
      // Sustained fire (~3.3s) overheats barrels; cools down in ~2.25s before firing again.
      if (s.aaOverheated) {
        s.aaHeat = Math.max(0, s.aaHeat - dt / 2.25);
        if (s.aaHeat <= 0) s.aaOverheated = false;
        wantFire = false;
      } else if (s.controls.firePrimary) {
        s.aaHeat = Math.min(1, s.aaHeat + dt / 3.3);
        s.aaCoolDelay = 0.25;
        if (s.aaHeat >= 1) {
          s.aaOverheated = true;
          wantFire = false;
        } else {
          wantFire = true;
        }
      } else {
        s.aaCoolDelay = Math.max(0, s.aaCoolDelay - dt);
        if (s.aaCoolDelay <= 0) {
          s.aaHeat = Math.max(0, s.aaHeat - dt / 2.0);
        }
        wantFire = false;
      }
    }

    const fireSpec =
      !byAI && s.aaHeat > 0.15 ? { ...spec, spread: spec.spread * (1 + s.aaHeat * 0.95) } : spec;

    for (const t of s.turrets) {
      if (t.kind !== 'aa') continue;
      const aligned = s._aimTurret(t, aim, dt, byAI ? 2.8 : 5.5, byAI ? 0.12 : 0.3);
      if (!wantFire || s.aaCooldown > 0) continue;
      if (byAI && !aligned) continue;
      s._muzzle(t, _muzzle, _dir);
      _muzzle.addScaledVector(s.right, s.aaSide ? 0.42 : -0.42);
      s.aaSide ^= 1;
      this.weapons.spawnBullet(s, _muzzle, _dir, fireSpec);
      if (Math.random() < 0.35) this.effects.spawnMuzzleFlash(_muzzle, s.velocity);
      t.recoil = 0.5;
      s.aaCooldown = 1 / spec.rate;
      if (!byAI && sound && Math.random() < 0.5) sound.playShot('caza');
    }
  }

  _depthCharges(s, dt, sound, onNavalRecoil) {
    let drop = false;
    if (s.isDrivenByAI()) {
      for (const o of this.ships) {
        if (!o.alive || o.type !== 'sub' || o.team === s.team || o.revealTimer <= 0 || o.isCloaked()) continue;
        const sternX = s.position.x - s.forward.x * 20;
        const sternZ = s.position.z - s.forward.z * 20;
        if ((o.position.x - sternX) ** 2 + (o.position.z - sternZ) ** 2 < 62 * 62) drop = true;
      }
    } else {
      drop = s.controls.fireSecondary;
    }
    if (!drop || s.depthReload > 0) return;
    s.depthReload = s.def.depth.reload;
    for (const side of [-1, 0, 1]) {
      const c = this.charges.find((x) => !x.active);
      if (!c) break;
      c.active = true;
      c.owner = s;
      c.team = s.team;
      c.timer = 1.45 + Math.abs(side) * 0.22;
      c.pos.copy(s.position).addScaledVector(s.forward, -22 - Math.abs(side) * 3).addScaledVector(s.right, side * 5);
      c.pos.y = 2.5;
      c.mesh.visible = true;
    }
    if (s.isPlayer) {
      if (sound) sound.playSecondary('rockets');
      onNavalRecoil?.(0.14);
    }
  }

  _launchTorpedo(s, aimYaw, spec) {
    const t = this.torpedoes.find((x) => !x.active);
    if (!t) return false;
    t.active = true;
    t.owner = s;
    t.team = s.team;
    t.dir.set(-Math.sin(aimYaw), 0, -Math.cos(aimYaw));
    t.pos.copy(s.position).addScaledVector(s.forward, s.def.length * 0.5 + 2);
    t.pos.y = -1.0;
    t.life = 0;
    t.maxLife = spec.range / spec.speed;
    t.wake = 0;
    t.mesh.visible = true;
    t.mesh.rotation.set(0, aimYaw, 0);
    return true;
  }

  _subWeapons(s, dt, world, sound, onNavalRecoil) {
    const spec = s.def.torpedo;
    let fire = false;
    let aimYaw = s.yaw;
    if (s.isPlayer) {
      fire = s.controls.firePrimary;
      const dx = s.aimPoint.x - s.position.x;
      const dz = s.aimPoint.z - s.position.z;
      const wanted = Math.atan2(-dx, -dz);
      aimYaw = s.yaw + clamp(wrapAngle(wanted - s.yaw), -1.05, 1.05);
      s.torpAimYaw = aimYaw;
    } else {
      const tgt = this._nearestEnemyShip(s, spec.range * 0.85, true);
      if (tgt) {
        const dist = s.position.distanceTo(tgt.position);
        _lead.copy(tgt.position).addScaledVector(tgt.velocity, dist / spec.speed);
        const wanted = Math.atan2(-(_lead.x - s.position.x), -(_lead.z - s.position.z));
        const err = wrapAngle(wanted - s.yaw);
        if (Math.abs(err) < 0.85) {
          aimYaw = wanted;
          fire = true;
        }
      }
      // AI subs dive to disappear after attacking or when threatened, and surface when safe
      const threat =
        this._nearestEnemyShip(s, 650, true) || this._nearestEnemyPlane(s, this._aircraftRef || [], 420);
      if (s.oxygen < 0.14) s.wantDive = false;
      else if ((s.revealTimer > 0 && s.revealReason === 'attack') || (threat && s.oxygen > 0.3)) s.wantDive = true;
      else if (!threat && s.oxygen < 0.85) s.wantDive = false;
    }
    if (!fire || s.torpReload > 0) return;
    if (!this._launchTorpedo(s, aimYaw, spec)) return;
    s.torpReload = spec.reload;
    // Attacking reveals the submarine clearly (6.5s) so nearby escorts can react!
    s.revealTimer = Math.max(s.revealTimer, 6.5);
    if (s.revealReason !== 'sonar' && s.revealReason !== 'radar') s.revealReason = 'attack';
    _v1.copy(s.position).addScaledVector(s.forward, s.def.length * 0.5 + 2);
    _v1.y = 0.4;
    this.effects.spawnWaterSplash(_v1, 10);
    if (s.isPlayer) {
      if (sound) sound.playSecondary('rockets');
      onNavalRecoil?.(0.12);
    }
  }

  _updateTorpedoes(dt, world, onDamage, sound, listenerPos) {
    const spec = SHIP_TYPES.sub.torpedo;
    for (const t of this.torpedoes) {
      if (!t.active) continue;
      t.life += dt;

      // Subtle acoustic homing toward the closest enemy surface ship inside a narrow forward cone
      if (spec.turnRate > 0 && t.life > 0.25) {
        let best = null;
        let bestD = 360 * 360;
        for (const s of this.ships) {
          if (!s.alive || s.team === t.team || s.submerged) continue;
          if (s.type === 'sub' && s.revealTimer <= 0) continue;
          const dx = s.position.x - t.pos.x;
          const dz = s.position.z - t.pos.z;
          const dSq = dx * dx + dz * dz;
          if (dSq > bestD || dSq < 1) continue;
          const inv = 1 / Math.sqrt(dSq);
          const dot = t.dir.x * dx * inv + t.dir.z * dz * inv;
          if (dot > 0.91) {
            bestD = dSq;
            best = s;
          }
        }
        if (best) {
          const curYaw = Math.atan2(-t.dir.x, -t.dir.z);
          const wantYaw = Math.atan2(-(best.position.x - t.pos.x), -(best.position.z - t.pos.z));
          const err = wrapAngle(wantYaw - curYaw);
          const nextYaw = wrapAngle(curYaw + clamp(err, -spec.turnRate * dt, spec.turnRate * dt));
          t.dir.set(-Math.sin(nextYaw), 0, -Math.cos(nextYaw));
          t.mesh.rotation.set(0, nextYaw, 0);
        }
      }

      t.pos.addScaledVector(t.dir, spec.speed * dt);
      t.mesh.position.copy(t.pos);
      t.wake += dt;
      if (t.wake > 0.04) {
        t.wake = 0;
        this.effects.spawnFoam(t.pos, 1.05, t.dir);
      }
      let hit = null;
      for (const s of this.ships) {
        if (!s.alive || s.team === t.team) continue;
        if (s.submerged && s.depth > 0.72) continue;
        const r = s.def.beam * 0.5 + 2.4;
        _v1.copy(t.pos);
        _v1.y = s.position.y + (s.type === 'sub' ? 1.2 : 2.2);
        if (s.hullPointDistSq(_v1) < r * r + 10) {
          hit = s;
          break;
        }
      }
      const landHit = world.getGroundHeight(t.pos.x, t.pos.z, 0) > WORLD.WATER_Y + 0.3;
      if (hit || landHit || t.life >= t.maxLife) {
        if (hit || landHit) {
          _v1.copy(t.pos);
          _v1.y = 0.5;
          this.effects.spawnWaterSplash(_v1, 24);
          this.effects.spawnExplosion(_v1, [0xffffff, 0xffd43b, 0xa5f3fc, 0x3c444c], 1.35);
          if (sound && listenerPos) sound.playExplosion(_v1.distanceTo(listenerPos));
        }
        if (hit) onDamage(t.owner, hit, spec.damage, t.pos);
        t.active = false;
        t.mesh.visible = false;
      }
    }
  }

  _updateCharges(dt, onDamage, sound, listenerPos) {
    for (const c of this.charges) {
      if (!c.active) continue;
      c.timer -= dt;
      c.pos.y = Math.max(-9, c.pos.y - dt * (c.pos.y > 0 ? 9 : 3.5));
      c.mesh.position.copy(c.pos);
      c.mesh.rotation.x += dt * 3;
      if (c.timer > 0) continue;
      c.active = false;
      c.mesh.visible = false;
      _v1.set(c.pos.x, 0.5, c.pos.z);
      this.effects.spawnWaterSplash(_v1, 24);
      this.effects.spawnFoam(_v1, 3.8, null);
      if (sound && listenerPos) sound.playExplosion(_v1.distanceTo(listenerPos) + 120);
      const spec = SHIP_TYPES.destroyer.depth;
      for (const s of this.ships) {
        if (!s.alive || s.type !== 'sub' || s.team === c.team || s.isCloaked()) continue;
        const d = Math.hypot(s.position.x - c.pos.x, s.position.z - c.pos.z);
        if (d < spec.radius) {
          const dmg = Math.round(spec.damage * Math.max(0.25, 1 - d / spec.radius));
          s.forceSurface(8.5);
          onDamage(c.owner, s, dmg, _v1);
        }
      }
    }
  }

  _wake(s, dt) {
    if (Math.abs(s.speed) < 3) return;
    // Unrevealed enemy submarines leave no visible wake on the surface
    if (s.type === 'sub' && s.team === TEAM.RED && s.revealTimer <= 0) return;
    s.wakeTimer += dt;
    const every = s.type === 'boat' ? 0.05 : 0.07;
    if (s.wakeTimer < every) return;
    s.wakeTimer = 0;
    const k = Math.min(1, Math.abs(s.speed) / s.def.maxSpeed);
    if (s.type === 'sub' && s.submerged) {
      // Only the periscope cuts the surface
      _v1.copy(s.position).addScaledVector(s.forward, -2.6);
      _v1.y = 0;
      this.effects.spawnFoam(_v1, 0.6 + k * 0.4, s.forward);
      return;
    }
    const half = s.def.length * 0.5;
    _v1.copy(s.position).addScaledVector(s.forward, -half);
    _v1.y = 0;
    this.effects.spawnFoam(_v1, 0.9 + k * 0.9, s.forward);
    // Bow spray
    _v2.copy(s.position).addScaledVector(s.forward, half * 0.95);
    _v2.y = 0;
    this.effects.spawnFoam(_v2, 0.5 + k * 0.6, s.forward);
    // Crisp carving side-spray when turning hard at speed
    if (Math.abs(s.rudderSmooth) > 0.42 && k > 0.45) {
      const side = -Math.sign(s.rudderSmooth);
      _v2.copy(s.position).addScaledVector(s.right, side * (s.def.beam * 0.55));
      _v2.y = 0;
      this.effects.spawnFoam(_v2, 0.75 + k * 0.65, s.forward);
    }
  }

  _updateSinking(s, dt) {
    s.sinkTimer -= dt;
    s.root.position.y -= dt * (s.type === 'sub' ? 1.0 : 1.5);
    s.root.rotation.x += dt * 0.05 * (s.index % 2 ? 1 : -1);
    s.root.rotation.z += dt * 0.08;
    s.smokeTimer += dt;
    if (s.smokeTimer > 0.2 && s.root.position.y > -6) {
      s.smokeTimer = 0;
      _v1.copy(s.position);
      _v1.y = Math.max(1, s.root.position.y + 4);
      this.effects.spawnSmoke(_v1, true);
    }
    if (s.sinkTimer <= 0) {
      s.root.visible = false;
    }
  }
}

export { segSegDistSq };
