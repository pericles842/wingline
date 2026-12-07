import * as THREE from 'three';
import { TEAM_META, WORLD } from './constants.js';

const MAX_PROJECTILES = 900;

const _tmpVec = new THREE.Vector3();
const _segDir = new THREE.Vector3();
const _toTarget = new THREE.Vector3();
const _desiredDir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _lookMat = new THREE.Matrix4();
const _origin = new THREE.Vector3(0, 0, 0);

function pointSegmentDistSq(px, py, pz, ax, ay, az, bx, by, bz) {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const apx = px - ax;
  const apy = py - ay;
  const apz = pz - az;
  const abLenSq = abx * abx + aby * aby + abz * abz;
  let t = abLenSq > 1e-6 ? (apx * abx + apy * aby + apz * abz) / abLenSq : 0;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const cx = ax + abx * t - px;
  const cy = ay + aby * t - py;
  const cz = az + abz * t - pz;
  return cx * cx + cy * cy + cz * cz;
}

export class WeaponSystem {
  constructor(scene, effects) {
    this.scene = scene;
    this.effects = effects;

    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX_PROJECTILES);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;

    this.projectiles = [];
    this.cursor = 0;
    this._dummy = new THREE.Object3D();
    this._color = new THREE.Color();

    for (let i = 0; i < MAX_PROJECTILES; i++) {
      this.projectiles.push({
        active: false,
        kind: 'bullet', // 'bullet' | 'missile' | 'rocket'
        owner: null,
        team: 0,
        target: null,
        pos: new THREE.Vector3(),
        prevPos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        dir: new THREE.Vector3(0, 0, -1),
        speed: 350,
        damage: 12,
        splashRadius: 0,
        noProxDetonate: false,
        shipDamageMult: 1,
        airDamageMult: 1,
        fromDrone: false,
        turretDamageMult: 1,
        markDuration: 0,
        designatesTarget: false,
        turnRate: 0,
        life: 0,
        maxLife: 1.4,
        smokeTimer: 0,
        scale: [0.3, 0.3, 3.2]
      });
      this._dummy.position.set(0, -999, 0);
      this._dummy.scale.set(0, 0, 0);
      this._dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this._dummy.matrix);
      this.mesh.setColorAt(i, this._color.setHex(0xffffff));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;

    scene.add(this.mesh);

    // 2. Pooled 3D Autonomous Mini-Drones (Enjambre class)
    this.drones = [];
    this.droneCursor = 0;
    const dBodyGeo = new THREE.BoxGeometry(0.95, 0.45, 2.1);
    const dWingGeo = new THREE.BoxGeometry(2.7, 0.16, 0.85);
    const dCoreGeo = new THREE.BoxGeometry(0.5, 0.3, 0.6);
    for (let i = 0; i < 42; i++) {
      const group = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0x228be6,
        roughness: 0.35,
        emissive: 0x0b3b5c,
        emissiveIntensity: 0.4
      });
      const coreMat = new THREE.MeshBasicMaterial({ color: 0x66e3ff, toneMapped: false });
      const body = new THREE.Mesh(dBodyGeo, bodyMat);
      const wing = new THREE.Mesh(dWingGeo, bodyMat);
      const core = new THREE.Mesh(dCoreGeo, coreMat);
      core.position.set(0, 0.24, 0.25);
      group.add(body, wing, core);
      group.visible = false;
      scene.add(group);
      this.drones.push({
        active: false,
        owner: null,
        team: 0,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        dir: new THREE.Vector3(0, 0, -1),
        life: 0,
        maxLife: 14,
        fireCooldown: 0,
        orbitPhase: (i % 3) * ((Math.PI * 2) / 3),
        speed: 112,
        fireRate: 3.4,
        damage: 6.5,
        range: 340,
        captureWeight: 0.65,
        trailTimer: 0,
        group,
        bodyMat,
        coreMat
      });
    }

    // 3. Pooled 3D Proximity Aerial Mines (Vulcano class)
    this.mines = [];
    this.mineCursor = 0;
    const mCoreGeo = new THREE.OctahedronGeometry(2.4, 0);
    const mRingGeo = new THREE.RingGeometry(6.8, 7.6, 20);
    mRingGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 42; i++) {
      const group = new THREE.Group();
      const coreMat = new THREE.MeshStandardMaterial({
        color: 0xff6b35,
        emissive: 0xff4500,
        emissiveIntensity: 0.75,
        roughness: 0.3
      });
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffa94d,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.42,
        toneMapped: false
      });
      const core = new THREE.Mesh(mCoreGeo, coreMat);
      const ring = new THREE.Mesh(mRingGeo, ringMat);
      group.add(core, ring);
      group.visible = false;
      scene.add(group);
      this.mines.push({
        active: false,
        owner: null,
        team: 0,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 18,
        armTime: 0.6,
        triggerRadius: 28,
        splashRadius: 52,
        damage: 58,
        group,
        core,
        coreMat,
        ringMat
      });
    }
  }

  _alloc(opts) {
    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_PROJECTILES;
    const p = this.projectiles[idx];
    p.active = true;
    p.style = opts.style || 'default'; // visual-only: 'mg' | 'designator' | 'cannon'
    p.trailTimer = 0;
    p.kind = opts.kind || 'bullet';
    p.owner = opts.owner;
    p.team = opts.owner.team;
    p.target = opts.target || null;
    p.pos.copy(opts.pos);
    p.prevPos.copy(opts.pos);
    p.dir.copy(opts.dir).normalize();
    p.speed = opts.speed;
    p.damage = opts.damage;
    p.splashRadius = opts.splashRadius || 0;
    p.noProxDetonate = !!opts.noProxDetonate;
    p.shipDamageMult = opts.shipDamageMult || 1;
    p.airDamageMult = opts.airDamageMult || 1;
    p.fromDrone = !!opts.fromDrone;
    p.turretDamageMult = opts.turretDamageMult || 1;
    p.markDuration = opts.markDuration || 0;
    p.designatesTarget = !!opts.designatesTarget;
    p.turnRate = opts.turnRate || 0;
    p.life = 0;
    p.maxLife = opts.range / opts.speed;
    p.smokeTimer = 0;
    p.scale = opts.scale || [0.3, 0.3, 3.2];

    this._color.setHex(opts.color ?? TEAM_META[p.team].tracer);
    this.mesh.setColorAt(idx, this._color);
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    return p;
  }

  _bulletTrail(p, dt) {
    p.trailTimer += dt;
    if (p.style === 'cannon') {
      const interval = p.splashRadius >= 7 ? 0.026 : 0.04;
      if (p.trailTimer >= interval) {
        p.trailTimer = 0;
        this.effects.spawnShellTrail(p.pos, p.dir);
      }
    } else if (p.style === 'designator') {
      if (p.trailTimer >= 0.022) {
        p.trailTimer = 0;
        this.effects.spawnTracerSpark(p.pos, p.dir, 0xe9fac8, 0x94d82d, 0.75);
      }
    } else if (p.trailTimer >= 0.03) {
      p.trailTimer = 0;
      this.effects.spawnTracerSpark(p.pos, p.dir, 0xffe8a3, 0xff922b, 0.38);
    }
  }

  spawnAABullet(teamId, pos, dir, opts = {}) {
    const spread = opts.spread ?? 0.042;
    const d = dir.clone();
    d.x += (Math.random() - 0.5) * spread;
    d.y += (Math.random() - 0.5) * spread;
    d.z += (Math.random() - 0.5) * spread;
    d.normalize();

    const aaOwner = {
      isPlayer: false,
      isTurret: true,
      team: teamId,
      callsign: opts.label || (teamId === 1 ? 'AA AZUL' : 'AA ROJO'),
      position: pos.clone(),
      kills: 0,
      def: { name: 'Antiaérea' }
    };

    this._alloc({
      kind: 'bullet',
      owner: aaOwner,
      pos,
      dir: d,
      speed: opts.speed ?? 520,
      damage: opts.damage ?? 18,
      range: 420,
      scale: [0.45, 0.45, 5.2],
      color: teamId === 1 ? 0x74c0fc : 0xff7b6b
    });
  }

  spawnBullet(owner, pos, dir, weaponSpec, inheritVel = null) {
    const spread = weaponSpec.spread || 0.01;
    const d = dir.clone();
    d.x += (Math.random() - 0.5) * spread * 2;
    d.y += (Math.random() - 0.5) * spread * 2;
    d.z += (Math.random() - 0.5) * spread * 2;
    d.normalize();
    // Aircraft rounds inherit the shooter's velocity: muzzle velocity + plane velocity, same
    // flight time (range scales with the resulting speed)
    let speed = weaponSpec.speed;
    let range = weaponSpec.range;
    if (inheritVel) {
      d.multiplyScalar(weaponSpec.speed).add(inheritVel);
      speed = d.length();
      d.divideScalar(speed);
      range = weaponSpec.range * (speed / weaponSpec.speed);
    }

    this._alloc({
      kind: 'bullet',
      owner,
      pos,
      dir: d,
      speed,
      damage: weaponSpec.damage,
      splashRadius: weaponSpec.splashRadius || 0,
      noProxDetonate: !!weaponSpec.noProxDetonate,
      shipDamageMult: weaponSpec.shipDamageMult || 1,
      airDamageMult: weaponSpec.airDamageMult || 1,
      turretDamageMult: weaponSpec.turretDamageMult || 1,
      markDuration: weaponSpec.markDuration || 0,
      designatesTarget: !!weaponSpec.designatesTarget,
      range,
      scale: weaponSpec.boltSize,
      style: weaponSpec.splashRadius > 0 ? 'cannon' : weaponSpec.designatesTarget ? 'designator' : 'mg',
      color:
        weaponSpec.designatesTarget
          ? 0xc0eb75
          : weaponSpec.kind === 'minigun'
            ? 0xffa94d
            : weaponSpec.markDuration > 0
              ? 0x66e3ff
              : owner.isPlayer
                ? 0xfff59d
                : TEAM_META[owner.team].tracer
    });
  }

  spawnShotgunBlast(owner, pos, dir, weaponSpec) {
    const pellets = weaponSpec.pellets || 6;
    const spread = weaponSpec.spread || 0.056;
    // Build orthonormal basis around dir for clean cone spread
    const upRef = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(dir, upRef).normalize();
    const up = new THREE.Vector3().crossVectors(right, dir).normalize();

    for (let i = 0; i < pellets; i++) {
      const ang = (i / pellets) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const rad = (i === 0 ? 0.18 : 0.52 + Math.random() * 0.48) * spread;
      const d = dir
        .clone()
        .addScaledVector(right, Math.cos(ang) * rad)
        .addScaledVector(up, Math.sin(ang) * rad)
        .normalize();

      this._alloc({
        kind: 'bullet',
        owner,
        pos,
        dir: d,
        speed: weaponSpec.speed * (0.94 + Math.random() * 0.12),
        damage: weaponSpec.damage,
        range: weaponSpec.range,
        scale: weaponSpec.boltSize,
        color: owner.isPlayer ? 0xffe066 : TEAM_META[owner.team].accent
      });
    }
  }

  fireRailgun(owner, origin, dir, spec, aircraftList, world, onDamage, onStructureDamage, isCrit = false) {
    const range = spec.range || 740;
    const endPos = origin.clone().addScaledVector(dir, range);
    const dmg = Math.round(spec.damage * (isCrit ? spec.stealthCritMult || 1.6 : 1.0));

    let closestT = range;
    let hitPlane = null;
    let hitBaseTurret = null;

    // 1. Check enemy aircraft along the ray
    for (const target of aircraftList) {
      if (!target.alive || target.team === owner.team) continue;
      _toTarget.copy(target.position).sub(origin);
      const proj = _toTarget.dot(dir);
      if (proj < 0 || proj > closestT) continue;
      const perpSq = _toTarget.lengthSq() - proj * proj;
      const r = target.def.hitRadius + 2.4;
      if (perpSq <= r * r) {
        closestT = proj;
        hitPlane = target;
        hitBaseTurret = null;
      }
    }

    // 2. Check enemy base AA turrets along the ray
    if (world?.bases && onStructureDamage) {
      for (const base of world.bases) {
        if (!base.turretAlive || base.owner === 0 || base.owner === owner.team) continue;
        _toTarget.copy(base.turretWorldPos).sub(origin);
        const proj = _toTarget.dot(dir);
        if (proj < 0 || proj > closestT) continue;
        const perpSq = _toTarget.lengthSq() - proj * proj;
        if (perpSq <= 8.5 * 8.5) {
          closestT = proj;
          hitBaseTurret = base;
          hitPlane = null;
        }
      }
    }

    // 3. Clamp beam to water/terrain if it shoots downward into ground before hitting an enemy
    if (!hitPlane && !hitBaseTurret && dir.y < -0.02) {
      const tWater = (WORLD.WATER_Y - origin.y) / dir.y;
      if (tWater > 0 && tWater < closestT) {
        closestT = tWater;
      }
    }

    endPos.copy(origin).addScaledVector(dir, closestT);
    const beamColor = owner.team === 1 ? 0x66e3ff : 0xff7b7b;
    this.effects.spawnRailgunBeam(origin, endPos, beamColor, isCrit);

    if (hitPlane) {
      onDamage?.(owner, hitPlane, dmg, endPos, false);
      return { hit: true, crit: isCrit, target: hitPlane };
    }
    if (hitBaseTurret) {
      onStructureDamage?.(owner, hitBaseTurret, Math.round(dmg * 1.25), endPos);
      return { hit: true, crit: isCrit, target: hitBaseTurret };
    }
    return { hit: false, crit: isCrit, target: null };
  }

  fireChainLightning(owner, origin, spec, aircraftList, world, onDamage, onStructureDamage) {
    const maxTargets = spec.maxTargets || 3;
    const hitSet = new Set();
    let curOrigin = origin.clone();
    let hits = 0;
    const arcColor = owner.team === 1 ? 0x74c0fc : 0xff8787;

    for (let hop = 0; hop < maxTargets; hop++) {
      const searchR = hop === 0 ? spec.range || 255 : spec.hopRange || 195;
      const searchRSq = searchR * searchR;
      let bestTarget = null;
      let bestType = null;
      let bestDistSq = searchRSq;

      for (const enemy of aircraftList) {
        if (!enemy.alive || enemy.team === owner.team || enemy.stealthTimer > 0) continue;
        if (hitSet.has(enemy)) continue;
        const dSq = enemy.position.distanceToSquared(curOrigin);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestTarget = enemy;
          bestType = 'aircraft';
        }
      }

      if (world?.bases && onStructureDamage) {
        for (const base of world.bases) {
          if (!base.turretAlive || base.owner === 0 || base.owner === owner.team) continue;
          if (hitSet.has(base)) continue;
          const dSq = base.turretWorldPos.distanceToSquared(curOrigin);
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestTarget = base;
            bestType = 'turret';
          }
        }
      }

      if (!bestTarget) break;
      hitSet.add(bestTarget);
      hits++;

      const nextPos = bestType === 'aircraft' ? bestTarget.position : bestTarget.turretWorldPos;
      this.effects.spawnLightningArc(curOrigin, nextPos, arcColor);
      if (bestType === 'aircraft') {
        onDamage?.(owner, bestTarget, spec.damage || 24, nextPos, false);
      } else {
        onStructureDamage?.(owner, bestTarget, Math.round((spec.damage || 24) * 1.4), nextPos);
      }
      curOrigin = nextPos.clone();
    }

    return hits;
  }

  spawnDroneSquad(owner, spec) {
    // Refresh/replace any previous drones belonging to this owner so squads stay tidy
    for (const d of this.drones) {
      if (d.active && d.owner === owner) {
        d.active = false;
        d.group.visible = false;
      }
    }

    const count = spec.count || 3;
    const teamColor = TEAM_META[owner.team].primary;
    const coreColor = owner.team === 1 ? 0x66e3ff : 0xffa8a8;

    for (let i = 0; i < count; i++) {
      const slot = this.drones[this.droneCursor];
      this.droneCursor = (this.droneCursor + 1) % this.drones.length;
      const side = i === 0 ? -1 : i === 1 ? 1 : 0;
      const upOff = i === 2 ? 4.5 : -1.2;

      slot.active = true;
      slot.owner = owner;
      slot.team = owner.team;
      slot.pos
        .copy(owner.position)
        .addScaledVector(owner.right, side * 7.5)
        .addScaledVector(owner.up, upOff)
        .addScaledVector(owner.forward, -2.5);
      slot.dir.copy(owner.forward);
      slot.vel.copy(owner.velocity);
      slot.life = 0;
      slot.maxLife = spec.duration || 14.0;
      slot.fireCooldown = 0.25 + i * 0.14;
      slot.orbitPhase = (i / count) * Math.PI * 2;
      slot.speed = spec.droneSpeed || 112;
      slot.fireRate = spec.droneFireRate || 3.4;
      slot.damage = spec.droneDamage || 6.5;
      slot.range = spec.droneRange || 340;
      slot.captureWeight = spec.droneCaptureWeight || 0.65;
      slot.trailTimer = 0;

      slot.bodyMat.color.setHex(teamColor);
      slot.bodyMat.emissive.setHex(teamColor);
      slot.coreMat.color.setHex(coreColor);
      slot.group.position.copy(slot.pos);
      slot.group.visible = true;
      this.effects.spawnRepairBurst(slot.pos);
    }
  }

  countDronesForOwner(ownerId) {
    let n = 0;
    for (const d of this.drones) {
      if (d.active && d.owner && d.owner.id === ownerId) n++;
    }
    return n;
  }

  spawnMineCluster(owner, origin, forward, right, spec) {
    const count = spec.count || 3;
    const mineColor = owner.team === 1 ? 0xffa94d : 0xff5252;
    const offsets = [
      [0, -1.5, -10],
      [-11, 2.5, -18],
      [11, 2.5, -18]
    ];

    for (let i = 0; i < count; i++) {
      const slot = this.mines[this.mineCursor];
      this.mineCursor = (this.mineCursor + 1) % this.mines.length;
      const [ox, oy, oz] = offsets[i % offsets.length];

      slot.active = true;
      slot.owner = owner;
      slot.team = owner.team;
      slot.pos
        .copy(origin)
        .addScaledVector(right, ox)
        .addScaledVector(forward, oz);
      slot.pos.y = Math.max(WORLD.WATER_Y + 12, slot.pos.y + oy);
      slot.vel.copy(forward).multiplyScalar(8);
      slot.life = 0;
      slot.maxLife = spec.duration || 18.0;
      slot.armTime = 0.6;
      slot.triggerRadius = spec.triggerRadius || 28;
      slot.splashRadius = spec.splashRadius || 52;
      slot.damage = spec.damage || 58;

      slot.coreMat.color.setHex(mineColor);
      slot.coreMat.emissive.setHex(mineColor);
      slot.ringMat.color.setHex(mineColor);
      slot.group.position.copy(slot.pos);
      slot.group.visible = true;
      this.effects.spawnEnginePuff(slot.pos, _origin, true);
    }
  }

  spawnTailGunBullet(owner, pos, dir, spec) {
    const spread = spec.spread || 0.024;
    const d = dir.clone();
    d.x += (Math.random() - 0.5) * spread * 2;
    d.y += (Math.random() - 0.5) * spread * 2;
    d.z += (Math.random() - 0.5) * spread * 2;
    d.normalize();

    this._alloc({
      kind: 'bullet',
      owner,
      pos,
      dir: d,
      speed: spec.speed,
      damage: spec.damage,
      range: spec.range + 45,
      scale: [0.28, 0.28, 3.6],
      color: owner.isPlayer ? 0xffd43b : TEAM_META[owner.team].accent
    });
  }

  disruptMissiles(centerPos, radius, friendlyTeam) {
    const rSq = radius * radius;
    let cleared = 0;
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      const p = this.projectiles[i];
      if (!p.active || p.kind !== 'missile' || p.team === friendlyTeam) continue;
      if (p.pos.distanceToSquared(centerPos) <= rSq) {
        this.effects.spawnEmpSparks(p.pos, 6);
        this._deactivate(i);
        cleared++;
      }
    }
    return cleared;
  }

  spawnMissile(owner, pos, dir, target, spec) {
    this._alloc({
      kind: 'missile',
      owner,
      target,
      pos,
      dir,
      speed: spec.speed,
      damage: spec.damage,
      turnRate: spec.turnRate,
      range: spec.range,
      splashRadius: 9,
      scale: [0.55, 0.55, 2.8],
      color: 0xf4f5f2
    });
  }

  // Free-fall anti-ship bomb: inherits the plane's velocity and drops under gravity
  spawnBomb(owner, pos, vel, spec) {
    const speed = Math.max(1, vel.length());
    const p = this._alloc({
      kind: 'bomb',
      owner,
      pos,
      dir: vel,
      speed,
      damage: spec.damage,
      splashRadius: spec.splashRadius,
      turretDamageMult: 1.4,
      range: speed * 14,
      scale: [0.95, 0.95, 2.0],
      color: 0x3b444d
    });
    p.vel.copy(vel).multiplyScalar(0.92);
    return p;
  }

  spawnRocket(owner, pos, dir, spec) {
    const d = dir.clone();
    d.x += (Math.random() - 0.5) * 0.045;
    d.y += (Math.random() - 0.5) * 0.045;
    d.z += (Math.random() - 0.5) * 0.045;
    d.normalize();

    this._alloc({
      kind: 'rocket',
      owner,
      pos,
      dir: d,
      speed: spec.speed,
      damage: spec.damage,
      splashRadius: spec.splashRadius,
      range: spec.range,
      scale: [0.6, 0.6, 2.5],
      color: 0xf6ad55
    });
  }

  update(dt, aircraftList, world, onDamage, onStructureDamage = null) {
    const dummy = this._dummy;
    let dirty = false;

    for (let i = 0; i < MAX_PROJECTILES; i++) {
      const p = this.projectiles[i];
      if (!p.active) continue;
      dirty = true;

      p.life += dt;
      if (p.life >= p.maxLife) {
        this._deactivate(i);
        continue;
      }

      // Homing guidance for missiles (barrel roll, interceptor dash, stealth cloak, or cloud breaks lock!)
      if (p.kind === 'missile' && p.target && p.target.alive) {
        if (
          p.target.evadeTimer > 0 ||
          p.target.dashTimer > 0 ||
          p.target.stealthTimer > 0 ||
          p.target.cloudDensity > 0.42
        ) {
          p.target = null;
        } else {
          _toTarget.copy(p.target.position).sub(p.pos);
          const dist = _toTarget.length();
          if (dist > 1) {
            _desiredDir.copy(_toTarget).divideScalar(dist);
            // Only track targets roughly in front cone
            if (p.dir.dot(_desiredDir) > 0.25) {
              const maxTurn = Math.min(1, p.turnRate * dt);
              p.dir.lerp(_desiredDir, maxTurn).normalize();
            } else {
              p.target = null;
            }
          }
        }
      }

      p.prevPos.copy(p.pos);
      if (p.kind === 'bomb') {
        p.vel.y -= 34 * dt;
        p.vel.multiplyScalar(1 - 0.08 * dt);
        p.pos.addScaledVector(p.vel, dt);
        p.dir.copy(p.vel).normalize();
      } else {
        p.pos.addScaledVector(p.dir, p.speed * dt);
      }

      // Visual-only weapon trails: heavy smoking shells, streaking MG tracers, designator pulses
      if (p.kind === 'bullet' && p.style !== 'default') {
        this._bulletTrail(p, dt);
      }

      // Smoke & fiery booster ribbons for missiles and rockets
      if (p.kind !== 'bullet' && p.kind !== 'bomb') {
        p.smokeTimer += dt;
        const step = p.kind === 'rocket' ? 0.018 : 0.025;
        if (p.smokeTimer >= step) {
          p.smokeTimer = 0;
          if (p.kind === 'rocket') this.effects.spawnRocketTrail(p.pos, p.dir);
          else this.effects.spawnEnginePuff(p.pos, _origin, false);
        }
      }

      // Check swept collision against enemy aircraft & ships BEFORE water/terrain check
      // (so low shots & drone strafing runs on ship hulls never get eaten by the ocean surface!)
      let hitPlane = null;
      let proxDetonate = false;
      const proxRadius =
        p.kind === 'bullet' && p.splashRadius > 0 && !p.noProxDetonate ? p.splashRadius * 0.68 : 0;
      for (const target of aircraftList) {
        if (!target.alive || target.team === p.team) continue;
        if (target.submerged) continue; // submarines under water are immune to guns
        // Player bullets vs aircraft get +1.6m of forgiveness (Battlefield-style generous air hitboxes):
        // near-misses that visually clip the plane count as hits (AI bullets keep the strict radius)
        const forgive = p.kind === 'bullet' && p.owner?.isPlayer && !target.isShip ? 1.6 : 0;
        const r = target.def.hitRadius + (p.kind === 'bullet' ? 1.15 : 2.2) + forgive;
        const distSq = target.isShip
          ? target.segmentDistSq(p.prevPos, p.pos)
          : pointSegmentDistSq(
              target.position.x,
              target.position.y,
              target.position.z,
              p.prevPos.x,
              p.prevPos.y,
              p.prevPos.z,
              p.pos.x,
              p.pos.y,
              p.pos.z
            );
        if (distSq <= r * r) {
          hitPlane = target;
          break;
        }
        if (proxRadius > 0 && distSq <= (target.def.hitRadius + proxRadius) ** 2) {
          proxDetonate = true;
          break;
        }
      }

      if (hitPlane) {
        if (p.style === 'cannon') {
          this.effects.spawnShellImpact(p.pos);
        } else if (p.style === 'designator') {
          this.effects.spawnHitSparks(p.pos, 0x94d82d);
        } else if (p.kind === 'bullet' && p.splashRadius <= 0) {
          this.effects.spawnHitSparks(p.pos);
        } else if (p.kind === 'bullet') {
          this.effects.spawnFlakBurst(p.pos);
        } else {
          this.effects.spawnExplosion(p.pos, [0xfff3c4, 0xff922b, 0x3c444c], p.kind === 'rocket' ? 0.92 : 0.65);
        }

        if (p.markDuration > 0 && typeof hitPlane.applyMark === 'function') {
          hitPlane.applyMark(p.markDuration);
        }
        if (p.designatesTarget && p.owner && p.owner.alive) {
          p.owner.designatedTarget = hitPlane;
          p.owner.designatedTimer = 7.5;
        }

        const dealt = hitPlane.isShip
          ? Math.round(p.damage * (p.shipDamageMult || 1))
          : p.damage * (p.airDamageMult || 1);
        onDamage(p.owner, hitPlane, dealt, p.pos, p.fromDrone);

        if (p.splashRadius > 0) {
          this._applySplash(p, aircraftList, world, onDamage, onStructureDamage, hitPlane);
        }
        this._deactivate(i);
        continue;
      } else if (proxDetonate) {
        this.effects.spawnFlakBurst(p.pos);
        this._applySplash(p, aircraftList, world, onDamage, onStructureDamage, null);
        this._deactivate(i);
        continue;
      }

      // Check water / terrain impact
      const groundH = world.getGroundHeight(p.pos.x, p.pos.z, 0);
      if (p.pos.y <= groundH) {
        if (p.kind === 'bomb') {
          this.effects.spawnExplosion(p.pos, [0xffffff, 0xf6ad55, 0x3c444c], 1.1);
          if (p.pos.y <= WORLD.WATER_Y + 1) this.effects.spawnWaterSplash(p.pos, 18);
        } else if (p.kind === 'rocket' && p.pos.y <= WORLD.WATER_Y + 1) {
          this.effects.spawnExplosion(p.pos, [0xffffff, 0xff922b, 0x495057], 0.85);
          this.effects.spawnWaterSplash(p.pos, 14);
        } else if (p.pos.y <= WORLD.WATER_Y + 1) {
          const splashN = p.kind === 'bullet' ? (p.style === 'cannon' ? (p.splashRadius >= 7 ? 13 : 7) : 2) : 10;
          this.effects.spawnWaterSplash(p.pos, splashN);
        } else if (p.style === 'cannon') {
          this.effects.spawnShellImpact(p.pos);
        } else if (p.kind !== 'bullet') {
          this.effects.spawnExplosion(p.pos, [0xf6ad55, 0xa8a498, 0x3c444c], p.kind === 'rocket' ? 0.85 : 0.55);
        }
        if (p.splashRadius > 0) {
          this._applySplash(p, aircraftList, world, onDamage, onStructureDamage);
        }
        this._deactivate(i);
        continue;
      }

      // Check swept collision against enemy active Base AA Turrets
      let hitBaseTurret = null;
      if (world.bases && onStructureDamage) {
        for (const base of world.bases) {
          if (!base.turretAlive || base.owner === 0 || base.owner === p.team) continue;
          const tr = p.kind === 'bullet' ? 6.8 : 9.0;
          const dSq = pointSegmentDistSq(
            base.turretWorldPos.x,
            base.turretWorldPos.y,
            base.turretWorldPos.z,
            p.prevPos.x,
            p.prevPos.y,
            p.prevPos.z,
            p.pos.x,
            p.pos.y,
            p.pos.z
          );
          if (dSq <= tr * tr) {
            hitBaseTurret = base;
            break;
          }
        }
      }

      if (hitBaseTurret) {
        if (p.kind === 'bullet' && p.splashRadius <= 0) {
          this.effects.spawnHitSparks(p.pos);
        } else if (p.kind === 'bullet') {
          this.effects.spawnFlakBurst(p.pos);
        } else {
          this.effects.spawnExplosion(p.pos, [0xfff3c4, 0xff922b, 0x3c444c], p.kind === 'rocket' ? 0.92 : 0.65);
        }
        onStructureDamage(p.owner, hitBaseTurret, Math.round(p.damage * p.turretDamageMult), p.pos);
        if (p.splashRadius > 0) {
          this._applySplash(p, aircraftList, world, onDamage, onStructureDamage, null, hitBaseTurret);
        }
        this._deactivate(i);
        continue;
      }

      // Orient elongated voxel along travel direction
      dummy.position.copy(p.pos);
      _segDir.copy(p.pos).add(p.dir);
      _lookMat.lookAt(p.pos, _segDir, _up);
      dummy.quaternion.setFromRotationMatrix(_lookMat);
      dummy.scale.set(p.scale[0], p.scale[1], p.scale[2]);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);
    }

    if (dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }

    this._updateDrones(dt, aircraftList, world);
    this._updateMines(dt, aircraftList, world, onDamage, onStructureDamage);
  }

  _updateDrones(dt, aircraftList, world) {
    const _goal = new THREE.Vector3();
    for (const d of this.drones) {
      if (!d.active) continue;
      d.life += dt;
      if (d.life >= d.maxLife || !d.owner || !d.owner.alive) {
        d.active = false;
        d.group.visible = false;
        this.effects.spawnEmpSparks(d.pos, 5);
        continue;
      }

      if (d.fireCooldown > 0) d.fireCooldown -= dt;
      d.orbitPhase += dt * 2.1;

      // Pick priority target: owner's designated enemy (plane OR ship!) > nearest visible enemy > nearest enemy AA turret
      let targetPos = null;
      let targetVel = _origin;
      let targetIsShip = false;
      const des = d.owner.designatedTarget;
      if (
        des &&
        des.alive &&
        des.stealthTimer <= 0 &&
        !(des.isShip && des.submerged) &&
        !(des.isShip && des.type === 'sub' && des.revealTimer <= 0) &&
        des.position.distanceToSquared(d.pos) <= (d.range * 1.45) ** 2
      ) {
        targetPos = des.position;
        targetVel = des.velocity;
        targetIsShip = !!des.isShip;
      } else {
        let bestSq = d.range * d.range;
        for (const enemy of aircraftList) {
          if (!enemy.alive || enemy.team === d.team || enemy.stealthTimer > 0) continue;
          if (enemy.isShip && (enemy.submerged || (enemy.type === 'sub' && enemy.revealTimer <= 0))) continue;
          const sq = enemy.position.distanceToSquared(d.pos);
          if (sq < bestSq) {
            bestSq = sq;
            targetPos = enemy.position;
            targetVel = enemy.velocity;
            targetIsShip = !!enemy.isShip;
          }
        }
        if (!targetPos && world?.bases) {
          for (const base of world.bases) {
            if (!base.turretAlive || base.owner === 0 || base.owner === d.team) continue;
            const sq = base.turretWorldPos.distanceToSquared(d.pos);
            if (sq < bestSq) {
              bestSq = sq;
              targetPos = base.turretWorldPos;
              targetVel = _origin;
            }
          }
        }
      }

      if (targetPos) {
        // Circle & strafe aggressively around the target
        const orbitR = 36;
        _goal.set(
          targetPos.x + Math.cos(d.orbitPhase) * orbitR,
          Math.max(24, targetPos.y + 10 + Math.sin(d.orbitPhase * 1.3) * 8),
          targetPos.z + Math.sin(d.orbitPhase) * orbitR
        );
      } else {
        // Escort owner smoothly in agile formation
        const escR = 24;
        _goal.set(
          d.owner.position.x + Math.cos(d.orbitPhase) * escR,
          Math.max(20, d.owner.position.y + 5 + Math.sin(d.orbitPhase * 1.5) * 4),
          d.owner.position.z + Math.sin(d.orbitPhase) * escR
        );
      }

      _desiredDir.copy(_goal).sub(d.pos);
      const distGoal = _desiredDir.length();
      if (distGoal > 1) {
        _desiredDir.divideScalar(distGoal);
        d.dir.lerp(_desiredDir, Math.min(1, dt * 5.2)).normalize();
      }
      const flySpeed = targetPos ? d.speed : Math.max(d.speed * 0.92, d.owner.speed * 1.06);
      d.pos.addScaledVector(d.dir, flySpeed * dt);
      d.pos.y = Math.max(WORLD.WATER_Y + 12, d.pos.y);

      d.group.position.copy(d.pos);
      _segDir.copy(d.pos).add(d.dir);
      d.group.lookAt(_segDir);

      d.trailTimer += dt;
      if (d.trailTimer >= 0.085) {
        d.trailTimer = 0;
        this.effects.spawnContrail(d.pos);
      }

      // Fire crisp mini-laser bursts at target when in range (aims at ship hull center + bypasses light MG armor!)
      if (targetPos && d.fireCooldown <= 0) {
        const distT = d.pos.distanceTo(targetPos);
        if (distT <= d.range) {
          d.fireCooldown = 1 / d.fireRate;
          const bSpd = 520;
          const lead = targetPos.clone().addScaledVector(targetVel, (distT / bSpd) * 0.7);
          if (targetIsShip) lead.y += 2.8;
          const fireDir = lead.sub(d.pos).normalize();
          this._alloc({
            kind: 'bullet',
            owner: d.owner,
            pos: d.pos,
            dir: fireDir,
            speed: bSpd,
            damage: targetIsShip ? Math.max(6, d.damage) : d.damage,
            fromDrone: true,
            range: d.range + 40,
            scale: [0.22, 0.22, 3.0],
            color: d.team === 1 ? 0x66e3ff : 0xff8787
          });
        }
      }
    }
  }

  _updateMines(dt, aircraftList, world, onDamage, onStructureDamage) {
    for (const m of this.mines) {
      if (!m.active) continue;
      m.life += dt;
      if (m.life >= m.maxLife) {
        m.active = false;
        m.group.visible = false;
        continue;
      }

      // Slow air drag so mines hover smoothly in place shortly after drop
      m.vel.multiplyScalar(Math.pow(0.92, dt * 60));
      m.pos.addScaledVector(m.vel, dt);
      m.group.position.copy(m.pos);
      m.core.rotation.y += dt * 2.4;
      m.core.rotation.x += dt * 1.4;

      const armed = m.life >= m.armTime;
      const pulse = 0.78 + Math.sin(m.life * (armed ? 10 : 3)) * 0.22;
      m.ringMat.opacity = armed ? 0.45 * pulse : 0.16;
      m.coreMat.emissiveIntensity = armed ? 0.55 + pulse * 0.65 : 0.2;

      if (!armed) continue;

      let triggered = false;
      const trigSq = m.triggerRadius * m.triggerRadius;
      for (const enemy of aircraftList) {
        if (!enemy.alive || enemy.team === m.team || enemy.stealthTimer > 0) continue;
        if (enemy.position.distanceToSquared(m.pos) <= trigSq) {
          triggered = true;
          break;
        }
      }

      if (!triggered && world?.bases) {
        const turSq = (m.triggerRadius + 10) ** 2;
        for (const base of world.bases) {
          if (!base.turretAlive || base.owner === 0 || base.owner === m.team) continue;
          if (base.turretWorldPos.distanceToSquared(m.pos) <= turSq) {
            triggered = true;
            break;
          }
        }
      }

      if (triggered) {
        this.effects.spawnExplosion(m.pos, [0xfff3bf, 0xff922b, 0xe8590c, 0x343a40], 1.35);
        // Apply massive mine splash damage
        const fakeProj = {
          owner: m.owner,
          team: m.team,
          pos: m.pos,
          prevPos: m.pos,
          damage: m.damage,
          splashRadius: m.splashRadius,
          turretDamageMult: 1.5
        };
        this._applySplash(fakeProj, aircraftList, world, onDamage, onStructureDamage, null, null);
        m.active = false;
        m.group.visible = false;
      }
    }
  }

  _applySplash(p, aircraftList, world, onDamage, onStructureDamage, excludePlane = null, excludeBase = null) {
    for (const target of aircraftList) {
      if (!target.alive || target.team === p.team || target === excludePlane) continue;
      // Bombs also shake submarines below, but only ones an Enjambre has spotted
      if (target.submerged && (p.kind !== 'bomb' || target.isCloaked?.())) continue;
      const effR = p.splashRadius + target.def.hitRadius;
      const dSq = target.isShip
        ? target.segmentDistSq(p.prevPos, p.pos)
        : pointSegmentDistSq(
            target.position.x,
            target.position.y,
            target.position.z,
            p.prevPos.x,
            p.prevPos.y,
            p.prevPos.z,
            p.pos.x,
            p.pos.y,
            p.pos.z
          );
      if (dSq <= effR * effR) {
        const dist = Math.max(0, Math.sqrt(dSq) - target.def.hitRadius);
        const falloff = Math.max(0.2, 1 - dist / Math.max(1, p.splashRadius));
        const airMult = target.isShip ? 1 : p.airDamageMult || 1;
        // Minimum splash scales with the shell (rapid light shells must not get a flat 6 per hit)
        const dmg = Math.max(Math.min(6, p.damage * 0.4) * airMult, Math.round(p.damage * airMult * 0.72 * falloff * 10) / 10);
        if (p.kind === 'bomb' && target.isShip && target.type === 'sub') {
          target.forceSurface?.(8.5);
        }
        onDamage(p.owner, target, dmg, p.pos, true);
      }
    }
    if (world.bases && onStructureDamage) {
      const rSq = (p.splashRadius + 5) * (p.splashRadius + 5);
      for (const base of world.bases) {
        if (!base.turretAlive || base.owner === 0 || base.owner === p.team || base === excludeBase) continue;
        const dSq = base.turretWorldPos.distanceToSquared(p.pos);
        if (dSq <= rSq) {
          const falloff = Math.max(0.25, 1 - Math.sqrt(dSq) / (p.splashRadius + 5));
          const dmg = Math.max(Math.min(8, p.damage * p.turretDamageMult * 0.5), Math.round(p.damage * p.turretDamageMult * 0.85 * falloff));
          onStructureDamage(p.owner, base, dmg, p.pos);
        }
      }
    }
  }

  _deactivate(i) {
    const p = this.projectiles[i];
    p.active = false;
    p.target = null;
    this._dummy.position.set(0, -999, 0);
    this._dummy.scale.set(0, 0, 0);
    this._dummy.updateMatrix();
    this.mesh.setMatrixAt(i, this._dummy.matrix);
  }

  clear() {
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      this._deactivate(i);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    for (const d of this.drones) {
      d.active = false;
      d.group.visible = false;
    }
    for (const m of this.mines) {
      m.active = false;
      m.group.visible = false;
    }
  }
}
