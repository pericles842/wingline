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
