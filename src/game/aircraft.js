import * as THREE from 'three';
import { AIRCRAFT_CLASSES } from './classes.js';
import { TEAM, WORLD } from './constants.js';
import { createAircraftMesh } from './voxelBuilder.js';

// Lateral dodge barrel roll (Q/E): crisp ~38u horizontal sidestep + 360 visual roll
const ROLL_ANIM_TIME = 0.58;
const ROLL_JUKE_PEAK = (38 * Math.PI) / (2 * ROLL_ANIM_TIME);
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _loopQuat = new THREE.Quaternion();
const _axisX = new THREE.Vector3(1, 0, 0);
const _flightQuat = new THREE.Quaternion();
const _tmpPos = new THREE.Vector3();
const _tmpDir = new THREE.Vector3();
const _aimComp = new THREE.Vector3();
const _latDir = new THREE.Vector3();

export class Aircraft {
  constructor({ id, callsign, team, classId, isPlayer = false, slotIndex = 0, scene }) {
    this.id = id;
    this.callsign = callsign;
    this.team = team;
    this.isPlayer = isPlayer;
    this.slotIndex = slotIndex;
    this.scene = scene;

    this.classId = classId;
    this.def = AIRCRAFT_CLASSES[classId];

    // Mesh holder
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this._rebuildMesh();

    // Spatial state
    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.forward = new THREE.Vector3(0, 0, -1);
    this.right = new THREE.Vector3(1, 0, 0);
    this.up = new THREE.Vector3(0, 1, 0);
    this.quaternion = new THREE.Quaternion();

    this.yaw = 0;
    this.pitch = 0;
    this.bank = 0;
    this.yawVel = 0;
    this.pitchVel = 0;
    this.speed = this.def.cruiseSpeed;

    // Combat & vitality
    this.alive = false;
    this.hp = this.def.maxHp;
    this.maxHp = this.def.maxHp;
    this.respawnTimer = 0;
    this.hitFlashTimer = 0;
    this.lastAttacker = null;
    this.lastHitTime = 0;
    this.underFireTimer = 0;
    this.hpRegenDelay = 0;
    this.autoRegenActive = false;
    this.damageHistory = new Map();

    // Flight resources & cooldowns
    this.boostEnergy = 1;
    this.boostRegenDelay = 0;
    this.boostExhausted = false;
    this.ordnance = this.def?.ordnance ? this.def.ordnance.count : 0;
    this.ordnanceCooldown = 0;
    this.boosting = false;
    this.dashTimer = 0;
    this.fireCooldown = 0;
    this.muzzleIndex = 0;
    this.loopTimer = 0; // Caza F: 360° vertical loop in progress
    this.loopAngle = 0;
    this.loopDur = 2.1;
    this.loopYaw = 0;
    this.loopPitch = 0;
    this.secondaryCooldown = 0;
    this.rocketQueue = 0;
    this.rocketQueueTimer = 0;
    this.missileQueue = 0;
    this.missileQueueTimer = 0;
    this.missileQueueTarget = null;
    this.shieldTimer = 0;
    this.stealthTimer = 0;
    this.stormBoostTimer = 0;
    this.vulcanoSpin = 0;
    this.designatedTarget = null;
    this.designatedTimer = 0;
    this.empTimer = 0;
    this.empSparkTimer = 0;
    this.markedTimer = 0;
    this.tailGunCooldown = 0;
    this.squadFlowActive = false;
    this.evadeTimer = 0;
    this.rollAnimTimer = 0;
    this.evadeDir = 1;
    this.evadeCooldown = 0;
    this.trailTimer = 0;
    this.wakeTimer = 0;
    this.cloudWispTimer = 0;
    this.cloudDensity = 0;
    this.smokeTimer = 0;
    this.repairFeedbackTimer = 0;
    this.inOwnSupply = false;
    this.inSupplyApproach = false;
    this.inEnemyRestricted = false;
    this.restrictedTimer = 0;
    this.supplyVfxTimer = 0;
    this.landingState = 'AIRBORNE'; // 'AIRBORNE' | 'LANDED' | 'TAKEOFF'
    this.resupplyTimer = 0;
    this.resupplyDuration = 3.2;
    this.resupplyProgress = 0;
    this.takeoffTimer = 0;
    this.landingCooldown = 0;

    // Score stats
    this.kills = 0;
    this.assists = 0;
    this.deaths = 0;
    this.captures = 0;
    this.turretsDestroyed = 0;

    // Per-frame control inputs (-1..1)
    this.controls = {
      yaw: 0, // +1 turns left, -1 turns right
      pitch: 0, // +1 climbs, -1 dives
      roll: 0, // manual roll input
      throttle: 0, // +1 accel, -1 brake, 0 cruise
      boost: false,
      firePrimary: false,
      fireSecondary: false,
      fireOrdnance: false, // right click: missiles / bombs / sonar (limited ammo)
      evade: 0 // -1 left, +1 right
    };

    // AI state bucket (unused for player)
    this.aiState = {
      mode: 'CAPTURE',
      objectiveBase: null,
      target: null,
      decisionTimer: Math.random() * 0.8,
      burstTimer: 0,
      burstOn: true,
      orbitSign: Math.random() > 0.5 ? 1 : -1,
      evadeBias: (Math.random() - 0.5) * 0.4
    };
  }

  _rebuildMesh() {
    if (this.visual?.bodyMat) {
      this.visual.bodyMat.dispose();
    }
    while (this.root.children.length > 0) {
      this.root.remove(this.root.children[0]);
    }
    const built = createAircraftMesh(this.classId, this.team);
    this.visual = built;
    this.root.add(built.group);
  }

  setClass(classId) {
    if (!AIRCRAFT_CLASSES[classId]) return;
    this.classId = classId;
    this.def = AIRCRAFT_CLASSES[classId];
    this.maxHp = this.def.maxHp;
    this._rebuildMesh();
  }

  spawn(world, spawnMode = 'carrier') {
    const sp = world.getSpawnPoint(this.team, this.slotIndex, spawnMode);
    this.position.copy(sp.position);
    this.yaw = sp.yaw;
    this.pitch = 0;
    this.bank = 0;
    this.yawVel = 0;
    this.pitchVel = 0;
    this.speed = this.def.cruiseSpeed;
    this.hp = this.def.maxHp;
    this.maxHp = this.def.maxHp;
    this.alive = true;
    this.respawnTimer = 0;
    this.boostEnergy = 1;
    this.boostRegenDelay = 0;
    this.boostExhausted = false;
    this.hpRegenDelay = 0;
    this.autoRegenActive = false;
    this.damageHistory.clear();
    this.ordnance = this.def?.ordnance ? this.def.ordnance.count : 0;
    this.ordnanceCooldown = 0;
    this.boosting = false;
    this.dashTimer = 0;
    this.loopTimer = 0;
    this.fireCooldown = 0;
    this.secondaryCooldown = 0;
    this.rocketQueue = 0;
    this.rocketQueueTimer = 0;
    this.missileQueue = 0;
    this.missileQueueTimer = 0;
    this.missileQueueTarget = null;
    this.shieldTimer = 0;
    this.stealthTimer = 0;
    this.stormBoostTimer = 0;
    this.vulcanoSpin = 0;
    this.designatedTarget = null;
    this.designatedTimer = 0;
    this.empTimer = 0;
    this.empSparkTimer = 0;
    this.markedTimer = 0;
    this.tailGunCooldown = 0;
    this.squadFlowActive = false;
    this.evadeTimer = 0;
    this.rollAnimTimer = 0;
    this.evadeCooldown = 0;
    this.hitFlashTimer = 0;
    this.lastAttacker = null;
    this.underFireTimer = 0;
    this.inOwnSupply = false;
    this.inSupplyApproach = false;
    this.inEnemyRestricted = false;
    this.restrictedTimer = 0;
    this.landingState = 'AIRBORNE';
    this.resupplyTimer = 0;
    this.resupplyProgress = 0;
    this.takeoffTimer = 0;
    this.landingCooldown = 0;

    this._syncOrientation();
    this.root.visible = true;
    this.visual.bodyMat.emissive.setHex(0x000000);
    this.visual.bodyMat.transparent = false;
    this.visual.bodyMat.opacity = 1.0;
    this.visual.bodyMat.depthWrite = true;
  }

  hideForMenu() {
    this.alive = false;
    this.root.visible = false;
  }

  // Advance the 360° loop: eased angular rate (gentle entry/exit, fast over the top). When it
  // completes, the plane resumes normal flight on the heading it started with.
  _advanceLoop(dt) {
    this.loopTimer = Math.max(0, this.loopTimer - dt);
    const t = 1 - this.loopTimer / this.loopDur;
    const eased = t * t * (3 - 2 * t); // smoothstep 0..1
    this.loopAngle = eased * Math.PI * 2;
    if (this.loopTimer <= 0) {
      this.loopAngle = 0;
      this.yaw = this.loopYaw;
      this.pitch = this.loopPitch;
      this.bank = 0;
      this.yawVel = 0;
      this.pitchVel = 0;
    }
  }

  _syncOrientation() {
    if (this.loopTimer > 0) {
      // Loop: wings-level base attitude, rotated about the plane's own lateral axis
      _euler.set(this.loopPitch, this.loopYaw, 0, 'YXZ');
      _flightQuat.setFromEuler(_euler);
      _loopQuat.setFromAxisAngle(_axisX, this.loopAngle);
      _flightQuat.multiply(_loopQuat);
      this.quaternion.copy(_flightQuat);
      this.forward.set(0, 0, -1).applyQuaternion(_flightQuat).normalize();
      this.right.set(1, 0, 0).applyQuaternion(_flightQuat).normalize();
      this.up.set(0, 1, 0).applyQuaternion(_flightQuat).normalize();
      this.velocity.copy(this.forward).multiplyScalar(this.speed);
      this.root.position.copy(this.position);
      this.root.quaternion.copy(this.quaternion);
      return;
    }
    let visualRoll = this.bank;
    if (this.rollAnimTimer > 0) {
      // Smooth barrel roll: eases in and out instead of spinning at a constant rate
      const t = 1 - this.rollAnimTimer / ROLL_ANIM_TIME;
      const eased = t * t * t * (t * (t * 6 - 15) + 10); // smootherstep
      visualRoll += this.evadeDir * eased * Math.PI * 2;
    }

    _euler.set(this.pitch, this.yaw, visualRoll, 'YXZ');
    this.quaternion.setFromEuler(_euler);

    // Direction basis derived from yaw+pitch (clean flight path decoupled from barrel roll, zero GC allocation)
    _euler.set(this.pitch, this.yaw, this.bank, 'YXZ');
    _flightQuat.setFromEuler(_euler);

    this.forward.set(0, 0, -1).applyQuaternion(_flightQuat).normalize();
    this.right.set(1, 0, 0).applyQuaternion(_flightQuat).normalize();
    this.up.set(0, 1, 0).applyQuaternion(_flightQuat).normalize();
    this.velocity.copy(this.forward).multiplyScalar(this.speed);

    this.root.position.copy(this.position);
    this.root.quaternion.copy(this.quaternion);
  }

  applyMark(duration) {
    if (!this.alive) return;
    this.markedTimer = Math.max(this.markedTimer, duration);
  }

  applyEmp(duration) {
    if (!this.alive) return;
    this.empTimer = Math.max(this.empTimer, duration);
    this.boosting = false;
    this.rocketQueue = 0;
    this.missileQueue = 0;
  }

  takeDamage(amount, attacker, now, respawnDelay = WORLD.RESPAWN_TIME) {
    if (!this.alive) return false;
    let finalAmount = amount;
    if (amount < 9000) {
      if (this.shieldTimer > 0) {
        finalAmount *= this.def.secondary?.shieldDamageMult ?? 0.6;
      }
      if (this.markedTimer > 0) {
        finalAmount *= 1.2;
      }
    }
    this.hp -= finalAmount;
    this.hitFlashTimer = 0.08;
    this.underFireTimer = 2.4;
    this.hpRegenDelay = 4.0;
    this.autoRegenActive = false;
    if (attacker && attacker !== this) {
      this.lastAttacker = attacker;
      this.lastHitTime = now;
      if (attacker.team !== this.team && !attacker.isTurret && amount < 9000 && finalAmount > 0) {
        const key = attacker.isPlayer ? 'player' : attacker;
        const prev = this.damageHistory.get(key);
        this.damageHistory.set(key, {
          attacker,
          isPlayer: !!attacker.isPlayer,
          damage: (prev ? prev.damage : 0) + finalAmount,
          time: now
        });
      }
    }
    if (this.hp <= 0) {
      this.hp = 0;
      this.alive = false;
      this.deaths += 1;
      this.respawnTimer = respawnDelay;
      this.root.visible = false;
      return true; // destroyed
    }
    return false;
  }

  heal(amount) {
    if (!this.alive) return false;
    if (this.hp >= this.maxHp) return false;
    this.hp = Math.min(this.maxHp, this.hp + amount);
    this.repairFeedbackTimer = 0.35;
    return true;
  }

  update(
    dt,
    {
      world,
      weapons,
      effects,
      aircraftList,
      lockedTarget,
      aimPoint,
      onSecondaryUsed,
      onDamage,
      onStructureDamage,
      onEmpHit,
      onCrash,
      onResupplyEvent
    }
  ) {
    if (!this.alive) {
      if (this.respawnTimer > 0) {
        this.respawnTimer = Math.max(0, this.respawnTimer - dt);
      }
      return;
    }

    const def = this.def;
    const ctrl = this.controls;
    const ownSupply = world.getSupplyZone?.(this.team, this.position);
    const perks = world.getTeamPerks?.(this.team) || {
      radar: false,
      repair: false,
      fortress: false,
      arms: false,
      fuel: false
    };

    // Cooldowns (Base D Arms + Base E Fuel perks accelerate secondary recharge!)
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.tailGunCooldown > 0) this.tailGunCooldown = Math.max(0, this.tailGunCooldown - dt);
    if (this.ordnanceCooldown > 0) this.ordnanceCooldown = Math.max(0, this.ordnanceCooldown - dt);
    if (this.secondaryCooldown > 0) {
      const cdRate = 1.0 + (perks.fuel ? 0.25 : 0) + (perks.arms ? 0.2 : 0);
      this.secondaryCooldown = Math.max(0, this.secondaryCooldown - dt * cdRate);
    }
    if (this.evadeCooldown > 0) this.evadeCooldown = Math.max(0, this.evadeCooldown - dt);
    if (this.underFireTimer > 0) this.underFireTimer = Math.max(0, this.underFireTimer - dt);
    if (this.hpRegenDelay > 0) this.hpRegenDelay = Math.max(0, this.hpRegenDelay - dt);
    if (this.repairFeedbackTimer > 0) this.repairFeedbackTimer = Math.max(0, this.repairFeedbackTimer - dt);

    // Free Mode: automatic out-of-combat hull regeneration
    this.autoRegenActive = false;
    if (world.freeMode && this.hp < this.maxHp && this.hpRegenDelay <= 0) {
      this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.12 * dt);
      this.autoRegenActive = true;
      if (this.hp >= this.maxHp - 0.01) {
        this.hp = this.maxHp;
        this.damageHistory.clear();
      }
    }
    if (this.dashTimer > 0) this.dashTimer = Math.max(0, this.dashTimer - dt);
    if (this.shieldTimer > 0) this.shieldTimer = Math.max(0, this.shieldTimer - dt);
    if (this.stealthTimer > 0) this.stealthTimer = Math.max(0, this.stealthTimer - dt);
    if (this.stormBoostTimer > 0) this.stormBoostTimer = Math.max(0, this.stormBoostTimer - dt);
    if (this.designatedTimer > 0) {
      this.designatedTimer = Math.max(0, this.designatedTimer - dt);
      if (this.designatedTimer <= 0) this.designatedTarget = null;
    }
    if (this.empTimer > 0) this.empTimer = Math.max(0, this.empTimer - dt);
    if (this.markedTimer > 0) this.markedTimer = Math.max(0, this.markedTimer - dt);
    if (this.landingCooldown > 0) this.landingCooldown = Math.max(0, this.landingCooldown - dt);

    // Hit flash, stealth optical cloak & active status emissive tint
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    }

    const isStealthed = this.stealthTimer > 0;
    const mat = this.visual.bodyMat;
    if (isStealthed) {
      const targetOp = this.isPlayer || this.team === TEAM.BLUE ? 0.24 : 0.1;
      if (!mat.transparent || Math.abs(mat.opacity - targetOp) > 0.01) {
        mat.transparent = true;
        mat.opacity = targetOp;
        mat.depthWrite = false;
        mat.needsUpdate = true;
      }
    } else if (mat.transparent) {
      mat.transparent = false;
      mat.opacity = 1.0;
      mat.depthWrite = true;
      mat.needsUpdate = true;
    }

    if (this.hitFlashTimer > 0) {
      mat.emissive.setHex(0x666666);
    } else if (isStealthed) {
      mat.emissive.setHex(0x1f6f8b);
    } else if (this.empTimer > 0) {
      mat.emissive.setHex(0x136275);
      this.empSparkTimer += dt;
      if (this.empSparkTimer >= 0.16) {
        this.empSparkTimer = 0;
        effects.spawnEmpSparks(this.position, 3);
      }
    } else if (this.shieldTimer > 0) {
      mat.emissive.setHex(0x523b08);
    } else if (this.markedTimer > 0) {
      mat.emissive.setHex(0x104456);
    } else {
      mat.emissive.setHex(0x000000);
    }

    // === STATE 1: LANDED ON SUPPLY RUNWAY (CHARGING / REARMING TIMER) ===
    if (this.landingState === 'LANDED' && ownSupply) {
      this.inOwnSupply = true;
      this.inSupplyApproach = true;
      this.inEnemyRestricted = false;
      this.boosting = false;

      // Park neatly on the runway deck with slight slot lane spacing so planes don't overlap
      const laneX = ((this.slotIndex % 3) - 1) * 7.5;
      const laneZ = (Math.floor(this.slotIndex / 3) - 1) * 11;
      const cosY = Math.cos(ownSupply.runwayYaw);
      const sinY = Math.sin(ownSupply.runwayYaw);
      const parkX = ownSupply.position.x + laneX * cosY + laneZ * sinY;
      const parkZ = ownSupply.position.z - laneX * sinY + laneZ * cosY;
      const deckRestY = ownSupply.deckY + 1.9;

      this.position.x += (parkX - this.position.x) * Math.min(1, dt * 3.2);
      this.position.z += (parkZ - this.position.z) * Math.min(1, dt * 3.2);
      this.position.y += (deckRestY - this.position.y) * Math.min(1, dt * 7.5);
      this.speed = Math.max(0, this.speed - 95 * dt);

      // Smoothly level wings and orient nose straight down the runway toward battle
      const yawDiff = Math.atan2(
        Math.sin(ownSupply.runwayYaw - this.yaw),
        Math.cos(ownSupply.runwayYaw - this.yaw)
      );
      this.yaw += yawDiff * Math.min(1, dt * 3.5);
      this.pitch += (0 - this.pitch) * Math.min(1, dt * 6);
      this.bank += (0 - this.bank) * Math.min(1, dt * 7);
      this._syncOrientation();

      // Idle prop/radar spin
      for (const sp of this.visual.spinners) sp.rotation.z += dt * 10;
      if (this.visual.radarMesh) this.visual.radarMesh.rotation.y += dt * 3.8;

      // Advance resupply charging timer (0 -> 100%)
      this.resupplyTimer += dt;
      this.resupplyProgress = THREE.MathUtils.clamp(
        this.resupplyTimer / this.resupplyDuration,
        0,
        1
      );

      this.supplyVfxTimer += dt;
      if (this.supplyVfxTimer >= 0.48) {
        this.supplyVfxTimer = 0;
        effects.spawnRepairBurst(this.position);
      }

      // Allow player to abort early with W/Shift after brief touchdown settle (without full refill)
      if (this.isPlayer && this.resupplyTimer > 0.7 && (ctrl.throttle > 0.5 || ctrl.boost)) {
        this.landingState = 'TAKEOFF';
        this.takeoffTimer = 0.75;
        this.landingCooldown = 3.0;
        this.resupplyProgress = 0;
        onResupplyEvent?.('abort', this);
        return;
      }

      // Charging complete -> full repair, boost & weapon reload, then catapult takeoff!
      if (this.resupplyTimer >= this.resupplyDuration) {
        this.hp = this.maxHp;
        this.boostEnergy = 1.0;
        this.boostRegenDelay = 0;
        this.boostExhausted = false;
        this.damageHistory.clear();
        this.ordnance = this.def.ordnance ? this.def.ordnance.count : 0;
        this.secondaryCooldown = 0;
        this.repairFeedbackTimer = 0.6;
        this.resupplyProgress = 1.0;
        effects.spawnRepairBurst(this.position);
        onResupplyEvent?.('ready', this);

        this.landingState = 'TAKEOFF';
        this.takeoffTimer = 0.85;
        this.landingCooldown = 4.5;
      }
      return;
    }

    // === STATE 2: SMOOTH CATAPULT TAKEOFF CLIMB ===
    if (this.landingState === 'TAKEOFF') {
      this.takeoffTimer -= dt;
      this.inOwnSupply = false;
      this.inSupplyApproach = true;
      this.boosting = true;

      const targetSpd = def.cruiseSpeed * 1.15;
      this.speed += (targetSpd - this.speed) * Math.min(1, dt * 5.2);
      this.pitch += (0.24 - this.pitch) * Math.min(1, dt * 5.5);
      this.bank += (0 - this.bank) * Math.min(1, dt * 6);
      this._syncOrientation();
      this.position.addScaledVector(this.velocity, dt);
      if (ownSupply) {
        this.position.y = Math.max(this.position.y, ownSupply.deckY + 2.0);
      }
      this.root.position.copy(this.position);

      for (const sp of this.visual.spinners) sp.rotation.z += dt * 36;
      if (this.visual.radarMesh) this.visual.radarMesh.rotation.y += dt * 3.8;

      this.trailTimer += dt;
      if (this.trailTimer >= 0.03) {
        this.trailTimer = 0;
        for (const eng of def.engines) {
          _tmpPos.set(eng[0], eng[1], eng[2]).applyQuaternion(this.quaternion).add(this.position);
          effects.spawnEnginePuff(_tmpPos, this.velocity, true);
        }
      }

      if (this.takeoffTimer <= 0) {
        this.landingState = 'AIRBORNE';
        this.resupplyProgress = 0;
        this.boosting = false;
      }
      return;
    }

    // Trigger barrel roll evade
    if (ctrl.evade !== 0 && this.evadeCooldown <= 0 && this.evadeTimer <= 0) {
      this.evadeTimer = 0.52;
      this.rollAnimTimer = ROLL_ANIM_TIME;
      this.evadeDir = ctrl.evade > 0 ? -1 : 1;
      this.evadeCooldown = this.def?.evadeCooldown ?? 2.6; // Enjambre is the agile one (1.3s)
    }
    if (this.evadeTimer > 0) {
      this.evadeTimer = Math.max(0, this.evadeTimer - dt);
    }
    if (this.rollAnimTimer > 0) {
      this.rollAnimTimer = Math.max(0, this.rollAnimTimer - dt);
    }

    // Squad Flow passive for Táctico (+15% speed & agility near allies or inside a capture base)
    this.squadFlowActive = false;
    if (def.squadFlow) {
      const rSq = def.squadFlow.radius * def.squadFlow.radius;
      for (const ally of aircraftList) {
        if (!ally.alive || ally === this || ally.team !== this.team) continue;
        if (ally.position.distanceToSquared(this.position) <= rSq) {
          this.squadFlowActive = true;
          break;
        }
      }
      if (!this.squadFlowActive && world.bases) {
        for (const b of world.bases) {
          if (b.hasAircraftPresence?.(this.id).active) {
            this.squadFlowActive = true;
            break;
          }
        }
      }
    }

    const flowSpeedMult = this.squadFlowActive ? def.squadFlow.speedMult : 1.0;
    const flowTurnMult = this.squadFlowActive ? def.squadFlow.turnMult : 1.0;
    const empSpeedMult = this.empTimer > 0 ? 0.78 : 1.0;
    const brakeTurnMult = ctrl.throttle < -0.1 && def.brakeTurnBonus ? def.brakeTurnBonus : 1.0;

    // Controlled boost tank (~5.5s): regenerates after a pause, with a brief cooldown lock if fully drained
    const wantsBoost =
      ctrl.boost &&
      !this.boostExhausted &&
      this.boostEnergy > 0.005 &&
      this.empTimer <= 0;
    if (wantsBoost) {
      this.boosting = true;
      this.boostEnergy = Math.max(0, this.boostEnergy - (1 / 5.5) * dt);
      if (this.boostEnergy <= 0.005) {
        this.boostEnergy = 0;
        this.boostExhausted = true;
        this.boostRegenDelay = 2.3;
        this.boosting = false;
      } else {
        this.boostRegenDelay = 1.6;
      }
    } else {
      this.boosting = false;
      if (this.boostRegenDelay > 0) {
        this.boostRegenDelay = Math.max(0, this.boostRegenDelay - dt);
      } else if (this.boostEnergy < 1 && this.empTimer <= 0) {
        const fuelBonus = perks.fuel ? 1.2 : 1.0;
        this.boostEnergy = Math.min(1, this.boostEnergy + (1 / 12.5) * fuelBonus * dt);
        if (this.boostExhausted && this.boostEnergy >= 0.25) {
          this.boostExhausted = false;
        }
      }
    }

    // Target speed computation
    let targetSpeed = def.cruiseSpeed;
    if (ctrl.throttle > 0.1) targetSpeed = def.maxSpeed;
    else if (ctrl.throttle < -0.1) targetSpeed = def.minSpeed;
    if (this.boosting) targetSpeed = def.boostSpeed;
    if (this.dashTimer > 0) targetSpeed = def.boostSpeed + (def.secondary.speedBonus || 35);
    if (this.stormBoostTimer > 0) targetSpeed += def.secondary.speedBonus || 24;
    if (this.stealthTimer > 0) targetSpeed += def.secondary.speedBonus || 12;
    targetSpeed *= flowSpeedMult * empSpeedMult;

    // Mild dive speed bonus & climb bleed
    const climbFactor = -Math.sin(this.pitch) * 14;
    targetSpeed = THREE.MathUtils.clamp(
      targetSpeed + climbFactor,
      def.minSpeed * 0.72,
      (def.boostSpeed + 48) * flowSpeedMult
    );
    this.speed += (targetSpeed - this.speed) * (1 - Math.exp(-(def.accel / 45) * 3.2 * dt));

    // Smooth, responsive aerodynamic steering (frame-rate independent exponential damping!)
    const speedAgility =
      THREE.MathUtils.clamp(def.cruiseSpeed / Math.max(40, this.speed), 0.85, 1.18) *
      flowTurnMult *
      (ctrl.throttle < -0.1 ? (def.brakeTurnBonus || 1.2) : 1.0);
    // Boost yaw authority slightly at steep pitch so vertical dogfights never feel locked/bricked
    const pitchComp = 1 / Math.max(0.62, Math.cos(this.pitch));
    const rollAssist = ctrl.roll * 0.45;
    const rawYawCmd = ctrl.yaw + rollAssist;
    const yawCmd = THREE.MathUtils.clamp(rawYawCmd, -1.22, 1.22);
    const pitchCmd = THREE.MathUtils.clamp(ctrl.pitch, -1, 1);

    // Soft elastic cushion near vertical poles instead of hitting a hard brick wall
    let pitchScale = 1.0;
    if (this.pitch > 1.15 && pitchCmd > 0) {
      pitchScale = THREE.MathUtils.clamp((1.38 - this.pitch) / 0.23, 0, 1);
    } else if (this.pitch < -1.15 && pitchCmd < 0) {
      pitchScale = THREE.MathUtils.clamp((this.pitch + 1.38) / 0.23, 0, 1);
    }

    const playerTurnBoost = this.isPlayer ? 1.06 : 1.0;
    const targetYawVel = yawCmd * def.yawRate * playerTurnBoost * speedAgility * Math.min(1.45, pitchComp);
    const targetPitchVel = pitchCmd * def.pitchRate * (this.isPlayer ? 1.04 : 1.0) * speedAgility * pitchScale;
    const yawSmooth = this.isPlayer ? 9.5 : 6.8;
    const pitchSmooth = this.isPlayer ? 10.5 : 7.4;

    this.yawVel += (targetYawVel - this.yawVel) * (1 - Math.exp(-yawSmooth * dt));
    this.pitchVel += (targetPitchVel - this.pitchVel) * (1 - Math.exp(-pitchSmooth * dt));

    this.yaw += this.yawVel * dt;
    this.pitch = THREE.MathUtils.clamp(this.pitch + this.pitchVel * dt, -1.38, 1.38);

    // Fluid, expressive banking driven by turn velocity + manual A/D roll
    const bankFromTurn = THREE.MathUtils.clamp(this.yawVel / Math.max(0.5, def.yawRate * playerTurnBoost), -1, 1);
    const desiredBank = THREE.MathUtils.clamp(bankFromTurn * 1.12 + ctrl.roll * 0.48, -1.28, 1.28);
    this.bank += (desiredBank - this.bank) * (1 - Math.exp(-def.rollRate * 2.15 * dt));

    // Soft combat-area boundary turn-back so nobody flies off into infinity
    const distFromCenter = Math.hypot(this.position.x, this.position.z);
    if (distFromCenter > WORLD.PLAY_RADIUS) {
      const toCenterYaw = Math.atan2(this.position.x, this.position.z);
      const diff = Math.atan2(
        Math.sin(toCenterYaw - this.yaw),
        Math.cos(toCenterYaw - this.yaw)
      );
      const over = THREE.MathUtils.clamp((distFromCenter - WORLD.PLAY_RADIUS) / 140, 0.2, 1);
      this.yaw += THREE.MathUtils.clamp(diff, -1.5 * over * dt, 1.5 * over * dt);
    }

    // Smooth soft ceiling pushdown (never snaps pitch abruptly)
    if (this.position.y > WORLD.MAX_ALTITUDE) {
      const overY = Math.min(1, (this.position.y - WORLD.MAX_ALTITUDE) / 35);
      this.pitchVel -= (0.9 + overY * 1.4) * dt;
      this.pitch = Math.max(-1.2, this.pitch - (0.35 + overY * 0.65) * dt);
    }

    if (this.loopTimer > 0) this._advanceLoop(dt);
    this._syncOrientation();

    // Advance position (+ crisp horizontal lateral dodge displacement during Q/E barrel roll!)
    this.position.addScaledVector(this.velocity, dt);
    if (this.rollAnimTimer > 0) {
      const t = 1 - this.rollAnimTimer / ROLL_ANIM_TIME;
      const juke = ROLL_JUKE_PEAK * Math.sin(Math.PI * t);
      // Use pure horizontal right vector so Q always dodges cleanly LEFT and E cleanly RIGHT
      _latDir.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      this.position.addScaledVector(_latDir, -this.evadeDir * juke * dt);
    }
    this.root.position.copy(this.position);

    // Spinners & tactical radar animation (Vulcano rotary minigun ramps spin with vulcanoSpin!)
    const spinExtra = def.primary.kind === 'minigun' ? this.vulcanoSpin * 65 : 0;
    for (const sp of this.visual.spinners) {
      sp.rotation.z += dt * (28 + this.speed * 0.25 + spinExtra);
    }
    if (this.visual.radarMesh) {
      this.visual.radarMesh.rotation.y += dt * 3.8;
    }

    // Check assisted touchdown onto own Supply Island runway BEFORE terrain crash check!
    this.inOwnSupply = false;
    this.inSupplyApproach = !!(ownSupply && ownSupply.isInsideApproach(this.position));

    if (ownSupply && ownSupply.canTouchDown(this.position, this.pitch)) {
      const wantsLand =
        ctrl.throttle < -0.1 ||
        this.hp < this.maxHp * 0.99 ||
        this.secondaryCooldown > 0.25 ||
        this.boostEnergy < 0.85 ||
        this.speed < def.cruiseSpeed * 0.98;

      if (this.landingCooldown <= 0 && wantsLand) {
        this.landingState = 'LANDED';
        this.resupplyTimer = 0;
        this.resupplyDuration = ownSupply.resupplyDuration;
        this.resupplyProgress = 0;
        this.supplyVfxTimer = 0;
        this.evadeTimer = 0;
        this.rollAnimTimer = 0;
        this.rocketQueue = 0;
        effects.spawnEnginePuff(this.position, this.velocity, false);
        onResupplyEvent?.('landed', this);
        return;
      } else if (this.position.y < ownSupply.deckY + 2.8) {
        // Safe deck clearance glide so you never crash on your own friendly runway
        this.position.y = ownSupply.deckY + 2.8;
        this.pitch = Math.max(this.pitch, 0.14);
      }
    }

    // Terrain & Ocean collision check
    const groundY = world.getGroundHeight(this.position.x, this.position.z, 2.5);
    if (this.position.y <= groundY + 2.4) {
      if (groundY <= WORLD.WATER_Y + 0.5) {
        // Skimming water kicks up splash; diving straight in crashes
        if (this.pitch < -0.35 || this.position.y < WORLD.WATER_Y + 1.0) {
          effects.spawnWaterSplash(this.position, 14);
          onCrash?.(this, 'water');
          return;
        } else {
          // Skim bounce with light damage
          this.position.y = WORLD.WATER_Y + 2.6;
          this.pitch = Math.max(this.pitch, 0.12);
          effects.spawnWaterSplash(this.position, 4);
        }
      } else {
        // Island impact
        onCrash?.(this, 'terrain');
        return;
      }
    } else if (groundY <= WORLD.WATER_Y + 0.5 && this.position.y < 24) {
      // Twin-stream voxel water wake & spray when flying low over the sea!
      this.wakeTimer += dt;
      const intensity = THREE.MathUtils.clamp(1 - (this.position.y - 3) / 21, 0.25, 1.0);
      if (this.wakeTimer >= 0.045) {
        this.wakeTimer = 0;
        effects.spawnWaterWake(this.position, this.right, this.forward, intensity);
      }
    }

    // Friendly Aircraft Carriers (Home or Captured) also give fast low-pass repair & boost refill when skimming deck!
    if (this.inSupplyApproach && this.position.y < 68) {
      this.heal(12.0 * dt);
      this.boostEnergy = Math.min(1, this.boostEnergy + 0.45 * dt);
      if (this.secondaryCooldown > 0) {
        this.secondaryCooldown = Math.max(0, this.secondaryCooldown - 1.2 * dt);
      }
    }

    // Friendly captured bases give passive repair (boosted +50% when holding Base B Refinería!)
    for (const b of world.bases) {
      if (b.owner === this.team && this.position.y < WORLD.BASE_CAPTURE_MAX_Y) {
        const dx = this.position.x - b.position.x;
        const dz = this.position.z - b.position.z;
        if (dx * dx + dz * dz <= b.radius * b.radius) {
          this.heal((perks.repair ? 6.0 : 4.0) * dt);
          break;
        }
      }
    }

    // Anti-camp restricted enemy supply/spawn zone tracking (checks closest enemy supply island!)
    const enemySupply = world.getEnemySupplyZone?.(this.team, this.position);
    this.inEnemyRestricted = !!(enemySupply && enemySupply.isInsideRestricted(this.position));
    if (this.inEnemyRestricted) {
      this.restrictedTimer += dt;
    } else {
      this.restrictedTimer = 0;
    }
    if (def.repairAura > 0) {
      for (const ally of aircraftList) {
        if (!ally.alive || ally === this || ally.team !== this.team) continue;
        if (ally.position.distanceToSquared(this.position) <= 95 * 95) {
          ally.heal(def.repairAura * dt);
        }
      }
    }

    // Cloud pass-through density & swirling mist wisps off wings
    this.cloudDensity = world.getCloudDensity(this.position);
    if (this.cloudDensity > 0.08) {
      this.cloudWispTimer += dt;
      if (this.cloudWispTimer >= 0.06) {
        this.cloudWispTimer = 0;
        effects.spawnCloudWisp(this.position, this.velocity, this.right);
      }
    }

    // Engine voxel trail & wingtip contrails
    this.trailTimer += dt;
    const trailInterval = this.boosting || this.dashTimer > 0 ? 0.025 : 0.055;
    if (this.trailTimer >= trailInterval) {
      this.trailTimer = 0;
      for (const eng of def.engines) {
        _tmpPos.set(eng[0], eng[1], eng[2]).applyQuaternion(this.quaternion).add(this.position);
        effects.spawnEnginePuff(_tmpPos, this.velocity, this.boosting || this.dashTimer > 0);
      }
      if (Math.abs(this.bank) > 0.55 || this.boosting) {
        for (const wt of def.wingtips) {
          _tmpPos.set(wt[0], wt[1], wt[2]).applyQuaternion(this.quaternion).add(this.position);
          effects.spawnContrail(_tmpPos);
        }
      }
    }

    // Low-HP damage smoke & visible fire when critically damaged
    if (this.hp < this.maxHp * 0.45) {
      this.smokeTimer += dt;
      const critical = this.hp < this.maxHp * 0.34;
      const interval = critical ? 0.045 : 0.09;
      if (this.smokeTimer >= interval) {
        this.smokeTimer = 0;
        effects.spawnSmoke(this.position, critical);
      }
    }

    // Vulcano minigun barrel spin-up / spin-down
    if (def.primary.kind === 'minigun') {
      const spinUpRate = 1 / (def.primary.spinUpTime || 1.5);
      if (ctrl.firePrimary && this.empTimer <= 0) {
        this.vulcanoSpin = Math.min(1, this.vulcanoSpin + dt * spinUpRate);
      } else {
        this.vulcanoSpin = Math.max(0, this.vulcanoSpin - dt * 0.85);
      }
    } else {
      this.vulcanoSpin = 0;
    }

    // Primary fire (shotgun / railgun / minigun / standard cannons; jammed under EMP)
    if (ctrl.firePrimary && this.fireCooldown <= 0 && this.empTimer <= 0) {
      const pSpec = def.primary;
      const effectiveRate =
        pSpec.kind === 'minigun'
          ? pSpec.fireRate + (pSpec.maxFireRate - pSpec.fireRate) * this.vulcanoSpin
          : pSpec.fireRate;
      this.fireCooldown = 1 / effectiveRate;
      const m = pSpec.muzzles[this.muzzleIndex % pSpec.muzzles.length];
      this.muzzleIndex++;
      _tmpPos.set(m[0], m[1], m[2]).applyQuaternion(this.quaternion).add(this.position);

      if (aimPoint) {
        // Bullets inherit the plane's velocity (so the stream travels with the plane instead of
        // falling behind it). Compensate: aim at the point minus our own drift over the flight time,
        // so the rounds still arrive exactly on the cursor / lead point.
        _aimComp.copy(aimPoint);
        for (let k = 0; k < 2; k++) {
          const tof = _aimComp.distanceTo(_tmpPos) / pSpec.speed;
          _aimComp.copy(aimPoint).addScaledVector(this.velocity, -tof);
        }
        // B) Player guns can swing up to ~45° off the nose (was 26°) so bullets keep going to the
        // cursor while the plane is still turning toward it
        this._computeConvergedDir(_tmpPos, _aimComp, this.isPlayer ? 0.707 : 0.895, _tmpDir);
      } else {
        _tmpDir.copy(this.forward);
      }

      if (pSpec.kind === 'shotgun') {
        weapons.spawnShotgunBlast(this, _tmpPos, _tmpDir, pSpec);
        effects.spawnMuzzleFlash(_tmpPos, this.velocity);
        onSecondaryUsed?.('primary', this);
      } else if (pSpec.kind === 'railgun') {
        const isCrit = this.stealthTimer > 0;
        if (isCrit) this.stealthTimer = 0; // Firing out of stealth breaks cloak for +60% crit!
        const res = weapons.fireRailgun(
          this,
          _tmpPos,
          _tmpDir,
          pSpec,
          aircraftList,
          world,
          onDamage,
          onStructureDamage,
          isCrit
        );
        effects.spawnMuzzleFlash(_tmpPos, this.velocity);
        onSecondaryUsed?.('primary', this, res);
      } else {
        if (this.stealthTimer > 0) this.stealthTimer = 0;
        weapons.spawnBullet(this, _tmpPos, _tmpDir, pSpec, this.velocity);
        effects.spawnMuzzleFlash(_tmpPos, this.velocity, this.classId);
        onSecondaryUsed?.('primary', this);
      }
    }

    // In Free Mode (no carriers), gently auto-refill special ordnance so planes can use missiles/bombs/sonar
    if (world?.freeMode && def.ordnance && this.ordnance < def.ordnance.count) {
      this._freeOrdnanceTimer = (this._freeOrdnanceTimer || 0) + dt;
      if (this._freeOrdnanceTimer >= 5.0) {
        this._freeOrdnanceTimer = 0;
        this.ordnance = Math.min(def.ordnance.count, this.ordnance + 1);
      }
    } else {
      this._freeOrdnanceTimer = 0;
    }

    // Automated Dorsal Tail Gunner for Artillado (defends rear hemisphere against chasing enemies!)
    if (def.tailGunner && this.tailGunCooldown <= 0 && this.empTimer <= 0) {
      const tg = def.tailGunner;
      const rSq = tg.range * tg.range;
      let rearTarget = null;
      let bestRearDistSq = rSq;
      for (const enemy of aircraftList) {
        if (!enemy.alive || enemy.team === this.team) continue;
        _tmpDir.copy(enemy.position).sub(this.position);
        const dSq = _tmpDir.lengthSq();
        if (dSq > bestRearDistSq || dSq < 16) continue;
        // Target must be behind our wings / chasing our tail
        const invD = 1 / Math.sqrt(dSq);
        const fwdDot =
          (_tmpDir.x * this.forward.x + _tmpDir.y * this.forward.y + _tmpDir.z * this.forward.z) *
          invD;
        if (fwdDot < -0.15) {
          bestRearDistSq = dSq;
          rearTarget = enemy;
        }
      }
      if (rearTarget) {
        this.tailGunCooldown = 1 / tg.fireRate;
        _tmpPos
          .set(tg.pos[0], tg.pos[1], tg.pos[2])
          .applyQuaternion(this.quaternion)
          .add(this.position);
        const dist = Math.sqrt(bestRearDistSq);
        const tHit = Math.min(0.65, dist / tg.speed);
        _tmpDir
          .copy(rearTarget.position)
          .addScaledVector(rearTarget.velocity, tHit * 0.85)
          .sub(_tmpPos)
          .normalize();
        weapons.spawnTailGunBullet(this, _tmpPos, _tmpDir, tg);
        effects.spawnMuzzleFlash(_tmpPos, this.velocity);
      }
    }

    // Staggered 3-missile cascade for Asalto
    if (this.missileQueue > 0 && this.empTimer <= 0) {
      this.missileQueueTimer -= dt;
      if (this.missileQueueTimer <= 0) {
        const sec = def.secondary;
        const offsets = [
          [-2.2, -0.5, -1.0],
          [2.2, -0.5, -1.0],
          [0, -0.65, -1.2]
        ];
        const idx = sec.count - this.missileQueue;
        const off = offsets[idx % offsets.length];
        _tmpPos.set(off[0], off[1], off[2]).applyQuaternion(this.quaternion).add(this.position);

        // Use locked target if valid, otherwise auto-acquire nearest enemy in forward cone
        let tgt =
          this.missileQueueTarget && this.missileQueueTarget.alive
            ? this.missileQueueTarget
            : lockedTarget && lockedTarget.alive
              ? lockedTarget
              : null;
        if (!tgt) {
          let bestScore = Infinity;
          for (const enemy of aircraftList) {
            if (!enemy.alive || enemy.team === this.team) continue;
            _tmpDir.copy(enemy.position).sub(this.position);
            const d = _tmpDir.length();
            if (d > sec.range || d < 20) continue;
            _tmpDir.divideScalar(d);
            const dot = _tmpDir.dot(this.forward);
            if (dot > 0.55) {
              const score = d * (1.5 - dot);
              if (score < bestScore) {
                bestScore = score;
                tgt = enemy;
              }
            }
          }
        }

        if (tgt) {
          this._computeConvergedDir(_tmpPos, tgt.position, 0.85, _tmpDir);
        } else if (aimPoint) {
          this._computeConvergedDir(_tmpPos, aimPoint, 0.9, _tmpDir);
        } else {
          _tmpDir.copy(this.forward);
        }

        weapons.spawnMissile(this, _tmpPos, _tmpDir, tgt, sec);
        effects.spawnMuzzleFlash(_tmpPos, this.velocity);
        onSecondaryUsed?.('missile', this);
        this.missileQueue -= 1;
        this.missileQueueTimer = sec.stagger || 0.14;
      }
    }

    // Rhythmic ripple firing for Artillado 6-rocket salvo
    if (this.rocketQueue > 0 && this.empTimer <= 0) {
      this.rocketQueueTimer -= dt;
      if (this.rocketQueueTimer <= 0) {
        const sec = def.secondary;
        const offsets = [
          [-3.6, -0.5, -0.8],
          [3.6, -0.5, -0.8],
          [-3.1, -0.5, -0.8],
          [3.1, -0.5, -0.8]
        ];
        const idx = sec.count - this.rocketQueue;
        const off = offsets[idx % offsets.length];
        _tmpPos.set(off[0], off[1], off[2]).applyQuaternion(this.quaternion).add(this.position);
        if (aimPoint) {
          this._computeConvergedDir(_tmpPos, aimPoint, 0.9, _tmpDir);
        } else {
          _tmpDir.copy(this.forward);
        }
        weapons.spawnRocket(this, _tmpPos, _tmpDir, sec);
        effects.spawnMuzzleFlash(_tmpPos, this.velocity);
        onSecondaryUsed?.('rockets', this);
        this.rocketQueue -= 1;
        this.rocketQueueTimer = 0.072;
      }
    }

    // Right-click ordnance (3 per sortie, refilled at a carrier / supply landing)
    const ord = this.def.ordnance;
    if (
      ord &&
      ctrl.fireOrdnance &&
      this.ordnance > 0 &&
      this.ordnanceCooldown <= 0 &&
      this.empTimer <= 0 &&
      this.landingState === 'AIRBORNE'
    ) {
      this.ordnance -= 1;
      this.ordnanceCooldown = ord.interval;
      if (ord.type === 'missiles') {
        _tmpPos.copy(this.position).addScaledVector(this.forward, 3.5).addScaledVector(this.up, -0.9);
        const tgt = lockedTarget && lockedTarget.alive ? lockedTarget : null;
        weapons.spawnMissile(this, _tmpPos, this.forward, tgt, ord);
        effects.spawnMuzzleFlash(_tmpPos, this.velocity);
        onSecondaryUsed?.('missile', this);
      } else if (ord.type === 'bombs') {
        _tmpPos.copy(this.position).addScaledVector(this.up, -1.6);
        weapons.spawnBomb(this, _tmpPos, this.velocity, ord);
        onSecondaryUsed?.('bomb', this);
      } else if (ord.type === 'sonar') {
        onSecondaryUsed?.('sonar', this, ord);
      }
    }

    // Secondary class ability
    if (ctrl.fireSecondary && this.secondaryCooldown <= 0 && this.empTimer <= 0) {
      this._triggerSecondary(
        world,
        weapons,
        effects,
        aircraftList,
        lockedTarget,
        aimPoint,
        onSecondaryUsed,
        onDamage,
        onStructureDamage,
        onEmpHit
      );
    }
  }

  _computeConvergedDir(muzzlePos, aimPoint, minCos, out) {
    out.copy(aimPoint).sub(muzzlePos);
    if (out.lengthSq() < 1e-6) {
      out.copy(this.forward);
      return;
    }
    out.normalize();
    const dot = out.dot(this.forward);
    if (dot < minCos) {
      // Smoothly project onto the cone rim (no jarring jump!)
      const perpX = out.x - this.forward.x * dot;
      const perpY = out.y - this.forward.y * dot;
      const perpZ = out.z - this.forward.z * dot;
      const perpLen = Math.hypot(perpX, perpY, perpZ) || 1;
      const sinMax = Math.sqrt(Math.max(0, 1 - minCos * minCos));
      out.set(
        this.forward.x * minCos + (perpX / perpLen) * sinMax,
        this.forward.y * minCos + (perpY / perpLen) * sinMax,
        this.forward.z * minCos + (perpZ / perpLen) * sinMax
      ).normalize();
    }
  }

  _triggerSecondary(
    world,
    weapons,
    effects,
    aircraftList,
    lockedTarget,
    aimPoint,
    onSecondaryUsed,
    onDamage,
    onStructureDamage,
    onEmpHit
  ) {
    const sec = this.def.secondary;
    this.secondaryCooldown = sec.cooldown;

    if (sec.type === 'loop') {
      this.loopTimer = sec.duration;
      this.loopDur = sec.duration;
      this.loopAngle = 0;
      this.loopYaw = this.yaw;
      // Start from (almost) level flight so the loop stays a clean vertical circle
      this.loopPitch = THREE.MathUtils.clamp(this.pitch, -0.35, 0.35);
      this.evadeCooldown = 0;
      onSecondaryUsed?.('dash', this);
    } else if (sec.type === 'dash') {
      this.dashTimer = sec.duration;
      this.evadeCooldown = 0; // Reset barrel roll for peak agility!
      this.boostEnergy = Math.min(1, this.boostEnergy + 0.35);
      if (this.boostEnergy >= 0.25) this.boostExhausted = false;
      onSecondaryUsed?.('dash', this);
    } else if (sec.type === 'chain_lightning') {
      const hits = weapons.fireChainLightning(
        this,
        this.position,
        sec,
        aircraftList,
        world,
        onDamage,
        onStructureDamage
      );
      if (hits > 0 && sec.healPerHit) {
        this.heal(hits * sec.healPerHit);
        effects.spawnRepairBurst(this.position);
      }
      this.stormBoostTimer = sec.speedBoostDuration || 1.4;
      if (hits === 0) {
        // Still emit a crisp electric surge around the plane and refund half cooldown if nobody was in range!
        effects.spawnEmpSparks(this.position, 14);
        this.secondaryCooldown = sec.cooldown * 0.45;
      }
      onSecondaryUsed?.('chain_lightning', this, { hits, healed: hits * (sec.healPerHit || 0) });
    } else if (sec.type === 'stealth') {
      this.stealthTimer = sec.duration;
      this.evadeCooldown = 0;
      effects.spawnEmpSparks(this.position, 10);
      onSecondaryUsed?.('stealth', this);
    } else if (sec.type === 'drones') {
      weapons.spawnDroneSquad(this, sec);
      onSecondaryUsed?.('drones', this, { count: sec.count });
    } else if (sec.type === 'mines') {
      weapons.spawnMineCluster(this, this.position, this.forward, this.right, sec);
      onSecondaryUsed?.('mines', this, { count: sec.count });
    } else if (sec.type === 'missile') {
      // Queue staggered 3-missile salvo (fires first immediately on next tick)
      this.missileQueue = sec.count;
      this.missileQueueTimer = 0;
      this.missileQueueTarget = lockedTarget || null;
    } else if (sec.type === 'rockets') {
      // Queue crisp 6-rocket rapid ripple + temporary overload armor shield!
      this.rocketQueue = sec.count;
      this.rocketQueueTimer = 0;
      if (sec.shieldDuration) {
        this.shieldTimer = sec.shieldDuration;
      }
    } else if (sec.type === 'emp_repair' || sec.type === 'repair') {
      this.heal(sec.healSelf);
      this.boostEnergy = Math.min(1, this.boostEnergy + (sec.allyBoostGain || 0.25));
      if (this.boostEnergy >= 0.25) this.boostExhausted = false;
      effects.spawnRepairBurst(this.position);
      effects.spawnEmpWave(this.position, sec.radius, this.team === TEAM.BLUE ? 0x38d9a9 : 0xff8787);

      const rSq = sec.radius * sec.radius;
      let alliesHealed = 0;
      let enemiesJammed = 0;
      let turretsDisabled = 0;

      for (const other of aircraftList) {
        if (!other.alive || other === this) continue;
        if (other.position.distanceToSquared(this.position) > rSq) continue;

        if (other.team === this.team) {
          other.heal(sec.healAlly);
          other.boostEnergy = Math.min(1, other.boostEnergy + (sec.allyBoostGain || 0.35));
          effects.spawnRepairBurst(other.position);
          alliesHealed++;
        } else if (sec.empDuration) {
          other.applyEmp(sec.empDuration);
          effects.spawnEmpSparks(other.position, 9);
          enemiesJammed++;
          if (sec.empDamage > 0) {
            onEmpHit?.(this, other, sec.empDamage, other.position);
          }
        }
      }

      const missilesCleared = weapons.disruptMissiles
        ? weapons.disruptMissiles(this.position, sec.radius, this.team)
        : 0;

      if (sec.turretDisableDuration && world?.bases) {
        const trSq = (sec.radius + 45) * (sec.radius + 45);
        for (const base of world.bases) {
          if (base.owner !== TEAM.NEUTRAL && base.owner !== this.team && base.turretAlive) {
            if (base.turretWorldPos.distanceToSquared(this.position) <= trSq) {
              if (base.disableTurretEMP?.(sec.turretDisableDuration, effects)) {
                turretsDisabled++;
              }
            }
          }
        }
      }

      onSecondaryUsed?.('emp_repair', this, {
        alliesHealed,
        enemiesJammed,
        turretsDisabled,
        missilesCleared
      });
    }
  }
}
