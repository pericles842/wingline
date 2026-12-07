export const TEAM = {
  NEUTRAL: 0,
  BLUE: 1,
  RED: 2
};

export const TEAM_META = {
  [TEAM.NEUTRAL]: {
    name: 'Neutral',
    short: 'NEU',
    primary: 0xdce6f0,
    secondary: 0xb0c2d4,
    accent: 0xf4f8fc,
    hex: '#64748b',
    uiBg: '#e2e8f0'
  },
  [TEAM.BLUE]: {
    name: 'Azul',
    short: 'AZ',
    primary: 0x228be6,
    secondary: 0x1971c2,
    accent: 0x74c0fc,
    tracer: 0x5cc8ff,
    hex: '#1c7ed6',
    uiBright: '#339af0'
  },
  [TEAM.RED]: {
    name: 'Rojo',
    short: 'RJ',
    primary: 0xf03e3e,
    secondary: 0xc92a2a,
    accent: 0xffa8a8,
    tracer: 0xff6b4a,
    hex: '#e03131',
    uiBright: '#ff5252'
  }
};

export const PALETTE = {
  skyTop: 0x3b99f0,
  skyHorizon: 0x9bd7ff,
  fog: 0x9ad4fa,
  ocean: 0x40bbd7,
  oceanDeep: 0x2689a6,
  oceanFoam: 0xb4f2ff,
  sand: 0xf7e1a0,
  rock: 0xd6cfc0,
  rockLight: 0xeae5d9,
  grass: 0x62cc5c,
  grassDark: 0x49b048,
  runway: 0x86929e,
  runwayMark: 0xffffff,
  wood: 0xb5835a,
  white: 0xffffff,
  cockpit: 0x215c78,
  metal: 0xaab6c2,
  metalDark: 0x5d6a78,
  amber: 0xffa91f,
  cloud: 0xffffff
};

export const BASE_PERKS = {
  A: {
    id: 'radar',
    short: 'RADAR',
    desc: '+35% alcance de radar y fijación'
  },
  B: {
    id: 'repair',
    short: 'REPARAR',
    desc: '+50% reparación en bases aliadas'
  },
  C: {
    id: 'fortress',
    short: 'BASE',
    desc: 'Despliegue avanzado + drenaje extra'
  },
  D: {
    id: 'arms',
    short: 'ARMAS',
    desc: '+20% recarga de habilidades y drones'
  }
};

export const WORLD = {
  HALF_SIZE: 1250,
  PLAY_RADIUS: 1080,
  MAX_ALTITUDE: 420,
  MIN_ALTITUDE: 4,
  WATER_Y: 0,
  TEAM_SIZE: 10,
  START_TICKETS: 600, // was 400: longer matches on the bigger map
  FINAL_PHASE_TICKETS: 150,
  TOTAL_DOMINATION_TIME: 15,
  RESPAWN_TIME: 2.2,
  FINAL_PHASE_RESPAWN_TIME: 1.8,
  BASE_CAPTURE_RADIUS: 115,
  BASE_CAPTURE_MAX_Y: 240,
  BASE_CAPTURE_RATE: 0.145,
  BASE_GRACE_TIME: 3.5,
  BASE_REGEN_DELAY: 7.0,
  BASE_TURRET_CAPTURE_SHOCK: 0.5,
  BASE_KILL_CAPTURE_RADIUS: 185,
  BASE_KILL_CAPTURE_BONUS: 0.25,
  BASE_FLYBY_RADIUS: 60,
  BASE_FLYBY_MAX_Y: 98,
  BASE_FLYBY_BONUS: 0.18,
  BASE_FLYBY_COOLDOWN: 4.5,
  CARRIER_CAPTURE_RADIUS: 150,
  CARRIER_CAPTURE_TICKET_LOSS: 5,
  KILL_TICKET_LOSS: 2,
  NEUTRALIZE_TICKET_LOSS: 5,
  CAPTURE_TICKET_LOSS: 10,
  FORTRESS_BONUS_BLEED: 0.9,
  BASE_TURRET_MAX_HP: 55,
  BASE_TURRET_BREAK_BOOST: 1.35,
  BASE_TURRET_BREAK_DURATION: 15
};

// Enemy ticket drain per second when holding (ownBases > enemyBases) advantage across 4 bases (A-D)
export function getTicketBleedRate(ownBases, enemyBases) {
  const diff = ownBases - enemyBases;
  if (diff <= 0) return 0;
  if (ownBases >= 4) return 7.0;
  if (diff >= 3) return 4.8;
  if (diff === 2) return 3.2;
  return 1.8;
}

// ---------------------------------------------------------------------------------------------
// Match ambiences (experimental): one is picked at random for every match.
// 'day' reproduces the original look exactly. The world is always BUILT with day colours;
// `veg` remaps baked island/tree colours (day hex -> theme hex) when the theme is applied.
// ---------------------------------------------------------------------------------------------
export const THEMES = {
  day: {
    label: 'DÍA',
    skyTop: 0x3b99f0, skyHorizon: 0x9bd7ff, skyBelow: 0x1697b8, skySun: 0xfff1c9, fog: 0x9ad4fa,
    sunDir: [700, 640, 460], sunColor: 0xfff1d6, sunIntensity: 2.55, sunVisual: [2.6, 2.45, 2.0],
    hemi: [0xeef8ff, 0x3ec2d6, 0.78], rim: [0x9ee0ff, 0.55],
    ocean: 0x40bbd7, oceanDeep: 0x2689a6, oceanFoam: 0xb4f2ff, oceanShallow: 0x7ee8e0,
    oceanSky: 0xc4ecff, oceanSun: 0xfff6dc,
    cloudTop: 0xffffff, cloudMid: 0xe6f5ff, cloudBelly: 0x9bd2f2,
    exposure: 1.16,
    veg: {}
  },
  autumn: {
    label: 'OTOÑO · ATARDECER',
    skyTop: 0x3d5fa8, skyHorizon: 0xffb27a, skyBelow: 0x24607a, skySun: 0xffbe73, fog: 0xf0b585,
    sunDir: [700, 300, 460], sunColor: 0xffb470, sunIntensity: 2.5, sunVisual: [2.8, 1.9, 1.1],
    hemi: [0xffd6b0, 0x3d8796, 0.74], rim: [0x8fa8ff, 0.5],
    ocean: 0x2f9db5, oceanDeep: 0x1d6688, oceanFoam: 0xffe8cc, oceanShallow: 0x6fd0c0,
    oceanSky: 0xffcfa3, oceanSun: 0xffc283,
    cloudTop: 0xffffff, cloudMid: 0xffdcc0, cloudBelly: 0xc98d9a,
    exposure: 1.16,
    // grass -> ochre, leaves -> orange / crimson / amber, sand warmer; evergreens stay green
    veg: {
      0x62cc5c: 0xc2a14a, 0x49b048: 0x9a7a34, 0xf7e1a0: 0xf2cf8c,
      0x56c45a: 0xe2672c, 0x74d46a: 0xf0a531, 0x4fb84e: 0xc9412b,
      0x3f9e46: 0x4f7d40
    }
  },
  night: {
    label: 'NOCHE',
    skyTop: 0x040a1c, skyHorizon: 0x1c3258, skyBelow: 0x071a2b, skySun: 0xbfd2ff, fog: 0x15243f,
    sunDir: [-520, 560, -380], sunColor: 0xa9c1ff, sunIntensity: 1.25, sunVisual: [1.9, 2.0, 2.3],
    hemi: [0x6a82b8, 0x163646, 0.7], rim: [0x9fb4ff, 0.42],
    ocean: 0x124568, oceanDeep: 0x08233c, oceanFoam: 0xa9c9f0, oceanShallow: 0x2f8a96,
    oceanSky: 0x4a66a6, oceanSun: 0xdfe8ff,
    cloudTop: 0xb9c7e8, cloudMid: 0x8295c0, cloudBelly: 0x3b4b70,
    exposure: 1.02,
    // moonlit: grass and leaves a bit cooler / deeper so the islands read as night
    veg: {
      0x62cc5c: 0x3f8a5a, 0x49b048: 0x2f7148, 0xf7e1a0: 0xb9b4a0,
      0x56c45a: 0x3a8656, 0x74d46a: 0x4a9866, 0x4fb84e: 0x2f7a4c, 0x3f9e46: 0x2a6640
    }
  }
};

// Community funding & donation destinations (fill in values to activate direct links / 1-click copy)
export const DONATE_METHODS = {
  kofiUrl: '',    // e.g. 'https://ko-fi.com/coffeecode'
  binanceId: '',  // e.g. '123456789'
  zinliValue: ''  // e.g. 'correo@ejemplo.com' or Zinli payment link
};
