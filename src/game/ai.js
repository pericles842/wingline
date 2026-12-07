import * as THREE from 'three';
import { TEAM, WORLD } from './constants.js';

const _toTarget = new THREE.Vector3();
const _desiredPos = new THREE.Vector3();
const _leadPos = new THREE.Vector3();
const _sep = new THREE.Vector3();
const _lookAhead = new THREE.Vector3();

function wrapAngle(a) {
  if (!Number.isFinite(a)) return 0;
  return Math.atan2(Math.sin(a), Math.cos(a));
}

export class BotAI {
  updateAll(dt, aircraftList, world, dominationTeam = TEAM.NEUTRAL) {
    for (const bot of aircraftList) {
      if (bot.isPlayer || !bot.alive) continue;
      this._updateBot(dt, bot, aircraftList, world, dominationTeam);
    }
  }

  _updateBot(dt, bot, aircraftList, world, dominationTeam) {
    // Wait cleanly while parked on runway resupplying or executing catapult takeoff
    if (bot.landingState !== 'AIRBORNE') return;

    const st = bot.aiState;
    const ctrl = bot.controls;
    // Personality: own cruise altitude, wander phase, smoothed stick (human-like inputs)
    if (st.cruiseAlt === undefined) {
      st.cruiseAlt = 110 + Math.random() * 190;
      st.wanderSeed = Math.random() * 100;
      st.smYaw = 0;
      st.smPitch = 0;
      st.patrolPoint = null;
      st.patrolTimer = 0;
      st.vmTimer = 2 + Math.random() * 4; // vertical maneuver scheduler
      st.vmOffset = 0;
      st.vmTarget = 0;
    }

    // Reset transient inputs
    ctrl.yaw = 0;
    ctrl.pitch = 0;
    ctrl.roll = 0;
    ctrl.throttle = 0;
    ctrl.boost = false;
    ctrl.firePrimary = false;
    ctrl.fireSecondary = false;
    ctrl.fireOrdnance = false;
    ctrl.evade = 0;

    // Burst fire cadence so sky has crisp tracer streaks without laser-beam monotony
    st.burstTimer -= dt;
    if (st.burstTimer <= 0) {
      st.burstOn = !st.burstOn;
      // Difficulty -2: shorter bursts and longer pauses (was 0.55-1.3s on / 0.25-0.7s off)
      st.burstTimer = st.burstOn ? 0.4 + Math.random() * 0.5 : 0.55 + Math.random() * 0.6;
    }

    // Re-evaluate high-level tactical decision periodically
    st.decisionTimer -= dt;
    if (st.decisionTimer <= 0 || (st.target && !st.target.alive)) {
      st.decisionTimer = 1.4 + Math.random() * 1.3;
      this._chooseDecision(bot, aircraftList, world, dominationTeam);
    }

    // Enjambre sonar: ping when an enemy submarine hides nearby
    if (bot.def.ordnance?.type === 'sonar' && bot.ordnance > 0 && this.navalTargets && Math.random() < dt * 0.5) {
      const r2 = bot.def.ordnance.radius * bot.def.ordnance.radius * 0.8;
      for (const s of this.navalTargets) {
        if (!s.alive || s.type !== 'sub' || s.team === bot.team || s.revealTimer > 2) continue;
        if ((s.position.x - bot.position.x) ** 2 + (s.position.z - bot.position.z) ** 2 < r2) {
          ctrl.fireOrdnance = true;
          break;
        }
      }
    }

    // Class secondary trigger for Enjambre drone squad
    if (bot.def.secondary.type === 'drones' && bot.secondaryCooldown <= 0) {
      const nearEnemy = this._findNearestEnemy(bot, aircraftList, 330);
      if (nearEnemy || (st.mode === 'CAPTURE' && st.objectiveBase)) {
        ctrl.fireSecondary = true;
      }
    }

    // Evade trigger when taking fire
    if (bot.underFireTimer > 1.4 && bot.evadeCooldown <= 0 && Math.random() < 0.04) {
      ctrl.evade = st.orbitSign;
    }

    // Determine desired 3D waypoint based on mode
    let targetAimPos = null;
    let combatTarget = st.target && st.target.alive ? st.target : null;

    let isLandingApproach = false;
    const ownSupply = world.getSupplyZone?.(bot.team, bot.position);

    if (st.mode === 'REPAIR' && st.objectiveBase) {
      if (ownSupply && st.objectiveBase === ownSupply) {
        // Glide directly onto own Supply Island runway and brake to touch down!
        const distSq =
          (bot.position.x - ownSupply.position.x) ** 2 +
          (bot.position.z - ownSupply.position.z) ** 2;
        const horizDist = Math.sqrt(distSq);
        isLandingApproach = horizDist < 220;
        const targetY =
          horizDist < 75 ? ownSupply.deckY + 5 : horizDist < 170 ? ownSupply.deckY + 18 : 65;
        _desiredPos.set(ownSupply.position.x, targetY, ownSupply.position.z);
        ctrl.throttle = horizDist < 155 ? -1 : 1;
        if (horizDist > 260 && bot.boostEnergy > 0.45) ctrl.boost = true;
      } else {
        this._computeBaseOrbitPoint(bot, st.objectiveBase, 78, _desiredPos);
        ctrl.throttle = 1;
        if (bot.boostEnergy > 0.45) ctrl.boost = true;
      }
    } else if (st.mode === 'STRIKE' && combatTarget && combatTarget.isShip) {
      // Strafing run on an enemy ship: line up low over the water and rake the hull
      if (combatTarget.type === 'sub' && combatTarget.revealTimer <= 0) st.decisionTimer = 0;
      if (combatTarget.submerged && !(combatTarget.revealTimer > 0 && bot.ordnance > 0 && !combatTarget.isCloaked?.())) st.decisionTimer = 0;
      const dist = bot.position.distanceTo(combatTarget.position);
      const tHit = Math.min(1.6, dist / bot.def.primary.speed);
      _leadPos.copy(combatTarget.position).addScaledVector(combatTarget.velocity, tHit);
      _leadPos.y = combatTarget.position.y + 2.2;
      _desiredPos.copy(_leadPos);
      if (dist < 70) {
        // Overfly and extend before the next pass
        _desiredPos.addScaledVector(bot.forward, 260);
        _desiredPos.y = 80;
      }
      targetAimPos = _leadPos;
      ctrl.throttle = dist > 320 ? 1 : 0.2;

      // Artillado bomb release: predict free-fall impact and drop when it lands on the hull
      if (bot.def.ordnance?.type === 'bombs' && bot.ordnance > 0) {
        const h = Math.max(1, bot.position.y - 1);
        const vy = bot.velocity.y;
        const tFall = (vy + Math.sqrt(vy * vy + 2 * 34 * h)) / 34;
        const ix = bot.position.x + bot.velocity.x * 0.92 * tFall;
        const iz = bot.position.z + bot.velocity.z * 0.92 * tFall;
        const sx = combatTarget.position.x + combatTarget.velocity.x * tFall;
        const sz = combatTarget.position.z + combatTarget.velocity.z * tFall;
        if ((ix - sx) ** 2 + (iz - sz) ** 2 < 11 * 11) ctrl.fireOrdnance = true;
      }
    } else if (st.mode === 'DOGFIGHT' && combatTarget) {
      const dist = bot.position.distanceTo(combatTarget.position);
      const timeToHit = Math.min(1.4, dist / bot.def.primary.speed);
      _leadPos
        .copy(combatTarget.position)
        .addScaledVector(combatTarget.velocity, timeToHit * 0.72);

      // Human-like aim error (difficulty -2: roughly double the old wobble, on two axes)
      const tNow = performance.now() * 0.001;
      const jitter = Math.sin(bot.slotIndex * 3.1 + tNow * 2.0) * (dist * 0.03);
      const jitter2 = Math.cos(bot.slotIndex * 1.7 + tNow * 1.3) * (dist * 0.022);
      _leadPos.x += jitter;
      _leadPos.y += jitter2;
      _leadPos.z += jitter * 0.6;

      _desiredPos.copy(_leadPos);
      targetAimPos = _leadPos;

      // Throttle control to avoid overshooting or falling behind
      if (dist > 240) {
        ctrl.throttle = 1;
        if (dist > 340 && bot.boostEnergy > 0.5) ctrl.boost = true;
      } else if (dist < 85) {
        ctrl.throttle = -1;
      }

      // Caza loop: when taking fire with an enemy on its tail, loop over the chaser
      if (bot.def.secondary.type === 'loop' && bot.secondaryCooldown <= 0 && bot.underFireTimer > 0.6 && bot.position.y > 45) {
        _toTarget.copy(combatTarget.position).sub(bot.position).normalize();
        if (bot.forward.dot(_toTarget) < -0.3 && Math.random() < dt * 1.5) ctrl.fireSecondary = true;
      }

      // Caza guided missiles: fire on a lined-up target at medium range
      if (bot.def.ordnance?.type === 'missiles' && bot.ordnance > 0 && dist > 140 && dist < 480) {
        _toTarget.copy(combatTarget.position).sub(bot.position).normalize();
        if (bot.forward.dot(_toTarget) > 0.95 && Math.random() < dt * 0.4) ctrl.fireOrdnance = true;
      }
    } else if (st.mode === 'PATROL') {
      // Free roam: cruise between objectives at the pilot's own altitude, looking for fights
      st.patrolTimer -= dt;
      if (!st.patrolPoint || st.patrolTimer <= 0 || bot.position.distanceTo(st.patrolPoint) < 90) {
        if (world.freeMode) {
          const ang = Math.random() * Math.PI * 2;
          const rad = 110 + Math.random() * 340;
          st.patrolPoint = (st.patrolPoint || new THREE.Vector3()).set(
            Math.cos(ang) * rad,
            st.cruiseAlt + (Math.random() - 0.5) * 60,
            Math.sin(ang) * rad
          );
        } else {
          const b1 = world.bases[Math.floor(Math.random() * world.bases.length)];
          const b2 = world.bases[Math.floor(Math.random() * world.bases.length)];
          const t = Math.random();
          st.patrolPoint = (st.patrolPoint || new THREE.Vector3()).set(
            b1.position.x + (b2.position.x - b1.position.x) * t + (Math.random() - 0.5) * 260,
            st.cruiseAlt + (Math.random() - 0.5) * 60,
            b1.position.z + (b2.position.z - b1.position.z) * t + (Math.random() - 0.5) * 260
          );
        }
        st.patrolTimer = 9 + Math.random() * 8;
      }
      _desiredPos.copy(st.patrolPoint);
      ctrl.throttle = 0.3;
      if (!combatTarget) combatTarget = this._findNearestEnemy(bot, aircraftList, 360);
      if (combatTarget) {
        const dist = bot.position.distanceTo(combatTarget.position);
        const tHit = Math.min(1.2, dist / bot.def.primary.speed);
        _leadPos.copy(combatTarget.position).addScaledVector(combatTarget.velocity, tHit * 0.8);
        targetAimPos = _leadPos;
      }
    } else {
      // CAPTURE / DEFEND base orbit
      const base = st.objectiveBase || world.getForwardBase?.() || world.bases[0];
      const baseDist = Math.hypot(
        bot.position.x - base.position.x,
        bot.position.z - base.position.z
      );
      if (baseDist > base.radius * 0.92) {
        // Transit high at own cruise altitude; only descend for the final approach
        const approachY = baseDist > base.radius * 2.2 ? st.cruiseAlt : 80 + (bot.slotIndex % 3) * 14;
        _desiredPos.set(base.position.x, approachY, base.position.z);
        ctrl.throttle = 0.6;
        if (baseDist > 520 && bot.boostEnergy > 0.8) ctrl.boost = true;
      } else {
        // Orbit smoothly inside capture cylinder well below the 155m capture ceiling
        this._computeBaseOrbitPoint(bot, base, 64 + (bot.slotIndex % 3) * 16, _desiredPos);
        ctrl.throttle = -0.25;
      }

      // Ground-strike opportunity: Artillado strafes enemy base AA turrets when approaching!
      if (
        bot.classId === 'artillado' &&
        base.turretAlive &&
        base.owner !== TEAM.NEUTRAL &&
        base.owner !== bot.team &&
        baseDist < 290 &&
        baseDist > 75
      ) {
        targetAimPos = base.turretWorldPos;
      }

      // Opportunistic fire at nearby enemy inside line of sight even while capturing
      if (!targetAimPos) {
        if (!combatTarget) {
          combatTarget = this._findNearestEnemy(bot, aircraftList, 320);
        }
        if (combatTarget) {
          const dist = bot.position.distanceTo(combatTarget.position);
          const tHit = Math.min(1.2, dist / bot.def.primary.speed);
          _leadPos.copy(combatTarget.position).addScaledVector(combatTarget.velocity, tHit * 0.8);
          targetAimPos = _leadPos;
        }
      }
    }

    // Vertical fighting: every few seconds pick a climb, a dive or level flight, and ease into it,
    // so dogfights go up and down (yo-yos, zooms) instead of flat circles
    if (!isLandingApproach && (st.mode === 'DOGFIGHT' || st.mode === 'PATROL')) {
      st.vmTimer -= dt;
      if (st.vmTimer <= 0) {
        const r = Math.random();
        st.vmTarget = r < 0.38 ? 90 + Math.random() * 90 : r < 0.7 ? -(60 + Math.random() * 70) : 0;
        st.vmTimer = 3 + Math.random() * 4;
      }
      st.vmOffset += (st.vmTarget - st.vmOffset) * (1 - Math.exp(-1.2 * dt));
      _desiredPos.y += st.vmOffset;
    }

    // Gentle personal wander so formations never fly on rails (not during attacks / landing)
    if (!isLandingApproach && st.mode !== 'DOGFIGHT' && st.mode !== 'STRIKE') {
      const t = performance.now() * 0.001;
      _desiredPos.x += Math.sin(t * 0.23 + st.wanderSeed) * 45;
      _desiredPos.z += Math.cos(t * 0.19 + st.wanderSeed * 1.3) * 45;
      _desiredPos.y += Math.sin(t * 0.31 + st.wanderSeed * 0.7) * 18;
    }

    // Apply separation from very close friendly planes so squadrons look natural
    _sep.set(0, 0, 0);
    for (const other of aircraftList) {
      if (!other.alive || other === bot) continue;
      const dx = bot.position.x - other.position.x;
      const dy = bot.position.y - other.position.y;
      const dz = bot.position.z - other.position.z;
      const dSq = dx * dx + dy * dy + dz * dz;
      const minD = other.team === bot.team ? 26 : 18;
      if (dSq > 0.01 && dSq < minD * minD) {
        const inv = (minD - Math.sqrt(dSq)) / minD;
        _sep.x += dx * inv * 1.4;
        _sep.y += dy * inv * 0.8;
        _sep.z += dz * inv * 1.4;
      }
    }
    _desiredPos.add(_sep);

    // Clamp desired altitude into comfortable flight band (relaxed during intentional runway landing)
    if (!isLandingApproach) {
      const desiredGround = world.getGroundHeight(_desiredPos.x, _desiredPos.z, 18);
      _desiredPos.y = THREE.MathUtils.clamp(_desiredPos.y, Math.max(36, desiredGround + 28), WORLD.MAX_ALTITUDE - 60);
    }

    // Anti-camp avoidance: veer smoothly away from the opposing team's restricted spawn/supply zones
    const enemySupply = world.getEnemySupplyZone?.(bot.team, bot.position);
    if (enemySupply) {
      const distSupply = Math.hypot(
        bot.position.x - enemySupply.position.x,
        bot.position.z - enemySupply.position.z
      );
      const distCarrier = Math.hypot(
        bot.position.x - enemySupply.carrierPos.x,
        bot.position.z - enemySupply.carrierPos.z
      );
      if (distSupply < enemySupply.defenseRadius + 50 || distCarrier < enemySupply.defenseRadius + 50) {
        _desiredPos.set(0, 95, 0);
        ctrl.throttle = 1;
      }
    }

    // Steer toward _desiredPos
    _toTarget.copy(_desiredPos).sub(bot.position);
    const horizDist = Math.hypot(_toTarget.x, _toTarget.z);
    const desiredYaw = Math.atan2(-_toTarget.x, -_toTarget.z);
    const yawError = wrapAngle(desiredYaw - bot.yaw);
    const desiredPitch = Math.atan2(_toTarget.y, Math.max(12, horizDist));
    const pitchError = desiredPitch - bot.pitch;

    // Human-like stick: proportional, then eased toward the target input (no frame-to-frame snaps)
    const gain = st.mode === 'DOGFIGHT' || st.mode === 'STRIKE' ? 1.7 : 1.5; // difficulty -2 (was 2.0)
    const wantYaw = THREE.MathUtils.clamp(yawError * gain, -1, 1);
    const wantPitch = THREE.MathUtils.clamp(pitchError * (gain + 0.2), -1, 1);
    const ease = 1 - Math.exp(-(st.mode === 'DOGFIGHT' ? 4.2 : 3.5) * dt); // slower reactions (was 6)
    st.smYaw += (wantYaw - st.smYaw) * ease;
    st.smPitch += (wantPitch - st.smPitch) * ease;
    ctrl.yaw = st.smYaw;
    ctrl.pitch = st.smPitch;

    // Evasive weave if actively taking sustained fire
    if (bot.underFireTimer > 0.9 && st.mode !== 'DOGFIGHT') {
      ctrl.yaw = THREE.MathUtils.clamp(ctrl.yaw + Math.sin(performance.now() * 0.005 + bot.slotIndex) * 0.65, -1, 1);
      if (bot.def.secondary.type === 'loop' && bot.secondaryCooldown <= 0 && bot.position.y > 45 && Math.random() < dt * 0.8) {
        ctrl.fireSecondary = true;
      }
    }

    // Look-ahead terrain & ocean collision avoidance (bypassed only while gliding down onto own supply deck)
    if (!isLandingApproach) {
      _lookAhead.copy(bot.position).addScaledVector(bot.forward, bot.speed * 1.15);
      const groundHere = world.getGroundHeight(bot.position.x, bot.position.z, 12);
      const groundAhead = world.getGroundHeight(_lookAhead.x, _lookAhead.z, 16);
      const minSafeY = Math.max(groundHere, groundAhead) + 24;

      if (bot.position.y < minSafeY || _lookAhead.y < groundAhead + 16) {
        ctrl.pitch = 1.0;
        ctrl.throttle = 1;
      } else if (bot.position.y > WORLD.MAX_ALTITUDE - 30) {
        ctrl.pitch = -0.8;
      }
    } else if (bot.position.y < ownSupply.deckY + 2) {
      ctrl.pitch = 0.25;
    }

    // Firing checks (works against both enemy aircraft AND enemy base AA turrets)
    if (targetAimPos) {
      _toTarget.copy(targetAimPos).sub(bot.position);
      const dist = _toTarget.length();
      if (dist > 15 && dist < bot.def.primary.range * 0.92) {
        _toTarget.divideScalar(dist);
        const align = bot.forward.dot(_toTarget);
        if (align > 0.972 && st.burstOn) {
          ctrl.firePrimary = true;
        }
        // Secondary weapons (missiles / rockets)
        if (bot.secondaryCooldown <= 0 && align > 0.94) {
          if (combatTarget && bot.def.secondary.type === 'missile' && dist > 115 && dist < 410) {
            ctrl.fireSecondary = true;
          } else if (bot.def.secondary.type === 'rockets' && dist > 70 && dist < 290 && align > 0.975) {
            ctrl.fireSecondary = true;
          }
        }
      }
    }
  }

  _computeBaseOrbitPoint(bot, base, altitude, out) {
    const dx = bot.position.x - base.position.x;
    const dz = bot.position.z - base.position.z;
    const angle = Math.atan2(dz, dx) + bot.aiState.orbitSign * 0.72;
    const orbitR = base.radius * 0.62;
    out.set(
      base.position.x + Math.cos(angle) * orbitR,
      altitude,
      base.position.z + Math.sin(angle) * orbitR
    );
  }

  _findStrikeShip(bot) {
    if (!this.navalTargets) return null;
    const range = bot.classId === 'artillado' ? 700 : 380;
    let best = null;
    let bestD = range * range;
    for (const s of this.navalTargets) {
      if (!s.alive || s.team === bot.team) continue;
      if (s.type === 'sub' && s.revealTimer <= 0) continue;
      if (s.submerged && !(bot.classId === 'artillado' && bot.ordnance > 0 && s.revealTimer > 0 && !s.isCloaked?.())) continue;
      const dSq = bot.position.distanceToSquared(s.position);
      if (dSq < bestD) {
        bestD = dSq;
        best = s;
      }
    }
    return best;
  }

  _findNearestEnemy(bot, aircraftList, maxRange) {
    let best = null;
    let bestDistSq = maxRange * maxRange;
    for (const other of aircraftList) {
      if (!other.alive || other.team === bot.team || other.stealthTimer > 0) continue;
      const dSq = bot.position.distanceToSquared(other.position);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = other;
      }
    }
    return best;
  }

  _chooseDecision(bot, aircraftList, world, dominationTeam = TEAM.NEUTRAL) {
    const st = bot.aiState;
    const team = bot.team;
    const hpRatio = bot.hp / bot.maxHp;

    // Free Mode (10v10 pure open-sky dogfight, no islands/bases/ships): hunt enemy planes directly
    if (world?.freeMode) {
      st.objectiveBase = null;
      const target = this._findNearestEnemy(bot, aircraftList, 780);
      if (target) {
        st.mode = 'DOGFIGHT';
        st.target = target;
      } else {
        if (st.mode !== 'PATROL') st.patrolPoint = null;
        st.mode = 'PATROL';
        st.target = null;
      }
      return;
    }

    // 0. Urgent Total Domination Defense: if enemy holds all bases, rush nearest base to cancel 15s loss!
    if (dominationTeam !== TEAM.NEUTRAL && dominationTeam !== team) {
      let closestBase = world.bases[0];
      let bestD = Infinity;
      for (const b of world.bases) {
        const d = bot.position.distanceTo(b.position);
        if (d < bestD) {
          bestD = d;
          closestBase = b;
        }
      }
      st.mode = 'CAPTURE';
      st.objectiveBase = closestBase;
      st.target = null;
      return;
    }

    // 1. Low HP retreat to nearest friendly Supply Island (fast repair) or nearest owned base
    if (hpRatio < 0.42) {
      const ownSupply = world.getSupplyZone?.(team, bot.position);
      let bestSpot = ownSupply || null;
      let bestD = ownSupply ? bot.position.distanceTo(ownSupply.position) * 0.72 : Infinity;
      for (const b of world.bases) {
        if (b.owner !== team) continue;
        const d = bot.position.distanceTo(b.position);
        if (d < bestD) {
          bestD = d;
          bestSpot = b;
        }
      }
      if (bestSpot) {
        st.mode = 'REPAIR';
        st.objectiveBase = bestSpot;
        st.target = null;
        return;
      }
    }

    // 2. Score each base AND capturable Fleet Carrier for tactical importance
    const preferredIdx = bot.slotIndex % world.bases.length;
    let bestBase = world.getForwardBase?.() || world.bases[0];
    let bestBaseScore = -Infinity;

    const objectives = [...world.bases];
    if (world.carriers) {
      for (const c of world.carriers) {
        if (c.capturable) objectives.push(c);
      }
    }

    for (let i = 0; i < objectives.length; i++) {
      const b = objectives[i];
      const isCarrier = !!b.capturable;
      const dist = Math.hypot(bot.position.x - b.position.x, bot.position.z - b.position.z);
      let score = -dist * 0.0014;

      if (b.owner === TEAM.NEUTRAL) score += isCarrier ? 1.3 : 1.6;
      else if (b.owner !== team) score += isCarrier ? 1.05 : 1.3;
      else if (b.contested || (team === TEAM.BLUE ? b.redWeight > 0 : b.blueWeight > 0)) {
        score += isCarrier ? 1.6 : 2.1; // defend friendly objective under attack
      } else {
        score += 0.1;
      }

      if (b.id === 'C') score += 0.55; // Base C (Fortaleza) has high strategic value
      if (!isCarrier && i === preferredIdx) score += 0.85;
      if (isCarrier && bot.slotIndex % 4 === 3) score += 0.55; // Dedicated flank pilots contest Fleet Carriers!
      if (score > bestBaseScore) {
        bestBaseScore = score;
        bestBase = b;
      }
    }

    st.objectiveBase = bestBase;

    // 3. Evaluate enemy aircraft nearby based on class role
    const engageRange =
      bot.classId === 'caza'
        ? 420
        : bot.classId === 'artillado'
          ? 250
          : 230;

    let bestEnemy = null;
    let bestEnemyScore = -Infinity;

    const enemySupply = world.getEnemySupplyZone?.(team, bot.position);
    for (const enemy of aircraftList) {
      if (!enemy.alive || enemy.team === team) continue;
      // Never chase enemies into the opponent's protected spawn/supply zone!
      if (enemySupply && enemySupply.isInsideRestricted(enemy.position)) continue;
      const dist = bot.position.distanceTo(enemy.position);
      if (dist > engageRange) continue;

      let eScore = (engageRange - dist) / engageRange;
      // Prioritize enemies contesting our target base
      const dToBase = Math.hypot(
        enemy.position.x - bestBase.position.x,
        enemy.position.z - bestBase.position.z
      );
      if (dToBase < bestBase.radius * 1.4) eScore += 0.75;
      // Prioritize wounded targets
      if (enemy.hp < enemy.maxHp * 0.45) eScore += 0.4;
      // Prioritize enemy Enjambre / Artillado planes trying to capture
      if (enemy.classId === 'enjambre' || enemy.classId === 'artillado') eScore += 0.25;

      if (eScore > bestEnemyScore) {
        bestEnemyScore = eScore;
        bestEnemy = enemy;
      }
    }

    // Enjambre & Artillado favor capturing unless an enemy is close
    const wantsObjective =
      (bot.classId === 'enjambre' || bot.classId === 'artillado') &&
      (bestBase.owner !== team || bestBase.contested);

    // Naval strike: Artillado hunts ships; the rest only when no plane is worth chasing
    const ship = this._findStrikeShip(bot);
    const enemyClose = bestEnemy && bot.position.distanceTo(bestEnemy.position) < 200;
    if (ship && !enemyClose && (bot.classId === 'artillado' || !bestEnemy) && bot.slotIndex % 3 !== 1) {
      st.mode = 'STRIKE';
      st.target = ship;
      return;
    }

    if (bestEnemy && (!wantsObjective || bot.position.distanceTo(bestEnemy.position) < 165)) {
      st.mode = 'DOGFIGHT';
      st.target = bestEnemy;
      return;
    }

    // Free pilots (1 in 3, plus anyone when the objective is calm) roam high instead of
    // piling onto a base; contested/enemy bases still pull the capture classes in
    const objectiveHot = bestBase.contested || bestBase.owner !== team;
    const freePilot = bot.slotIndex % 3 === 2 && !(wantsObjective && bestBase.contested);
    if (freePilot || (!objectiveHot && bestBaseScore < 1.2)) {
      if (st.mode !== 'PATROL') st.patrolPoint = null;
      st.mode = 'PATROL';
      st.target = bestEnemy;
    } else {
      st.mode = 'CAPTURE';
      st.target = bestEnemy;
    }
  }
}
