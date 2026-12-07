import * as THREE from 'three';
import { PALETTE, WORLD } from './constants.js';

const MAX_SOLID = 1200;
const MAX_FIRE = 800;
// Ship wakes and bow spray emit ~1000 foam blocks/s. They used to share the solid pool with
// explosions, recycling every slot in under a second, so explosion smoke and wreckage vanished
// abruptly. Foam now has its own pool and can never steal explosion particles.
const MAX_FOAM = 1100;
// Explosion lights: 1 by day (as before); at night 4, plus 2 short muzzle-flash lights near
// the camera, so gunfire and blasts light up planes, ships and the sea
const MAX_FLASH_LIGHTS = 4;
const MUZZLE_LIGHTS = 2;

const _cStart = new THREE.Color();
const _cMid = new THREE.Color();
const _cEnd = new THREE.Color();
const _cLerp = new THREE.Color();

export class VoxelEffects {
  constructor(scene) {
    this.scene = scene;
    const geo = new THREE.BoxGeometry(1, 1, 1);

    // 1. Shaded solid voxel particles (fast Lambert shading instead of heavy PBR on 1000 smoke/debris cubes)
    const solidMat = new THREE.MeshLambertMaterial({
      color: 0xffffff
    });
    this.solidMesh = new THREE.InstancedMesh(geo, solidMat, MAX_SOLID);
    this.solidMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.solidMesh.frustumCulled = false;

    // 2. Unlit bright luminous voxel fire & ember particles (always vivid, never darkened by shadow)
    const fireMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    fireMat.color.setScalar(1.08); // just above 1.0: explosions get a soft glow, small flames stay matte
    this.fireMesh = new THREE.InstancedMesh(geo, fireMat, MAX_FIRE);
    this.fireMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.fireMesh.frustumCulled = false;

    // 3. Sea foam / wake blocks (separate pool, see MAX_FOAM)
    this.foamMesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0xffffff }), MAX_FOAM);
    this.foamMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.foamMesh.frustumCulled = false;
    this.foamParticles = [];
    this.foamCursor = 0;

    this.solidParticles = [];
    this.solidCursor = 0;
    this.fireParticles = [];
    this.fireCursor = 0;

    this._dummy = new THREE.Object3D();
    this._color = new THREE.Color();

    this._initPool(this.solidParticles, this.solidMesh, MAX_SOLID);
    this._initPool(this.fireParticles, this.fireMesh, MAX_FIRE);
    this._initPool(this.foamParticles, this.foamMesh, MAX_FOAM);

    scene.add(this.solidMesh);
    scene.add(this.fireMesh);
    scene.add(this.foamMesh);

    // 3. Pooled dynamic PointLights for explosion & fireball illumination
    this.flashLights = [];
    this.flashCursor = 0;
    for (let i = 0; i < MAX_FLASH_LIGHTS + MUZZLE_LIGHTS; i++) {
      const light = new THREE.PointLight(i < MAX_FLASH_LIGHTS ? 0xff8c2b : 0xffb257, 0, 260, 1.5);
      light.position.set(0, -999, 0);
      light.visible = i === 0; // day: a single flash light (unchanged cost); night enables the rest
      scene.add(light);
      this.flashLights.push({
        light,
        life: 0,
        maxLife: 0.5,
        peakIntensity: 0
      });
    }
    this.nightMode = false;
    this.muzzleCursor = 0;
    this.muzzleCooldown = 0;

    // 4. Pooled expanding 3D EMP shockwave rings/shells
    this.empWaves = [];
    this.empWaveCursor = 0;
    const empSphereGeo = new THREE.IcosahedronGeometry(1, 1);
    const empRingGeo = new THREE.RingGeometry(0.86, 1.0, 32);
    empRingGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const group = new THREE.Group();
      const shellMat = new THREE.MeshBasicMaterial({
        color: 0x38d9a9,
        wireframe: true,
        transparent: true,
        opacity: 0,
        toneMapped: false
      });
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x66e3ff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        toneMapped: false
      });
      const shell = new THREE.Mesh(empSphereGeo, shellMat);
      const ring = new THREE.Mesh(empRingGeo, ringMat);
      group.add(shell, ring);
      group.visible = false;
      scene.add(group);
      this.empWaves.push({
        group,
        shellMat,
        ringMat,
        active: false,
        life: 0,
        maxLife: 0.65,
        maxRadius: 170
      });
    }

    // 5. Pooled luminous 3D Railgun laser beams
    this.beams = [];
    this.beamCursor = 0;
    const beamGeo = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 12; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x8be9fd,
        transparent: true,
        opacity: 0,
        toneMapped: false
      });
      const mesh = new THREE.Mesh(beamGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.beams.push({
        mesh,
        mat,
        active: false,
        life: 0,
        maxLife: 0.28,
        thickness: 0.8,
        length: 1
      });
    }

    // 6. Pooled jagged 3D Chain Lightning arcs
    this.lightningArcs = [];
    this.lightningCursor = 0;
    const arcSegments = 9;
    for (let i = 0; i < 16; i++) {
      const positions = new Float32Array((arcSegments + 1) * 3);
      const lGeo = new THREE.BufferGeometry();
      lGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const lMat = new THREE.LineBasicMaterial({
        color: 0x99e9f2,
        transparent: true,
        opacity: 0
      });
      const line = new THREE.Line(lGeo, lMat);
      line.frustumCulled = false;
      line.visible = false;
      scene.add(line);
      this.lightningArcs.push({
        line,
        geo: lGeo,
        mat: lMat,
        segments: arcSegments,
        active: false,
        life: 0,
        maxLife: 0.28
      });
    }
  }

  _initPool(arr, mesh, count) {
    for (let i = 0; i < count; i++) {
      arr.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        vrx: 0,
        vry: 0,
        vrz: 0,
        size: 1,
        endSize: 0.01,
        peak: 0,
        hold: 0,
        life: 0,
        maxLife: 1,
        gravity: 0,
        drag: 1,
        splashOnWater: false,
        emitTrail: false,
        trailTimer: 0,
        colorShift: false,
        c0: 0xffffff,
        c1: 0xffa020,
        c2: 0xd9260d
      });
      this._dummy.position.set(0, -999, 0);
      this._dummy.scale.set(0, 0, 0);
      this._dummy.updateMatrix();
      mesh.setMatrixAt(i, this._dummy.matrix);
      mesh.setColorAt(i, this._color.setHex(0xffffff));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  // Ring allocation, but skip over live particles (up to 12 slots) so long-lived explosion
  // smoke/wreckage is only overwritten when the pool is truly full
  _pickSlot(arr, cursor, max) {
    let idx = cursor;
    for (let n = 0; n < 12; n++) {
      const i = (cursor + n) % max;
      if (!arr[i].active) {
        idx = i;
        break;
      }
    }
    return idx;
  }

  _allocSolid(opts) {
    const idx = this._pickSlot(this.solidParticles, this.solidCursor, MAX_SOLID);
    this.solidCursor = (idx + 1) % MAX_SOLID;
    this._writeParticle(this.solidParticles[idx], this.solidMesh, idx, opts);
  }

  _allocFire(opts) {
    const idx = this._pickSlot(this.fireParticles, this.fireCursor, MAX_FIRE);
    this.fireCursor = (idx + 1) % MAX_FIRE;
    this._writeParticle(this.fireParticles[idx], this.fireMesh, idx, opts);
  }

  _allocFoam(opts) {
    const idx = this._pickSlot(this.foamParticles, this.foamCursor, MAX_FOAM);
    this.foamCursor = (idx + 1) % MAX_FOAM;
    this._writeParticle(this.foamParticles[idx], this.foamMesh, idx, opts);
  }

  _writeParticle(p, mesh, idx, opts) {
    p.active = true;
    p.x = opts.x;
    p.y = opts.y;
    p.z = opts.z;
    p.vx = opts.vx || 0;
    p.vy = opts.vy || 0;
    p.vz = opts.vz || 0;
    p.rx = opts.rx || 0;
    p.ry = opts.ry || 0;
    p.rz = opts.rz || 0;
    p.vrx = opts.vrx || 0;
    p.vry = opts.vry || 0;
    p.vrz = opts.vrz || 0;
    p.size = opts.size ?? 1;
    p.endSize = opts.endSize ?? 0.02;
    p.peak = opts.peak ?? 0;
    p.hold = opts.hold ?? 0;
    p.life = 0;
    p.maxLife = opts.maxLife ?? 0.6;
    p.gravity = opts.gravity ?? 0;
    p.drag = opts.drag ?? 0.98;
    p.splashOnWater = !!opts.splashOnWater;
    p.emitTrail = !!opts.emitTrail;
    p.trailTimer = 0;
    p.colorShift = !!opts.colorShift;
    p.c0 = opts.c0 ?? opts.color ?? 0xffffff;
    p.c1 = opts.c1 ?? p.c0;
    p.c2 = opts.c2 ?? p.c1;

    this._color.setHex(p.c0);
    mesh.setColorAt(idx, this._color);
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  // Night: more lights, brighter and wider so blasts light the scene (theme switch only, so the
  // light count changes once per match, never mid-fight)
  setNightMode(on) {
    this.nightMode = !!on;
    this.flashLights.forEach((slot, i) => {
      slot.light.visible = on || i === 0;
      slot.light.distance = i < MAX_FLASH_LIGHTS ? (on ? 520 : 260) : 140;
      slot.light.intensity = 0;
      slot.peakIntensity = 0;
    });
    this.flashCursor = 0;
  }

  _spawnFlashLight(pos, intensity = 22, duration = 0.48) {
    const slot = this.flashLights[this.flashCursor];
    this.flashCursor = (this.flashCursor + 1) % (this.nightMode ? MAX_FLASH_LIGHTS : 1);
    if (this.nightMode) {
      intensity *= 2.4;
      duration *= 1.35;
    }
    slot.light.position.set(pos.x, pos.y, pos.z);
    slot.light.intensity = intensity;
    slot.peakIntensity = intensity;
    slot.life = 0;
    slot.maxLife = duration;
  }

  spawnEnginePuff(pos, vel, boosting = false) {
    if (boosting) {
      // Bright luminous voxel flame behind boosting exhaust
      this._allocFire({
        x: pos.x + (Math.random() - 0.5) * 0.35,
        y: pos.y + (Math.random() - 0.5) * 0.35,
        z: pos.z + (Math.random() - 0.5) * 0.35,
        vx: vel.x * 0.1 + (Math.random() - 0.5) * 2.5,
        vy: vel.y * 0.1 + (Math.random() - 0.5) * 2.5,
        vz: vel.z * 0.1 + (Math.random() - 0.5) * 2.5,
        vrx: 6,
        vry: 6,
        size: 0.9,
        endSize: 0.08,
        maxLife: 0.28,
        gravity: 2.0,
        drag: 0.92,
        colorShift: true,
        c0: 0xffd43b,
        c1: 0xff922b,
        c2: 0xe64a19
      });
    } else {
      this._allocSolid({
        x: pos.x + (Math.random() - 0.5) * 0.35,
        y: pos.y + (Math.random() - 0.5) * 0.35,
        z: pos.z + (Math.random() - 0.5) * 0.35,
        vx: vel.x * 0.15 + (Math.random() - 0.5) * 2,
        vy: vel.y * 0.15 + (Math.random() - 0.5) * 2,
        vz: vel.z * 0.15 + (Math.random() - 0.5) * 2,
        size: 0.68,
        endSize: 0.04,
        maxLife: 0.32,
        gravity: 1.5,
        drag: 0.93,
        color: 0xffffff
      });
    }
  }

  spawnContrail(pos) {
    this._allocSolid({
      x: pos.x,
      y: pos.y,
      z: pos.z,
      size: 0.36,
      endSize: 0.04,
      maxLife: 0.55,
      gravity: 0,
      drag: 0.99,
      color: 0xffffff
    });
  }

  spawnSmoke(pos, onFire = false) {
    this._allocSolid({
      x: pos.x + (Math.random() - 0.5) * 1.4,
      y: pos.y + (Math.random() - 0.5) * 1.4,
      z: pos.z + (Math.random() - 0.5) * 1.4,
      vx: (Math.random() - 0.5) * 5,
      vy: 4 + Math.random() * 6,
      vz: (Math.random() - 0.5) * 5,
      vrx: (Math.random() - 0.5) * 3,
      vry: (Math.random() - 0.5) * 3,
      size: 0.7 + Math.random() * 0.4,
      peak: 1.5 + Math.random() * 0.8,
      endSize: 0.12,
      maxLife: 1.0 + Math.random() * 0.45,
      gravity: 2.2,
      drag: 0.95,
      color: onFire
        ? (Math.random() > 0.4 ? 0x4f5965 : 0x646f7c)
        : (Math.random() > 0.3 ? 0x76828f : 0x939fab)
    });

    if (onFire) {
      this._allocFire({
        x: pos.x + (Math.random() - 0.5) * 1.2,
        y: pos.y + (Math.random() - 0.5) * 1.2,
        z: pos.z + (Math.random() - 0.5) * 1.2,
        vx: (Math.random() - 0.5) * 6,
        vy: 5 + Math.random() * 7,
        vz: (Math.random() - 0.5) * 6,
        vrx: (Math.random() - 0.5) * 10,
        vry: (Math.random() - 0.5) * 10,
        size: 1.25 + Math.random() * 0.65,
        endSize: 0.08,
        maxLife: 0.34 + Math.random() * 0.2,
        gravity: 8,
        drag: 0.92,
        colorShift: true,
        c0: 0xfff3a1,
        c1: 0xff8c1a,
        c2: 0xd92b0c
      });
    }
  }

  spawnHitSparks(pos, tint = null) {
    // Small torn-metal shards tumbling away
    for (let i = 0; i < 3; i++) {
      this._allocSolid({
        x: pos.x,
        y: pos.y,
        z: pos.z,
        vx: (Math.random() - 0.5) * 30,
        vy: Math.random() * 14,
        vz: (Math.random() - 0.5) * 30,
        vrx: (Math.random() - 0.5) * 20,
        vry: (Math.random() - 0.5) * 20,
        size: 0.35 + Math.random() * 0.3,
        endSize: 0.1,
        maxLife: 0.7 + Math.random() * 0.4,
        gravity: -40,
        drag: 0.98,
        color: Math.random() > 0.5 ? PALETTE.metal : PALETTE.metalDark
      });
    }
    // Puff of impact smoke
    this._allocSolid({
      x: pos.x,
      y: pos.y,
      z: pos.z,
      vx: (Math.random() - 0.5) * 4,
      vy: 2,
      vz: (Math.random() - 0.5) * 4,
      size: 0.5,
      peak: 1.6,
      endSize: 0.1,
      maxLife: 0.5,
      gravity: 1,
      drag: 0.92,
      color: 0x8593a1
    });
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      const up = (Math.random() - 0.25) * 26;
      const spd = 16 + Math.random() * 26;
      this._allocFire({
        x: pos.x,
        y: pos.y,
        z: pos.z,
        vx: Math.cos(a) * spd,
        vy: up,
        vz: Math.sin(a) * spd,
        vrx: (Math.random() - 0.5) * 14,
        vry: (Math.random() - 0.5) * 14,
        size: 0.72 + Math.random() * 0.48,
        endSize: 0.04,
        maxLife: 0.26 + Math.random() * 0.16,
        gravity: -28,
        drag: 0.96,
        colorShift: true,
        c0: 0xfffbe0,
        c1: tint ?? 0xffb326,
        c2: tint ? 0x0b7285 : 0xe84214
      });
    }
  }

  // Short glowing ember left behind a tracer round (reads as a streak, without neon glare)
  spawnTracerSpark(pos, dir, c0, c1, size = 0.4) {
    this._allocFire({
      x: pos.x - dir.x * 1.5,
      y: pos.y - dir.y * 1.5,
      z: pos.z - dir.z * 1.5,
      vx: dir.x * 8,
      vy: dir.y * 8,
      vz: dir.z * 8,
      size,
      endSize: 0.05,
      maxLife: 0.16,
      gravity: 0,
      drag: 0.9,
      colorShift: true,
      c0,
      c1,
      c2: c1
    });
  }

  // Fiery booster flame + thick curling white-grey smoke ribbon for naval & air rockets
  spawnRocketTrail(pos, dir) {
    this._allocFire({
      x: pos.x - dir.x * 1.1,
      y: pos.y - dir.y * 1.1,
      z: pos.z - dir.z * 1.1,
      vx: -dir.x * 6 + (Math.random() - 0.5) * 3,
      vy: -dir.y * 6 + (Math.random() - 0.5) * 3,
      vz: -dir.z * 6 + (Math.random() - 0.5) * 3,
      vrx: 8,
      vry: 8,
      size: 1.05,
      endSize: 0.12,
      maxLife: 0.22,
      gravity: 0,
      drag: 0.9,
      colorShift: true,
      c0: 0xfff8cc,
      c1: 0xff922b,
      c2: 0xd9380d
    });
    this._allocSolid({
      x: pos.x - dir.x * 2.1 + (Math.random() - 0.5) * 0.45,
      y: pos.y - dir.y * 2.1 + (Math.random() - 0.5) * 0.45,
      z: pos.z - dir.z * 2.1 + (Math.random() - 0.5) * 0.45,
      vx: (Math.random() - 0.5) * 2.5,
      vy: 1.4 + Math.random() * 1.6,
      vz: (Math.random() - 0.5) * 2.5,
      vrx: (Math.random() - 0.5) * 3,
      vry: (Math.random() - 0.5) * 3,
      size: 0.55,
      peak: 1.35 + Math.random() * 0.4,
      endSize: 0.1,
      maxLife: 0.72 + Math.random() * 0.25,
      gravity: 1.1,
      drag: 0.94,
      color: Math.random() > 0.45 ? 0xdbe3eb : 0xb2becb
    });
  }

  // Heavy 37mm shell: hot core spark + curling grey smoke that lingers behind it
  spawnShellTrail(pos, dir) {
    this._allocFire({
      x: pos.x - dir.x * 1.2,
      y: pos.y - dir.y * 1.2,
      z: pos.z - dir.z * 1.2,
      size: 0.5,
      endSize: 0.08,
      maxLife: 0.14,
      gravity: 0,
      drag: 0.9,
      colorShift: true,
      c0: 0xfff0b3,
      c1: 0xff922b,
      c2: 0xc2410c
    });
    this._allocSolid({
      x: pos.x - dir.x * 2.2 + (Math.random() - 0.5) * 0.4,
      y: pos.y - dir.y * 2.2 + (Math.random() - 0.5) * 0.4,
      z: pos.z - dir.z * 2.2 + (Math.random() - 0.5) * 0.4,
      vx: (Math.random() - 0.5) * 1.5,
      vy: 0.8 + Math.random(),
      vz: (Math.random() - 0.5) * 1.5,
      vrx: (Math.random() - 0.5) * 2,
      vry: (Math.random() - 0.5) * 2,
      size: 0.3,
      peak: 0.75 + Math.random() * 0.25,
      endSize: 0.06,
      maxLife: 0.45 + Math.random() * 0.15,
      gravity: 0.6,
      drag: 0.95,
      color: Math.random() > 0.5 ? 0xa3adb8 : 0x8a95a1
    });
  }

  // 37mm HE detonation: punchy fireball, shrapnel, smoke puff (much bigger than a bullet spark)
  spawnShellImpact(pos) {
    this._spawnFlashLight(pos, 6, 0.2);
    this._allocFire({
      x: pos.x,
      y: pos.y,
      z: pos.z,
      vrx: 4,
      vry: 3,
      size: 1.4,
      peak: 2.8,
      endSize: 0.15,
      maxLife: 0.2,
      gravity: 0,
      drag: 0.9,
      colorShift: true,
      c0: 0xffffff,
      c1: 0xffc23d,
      c2: 0xe8501a
    });
    for (let i = 0; i < 7; i++) {
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      const spd = 14 + Math.random() * 22;
      this._allocFire({
        x: pos.x,
        y: pos.y,
        z: pos.z,
        vx: Math.sin(ph) * Math.cos(th) * spd,
        vy: Math.cos(ph) * spd,
        vz: Math.sin(ph) * Math.sin(th) * spd,
        vrx: (Math.random() - 0.5) * 12,
        vry: (Math.random() - 0.5) * 12,
        size: 0.45 + Math.random() * 0.35,
        endSize: 0.05,
        maxLife: 0.26 + Math.random() * 0.14,
        gravity: -22,
        drag: 0.95,
        colorShift: true,
        c0: 0xfff3bf,
        c1: 0xff922b,
        c2: 0xc92a2a
      });
    }
    for (let i = 0; i < 3; i++) {
      this._allocSolid({
        x: pos.x + (Math.random() - 0.5) * 2,
        y: pos.y + (Math.random() - 0.5) * 2,
        z: pos.z + (Math.random() - 0.5) * 2,
        vx: (Math.random() - 0.5) * 6,
        vy: 2 + Math.random() * 3,
        vz: (Math.random() - 0.5) * 6,
        vrx: (Math.random() - 0.5) * 3,
        vry: (Math.random() - 0.5) * 3,
        size: 0.7,
        peak: 1.6 + Math.random() * 0.5,
        endSize: 0.15,
        maxLife: 0.9 + Math.random() * 0.4,
        gravity: 1.5,
        drag: 0.94,
        color: i % 2 === 0 ? 0x5f6b78 : 0x7d8a98
      });
    }
  }

  spawnWaterSplash(pos, count = 8) {
    const big = count >= 6;

    // 1. Vertical water plume column (aqua core + crisp white foam)
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (big ? 5 : 4) + Math.random() * (big ? 16 : 10);
      const lift = (big ? 24 : 13) + Math.random() * (big ? 38 : 16);
      this._allocSolid({
        x: pos.x + (Math.random() - 0.5) * (big ? 4.5 : 2.2),
        y: WORLD.WATER_Y + 0.7,
        z: pos.z + (Math.random() - 0.5) * (big ? 4.5 : 2.2),
        vx: Math.cos(a) * spd,
        vy: lift,
        vz: Math.sin(a) * spd,
        vrx: (Math.random() - 0.5) * 6,
        vry: (Math.random() - 0.5) * 6,
        size: (big ? 1.35 : 0.85) + Math.random() * (big ? 1.15 : 0.65),
        endSize: 0.1,
        maxLife: (big ? 0.85 : 0.48) + Math.random() * 0.35,
        gravity: -54,
        drag: 0.97,
        color: i % 3 === 0 ? 0x67e8f9 : i % 3 === 1 ? 0xd9faff : 0xffffff
      });
    }

    // 1b. Soft white spray mist hanging over the impact
    if (big) {
      for (let i = 0; i < 5; i++) {
        this._allocSolid({
          x: pos.x + (Math.random() - 0.5) * 6,
          y: WORLD.WATER_Y + 3 + Math.random() * 6,
          z: pos.z + (Math.random() - 0.5) * 6,
          vx: (Math.random() - 0.5) * 6,
          vy: 3 + Math.random() * 4,
          vz: (Math.random() - 0.5) * 6,
          vrx: (Math.random() - 0.5) * 2,
          vry: (Math.random() - 0.5) * 2,
          size: 1.2,
          peak: 3.4 + Math.random() * 1.6,
          endSize: 0.2,
          maxLife: 1.1 + Math.random() * 0.5,
          gravity: -2,
          drag: 0.94,
          color: i % 2 === 0 ? 0xffffff : 0xe3f8ff
        });
      }
    }

    // 2. Expanding surface ripple foam ring on larger splashes (bullets / wreckage / crashes)
    const ringCount = big ? 14 : 6;
    const ringSpd = big ? 30 : 16;
    for (let i = 0; i < ringCount; i++) {
      const a = (i / ringCount) * Math.PI * 2 + Math.random() * 0.2;
      this._allocSolid({
        x: pos.x + Math.cos(a) * 1.5,
        y: WORLD.WATER_Y + 0.45,
        z: pos.z + Math.sin(a) * 1.5,
        vx: Math.cos(a) * ringSpd,
        vy: 0.4,
        vz: Math.sin(a) * ringSpd,
        size: big ? 1.65 : 0.95,
        endSize: 0.08,
        maxLife: big ? 0.85 : 0.45,
        gravity: 0,
        drag: 0.94,
        color: i % 2 === 0 ? 0xffffff : 0xb8f3ff
      });
    }
  }

  spawnCloudWisp(pos, vel, rightVec) {
    // Swirling voxel cloud puffs sliced off as a plane cuts through a cumulus cloud
    for (const side of [-1, 1]) {
      const spread = 2.5 + Math.random() * 4.5;
      this._allocSolid({
        x: pos.x + rightVec.x * side * spread + (Math.random() - 0.5) * 2.5,
        y: pos.y + (Math.random() - 0.5) * 3.0,
        z: pos.z + rightVec.z * side * spread + (Math.random() - 0.5) * 2.5,
        vx: vel.x * 0.22 + rightVec.x * side * (10 + Math.random() * 10),
        vy: vel.y * 0.22 + (Math.random() - 0.5) * 6,
        vz: vel.z * 0.22 + rightVec.z * side * (10 + Math.random() * 10),
        vrx: (Math.random() - 0.5) * 4,
        vry: (Math.random() - 0.5) * 4,
        size: 1.45 + Math.random() * 1.15,
        endSize: 0.08,
        maxLife: 0.62 + Math.random() * 0.3,
        gravity: 0.8,
        drag: 0.93,
        color: Math.random() > 0.35 ? 0xffffff : 0xdff4ff
      });
    }
  }

  // Flat white sea foam: ship wakes, bow spray, torpedo tracks, depth-charge boils
  spawnFoam(pos, size = 1, dir = null) {
    const n = size > 2 ? 6 : 2;
    for (let i = 0; i < n; i++) {
      const spread = size * 1.2;
      this._allocFoam({
        x: pos.x + (Math.random() - 0.5) * spread,
        y: WORLD.WATER_Y + 0.25,
        z: pos.z + (Math.random() - 0.5) * spread,
        vx: dir ? -dir.x * 2 + (Math.random() - 0.5) * 2.5 : (Math.random() - 0.5) * 6,
        vy: size > 2 ? Math.random() * 3 : 0.4,
        vz: dir ? -dir.z * 2 + (Math.random() - 0.5) * 2.5 : (Math.random() - 0.5) * 6,
        vry: (Math.random() - 0.5) * 1.2,
        size: size * (0.3 + Math.random() * 0.2),
        peak: size * (0.55 + Math.random() * 0.3),
        endSize: 0.05,
        maxLife: 0.9 + Math.random() * 0.7,
        gravity: size > 2 ? -6 : 0,
        drag: 0.95,
        color: Math.random() > 0.3 ? 0xffffff : 0xd3f9ff
      });
    }
  }

  spawnWaterWake(pos, rightVec, forwardVec, intensity = 1) {
    // Low-altitude twin foam wake & spray kicked up by aircraft skimming over the sea!
    for (const side of [-1, 1]) {
      const offset = 3.2 + Math.random() * 2.5;
      this._allocFoam({
        x: pos.x + rightVec.x * side * offset,
        y: WORLD.WATER_Y + 0.55,
        z: pos.z + rightVec.z * side * offset,
        vx: rightVec.x * side * (14 * intensity) - forwardVec.x * 6,
        vy: 6 + Math.random() * 11 * intensity,
        vz: rightVec.z * side * (14 * intensity) - forwardVec.z * 6,
        size: 1.05 + intensity * 0.75,
        endSize: 0.08,
        maxLife: 0.62 + Math.random() * 0.25,
        gravity: -26,
        drag: 0.94,
        color: Math.random() > 0.35 ? 0xffffff : 0xa5f3fc
      });
    }
  }

  spawnMuzzleFlash(pos, vel, style = 'default') {
    // Night: gunfire near the camera flickers a short warm light on the plane / ship and around it
    if (this.nightMode && this._camPos && this.muzzleCooldown <= 0) {
      const dx = pos.x - this._camPos.x;
      const dy = pos.y - this._camPos.y;
      const dz = pos.z - this._camPos.z;
      if (dx * dx + dy * dy + dz * dz < 420 * 420) {
        const slot = this.flashLights[MAX_FLASH_LIGHTS + (this.muzzleCursor++ % MUZZLE_LIGHTS)];
        const big = style === 'naval';
        slot.light.position.set(pos.x, pos.y, pos.z);
        slot.light.intensity = big ? 40 : 14;
        slot.peakIntensity = slot.light.intensity;
        slot.life = 0;
        slot.maxLife = big ? 0.22 : 0.07;
        this.muzzleCooldown = 0.035;
      }
    }
    if (style === 'naval') {
      // Dramatic naval cannon / rocket launch blast: white-gold flash + billowing smoke + hot sparks
      this._allocFire({
        x: pos.x,
        y: pos.y,
        z: pos.z,
        vx: vel.x * 0.4,
        vy: vel.y * 0.4 + 1.5,
        vz: vel.z * 0.4,
        vrx: 5,
        vry: 5,
        size: 2.35,
        endSize: 0.35,
        maxLife: 0.11,
        gravity: 0,
        drag: 0.92,
        colorShift: true,
        c0: 0xffffff,
        c1: 0xffd43b,
        c2: 0xe8590c
      });
      for (let i = 0; i < 3; i++) {
        this._allocSolid({
          x: pos.x + (Math.random() - 0.5) * 1.4,
          y: pos.y + (Math.random() - 0.5) * 1.0,
          z: pos.z + (Math.random() - 0.5) * 1.4,
          vx: vel.x * 0.5 + (Math.random() - 0.5) * 8,
          vy: 2.5 + Math.random() * 4.5,
          vz: vel.z * 0.5 + (Math.random() - 0.5) * 8,
          vrx: (Math.random() - 0.5) * 3,
          vry: (Math.random() - 0.5) * 3,
          size: 0.85,
          peak: 2.1 + Math.random() * 0.6,
          endSize: 0.14,
          maxLife: 0.6 + Math.random() * 0.22,
          gravity: 1.4,
          drag: 0.93,
          color: i === 0 ? 0xd9e1e8 : 0x9aa6b2
        });
      }
      for (let i = 0; i < 4; i++) {
        this._allocFire({
          x: pos.x,
          y: pos.y,
          z: pos.z,
          vx: vel.x * 0.5 + (Math.random() - 0.5) * 26,
          vy: 4 + Math.random() * 14,
          vz: vel.z * 0.5 + (Math.random() - 0.5) * 26,
          size: 0.55 + Math.random() * 0.35,
          endSize: 0.06,
          maxLife: 0.22 + Math.random() * 0.12,
          gravity: -22,
          drag: 0.95,
          colorShift: true,
          c0: 0xfff3bf,
          c1: 0xff922b,
          c2: 0xd9380d
        });
      }
      return;
    }
    if (style === 'artillado') {
      // Big cannon blast: fat flash + a puff of propellant smoke
      this._allocFire({
        x: pos.x,
        y: pos.y,
        z: pos.z,
        vx: vel.x * 0.6,
        vy: vel.y * 0.6,
        vz: vel.z * 0.6,
        vrx: 6,
        size: 1.7,
        endSize: 0.25,
        maxLife: 0.075,
        gravity: 0,
        drag: 0.95,
        colorShift: true,
        c0: 0xffffff,
        c1: 0xffd43b,
        c2: 0xff6b1a
      });
      this._allocSolid({
        x: pos.x,
        y: pos.y,
        z: pos.z,
        vx: vel.x * 0.75,
        vy: vel.y * 0.75 + 1,
        vz: vel.z * 0.75,
        size: 0.45,
        peak: 1.15,
        endSize: 0.08,
        maxLife: 0.4,
        gravity: 0.5,
        drag: 0.93,
        color: 0xb0b8c1
      });
      return;
    }
    if (style === 'enjambre') {
      this._allocFire({
        x: pos.x,
        y: pos.y,
        z: pos.z,
        vx: vel.x * 0.55,
        vy: vel.y * 0.55,
        vz: vel.z * 0.55,
        size: 1.35,
        endSize: 0.2,
        maxLife: 0.07,
        gravity: 0,
        drag: 0.95,
        colorShift: true,
        c0: 0xffffff,
        c1: 0xd8f5a2,
        c2: 0x82c91e
      });
      return;
    }
    this._allocFire({
      x: pos.x,
      y: pos.y,
      z: pos.z,
      vx: vel.x * 0.55,
      vy: vel.y * 0.55,
      vz: vel.z * 0.55,
      size: 1.25,
      endSize: 0.2,
      maxLife: 0.06,
      gravity: 0,
      drag: 0.95,
      colorShift: true,
      c0: 0xffffff,
      c1: 0xffe066,
      c2: 0xff8c1a
    });
  }

  spawnExplosion(pos, debrisColors = [0xf03e3e, 0xffffff, 0x5d6a78], scale = 1, baseVel = null) {
    const bvx = baseVel ? baseVel.x * 0.28 : 0;
    const bvy = baseVel ? baseVel.y * 0.28 : 0;
    const bvz = baseVel ? baseVel.z * 0.28 : 0;

    // Dynamic fiery flash light illuminating surroundings
    this._spawnFlashLight(pos, 30 * scale, 0.56);

    // 1. Instant blazing core flash voxel
    this._allocFire({
      x: pos.x,
      y: pos.y,
      z: pos.z,
      vx: bvx * 0.2,
      vy: bvy * 0.2,
      vz: bvz * 0.2,
      vrx: 3,
      vry: 4,
      size: 7.4 * scale,
      endSize: 0.4,
      maxLife: 0.24,
      gravity: 0,
      drag: 0.9,
      colorShift: true,
      c0: 0xffffff,
      c1: 0xffe44d,
      c2: 0xff7b1a
    });

    // 1b. Crisp expanding voxel shockwave ring
    const ringCount = Math.round(16 * scale);
    const tilt = (Math.random() - 0.5) * 0.65;
    for (let i = 0; i < ringCount; i++) {
      const a = (i / ringCount) * Math.PI * 2;
      const spd = 72 * scale;
      this._allocFire({
        x: pos.x,
        y: pos.y,
        z: pos.z,
        vx: bvx * 0.2 + Math.cos(a) * spd,
        vy: bvy * 0.2 + Math.sin(a) * Math.sin(tilt) * spd,
        vz: bvz * 0.2 + Math.sin(a) * Math.cos(tilt) * spd,
        vrx: 4,
        vry: 4,
        size: 1.45 * scale,
        endSize: 0.06,
        maxLife: 0.26,
        gravity: 0,
        drag: 0.92,
        colorShift: true,
        c0: 0xffffff,
        c1: 0xffe885,
        c2: 0xff922b
      });
    }

    // 2. Blooming fiery voxel fireball (white-hot -> yellow -> vivid orange -> ember red)
    const fireCount = Math.round(36 * scale);
    for (let i = 0; i < fireCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const spd = (10 + Math.random() * 36) * scale;
      this._allocFire({
        x: pos.x + (Math.random() - 0.5) * 3.5 * scale,
        y: pos.y + (Math.random() - 0.5) * 3.5 * scale,
        z: pos.z + (Math.random() - 0.5) * 3.5 * scale,
        vx: bvx * 0.35 + Math.sin(phi) * Math.cos(theta) * spd,
        vy: bvy * 0.35 + Math.cos(phi) * spd + 9,
        vz: bvz * 0.35 + Math.sin(phi) * Math.sin(theta) * spd,
        vrx: (Math.random() - 0.5) * 9,
        vry: (Math.random() - 0.5) * 9,
        vrz: (Math.random() - 0.5) * 9,
        size: (2.3 + Math.random() * 2.4) * scale,
        endSize: 0.1,
        maxLife: 0.8 + Math.random() * 0.6,
        hold: 0.3,
        gravity: 13,
        drag: 0.92,
        colorShift: true,
        c0: i % 3 === 0 ? 0xfffbd1 : 0xffe042,
        c1: 0xff7b1a,
        c2: 0xd9260d
      });
    }

    // 3. Fast glowing fire sparks / embers streaking outward
    const emberCount = Math.round(24 * scale);
    for (let i = 0; i < emberCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const spd = (36 + Math.random() * 62) * scale;
      this._allocFire({
        x: pos.x,
        y: pos.y,
        z: pos.z,
        vx: bvx * 0.4 + Math.sin(phi) * Math.cos(theta) * spd,
        vy: bvy * 0.4 + Math.cos(phi) * spd + 12,
        vz: bvz * 0.4 + Math.sin(phi) * Math.sin(theta) * spd,
        vrx: (Math.random() - 0.5) * 18,
        vry: (Math.random() - 0.5) * 18,
        size: (0.68 + Math.random() * 0.55) * scale,
        endSize: 0.05,
        maxLife: 0.9 + Math.random() * 0.8,
        gravity: -36,
        drag: 0.97,
        colorShift: true,
        c0: 0xfff8b5,
        c1: 0xff9d1c,
        c2: 0xe03212
      });
    }

    // 4. Burning heavy wreckage chunks that trail smoke & flame as they plummet to the sea!
    if (scale >= 0.85) {
      const chunkCount = 4;
      for (let i = 0; i < chunkCount; i++) {
        const a = (i / chunkCount) * Math.PI * 2 + Math.random() * 0.8;
        const spd = (20 + Math.random() * 24) * scale;
        this._allocSolid({
          x: pos.x + (Math.random() - 0.5) * 3,
          y: pos.y + (Math.random() - 0.5) * 2,
          z: pos.z + (Math.random() - 0.5) * 3,
          vx: bvx * 0.75 + Math.cos(a) * spd,
          vy: bvy * 0.5 + 8 + Math.random() * 14,
          vz: bvz * 0.75 + Math.sin(a) * spd,
          vrx: (Math.random() - 0.5) * 10,
          vry: (Math.random() - 0.5) * 10,
          vrz: (Math.random() - 0.5) * 10,
          size: (1.55 + Math.random() * 0.65) * scale,
          endSize: 0.4,
          maxLife: 2.1 + Math.random() * 0.8,
          gravity: -42,
          drag: 0.992,
          splashOnWater: true,
          emitTrail: true,
          color: debrisColors[i % debrisColors.length]
        });
      }
    }

    // 5. Tumbling colored voxel aircraft debris blocks
    const debrisCount = Math.round(22 * scale);
    for (let i = 0; i < debrisCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const spd = (18 + Math.random() * 48) * scale;
      const color = debrisColors[i % debrisColors.length];
      this._allocSolid({
        x: pos.x + (Math.random() - 0.5) * 3,
        y: pos.y + (Math.random() - 0.5) * 2,
        z: pos.z + (Math.random() - 0.5) * 3,
        vx: bvx + Math.sin(phi) * Math.cos(theta) * spd,
        vy: bvy + Math.cos(phi) * spd + 10,
        vz: bvz + Math.sin(phi) * Math.sin(theta) * spd,
        vrx: (Math.random() - 0.5) * 14,
        vry: (Math.random() - 0.5) * 14,
        vrz: (Math.random() - 0.5) * 14,
        size: (0.95 + Math.random() * 1.15) * scale,
        endSize: 0.08,
        maxLife: 1.6 + Math.random() * 1.0,
        hold: 0.45,
        gravity: -48,
        drag: 0.985,
        splashOnWater: true,
        color
      });
    }

    // 6. Rising smoke voxels above the fireball
    const smokeCount = Math.round(14 * scale);
    for (let i = 0; i < smokeCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const spd = (6 + Math.random() * 18) * scale;
      this._allocSolid({
        x: pos.x + (Math.random() - 0.5) * 4 * scale,
        y: pos.y + 1 + Math.random() * 3 * scale,
        z: pos.z + (Math.random() - 0.5) * 4 * scale,
        vx: bvx * 0.25 + Math.cos(theta) * spd,
        vy: 10 + Math.random() * 14,
        vz: bvz * 0.25 + Math.sin(theta) * spd,
        vrx: (Math.random() - 0.5) * 4,
        vry: (Math.random() - 0.5) * 4,
        size: (1.4 + Math.random() * 1.0) * scale,
        peak: (3.6 + Math.random() * 2.2) * scale,
        endSize: 0.2,
        maxLife: 2.2 + Math.random() * 1.2,
        gravity: 7,
        drag: 0.93,
        color: i % 3 === 0 ? 0x46505b : i % 3 === 1 ? 0x58636f : 0x76838f
      });
    }

    // 7. Lingering dark smoke column that drifts up and hangs in the sky for a few seconds
    const columnCount = Math.round(7 * scale);
    for (let i = 0; i < columnCount; i++) {
      this._allocSolid({
        x: pos.x + (Math.random() - 0.5) * 5 * scale,
        y: pos.y + i * 1.6,
        z: pos.z + (Math.random() - 0.5) * 5 * scale,
        vx: bvx * 0.1 + (Math.random() - 0.5) * 3,
        vy: 5 + Math.random() * 5,
        vz: bvz * 0.1 + (Math.random() - 0.5) * 3,
        vrx: (Math.random() - 0.5) * 1.2,
        vry: (Math.random() - 0.5) * 1.2,
        size: 1.6 * scale,
        peak: (4.2 + Math.random() * 2.4) * scale,
        endSize: 0.3,
        maxLife: 4.2 + Math.random() * 1.8,
        gravity: 1.5,
        drag: 0.97,
        color: i % 2 === 0 ? 0x56616d : 0x707c88
      });
    }

    // 8. Brief secondary white-hot pop slightly offset (fuel cell cook-off)
    this._allocFire({
      x: pos.x + (Math.random() - 0.5) * 4 * scale,
      y: pos.y + (Math.random() - 0.5) * 3 * scale,
      z: pos.z + (Math.random() - 0.5) * 4 * scale,
      vx: bvx * 0.3,
      vy: bvy * 0.3 + 4,
      vz: bvz * 0.3,
      vrx: 5,
      vry: 3,
      size: 2.0 * scale,
      peak: 5.2 * scale,
      endSize: 0.2,
      maxLife: 0.42,
      gravity: 0,
      drag: 0.9,
      colorShift: true,
      c0: 0xffffff,
      c1: 0xffc23d,
      c2: 0xe8501a
    });
  }

  spawnRepairBurst(pos) {
    const count = 16;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      this._allocFire({
        x: pos.x + Math.cos(a) * 6,
        y: pos.y + (Math.random() - 0.5) * 2,
        z: pos.z + Math.sin(a) * 6,
        vx: Math.cos(a) * 24,
        vy: 8 + Math.random() * 6,
        vz: Math.sin(a) * 24,
        vrx: 4,
        vry: 4,
        size: 1.0,
        endSize: 0.05,
        maxLife: 0.72,
        gravity: 2,
        drag: 0.94,
        color: i % 2 === 0 ? 0x38d9a9 : PALETTE.white
      });
    }
  }

  spawnEmpWave(pos, maxRadius = 170, color = 0x38d9a9) {
    const slot = this.empWaves[this.empWaveCursor];
    this.empWaveCursor = (this.empWaveCursor + 1) % this.empWaves.length;
    slot.active = true;
    slot.life = 0;
    slot.maxLife = 0.68;
    slot.maxRadius = maxRadius;
    slot.group.position.copy(pos);
    slot.group.scale.setScalar(2);
    slot.group.visible = true;
    slot.shellMat.color.setHex(color);
    slot.ringMat.color.setHex(0x8be9fd);
    slot.shellMat.opacity = 0.55;
    slot.ringMat.opacity = 0.82;
    this.spawnEmpSparks(pos, 18);
  }

  spawnEmpSparks(pos, count = 10) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const el = (Math.random() - 0.5) * Math.PI;
      const spd = 22 + Math.random() * 44;
      this._allocFire({
        x: pos.x,
        y: pos.y,
        z: pos.z,
        vx: Math.cos(a) * Math.cos(el) * spd,
        vy: Math.sin(el) * spd,
        vz: Math.sin(a) * Math.cos(el) * spd,
        vrx: 10,
        vry: 10,
        size: 0.72 + Math.random() * 0.45,
        endSize: 0.05,
        maxLife: 0.42 + Math.random() * 0.2,
        gravity: 0,
        drag: 0.92,
        colorShift: true,
        c0: 0xffffff,
        c1: 0x66e3ff,
        c2: 0x20c997
      });
    }
  }

  spawnFlakBurst(pos) {
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * Math.PI * 2;
      const el = (Math.random() - 0.5) * Math.PI;
      const spd = 12 + Math.random() * 24;
      this._allocFire({
        x: pos.x,
        y: pos.y,
        z: pos.z,
        vx: Math.cos(a) * Math.cos(el) * spd,
        vy: Math.sin(el) * spd,
        vz: Math.sin(a) * Math.cos(el) * spd,
        size: 1.05 + Math.random() * 0.55,
        endSize: 0.1,
        maxLife: 0.24 + Math.random() * 0.12,
        gravity: -4,
        drag: 0.9,
        colorShift: true,
        c0: 0xfff3bf,
        c1: 0xffa94d,
        c2: 0xd9480f
      });
    }
    for (let i = 0; i < 4; i++) {
      this._allocSolid({
        x: pos.x + (Math.random() - 0.5) * 2.5,
        y: pos.y + (Math.random() - 0.5) * 2.5,
        z: pos.z + (Math.random() - 0.5) * 2.5,
        vx: (Math.random() - 0.5) * 10,
        vy: 3 + Math.random() * 6,
        vz: (Math.random() - 0.5) * 10,
        size: 1.4,
        endSize: 0.15,
        maxLife: 0.45,
        gravity: 1,
        drag: 0.94,
        color: 0x495057
      });
    }
  }

  spawnRailgunBeam(start, end, color = 0x66e3ff, isCrit = false) {
    const slot = this.beams[this.beamCursor];
    this.beamCursor = (this.beamCursor + 1) % this.beams.length;
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = Math.max(1, dir.length());
    const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);

    slot.active = true;
    slot.life = 0;
    slot.maxLife = isCrit ? 0.36 : 0.24;
    slot.thickness = isCrit ? 1.55 : 0.85;
    slot.length = len;
    slot.mat.color.setHex(isCrit ? 0xfff3bf : color);
    slot.mat.opacity = 0.96;
    slot.mesh.position.copy(mid);
    slot.mesh.lookAt(end);
    slot.mesh.scale.set(slot.thickness, slot.thickness, len);
    slot.mesh.visible = true;

    this.spawnEmpSparks(end, isCrit ? 16 : 9);
    if (isCrit) {
      this._spawnFlashLight(end, 26, 0.32);
    }
  }

  spawnLightningArc(start, end, color = 0x74c0fc) {
    const slot = this.lightningArcs[this.lightningCursor];
    this.lightningCursor = (this.lightningCursor + 1) % this.lightningArcs.length;

    const posAttr = slot.geo.attributes.position;
    const arr = posAttr.array;
    const n = slot.segments;
    const dist = start.distanceTo(end);
    const jitter = Math.min(18, Math.max(3.5, dist * 0.08));

    for (let i = 0; i <= n; i++) {
      const t = i / n;
      let x = start.x + (end.x - start.x) * t;
      let y = start.y + (end.y - start.y) * t;
      let z = start.z + (end.z - start.z) * t;
      if (i > 0 && i < n) {
        x += (Math.random() - 0.5) * jitter * 2;
        y += (Math.random() - 0.5) * jitter * 2;
        z += (Math.random() - 0.5) * jitter * 2;
      }
      arr[i * 3] = x;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = z;
    }
    posAttr.needsUpdate = true;

    slot.active = true;
    slot.life = 0;
    slot.maxLife = 0.28;
    slot.mat.color.setHex(color);
    slot.mat.opacity = 1.0;
    slot.line.visible = true;

    this.spawnEmpSparks(end, 10);
  }

  _updatePool(dt, arr, mesh, count) {
    const dummy = this._dummy;
    let matrixDirty = false;
    let colorDirty = false;

    for (let i = 0; i < count; i++) {
      const p = arr[i];
      if (!p.active) continue;
      matrixDirty = true;

      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        dummy.position.set(0, -999, 0);
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        continue;
      }

      const dragFactor = Math.pow(p.drag, dt * 60);
      p.vx *= dragFactor;
      p.vy = p.vy * dragFactor + p.gravity * dt;
      p.vz *= dragFactor;

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      if (p.emitTrail && p.y > WORLD.WATER_Y + 1) {
        p.trailTimer += dt;
        if (p.trailTimer >= 0.055) {
          p.trailTimer = 0;
          this.spawnSmoke({ x: p.x, y: p.y, z: p.z }, p.life < p.maxLife * 0.65);
        }
      }

      if (p.splashOnWater && p.y <= WORLD.WATER_Y + 0.3) {
        p.splashOnWater = false;
        p.emitTrail = false;
        p.y = WORLD.WATER_Y + 0.3;
        p.vy = Math.abs(p.vy) * 0.25;
        p.vx *= 0.4;
        p.vz *= 0.4;
        this.spawnWaterSplash({ x: p.x, z: p.z }, p.size > 1.2 ? 7 : 2);
      }

      p.rx += p.vrx * dt;
      p.ry += p.vry * dt;
      p.rz += p.vrz * dt;

      const t = p.life / p.maxLife;
      let s;
      if (p.peak > 0) {
        // Billow: swell quickly to peak, then slowly dissipate
        if (t < 0.22) {
          const k = t / 0.22;
          s = p.size + (p.peak - p.size) * (1 - (1 - k) * (1 - k));
        } else {
          const k = (t - 0.22) / 0.78;
          s = p.peak + (p.endSize - p.peak) * k * k;
        }
      } else if (p.hold > 0) {
        const k = t <= p.hold ? 0 : (t - p.hold) / (1 - p.hold);
        s = p.size + (p.endSize - p.size) * k * k;
      } else {
        s = p.size + (p.endSize - p.size) * t * t;
      }

      // Near-camera fade: opaque smoke/debris cubes that end up right on the lens used to cover
      // the screen as a flickering dark square. Shrink them away as the camera gets close.
      const cam = this._camPos;
      if (cam) {
        const cdx = p.x - cam.x;
        const cdy = p.y - cam.y;
        const cdz = p.z - cam.z;
        const near = s * 1.6 + 3;
        const dSq = cdx * cdx + cdy * cdy + cdz * cdz;
        if (dSq < near * near * 4) {
          const k = Math.max(0, (Math.sqrt(dSq) - near) / near);
          s *= Math.min(1, k);
        }
      }

      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rx, p.ry, p.rz);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      if (p.colorShift) {
        if (t < 0.45) {
          _cStart.setHex(p.c0);
          _cMid.setHex(p.c1);
          _cLerp.copy(_cStart).lerp(_cMid, t / 0.45);
        } else {
          _cMid.setHex(p.c1);
          _cEnd.setHex(p.c2);
          _cLerp.copy(_cMid).lerp(_cEnd, (t - 0.45) / 0.55);
        }
        mesh.setColorAt(i, _cLerp);
        colorDirty = true;
      }
    }

    if (matrixDirty) mesh.instanceMatrix.needsUpdate = true;
    if (colorDirty && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  update(dt, camPos = null) {
    this._camPos = camPos;
    this.muzzleCooldown = Math.max(0, this.muzzleCooldown - dt);
    this._updatePool(dt, this.solidParticles, this.solidMesh, MAX_SOLID);
    this._updatePool(dt, this.fireParticles, this.fireMesh, MAX_FIRE);
    this._updatePool(dt, this.foamParticles, this.foamMesh, MAX_FOAM);

    for (const slot of this.flashLights) {
      if (slot.peakIntensity <= 0) continue;
      slot.life += dt;
      if (slot.life >= slot.maxLife) {
        slot.peakIntensity = 0;
        slot.light.intensity = 0;
      } else {
        const k = 1 - slot.life / slot.maxLife;
        slot.light.intensity = slot.peakIntensity * k * k;
      }
    }

    for (const w of this.empWaves) {
      if (!w.active) continue;
      w.life += dt;
      if (w.life >= w.maxLife) {
        w.active = false;
        w.group.visible = false;
        continue;
      }
      const t = w.life / w.maxLife;
      const eased = 1 - Math.pow(1 - t, 3);
      const radius = 3 + eased * w.maxRadius;
      w.group.scale.setScalar(radius);
      w.group.rotation.y += dt * 1.4;
      const fade = Math.pow(1 - t, 1.5);
      w.shellMat.opacity = 0.42 * fade;
      w.ringMat.opacity = 0.8 * fade;
    }

    for (const b of this.beams) {
      if (!b.active) continue;
      b.life += dt;
      if (b.life >= b.maxLife) {
        b.active = false;
        b.mesh.visible = false;
        continue;
      }
      const k = 1 - b.life / b.maxLife;
      const th = Math.max(0.08, b.thickness * k);
      b.mesh.scale.set(th, th, b.length);
      b.mat.opacity = k * k;
    }

    for (const a of this.lightningArcs) {
      if (!a.active) continue;
      a.life += dt;
      if (a.life >= a.maxLife) {
        a.active = false;
        a.line.visible = false;
        continue;
      }
      const k = 1 - a.life / a.maxLife;
      a.mat.opacity = k;
    }
  }

  clear() {
    const dummy = this._dummy;
    for (const [arr, mesh, count] of [
      [this.solidParticles, this.solidMesh, MAX_SOLID],
      [this.fireParticles, this.fireMesh, MAX_FIRE],
      [this.foamParticles, this.foamMesh, MAX_FOAM]
    ]) {
      for (let i = 0; i < count; i++) {
        arr[i].active = false;
        dummy.position.set(0, -999, 0);
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
    for (const slot of this.flashLights) {
      slot.peakIntensity = 0;
      slot.light.intensity = 0;
    }
    for (const w of this.empWaves) {
      w.active = false;
      w.group.visible = false;
    }
    for (const b of this.beams) {
      b.active = false;
      b.mesh.visible = false;
    }
    for (const a of this.lightningArcs) {
      a.active = false;
      a.line.visible = false;
    }
  }
}
