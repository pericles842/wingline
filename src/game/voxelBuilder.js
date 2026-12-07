import * as THREE from 'three';
import { PALETTE, TEAM_META } from './constants.js';
import { AIRCRAFT_CLASSES } from './classes.js';

const _unitBox = new THREE.BoxGeometry(1, 1, 1);
const _unitPos = _unitBox.attributes.position.array;
const _unitNorm = _unitBox.attributes.normal.array;
const _unitIndex = _unitBox.index.array;
const _vertCount = _unitPos.length / 3; // 24
const _idxCount = _unitIndex.length; // 36
const _tmpColor = new THREE.Color();

/**
 * Merges an array of box specs into a single vertex-colored BufferGeometry.
 * Each spec: { x, y, z, sx, sy, sz, color, ry? }
 *
 * opts.ao     (default true)  -> baked fake ambient occlusion: darker undersides and a
 *                                soft vertical gradient on side faces so stacked voxels read with depth.
 * opts.jitter (default 0)     -> per-box deterministic brightness variation (breaks flat, copy-paste tones).
 */
export function mergeColoredBoxes(boxes, opts = {}) {
  const useAO = opts.ao !== false;
  const jitter = opts.jitter || 0;
  const count = boxes.length;
  // opts.trackBase: remember each vertex's source hex + its shading factor so the colours can be
  // remapped later (match ambiences recolour islands/trees without rebuilding the geometry)
  const track = !!opts.trackBase;
  const baseHex = track ? new Uint32Array(count * _vertCount) : null;
  const baseFactor = track ? new Float32Array(count * _vertCount) : null;
  const positions = new Float32Array(count * _vertCount * 3);
  const normals = new Float32Array(count * _vertCount * 3);
  const colors = new Float32Array(count * _vertCount * 3);
  const indices = new Uint32Array(count * _idxCount);

  for (let b = 0; b < count; b++) {
    const box = boxes[b];
    const { x, y, z, sx, sy, sz, color } = box;
    const ry = box.ry || 0;
    const cosY = ry ? Math.cos(ry) : 1;
    const sinY = ry ? Math.sin(ry) : 0;

    _tmpColor.setHex(color);
    let cr = _tmpColor.r;
    let cg = _tmpColor.g;
    let cb = _tmpColor.b;
    let k = 1;
    if (jitter > 0) {
      const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
      k = 1 + ((h - Math.floor(h)) - 0.5) * 2 * jitter;
      cr *= k;
      cg *= k;
      cb *= k;
    }
    // Larger boxes get a gentler gradient so tall cliffs don't look painted black at the base
    const aoStrength = useAO ? Math.min(0.26, 0.1 + sy * 0.012) : 0;

    const vBase = b * _vertCount;
    const fBase = vBase * 3;
    const iBase = b * _idxCount;

    for (let v = 0; v < _vertCount; v++) {
      const vi = v * 3;
      const lx = _unitPos[vi] * sx;
      const ly = _unitPos[vi + 1] * sy;
      const lz = _unitPos[vi + 2] * sz;

      const nx = _unitNorm[vi];
      const ny = _unitNorm[vi + 1];
      const nz = _unitNorm[vi + 2];

      const out = fBase + vi;
      if (ry) {
        positions[out] = lx * cosY + lz * sinY + x;
        positions[out + 1] = ly + y;
        positions[out + 2] = -lx * sinY + lz * cosY + z;

        normals[out] = nx * cosY + nz * sinY;
        normals[out + 1] = ny;
        normals[out + 2] = -nx * sinY + nz * cosY;
      } else {
        positions[out] = lx + x;
        positions[out + 1] = ly + y;
        positions[out + 2] = lz + z;

        normals[out] = nx;
        normals[out + 1] = ny;
        normals[out + 2] = nz;
      }

      let shade = 1;
      if (useAO) {
        if (ny < -0.5) {
          shade = 0.62; // underside sits in occlusion
        } else if (ny < 0.5) {
          // side faces: darken toward the bottom edge (unit y is -0.5 or +0.5)
          shade = _unitPos[vi + 1] < 0 ? 1 - aoStrength : 1.02;
        } else {
          shade = 1.03; // sunlit top caps pop slightly
        }
      }
      colors[out] = cr * shade;
      colors[out + 1] = cg * shade;
      colors[out + 2] = cb * shade;
      if (track) {
        baseHex[vBase + v] = color;
        baseFactor[vBase + v] = k * shade;
      }
    }

    for (let i = 0; i < _idxCount; i++) {
      indices[iBase + i] = _unitIndex[i] + vBase;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeBoundingSphere();
  if (track) geo.userData.colorBase = { hex: baseHex, factor: baseFactor };
  return geo;
}

/** Recolour a geometry built with { trackBase: true }: map is { dayHex: newHex } (missing = keep). */
const _remapColor = new THREE.Color();
export function remapGeometryColors(geo, map) {
  const base = geo.userData.colorBase;
  if (!base) return;
  const col = geo.attributes.color.array;
  const cache = new Map();
  for (let i = 0; i < base.hex.length; i++) {
    const h = base.hex[i];
    let c = cache.get(h);
    if (!c) {
      _remapColor.setHex(map[h] !== undefined ? map[h] : h);
      c = [_remapColor.r, _remapColor.g, _remapColor.b];
      cache.set(h, c);
    }
    const f = base.factor[i];
    col[i * 3] = c[0] * f;
    col[i * 3 + 1] = c[1] * f;
    col[i * 3 + 2] = c[2] * f;
  }
  geo.attributes.color.needsUpdate = true;
}

export function resolveVoxelRoleColor(role, teamId) {
  const tm = TEAM_META[teamId];
  switch (role) {
    case 'primary':
      return tm.primary;
    case 'secondary':
      return tm.secondary;
    case 'accent':
      return tm.accent;
    case 'white':
      return PALETTE.white;
    case 'cockpit':
      return PALETTE.cockpit;
    case 'metal':
      return PALETTE.metal;
    case 'dark':
      return PALETTE.metalDark;
    case 'glass':
      return 0x9be7ff;
    default:
      return PALETTE.white;
  }
}

const _aircraftGeoCache = new Map();

function getAircraftGeometry(classId, teamId) {
  const key = `${classId}_${teamId}`;
  if (_aircraftGeoCache.has(key)) return _aircraftGeoCache.get(key);

  const def = AIRCRAFT_CLASSES[classId];
  const boxes = def.voxels.map(([x, y, z, sx, sy, sz, role]) => ({
    x,
    y,
    z,
    sx,
    sy,
    sz,
    color: resolveVoxelRoleColor(role, teamId)
  }));

  const geo = mergeColoredBoxes(boxes);
  _aircraftGeoCache.set(key, geo);
  return geo;
}

const _propBladeGeo = new THREE.BoxGeometry(1, 0.16, 0.08);
const _propMat = new THREE.MeshStandardMaterial({ color: 0x495664, roughness: 0.45 });
const _radarMat = new THREE.MeshStandardMaterial({ color: PALETTE.white, roughness: 0.35 });
const _radarBlockGeo = new THREE.BoxGeometry(1.7, 0.24, 0.55);

// HDR navigation lights (port red / starboard green / white tail strobe) — glow via bloom
const _navGeo = new THREE.BoxGeometry(0.42, 0.42, 0.42);
const _navRed = new THREE.MeshBasicMaterial();
_navRed.color.setRGB(1.12, 0.2, 0.18);
const _navGreen = new THREE.MeshBasicMaterial();
_navGreen.color.setRGB(0.2, 1.08, 0.32);
const _navWhite = new THREE.MeshBasicMaterial();
_navWhite.color.setRGB(1.05, 1.05, 1.05);
const _exhaustGeo = new THREE.BoxGeometry(0.5, 0.5, 0.25);
const _exhaustMat = new THREE.MeshBasicMaterial();
_exhaustMat.color.setRGB(1.05, 0.5, 0.2);

/**
 * Builds a crisp sunlit minimalist voxel aircraft THREE.Group.
 */
export function createAircraftMesh(classId, teamId) {
  const def = AIRCRAFT_CLASSES[classId];
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.5,
    metalness: 0.12
  });

  const body = new THREE.Mesh(getAircraftGeometry(classId, teamId), bodyMat);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const spinners = [];
  let radarMesh = null;

  if (def.wingtips && def.wingtips.length >= 2) {
    const [left, right] = def.wingtips[0][0] < def.wingtips[1][0] ? def.wingtips : [def.wingtips[1], def.wingtips[0]];
    const navL = new THREE.Mesh(_navGeo, _navRed);
    navL.position.set(left[0] - 0.15, left[1], left[2]);
    const navR = new THREE.Mesh(_navGeo, _navGreen);
    navR.position.set(right[0] + 0.15, right[1], right[2]);
    group.add(navL, navR);
  }

  if (def.propeller) {
    if (def.propeller.type === 'prop') {
      const spinner = new THREE.Group();
      spinner.position.set(...def.propeller.pos);
      const b1 = new THREE.Mesh(_propBladeGeo, _propMat);
      b1.scale.x = def.propeller.radius * 2;
      const b2 = new THREE.Mesh(_propBladeGeo, _propMat);
      b2.scale.x = def.propeller.radius * 2;
      b2.rotation.z = Math.PI * 0.5;
      spinner.add(b1, b2);
      group.add(spinner);
      spinners.push(spinner);
    } else if (def.propeller.type === 'twin-prop') {
      for (const pos of def.propeller.positions) {
        const spinner = new THREE.Group();
        spinner.position.set(...pos);
        const b1 = new THREE.Mesh(_propBladeGeo, _propMat);
        b1.scale.x = def.propeller.radius * 2;
        const b2 = new THREE.Mesh(_propBladeGeo, _propMat);
        b2.scale.x = def.propeller.radius * 2;
        b2.rotation.z = Math.PI * 0.5;
        spinner.add(b1, b2);
        group.add(spinner);
        spinners.push(spinner);
      }
    } else if (def.propeller.type === 'radar') {
      radarMesh = new THREE.Mesh(_radarBlockGeo, _radarMat);
      radarMesh.position.set(...def.propeller.pos);
      group.add(radarMesh);
    }
  }

  const debrisColors = [
    TEAM_META[teamId].primary,
    TEAM_META[teamId].primary,
    TEAM_META[teamId].accent,
    PALETTE.white,
    PALETTE.metal
  ];

  return {
    group,
    bodyMat,
    spinners,
    radarMesh,
    debrisColors
  };
}

/**
 * Generates bright isometric 2D previews of each minimalist voxel aircraft.
 */
export function renderAircraftThumbnails(teamId) {
  const width = 180;
  const height = 112;
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setSize(width, height, false);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  const hemi = new THREE.HemisphereLight(0xf0f9ff, 0x8ad8ea, 1.35);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff9eb, 1.85);
  sun.position.set(10, 16, 12);
  scene.add(sun);

  const aspect = width / height;
  const frustum = 6.2;
  const camera = new THREE.OrthographicCamera(
    -frustum * aspect,
    frustum * aspect,
    frustum,
    -frustum,
    0.1,
    100
  );
  camera.position.set(11, 8.5, -11);
  camera.lookAt(0, 0.2, 0.2);

  const thumbs = {};
  for (const classId of Object.keys(AIRCRAFT_CLASSES)) {
    const { group } = createAircraftMesh(classId, teamId);
    group.rotation.y = 0.25;
    scene.add(group);
    renderer.render(scene, camera);
    thumbs[classId] = renderer.domElement.toDataURL('image/png');
    scene.remove(group);
  }

  renderer.dispose();
  return thumbs;
}
