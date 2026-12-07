import * as THREE from 'three';
import { AIRCRAFT_CLASSES, CLASS_ORDER } from './classes.js';
import { TEAM, TEAM_META, WORLD, DONATE_METHODS } from './constants.js';
import { renderAircraftThumbnails } from './voxelBuilder.js';

const _proj = new THREE.Vector3();
const _camForward = new THREE.Vector3();
const _bombImpact = new THREE.Vector3();
const _tmpWorld = new THREE.Vector3();

export class HUD {
  constructor(callbacks) {
    this.callbacks = callbacks;
    this.canvas = document.getElementById('hud-canvas');
    this.ctx = this.canvas.getContext('2d');

    this.elTopBar = document.getElementById('top-bar');
    this.elBaseBadgesWrap = document.getElementById('base-badges');
    this.elFreeModePill = document.getElementById('free-mode-pill');
    this.elScoreBlue = document.getElementById('score-blue');
    this.elScoreRed = document.getElementById('score-red');
    this.elBarBlue = document.getElementById('bar-blue');
    this.elBarRed = document.getElementById('bar-red');
    this.elBleedBlue = document.getElementById('bleed-blue');
    this.elBleedRed = document.getElementById('bleed-red');
    this.elMatchAlert = document.getElementById('match-alert');
    this.elBaseBadges = {};
    for (const id of ['A', 'B', 'C', 'D', 'E']) {
      this.elBaseBadges[id] = document.querySelector(`.base-badge[data-base="${id}"]`);
    }

    this.elKillfeed = document.getElementById('killfeed');
    this.elIoRanking = document.getElementById('io-ranking');
    this.elIoRankingList = document.getElementById('io-ranking-list');
    this.elZoneBanner = document.getElementById('zone-banner');
    this.elZoneTitle = document.getElementById('zone-title');
    this.elZoneStatus = document.getElementById('zone-status');
    this.elZoneBarFill = document.getElementById('zone-bar-fill');
    this.elZoneSub = document.getElementById('zone-sub');
    this.elToast = document.getElementById('event-toast');
    this.elElimFeed = document.getElementById('elim-feed');

    this.elFlightPanel = document.getElementById('flight-panel');
    this.elRadarFrame = document.getElementById('radar-frame');
    this.elGlassShip = document.getElementById('hud-glass-ship');
    this._shipGlassDrawn = false;
    this._shipGlassRect = '';
    this.elRadarLabel = document.getElementById('radar-label');
    this.elSpeed = document.getElementById('hud-speed');
    this.elAlt = document.getElementById('hud-alt');
    this.elClass = document.getElementById('hud-class');
    this.elKeyW = document.getElementById('key-w');
    this.elKeyS = document.getElementById('key-s');
    this.elThrottleState = document.getElementById('hud-throttle-state');
    this.elSpeedBar = document.getElementById('hud-speed-bar');
    this.elCruiseTick = document.getElementById('hud-cruise-tick');
    this.elMaxTick = document.getElementById('hud-max-tick');
    this.elHpText = document.getElementById('hud-hp-text');
    this.elHpBar = document.getElementById('hud-hp-bar');
    this.elBoostBar = document.getElementById('hud-boost-bar');
    this.elBoostHint = document.getElementById('hud-boost-hint');
    this.elSecName = document.getElementById('hud-sec-name');
    this.elSecState = document.getElementById('hud-sec-state');
    this.elSecBar = document.getElementById('hud-sec-bar');

    this.elDeployOverlay = document.getElementById('deploy-overlay');
    this.elDeployStatus = document.getElementById('deploy-status');
    this.elClassPrev = document.getElementById('btn-class-prev');
    this.elClassNext = document.getElementById('btn-class-next');
    this.elClassRole = document.getElementById('menu-class-role');
    this.elClassName = document.getElementById('menu-class-name');
    this.elClassThumb = document.getElementById('menu-class-thumb');
    this.elClassMeta = document.getElementById('menu-class-meta');
    this.elClassDots = document.getElementById('class-dots');
    this.elMsSpeed = document.getElementById('ms-speed');
    this.elMsAgility = document.getElementById('ms-agility');
    this.elMsArmor = document.getElementById('ms-armor');
    this.elMsCapture = document.getElementById('ms-capture');

    this.elSpawnPrev = document.getElementById('btn-spawn-prev');
    this.elSpawnNext = document.getElementById('btn-spawn-next');
    this.elSpawnName = document.getElementById('menu-spawn-name');
    this.elSpawnHint = document.getElementById('menu-spawn-hint');
    this.elBtnDeploy = document.getElementById('btn-deploy');
    this.elBtnDeployLabel = document.getElementById('btn-deploy-label');

    this.elScoreboard = document.getElementById('scoreboard');
    this.elScoreboardSubtitle = document.getElementById('scoreboard-subtitle');
    this.elSbBlue = document.getElementById('sb-blue-body');
    this.elSbRed = document.getElementById('sb-red-body');

    this.elEndOverlay = document.getElementById('end-overlay');
    this.elEndKicker = document.getElementById('end-kicker');
    this.elEndTitle = document.getElementById('end-title');
    this.elEndScoreline = document.getElementById('end-scoreline');
    this.elEndStats = document.getElementById('end-stats');

    this.elHudFps = document.getElementById('hud-fps');
    this.elHomeOverlay = document.getElementById('home-overlay');
    this.elHomeThemeBadge = document.getElementById('home-theme-badge');
    this.elInputPlayerName = document.getElementById('input-player-name');
    this.elBtnHomePlay = document.getElementById('btn-home-play');
    this.elBtnHomePlayLabel = document.getElementById('btn-home-play-label');
    this.elBtnHomeDonate = document.getElementById('btn-home-donate');
    this.elBtnHomeFunding = document.getElementById('btn-home-funding');
    this.elFundingModal = document.getElementById('funding-modal');
    this.elBtnFundingClose = document.getElementById('btn-funding-close');
    this.elBtnFundingToDonate = document.getElementById('btn-funding-to-donate');
    this.fundingTabs = Array.from(document.querySelectorAll('.funding-tab'));
    this.elFundingPanePlan = document.getElementById('funding-pane-plan');
    this.elFundingPaneDonate = document.getElementById('funding-pane-donate');
    this.elDonateKofiSub = document.getElementById('donate-kofi-sub');
    this.elDonateKofiAction = document.getElementById('donate-kofi-action');
    this.elDonateBinanceSub = document.getElementById('donate-binance-sub');
    this.elDonateBinanceAction = document.getElementById('donate-binance-action');
    this.elDonateZinliSub = document.getElementById('donate-zinli-sub');
    this.elDonateZinliAction = document.getElementById('donate-zinli-action');
    this.homeModeButtons = Array.from(document.querySelectorAll('.home-mode-btn'));
    this.elBtnGoHome = document.getElementById('btn-go-home');
    this.elBtnGoHomePlane = document.getElementById('btn-go-home-plane');
    this.elBtnEndHome = document.getElementById('btn-end-home');
    this.elSpawnDivider = document.getElementById('spawn-divider');
    this.elSpawnBlock = document.getElementById('spawn-selector-block');
    this.elBtnSettings = document.getElementById('btn-settings');
    this.elSettingsPopover = document.getElementById('settings-popover');
    this.elInputSens = document.getElementById('input-sens');
    this.elValSens = document.getElementById('val-sens');
    this.elBtnQuality = document.getElementById('btn-quality');
    this.elBtnInvert = document.getElementById('btn-invert');
    this.elBtnMute = document.getElementById('btn-mute');
    this.elBtnMenu = document.getElementById('btn-menu');
    this.elBtnRestart = document.getElementById('btn-restart');
    this.radarWideZoom = false;

    this.selectedClassId = 'caza';
    this.selectedGameMode = 'free';
    this.freeMode = true;
    this.selectedSpawnMode = 'carrier';
    this.canForwardSpawnNow = false;
    this.thumbs = {};
    this.killfeedItems = [];
    this.elimItems = [];
    this.hitmarkerTimer = 0;
    this.hitmarkerDuration = 0.16;
    this.hitmarkerKill = false;
    this.damageArcs = [];
    this.toastTimer = 0;

    // Step 1 unit picker (plane / destroyer seats / boat / submarine)
    this.elUnitPicker = document.getElementById('unit-picker');
    this.elPlaneConfig = document.getElementById('plane-config');
    this.elBtnUnitBack = document.getElementById('btn-unit-back');
    this.elKeysPlane = document.getElementById('menu-keys-plane');
    this.elKeysNaval = document.getElementById('menu-keys-naval');
    this.unitButtons = Array.from(document.querySelectorAll('.unit-btn[data-unit]'));
    this.seatButtons = Array.from(document.querySelectorAll('.seat-btn'));
    this.elSeatRow = document.getElementById('seat-row');
    this.menuView = 'picker';
    this._availKey = '';
    this._ioRankKey = '';
    this._ioRankTimer = 0;
    this._lastZoneSubHtml = '';
    this.navalMode = false;

    this._buildClassCards();
    this._bindButtons();
    this._initDonateMethods();
    this.setMenuView('picker');
    this.resize();
  }

  setMenuView(view) {
    this.menuView = view;
    const picker = view === 'picker';
    this.elUnitPicker?.classList.toggle('hidden', !picker);
    this.elSeatRow?.classList.add('hidden');
    this.elPlaneConfig?.classList.toggle('hidden', picker);
    this.elKeysPlane?.classList.toggle('hidden', picker);
    this.elKeysNaval?.classList.toggle('hidden', !picker);
  }

  // av: { destroyer: {alive,total,wait}, boat: {...}, sub: {...} }, lockSeconds: respawn countdown
  setUnitAvailability(av, lockSeconds = 0) {
    const key = JSON.stringify(av) + '|' + Math.ceil(lockSeconds);
    if (key === this._availKey) return;
    this._availKey = key;
    for (const btn of this.unitButtons) {
      const unit = btn.dataset.unit;
      if (unit === 'plane') {
        btn.disabled = false;
        continue;
      }
      const type = unit;
      const info = av[type];
      const slot = btn.querySelector('.unit-slot');
      if (!info) continue;
      if (info.alive <= 0) {
        btn.disabled = true;
        if (slot) slot.textContent = `HUNDIDO · ${Math.ceil(info.wait)}s`;
      } else {
        btn.disabled = lockSeconds > 0;
        if (slot) slot.textContent = lockSeconds > 0 ? `ESPERA ${Math.ceil(lockSeconds)}s` : `${info.alive} / ${info.total} A FLOTE`;
      }
      if (type === 'destroyer') {
        for (const sb of this.seatButtons) sb.disabled = btn.disabled;
        if (btn.disabled) this.elSeatRow?.classList.add('hidden');
      }
    }
  }

  setNavalMode(on) {
    this.navalMode = on;
    if (on) {
      this.elFlightPanel.classList.add('hidden');
      this.elRadarFrame.classList.remove('hidden');
    }
  }

  // Naval HUD: base markers, unit markers (within firing range), lead pip, reticle, zone banner, radar and ship panel
  drawNaval(state) {
    const { world, ship, unitList, torpedoes = null, camera, lockedTarget = null, leadAssistActive = false, mousePos } = state;
    const ctx = this.ctx;
    if (!ship || !ship.alive) return;
    camera.getWorldDirection(_camForward);
    this._updateNavalZoneBanner(world, ship);
    this._drawBaseMarkers(ctx, world, ship, camera);
    this._drawAircraftMarkers(ctx, unitList, ship, lockedTarget, camera);
    this._drawReticleAndAim(ctx, ship, lockedTarget, leadAssistActive, mousePos, camera);
    this._drawRadar(ctx, world, unitList, ship, torpedoes);
    this._drawCompass(ctx, world, ship);
    this._drawShipPanel(ctx, ship);
  }

  _updateNavalZoneBanner(world, ship) {
    let activeBase = null;
    for (const b of world.bases) {
      const dx = ship.position.x - b.position.x;
      const dz = ship.position.z - b.position.z;
      const r = b.radius + 10;
      if (dx * dx + dz * dz <= r * r) {
        activeBase = b;
        break;
      }
    }
    if (!activeBase) {
      this.elZoneBanner.classList.add('hidden');
      this.elZoneSub?.classList.add('hidden');
      return;
    }

    this.elZoneBanner.classList.remove('hidden');
    this.elZoneTitle.textContent = `BASE ${activeBase.id} · ${activeBase.name.toUpperCase()}`;

    if (ship.type !== 'boat') {
      this.elZoneStatus.textContent =
        activeBase.owner === TEAM.BLUE ? `ALIADA · ${activeBase.perk.short}` : 'NO CAPTURA · SOLO BARCOS Y AVIONES';
      this.elZoneStatus.style.color = activeBase.owner === TEAM.BLUE ? 'var(--teal)' : 'var(--amber)';
      this.elZoneBarFill.style.width = `${Math.abs(activeBase.progress) * 100}%`;
      this.elZoneBarFill.style.background = activeBase.progress >= 0 ? 'var(--blue)' : 'var(--red)';
      if (this.elZoneSub) {
        this._setZoneSubHtml(
          `<span>AZUL ${activeBase.blueCount} vs ${activeBase.redCount} ROJO</span><span>ESCOLTA LA ZONA PARA TUS BARCOS Y AVIONES</span>`
        );
      }
      return;
    }

    if (activeBase.contested) {
      this.elZoneStatus.textContent = 'EN DISPUTA';
      this.elZoneStatus.style.color = 'var(--amber)';
    } else if (activeBase.owner === TEAM.BLUE && activeBase.progress >= 0.99) {
      this.elZoneStatus.textContent = `ALIADA · ${activeBase.perk.short}`;
      this.elZoneStatus.style.color = 'var(--teal)';
    } else if (activeBase.capturingTeam === TEAM.BLUE) {
      this.elZoneStatus.textContent = activeBase.owner === TEAM.RED ? 'NEUTRALIZANDO' : 'CAPTURANDO';
      this.elZoneStatus.style.color = 'var(--blue)';
    } else {
      this.elZoneStatus.textContent = 'ZONA ENEMIGA';
      this.elZoneStatus.style.color = 'var(--red)';
    }
    this.elZoneBarFill.style.width = `${Math.abs(activeBase.progress) * 100}%`;
    this.elZoneBarFill.style.background = activeBase.progress >= 0 ? 'var(--blue)' : 'var(--red)';
    if (this.elZoneSub) {
      const boatPerk =
        activeBase.owner === TEAM.BLUE && !activeBase.contested
          ? 'REPARANDO CASCO EN BASE'
          : 'PRESIÓN EN BASE · COHETES +35%';
      this._setZoneSubHtml(
        `<span>AZUL ${activeBase.blueCount} vs ${activeBase.redCount} ROJO</span><span>${boatPerk}</span>`
      );
    }
  }

  _drawNavalReticleStatus(ctx, ship, mousePos) {
    // Only show a compact reload bar while reloading so the reticle stays completely clean when ready
    let pct = 1;
    let text = '';

    if (ship.type === 'sub') {
      if (ship.torpReload <= 0.05) return;
      pct = Math.max(0, Math.min(1, 1 - ship.torpReload / ship.def.torpedo.reload));
      text = `${ship.torpReload.toFixed(1)}s`;
    } else if (ship.type === 'destroyer' && ship.playerSeat === 'gunner') {
      return;
    } else {
      let ready = 0;
      let mains = 0;
      for (const t of ship.turrets) {
        if (t.kind === 'aa') continue;
        mains++;
        ready += Math.max(0, 1 - t.reload / ship.def.main.reload);
      }
      pct = mains ? ready / mains : 1;
      if (pct >= 0.98) return;
      text = 'RECARGA';
    }

    const cx = THREE.MathUtils.clamp(mousePos ? mousePos.x : this.width * 0.5, 22, this.width - 22);
    const cy = THREE.MathUtils.clamp(mousePos ? mousePos.y : this.height * 0.5, 22, this.height - 22);

    ctx.save();
    ctx.translate(cx, cy + 26);
    const w = 34;
    ctx.fillStyle = 'rgba(12, 22, 34, 0.45)';
    ctx.fillRect(-w / 2, 0, w, 3);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.fillRect(-w / 2, 0, w * pct, 3);
    ctx.font = '700 8.5px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.fillText(text, 0, 5);
    ctx.restore();
  }

  _drawShipPanel(ctx, ship) {
    const isGunner = ship.type === 'destroyer' && ship.playerSeat === 'gunner';
    // Circular gauges: the hull (first gauge) is the big ring, the rest are small rings in a column
    const gauges = [];
    const badges = [];
    const bar = (label, pct, color, right) => gauges.push({ label, pct, color, right });
    const badge = (text, color) => badges.push({ text, color });

    bar('CASCO', ship.hp / ship.maxHp, ship.hp < ship.maxHp * 0.35 ? '#ff5c5c' : '#ffffff', `${Math.ceil(ship.hp)} / ${ship.maxHp}`);
    const thr = ship.controls.throttle;
    bar(
      'MÁQUINAS',
      Math.abs(thr),
      ship.boosting ? '#ffd43b' : thr < 0 ? '#ffa94d' : '#4dabf7',
      ship.boosting ? 'TURBO' : thr < -0.05 ? 'ATRÁS' : thr > 0.95 ? 'A TODA MÁQUINA' : thr > 0.05 ? `${Math.round(thr * 100)}%` : 'PARADO · X'
    );

    if (ship.type === 'sub') {
      const t = ship.def.torpedo.reload;
      bar('TORPEDO', 1 - ship.torpReload / t, '#74c0fc', ship.torpReload <= 0.05 ? 'LISTO · CLIC' : `${ship.torpReload.toFixed(1)}s`);
      const st = ship.def.torpedo.salvoReload;
      bar(
        'SALVA DOBLE',
        1 - ship.abilityReload / st,
        '#ffd43b',
        ship.abilityReload <= 0.05 ? 'LISTO · F / CLIC DER.' : `${ship.abilityReload.toFixed(1)}s`
      );
      bar(
        ship.submerged ? 'SUMERGIDO · OXÍGENO' : 'SUPERFICIE · OXÍGENO',
        ship.oxygen,
        ship.oxygen < 0.25 ? '#ff5c5c' : '#74c0fc',
        ship.wantDive ? 'SHIFT EMERGER' : 'SHIFT SUMERGIR'
      );
      const hidden = ship.revealTimer <= 0;
      const statusCol = hidden ? '#74c0fc' : ship.revealReason === 'attack' ? '#ffd43b' : '#ff6b6b';
      const statusTxt = hidden
        ? ship.submerged
          ? 'SUMERGIDO · INVISIBLE E INMUNE'
          : 'OCULTO · INVISIBLE AL ENEMIGO'
        : ship.revealReason === 'attack'
          ? `VISIBLE AL ATACAR · ${ship.revealTimer.toFixed(1)}s`
          : ship.revealReason === 'radar'
            ? `DETECTADO POR ENJAMBRE · ${ship.revealTimer.toFixed(1)}s`
            : `DETECTADO POR SONAR · ${ship.revealTimer.toFixed(1)}s`;
      badge(statusTxt, statusCol);
    } else if (isGunner) {
      const heat = ship.aaHeat || 0;
      const over = !!ship.aaOverheated;
      bar(
        'CALOR AA',
        heat,
        over || heat > 0.8 ? '#ff3b1f' : heat > 0.5 ? '#ffa94d' : '#ffd43b',
        over ? 'SOBRECALENTADA' : `${Math.round(heat * 100)}% · CLIC`
      );
    } else if (ship.type === 'destroyer') {
      const turboCol = ship.boostExhausted ? '#ff8787' : '#ffd43b';
      const turboTxt = ship.boostExhausted
        ? 'ENFRIANDO'
        : ship.boosting
          ? 'ACTIVO'
          : ship.boostEnergy < 0.99 && ship.boostRegenDelay <= 0
            ? 'RECARGANDO'
            : 'SHIFT IMPULSO';
      bar('TURBO', ship.boostEnergy, turboCol, turboTxt);
      const salvoMax = ship.def.salvo.reload;
      bar(
        'ANDANADA PESADA',
        1 - ship.abilityReload / salvoMax,
        '#ff922b',
        ship.abilityReload <= 0.05 ? 'LISTA · CLIC DER.' : `${ship.abilityReload.toFixed(1)}s`
      );
      const depMax = ship.def.depth.reload;
      bar(
        'CARGAS ANTISUB',
        1 - ship.depthReload / depMax,
        '#74c0fc',
        ship.depthReload <= 0.05 ? 'LISTAS · F' : `${ship.depthReload.toFixed(1)}s`
      );
      if (ship.escortedCount > 0) {
        badge(`ESCOLTA ACTIVA · ${ship.escortedCount} BARCO(S) -25% DAÑO`, '#74c0fc');
      } else {
        badge('BLINDAJE TANQUE · PROTEGE BARCOS CERCANOS', 'rgba(255,255,255,0.72)');
      }
    } else {
      const turboCol = ship.boostExhausted ? '#ff8787' : '#ffd43b';
      const turboTxt = ship.boostExhausted
        ? 'ENFRIANDO'
        : ship.boosting
          ? 'ACTIVO'
          : ship.boostEnergy < 0.99 && ship.boostRegenDelay <= 0
            ? 'RECARGANDO'
            : 'SHIFT IMPULSO';
      bar('TURBO', ship.boostEnergy, turboCol, turboTxt);
      const rMax = ship.def.rockets.reload;
      bar(
        '4 COHETES NAVALES',
        ship.rocketQueue > 0 ? 1 : 1 - ship.abilityReload / rMax,
        '#ff922b',
        ship.rocketQueue > 0
          ? 'DISPARANDO'
          : ship.abilityReload <= 0.05
            ? 'LISTO · F / CLIC DER.'
            : `${ship.abilityReload.toFixed(1)}s`
      );
      if (ship.escortShielded) {
        badge('ESCOLTADO POR DESTRUCTOR · -25% DAÑO', '#74c0fc');
      }
    }
    this._renderShipGauges(ctx, ship, isGunner, gauges, badges);
  }

  _renderShipGauges(ctx, ship, isGunner, gauges, badges) {
    const w = 290;
    const small = gauges.slice(1);
    const rowH = 30;
    const bodyH = Math.max(96, small.length * rowH);
    const h = 32 + bodyH + badges.length * 22 + 10;
    const x = this.width - w - 16;
    const y = this.height - h - 16;
    ctx.save();
    // Frosted-glass backdrop (DOM element under the HUD canvas) hugging the panel
    if (this.elGlassShip) {
      const rect = `${x - 50}|${y - 50}|${w + 90}|${h + 90}`;
      if (rect !== this._shipGlassRect) {
        this._shipGlassRect = rect;
        const st = this.elGlassShip.style;
        st.left = `${x - 50}px`;
        st.top = `${y - 50}px`;
        st.width = `${w + 90}px`;
        st.height = `${h + 90}px`;
      }
      this.elGlassShip.classList.remove('hidden');
      this._shipGlassDrawn = true;
    }
    // Text and rings get a light shadow for contrast
    ctx.shadowColor = 'rgba(5, 12, 20, 0.6)';
    ctx.shadowBlur = 0; // no per-frame canvas blur (perf)
    ctx.shadowOffsetY = 0;

    const seat =
      ship.type === 'destroyer'
        ? isGunner
          ? ' · ARTILLERO'
          : ' · TANQUE'
        : ship.type === 'boat'
          ? ' · CAPTURA'
          : ' · ANTIBUQUE';
    ctx.font = '700 11px ui-monospace, Consolas, monospace';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${ship.def.name.toUpperCase()}${seat}`, x + 12, y + 10);
    ctx.textAlign = 'right';
    ctx.fillStyle = ship.boosting ? '#ffd43b' : 'rgba(255,255,255,0.75)';
    ctx.fillText(`${Math.round(Math.abs(ship.speed) * 1.94)} NUDOS`, x + w - 12, y + 10);

    const ring = (cx, cy, r, lw, pct, color) => {
      // Instrument disc behind the arc
      ctx.fillStyle = 'rgba(8, 16, 26, 0.5)';
      ctx.beginPath();
      ctx.arc(cx, cy, r + lw * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = lw;
      ctx.lineCap = 'butt';
      ctx.strokeStyle = 'rgba(5,12,20,0.38)';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      const p = Math.max(0, Math.min(1, pct || 0));
      if (p > 0.001) {
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2);
        ctx.stroke();
      }
    };
    const fit = (text, maxW) => {
      if (ctx.measureText(text).width <= maxW) return text;
      let t = text;
      while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
      return t + '…';
    };

    const top = y + 32;
    // Big ring: hull (priority)
    const hull = gauges[0];
    if (hull) {
      const cx = x + 12 + 36;
      const cy = top + bodyH * 0.5 - 8;
      ring(cx, cy, 32, 6, hull.pct, hull.color);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 11px ui-monospace, Consolas, monospace';
      ctx.fillText(hull.right, cx, cy);
      ctx.font = '700 9.5px ui-monospace, Consolas, monospace';
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.fillText(hull.label, cx, cy + 46);
    }

    // Small rings column
    const colX = x + 12 + 84;
    const textX = colX + 34;
    const textW = x + w - 12 - textX;
    small.forEach((g, i) => {
      const cy = top + i * rowH + rowH * 0.5;
      ring(colX + 13, cy, 11, 3.5, g.pct, g.color);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.font = '700 9px ui-monospace, Consolas, monospace';
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.fillText(fit(g.label, textW), textX, cy - 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(fit(g.right, textW), textX, cy + 10);
    });

    // Status badges
    let row = top + bodyH + 6;
    ctx.textBaseline = 'top';
    ctx.shadowBlur = 0; // no per-frame canvas blur (perf)
    ctx.shadowColor = 'rgba(5, 12, 20, 1)';
    for (const bd of badges) {
      // Menu-style chip: translucent dark fill + 1px white border, white text, colored dot
      ctx.font = '700 9.5px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'left';
      const text = fit(bd.text, w - 40);
      const tw = ctx.measureText(text).width;
      const tx = x + w * 0.5 - (tw + 12) * 0.5;
      ctx.save();
      ctx.shadowBlur = 0;
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = 'rgba(13, 24, 36, 0.6)';
      ctx.fillRect(tx - 8, row - 3, tw + 28, 19);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.lineWidth = 1;
      ctx.strokeRect(tx - 7.5, row - 2.5, tw + 27, 18);
      ctx.restore();
      ctx.fillStyle = bd.color;
      ctx.beginPath();
      ctx.arc(tx + 4, row + 7, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(text, tx + 12, row + 2);
      row += 22;
    }
    ctx.restore();
  }

  _buildClassCards() {
    this.thumbs = renderAircraftThumbnails(TEAM.BLUE);
    if (this.elClassDots) {
      this.elClassDots.innerHTML = '';
      for (const id of CLASS_ORDER) {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'class-dot';
        dot.dataset.classId = id;
        dot.title = AIRCRAFT_CLASSES[id].name;
        dot.addEventListener('click', () => this.selectClass(id));
        this.elClassDots.appendChild(dot);
      }
    }
    this.selectClass(this.selectedClassId);
    this.setSpawnMode('carrier');
  }

  _bindButtons() {
    for (const btn of this.unitButtons) {
      btn.addEventListener('click', () => {
        const unit = btn.dataset.unit;
        if (unit === 'plane') {
          this.setMenuView('plane');
        } else if (unit === 'destroyer') {
          // One destroyer, two seats: reveal the seat choice under the button
          this.elSeatRow?.classList.toggle('hidden');
        } else {
          this.callbacks.onDeployNaval?.(unit);
        }
      });
    }
    for (const btn of this.seatButtons) {
      btn.addEventListener('click', () => this.callbacks.onDeployNaval?.(btn.dataset.unit));
    }
    this.elBtnUnitBack?.addEventListener('click', () => this.setMenuView('picker'));
    this.elBtnDeploy.addEventListener('click', () => {
      this.callbacks.onDeploy(this.selectedClassId, this.selectedSpawnMode);
    });
    this.elClassPrev?.addEventListener('click', () => this.stepClass(-1));
    this.elClassNext?.addEventListener('click', () => this.stepClass(1));
    this.elSpawnPrev?.addEventListener('click', () => this.toggleSpawnMode());
    this.elSpawnNext?.addEventListener('click', () => this.toggleSpawnMode());
    this.elBtnSettings?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.elSettingsPopover?.classList.toggle('hidden');
    });
    window.addEventListener('mousedown', (e) => {
      if (
        this.elSettingsPopover &&
        !this.elSettingsPopover.classList.contains('hidden') &&
        !e.target.closest('#settings-popover') &&
        !e.target.closest('#btn-settings')
      ) {
        this.elSettingsPopover.classList.add('hidden');
      }
    });
    this.elInputSens?.addEventListener('input', () => {
      const pct = Number(this.elInputSens.value);
      if (this.elValSens) this.elValSens.textContent = `${pct}%`;
      this.callbacks.onChangeSensitivity?.(pct / 100);
    });
    this.elBtnQuality?.addEventListener('click', () => {
      this.callbacks.onToggleQuality?.();
    });
    this.elBtnInvert.addEventListener('click', () => {
      const inv = this.callbacks.onToggleInvert();
      this.setInvertLabel(inv);
    });
    this.elBtnMute.addEventListener('click', () => {
      const muted = this.callbacks.onToggleMute();
      this.setMuteLabel(muted);
    });
    for (const btn of this.homeModeButtons) {
      btn.addEventListener('click', () => {
        this.setGameMode(btn.dataset.mode);
        this.callbacks.onSelectGameMode?.(btn.dataset.mode);
      });
    }
    this.elInputPlayerName?.addEventListener('input', () => {
      this.callbacks.onPlayerNameChange?.(this.elInputPlayerName.value);
    });
    this.elBtnHomePlay?.addEventListener('click', () => {
      this.callbacks.onHomePlay?.(this.selectedGameMode);
    });
    this.elBtnHomeDonate?.addEventListener('click', () => this.openFundingModal('donate'));
    this.elBtnHomeFunding?.addEventListener('click', () => this.openFundingModal('plan'));
    this.elBtnFundingClose?.addEventListener('click', () => this.closeFundingModal());
    this.elBtnFundingToDonate?.addEventListener('click', () => this.setFundingTab('donate'));
    for (const tab of this.fundingTabs) {
      tab.addEventListener('click', () => this.setFundingTab(tab.dataset.fundingTab));
    }
    this.elFundingModal?.addEventListener('click', (e) => {
      if (e.target === this.elFundingModal) this.closeFundingModal();
    });
    this.elBtnGoHome?.addEventListener('click', () => this.callbacks.onGoHome?.());
    this.elBtnGoHomePlane?.addEventListener('click', () => this.callbacks.onGoHome?.());
    this.elBtnEndHome?.addEventListener('click', () => this.callbacks.onGoHome?.());
    this.elBtnMenu.addEventListener('click', () => {
      this.elSettingsPopover?.classList.add('hidden');
      this.callbacks.onOpenDeployMenu();
    });
    this.elBtnRestart.addEventListener('click', () => {
      this.callbacks.onRestartMatch();
    });
  }

  stepClass(dir) {
    const idx = CLASS_ORDER.indexOf(this.selectedClassId);
    const next = (idx + dir + CLASS_ORDER.length) % CLASS_ORDER.length;
    this.selectClass(CLASS_ORDER[next]);
  }

  toggleSpawnMode() {
    if (!this.canForwardSpawnNow) {
      this.setSpawnMode('carrier');
      return;
    }
    this.setSpawnMode(this.selectedSpawnMode === 'carrier' ? 'baseB' : 'carrier');
  }

  setInvertLabel(inverted) {
    if (this.elBtnInvert) this.elBtnInvert.textContent = inverted ? 'Invertido' : 'Normal';
  }

  setMuteLabel(muted) {
    if (this.elBtnMute) this.elBtnMute.textContent = muted ? 'Off' : 'On';
  }

  setPlayerNameInput(name) {
    if (this.elInputPlayerName && this.elInputPlayerName.value !== name) {
      this.elInputPlayerName.value = name;
    }
  }

  setHomeThemeLabel(label) {
    if (this.elHomeThemeBadge) this.elHomeThemeBadge.textContent = `AMBIENTE: ${label}`;
  }

  setGameMode(mode) {
    this.selectedGameMode = mode === 'conquest' ? 'conquest' : 'free';
    this.freeMode = this.selectedGameMode === 'free';
    this.elBaseBadgesWrap?.classList.toggle('hidden', this.freeMode);
    this.elFreeModePill?.classList.toggle('hidden', !this.freeMode);
    this.elSpawnDivider?.classList.toggle('hidden', this.freeMode);
    this.elSpawnBlock?.classList.toggle('hidden', this.freeMode);
    this.elBtnUnitBack?.classList.toggle('hidden', this.freeMode);
    if (this.elScoreboardSubtitle) {
      this.elScoreboardSubtitle.textContent = this.freeMode
        ? 'MODO LIBRE · 10 vs 10 · BAJAS Y ASISTENCIAS'
        : `CONQUISTA ${WORLD.START_TICKETS} · 4 BASES · DOMINIO ${WORLD.TOTAL_DOMINATION_TIME}s`;
    }
    this._ioRankKey = '';
    if (!this.freeMode) {
      this.elIoRanking?.classList.add('hidden');
    }
    if (this.freeMode) {
      this.elZoneBanner?.classList.add('hidden');
      this.elZoneSub?.classList.add('hidden');
      this.elMatchAlert?.classList.add('hidden');
    }
    for (const btn of this.homeModeButtons) {
      btn.classList.toggle('active', btn.dataset.mode === this.selectedGameMode);
    }
    if (this.elBtnHomePlayLabel) {
      this.elBtnHomePlayLabel.textContent = 'JUGAR';
    }
  }

  showHomeOverlay() {
    this.elHomeOverlay?.classList.remove('hidden');
    this.elDeployOverlay.classList.add('hidden');
    this.elEndOverlay.classList.add('hidden');
    this.elFlightPanel.classList.add('hidden');
    this.elRadarFrame.classList.add('hidden');
    this.elZoneBanner.classList.add('hidden');
    this.elTopBar?.classList.add('hidden');
    this.elIoRanking?.classList.add('hidden');
  }

  hideHomeOverlay() {
    this.closeFundingModal();
    this.elHomeOverlay?.classList.add('hidden');
    this.elTopBar?.classList.remove('hidden');
  }

  isFundingModalOpen() {
    return !!this.elFundingModal && !this.elFundingModal.classList.contains('hidden');
  }

  openFundingModal(tab = 'plan') {
    this.setFundingTab(tab);
    this.elFundingModal?.classList.remove('hidden');
  }

  closeFundingModal() {
    this.elFundingModal?.classList.add('hidden');
  }

  setFundingTab(tab) {
    const isDonate = tab === 'donate';
    for (const btn of this.fundingTabs) {
      btn.classList.toggle('active', btn.dataset.fundingTab === (isDonate ? 'donate' : 'plan'));
    }
    this.elFundingPanePlan?.classList.toggle('hidden', isDonate);
    this.elFundingPaneDonate?.classList.toggle('hidden', !isDonate);
  }

  _initDonateMethods() {
    const igUrl = 'https://www.instagram.com/coffeecode.ve/';
    const makeLink = (href, label, secondary = false) => {
      const a = document.createElement('a');
      a.className = `donate-btn${secondary ? ' is-secondary' : ''}`;
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = label;
      return a;
    };
    const makeCopyBtn = (value, label = 'COPIAR') => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'donate-btn';
      btn.textContent = label;
      btn.addEventListener('click', () => {
        navigator.clipboard?.writeText(value).catch(() => {});
        btn.textContent = '¡COPIADO!';
        btn.classList.add('is-copied');
        clearTimeout(btn._t);
        btn._t = setTimeout(() => {
          btn.textContent = label;
          btn.classList.remove('is-copied');
        }, 1800);
      });
      return btn;
    };

    // Ko-fi
    if (this.elDonateKofiAction) {
      this.elDonateKofiAction.innerHTML = '';
      const kofiUrl = (DONATE_METHODS.kofiUrl || '').trim();
      if (kofiUrl) {
        this.elDonateKofiAction.appendChild(makeLink(kofiUrl, 'IR A KO-FI ›'));
      } else {
        const pill = document.createElement('span');
        pill.className = 'donate-status-pill';
        pill.textContent = 'PRÓXIMAMENTE';
        this.elDonateKofiAction.appendChild(pill);
      }
    }

    // Binance Pay
    if (this.elDonateBinanceAction) {
      this.elDonateBinanceAction.innerHTML = '';
      const binanceId = (DONATE_METHODS.binanceId || '').trim();
      if (binanceId) {
        if (this.elDonateBinanceSub) {
          this.elDonateBinanceSub.textContent = `ID: ${binanceId}`;
          this.elDonateBinanceSub.classList.add('is-value');
        }
        this.elDonateBinanceAction.appendChild(makeCopyBtn(binanceId, 'COPIAR ID'));
      } else {
        this.elDonateBinanceAction.appendChild(makeLink(igUrl, 'SOLICITAR ID ›', true));
      }
    }

    // Zinli
    if (this.elDonateZinliAction) {
      this.elDonateZinliAction.innerHTML = '';
      const zinliVal = (DONATE_METHODS.zinliValue || '').trim();
      if (zinliVal) {
        const isUrl = /^https?:\/\//i.test(zinliVal);
        if (isUrl) {
          this.elDonateZinliAction.appendChild(makeLink(zinliVal, 'ABRIR ZINLI ›'));
        } else {
          if (this.elDonateZinliSub) {
            this.elDonateZinliSub.textContent = zinliVal;
            this.elDonateZinliSub.classList.add('is-value');
          }
          this.elDonateZinliAction.appendChild(makeCopyBtn(zinliVal, 'COPIAR'));
        }
      } else {
        this.elDonateZinliAction.appendChild(makeLink(igUrl, 'SOLICITAR ›', true));
      }
    }
  }

  // Ring gauges repaint only when the fill changes by >= 1% (avoids a CSS repaint every frame)
  _setRing(el, pct) {
    const v = Math.round(Math.max(0, Math.min(100, pct)));
    if (el._ringP === v) return;
    el._ringP = v;
    el.style.setProperty('--p', v);
  }

  setQualityLabel(fastMode, fps = 60) {
    if (this.elHudFps) this.elHudFps.textContent = `${fps} FPS`;
    if (this.elBtnQuality) this.elBtnQuality.textContent = fastMode ? 'Rápido' : 'Alto';
  }

  toggleRadarZoom() {
    this.radarWideZoom = !this.radarWideZoom;
    return this.radarWideZoom;
  }

  selectClass(classId) {
    if (!AIRCRAFT_CLASSES[classId]) return;
    this.selectedClassId = classId;
    const def = AIRCRAFT_CLASSES[classId];

    if (this.elClassName) this.elClassName.textContent = def.name.toUpperCase();
    if (this.elClassRole) this.elClassRole.textContent = def.role.toUpperCase();
    if (this.elClassThumb && this.thumbs[classId]) this.elClassThumb.src = this.thumbs[classId];
    if (this.elMsSpeed) this.elMsSpeed.style.width = `${def.stats.speed}%`;
    if (this.elMsAgility) this.elMsAgility.style.width = `${def.stats.agility}%`;
    if (this.elMsArmor) this.elMsArmor.style.width = `${def.stats.armor}%`;
    if (this.elMsCapture) this.elMsCapture.style.width = `${def.stats.capture}%`;
    if (this.elClassMeta) {
      this.elClassMeta.innerHTML = `<div>${def.primary.name} · ${def.secondary.name}</div><div style="opacity:0.75;margin-top:3px;font-size:9.5px">${def.summary}</div>`;
    }
    if (this.elClassDots) {
      this.elClassDots.querySelectorAll('.class-dot').forEach((d) => {
        d.classList.toggle('active', d.dataset.classId === classId);
      });
    }
    this.callbacks.onClassPreviewChange?.(classId);
  }

  setSpawnMode(mode) {
    this.selectedSpawnMode = mode === 'baseB' && this.canForwardSpawnNow ? 'baseB' : 'carrier';
    if (this.elSpawnName) {
      this.elSpawnName.textContent =
        this.selectedSpawnMode === 'baseB' ? 'BASE C · FORTALEZA' : 'PORTAAVIONES';
    }
    if (this.elSpawnHint) {
      this.elSpawnHint.textContent =
        this.selectedSpawnMode === 'baseB'
          ? 'Despliegue directo en el centro'
          : this.canForwardSpawnNow
          ? 'Base C disponible con ‹ ›'
          : 'Captura Base C para despliegue avanzado';
    }
  }

  showDeployOverlay(mode = 'start', countdown = 0, canForwardSpawn = false) {
    this.elHomeOverlay?.classList.add('hidden');
    this.elTopBar?.classList.remove('hidden');
    this.elDeployOverlay.classList.remove('hidden');
    this.elFlightPanel.classList.add('hidden');
    this.elRadarFrame.classList.add('hidden');
    this.elZoneBanner.classList.add('hidden');
    this.elIoRanking?.classList.add('hidden');

    this.canForwardSpawnNow = !!canForwardSpawn;
    if (this.elSpawnPrev) this.elSpawnPrev.disabled = !this.canForwardSpawnNow;
    if (this.elSpawnNext) this.elSpawnNext.disabled = !this.canForwardSpawnNow;
    this.setSpawnMode(this.selectedSpawnMode);

    const setBtnText = (txt) => {
      if (this.elBtnDeployLabel) this.elBtnDeployLabel.textContent = txt;
      else this.elBtnDeploy.textContent = txt;
    };

    if (mode === 'respawn' && countdown > 0) {
      this.elDeployStatus.classList.remove('hidden');
      this.elDeployStatus.textContent = `DERRIBADO · REAPARICIÓN EN ${countdown.toFixed(1)}s`;
      this.elBtnDeploy.disabled = true;
      setBtnText(`ESPERANDO ${Math.ceil(countdown)}s`);
    } else if (mode === 'pause') {
      this.elDeployStatus.classList.remove('hidden');
      this.elDeployStatus.textContent = 'EN PAUSA · LA BATALLA CONTINÚA';
      this.elBtnDeploy.disabled = false;
      setBtnText('CONTINUAR');
    } else {
      this.elDeployStatus.classList.add('hidden');
      this.elBtnDeploy.disabled = false;
      setBtnText('DESPEGAR');
    }
  }

  hideDeployOverlay() {
    this.elDeployOverlay.classList.add('hidden');
    this.elFlightPanel.classList.remove('hidden');
    this.elRadarFrame.classList.remove('hidden');
    this.elIoRanking?.classList.toggle('hidden', !this.freeMode);
    this._ioRankKey = '';
    this.navalMode = false;
  }

  showMatchEnd(winnerTeam, tickets, player, reason = 'tickets') {
    this.elDeployOverlay.classList.add('hidden');
    this.elFlightPanel.classList.add('hidden');
    this.elRadarFrame.classList.add('hidden');
    this.elMatchAlert?.classList.add('hidden');
    this.elIoRanking?.classList.add('hidden');
    this.elEndOverlay.classList.remove('hidden');

    const blueWon = winnerTeam === TEAM.BLUE;
    if (this.elEndKicker) {
      this.elEndKicker.textContent =
        reason === 'domination'
          ? 'VICTORIA POR DOMINIO TOTAL (4 BASES)'
          : 'VICTORIA POR AGOTAMIENTO DE REFUERZOS';
    }
    this.elEndTitle.textContent = blueWon ? 'Victoria del Equipo Azul' : 'Victoria del Equipo Rojo';
    this.elEndTitle.style.color = blueWon ? 'var(--blue)' : 'var(--red)';
    this.elEndScoreline.textContent = `${Math.ceil(tickets[TEAM.BLUE])} — ${Math.ceil(tickets[TEAM.RED])}`;
    this.elEndStats.innerHTML = `
      Derribos: <strong>${player.kills}</strong> · Asistencias: <strong>${player.assists || 0}</strong> · Caídas: <strong>${player.deaths}</strong> · Bases: <strong>${player.captures}</strong> · Torretas AA: <strong>${player.turretsDestroyed || 0}</strong>
    `;
  }

  hideMatchEnd() {
    this.elEndOverlay.classList.add('hidden');
  }

  _esc(text) {
    return String(text ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  setScoreboardVisible(visible, entries) {
    this.elScoreboard.classList.toggle('hidden', !visible);
    if (!visible) return;

    const renderTeam = (teamId, tbody) => {
      const list = entries
        .filter((a) => a.team === teamId)
        .sort((a, b) => {
          const sa = a.kills * 3 + (a.assists || 0) * 1.5 + a.captures * 4;
          const sb = b.kills * 3 + (b.assists || 0) * 1.5 + b.captures * 4;
          if (sb !== sa) return sb - sa;
          if (b.kills !== a.kills) return b.kills - a.kills;
          if (a.isPlayer !== b.isPlayer) return a.isPlayer ? -1 : 1;
          return 0;
        });

      tbody.innerHTML = list
        .map(
          (a) => `
          <tr class="${a.isPlayer ? 'is-player' : ''} ${!a.alive ? 'is-dead' : ''}">
            <td>${this._esc(a.callsign)}</td>
            <td>${this._esc(a.unitName || a.def?.name || '')}</td>
            <td>${a.kills}</td>
            <td>${a.assists || 0}</td>
            <td>${a.deaths}</td>
            <td>${a.captures}</td>
          </tr>`
        )
        .join('');
    };

    renderTeam(TEAM.BLUE, this.elSbBlue);
    renderTeam(TEAM.RED, this.elSbRed);
  }

  triggerHitmarker(isKill = false) {
    this.hitmarkerDuration = isKill ? 0.36 : 0.15;
    this.hitmarkerTimer = this.hitmarkerDuration;
    this.hitmarkerKill = isKill;
  }

  pushElimination({ callsign, streak = 1 }) {
    const streakLabel =
      streak === 2
        ? 'DOBLE BAJA'
        : streak === 3
        ? 'TRIPLE BAJA'
        : streak >= 4
        ? `RACHA ×${streak}`
        : '';

    const html = `
      <span class="elim-pip"></span>
      <div class="elim-main">
        <span class="elim-tag">ELIMINADO</span>
        <span class="elim-name">${this._esc(callsign)}</span>
        ${streakLabel ? `<span class="elim-streak">${streakLabel}</span>` : ''}
      </div>
    `;
    // Rapid multi-kills update the last kill row (with the streak tag) instead of stacking more
    // rows in front of the player's view
    const last = this.elimItems[this.elimItems.length - 1];
    if (last && last.kind === 'kill' && !last.fading && last.ttl > 1.0) {
      last.el.innerHTML = html;
      last.ttl = 2.6;
      last.el.style.animation = 'none';
      void last.el.offsetWidth;
      last.el.style.animation = '';
      return;
    }
    const el = document.createElement('div');
    el.className = 'elim-row';
    el.innerHTML = html;
    this._pushElimRow({ el, ttl: 2.6, fading: false, kind: 'kill' });
  }

  pushAssist({ callsign }) {
    const html = `
      <span class="elim-pip"></span>
      <div class="elim-main">
        <span class="elim-tag">ASISTENCIA</span>
        <span class="elim-name">${this._esc(callsign)}</span>
      </div>
    `;
    const el = document.createElement('div');
    el.className = 'elim-row kind-assist';
    el.innerHTML = html;
    this._pushElimRow({ el, ttl: 2.3, fading: false, kind: 'assist' });
  }

  _updateIoRanking(dt, world, aircraftList) {
    if (!world?.freeMode || !this.elIoRanking || !this.elIoRankingList) return;
    if (this.elIoRanking.classList.contains('hidden')) return;

    this._ioRankTimer -= dt;
    if (this._ioRankKey !== '' && this._ioRankTimer > 0) return;
    this._ioRankTimer = 0.25;

    const pilots = [];
    for (const u of aircraftList) {
      if (u.isShip) continue;
      const kills = u.kills || 0;
      const assists = u.assists || 0;
      const deaths = u.deaths || 0;
      const score = kills * 100 + assists * 50;
      pilots.push({
        callsign: u.callsign || 'PILOTO',
        team: u.team,
        isPlayer: !!u.isPlayer,
        kills,
        assists,
        deaths,
        score
      });
    }

    pilots.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.kills !== a.kills) return b.kills - a.kills;
      if (b.assists !== a.assists) return b.assists - a.assists;
      if (a.deaths !== b.deaths) return a.deaths - b.deaths;
      if (a.isPlayer !== b.isPlayer) return a.isPlayer ? -1 : 1;
      return a.callsign.localeCompare(b.callsign);
    });

    const topN = 5;
    const top = pilots.slice(0, topN);
    const playerIdx = pilots.findIndex((p) => p.isPlayer);
    const showPlayerExtra = playerIdx >= topN;
    const topScore = Math.max(100, pilots[0]?.score || 0);

    let key = '';
    for (let i = 0; i < top.length; i++) {
      const p = top[i];
      key += `${i}:${p.callsign}:${p.kills}:${p.assists}:${p.isPlayer ? 1 : 0}|`;
    }
    if (showPlayerExtra) {
      const p = pilots[playerIdx];
      key += `P:${playerIdx}:${p.callsign}:${p.kills}:${p.assists}`;
    }
    if (key === this._ioRankKey) return;
    this._ioRankKey = key;

    const renderRow = (p, rankNum) => {
      const pct = p.score > 0 ? Math.max(8, Math.min(100, Math.round((p.score / topScore) * 100))) : 0;
      const teamCls = p.team === TEAM.BLUE ? 'team-blue' : 'team-red';
      const rankCls = rankNum === 1 ? 'rank-1' : '';
      const playerCls = p.isPlayer ? 'is-player' : '';
      return `
        <div class="io-rank-row ${teamCls} ${rankCls} ${playerCls}">
          <div class="io-rank-fill" style="width:${pct}%"></div>
          <span class="io-rank-pos">#${rankNum}</span>
          <span class="io-rank-dot"></span>
          <span class="io-rank-name">${this._esc(p.callsign)}</span>
          <span class="io-rank-ba">${p.kills}/${p.assists}</span>
          <span class="io-rank-pts">${p.score}</span>
        </div>`;
    };

    let html = top.map((p, i) => renderRow(p, i + 1)).join('');
    if (showPlayerExtra) {
      html += `<div class="io-rank-sep"></div>` + renderRow(pilots[playerIdx], playerIdx + 1);
    }
    this.elIoRankingList.innerHTML = html;
  }

  // At most 2 rows; a new row first evicts the oldest non-kill message so kills stay readable
  _pushElimRow(item) {
    this.elElimFeed.appendChild(item.el);
    this.elimItems.push(item);
    while (this.elimItems.length > 2) {
      let idx = this.elimItems.findIndex((it) => it.kind !== 'kill' && it !== item);
      if (idx < 0) idx = 0;
      const [old] = this.elimItems.splice(idx, 1);
      old.el.remove();
    }
  }

  pushBaseCaptureFeedback(baseId, baseName, ticketShock, perkLabel = '') {
    const el = document.createElement('div');
    el.className = 'elim-row kind-base';
    el.innerHTML = `
      <span class="elim-pip"></span>
      <div class="elim-main">
        <span class="elim-tag">BASE CAPTURADA</span>
        <span class="elim-name">${baseId} · ${baseName.toUpperCase()}</span>
        ${perkLabel ? `<span class="elim-meta">+${perkLabel}</span>` : ''}
      </div>
      <span class="elim-pts">-${ticketShock} RIVAL</span>
    `;
    this._pushElimRow({ el, ttl: 2.8, fading: false, kind: 'capture' });
  }

  pushBaseEventFeedback(title, detail, kind = 'base') {
    // Same message again (capture pulses, repeated fly-bys...): refresh the row, don't add one
    const dup = this.elimItems.find((it) => it.title === title && !it.fading);
    if (dup) {
      const meta = dup.el.querySelector('.elim-meta');
      if (meta) meta.textContent = detail;
      dup.ttl = 2.2;
      return;
    }
    // Minor info never pushes a fresh kill confirmation off the screen
    const freshKill = this.elimItems.some((it) => it.kind === 'kill' && it.ttl > 1.6);
    if (freshKill && this.elimItems.length >= 2) return;
    const el = document.createElement('div');
    el.className = `elim-row kind-${kind}`;
    el.innerHTML = `
      <span class="elim-pip"></span>
      <div class="elim-main">
        <span class="elim-name">${title}</span>
        <span class="elim-meta">${detail}</span>
      </div>
    `;
    this._pushElimRow({ el, ttl: 2.2, fading: false, kind: 'info', title });
  }

  triggerDamageIndicator(angleRad) {
    // Merge with an existing recent indicator from roughly the same direction, or add a new one
    for (const arc of this.damageArcs) {
      const diff = Math.abs(Math.atan2(Math.sin(arc.angle - angleRad), Math.cos(arc.angle - angleRad)));
      if (diff < 0.35) {
        arc.angle = angleRad;
        arc.ttl = 0.9;
        arc.maxTtl = 0.9;
        return;
      }
    }
    this.damageArcs.push({ angle: angleRad, ttl: 0.9, maxTtl: 0.9 });
    if (this.damageArcs.length > 4) this.damageArcs.shift();
  }

  showToast(text, duration = 2.2) {
    this.elToast.textContent = text;
    this.elToast.classList.remove('hidden');
    this.toastTimer = duration;
  }

  pushKillfeed(attacker, victim) {
    const aCls = attacker && attacker.team === TEAM.BLUE ? 'kf-blue' : 'kf-red';
    const vCls = victim.team === TEAM.BLUE ? 'kf-blue' : 'kf-red';
    const aName = attacker ? this._esc(attacker.callsign) : 'TERRENO';
    const vName = this._esc(victim.callsign);
    const html = `<span class="${aCls}">${aName}</span><span class="kf-sep">→</span><span class="${vCls}">${vName}</span>`;
    // Shorter and capped at 4 so the top-right corner stays clear in big 10v10 fights
    this.killfeedItems.unshift({ html, ttl: 5 });
    if (this.killfeedItems.length > 4) this.killfeedItems.pop();
    this._renderKillfeed();
  }

  _renderKillfeed() {
    this.elKillfeed.innerHTML = this.killfeedItems
      .map((item) => `<div class="kf-item">${item.html}</div>`)
      .join('');
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  _setZoneSubHtml(html) {
    if (!this.elZoneSub) return;
    if (this._lastZoneSubHtml !== html) {
      this._lastZoneSubHtml = html;
      this.elZoneSub.innerHTML = html;
    }
    this.elZoneSub.classList.remove('hidden');
  }

  update(dt, state) {
    // Ship panel glass: hide it if the ship panel was not drawn last frame
    if (!this._shipGlassDrawn && this.elGlassShip) this.elGlassShip.classList.add('hidden');
    this._shipGlassDrawn = false;
    const {
      tickets,
      bleedingTeam = TEAM.NEUTRAL,
      dominationTeam = TEAM.NEUTRAL,
      dominationTimer = 0,
      finalPhase = false,
      world,
      player,
      aircraftList,
      camera,
      lockedTarget,
      leadAssistActive,
      cloudMist = 0,
      mousePos,
      flying
    } = state;

    // Timers
    if (this.hitmarkerTimer > 0) this.hitmarkerTimer = Math.max(0, this.hitmarkerTimer - dt);
    for (let i = this.damageArcs.length - 1; i >= 0; i--) {
      this.damageArcs[i].ttl -= dt;
      if (this.damageArcs[i].ttl <= 0) this.damageArcs.splice(i, 1);
    }
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.elToast.classList.add('hidden');
    }

    // Prune killfeed
    let kfChanged = false;
    for (let i = this.killfeedItems.length - 1; i >= 0; i--) {
      this.killfeedItems[i].ttl -= dt;
      if (this.killfeedItems[i].ttl <= 0) {
        this.killfeedItems.splice(i, 1);
        kfChanged = true;
      }
    }
    if (kfChanged) this._renderKillfeed();

    // Age out subtle elimination banners cleanly
    for (let i = this.elimItems.length - 1; i >= 0; i--) {
      const item = this.elimItems[i];
      item.ttl -= dt;
      if (item.ttl <= 0.35 && !item.fading) {
        item.fading = true;
        item.el.classList.add('is-fading');
      }
      if (item.ttl <= 0) {
        item.el.remove();
        this.elimItems.splice(i, 1);
      }
    }

    // Update top bar: Free Mode shows team kills; Conquest shows remaining tickets
    if (world.freeMode && state.freeKills) {
      const kB = state.freeKills[TEAM.BLUE] || 0;
      const kR = state.freeKills[TEAM.RED] || 0;
      const maxK = Math.max(20, kB, kR);
      this.elScoreBlue.textContent = kB;
      this.elScoreRed.textContent = kR;
      this.elBarBlue.style.width = `${(kB / maxK) * 100}%`;
      this.elBarRed.style.width = `${(kR / maxK) * 100}%`;
      this.elBleedBlue?.classList.add('hidden');
      this.elBleedRed?.classList.add('hidden');
    } else {
      const tB = Math.max(0, Math.ceil(tickets[TEAM.BLUE]));
      const tR = Math.max(0, Math.ceil(tickets[TEAM.RED]));
      this.elScoreBlue.textContent = tB;
      this.elScoreRed.textContent = tR;
      this.elBarBlue.style.width = `${(tB / WORLD.START_TICKETS) * 100}%`;
      this.elBarRed.style.width = `${(tR / WORLD.START_TICKETS) * 100}%`;
      this.elBleedBlue?.classList.toggle('hidden', bleedingTeam !== TEAM.BLUE);
      this.elBleedRed?.classList.toggle('hidden', bleedingTeam !== TEAM.RED);
    }

    // Match tension status pill (15s Total Domination or Final Phase)
    if (this.elMatchAlert) {
      if (dominationTeam !== TEAM.NEUTRAL) {
        this.elMatchAlert.classList.remove('hidden', 'dom-blue', 'dom-red', 'final-phase');
        const sec = Math.max(0, dominationTimer).toFixed(1);
        if (dominationTeam === TEAM.BLUE) {
          this.elMatchAlert.classList.add('dom-blue');
          this.elMatchAlert.textContent = `DOMINIO TOTAL AZUL · ${sec}s`;
        } else {
          this.elMatchAlert.classList.add('dom-red');
          this.elMatchAlert.textContent = `DOMINIO TOTAL ROJO · ¡ROMPE UNA BASE! ${sec}s`;
        }
      } else if (finalPhase) {
        this.elMatchAlert.classList.remove('hidden', 'dom-blue', 'dom-red', 'final-phase');
        this.elMatchAlert.classList.add('final-phase');
        this.elMatchAlert.textContent = 'FASE FINAL · REAPARICIÓN RÁPIDA';
      } else {
        this.elMatchAlert.classList.add('hidden');
      }
    }

    // Update base badges A, B, C
    for (const b of world.bases) {
      const el = this.elBaseBadges[b.id];
      if (!el) continue;
      el.classList.toggle('owner-blue', b.owner === TEAM.BLUE);
      el.classList.toggle('owner-red', b.owner === TEAM.RED);
      el.classList.toggle('contested', b.contested);
      const fill = el.querySelector('.base-meter-fill');
      fill.style.width = `${Math.abs(b.progress) * 100}%`;
      fill.style.background =
        b.progress >= 0
          ? b.owner === TEAM.BLUE
            ? '#ffffff'
            : TEAM_META[TEAM.BLUE].hex
          : b.owner === TEAM.RED
          ? '#ffffff'
          : TEAM_META[TEAM.RED].hex;
    }

    // Live .io-style ranking in Free Mode
    if (world.freeMode) {
      this._updateIoRanking(dt, world, aircraftList);
    }

    // Clear 2D overlay canvas
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    if (!flying || !player.alive) {
      this.elZoneBanner.classList.add('hidden');
      return;
    }

    // Update flight telemetry panel
    const def = player.def;
    const kmh = Math.round(player.speed * 3.6);
    this.elSpeed.textContent = kmh;
    this.elAlt.textContent = Math.max(0, Math.round(player.position.y * 2.5));
    const ord = player.def.ordnance;
    this.elClass.textContent = ord ? `${def.name.toUpperCase()} · ${player.ordnance}/${ord.count}` : def.name.toUpperCase();

    // Live W / S / Shift speed & throttle bar
    const minS = def.minSpeed * 0.9;
    const topS = def.boostSpeed;
    const speedPct = THREE.MathUtils.clamp(((player.speed - minS) / (topS - minS)) * 100, 2, 100);
    const cruisePct = THREE.MathUtils.clamp(((def.cruiseSpeed - minS) / (topS - minS)) * 100, 0, 100);
    const maxPct = THREE.MathUtils.clamp(((def.maxSpeed - minS) / (topS - minS)) * 100, 0, 100);

    const thr = player.controls.throttle;
    const isBoosting = player.boosting || player.dashTimer > 0;
    this.elSpeedBar.style.width = `${speedPct}%`;
    this._setRing(this.elSpeedBar, speedPct); // ring gauge fill
    this.elCruiseTick.style.left = `${cruisePct}%`;
    this.elMaxTick.style.left = `${maxPct}%`;
    this.elKeyW.classList.toggle('active-w', thr > 0.1);
    this.elKeyS.classList.toggle('active-s', thr < -0.1);
    this.elSpeedBar.classList.toggle('boosting', isBoosting);
    this.elSpeedBar.classList.toggle('accelerating', !isBoosting && thr > 0.1);
    this.elSpeedBar.classList.toggle('braking', !isBoosting && thr < -0.1);

    if (player.empTimer > 0) {
      this.elThrottleState.textContent = `PEM ${player.empTimer.toFixed(1)}s`;
      this.elThrottleState.style.color = '#66e3ff';
    } else if (player.stealthTimer > 0) {
      this.elThrottleState.textContent = `SIGILO ${player.stealthTimer.toFixed(1)}s`;
      this.elThrottleState.style.color = '#66e3ff';
    } else if (player.vulcanoSpin > 0.15) {
      this.elThrottleState.textContent = `MINIGUN ${Math.round(player.vulcanoSpin * 100)}%`;
      this.elThrottleState.style.color = 'var(--amber)';
    } else if (isBoosting || player.stormBoostTimer > 0) {
      this.elThrottleState.textContent = player.stormBoostTimer > 0 ? 'SOBRECARGA' : 'IMPULSO';
      this.elThrottleState.style.color = 'var(--amber)';
    } else if (thr > 0.1) {
      this.elThrottleState.textContent = 'ACELERANDO';
      this.elThrottleState.style.color = 'var(--blue)';
    } else if (thr < -0.1) {
      this.elThrottleState.textContent = def.brakeTurnBonus ? 'GIRO CERRADO' : 'FRENANDO';
      this.elThrottleState.style.color = def.brakeTurnBonus ? 'var(--amber)' : 'var(--text-dim)';
    } else {
      this.elThrottleState.textContent = 'CRUCERO';
      this.elThrottleState.style.color = '#ffffff';
    }
    const hpPct = Math.max(0, (player.hp / player.maxHp) * 100);
    this.elHpText.textContent = `${Math.ceil(player.hp)} / ${player.maxHp}`;
    this.elHpBar.style.width = `${hpPct}%`;
    this._setRing(this.elHpBar, hpPct);
    this.elHpBar.classList.toggle('regen', !!player.autoRegenActive);
    this.elHpBar.classList.toggle('low', hpPct < 35 && !player.autoRegenActive);
    this.elBoostBar.style.width = `${player.boostEnergy * 100}%`;
    this._setRing(this.elBoostBar, (player.boostEnergy * 100));
    this.elBoostBar.classList.toggle('exhausted', !!player.boostExhausted);
    if (this.elBoostHint) {
      if (player.boostExhausted) {
        this.elBoostHint.textContent = 'ENFRIANDO';
        this.elBoostHint.style.color = '#ff8787';
      } else if (player.boosting) {
        this.elBoostHint.textContent = 'ACTIVO';
        this.elBoostHint.style.color = 'var(--amber)';
      } else if (player.boostEnergy < 0.99 && player.boostRegenDelay <= 0) {
        this.elBoostHint.textContent = 'RECARGANDO';
        this.elBoostHint.style.color = 'var(--teal)';
      } else {
        this.elBoostHint.textContent = 'SHIFT';
        this.elBoostHint.style.color = '#ffffff';
      }
    }

    this.elSecName.textContent = player.def.secondary.name.toUpperCase();
    const secReady = player.secondaryCooldown <= 0.05;
    const secPct = secReady
      ? 100
      : (1 - player.secondaryCooldown / player.def.secondary.cooldown) * 100;
    this.elSecBar.style.width = `${secPct}%`;
    this._setRing(this.elSecBar, Math.max(0, secPct));
    if (player.empTimer > 0) {
      this.elSecState.textContent = 'BLOQUEADO · PEM';
      this.elSecState.style.color = '#66e3ff';
    } else if (player.stealthTimer > 0) {
      this.elSecState.textContent = `CRÍTICO +60%`;
      this.elSecState.style.color = '#66e3ff';
    } else if (player.shieldTimer > 0) {
      this.elSecState.textContent = `ESCUDO ${player.shieldTimer.toFixed(1)}s`;
      this.elSecState.style.color = 'var(--amber)';
    } else {
      this.elSecState.textContent = secReady
        ? 'LISTO · F'
        : `${player.secondaryCooldown.toFixed(1)}s`;
      this.elSecState.style.color = '#ffffff';
    }

    // Check if player is inside enemy restricted home carrier, landed/approaching friendly carrier, capturing a fleet carrier, or in a base
    this.elZoneSub?.classList.add('hidden');
    let capturingCarrier = null;
    let carrierPres = null;
    if (world.carriers) {
      for (const c of world.carriers) {
        if (!c.capturable) continue;
        const pres = c.hasAircraftPresence(player.id);
        if (pres.active && (c.owner !== TEAM.BLUE || c.progress < 0.99 || c.contested)) {
          capturingCarrier = c;
          carrierPres = pres;
          if (pres.inside) break;
        }
      }
    }

    if (player.inEnemyRestricted) {
      this.elZoneBanner.classList.remove('hidden');
      this.elZoneTitle.textContent = 'PORTAAVIONES ENEMIGO PROTEGIDO';
      this.elZoneStatus.textContent = 'FUEGO ANTIAÉREO · RETÍRATE';
      this.elZoneStatus.style.color = 'var(--red)';
      this.elZoneBarFill.style.width = '100%';
      this.elZoneBarFill.style.background = 'var(--red)';
    } else if (player.landingState === 'LANDED') {
      const pct = Math.round(player.resupplyProgress * 100);
      const rem = Math.max(0, player.resupplyDuration - player.resupplyTimer).toFixed(1);
      this.elZoneBanner.classList.remove('hidden');
      this.elZoneTitle.textContent = `PORTAAVIONES · RECARGANDO ${pct}%`;
      this.elZoneStatus.textContent = `LISTO EN ${rem}s (W ABORTAR)`;
      this.elZoneStatus.style.color = 'var(--teal)';
      this.elZoneBarFill.style.width = `${pct}%`;
      this.elZoneBarFill.style.background = 'var(--teal)';
    } else if (player.landingState === 'TAKEOFF') {
      this.elZoneBanner.classList.remove('hidden');
      this.elZoneTitle.textContent = 'PORTAAVIONES · CATAPULTA';
      this.elZoneStatus.textContent = 'AVIÓN REPARADO Y LISTO';
      this.elZoneStatus.style.color = 'var(--teal)';
      this.elZoneBarFill.style.width = '100%';
      this.elZoneBarFill.style.background = 'var(--teal)';
    } else if (capturingCarrier) {
      const graceSuffix =
        carrierPres && !carrierPres.inside
          ? ` · GIRO ${carrierPres.graceRemaining.toFixed(1)}s`
          : '';
      this.elZoneBanner.classList.remove('hidden');
      this.elZoneTitle.textContent = `${capturingCarrier.name.toUpperCase()} (${capturingCarrier.id})`;
      if (capturingCarrier.contested) {
        this.elZoneStatus.textContent = `EN DISPUTA${graceSuffix}`;
        this.elZoneStatus.style.color = 'var(--amber)';
      } else if (capturingCarrier.capturingTeam === TEAM.BLUE) {
        this.elZoneStatus.textContent = `${
          capturingCarrier.owner === TEAM.RED ? 'NEUTRALIZANDO' : 'CAPTURANDO'
        }${graceSuffix}`;
        this.elZoneStatus.style.color = 'var(--blue)';
      } else {
        this.elZoneStatus.textContent = `PORTAAVIONES RIVAL${graceSuffix}`;
        this.elZoneStatus.style.color = 'var(--red)';
      }
      this.elZoneBarFill.style.width = `${Math.abs(capturingCarrier.progress) * 100}%`;
      this.elZoneBarFill.style.background =
        capturingCarrier.progress >= 0 ? 'var(--blue)' : 'var(--red)';
      this._setZoneSubHtml(`<span>AZUL ${capturingCarrier.blueCount} vs ${capturingCarrier.redCount} ROJO</span><span>CAPTURA PARA ACTIVAR RECARGA Y VIDA</span>`);
    } else if (player.inSupplyApproach) {
      this.elZoneBanner.classList.remove('hidden');
      this.elZoneTitle.textContent = 'PORTAAVIONES ALIADO · RECARGA';
      this.elZoneStatus.textContent =
        player.position.y < 68
          ? 'REPARANDO · S PARA ATERRIZAR EN CUBIERTA'
          : 'BAJA A CUBIERTA O ATERRIZA (S FRENAR)';
      this.elZoneStatus.style.color = 'var(--teal)';
      this.elZoneBarFill.style.width = `${Math.min(100, (player.hp / player.maxHp) * 100)}%`;
      this.elZoneBarFill.style.background = 'var(--teal)';
    } else {
      let activeBase = null;
      let activePresence = null;
      for (const b of world.bases) {
        const pres = b.hasAircraftPresence
          ? b.hasAircraftPresence(player.id)
          : {
              active:
                player.position.y <= WORLD.BASE_CAPTURE_MAX_Y &&
                (player.position.x - b.position.x) ** 2 +
                  (player.position.z - b.position.z) ** 2 <=
                  b.radius * b.radius,
              inside: true,
              graceRemaining: WORLD.BASE_GRACE_TIME
            };
        if (pres.active) {
          activeBase = b;
          activePresence = pres;
          if (pres.inside) break;
        }
      }
      if (activeBase) {
        const graceSuffix =
          activePresence && !activePresence.inside
            ? ` · GIRO ${activePresence.graceRemaining.toFixed(1)}s`
            : '';
        this.elZoneBanner.classList.remove('hidden');
        this.elZoneTitle.textContent = `BASE ${activeBase.id} · ${activeBase.name.toUpperCase()}`;
        if (activeBase.contested) {
          this.elZoneStatus.textContent = `EN DISPUTA${graceSuffix}`;
          this.elZoneStatus.style.color = 'var(--amber)';
        } else if (activeBase.owner === TEAM.BLUE && activeBase.progress >= 0.99) {
          this.elZoneStatus.textContent = `ALIADA · ${activeBase.perk.short}`;
          this.elZoneStatus.style.color = 'var(--teal)';
        } else if (activeBase.capturingTeam === TEAM.BLUE) {
          this.elZoneStatus.textContent = `${
            activeBase.owner === TEAM.RED ? 'NEUTRALIZANDO' : 'CAPTURANDO'
          }${graceSuffix}`;
          this.elZoneStatus.style.color = 'var(--blue)';
        } else {
          this.elZoneStatus.textContent = `ZONA ENEMIGA${graceSuffix}`;
          this.elZoneStatus.style.color = 'var(--red)';
        }
        this.elZoneBarFill.style.width = `${Math.abs(activeBase.progress) * 100}%`;
        this.elZoneBarFill.style.background =
          activeBase.progress >= 0 ? 'var(--blue)' : 'var(--red)';

        if (this.elZoneSub) {
          let subRight = activeBase.perk.desc.toUpperCase();
          if (activeBase.owner === TEAM.RED) {
            subRight = activeBase.turretAlive
              ? 'DESTRUYE AA (-50% CONTROL)'
              : 'AA DESTRUIDA · VEL. x1.35';
          } else if (activeBase.owner !== TEAM.BLUE || activeBase.progress < 0.99) {
            subRight = 'PASADA BAJA +18% · DERRIBO +25%';
          }
          this._setZoneSubHtml(`<span>AZUL ${activeBase.blueCount} vs ${activeBase.redCount} ROJO</span><span>${subRight}</span>`);
        }
      } else {
        this.elZoneBanner.classList.add('hidden');
      }
    }

    // Draw subtle soft edge mist when slicing directly through a cumulus cloud (center stays clear!)
    if (cloudMist > 0.02) {
      const grad = ctx.createRadialGradient(
        this.width * 0.5,
        this.height * 0.5,
        Math.min(this.width, this.height) * 0.22,
        this.width * 0.5,
        this.height * 0.5,
        Math.max(this.width, this.height) * 0.72
      );
      grad.addColorStop(0, `rgba(240, 250, 255, ${(cloudMist * 0.06).toFixed(3)})`);
      grad.addColorStop(1, `rgba(232, 247, 255, ${(cloudMist * 0.34).toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    // Draw crisp 2D tactical HUD elements
    camera.getWorldDirection(_camForward);
    this._drawBaseMarkers(ctx, world, player, camera);
    this._drawAircraftMarkers(ctx, aircraftList, player, lockedTarget, camera);
    this._drawSpeedTape(ctx, player);
    this._drawReticleAndAim(ctx, player, lockedTarget, leadAssistActive, mousePos, camera);
    this._drawOrdnance(ctx, player, mousePos, camera);
    this._drawRadar(ctx, world, aircraftList, player);
    this._drawGyro(ctx, player);
  }

  // Artillado ground bomb-impact marker only (no bars or text hanging under the shooting cursor)
  _drawOrdnance(ctx, player, mousePos, camera) {
    const ord = player.def.ordnance;
    if (!ord) return;

    if (ord.type === 'bombs' && player.ordnance > 0 && player.landingState === 'AIRBORNE') {
      const h = Math.max(1, player.position.y - 1);
      const vy = player.velocity.y;
      const t = (vy + Math.sqrt(vy * vy + 2 * 34 * h)) / 34;
      _bombImpact.set(
        player.position.x + player.velocity.x * 0.92 * t,
        0.5,
        player.position.z + player.velocity.z * 0.92 * t
      );
      const p = this._projectToScreen(_bombImpact, camera);
      if (p.inFront) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.strokeStyle = 'rgba(12, 22, 34, 0.45)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(0, -6.5);
        ctx.lineTo(6.5, 0);
        ctx.lineTo(0, 6.5);
        ctx.lineTo(-6.5, 0);
        ctx.closePath();
        ctx.stroke();
        ctx.strokeStyle = '#ffd43b';
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  _drawSpeedTape(ctx, player) {
    const def = player.def;
    const minS = def.minSpeed * 0.9;
    const topS = def.boostSpeed;
    const norm = THREE.MathUtils.clamp((player.speed - minS) / (topS - minS), 0, 1);
    const cruiseNorm = THREE.MathUtils.clamp((def.cruiseSpeed - minS) / (topS - minS), 0, 1);
    const maxNorm = THREE.MathUtils.clamp((def.maxSpeed - minS) / (topS - minS), 0, 1);

    const thr = player.controls.throttle;
    const isBoosting = player.boosting || player.dashTimer > 0;
    const kmh = Math.round(player.speed * 3.6);

    const x = 26;
    const h = 152;
    const topY = this.height * 0.5 - h * 0.5;
    const botY = topY + h;
    const barW = 7;

    ctx.save();

    // Clean translucent vertical speed rail matching the lightweight HUD
    ctx.fillStyle = 'rgba(13, 24, 36, 0.36)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.lineWidth = 1;
    ctx.fillRect(x, topY, barW, h);
    ctx.strokeRect(x, topY, barW, h);

    // Live filled level from bottom
    const fillH = Math.max(2, norm * h);
    const fillCol = isBoosting
      ? '#ffd43b'
      : thr > 0.1
      ? '#ffffff'
      : thr < -0.1
      ? 'rgba(255, 255, 255, 0.5)'
      : '#74c0fc';
    ctx.fillStyle = fillCol;
    ctx.fillRect(x + 1, botY - fillH, barW - 2, fillH);

    // Cruise and Max (W) reference ticks
    const cruiseY = botY - cruiseNorm * h;
    const maxY = botY - maxNorm * h;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x - 3, cruiseY);
    ctx.lineTo(x + barW + 3, cruiseY);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 212, 59, 0.9)';
    ctx.beginPath();
    ctx.moveTo(x - 2, maxY);
    ctx.lineTo(x + barW + 3, maxY);
    ctx.stroke();

    // Moving pointer triangle + crisp floating KM/H readout
    const py = botY - norm * h;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(x + barW + 2, py);
    ctx.lineTo(x + barW + 7, py - 3.5);
    ctx.lineTo(x + barW + 7, py + 3.5);
    ctx.closePath();
    ctx.fill();

    const tagX = x + barW + 10;
    const tagW = 46;
    const tagH = 17;
    ctx.fillStyle = 'rgba(13, 24, 36, 0.54)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.fillRect(tagX, py - tagH * 0.5, tagW, tagH);
    ctx.strokeRect(tagX, py - tagH * 0.5, tagW, tagH);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 11px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${kmh}`, tagX + tagW * 0.5, py + 0.5);

    // Top / Bottom key cues (no expensive per-frame canvas shadowBlur)
    ctx.font = '700 10px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'left';
    if (isBoosting) {
      ctx.fillStyle = '#ffd43b';
      ctx.fillText('SHIFT ▲▲', x - 2, topY - 10);
    } else {
      ctx.fillStyle = thr > 0.1 ? '#ffffff' : 'rgba(255, 255, 255, 0.86)';
      ctx.fillText(thr > 0.1 ? 'W ▲' : 'W', x - 1, topY - 10);
    }

    ctx.fillStyle = thr < -0.1 ? '#ffffff' : 'rgba(255, 255, 255, 0.86)';
    ctx.fillText(thr < -0.1 ? 'S ▼' : 'S', x - 1, botY + 12);

    ctx.restore();
  }

  _projectToScreen(worldPos, camera) {
    _proj.copy(worldPos).project(camera);
    const inFront = _proj.z < 1;
    const x = (_proj.x * 0.5 + 0.5) * this.width;
    const y = (-_proj.y * 0.5 + 0.5) * this.height;
    return { x, y, inFront };
  }

  _drawBaseMarkers(ctx, world, player, camera) {
    if (world?.freeMode) return;
    const pad = 42;
    for (const b of world.bases) {
      _tmpWorld.copy(b.beaconPos);
      _tmpWorld.y += 76;
      const p = this._projectToScreen(_tmpWorld, camera);
      const dist = Math.round(player.position.distanceTo(b.position));

      let sx = p.x;
      let sy = p.y;
      let clamped = false;

      if (!p.inFront) {
        sx = this.width - sx;
        sy = this.height - pad;
        clamped = true;
      }
      if (sx < pad || sx > this.width - pad || sy < 72 || sy > this.height - pad) {
        sx = Math.max(pad, Math.min(this.width - pad, sx));
        sy = Math.max(74, Math.min(this.height - pad, sy));
        clamped = true;
      }

      const color = b.contested
        ? '#d98218'
        : b.owner === TEAM.BLUE
        ? '#2563a6'
        : b.owner === TEAM.RED
        ? '#c93b32'
        : '#475569';

      ctx.save();
      ctx.translate(sx, sy);

      // Dark menu-style badge: translucent ink fill, thin white border, owner-coloured letter
      const letterCol = b.contested
        ? '#ffd43b'
        : b.owner === TEAM.BLUE
        ? '#74c0fc'
        : b.owner === TEAM.RED
        ? '#ff8787'
        : '#ffffff';
      ctx.fillStyle = 'rgba(13, 24, 36, 0.72)';
      ctx.fillRect(-11, -11, 22, 22);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-10.25, -10.25, 20.5, 20.5);
      // owner colour as a thin bottom bar
      ctx.fillStyle = color;
      ctx.fillRect(-11, 9, 22, 2);

      ctx.fillStyle = letterCol;
      ctx.font = '700 12px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.id, 0, 0.5);

      if (!clamped) {
        // Cheap dark outline instead of canvas shadowBlur (blur is very expensive per frame)
        ctx.font = '600 10px ui-monospace, Consolas, monospace';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(5, 12, 20, 0.75)';
        ctx.strokeText(`${dist}m`, 0, 21);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(`${dist}m`, 0, 21);
      }

      ctx.restore();

      // Subtle 3D target bracket on enemy active Base AA Turret only when in firing range (and unit can shoot it)
      const canShootTurret =
        !player.isShip || (player.type !== 'sub' && !(player.type === 'destroyer' && player.playerSeat === 'gunner'));
      const turretDist = Math.min(380, this._getFiringRange(player));
      if (canShootTurret && b.turretAlive && b.owner !== TEAM.NEUTRAL && b.owner !== player.team && dist <= turretDist) {
        const tp = this._projectToScreen(b.turretWorldPos, camera);
        if (tp.inFront && tp.x > 16 && tp.x < this.width - 16 && tp.y > 50 && tp.y < this.height - 16) {
          ctx.save();
          ctx.translate(tp.x, tp.y);
          ctx.strokeStyle = '#f08c00';
          ctx.lineWidth = 1.6;
          ctx.strokeRect(-7, -7, 14, 14);
          // Thin turret HP bar
          const pct = Math.max(0, b.turretHp / b.turretMaxHp);
          ctx.fillStyle = 'rgba(20, 32, 43, 0.45)';
          ctx.fillRect(-11, -13, 22, 3);
          ctx.fillStyle = '#ff6b35';
          ctx.fillRect(-11, -13, 22 * pct, 3);
          ctx.fillStyle = '#14202b';
          ctx.font = '700 9px ui-monospace, Consolas, monospace';
          ctx.textAlign = 'center';
          ctx.fillText('AA', 0, 16);
          ctx.restore();
        }
      }
    }

    // 3D markers for Aircraft Carriers (only relevant when flying a plane)
    if (player.isShip) return;
    const lowHp = player.hp < player.maxHp * 0.65;
    for (const c of world.carriers || []) {
      const isFriendly = c.owner === player.team;
      const isNeutral = c.owner === TEAM.NEUTRAL;
      if (!c.capturable && !isFriendly) continue;

      _tmpWorld.copy(c.position);
      _tmpWorld.y += 46;
      const p = this._projectToScreen(_tmpWorld, camera);
      const dist = Math.round(player.position.distanceTo(c.position));
      if (!isFriendly && dist > 1050) continue;

      if (p.inFront || (isFriendly && lowHp)) {
        let sx = p.inFront ? p.x : this.width - p.x;
        let sy = p.inFront ? p.y : this.height - pad;
        let clamped = !p.inFront;
        if (sx < pad || sx > this.width - pad || sy < 72 || sy > this.height - pad) {
          sx = Math.max(pad, Math.min(this.width - pad, sx));
          sy = Math.max(74, Math.min(this.height - pad, sy));
          clamped = true;
        }
        if (!clamped || (isFriendly && lowHp)) {
          const borderCol = isFriendly ? '#12b886' : isNeutral ? '#64748b' : '#c93b32';
          ctx.save();
          ctx.translate(sx, sy);
          ctx.fillStyle = 'rgba(246, 248, 250, 0.9)';
          ctx.strokeStyle = borderCol;
          ctx.lineWidth = 2;
          ctx.fillRect(-11, -9, 22, 18);
          ctx.strokeRect(-11, -9, 22, 18);
          ctx.fillStyle = borderCol;
          ctx.font = '700 13px ui-monospace, Consolas, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('+', 0, 0.5);
          if (!clamped) {
            ctx.fillStyle = 'rgba(20, 32, 43, 0.8)';
            ctx.font = '600 9.5px ui-monospace, Consolas, monospace';
            const tag = c.capturable ? c.id : 'BASE';
            ctx.fillText(`${tag} ${dist}m`, 0, 18);
          }
          ctx.restore();
        }
      }
    }
  }

  _getFiringRange(player) {
    if (player.isShip) {
      if (player.type === 'destroyer') {
        return player.playerSeat === 'gunner' ? player.def.aa.range : player.def.main.range;
      }
      if (player.type === 'boat') return player.def.main.range;
      if (player.type === 'sub') return player.def.torpedo.range;
      return 500;
    }
    if (player.classId === 'caza' && player.ordnance > 0) return 650;
    return player.def?.primary?.range || 480;
  }

  _drawAircraftMarkers(ctx, aircraftList, player, lockedTarget, camera) {
    const fireRange = this._getFiringRange(player);
    const playerIsShip = !!player.isShip;
    const playerIsAAGunner = playerIsShip && player.type === 'destroyer' && player.playerSeat === 'gunner';
    const playerIsSurfaceGunner = playerIsShip && !playerIsAAGunner;

    for (const a of aircraftList) {
      if (!a.alive || a === player) continue;
      const isEnemy = a.team !== player.team;
      const isShip = !!a.isShip;

      // Enemy submarines are completely invisible unless revealed (attacking or sonar/radar)
      if (isEnemy && (a.stealthTimer > 0 || (isShip && a.type === 'sub' && a.revealTimer <= 0))) {
        continue;
      }

      // Only show indicators for targets you can actually shoot from your current unit
      if (isEnemy) {
        if (playerIsAAGunner && isShip) continue;
        if (playerIsSurfaceGunner && !isShip) continue;
        if (playerIsShip && player.type === 'sub' && isShip && a.submerged && a.depth > 0.72) continue;
      }

      const dist = player.position.distanceTo(a.position);
      const isLocked = a === lockedTarget;
      const maxRange = isEnemy ? fireRange : isShip ? 360 : 320;
      if (!isLocked && dist > maxRange) continue;

      _tmpWorld.copy(a.position);
      if (isShip) _tmpWorld.y += a.type === 'destroyer' ? 12 : a.type === 'boat' ? 9 : 6;
      const p = this._projectToScreen(_tmpWorld, camera);
      if (!p.inFront) continue;
      if (p.x < -20 || p.x > this.width + 20 || p.y < -20 || p.y > this.height + 20) continue;

      ctx.save();
      ctx.translate(p.x, p.y);

      if (isShip) {
        if (isEnemy) {
          const isDestr = a.type === 'destroyer';
          const isSub = a.type === 'sub';
          const col = isLocked ? '#ff3b1f' : '#e03131';

          ctx.strokeStyle = 'rgba(12, 22, 34, 0.55)';
          ctx.lineWidth = 3;
          this._traceShipIcon(ctx, a.type, isLocked ? 1.1 : 0.85);
          ctx.stroke();

          ctx.fillStyle = 'rgba(224, 49, 49, 0.22)';
          ctx.fill();
          ctx.strokeStyle = col;
          ctx.lineWidth = isLocked ? 2 : 1.5;
          ctx.stroke();

          // Compact HP bar only when locked, damaged, or close
          if (isLocked || a.hp < a.maxHp || dist < fireRange * 0.75) {
            const bw = isDestr ? 32 : 24;
            const pct = Math.max(0, a.hp / a.maxHp);
            ctx.fillStyle = 'rgba(12, 22, 34, 0.48)';
            ctx.fillRect(-bw / 2, -12, bw, 3);
            ctx.fillStyle = '#e03131';
            ctx.fillRect(-bw / 2, -12, bw * pct, 3);
          }

          // Clean distance readout only (no vehicle type clutter)
          if (isLocked || isSub) {
            ctx.font = '700 9.5px ui-monospace, Consolas, monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            const txt = `${Math.round(dist)}m`;
            ctx.lineWidth = 2.5;
            ctx.strokeStyle = 'rgba(10, 20, 30, 0.72)';
            ctx.strokeText(txt, 0, 8);
            ctx.fillStyle = '#ffffff';
            ctx.fillText(txt, 0, 8);
          }
        } else {
          // Minimal unobtrusive ally ship mark (no text clutter)
          ctx.strokeStyle = 'rgba(37, 99, 166, 0.55)';
          ctx.lineWidth = 1.3;
          this._traceShipIcon(ctx, a.type, 0.65);
          ctx.stroke();
        }

        ctx.restore();
        continue;
      }

      if (isEnemy) {
        const size = isLocked ? 8.5 : 6;
        const isEmp = a.empTimer > 0;
        const isShielded = a.shieldTimer > 0;

        ctx.strokeStyle = isEmp
          ? '#66e3ff'
          : isLocked
            ? '#b91c1c'
            : 'rgba(201, 59, 50, 0.85)';
        ctx.lineWidth = isLocked ? 2 : 1.4;

        // Crisp diamond bracket
        ctx.beginPath();
        ctx.moveTo(0, -size);
        ctx.lineTo(size, 0);
        ctx.lineTo(0, size);
        ctx.lineTo(-size, 0);
        ctx.closePath();
        ctx.stroke();

        // Thin HP bar when locked, close, or damaged
        if (isLocked || dist < 300 || a.hp < a.maxHp) {
          const bw = 24;
          const pct = Math.max(0, a.hp / a.maxHp);
          ctx.fillStyle = 'rgba(20, 32, 43, 0.35)';
          ctx.fillRect(-bw / 2, -size - 7, bw, 3);
          ctx.fillStyle = isShielded ? '#ffd43b' : '#c93b32';
          ctx.fillRect(-bw / 2, -size - 7, bw * pct, 3);
        }

        if (isLocked) {
          ctx.font = '700 9.5px ui-monospace, Consolas, monospace';
          ctx.textAlign = 'center';
          const txt = `${Math.round(dist)}m`;
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = 'rgba(10, 20, 30, 0.72)';
          ctx.strokeText(txt, 0, size + 12);
          ctx.fillStyle = '#ffffff';
          ctx.fillText(txt, 0, size + 12);
        }
      } else {
        // Subtle minimalist ally chevron so sky never looks cluttered
        ctx.strokeStyle = 'rgba(37, 99, 166, 0.55)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(-4, 2);
        ctx.lineTo(0, -3);
        ctx.lineTo(4, 2);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  _traceShipIcon(ctx, type, s = 1) {
    ctx.beginPath();
    if (type === 'destroyer') {
      // Wide armored warship hull + bridge silhouette
      ctx.moveTo(-11 * s, 2 * s);
      ctx.lineTo(-8 * s, 6 * s);
      ctx.lineTo(8 * s, 6 * s);
      ctx.lineTo(11 * s, 2 * s);
      ctx.lineTo(5 * s, 2 * s);
      ctx.lineTo(4 * s, -4 * s);
      ctx.lineTo(-4 * s, -4 * s);
      ctx.lineTo(-5 * s, 2 * s);
      ctx.closePath();
    } else if (type === 'boat') {
      // Compact patrol boat hull silhouette
      ctx.moveTo(-8 * s, 1 * s);
      ctx.lineTo(-5 * s, 5 * s);
      ctx.lineTo(5 * s, 5 * s);
      ctx.lineTo(8 * s, 1 * s);
      ctx.lineTo(2 * s, -3 * s);
      ctx.lineTo(-2 * s, -3 * s);
      ctx.closePath();
    } else {
      // Submarine hull + conning tower
      ctx.moveTo(-9 * s, 2 * s);
      ctx.lineTo(-6 * s, 5 * s);
      ctx.lineTo(6 * s, 5 * s);
      ctx.lineTo(9 * s, 2 * s);
      ctx.lineTo(3 * s, 0);
      ctx.lineTo(2 * s, -5 * s);
      ctx.lineTo(-2 * s, -5 * s);
      ctx.lineTo(-3 * s, 0);
      ctx.closePath();
    }
  }

  _drawReticleAndAim(ctx, player, lockedTarget, leadAssistActive, mousePos, camera) {
    // 1. Minimal hairline ballistic lead pip on locked enemy (no connecting line clutter)
    if (lockedTarget && lockedTarget.alive) {
      let leadWorld;
      let inRange = true;
      if (this.leadInfo?.valid) {
        // Same intercept point the guns use (accounts for the target turning)
        leadWorld = _tmpWorld.copy(this.leadInfo.point);
        inRange = this.leadInfo.inRange;
      } else {
        const projSpeed =
          player.isShip && player.type === 'destroyer' && player.playerSeat === 'gunner'
            ? player.def.aa.speed
            : player.def.primary.speed;
        const dist = player.position.distanceTo(lockedTarget.position);
        leadWorld = _tmpWorld.copy(lockedTarget.position).addScaledVector(lockedTarget.velocity, dist / projSpeed);
        if (lockedTarget.isShip) leadWorld.y = Math.max(1.8, leadWorld.y + 1.8);
      }
      const leadScreen = this._projectToScreen(leadWorld, camera);

      if (leadScreen.inFront) {
        const r = leadAssistActive ? 8.5 : 7.5;
        const col = leadAssistActive ? '#ff3b1f' : '#e03131';
        ctx.save();
        // Too far for the guns: same pip, faded, so you know to close in before firing
        if (!inRange) ctx.globalAlpha = 0.35;
        ctx.translate(leadScreen.x, leadScreen.y);
        ctx.strokeStyle = 'rgba(11, 20, 30, 0.82)';
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = col;
        ctx.lineWidth = leadAssistActive ? 1.45 : 1.2;
        ctx.stroke();

        ctx.fillStyle = 'rgba(11, 20, 30, 0.85)';
        ctx.beginPath();
        ctx.arc(0, 0, 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(0, 0, 1.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // 2. Wingline architectural hairline reticle with crisp dark-ink backing so it pops over clouds & bright sky
    const pad = 22;
    const rawCx = mousePos ? mousePos.x : this.width * 0.5;
    const rawCy = mousePos ? mousePos.y : this.height * 0.5;
    const cx = THREE.MathUtils.clamp(rawCx, pad, this.width - pad);
    const cy = THREE.MathUtils.clamp(rawCy, pad, this.height - pad);

    const midX = this.width * 0.5;
    const midY = this.height * 0.5;
    const pullDx = cx - midX;
    const pullDy = cy - midY;
    const pullDist = Math.hypot(pullDx, pullDy);

    const isAAGunner = player.isShip && player.type === 'destroyer' && player.playerSeat === 'gunner';
    const aaHeat = isAAGunner ? (player.aaHeat || 0) : 0;
    const aaOverheated = isAAGunner && !!player.aaOverheated;
    const heatRed = aaOverheated || aaHeat >= 0.78;
    const heatWarm = !heatRed && aaHeat >= 0.45;

    const mainCol = heatRed
      ? '#ff3b1f'
      : heatWarm
        ? '#ffa94d'
        : leadAssistActive
          ? '#ff3b1f'
          : '#ffffff';
    const tickCol = mainCol;
    const inkCol = 'rgba(11, 20, 30, 0.85)';

    // Delicate architectural hair-dots leading from screen center when steering far off-axis
    if (pullDist > 85) {
      const fade = THREE.MathUtils.clamp((pullDist - 85) / 105, 0, 1);
      ctx.save();
      for (let i = 1; i <= 3; i++) {
        const t = 0.3 + i * 0.17;
        const bx = midX + pullDx * t;
        const by = midY + pullDy * t;
        const r = 1.1 + i * 0.35;
        ctx.globalAlpha = fade * (0.38 + i * 0.18);
        ctx.fillStyle = inkCol;
        ctx.beginPath();
        ctx.arc(bx, by, r + 0.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = mainCol;
        ctx.beginPath();
        ctx.arc(bx, by, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(cx, cy);

    // Subtle smooth recoil bloom when firing + Destroyer AA heat expansion (turns red & expands when overheated!)
    const firingNow = player.controls.firePrimary && !aaOverheated;
    this._reticleKick = THREE.MathUtils.lerp(this._reticleKick || 0, firingNow ? 1 : 0, firingNow ? 0.34 : 0.14);
    const firingKick = this._reticleKick * 4.2;
    const heatExpand = isAAGunner ? aaHeat * 11.5 + (aaOverheated ? 5.5 + Math.sin(performance.now() * 0.018) * 1.4 : 0) : 0;
    const ringR = (leadAssistActive ? 12 : 14.5) + firingKick + heatExpand;

    ctx.save();

    // Sleek hairline heat/cooldown ring outside the Destroyer AA reticle (zero text)
    if (isAAGunner && aaHeat > 0.04) {
      const hr = ringR + 4.8;
      const startA = -Math.PI * 0.5;
      const endA = startA + Math.min(1, aaHeat) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(0, 0, hr, startA, endA);
      ctx.strokeStyle = inkCol;
      ctx.lineWidth = 3.2;
      ctx.stroke();
      ctx.strokeStyle = heatRed ? '#ff3b1f' : heatWarm ? '#ffa94d' : 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = aaOverheated ? 1.85 : 1.35;
      ctx.stroke();
    }

    // 4 thin segmented arcs with crisp dark-ink halo so it stays legible over white clouds & bright ocean
    const gap = 0.24;
    ctx.beginPath();
    for (let q = 0; q < 4; q++) {
      const start = q * (Math.PI * 0.5) + gap;
      const end = (q + 1) * (Math.PI * 0.5) - gap;
      ctx.moveTo(Math.cos(start) * ringR, Math.sin(start) * ringR);
      ctx.arc(0, 0, ringR, start, end);
    }
    ctx.strokeStyle = inkCol;
    ctx.lineWidth = 2.9;
    ctx.stroke();
    ctx.strokeStyle = mainCol;
    ctx.lineWidth = leadAssistActive ? 1.45 : 1.2;
    ctx.stroke();

    // 4 thin cardinal hairline ticks with matching dark contrast backing
    const tIn = ringR - 2.3;
    const tOut = ringR + 2.8;
    ctx.beginPath();
    ctx.moveTo(0, -tIn);
    ctx.lineTo(0, -tOut);
    ctx.moveTo(0, tIn);
    ctx.lineTo(0, tOut);
    ctx.moveTo(-tIn, 0);
    ctx.lineTo(-tOut, 0);
    ctx.moveTo(tIn, 0);
    ctx.lineTo(tOut, 0);
    ctx.strokeStyle = inkCol;
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.strokeStyle = tickCol;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Subtle architectural corner brackets (.cta-corner echo) when lead-assist locks on
    if (leadAssistActive) {
      const c = ringR + 4.5;
      const arm = 4;
      ctx.beginPath();
      // Top-left corner
      ctx.moveTo(-c, -c + arm);
      ctx.lineTo(-c, -c);
      ctx.lineTo(-c + arm, -c);
      // Bottom-right corner
      ctx.moveTo(c - arm, c);
      ctx.lineTo(c, c);
      ctx.lineTo(c, c - arm);
      ctx.strokeStyle = inkCol;
      ctx.lineWidth = 2.7;
      ctx.stroke();
      ctx.strokeStyle = '#ff3b1f';
      ctx.lineWidth = 1.25;
      ctx.stroke();
    }

    // Crisp pinpoint center dot with dark contrast ring
    const dotR = leadAssistActive ? 1.8 : 1.55;
    ctx.fillStyle = inkCol;
    ctx.beginPath();
    ctx.arc(0, 0, dotR + 1.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = mainCol;
    ctx.beginPath();
    ctx.arc(0, 0, dotR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Fine directional incoming-fire arcs hugging outside the reticle
    if (this.damageArcs.length > 0) {
      const arcR = ringR + 7.5;
      ctx.save();
      ctx.lineCap = 'round';
      for (const arc of this.damageArcs) {
        const norm = Math.max(0, arc.ttl / arc.maxTtl);
        const alpha = Math.min(1, norm * 1.4);
        const a = arc.angle;

        ctx.strokeStyle = `rgba(255, 59, 31, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, arcR, a - 0.38, a + 0.38);
        ctx.stroke();

        const tipR = arcR + 4.8;
        const baseR = arcR + 1.0;
        ctx.fillStyle = `rgba(255, 59, 31, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * tipR, Math.sin(a) * tipR);
        ctx.lineTo(Math.cos(a - 0.11) * baseR, Math.sin(a - 0.11) * baseR);
        ctx.lineTo(Math.cos(a + 0.11) * baseR, Math.sin(a + 0.11) * baseR);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Razor-sharp thin hitmarker X ticks
    if (this.hitmarkerTimer > 0) {
      const norm = this.hitmarkerTimer / Math.max(0.01, this.hitmarkerDuration);
      const easeOut = 1 - Math.pow(1 - norm, 2);

      if (this.hitmarkerKill) {
        const expand = (1 - norm) * 7;
        const d1 = 6 + expand * 0.4;
        const d2 = 14 + expand;
        ctx.save();
        ctx.globalAlpha = Math.min(1, norm * 1.6);

        ctx.strokeStyle = 'rgba(12, 22, 34, 0.55)';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(-d2, -d2);
        ctx.lineTo(-d1, -d1);
        ctx.moveTo(d2, -d2);
        ctx.lineTo(d1, -d1);
        ctx.moveTo(-d2, d2);
        ctx.lineTo(-d1, d1);
        ctx.moveTo(d2, d2);
        ctx.lineTo(d1, d1);
        ctx.stroke();

        ctx.strokeStyle = '#ff3b1f';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        const r = 11 + (1 - norm) * 12;
        ctx.strokeStyle = 'rgba(255, 92, 51, 0.78)';
        ctx.lineWidth = 1.05;
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.lineTo(r, 0);
        ctx.lineTo(0, r);
        ctx.lineTo(-r, 0);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      } else {
        const d1 = 5;
        const d2 = 9.5 + easeOut * 2.5;
        ctx.strokeStyle = 'rgba(12, 22, 34, 0.5)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-d2, -d2);
        ctx.lineTo(-d1, -d1);
        ctx.moveTo(d2, -d2);
        ctx.lineTo(d1, -d1);
        ctx.moveTo(-d2, d2);
        ctx.lineTo(-d1, d1);
        ctx.moveTo(d2, d2);
        ctx.lineTo(d1, d1);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.15;
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  // Minimal heading tape at the bottom centre (between minimap and panel): cardinal points,
  // heading in degrees and the A-D bases at their bearing, tinted by owner. North = world -Z.
  _drawCompass(ctx, world, unit) {
    if (!unit || !unit.forward) return;
    const W = Math.min(440, this.width * 0.3);
    const half = W * 0.5;
    const cx = this.width * 0.5;
    const y = this.height - 36;
    const span = 150; // degrees visible across the tape
    const pxPerDeg = W / span;
    const f = unit.forward;
    const heading = ((Math.atan2(f.x, -f.z) * 180) / Math.PI + 360) % 360;
    const rel = (deg) => ((deg - heading + 540) % 360) - 180;
    const fade = (px) => Math.max(0, 1 - Math.pow(Math.abs(px) / half, 2.2));
    const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SO', 270: 'O', 315: 'NO' };

    ctx.save();
    ctx.shadowColor = 'rgba(5, 12, 20, 0.75)';
    ctx.shadowBlur = 0; // no per-frame canvas blur (perf)
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Ticks every 5°, taller every 15°, labels every 45°
    for (let d = 0; d < 360; d += 5) {
      const px = rel(d) * pxPerDeg;
      if (Math.abs(px) > half) continue;
      const a = fade(px);
      const x = cx + px;
      if (names[d] !== undefined) {
        const cardinal = d % 90 === 0;
        ctx.globalAlpha = a;
        ctx.fillStyle = d === 0 ? '#ff8787' : '#ffffff';
        ctx.font = cardinal ? '700 12px ui-monospace, Consolas, monospace' : '700 9.5px ui-monospace, Consolas, monospace';
        ctx.fillText(names[d], x, y + 1);
      } else {
        const major = d % 15 === 0;
        ctx.globalAlpha = a * (major ? 1 : 0.65);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x - (major ? 0.75 : 0.5), y - (major ? 4.5 : 2.5), major ? 1.5 : 1, major ? 9 : 5);
      }
    }

    // Bases A-D at their bearing (clamped to the tape edge when behind you)
    if (world?.bases) {
      for (const b of world.bases) {
        const dx = b.position.x - unit.position.x;
        const dz = b.position.z - unit.position.z;
        const brg = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
        let px = rel(brg) * pxPerDeg;
        const off = Math.abs(px) > half - 8;
        if (off) px = Math.sign(px) * (half - 8);
        const x = cx + px;
        const by = y - 17;
        const col = b.owner === TEAM.BLUE ? '#4dabf7' : b.owner === TEAM.RED ? '#ff5c5c' : '#dfe7ef';
        ctx.globalAlpha = off ? 0.55 : 1;
        ctx.fillStyle = 'rgba(8, 16, 26, 0.55)';
        ctx.fillRect(x - 7, by - 7, 14, 14);
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(x - 6.5, by - 6.5, 13, 13);
        ctx.fillStyle = col;
        ctx.font = '700 9px ui-monospace, Consolas, monospace';
        ctx.fillText(b.id, x, by + 0.5);
      }
    }

    // Centre pointer + heading readout
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(cx, y - 8);
    ctx.lineTo(cx - 4, y - 13);
    ctx.lineTo(cx + 4, y - 13);
    ctx.closePath();
    ctx.fill();
    ctx.font = '700 10px ui-monospace, Consolas, monospace';
    ctx.fillText(String(Math.round(heading) % 360).padStart(3, '0'), cx, y + 15);
    ctx.restore();
  }

  // Minimal attitude indicator (gyroscope) for planes, bottom centre: just a thin ring, the
  // horizon line (rotates with bank, shifts with pitch) over a faint lower tint, two short pitch
  // marks, the fixed aircraft mark and the heading. No card, no fills competing with the scene.
  _drawGyro(ctx, plane) {
    if (!plane) return;
    const R = 30;
    const cx = this.width * 0.5;
    const cy = this.height - 30 - R;
    const pxPerRad = 52;
    const bank = plane.bank || 0;
    const pitch = plane.pitch || 0;

    ctx.save();
    ctx.shadowColor = 'rgba(5, 12, 20, 0.7)';
    ctx.shadowBlur = 0; // no per-frame canvas blur (perf)

    // Faint lower half (sea side) + horizon, clipped to the ring
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(bank);
    const off = pitch * pxPerRad;
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(13, 24, 36, 0.32)';
    ctx.fillRect(-R * 2, off, R * 4, R * 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-R * 2, off - 0.6, R * 4, 1.2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    for (const d of [-20, 20]) {
      const yy = off - ((d * Math.PI) / 180) * pxPerRad;
      ctx.fillRect(-6, yy - 0.5, 12, 1);
    }
    ctx.restore();

    // Thin ring
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Top index (level) + bank marker on the ring
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.fillRect(cx - 0.6, cy - R - 5, 1.2, 4);
    const pa = -Math.PI / 2 + bank;
    ctx.fillStyle = '#ffd43b';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(pa) * R, cy + Math.sin(pa) * R, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Fixed aircraft mark
    ctx.strokeStyle = '#ffd43b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - 13, cy);
    ctx.lineTo(cx - 5, cy);
    ctx.lineTo(cx, cy + 4);
    ctx.lineTo(cx + 5, cy);
    ctx.lineTo(cx + 13, cy);
    ctx.stroke();

    // Heading
    const fw = plane.forward;
    if (fw) {
      const heading = ((Math.atan2(fw.x, -fw.z) * 180) / Math.PI + 360) % 360;
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 10px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(Math.round(heading) % 360).padStart(3, '0') + '°', cx, cy + R + 11);
    }
    ctx.restore();
  }

  _drawRadar(ctx, world, aircraftList, player, torpedoes = null) {
    const size = 196;
    const rx = 16 + size * 0.5;
    const ry = this.height - 16 - size * 0.5;
    const r = size * 0.5;
    const perks = world.getTeamPerks?.(player.team);
    const hasRadarPerk = !!perks?.radar;
    const worldRange = this.radarWideZoom ? 2350 : hasRadarPerk ? 1820 : 1380;
    if (this.elRadarLabel) {
      const modeTag = this.radarWideZoom ? 'MAPA' : hasRadarPerk ? 'RADAR+' : 'RADAR';
      this.elRadarLabel.textContent = `${modeTag} · N ZOOM · TAB`;
    }

    ctx.save();
    ctx.translate(rx, ry);

    // Minimal frame: the frosted glass (DOM, under this canvas) is the background;
    // only faint corner ticks remain
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-r, -r + 7); ctx.lineTo(-r, -r); ctx.lineTo(-r + 7, -r);
    ctx.moveTo(r - 7, r); ctx.lineTo(r, r); ctx.lineTo(r, r - 7);
    ctx.stroke();

    // Clip to radar box
    ctx.beginPath();
    ctx.rect(-r + 1, -r + 1, size - 2, size - 2);
    ctx.clip();

    // Rotate relative to player heading so "UP" on radar is always ahead
    const cosY = Math.cos(player.yaw);
    const sinY = Math.sin(player.yaw);
    const scale = r / worldRange;
    const toRadar = (wx, wz) => {
      const dx = wx - player.position.x;
      const dz = wz - player.position.z;
      const lx = dx * cosY - dz * sinY;
      const lz = dx * sinY + dz * cosY;
      return { x: lx * scale, y: lz * scale };
    };

    // 1. Subtle island terrain silhouettes so boats & planes read geography instantly!
    const radarCols = world.freeMode ? world.freeColliders : world.colliders;
    if (radarCols) {
      ctx.fillStyle = 'rgba(226, 212, 174, 0.2)';
      ctx.strokeStyle = 'rgba(247, 225, 160, 0.28)';
      ctx.lineWidth = 1;
      for (const col of radarCols) {
        if (col.r < 18) continue; // skip tiny rocks/buildings; draw actual island footprints
        const pt = toRadar(col.x, col.z);
        const rad = col.r * scale;
        if (Math.abs(pt.x) > r + rad || Math.abs(pt.y) > r + rad) continue;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, Math.max(2.5, rad), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // 2. Subtle forward view cone
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r * 1.15, -Math.PI * 0.5 - 0.5, -Math.PI * 0.5 + 0.5);
    ctx.closePath();
    ctx.fill();

    // 3. Subtle grid rings, crosshairs & live firing-range hairline ring
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.5, 0, Math.PI * 2);
    ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
    ctx.moveTo(-r, 0);
    ctx.lineTo(r, 0);
    ctx.moveTo(0, -r);
    ctx.lineTo(0, r);
    ctx.stroke();

    const fireR = this._getFiringRange(player) * scale;
    if (fireR > 10 && fireR < r * 0.95) {
      ctx.strokeStyle = 'rgba(116, 192, 252, 0.34)';
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(0, 0, fireR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 4. Draw Aircraft Carriers on radar (Home + Capturable Fleet Carriers)
    if (!world.freeMode) for (const c of world.carriers || []) {
      const isOwn = c.owner === player.team;
      const isNeutral = c.owner === TEAM.NEUTRAL;
      const isEnemyHome = !c.capturable && !isOwn;
      const pt = toRadar(c.position.x, c.position.z);
      const bx = Math.max(-r + 11, Math.min(r - 11, pt.x));
      const by = Math.max(-r + 11, Math.min(r - 11, pt.y));

      const col = isOwn ? '#12b886' : isNeutral ? '#94a3b8' : '#e03131';
      ctx.save();
      ctx.fillStyle = col;
      ctx.fillRect(bx - 6.5, by - 4.5, 13, 9);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 9px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isEnemyHome ? '×' : '+', bx, by + 0.5);
      ctx.restore();
    }

    // 5. Draw capture bases A-D with live capture progress arc
    if (!world.freeMode) for (const b of world.bases) {
      const pt = toRadar(b.position.x, b.position.z);
      const bx = Math.max(-r + 11, Math.min(r - 11, pt.x));
      const by = Math.max(-r + 11, Math.min(r - 11, pt.y));
      const col = b.contested
        ? '#f59f00'
        : b.owner === TEAM.BLUE
        ? '#228be6'
        : b.owner === TEAM.RED
        ? '#e03131'
        : '#64748b';

      // Capture zone outline
      const capR = Math.max(8, b.radius * scale);
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, capR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Live capture progress ring around badge when being captured/neutralized
      const prog = Math.abs(b.progress);
      if (prog > 0.02 && prog < 0.99) {
        ctx.strokeStyle = b.progress >= 0 ? '#74c0fc' : '#ff6b6b';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(bx, by, 9.5, -Math.PI * 0.5, -Math.PI * 0.5 + prog * Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = col;
      ctx.fillRect(bx - 6.5, by - 6.5, 13, 13);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(bx - 6.5, by - 6.5, 13, 13);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 9.5px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.id, bx, by + 0.5);
    }

    // 6. Draw planes (directional triangles!) & naval forces (distinct icons; unrevealed enemy subs stay hidden)
    const pulseSec = performance.now() * 0.001;
    for (const a of aircraftList) {
      if (!a.alive || a === player) continue;
      if (a.team !== player.team && (a.stealthTimer > 0 || (a.isShip && a.type === 'sub' && a.revealTimer <= 0))) {
        continue;
      }
      const pt = toRadar(a.position.x, a.position.z);
      if (Math.abs(pt.x) > r - 4 || Math.abs(pt.y) > r - 4) continue;

      if (a.isShip) {
        const col = a.team === TEAM.BLUE ? '#74c0fc' : '#ff6b6b';
        ctx.save();
        ctx.translate(pt.x, pt.y);
        if (a.type === 'destroyer') {
          ctx.fillStyle = col;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1;
          ctx.fillRect(-5, -2.6, 10, 5.2);
          ctx.strokeRect(-5, -2.6, 10, 5.2);
        } else if (a.type === 'boat') {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.moveTo(0, -4.2);
          ctx.lineTo(4.2, 0);
          ctx.lineTo(0, 4.2);
          ctx.lineTo(-4.2, 0);
          ctx.closePath();
          ctx.fill();
        } else {
          // Submarine: pulsing ring + core dot in team color
          const pr = 4.8 + Math.sin(pulseSec * 7) * 1.4;
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.arc(0, 0, pr, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(0, 0, 2.3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else {
        // Directional aircraft triangle oriented to its heading relative to the player!
        const relYaw = -(a.yaw - player.yaw);
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(relYaw);
        ctx.fillStyle = a.team === TEAM.BLUE ? '#74c0fc' : '#ff5252';
        ctx.beginPath();
        ctx.moveTo(0, -3.8);
        ctx.lineTo(2.8, 3.0);
        ctx.lineTo(0, 1.5);
        ctx.lineTo(-2.8, 3.0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // 7. Draw active enemy torpedoes nearby on naval radar
    if (torpedoes) {
      for (const t of torpedoes) {
        if (!t.active || t.team === player.team) continue;
        const pt = toRadar(t.pos.x, t.pos.z);
        if (Math.abs(pt.x) > r - 3 || Math.abs(pt.y) > r - 3) continue;
        ctx.fillStyle = '#ffd43b';
        ctx.fillRect(pt.x - 1.5, pt.y - 1.5, 3, 3);
      }
    }

    // 8. Crisp white player chevron at center
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.8, 5);
    ctx.lineTo(0, 2.4);
    ctx.lineTo(-4.8, 5);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }
}
