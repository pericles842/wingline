/**
 * 3 minimalist voxel aircraft classes with distinct geometry blueprints,
 * flight profiles, primary weapons, and active secondary abilities.
 *
 * Coordinate convention inside plane local space:
 *   +X = right wing
 *   +Y = up
 *   -Z = forward (nose points toward -Z, Three.js default camera forward)
 *   +Z = tail
 *
 * Each voxel entry: [x, y, z, sx, sy, sz, role]
 * role: 'primary' | 'secondary' | 'accent' | 'white' | 'cockpit' | 'metal' | 'dark'
 */
export const AIRCRAFT_CLASSES = {
  caza: {
    id: 'caza',
    name: 'Caza',
    role: 'Interceptor',
    summary: 'Alta velocidad y giro cerrado. Con F hace un looping de 360° para quitarse enemigos de la cola.',
    stats: {
      speed: 96,
      agility: 96,
      armor: 60,
      capture: 55
    },
    maxHp: 70, // was 58: the Caza now outlasts the Enjambre
    minSpeed: 54,
    cruiseSpeed: 84,
    maxSpeed: 112,
    boostSpeed: 152,
    accel: 48,
    pitchRate: 1.95,
    yawRate: 1.35,
    rollRate: 3.1,
    captureWeight: 1.0,
    hitRadius: 4.3,
    primary: {
      name: 'Ametralladoras Gemelas',
      fireRate: 12,
      damage: 9.5,
      speed: 480,
      range: 480,
      spread: 0.008,
      muzzles: [[-1.6, -0.1, -2.2], [1.6, -0.1, -2.2]],
      boltSize: [0.42, 0.42, 5.4]
    },
    // F: full 360° vertical loop (was a speed dash). Ends on the same heading and speed.
    secondary: {
      type: 'loop',
      name: 'Looping 360°',
      cooldown: 6.5,
      duration: 2.1
    },
    // Right-click ordnance: limited ammo, refilled only on a carrier / supply landing (or respawn)
    ordnance: { type: 'missiles', name: 'Misiles guiados', count: 3, speed: 250, damage: 30, turnRate: 2.4, range: 820, interval: 0.45 },
    repairAura: 0,
    voxels: [
      [0, -0.05, -4.05, 0.5, 0.5, 0.4, 'white'],
      [0, -0.05, -3.65, 1.05, 1, 0.6, 'accent'],
      [0, 0, -2.7, 1.25, 1.15, 1.4, 'primary'],
      [0, 0.02, -1, 1.4, 1.25, 2.2, 'primary'],
      [0, 0.05, 1.2, 1.15, 1.05, 2.4, 'secondary'],
      [0, 0.1, 2.9, 0.8, 0.8, 1.4, 'secondary'],
      [0, 0.1, 3.75, 0.55, 0.55, 0.5, 'dark'],
      [0, -0.6, -1, 1, 0.12, 3.6, 'white'],
      [0, 0.03, -2, 1.42, 1.27, 0.3, 'white'],
      [0, 0.78, -0.9, 0.85, 0.45, 1.5, 'cockpit'],
      [0, 0.98, -1.05, 0.55, 0.2, 0.8, 'glass'],
      [0, 0.7, 0.25, 0.7, 0.32, 0.8, 'secondary'],
      [-1.3, -0.2, -0.6, 1.6, 0.3, 1.9, 'primary'],
      [1.3, -0.2, -0.6, 1.6, 0.3, 1.9, 'primary'],
      [-2.7, -0.18, -0.35, 1.4, 0.26, 1.55, 'primary'],
      [2.7, -0.18, -0.35, 1.4, 0.26, 1.55, 'primary'],
      [-3.75, -0.14, -0.15, 0.9, 0.24, 1.15, 'white'],
      [3.75, -0.14, -0.15, 0.9, 0.24, 1.15, 'white'],
      [-2.75, -0.15, -0.35, 0.85, 0.3, 0.85, 'white'],
      [2.75, -0.15, -0.35, 0.85, 0.3, 0.85, 'white'],
      [-2.75, -0.13, -0.35, 0.45, 0.34, 0.45, 'accent'],
      [2.75, -0.13, -0.35, 0.45, 0.34, 0.45, 'accent'],
      [-1.6, -0.2, -1.85, 0.2, 0.2, 0.9, 'dark'],
      [1.6, -0.2, -1.85, 0.2, 0.2, 0.9, 'dark'],
      [-1.15, 0.12, 3, 1.5, 0.18, 0.9, 'primary'],
      [1.15, 0.12, 3, 1.5, 0.18, 0.9, 'primary'],
      [-1.75, 0.12, 3.15, 0.35, 0.2, 0.6, 'white'],
      [1.75, 0.12, 3.15, 0.35, 0.2, 0.6, 'white'],
      [0, 0.85, 3, 0.22, 1.3, 1.2, 'accent'],
      [0, 1.4, 3.25, 0.2, 0.45, 0.7, 'white'],
      [-0.75, -0.78, -1.6, 0.22, 0.5, 0.22, 'dark'],
      [0.75, -0.78, -1.6, 0.22, 0.5, 0.22, 'dark']
    ],
    engines: [[0, 0.1, 4.1]],
    wingtips: [[-4.2, -0.14, -0.15], [4.2, -0.14, -0.15]],
    propeller: { pos: [0, -0.05, -4.25], radius: 1.45, type: 'prop' }
  },

  enjambre: {
    id: 'enjambre',
    name: 'Enjambre',
    role: 'Porta-Drones',
    summary: 'Lanza 3 mini-drones autónomos que atacan tu objetivo designado y capturan bases contigo.',
    stats: {
      speed: 80,
      agility: 82,
      armor: 52,
      capture: 100
    },
    maxHp: 64, // was 72: the Enjambre is the more fragile support plane
    minSpeed: 46,
    cruiseSpeed: 76,
    maxSpeed: 102,
    boostSpeed: 136,
    accel: 43,
    pitchRate: 1.78,
    yawRate: 1.28,
    rollRate: 2.75,
    captureWeight: 1.8,
    hitRadius: 4.8,
    // Q / E barrel roll cooldown (others 2.6s): the Enjambre is the agile dodger
    evadeCooldown: 1.3,
    primary: {
      name: 'Cañón Designador',
      fireRate: 7.0,
      damage: 12.5,
      // Same ballistics as the Caza (speed & spread) so every plane aims the same way
      speed: 480,
      range: 540,
      spread: 0.008,
      designatesTarget: true,
      muzzles: [[-1.35, -0.1, -2.3], [1.35, -0.1, -2.3]],
      boltSize: [0.75, 0.75, 6.2]
    },
    secondary: {
      type: 'drones',
      name: 'Escuadrón 3 Drones',
      cooldown: 14.0,
      count: 3,
      duration: 12.0,
      droneSpeed: 112,
      droneFireRate: 3.2,
      droneDamage: 4.5,
      droneRange: 340,
      droneCaptureWeight: 0.65
    },
    ordnance: { type: 'sonar', name: 'Sonar antisubmarino', count: 3, radius: 480, duration: 14, interval: 2.0 },
    repairAura: 3.0,
    voxels: [
      [0, 0, -3, 0.9, 0.8, 0.6, 'accent'],
      [0, 0.02, -2.3, 1.35, 1.1, 1, 'white'],
      [0, 0.05, -0.9, 1.6, 1.3, 2, 'primary'],
      [0, 0.05, 0.9, 1.45, 1.15, 1.8, 'primary'],
      [0, 0.1, 2.2, 1, 0.85, 1, 'secondary'],
      [0, -0.62, -0.3, 1.1, 0.15, 2.6, 'white'],
      [0, 0.06, 0, 1.62, 1.32, 0.3, 'white'],
      [0, 0.62, -1.9, 1.05, 0.55, 1.2, 'cockpit'],
      [0, 0.86, -2.05, 0.65, 0.2, 0.6, 'glass'],
      [-1, -0.2, -1.8, 0.5, 0.45, 1, 'metal'],
      [1, -0.2, -1.8, 0.5, 0.45, 1, 'metal'],
      [-1.35, -0.15, -2.25, 0.22, 0.22, 0.6, 'dark'],
      [1.35, -0.15, -2.25, 0.22, 0.22, 0.6, 'dark'],
      [-2, 0.55, 0.4, 2.8, 0.26, 1.7, 'primary'],
      [2, 0.55, 0.4, 2.8, 0.26, 1.7, 'primary'],
      [-3.7, 0.6, 0.45, 0.7, 0.24, 1.4, 'white'],
      [3.7, 0.6, 0.45, 0.7, 0.24, 1.4, 'white'],
      [-2.35, 0.1, 0, 0.85, 0.8, 2.2, 'secondary'],
      [2.35, 0.1, 0, 0.85, 0.8, 2.2, 'secondary'],
      [-2.35, 0.12, -1.2, 0.7, 0.65, 0.3, 'accent'],
      [2.35, 0.12, -1.2, 0.7, 0.65, 0.3, 'accent'],
      [-2.35, 0.1, 2.1, 0.55, 0.55, 2.4, 'secondary'],
      [2.35, 0.1, 2.1, 0.55, 0.55, 2.4, 'secondary'],
      [-3.15, 0.15, 0.3, 0.55, 0.35, 0.8, 'accent'],
      [3.15, 0.15, 0.3, 0.55, 0.35, 0.8, 'accent'],
      [-3.15, 0.15, 0.3, 0.9, 0.12, 0.35, 'white'],
      [3.15, 0.15, 0.3, 0.9, 0.12, 0.35, 'white'],
      [-2.35, 0.75, 3, 0.2, 1.1, 0.8, 'accent'],
      [2.35, 0.75, 3, 0.2, 1.1, 0.8, 'accent'],
      [0, 1.2, 3.05, 4.9, 0.22, 0.7, 'white'],
      [0, 0.9, 0.85, 0.35, 0.5, 0.35, 'metal']
    ],
    engines: [[-2.35, 0.1, 3.4], [2.35, 0.1, 3.4]],
    wingtips: [[-4.05, 0.6, 0.45], [4.05, 0.6, 0.45]],
    propeller: {
      type: 'radar',
      pos: [0, 1.32, 0.85]
    }
  },

  artillado: {
    id: 'artillado',
    name: 'Artillado',
    role: 'Fortaleza Volante',
    summary: 'Torreta trasera automática, cañón explosivo 37mm y 6 cohetes con escudo.',
    stats: {
      speed: 58,
      agility: 60,
      armor: 85,
      capture: 82
    },
    maxHp: 100, // was 120: too tanky
    minSpeed: 40,
    cruiseSpeed: 64,
    maxSpeed: 85,
    boostSpeed: 112,
    accel: 32,
    pitchRate: 1.12,
    yawRate: 0.84,
    rollRate: 1.85,
    brakeTurnBonus: 1.2,
    captureWeight: 1.6,
    hitRadius: 5.7,
    primary: {
      name: 'Cañón 37mm HE',
      // Test: Caza fire rate (was 2.8/s, 16 dmg). Damage spread over more shots so DPS stays
      // close: ~38/s vs planes (was ~31), ~90/s vs ships & turrets (unchanged)
      fireRate: 12,
      damage: 4.5,
      // Same ballistics as the Caza (were 360 m/s, spread 0.015) so the shells connect...
      speed: 480,
      range: 540,
      spread: 0.008,
      splashRadius: 4,
      noProxDetonate: true,
      // ...with less damage to aircraft only; ships & turrets keep their damage per second
      airDamageMult: 0.7,
      // 4.5 x 4.15 = 18.7 per hit; hulls take 40% of hits under 20 -> 7.5 (12/s ~ 90/s, as before,
      // and the destroyer keeps its extra resistance)
      shipDamageMult: 4.15,
      turretDamageMult: 1.66,
      muzzles: [[-0.75, -0.45, -2.9], [0.75, -0.45, -2.9]],
      boltSize: [0.7, 0.7, 3.8]
    },
    secondary: {
      type: 'rockets',
      name: '6 Cohetes + Escudo',
      cooldown: 7.5,
      count: 6,
      damage: 24,
      splashRadius: 16,
      speed: 255,
      range: 490,
      shieldDuration: 3.0,
      shieldDamageMult: 0.75
    },
    tailGunner: {
      pos: [0, 1.15, 2.2],
      range: 205,
      fireRate: 3.2,
      damage: 3.5,
      speed: 440,
      spread: 0.044
    },
    ordnance: { type: 'bombs', name: 'Bombas antibuque', count: 3, damage: 120, splashRadius: 14, interval: 0.5 },
    repairAura: 0,
    voxels: [
      [0, -0.15, -3.2, 1.2, 1, 0.6, 'cockpit'],
      [0, -0.05, -2.4, 1.6, 1.3, 1, 'white'],
      [0, 0.05, -0.9, 1.9, 1.5, 2.2, 'primary'],
      [0, 0.05, 1.2, 1.75, 1.4, 2, 'primary'],
      [0, 0.15, 2.8, 1.2, 1.05, 1.4, 'secondary'],
      [0, 0.25, 3.75, 0.7, 0.65, 0.6, 'secondary'],
      [0, -0.78, -0.4, 1.4, 0.15, 3.6, 'white'],
      [0, 0.05, 0.25, 1.92, 1.52, 0.35, 'accent'],
      [0, 0.85, -1.7, 1.2, 0.5, 1.1, 'cockpit'],
      [0, 1.05, -1.85, 0.8, 0.18, 0.5, 'glass'],
      [0, -0.6, -2.2, 1.6, 0.4, 0.8, 'metal'],
      [-0.75, -0.5, -2.6, 0.35, 0.35, 1, 'dark'],
      [0.75, -0.5, -2.6, 0.35, 0.35, 1, 'dark'],
      [0, 0.92, 2.1, 0.9, 0.35, 0.9, 'metal'],
      [0, 1.18, 2.1, 0.6, 0.3, 0.6, 'cockpit'],
      [-0.96, 0.3, 1.5, 0.1, 0.4, 0.5, 'cockpit'],
      [0.96, 0.3, 1.5, 0.1, 0.4, 0.5, 'cockpit'],
      [-1.9, 0, -0.1, 2.4, 0.42, 2.5, 'primary'],
      [1.9, 0, -0.1, 2.4, 0.42, 2.5, 'primary'],
      [-3.9, 0.05, 0.05, 1.8, 0.36, 2, 'primary'],
      [3.9, 0.05, 0.05, 1.8, 0.36, 2, 'primary'],
      [-5.15, 0.1, 0.25, 0.8, 0.3, 1.4, 'accent'],
      [5.15, 0.1, 0.25, 0.8, 0.3, 1.4, 'accent'],
      [-3.9, 0.07, 0.05, 0.9, 0.4, 0.9, 'white'],
      [3.9, 0.07, 0.05, 0.9, 0.4, 0.9, 'white'],
      [-2.05, -0.05, -1.5, 1.05, 1.05, 1.6, 'secondary'],
      [2.05, -0.05, -1.5, 1.05, 1.05, 1.6, 'secondary'],
      [-2.05, -0.05, -2.35, 0.9, 0.9, 0.3, 'metal'],
      [2.05, -0.05, -2.35, 0.9, 0.9, 0.3, 'metal'],
      [-2.05, -0.1, 1.2, 0.75, 0.75, 2, 'secondary'],
      [2.05, -0.1, 1.2, 0.75, 0.75, 2, 'secondary'],
      [-3.4, -0.38, -0.1, 0.55, 0.4, 1.4, 'dark'],
      [3.4, -0.38, -0.1, 0.55, 0.4, 1.4, 'dark'],
      [0, 0.4, 3.4, 4.6, 0.26, 1, 'white'],
      [-2.2, 1, 3.45, 0.3, 1.4, 1.1, 'accent'],
      [2.2, 1, 3.45, 0.3, 1.4, 1.1, 'accent'],
      [-2.2, 1.55, 3.55, 0.32, 0.35, 0.8, 'white'],
      [2.2, 1.55, 3.55, 0.32, 0.35, 0.8, 'white']
    ],
    engines: [[-2.05, -0.1, 2.35], [2.05, -0.1, 2.35]],
    wingtips: [[-5.55, 0.1, 0.25], [5.55, 0.1, 0.25]],
    propeller: {
      type: 'twin-prop',
      positions: [[-2.05, -0.05, -2.45], [2.05, -0.05, -2.45]],
      radius: 1.55
    }
  }
};

export const CLASS_ORDER = ['caza', 'enjambre', 'artillado'];

// Balanced 10-plane squadron per team (10 vs 10): 4 Caza, 3 Enjambre, 3 Artillado
export const TEAM_ROSTER_CLASSES = [
  'caza',
  'enjambre',
  'artillado',
  'caza',
  'enjambre',
  'artillado',
  'caza',
  'enjambre',
  'artillado',
  'caza'
];
