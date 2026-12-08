import * as THREE from 'three';
import { CLASS_ORDER, TEAM_ROSTER_CLASSES } from './classes.js';
import { getTicketBleedRate, TEAM, WORLD, THEMES } from './constants.js';
import { World } from './world.js';
import { VoxelEffects } from './effects.js';
import { WeaponSystem } from './weapons.js';
import { Aircraft } from './aircraft.js';
import { BotAI } from './ai.js';
import { SoundEngine } from './audio.js';
import { HUD } from './hud.js';
import { NavalForces } from './naval.js';
import { crazyGames } from './crazygames.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

const _camTarget = new THREE.Vector3();
const _camDesiredPos = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _camUp = new THREE.Vector3();
const _worldUp = new THREE.Vector3(0, 1, 0);
const _toEnemy = new THREE.Vector3();
const _leadProj = new THREE.Vector3();
const _toHit = new THREE.Vector3();
const _shipFx = new THREE.Vector3();
const _rawAccel = new THREE.Vector3(); // scratch: raw lead offset
const wrapCam = (a) => (a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a);

export class GameEngine {
  constructor(container) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    // Graphics default to FAST mode (pixel ratio 1, no post-processing); G switches to HIGH
    this.fastMode = true;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 1, 7200);

    // Post-processing: HDR scene -> quarter-res selective bloom -> tone mapping + sRGB.
    const pr = this.renderer.getPixelRatio();
    const composerTarget = new THREE.WebGLRenderTarget(
      Math.floor(window.innerWidth * pr),
      Math.floor(window.innerHeight * pr),
      { type: THREE.HalfFloatType, samples: 2 }
    );
    this.composer = new EffectComposer(this.renderer, composerTarget);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(
        Math.max(1, Math.floor(window.innerWidth * 0.35)),
        Math.max(1, Math.floor(window.innerHeight * 0.35))
      ),
      0.62,
      0.38,
      1.0
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
    this._fpsFrames = 0;
    this._fpsTimer = 0;
    this._fpsValue = 60;

    this.world = new World(this.scene);
    this.effects = new VoxelEffects(this.scene);
    this.weapons = new WeaponSystem(this.scene, this.effects);
    this.ai = new BotAI();
    this.sound = new SoundEngine();
    this.naval = new NavalForces(this.scene, this.effects, this.weapons);
    this.ai.navalTargets = this.naval.ships;
    this.playerShip = null;
    this.navalCamYaw = 0;
    this.navalCamPitch = 0;
    this.pendingDive = false;
    this.playerStats = { kills: 0, assists: 0, deaths: 0, captures: 0, turretsDestroyed: 0 };

    this.aircraft = [];
    this.player = null;
    this.tickets = { [TEAM.BLUE]: WORLD.START_TICKETS, [TEAM.RED]: WORLD.START_TICKETS };
    this.bleedingTeam = TEAM.NEUTRAL;
    this.dominationTeam = TEAM.NEUTRAL;
    this.dominationTimer = WORLD.TOTAL_DOMINATION_TIME;
    this.finalPhase = false;
    this.winReason = 'tickets'; // 'tickets' | 'domination'
    this.spawnMode = 'carrier'; // 'carrier' | 'baseB'
    this.matchEnded = false;
    this.mode = 'menu'; // 'menu' | 'flying' | 'respawn' | 'ended'
    this.playerKillStreak = 0;
    this.lastPlayerKillTime = -99;

    // Camera state (plane chase camera smooths relative offset only, anchored to player.position for zero stutter)
    this.camPos = new THREE.Vector3(-220, 170, 260);
    this.camLook = new THREE.Vector3(0, 60, 0);
    this.camDir = new THREE.Vector3(0, 0, -1);
    this.camDist = 21;
    this.camSide = 0;
    this.camMouseX = 0;
    this.camMouseY = 0;
    this.camRoll = 0;
    this.smoothDt = 1 / 60;
    this.orbitAngle = 0.6;
    this.shakeTime = 0;
    this.shakeIntensity = 0;
    this.lastDeathPos = new THREE.Vector3(0, 80, 0);

    // Input state (direct mouse aiming: crosshair sits directly at mouse pointer)
    this.keys = new Set();
    this.invertY = false;
    this.sensitivity = 0.82;
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.mousePos = { x: window.innerWidth * 0.5, y: window.innerHeight * 0.5 };
    this.mouseNorm = { x: 0, y: 0 };
    this.aimRayDir = new THREE.Vector3(0, 0, -1);
    this.aimPoint = new THREE.Vector3(0, 60, -300);
    this.leadAssistActive = false;
    // Lead point shared by the guns and the HUD pip (the red circle is exactly where bullets go)
    this.leadInfo = { valid: false, point: new THREE.Vector3(), inRange: true };
    this._leadTarget = null;
    this._leadOffset = new THREE.Vector3();
    this.cloudMist = 0;
    this.pendingEvade = 0;
    this.scoreboardOpen = false;
    this.lockedTarget = null;
    this.lockStickyTimer = 0;
    this.gameMode = 'free';
    this.freeKills = { [TEAM.BLUE]: 0, [TEAM.RED]: 0 };
    this.playerName = this._loadSavedName();

    this.hud = new HUD({
      onDeploy: (classId, spawnMode) => this._deployPlayer(classId, spawnMode),
      onToggleInvert: () => {
        this.invertY = !this.invertY;
        return this.invertY;
      },
      onToggleMute: () => this.sound.toggleMute(),
      onToggleQuality: () => this._toggleQualityMode(),
      onPlayerNameChange: (raw) => this._setPlayerName(raw),
      onSelectGameMode: (mode) => this._applyGameMode(mode, false),
      onHomePlay: (mode) => this._startFromHome(mode),
      onGoHome: () => this._openHomeScreen(),
      onChangeSensitivity: (val) => {
        this.sensitivity = THREE.MathUtils.clamp(val, 0.4, 1.4);
        return this.sensitivity;
      },
      onOpenDeployMenu: () => this._openDeployMenu(),
      onDeployNaval: (unit) => this._deployNaval(unit),
      onRestartMatch: () => this.resetMatch()
    });

    this._createSquadrons();
    // Every unit that projectiles can hit: 20 planes + 14 ships
    this.allUnits = this.aircraft.concat(this.naval.ships);
    this._bindInput();
    this.hud.setPortalMode(crazyGames.isCrazyGames);
    crazyGames.init((isCg) => this.hud.setPortalMode(isCg));
    this.resetMatch(true);

    this.lastFrameTime = performance.now();
    this._raf = requestAnimationFrame((t) => this._loop(t));
  }

  _createSquadrons() {
    let uid = 1;

    // Blue Team: slot 0 is Player, slots 1..9 are allied bots
    for (let i = 0; i < WORLD.TEAM_SIZE; i++) {
      const isPlayer = i === 0;
      const callsign = isPlayer ? this.playerName : `AZ-${String(i + 1).padStart(2, '0')}`;
      const plane = new Aircraft({
        id: uid++,
        callsign,
        team: TEAM.BLUE,
        classId: TEAM_ROSTER_CLASSES[i % TEAM_ROSTER_CLASSES.length],
        isPlayer,
        slotIndex: i,
        scene: this.scene
      });
      this.aircraft.push(plane);
      if (isPlayer) this.player = plane;
    }

    // Red Team: 10 enemy bots
    for (let i = 0; i < WORLD.TEAM_SIZE; i++) {
      const callsign = `RJ-${String(i + 1).padStart(2, '0')}`;
      const plane = new Aircraft({
        id: uid++,
        callsign,
        team: TEAM.RED,
        classId: TEAM_ROSTER_CLASSES[i % TEAM_ROSTER_CLASSES.length],
        isPlayer: false,
        slotIndex: i,
        scene: this.scene
      });
      this.aircraft.push(plane);
    }
  }

  _loadSavedName() {
    try {
      const raw = (localStorage.getItem('wingline_nick') || '').trim().slice(0, 16);
      return raw || 'TÚ';
    } catch {
      return 'TÚ';
    }
  }

  _setPlayerName(raw) {
    const clean = String(raw || '').trim().slice(0, 16);
    this.playerName = clean || 'TÚ';
    if (this.player) this.player.callsign = this.playerName;
    if (this.playerShip) this.playerShip.playerName = this.playerName;
    try {
      if (clean) localStorage.setItem('wingline_nick', clean);
      else localStorage.removeItem('wingline_nick');
    } catch {}
  }

  _applyGameMode(mode, deployNow = false) {
    const next = mode === 'conquest' ? 'conquest' : 'free';
    const isFree = next === 'free';
    this.gameMode = next;
    this.world.setFreeMode(isFree);
    this.naval.setFreeMode(isFree, this.world);
    this.hud.setGameMode(next);
    this.weapons.clear();
    this.effects.clear();
    this.lockedTarget = null;
    this.freeKills[TEAM.BLUE] = 0;
    this.freeKills[TEAM.RED] = 0;
    this.tickets[TEAM.BLUE] = WORLD.START_TICKETS;
    this.tickets[TEAM.RED] = WORLD.START_TICKETS;
    this.bleedingTeam = TEAM.NEUTRAL;
    this.dominationTeam = TEAM.NEUTRAL;
    this.dominationTimer = WORLD.TOTAL_DOMINATION_TIME;
    this.finalPhase = false;
    this.matchEnded = false;
    this.playerKillStreak = 0;
    this.lastPlayerKillTime = -99;
    this.playerStats = { kills: 0, assists: 0, deaths: 0, captures: 0, turretsDestroyed: 0 };
    this._releaseShip();

    if (!isFree) this.world.resetBases();
    for (const a of this.aircraft) {
      a.kills = 0;
      a.assists = 0;
      a.deaths = 0;
      a.captures = 0;
      a.turretsDestroyed = 0;
      a.damageHistory?.clear();
      if (a.isPlayer) {
        if (!deployNow) a.hideForMenu();
      } else {
        a.spawn(this.world, 'carrier');
        a.aiState.target = null;
        a.aiState.patrolPoint = null;
      }
    }
  }

  _startFromHome(mode) {
    this.sound.unlock();
    const targetMode = mode === 'conquest' ? 'conquest' : 'free';
    if (targetMode !== this.gameMode) {
      this._applyGameMode(targetMode, false);
    }
    this.hud.hideHomeOverlay();
    this.mode = 'menu';
    document.body.classList.remove('is-flying');
    this.hud.setMenuView(targetMode === 'free' ? 'plane' : 'picker');
    this.hud.showDeployOverlay('start', 0, this.world.canForwardSpawn(TEAM.BLUE));
  }

  _openHomeScreen() {
    crazyGames.gameplayStop();
    this._releaseShip();
    if (this.player?.alive) this.player.hideForMenu();
    this.mode = 'home';
    document.body.classList.remove('is-flying');
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.scoreboardOpen = false;
    this.hud.setScoreboardVisible(false, []);
    this.hud.showHomeOverlay();
  }

  resetMatch(initial = false) {
    const isFree = this.gameMode === 'free';
    this.world.setFreeMode(isFree);
    this.naval.setFreeMode(isFree, this.world);
    this.hud.setGameMode(this.gameMode);
    this.hud.setPlayerNameInput(this.playerName === 'TÚ' ? '' : this.playerName);
    this.tickets[TEAM.BLUE] = WORLD.START_TICKETS;
    this.tickets[TEAM.RED] = WORLD.START_TICKETS;
    this.freeKills[TEAM.BLUE] = 0;
    this.freeKills[TEAM.RED] = 0;
    this.bleedingTeam = TEAM.NEUTRAL;
    this.dominationTeam = TEAM.NEUTRAL;
    this.dominationTimer = WORLD.TOTAL_DOMINATION_TIME;
    this.finalPhase = false;
    this.winReason = 'tickets';
    this.spawnMode = 'carrier';
    this.matchEnded = false;
    this.lockedTarget = null;
    this.playerKillStreak = 0;
    this.lastPlayerKillTime = -99;
    this.playerStats = { kills: 0, assists: 0, deaths: 0, captures: 0, turretsDestroyed: 0 };
    this.world.resetBases();
    // Random ambience every match: day, autumn sunset or night
    const themeNames = Object.keys(THEMES);
    const pick = themeNames[Math.floor(Math.random() * themeNames.length)];
    this.renderer.toneMappingExposure = this.world.applyTheme(pick);
    this.effects.setNightMode(pick === 'night');
    this.hud.setHomeThemeLabel(THEMES[pick].label);
    if (!initial) this.hud.showToast(`AMBIENTE: ${THEMES[pick].label}`, 2.6);
    this.weapons.clear();
    this.effects.clear();
    this.hud.hideMatchEnd();
    this._releaseShip();
    if (!isFree) this.naval.reset(this.world);
    this.hud.setMenuView(isFree ? 'plane' : 'picker');

    for (const a of this.aircraft) {
      a.kills = 0;
      a.assists = 0;
      a.deaths = 0;
      a.captures = 0;
      a.turretsDestroyed = 0;
      a.damageHistory?.clear();
      if (a.isPlayer) {
        a.callsign = this.playerName;
        a.hideForMenu();
      } else {
        a.spawn(this.world, 'carrier');
      }
    }

    if (initial) {
      this.mode = 'home';
      document.body.classList.remove('is-flying');
      this.hud.showHomeOverlay();
    } else {
      this.mode = 'menu';
      document.body.classList.remove('is-flying');
      this.hud.showDeployOverlay('start', 0, false);
      this.sound.unlock();
    }
  }

  _deployPlayer(classId, requestedSpawnMode = 'carrier') {
    if (this.matchEnded) return;
    if (this.mode === 'respawn' && this.player.respawnTimer > 0) return;

    this.sound.unlock();
    this._releaseShip();
    const wasAlive = this.player.alive;
    const classChanged = this.player.classId !== classId;
    const effectiveSpawn =
      requestedSpawnMode === 'baseB' && this.world.canForwardSpawn(TEAM.BLUE)
        ? 'baseB'
        : 'carrier';
    this.spawnMode = effectiveSpawn;

    if (!wasAlive || classChanged) {
      this.player.setClass(classId);
      this.player.spawn(this.world, effectiveSpawn);
      // Place chase camera immediately behind player to avoid jump
      this.camDir.copy(this.player.forward).normalize();
      this.camDist = this.player.classId === 'artillado' ? 25.5 : 20.5;
      this.camSide = 0;
      this.camMouseX = 0;
      this.camMouseY = 0;
      this.camRoll = 0;
      this.camPos
        .copy(this.player.position)
        .addScaledVector(this.camDir, -this.camDist);
      this.camPos.y += this.player.classId === 'artillado' ? 7.0 : 5.6;
      this.camLook.copy(this.camPos).addScaledVector(this.camDir, 340);
      this.camera.up.copy(_worldUp);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      this.camera.updateMatrixWorld();
      if (this.world.skyDome) {
        this.world.skyDome.position.set(this.camPos.x, 0, this.camPos.z);
      }
    }

    this.mode = 'flying';
    document.body.classList.add('is-flying');
    this.mousePos.x = window.innerWidth * 0.5;
    this.mousePos.y = window.innerHeight * 0.5;
    this.mouseNorm.x = 0;
    this.mouseNorm.y = 0;
    this.hud.hideDeployOverlay();
    crazyGames.gameplayStart();
  }

  // Enjambre sonar: reveals enemy submarines in a radius (radar, markers, and bombs/charges can find them)
  _sonarPing(plane, spec) {
    _shipFx.set(plane.position.x, 1.5, plane.position.z);
    this.effects.spawnEmpWave(_shipFx, spec.radius, 0x38d9a9);
    let found = 0;
    for (const s of this.naval.ships) {
      if (!s.alive || s.type !== 'sub' || s.team === plane.team) continue;
      const d = Math.hypot(s.position.x - plane.position.x, s.position.z - plane.position.z);
      if (d <= spec.radius) {
        s.revealTimer = Math.max(s.revealTimer, spec.duration);
        s.revealReason = 'radar'; // Enjambre detection: the only thing that exposes a dived sub
        found++;
      }
    }
    if (plane.isPlayer) {
      this.hud.pushBaseEventFeedback(
        'SONAR ENJAMBRE',
        found > 0 ? `${found} SUBMARINO${found > 1 ? 'S' : ''} DETECTADO${found > 1 ? 'S' : ''} · ${spec.duration}s` : 'SIN CONTACTOS EN EL ÁREA',
        'base'
      );
    }
  }

  _getScoreboardEntries() {
    const activeUnit = this.mode === 'naval' && this.playerShip ? this.playerShip : this.player;
    const playerTypeName =
      this.mode === 'naval' && this.playerShip
        ? this.playerShip.type === 'destroyer'
          ? `Destructor (${this.playerShip.playerSeat === 'gunner' ? 'AA' : 'Cap.'})`
          : this.playerShip.def.name
        : this.player.def.name;

    const entries = [
      {
        team: TEAM.BLUE,
        callsign: this.playerName || 'TÚ',
        unitName: playerTypeName,
        kills: this.playerStats.kills,
        assists: this.playerStats.assists,
        deaths: this.playerStats.deaths,
        captures: this.playerStats.captures,
        isPlayer: true,
        alive: !!activeUnit?.alive
      }
    ];

    for (const a of this.aircraft) {
      if (a.isPlayer) continue;
      entries.push({
        team: a.team,
        callsign: a.callsign,
        unitName: a.def.name,
        kills: a.kills,
        assists: a.assists || 0,
        deaths: a.deaths,
        captures: a.captures,
        isPlayer: false,
        alive: a.alive
      });
    }

    if (this.gameMode !== 'free') {
      for (const s of this.naval.ships) {
        entries.push({
          team: s.team,
          callsign: s.baseCallsign,
          unitName: s.def.name,
          kills: s.kills,
          assists: s.assists || 0,
          deaths: s.deaths,
          captures: s.captures,
          isPlayer: false,
          alive: s.alive,
          isNaval: true
        });
      }
    }

    return entries;
  }

  _releaseShip() {
    const s = this.playerShip;
    if (!s) return;
    s.isPlayer = false;
    s.playerSeat = null;
    s.controls.firePrimary = false;
    s.controls.fireSecondary = false;
    s.ai.retarget = 0;
    this.playerShip = null;
  }

  _deployNaval(unit) {
    if (this.gameMode === 'free' || this.matchEnded) return;
    if (this.mode === 'respawn' && this.player.respawnTimer > 0) return;
    this.sound.unlock();
    const type = unit.startsWith('destroyer') ? 'destroyer' : unit;
    const seat = unit === 'destroyer-gunner' ? 'gunner' : 'captain';
    const ship = this.naval.pickShipForPlayer(TEAM.BLUE, type, this.playerShip);
    if (!ship) {
      this.hud.showToast('UNIDAD NO DISPONIBLE · ESPERA A QUE REAPAREZCA', 1.8);
      return;
    }
    if (this.playerShip && this.playerShip !== ship) this._releaseShip();
    if (this.player.alive) this.player.hideForMenu();
    ship.isPlayer = true;
    ship.playerName = this.playerName;
    ship.playerSeat = seat;
    // Start moving smoothly if boarding a stationary ship so you jump straight into the action
    ship.throttleSet = ship.speed < 6 ? 0.65 : THREE.MathUtils.clamp(ship.controls.throttle, 0.25, 1);
    this.playerShip = ship;

    this.mode = 'naval';
    document.body.classList.add('is-flying');
    this.mousePos.x = window.innerWidth * 0.5;
    this.mousePos.y = window.innerHeight * 0.44;
    this.navalCamYaw = 0;
    this.navalCamPitch = 0;
    this.camPos
      .copy(ship.position)
      .addScaledVector(ship.forward, -ship.def.camDist)
      .add(new THREE.Vector3(0, ship.def.camHeight, 0));
    this.hud.hideDeployOverlay();
    this.hud.setNavalMode(true);
    crazyGames.gameplayStart();
    const seatLabel = type === 'destroyer' ? (seat === 'gunner' ? ' · ARTILLERO' : ' · CAPITÁN') : '';
    const extraHint =
      type === 'destroyer' && seat === 'captain'
        ? ' · TANQUE Y ESCOLTA · CLIC DER. ANDANADA · F CARGAS'
        : type === 'boat'
          ? ' · CAPTURA BASES · F / CLIC DER. COHETES'
          : type === 'sub'
            ? ' · ANTIBUQUE SIGILOSO · F / CLIC DER. SALVA DOBLE'
            : '';
    this.hud.showToast(`A BORDO: ${ship.def.name.toUpperCase()}${seatLabel}${extraHint}`, 2.1);
  }

  _applyNavalInput(dt) {
    const s = this.playerShip;
    const c = s.controls;
    this._updateMouseAimRay();
    const o = this.camera.position;
    const d = this.aimRayDir;

    // Surface aim: where the mouse ray meets the sea (or far along the ray when aiming at the sky)
    let t = 900;
    if (d.y < -0.004) t = Math.min(900, (o.y - 1.5) / -d.y);
    s.aimPoint.copy(o).addScaledVector(d, t);
    // Anti-air aim: a point along the ray at flak distance (or the water if it is closer)
    s.aaAimPoint.copy(o).addScaledVector(d, Math.min(t, 360));

    // Naval ballistic lead assist when hovering near locked target's lead pip!
    if (this.leadAssistActive && this.lockedTarget && this.lockedTarget.alive) {
      if (s.type === 'destroyer' && s.playerSeat === 'gunner') {
        s.aaAimPoint.copy(this.aimPoint);
      } else {
        s.aimPoint.copy(this.aimPoint);
      }
    }

    const gunner = s.type === 'destroyer' && s.playerSeat === 'gunner';
    if (!gunner) {
      const wDown = this.keys.has('KeyW');
      const sDown = this.keys.has('KeyS');
      const boostDown = s.type !== 'sub' && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'));
      if (wDown) {
        const rate = s.throttleSet < 0 ? 5.2 : 3.4;
        s.throttleSet = Math.min(1, s.throttleSet + dt * rate);
      } else if (sDown) {
        const rate = s.throttleSet > 0 ? 5.2 : 3.4;
        s.throttleSet = Math.max(-1, s.throttleSet - dt * rate);
      }
      if (boostDown && s.throttleSet < 0.85) {
        s.throttleSet = Math.min(1, Math.max(0.45, s.throttleSet + dt * 4.5));
      }
      if (this.keys.has('KeyX')) s.throttleSet = 0;
      if (!wDown && !sDown && Math.abs(s.throttleSet) < 0.06) s.throttleSet = 0;
      c.throttle = s.throttleSet;
      let rudder = 0;
      if (this.keys.has('KeyA')) rudder += 1;
      if (this.keys.has('KeyD')) rudder -= 1;
      c.rudder = rudder;
      c.boost = boostDown;
    } else {
      c.boost = false;
    }
    c.firePrimary = this.mouseDownLeft || this.keys.has('Space');
    c.fireSecondary = s.type === 'destroyer' ? this.keys.has('KeyF') : this.mouseDownRight || this.keys.has('KeyF');
    c.fireTertiary = s.type === 'destroyer' && this.mouseDownRight;
    if (this.pendingDive && s.type === 'sub') {
      s.wantDive = !s.wantDive;
      // Dive splash; an attack reveal keeps running and fades out a few seconds after diving
      if (s.wantDive) {
        this.effects.spawnWaterSplash(s.position.clone().setY(0.5), 10);
      }
    }
    this.pendingDive = false;
    this.pendingEvade = 0;

    // Free-look: Q / E, edge pan, or R to recenter behind bow
    if (this.keys.has('KeyR')) {
      this.navalCamYaw *= Math.max(0, 1 - dt * 8);
    } else {
      let look = 0;
      if (this.keys.has('KeyQ')) look += 1;
      if (this.keys.has('KeyE')) look -= 1;
      // Aim-follow camera: the view starts turning as soon as the cursor leaves the central half of
      // the screen (was only the outer 12%), with an eased ramp, so aiming broadside or astern
      // no longer needs Q / E
      const ex = Math.abs(this.mouseNorm.x);
      if (ex > 0.5) {
        const k = (ex - 0.5) / 0.5;
        look -= Math.sign(this.mouseNorm.x) * k * k * 1.35;
      }
      this.navalCamYaw = wrapCam(this.navalCamYaw + look * 2.25 * dt);
    }
    // Smooth vertical camera tilt following mouse Y (crucial for Destroyer AA & horizon scanning!)
    const targetPitch = gunner
      ? THREE.MathUtils.clamp(this.mouseNorm.y * 0.72 + 0.18, -0.05, 0.85)
      : THREE.MathUtils.clamp(this.mouseNorm.y * 0.28, -0.18, 0.28);
    this.navalCamPitch += (targetPitch - this.navalCamPitch) * Math.min(1, dt * 6);
  }

  _toggleQualityMode() {
    this.fastMode = !this.fastMode;
    const pr = this.fastMode ? 1 : Math.min(window.devicePixelRatio || 1, 1.25);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.composer.setSize(window.innerWidth, window.innerHeight);
    this.hud.setQualityLabel(this.fastMode, this._fpsValue);
    this.hud.showToast(this.fastMode ? 'GRÁFICOS: RÁPIDO (MÁX. FPS)' : 'GRÁFICOS: ALTO', 1.6);
    return this.fastMode;
  }

  _openDeployMenu() {
    if (this.matchEnded || this.mode === 'home') return;
    if (this.mode === 'naval') {
      crazyGames.gameplayStop();
      this.mode = 'menu';
      document.body.classList.remove('is-flying');
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
      this.hud.showDeployOverlay('pause', 0, this.world.canForwardSpawn(TEAM.BLUE));
      this.hud.setMenuView('picker');
      return;
    }
    if (this.mode === 'menu' && this.playerShip && this.playerShip.alive) {
      const s = this.playerShip;
      this._deployNaval(s.type === 'destroyer' ? `destroyer-${s.playerSeat}` : s.type);
      return;
    }
    if (this.mode === 'flying') {
      crazyGames.gameplayStop();
      this.mode = 'menu';
      document.body.classList.remove('is-flying');
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
      this.hud.setMenuView(this.gameMode === 'free' ? 'plane' : 'picker');
      this.hud.showDeployOverlay('pause', 0, this.world.canForwardSpawn(TEAM.BLUE));
    } else if (this.mode === 'menu' && this.player.alive) {
      this._deployPlayer(this.hud.selectedClassId, this.hud.selectedSpawnMode);
    }
  }

  _bindInput() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.composer.setSize(window.innerWidth, window.innerHeight);
      this.bloomPass.setSize(
        Math.max(1, Math.floor(window.innerWidth * 0.35)),
        Math.max(1, Math.floor(window.innerHeight * 0.35))
      );
      this.hud.resize();
    });

    window.addEventListener('keydown', (e) => {
      // Allow typing freely inside the Home nickname input without firing game hotkeys
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
        if (e.code === 'Enter' && this.mode === 'home') {
          e.preventDefault();
          this._startFromHome(this.hud.selectedGameMode);
        }
        return;
      }

      if (this.mode === 'home') {
        if (this.hud.isFundingModalOpen()) {
          if (e.code === 'Escape') {
            e.preventDefault();
            this.hud.closeFundingModal();
          }
          return;
        }
        if (e.code === 'Enter') {
          e.preventDefault();
          this._startFromHome(this.hud.selectedGameMode);
        }
        return;
      }

      if (
        e.code === 'Space' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight'
      ) {
        e.preventDefault();
      }

      if (e.code === 'Tab') {
        e.preventDefault();
        this.scoreboardOpen = true;
        this.hud.setScoreboardVisible(true, this._getScoreboardEntries());
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        this._openDeployMenu();
        return;
      }

      if (e.code === 'KeyI') {
        this.invertY = !this.invertY;
        this.hud.setInvertLabel(this.invertY);
        this.hud.showToast(this.invertY ? 'EJE Y: INVERTIDO' : 'EJE Y: NORMAL', 1.4);
        return;
      }

      if (e.code === 'KeyM') {
        const muted = this.sound.toggleMute();
        this.hud.setMuteLabel(muted);
        return;
      }

      if (e.code === 'KeyG') {
        this._toggleQualityMode();
        return;
      }

      if (e.code === 'KeyN') {
        const wide = this.hud.toggleRadarZoom();
        this.hud.showToast(wide ? 'MINIMAPA: VISTA COMPLETA' : 'MINIMAPA: ZOOM TÁCTICO', 1.3);
        return;
      }

      // Quick class selection while in deploy / respawn menu
      if (this.mode === 'menu' || this.mode === 'respawn') {
        if (e.code === 'ArrowLeft') this.hud.stepClass(-1);
        if (e.code === 'ArrowRight') this.hud.stepClass(1);
        if (e.code.startsWith('Digit')) {
          const idx = Number(e.code.slice(5)) - 1;
          if (idx >= 0 && idx < CLASS_ORDER.length) {
            this.hud.selectClass(CLASS_ORDER[idx]);
          }
        }
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          this._deployPlayer(this.hud.selectedClassId, this.hud.selectedSpawnMode);
        }
        return;
      }

      if (this.mode === 'naval' && (e.code === 'ShiftLeft' || e.code === 'ShiftRight') && !e.repeat) {
        this.pendingDive = true;
      }
      if (e.code === 'KeyQ') this.pendingEvade = -1;
      if (e.code === 'KeyE') this.pendingEvade = 1;

      this.keys.add(e.code);
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'Tab') {
        this.scoreboardOpen = false;
        this.hud.setScoreboardVisible(false, this._getScoreboardEntries());
        return;
      }
      this.keys.delete(e.code);
    });

    window.addEventListener('mousemove', (e) => {
      this.mousePos.x = e.clientX;
      this.mousePos.y = e.clientY;
    });

    window.addEventListener('mouseleave', () => {
      this.mousePos.x = window.innerWidth * 0.5;
      this.mousePos.y = window.innerHeight * 0.5;
      this.mouseNorm.x = 0;
      this.mouseNorm.y = 0;
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
    });

    window.addEventListener('mousedown', (e) => {
      if (this.mode !== 'flying' && this.mode !== 'naval') return;
      if (e.target.closest('button') || e.target.closest('#settings-popover')) return;
      this.sound.unlock();
      if (e.button === 0) this.mouseDownLeft = true;
      if (e.button === 2) this.mouseDownRight = true;
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseDownLeft = false;
      if (e.button === 2) this.mouseDownRight = false;
    });

    window.addEventListener('contextmenu', (e) => {
      if (this.mode === 'flying' || this.mode === 'naval') e.preventDefault();
    });

    const releaseFocusInputs = () => {
      this.keys.clear();
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
      this.scoreboardOpen = false;
      this.hud.setScoreboardVisible(false, []);
    };

    window.addEventListener('blur', () => {
      releaseFocusInputs();
      this.sound.setBackgroundSuspended(true);
    });

    window.addEventListener('focus', () => {
      if (!document.hidden) this.sound.setBackgroundSuspended(false);
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        releaseFocusInputs();
        this.sound.setBackgroundSuspended(true);
      } else {
        this.sound.setBackgroundSuspended(false);
      }
    });
  }

  _updateMouseAimRay() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const ndcX = (this.mousePos.x / w) * 2 - 1;
    const ndcY = -(this.mousePos.y / h) * 2 + 1;
    this.mouseNorm.x = ndcX;
    this.mouseNorm.y = ndcY;

    this.aimRayDir.set(ndcX, ndcY, 0.5);
    this.aimRayDir.unproject(this.camera);
    this.aimRayDir.sub(this.camera.position).normalize();

    // Smart ballistic lead-pip convergence assist when crosshair hovers near locked target's lead circle!
    this.leadAssistActive = false;
    this.leadInfo.valid = false;
    const activePlayer = this.mode === 'naval' ? this.playerShip : this.player;
    if (activePlayer && activePlayer.alive && this.lockedTarget && this.lockedTarget.alive) {
      const gunner = activePlayer.isShip && activePlayer.type === 'destroyer' && activePlayer.playerSeat === 'gunner';
      const weapon = activePlayer.isShip
        ? gunner
          ? activePlayer.def.aa
          : activePlayer.def.main || activePlayer.def.primary
        : activePlayer.def.primary;
      const projSpeed = gunner ? activePlayer.def.aa.speed : activePlayer.def.primary.speed;
      const dist = activePlayer.position.distanceTo(this.lockedTarget.position);
      const leadWorld = this._solveLead(activePlayer, this.lockedTarget, projSpeed, _toEnemy);
      if (this.lockedTarget.isShip) leadWorld.y = Math.max(1.8, leadWorld.y + 1.8);
      this.leadInfo.valid = true;
      this.leadInfo.point.copy(leadWorld);
      // Out of gun range -> the HUD dims the pip (Caza locks at 650m but its guns reach 480m)
      this.leadInfo.inRange = !weapon?.range || activePlayer.position.distanceTo(leadWorld) <= weapon.range * 1.02;
      const leadProj = _leadProj.copy(leadWorld).project(this.camera);
      if (leadProj.z < 1) {
        const lx = (leadProj.x * 0.5 + 0.5) * w;
        const ly = (-leadProj.y * 0.5 + 0.5) * h;
        const pxDist = Math.hypot(lx - this.mousePos.x, ly - this.mousePos.y);
        // Wider snap so "cursor on the red circle" reliably engages the assist
        if (pxDist < (activePlayer.isShip ? 46 : 48)) {
          this.aimPoint.copy(leadWorld);
          this.leadAssistActive = true;
          return;
        }
      }
      // A) Parallax fix: converge at the locked target's real depth ALONG THE CURSOR RAY (from the
      // camera, which sits behind/above the guns), so bullets cross the cursor right at the enemy
      _leadProj.copy(this.lockedTarget.position).sub(this.camera.position);
      const along = _leadProj.dot(this.aimRayDir);
      const convergeDist = THREE.MathUtils.clamp(along > 0 ? along : dist, 60, 620);
      this.aimPoint.copy(this.camera.position).addScaledVector(this.aimRayDir, convergeDist);
      return;
    }

    // A) No lock: converge on whatever is under the cursor (the sea surface), not a fixed 360m.
    // Aiming at open sky keeps a medium default range.
    let rayDist = 360;
    const d = this.aimRayDir;
    if (d.y < -0.02) rayDist = THREE.MathUtils.clamp(this.camera.position.y / -d.y, 60, 620);
    this.aimPoint.copy(this.camera.position).addScaledVector(this.aimRayDir, rayDist);
  }

  // Stable lead: straight-line intercept (iterated time of flight), and the lead OFFSET is
  // smoothed so the red circle glides with the target instead of twitching every time the
  // enemy rolls or jinks. Guns and HUD pip use this same point.
  _solveLead(shooter, target, speed, out) {
    // Plane rounds inherit the plane's velocity, so the time of flight is measured in the frame
    // that moves with the shooter (same compensation the guns use)
    const sv = !shooter.isShip && shooter.velocity ? shooter.velocity : null;
    let t = shooter.position.distanceTo(target.position) / speed;
    for (let i = 0; i < 3; i++) {
      out.copy(target.position).addScaledVector(target.velocity, t);
      if (sv) out.addScaledVector(sv, -t);
      t = shooter.position.distanceTo(out) / speed;
      if (sv) out.addScaledVector(sv, t);
    }
    if (sv) out.copy(target.position).addScaledVector(target.velocity, t);
    _rawAccel.copy(out).sub(target.position); // raw lead offset
    if (target !== this._leadTarget) {
      this._leadTarget = target;
      this._leadOffset.copy(_rawAccel);
    } else {
      const dt = Math.min(0.035, this.smoothDt || 0.016);
      this._leadOffset.lerp(_rawAccel, 1 - Math.exp(-6 * dt));
    }
    return out.copy(target.position).add(this._leadOffset);
  }

  _applyPlayerInput() {
    const ctrl = this.player.controls;
    this._updateMouseAimRay();

    // Balanced progressive mouse steering (precise fine aim near center, full turn at edges)
    const shapeAxis = (v, exp) => {
      const dead = 0.032;
      const av = Math.abs(v);
      if (av <= dead) return 0;
      const scaled = THREE.MathUtils.clamp((av - dead) / (0.86 - dead), 0, 1);
      return Math.sign(v) * Math.pow(scaled, exp);
    };

    const sens = this.sensitivity;
    let yaw = -shapeAxis(this.mouseNorm.x, 1.42) * sens;
    let pitch = shapeAxis(this.mouseNorm.y, 1.38) * sens * (this.invertY ? -1 : 1);

    // Optional arrow key steering support
    if (this.keys.has('ArrowLeft')) yaw = 1;
    if (this.keys.has('ArrowRight')) yaw = -1;
    if (this.keys.has('ArrowUp')) pitch = this.invertY ? -1 : 1;
    if (this.keys.has('ArrowDown')) pitch = this.invertY ? 1 : -1;

    let roll = 0;
    if (this.keys.has('KeyA')) roll += 1;
    if (this.keys.has('KeyD')) roll -= 1;

    let throttle = 0;
    if (this.keys.has('KeyW')) throttle += 1;
    if (this.keys.has('KeyS')) throttle -= 1;

    ctrl.yaw = THREE.MathUtils.clamp(yaw, -1, 1);
    ctrl.pitch = THREE.MathUtils.clamp(pitch, -1, 1);
    ctrl.roll = roll;
    ctrl.throttle = throttle;
    ctrl.boost = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    ctrl.firePrimary = this.mouseDownLeft || this.keys.has('Space');
    ctrl.fireSecondary = this.keys.has('KeyF');
    ctrl.fireOrdnance = this.mouseDownRight;
    ctrl.evade = this.pendingEvade;
    this.pendingEvade = 0;
  }

  _findLockedTarget(dt = 0.016) {
    const isNaval = this.mode === 'naval' && this.playerShip && this.playerShip.alive;
    const active = isNaval ? this.playerShip : this.player;
    if (!active || !active.alive) return null;

    const perks = this.world.getTeamPerks(active.team);
    const isAAGunner = isNaval && active.type === 'destroyer' && active.playerSeat === 'gunner';
    // Caza can lock enemy aircraft up to 650m (great for its guided missiles & fast intercepts!)
    const planeLockRange =
      active.classId === 'caza' ? 650 : active.def.primary.range;
    const maxDist = isNaval
      ? isAAGunner
        ? active.def.aa.range
        : active.type === 'sub'
          ? active.def.torpedo.range
          : active.def.main.range
      : planeLockRange;
    const minDot = isNaval ? 0.84 : perks.radar ? 0.78 : 0.8;

    let best = null;
    let bestScore = Infinity;

    const candidates = isNaval
      ? isAAGunner
        ? this.aircraft
        : this.naval.ships
      : this.allUnits;

    for (const u of candidates) {
      if (!u.alive || u.team === active.team || u.stealthTimer > 0) continue;
      if (u.isShip && u.type === 'sub' && u.revealTimer <= 0) continue;
      if (isNaval && active.type === 'sub' && u.isShip && u.submerged && u.depth > 0.72) continue;
      _toEnemy.copy(u.position).sub(this.camera.position);
      const dist = _toEnemy.length();
      if (dist > maxDist || dist < 14) continue;
      _toEnemy.divideScalar(dist);
      const dot = this.aimRayDir.dot(_toEnemy);
      if (dot < minDot) continue;
      // In planes, prefer enemy planes slightly when a ship and plane overlap
      const shipBias = !isNaval && u.isShip ? 40 : 0;
      const stickyBonus = u === this.lockedTarget ? -28 : 0;
      const score = (1 - dot) * 520 + dist * 0.28 + shipBias + stickyBonus;
      if (score < bestScore) {
        bestScore = score;
        best = u;
      }
    }

    if (best) {
      this.lockStickyTimer = 0.35;
      return best;
    }

    // Brief sticky lock so the red lead indicator never flickers out during tight fighter turns
    if (this.lockedTarget && this.lockedTarget.alive && this.lockStickyTimer > 0) {
      this.lockStickyTimer -= dt;
      const u = this.lockedTarget;
      const hidden = u.stealthTimer > 0 || (u.isShip && u.type === 'sub' && u.revealTimer <= 0);
      if (!hidden) {
        _toEnemy.copy(u.position).sub(this.camera.position);
        const dist = _toEnemy.length();
        if (dist <= maxDist * 1.08 && dist >= 14) {
          _toEnemy.divideScalar(dist);
          if (this.aimRayDir.dot(_toEnemy) > minDot - 0.14) {
            return u;
          }
        }
      }
    }
    this.lockStickyTimer = 0;
    return null;
  }

  _drainTickets(teamId, amount) {
    if (this.gameMode === 'free' || this.matchEnded || (teamId !== TEAM.BLUE && teamId !== TEAM.RED)) return;
    this.tickets[teamId] = Math.max(0, this.tickets[teamId] - amount);
  }

  _finishMatch(winnerTeam, reason = 'tickets') {
    if (this.gameMode === 'free' || this.matchEnded) return;
    this.matchEnded = true;
    this.winReason = reason;
    this.mode = 'ended';
    document.body.classList.remove('is-flying');
    crazyGames.gameplayStop();
    if (winnerTeam === TEAM.BLUE) crazyGames.happytime();
    this.hud.showMatchEnd(winnerTeam, this.tickets, this.playerStats, reason);
  }

  _handleCarrierEvent(carrier, eventType, teamId, prevOwner, extra) {
    if (eventType === 'tick') {
      if (
        this.player.alive &&
        teamId === TEAM.BLUE &&
        carrier.hasAircraftPresence(this.player.id).active
      ) {
        this.sound.playCaptureTick(extra);
      }
      return;
    }

    if (eventType === 'flyby') {
      if (extra?.source?.isPlayer && teamId === TEAM.BLUE) {
        this.sound.playCaptureTick(3);
        this.hud.pushBaseEventFeedback(
          `PASADA ${carrier.name.toUpperCase()}`,
          `+${Math.round((extra.delta || 0.22) * 100)}% CAPTURA`,
          'base'
        );
      }
      return;
    }

    if (eventType === 'neutralized') {
      if (prevOwner === TEAM.BLUE) {
        this.hud.showToast(`${carrier.name.toUpperCase()} NEUTRALIZADO · RECARGA PERDIDA`, 2.2);
      } else if (this.player.alive && carrier.hasAircraftPresence(this.player.id).active) {
        this.hud.pushBaseEventFeedback(
          `${carrier.name.toUpperCase()} NEUTRALIZADO`,
          'SIGUE PARA CAPTURAR RECARGA',
          'base'
        );
      }
      return;
    }

    if (eventType === 'captured') {
      const enemyTeam = teamId === TEAM.BLUE ? TEAM.RED : TEAM.BLUE;
      this._drainTickets(enemyTeam, WORLD.CARRIER_CAPTURE_TICKET_LOSS);
      const friendly = teamId === TEAM.BLUE;
      this.sound.playBaseEvent(friendly);

      if (friendly) {
        if (this.player.alive && carrier.hasAircraftPresence(this.player.id).active) {
          this.hud.pushBaseEventFeedback(
            `${carrier.name.toUpperCase()} CAPTURADO`,
            'NUEVO PUNTO DE RECARGA Y VIDA ACTIVO',
            'base'
          );
        } else {
          this.hud.showToast(
            `AZUL CAPTURÓ ${carrier.name.toUpperCase()} · NUEVO PUNTO DE RECARGA`,
            2.4
          );
        }
      } else {
        this.hud.showToast(`ROJO CAPTURÓ ${carrier.name.toUpperCase()}`, 2.2);
      }
    }
  }

  _handleBaseEvent(base, eventType, teamId, prevOwner, extra) {
    const activeUnit = this.mode === 'naval' && this.playerShip?.alive ? this.playerShip : this.player;
    const playerActive = !!(activeUnit && activeUnit.alive);

    if (eventType === 'tick') {
      if (
        playerActive &&
        teamId === TEAM.BLUE &&
        base.hasAircraftPresence(activeUnit.id).active
      ) {
        this.sound.playCaptureTick(extra);
      }
      return;
    }

    if (eventType === 'impulse') {
      if (extra?.source?.isPlayer && teamId === TEAM.BLUE) {
        const pct = Math.max(1, Math.round(extra.delta * 100));
        if (extra.reason === 'flyby') {
          this.sound.playCaptureTick(3);
          this.hud.pushBaseEventFeedback(`PASADA BASE ${base.id}`, `+${pct}% CAPTURA`, 'base');
        } else if (extra.reason === 'kill') {
          this.sound.playCaptureTick(2);
          this.hud.pushBaseEventFeedback(`DOMINIO BASE ${base.id}`, `+${pct}% POR DERRIBO`, 'base');
        }
      }
      return;
    }

    if (eventType === 'neutralized') {
      this._drainTickets(prevOwner, WORLD.NEUTRALIZE_TICKET_LOSS);
      if (prevOwner === TEAM.BLUE) {
        this.hud.showToast(`BASE ${base.id} NEUTRALIZADA · PERDIMOS ${base.perk.short}`, 2.1);
      } else if (playerActive) {
        const dx = activeUnit.position.x - base.position.x;
        const dz = activeUnit.position.z - base.position.z;
        const nearBase =
          base.hasAircraftPresence(activeUnit.id).active ||
          dx * dx + dz * dz <= WORLD.BASE_KILL_CAPTURE_RADIUS * WORLD.BASE_KILL_CAPTURE_RADIUS;
        if (nearBase) {
          this.hud.pushBaseEventFeedback(
            `BASE ${base.id} NEUTRALIZADA`,
            `-${WORLD.NEUTRALIZE_TICKET_LOSS} TICKETS RIVAL`,
            'base'
          );
        }
      }
      return;
    }

    if (eventType === 'captured') {
      if (extra?.playerCredited) {
        this.playerStats.captures += 1;
        this.player.captures = this.playerStats.captures;
      }
      const enemyTeam = teamId === TEAM.BLUE ? TEAM.RED : TEAM.BLUE;
      this._drainTickets(enemyTeam, WORLD.CAPTURE_TICKET_LOSS);
      const friendly = teamId === TEAM.BLUE;
      this.sound.playBaseEvent(friendly);

      if (friendly && playerActive) {
        const dx = activeUnit.position.x - base.position.x;
        const dz = activeUnit.position.z - base.position.z;
        const nearBase =
          base.hasAircraftPresence(activeUnit.id).active ||
          dx * dx + dz * dz <= WORLD.BASE_KILL_CAPTURE_RADIUS * WORLD.BASE_KILL_CAPTURE_RADIUS;
        if (nearBase) {
          this.hud.pushBaseCaptureFeedback(
            base.id,
            base.name,
            WORLD.CAPTURE_TICKET_LOSS,
            base.perk.short
          );
        } else {
          this.hud.showToast(
            `AZUL CAPTURÓ ${base.id} (${base.perk.short} ACTIVO) · -${WORLD.CAPTURE_TICKET_LOSS} RIVAL`,
            2.4
          );
        }
      } else if (friendly) {
        this.hud.showToast(
          `AZUL CAPTURÓ ${base.id} (${base.perk.short} ACTIVO) · -${WORLD.CAPTURE_TICKET_LOSS} RIVAL`,
          2.4
        );
      } else {
        this.hud.showToast(`ROJO CAPTURÓ BASE ${base.id} (${base.name.toUpperCase()})`, 2.2);
      }
    }
  }

  _handleStructureDamage(attacker, base, damage) {
    const prevOwner = base.owner;
    const prevHp = base.turretHp;
    const destroyed = base.damageTurret(damage, this.effects);
    const actualDmg = Math.max(0, prevHp - base.turretHp);
    if (attacker && attacker.isPlayer && (destroyed || actualDmg > 0)) {
      this.hud.triggerHitmarker(destroyed);
      this.sound.playHit(destroyed, 1, {
        targetType: 'turret',
        damage: actualDmg || damage,
        hpRatio: base.turretMaxHp > 0 ? base.turretHp / base.turretMaxHp : 0
      });
    }
    if (destroyed) {
      const listenerPos = this.player.alive ? this.player.position : this.camPos;
      this.sound.playExplosion(base.turretWorldPos.distanceTo(listenerPos));
      if (attacker && !attacker.isTurret) {
        if (attacker.isPlayer) {
          this.playerStats.turretsDestroyed += 1;
          this.player.turretsDestroyed = this.playerStats.turretsDestroyed;
        } else {
          attacker.turretsDestroyed = (attacker.turretsDestroyed || 0) + 1;
        }
      }

      const attackerTeam =
        attacker && !attacker.isTurret
          ? attacker.team
          : prevOwner === TEAM.BLUE
            ? TEAM.RED
            : TEAM.BLUE;

      if (attacker && attacker.isPlayer) {
        const shockPct = Math.round(WORLD.BASE_TURRET_CAPTURE_SHOCK * 100);
        this.hud.pushBaseEventFeedback(
          `AA BASE ${base.id} DESTRUIDA`,
          `-${shockPct}% CONTROL + CAPTURA x1.35`,
          'turret'
        );
      }

      base.applyCaptureImpulse(
        attackerTeam,
        WORLD.BASE_TURRET_CAPTURE_SHOCK,
        attacker,
        'turret',
        (b, evt, t, po, ex) => this._handleBaseEvent(b, evt, t, po, ex),
        this.effects
      );
    }
  }

  _handleDamage(attacker, victim, damage, hitPos, ignoreArmor = false) {
    const now = performance.now() * 0.001;
    const respawnDelay = this.finalPhase ? WORLD.FINAL_PHASE_RESPAWN_TIME : WORLD.RESPAWN_TIME;
    const prevHp = victim.hp;
    const destroyed = victim.takeDamage(damage, attacker, now, respawnDelay, ignoreArmor);
    const actualDmg = Math.max(0, prevHp - victim.hp);

    if (attacker && attacker.isPlayer && (destroyed || actualDmg > 0)) {
      if (destroyed) {
        if (now - this.lastPlayerKillTime < 9.0) {
          this.playerKillStreak += 1;
        } else {
          this.playerKillStreak = 1;
        }
        this.lastPlayerKillTime = now;
        if (this.playerKillStreak >= 3) crazyGames.happytime();
      }
      const targetType = victim.isShip
        ? victim.type === 'destroyer'
          ? 'destroyer'
          : 'ship'
        : 'aircraft';
      const maxHp = victim.maxHp || victim.def?.hp || 100;
      this.hud.triggerHitmarker(destroyed);
      this.sound.playHit(destroyed, this.playerKillStreak, {
        targetType,
        damage: actualDmg || damage,
        hpRatio: maxHp > 0 ? victim.hp / maxHp : 0
      });
    }

    if (victim.isPlayer) {
      // Compute directional hit angle relative to player heading (safe for AA turrets & flak!)
      const sourcePos = attacker && attacker.position ? attacker.position : hitPos;
      if (sourcePos && Number.isFinite(sourcePos.x)) {
        _toHit.copy(sourcePos).sub(victim.position);
        const localRight = _toHit.dot(victim.right);
        const localFwd = _toHit.dot(victim.forward);
        const angle = Math.atan2(-localFwd, localRight);
        this.hud.triggerDamageIndicator(angle);
      }
      this.sound.playIncomingHit();
      this.shakeTime = 0.15;
      this.shakeIntensity = 0.85;
    }

    if (destroyed) {
      if (victim.isShip) this._handleShipDestroyed(victim, attacker);
      else this._handleAircraftDestroyed(victim, attacker);
    }
  }

  _awardAssists(victim, killer) {
    if (!victim?.damageHistory || victim.damageHistory.size === 0) return;
    const now = performance.now() * 0.001;
    const killerKey = killer && killer.isPlayer ? 'player' : killer;
    const ASSIST_WINDOW = 12.0;
    const MIN_ASSIST_DAMAGE = 6;

    for (const [key, entry] of victim.damageHistory.entries()) {
      if (key === killerKey) continue;
      if (now - entry.time > ASSIST_WINDOW) continue;
      if (entry.damage < MIN_ASSIST_DAMAGE) continue;

      if (entry.isPlayer) {
        if (victim.team === TEAM.BLUE) continue;
        this.playerStats.assists += 1;
        if (this.player) this.player.assists = this.playerStats.assists;
        this.hud.pushAssist({ callsign: victim.callsign });
        this.sound.playCaptureTick(2);
      } else if (entry.attacker && entry.attacker.team !== victim.team && !entry.attacker.isTurret) {
        entry.attacker.assists = (entry.attacker.assists || 0) + 1;
      }
    }
    victim.damageHistory.clear();
  }

  _handleShipDestroyed(victim, attacker) {
    const scale = victim.type === 'destroyer' ? 2.2 : victim.type === 'boat' ? 1.5 : 1.3;
    _shipFx.copy(victim.position);
    _shipFx.y = 3;
    this.effects.spawnExplosion(_shipFx, victim.visual.debrisColors, scale, null);
    this.effects.spawnWaterSplash(_shipFx, 18);
    this.sound.playExplosion(victim.position.distanceTo(this.camera.position));

    if (attacker && attacker !== victim && attacker.team !== victim.team) {
      if (attacker.isPlayer) {
        this.playerStats.kills += 1;
        this.player.kills = this.playerStats.kills;
      } else {
        attacker.kills += 1;
      }
      if (this.gameMode === 'free' && (attacker.team === TEAM.BLUE || attacker.team === TEAM.RED)) {
        this.freeKills[attacker.team] += 1;
      }
      if (!this.matchEnded) this._drainTickets(victim.team, victim.def.tickets);
      if (attacker.isPlayer) {
        this.hud.pushElimination({
          callsign: victim.callsign,
          streak: this.playerKillStreak
        });
        this.shakeTime = 0.2;
        this.shakeIntensity = 0.8;
      }
    }
    this._awardAssists(victim, attacker);
    this.hud.pushKillfeed(attacker, victim);

    if (victim.isPlayer) {
      this.playerStats.deaths += 1;
      this.player.deaths = this.playerStats.deaths;
      // Do not double-count player death on the AI ship's own row
      victim.deaths = Math.max(0, victim.deaths - 1);
      this.lastDeathPos.copy(victim.position);
      this.lastDeathPos.y = 6;
      this.killer = attacker && attacker !== victim && attacker.position ? attacker : null;
      this.killcamTime = 0;
      this.killcamFocus = this.lastDeathPos.clone();
      this.shakeTime = 0.4;
      this.shakeIntensity = 2.0;
      this._releaseShip();
      this.player.respawnTimer = WORLD.RESPAWN_TIME + 2;
      this.mode = 'respawn';
      crazyGames.gameplayStop();
      document.body.classList.remove('is-flying');
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
      this.hud.setMenuView('picker');
      this.hud.showDeployOverlay('respawn', this.player.respawnTimer, this.world.canForwardSpawn(TEAM.BLUE));
    }
  }

  _handleAircraftDestroyed(victim, attacker) {
    const scale = victim.classId === 'artillado' ? 1.3 : 1.0;
    this.effects.spawnExplosion(
      victim.position,
      victim.visual.debrisColors,
      scale,
      victim.velocity
    );

    const listenerPos = this.player.alive ? this.player.position : this.camPos;
    this.sound.playExplosion(victim.position.distanceTo(listenerPos));

    if (attacker && attacker !== victim && attacker.team !== victim.team) {
      if (attacker.isPlayer) {
        this.playerStats.kills += 1;
        this.player.kills = this.playerStats.kills;
      } else {
        attacker.kills += 1;
      }
      if (this.gameMode === 'free' && (attacker.team === TEAM.BLUE || attacker.team === TEAM.RED)) {
        this.freeKills[attacker.team] += 1;
      }
      if (!this.matchEnded && !attacker.isTurret) {
        this._drainTickets(victim.team, WORLD.KILL_TICKET_LOSS);
      }
      if (attacker.isPlayer) {
        this.hud.pushElimination({
          callsign: victim.callsign,
          streak: this.playerKillStreak
        });
        this.shakeTime = 0.16;
        this.shakeIntensity = 0.72;
      }

      // Asalto passive ("Frenesí de Combate"): kills cut missile cooldown & refill boost!
      if (!attacker.isTurret && attacker.def?.killReset) {
        const kr = attacker.def.killReset;
        attacker.secondaryCooldown = Math.max(0, attacker.secondaryCooldown - kr.cooldownReduce);
        attacker.boostEnergy = Math.min(1, attacker.boostEnergy + kr.boostGain);
        if (attacker.boostEnergy >= 0.25) attacker.boostExhausted = false;
        if (attacker.isPlayer) {
          this.hud.pushBaseEventFeedback(
            'FRENESÍ DE COMBATE',
            `MISILES -${kr.cooldownReduce}s · +${Math.round(kr.boostGain * 100)}% IMPULSO`,
            'base'
          );
        }
      }

      // Air superiority capture impulse: shooting down an enemy near a base pushes capture!
      if (this.gameMode !== 'free' && !this.matchEnded && !attacker.isTurret) {
        const maxR2 = WORLD.BASE_KILL_CAPTURE_RADIUS * WORLD.BASE_KILL_CAPTURE_RADIUS;
        let nearestBase = null;
        let bestDistSq = maxR2;
        for (const b of this.world.bases) {
          const dx = victim.position.x - b.position.x;
          const dz = victim.position.z - b.position.z;
          const dSq = dx * dx + dz * dz;
          if (dSq <= bestDistSq) {
            bestDistSq = dSq;
            nearestBase = b;
          }
        }
        if (nearestBase) {
          nearestBase.applyCaptureImpulse(
            attacker.team,
            WORLD.BASE_KILL_CAPTURE_BONUS,
            attacker,
            'kill',
            (b, evt, t, po, ex) => this._handleBaseEvent(b, evt, t, po, ex),
            this.effects
          );
        }
      }
    }

    this._awardAssists(victim, attacker);
    this.hud.pushKillfeed(attacker, victim);

    if (victim.isPlayer) {
      this.playerStats.deaths += 1;
      this.player.deaths = this.playerStats.deaths;
      this.lastDeathPos.copy(victim.position);
      // Kill-cam: remember who shot us down so the spectator camera can follow them
      this.killer = attacker && attacker !== victim && attacker.position ? attacker : null;
      this.killcamTime = 0;
      this.killcamFocus = victim.position.clone();
      this.shakeTime = 0.35;
      this.shakeIntensity = 2.2;
      this.mode = 'respawn';
      crazyGames.gameplayStop();
      document.body.classList.remove('is-flying');
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
      this.hud.setMenuView(this.gameMode === 'free' ? 'plane' : 'picker');
      this.hud.showDeployOverlay('respawn', victim.respawnTimer, this.world.canForwardSpawn(TEAM.BLUE));
    }
  }

  _updateCamera(dt) {
    if (this.mode === 'naval' && this.playerShip && this.playerShip.alive) {
      const exp = (k) => 1 - Math.exp(-k * dt);
      this.camRoll += (0 - this.camRoll) * exp(8);
      this.camera.up.set(0, 1, 0);
      const s = this.playerShip;
      const gunner = s.type === 'destroyer' && s.playerSeat === 'gunner';
      const boostPull = s.boosting ? (s.type === 'boat' ? 4.5 : 3.5) : 0;
      const dist = (gunner ? s.def.camDist * 0.56 : s.def.camDist) + boostPull;
      const height = gunner
        ? Math.max(8, s.def.camHeight * 0.82 - this.navalCamPitch * 10)
        : Math.max(5.5, s.def.camHeight - this.navalCamPitch * 11);
      const yawC = s.yaw + this.navalCamYaw;
      const fx = -Math.sin(yawC);
      const fz = -Math.cos(yawC);
      const rx = Math.cos(yawC);
      const rz = -Math.sin(yawC);
      const carveSide = gunner ? 0 : (s.rudderSmooth || 0) * (s.type === 'boat' ? 3.2 : 1.6);

      // Anchor naval chase camera smoothly to ship position with exponential damping (no stutter!)
      _camDesiredPos.set(
        s.position.x - fx * dist - rx * carveSide,
        height,
        s.position.z - fz * dist - rz * carveSide
      );
      this.camPos.lerp(_camDesiredPos, exp(11.5));
      const lookY = gunner ? 16 + Math.sin(this.navalCamPitch) * 140 : 6 + Math.sin(this.navalCamPitch) * 48;
      const lookDist = gunner ? 120 * Math.cos(this.navalCamPitch) : 90;
      _camTarget.set(s.position.x + fx * lookDist, lookY, s.position.z + fz * lookDist);
      this.camLook.lerp(_camTarget, exp(13));
      const targetFov = s.boosting ? 68 : 60;
      this.camera.fov += (targetFov - this.camera.fov) * exp(6);
      this.camera.updateProjectionMatrix();
      this.camera.position.copy(this.camPos);
      if (this.shakeTime > 0) {
        this.shakeTime -= dt;
        const k = this.shakeIntensity * Math.max(0, this.shakeTime) * 4;
        this.camera.position.x += (Math.random() - 0.5) * k;
        this.camera.position.y += (Math.random() - 0.5) * k;
      }
      this.camera.lookAt(this.camLook);
      if (this.world.skyDome) {
        this.world.skyDome.position.set(this.camera.position.x, 0, this.camera.position.z);
      }
      return;
    }
    if (this.mode === 'flying' && this.player.alive) {
      const p = this.player;
      // Anchor chase camera directly to p.position and damp ONLY relative offset vectors
      // (eliminates world-space lerp rubber-banding / micro-stutter at high airspeeds!)
      const exp = (k) => 1 - Math.exp(-k * dt);
      const thr = p.controls.throttle;
      const isBoost = p.boosting || p.dashTimer > 0;
      const baseDist = p.classId === 'artillado' ? 25.5 : 20.5;
      const targetDist = baseDist + (isBoost ? 2.8 : thr > 0.1 ? 1.0 : thr < -0.1 ? -1.4 : 0);
      const heightUp = p.classId === 'artillado' ? 7.0 : 5.6;

      this.camDir.lerp(p.forward, exp(15)).normalize();
      this.camDist += (targetDist - this.camDist) * exp(7.5);
      const dodgeTarget =
        p.rollAnimTimer > 0 ? p.evadeDir * Math.sin((p.rollAnimTimer / 0.58) * Math.PI) * 5.2 : 0;
      this.camSide += (p.bank * 2.1 + dodgeTarget - this.camSide) * exp(10.5);
      this.camMouseX += (this.mouseNorm.x - this.camMouseX) * exp(16);
      this.camMouseY += (this.mouseNorm.y - this.camMouseY) * exp(16);

      // During the Caza loop the camera rolls with the plane (its "up"), otherwise sky-up
      if (!this._camUpRef) this._camUpRef = new THREE.Vector3(0, 1, 0);
      this._camUpRef.lerp(p.loopTimer > 0 ? p.up : _worldUp, exp(p.loopTimer > 0 ? 9 : 5)).normalize();
      _camRight.crossVectors(this.camDir, this._camUpRef);
      if (_camRight.lengthSq() > 0.001) {
        _camRight.normalize();
      } else {
        _camRight.copy(p.right);
      }
      _camUp.crossVectors(_camRight, this.camDir).normalize();

      // Directly anchored to p.position on the exact same frame -> zero forward/back jitter!
      this.camPos
        .copy(p.position)
        .addScaledVector(this.camDir, -this.camDist)
        .addScaledVector(_camRight, -this.camSide);
      this.camPos.addScaledVector(this._camUpRef, heightUp);
      this.camPos.y = Math.max(4, this.camPos.y);

      this.camLook
        .copy(this.camPos)
        .addScaledVector(this.camDir, 340)
        .addScaledVector(_camRight, this.camMouseX * 20)
        .addScaledVector(_camUp, this.camMouseY * 13);

      // Subtle camera bank tilt along flight axis so tight turns feel fluid in any heading
      const targetCamRoll = THREE.MathUtils.clamp(p.bank * 0.13, -0.18, 0.18);
      this.camRoll += (targetCamRoll - this.camRoll) * exp(9.0);
      this.camera.up
        .copy(this._camUpRef)
        .multiplyScalar(Math.cos(this.camRoll))
        .addScaledVector(_camRight, -Math.sin(this.camRoll))
        .normalize();

      // Subtle dynamic FOV response to S (brake), cruise, W (accelerate), and Shift (boost)
      const targetFov = isBoost ? 74 : thr > 0.1 ? 66 : thr < -0.1 ? 58 : 62;
      this.camera.fov += (targetFov - this.camera.fov) * exp(6.5);
      this.camera.updateProjectionMatrix();

      this.camera.position.copy(this.camPos);
      if (this.shakeTime > 0) {
        this.shakeTime -= dt;
        const s = this.shakeIntensity * (this.shakeTime / 0.35);
        this.camera.position.x += (Math.random() - 0.5) * s;
        this.camera.position.y += (Math.random() - 0.5) * s;
      }
      this.camera.lookAt(this.camLook);
    } else {
      this.camRoll += (0 - this.camRoll) * Math.min(1, dt * 8);
      this.camera.up.set(0, 1, 0);
      // Kill-cam: after a short beat on your wreck, swing over and chase the plane that killed you
      if (this.mode === 'respawn' && this.killer) {
        this.killcamTime += dt;
        const k = this.killer;
        const isPlane = !k.isTurret && k.forward;
        if (this.killcamTime > 0.7 && (k.alive || k.isTurret)) {
          if (isPlane) {
            // Over-the-shoulder chase: look slightly ahead of the killer so they stay centered
            this.killcamFocus.copy(k.position).addScaledVector(k.forward, 18);
            _camDesiredPos
              .copy(k.position)
              .addScaledVector(k.forward, -28)
              .addScaledVector(k.right, 8);
            _camDesiredPos.y += 9;
          } else {
            this.killcamFocus.copy(k.position);
            this.orbitAngle += dt * 0.35;
            _camDesiredPos.set(
              k.position.x + Math.cos(this.orbitAngle) * 55,
              k.position.y + 28,
              k.position.z + Math.sin(this.orbitAngle) * 55
            );
          }
          _camDesiredPos.y = Math.max(8, _camDesiredPos.y);
          // Quick swoop to the killer, then a tight follow
          const follow = this.killcamTime < 1.4 ? 3.5 : 9;
          this.camPos.lerp(_camDesiredPos, Math.min(1, dt * follow));
          this.camLook.lerp(this.killcamFocus, Math.min(1, dt * (this.killcamTime < 1.4 ? 5 : 12)));
        } else {
          // Hold on the wreck first (or if the killer has already gone down)
          _camDesiredPos.set(
            this.lastDeathPos.x + Math.cos(this.orbitAngle) * 70,
            Math.max(30, this.lastDeathPos.y + 30),
            this.lastDeathPos.z + Math.sin(this.orbitAngle) * 70
          );
          this.orbitAngle += dt * 0.15;
          this.camPos.lerp(_camDesiredPos, Math.min(1, dt * 2));
          this.camLook.lerp(this.killcamFocus, Math.min(1, dt * 4));
        }
        this.camera.fov += (60 - this.camera.fov) * Math.min(1, dt * 4);
        this.camera.updateProjectionMatrix();
        this.camera.position.copy(this.camPos);
        this.camera.lookAt(this.camLook);
        if (this.world.skyDome) {
          this.world.skyDome.position.set(this.camera.position.x, 0, this.camera.position.z);
        }
        return;
      }

      // Live scenic orbital spectator camera below the cloud deck over the ongoing 10v10 battle!
      this.orbitAngle += dt * 0.11;
      const focus = this.mode === 'respawn' ? this.lastDeathPos : new THREE.Vector3(0, 52, 0);
      const radius = this.mode === 'respawn' ? 110 : 300;
      const elev = this.mode === 'respawn' ? 52 : 108;

      _camDesiredPos.set(
        focus.x + Math.cos(this.orbitAngle) * radius,
        Math.max(36, focus.y + elev),
        focus.z + Math.sin(this.orbitAngle) * radius
      );
      this.camPos.lerp(_camDesiredPos, Math.min(1, dt * 2.5));
      this.camLook.lerp(focus, Math.min(1, dt * 3));

      this.camera.fov += (58 - this.camera.fov) * Math.min(1, dt * 4);
      this.camera.updateProjectionMatrix();
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
    }
    if (this.world.skyDome) {
      this.world.skyDome.position.set(this.camera.position.x, 0, this.camera.position.z);
    }
  }

  _loop(now) {
    const rawDt = Math.max(0.001, Math.min(0.05, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;
    // Gently filter Windows rAF timestamp micro-jitter so fast aircraft motion stays glass-smooth
    if (rawDt < 0.04) {
      this.smoothDt += (rawDt - this.smoothDt) * 0.32;
    } else {
      this.smoothDt = rawDt;
    }
    const dt = Math.min(0.035, this.smoothDt);

    // 1. Player or Bot Controls
    if (this.mode === 'naval' && this.playerShip && this.playerShip.alive) {
      this.camRoll += (0 - this.camRoll) * Math.min(1, dt * 8);
      this.camera.up.set(0, 1, 0);
      this._applyNavalInput(dt);
      this.lockedTarget = this._findLockedTarget(dt);
    } else if (this.playerShip) {
      const c = this.playerShip.controls;
      c.firePrimary = false;
      c.fireSecondary = false;
      c.fireTertiary = false;
      c.rudder = 0;
      c.boost = false;
    }
    if (this.mode === 'flying' && this.player.alive) {
      this._applyPlayerInput();
      this.lockedTarget = this._findLockedTarget(dt);
    } else {
      if (this.mode !== 'naval') this.lockedTarget = null;
      if (this.player.alive) {
        // Hold safe level cruise while player inspects class menu
        const c = this.player.controls;
        c.yaw = 0;
        c.pitch = this.player.position.y < 75 ? 0.35 : -this.player.pitch * 0.8;
        c.roll = 0;
        c.throttle = 0;
        c.boost = false;
        c.firePrimary = false;
        c.fireSecondary = false;
        c.evade = 0;
      }
    }

    this.ai.updateAll(dt, this.aircraft, this.world, this.dominationTeam);

    // 2. Update all 20 aircraft
    for (const a of this.aircraft) {
      if (!a.alive) {
        if (!a.isPlayer && a.respawnTimer <= 0 && !this.matchEnded) {
          const useForward = this.gameMode !== 'free' && this.world.canForwardSpawn(a.team) && Math.random() < 0.45;
          a.spawn(this.world, useForward ? 'baseB' : 'carrier');
        } else if (a.respawnTimer > 0) {
          a.respawnTimer = Math.max(0, a.respawnTimer - dt);
        }
        continue;
      }

      const targetForPlane = a.isPlayer ? this.lockedTarget : a.aiState.target;
      a.update(dt, {
        world: this.world,
        weapons: this.weapons,
        effects: this.effects,
        aircraftList: this.aircraft,
        lockedTarget: targetForPlane,
        aimPoint: a.isPlayer ? this.aimPoint : null,
        onSecondaryUsed: (kind, plane, meta) => {
          if (kind === 'sonar') this._sonarPing(plane, meta);
          if (plane.isPlayer) {
            if (kind === 'primary') {
              this.sound.playShot(plane.classId);
            } else {
              this.sound.playSecondary(kind);
            }

            if (kind === 'drones' && meta) {
              this.hud.pushBaseEventFeedback(
                `ESCUADRÓN DE ${meta.count} DRONES`,
                'DISPARA PARA DESIGNAR OBJETIVO',
                'base'
              );
            }
          }
        },
        onDamage: (attacker, victim, dmg, pos) => {
          this._handleDamage(attacker, victim, dmg, pos);
        },
        onStructureDamage: (attacker, base, dmg, pos) => {
          this._handleStructureDamage(attacker, base, dmg, pos);
        },
        onEmpHit: (attacker, victim, dmg, pos) => {
          this._handleDamage(attacker, victim, dmg, pos);
        },
        onResupplyEvent: (evt, plane) => {
          if (!plane.isPlayer) return;
          if (evt === 'ready') {
            this.sound.playSecondary('repair');
            this.hud.showToast('AVIÓN REPARADO Y REARMADO · DESPEGANDO', 2.0);
          } else if (evt === 'abort') {
            this.hud.showToast('DESPEGUE ANTICIPADO', 1.4);
          }
        },
        onCrash: (plane) => {
          const nowSec = performance.now() * 0.001;
          const credit =
            plane.lastAttacker && nowSec - plane.lastHitTime < 6
              ? plane.lastAttacker
              : null;
          const respawnDelay = this.finalPhase ? WORLD.FINAL_PHASE_RESPAWN_TIME : WORLD.RESPAWN_TIME;
          const destroyed = plane.takeDamage(9999, credit, nowSec, respawnDelay);
          if (destroyed) {
            if (credit && credit.isPlayer) {
              this.playerKillStreak =
                nowSec - this.lastPlayerKillTime < 9.0 ? this.playerKillStreak + 1 : 1;
              this.lastPlayerKillTime = nowSec;
              this.hud.triggerHitmarker(true);
              this.sound.playHit(true, this.playerKillStreak, { targetType: 'aircraft', hpRatio: 0 });
            }
            this._handleAircraftDestroyed(plane, credit);
          }
        }
      });

      // Anti-camp flak deterrence if an aircraft lingers inside the enemy protected spawn/supply bubble
      if (a.alive && a.inEnemyRestricted && a.restrictedTimer > 1.8) {
        a.restrictedTimer -= 0.55;
        const enemyTeam = a.team === TEAM.BLUE ? TEAM.RED : TEAM.BLUE;
        const enemySupply = this.world.getEnemySupplyZone(a.team, a.position);
        const flakOwner = {
          isPlayer: false,
          isTurret: true,
          team: enemyTeam,
          callsign: enemyTeam === TEAM.BLUE ? 'AA AZUL' : 'AA ROJO',
          position: enemySupply ? enemySupply.position.clone() : a.position.clone(),
          kills: 0,
          def: { name: 'Antiaérea' }
        };
        this.effects.spawnHitSparks(a.position);
        this._handleDamage(flakOwner, a, 12, a.position);
      }
    }

    // Update respawn UI countdown
    if (this.mode === 'respawn' && !this.matchEnded) {
      this.hud.showDeployOverlay(
        'respawn',
        this.player.respawnTimer,
        this.world.canForwardSpawn(TEAM.BLUE)
      );
    }

    // 2b. Naval forces: destroyers, boats and submarines (AI + the player's seat)
    this.naval.update(dt, {
      world: this.world,
      aircraft: this.aircraft,
      onDamage: (attacker, victim, dmg, pos) => this._handleDamage(attacker, victim, dmg, pos),
      onSubDetected: (plane, sub, duration) => {
        if (plane.isPlayer) {
          this.sound.playCaptureTick(2);
          this.hud.pushBaseEventFeedback(
            'RADAR ENJAMBRE',
            `SUBMARINO DETECTADO · ${duration}s`,
            'base'
          );
        }
      },
      onAirResupply: (plane) => {
        if (!plane.isPlayer) return;
        this.sound.playCaptureTick(2);
        this.hud.pushBaseEventFeedback('DESTRUCTOR ALIADO', '+1 MUNICIÓN ESPECIAL · REPARANDO', 'base');
      },
      onNavalRecoil: (amount) => {
        this.shakeTime = Math.max(this.shakeTime, 0.14);
        this.shakeIntensity = Math.max(this.shakeIntensity, amount);
      },
      sound: this.sound,
      listenerPos: this.camera.position,
      matchEnded: this.matchEnded
    });

    if (this.mode === 'menu' || this.mode === 'respawn') {
      this.hud.setUnitAvailability(
        this.naval.availability(TEAM.BLUE),
        this.mode === 'respawn' ? this.player.respawnTimer : 0
      );
    }

    // 3. Update projectiles & hit detection (aircraft + ships + enemy base AA turrets)
    this.weapons.update(
      dt,
      this.allUnits,
      this.world,
      (attacker, victim, dmg, pos, ignoreArmor) => {
        this._handleDamage(attacker, victim, dmg, pos, ignoreArmor);
      },
      (attacker, base, dmg, pos) => {
        this._handleStructureDamage(attacker, base, dmg, pos);
      }
    );

    // 4. Update bases, capturable carriers, ocean & Conquest ticket bleed + Total Domination
    this.world.update(
      dt,
      this.aircraft,
      (base, eventType, teamId, prevOwner, extra) => {
        this._handleBaseEvent(base, eventType, teamId, prevOwner, extra);
      },
      this.camera.position,
      this.weapons,
      this.effects,
      (carrier, eventType, teamId, prevOwner, extra) => {
        this._handleCarrierEvent(carrier, eventType, teamId, prevOwner, extra);
      },
      this.naval.ships
    );

    if (!this.matchEnded && this.gameMode !== 'free') {
      let blueBases = 0;
      let redBases = 0;
      for (const b of this.world.bases) {
        if (b.owner === TEAM.BLUE) blueBases++;
        else if (b.owner === TEAM.RED) redBases++;
      }

      const perksBlue = this.world.getTeamPerks(TEAM.BLUE);
      const perksRed = this.world.getTeamPerks(TEAM.RED);

      // Conquest majority bleed (only team holding MORE bases drains the opponent!)
      if (blueBases > redBases) {
        const rate =
          getTicketBleedRate(blueBases, redBases) +
          (perksBlue.fortress ? WORLD.FORTRESS_BONUS_BLEED : 0);
        this._drainTickets(TEAM.RED, rate * dt);
        this.bleedingTeam = TEAM.RED;
      } else if (redBases > blueBases) {
        const rate =
          getTicketBleedRate(redBases, blueBases) +
          (perksRed.fortress ? WORLD.FORTRESS_BONUS_BLEED : 0);
        this._drainTickets(TEAM.BLUE, rate * dt);
        this.bleedingTeam = TEAM.BLUE;
      } else {
        this.bleedingTeam = TEAM.NEUTRAL;
      }

      // 15-second Total Domination lockout when holding ALL bases simultaneously
      const totalBases = this.world.bases.length;
      const holder =
        blueBases === totalBases ? TEAM.BLUE : redBases === totalBases ? TEAM.RED : TEAM.NEUTRAL;
      if (holder !== TEAM.NEUTRAL) {
        if (this.dominationTeam !== holder) {
          this.dominationTeam = holder;
          this.dominationTimer = WORLD.TOTAL_DOMINATION_TIME;
          this.sound.playTacticalAlert(holder === TEAM.RED);
          this.hud.showToast(
            holder === TEAM.BLUE
              ? `DOMINIO TOTAL AZUL · MANTÉN ${WORLD.TOTAL_DOMINATION_TIME}s`
              : `DOMINIO TOTAL ROJO · ¡ROMPE UNA BASE EN ${WORLD.TOTAL_DOMINATION_TIME}s!`,
            2.8
          );
        } else {
          this.dominationTimer = Math.max(0, this.dominationTimer - dt);
          if (this.dominationTimer <= 0) {
            this._finishMatch(holder, 'domination');
          }
        }
      } else if (this.dominationTeam !== TEAM.NEUTRAL) {
        this.dominationTeam = TEAM.NEUTRAL;
        this.dominationTimer = WORLD.TOTAL_DOMINATION_TIME;
        this.hud.showToast('DOMINIO TOTAL INTERRUMPIDO', 1.8);
      }

      // Final Phase (< 60 tickets on either side)
      if (
        !this.finalPhase &&
        (this.tickets[TEAM.BLUE] <= WORLD.FINAL_PHASE_TICKETS ||
          this.tickets[TEAM.RED] <= WORLD.FINAL_PHASE_TICKETS)
      ) {
        this.finalPhase = true;
        this.sound.playTacticalAlert(true);
        this.hud.showToast('FASE FINAL · REAPARICIÓN ACELERADA', 2.4);
      }

      // Ticket depletion victory
      if (!this.matchEnded) {
        if (this.tickets[TEAM.RED] <= 0) {
          this._finishMatch(TEAM.BLUE, 'tickets');
        } else if (this.tickets[TEAM.BLUE] <= 0) {
          this._finishMatch(TEAM.RED, 'tickets');
        }
      }
    }

    // 5. Update voxel particle effects
    this.effects.update(dt, this.camera.position);

    // 6. Audio engine hum & smooth cloud pass-through mist
    if (this.mode === 'flying' && this.player.alive) {
      const def = this.player.def;
      const isLanded = this.player.landingState === 'LANDED';
      const spdNorm = isLanded
        ? 0
        : THREE.MathUtils.clamp(
            (this.player.speed - def.minSpeed) / (def.boostSpeed - def.minSpeed),
            0,
            1
          );
      const rawCloud = Math.max(
        this.player.cloudDensity,
        this.world.getCloudDensity(this.camera.position)
      );
      this.cloudMist += (rawCloud - this.cloudMist) * Math.min(1, dt * 6);
      this.sound.updateEngine(
        true,
        spdNorm,
        !isLanded && (this.player.boosting || this.player.dashTimer > 0),
        isLanded ? -1 : this.player.controls.throttle,
        this.cloudMist
      );
    } else {
      this.cloudMist += (0 - this.cloudMist) * Math.min(1, dt * 6);
      this.sound.updateEngine(false, 0, false, 0, 0);
    }

    // 7. Camera, Render & HUD
    this._updateCamera(dt);
    if (this.fastMode) {
      this.renderer.render(this.scene, this.camera);
    } else {
      this.composer.render(dt);
    }

    this._fpsFrames++;
    this._fpsTimer += rawDt;
    if (this._fpsTimer >= 0.6) {
      this._fpsValue = Math.round(this._fpsFrames / this._fpsTimer);
      this._fpsFrames = 0;
      this._fpsTimer = 0;
      this.hud.setQualityLabel(this.fastMode, this._fpsValue);
    }

    this.hud.leadInfo = this.leadInfo;
    this.player.aimAssist = this.leadAssistActive && this.mode === 'flying';
    this.hud.update(dt, {
      tickets: this.tickets,
      freeKills: this.freeKills,
      bleedingTeam: this.bleedingTeam,
      dominationTeam: this.dominationTeam,
      dominationTimer: this.dominationTimer,
      finalPhase: this.finalPhase,
      world: this.world,
      player: this.player,
      aircraftList: this.allUnits,
      camera: this.camera,
      lockedTarget: this.lockedTarget,
      leadAssistActive: this.leadAssistActive,
      cloudMist: this.cloudMist,
      mousePos: this.mousePos,
      flying: this.mode === 'flying'
    });

    if (this.mode === 'naval' && this.playerShip) {
      this.hud.drawNaval({
        world: this.world,
        ship: this.playerShip,
        unitList: this.allUnits,
        torpedoes: this.naval.torpedoes,
        camera: this.camera,
        lockedTarget: this.lockedTarget,
        leadAssistActive: this.leadAssistActive,
        mousePos: this.mousePos
      });
    }

    if (this.scoreboardOpen) {
      this.hud.setScoreboardVisible(true, this._getScoreboardEntries());
    }

    this._raf = requestAnimationFrame((t) => this._loop(t));
  }
}
