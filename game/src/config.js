// Merapi Run — shared constants: the island, the plane, the course, the palette.
// One clear job: every number the rest of the game agrees on lives here.
export const WORLD = {
  minX: -950,
  maxX: 950,
  minZ: -150,
  maxZ: 2700,
  seaLevel: 0,
  // The volcano that gives the island its name and its skyline.
  volcano: { x: 280, z: 1650, radius: 430, height: 305 },
  // The island's heart, for the radial falloff that drops the land into the sea.
  islandCentre: { x: 0, z: 1300 },
  islandRadius: 1150,
  islandEdge: 850,
  seaFloor: -24,
};

export const RUNWAY = {
  x: -260,
  zStart: 50,
  zEnd: 470,
  width: 46,
  height: 6,
  heading: 0, // north, +z
  name: 'Kuntul Field',
};

// Eight rings over the island: the courier course. Fly them in order, then land.
export const RINGS = [
  { x: -260, y: 95, z: 560, r: 26 },
  { x: -110, y: 130, z: 920, r: 26 },
  { x: 120, y: 185, z: 1260, r: 26 },
  { x: 280, y: 295, z: 1620, r: 28 },
  { x: 130, y: 225, z: 1980, r: 26 },
  { x: -240, y: 150, z: 2240, r: 26 },
  { x: -520, y: 125, z: 1900, r: 26 },
  { x: -480, y: 100, z: 1150, r: 26 },
];

export const PLANE = {
  startX: -260,
  startY: 7.2,
  startZ: 140,
  startHeading: 0,
  minSpeed: 0,
  cruiseSpeed: 72,
  maxSpeed: 105,
  stallSpeed: 34,
  takeOffSpeed: 52,
  maxBankDeg: 58,
  maxPitchDeg: 26,
  throttleAccel: 9, // m/s^2 toward target speed
  fuelCapacity: 100,
  fuelBurnBase: 0.15, // per second
  fuelBurnThrottle: 0.22, // per second at full throttle
  hull: 100,
};

export const SCORING = {
  ring: 250,
  landing: 500,
  timeBonusPerSecond: 4, // under the 240 s par time
  parTimeSeconds: 240,
  fuelBonusPerUnit: 3,
  hardLandingDamage: 34,
};

export const VIEW = {
  fovDeg: 68,
  chaseDistance: 21,
  chaseHeight: 4.5,
  cockpitHeight: 1.4,
};

// The screenshot autopilot's manners: how hard it chases a ring, how it comes home.
export const AUTOPILOT = {
  cruiseThrottle: 0.66,
  approachThrottle: 0.4, // 57 m/s: inside the runway's 26–64 m/s landing window
  climbGain: 45, // metres of altitude error per unit of pitch
  bankGain: 2.2, // radians of heading error per unit of bank
  approachAltitude: 55, // stay this high until close, then descend to the runway
  approachDistance: 500, // metres from the far threshold where the descent begins
};

export const PALETTE = {
  skyTop: '#1d3a6e',
  skyMid: '#5f8fc4',
  skyHorizon: '#f2a35e',
  sun: '#ffd98a',
  seaDeep: '#14506e',
  seaShallow: '#2e86ab',
  sand: '#d9c27a',
  grassLow: '#6da055',
  grassHigh: '#4c7a3f',
  forest: '#2f5d33',
  rock: '#8a7d6d',
  snow: '#eef2f5',
  volcanoRock: '#5b4a44',
  lava: '#ff7a1a',
  runway: '#33373d',
  runwayMark: '#f5f2e8',
  ringNext: '#ffc53d',
  ringDone: '#37d67a',
  ringTodo: '#7fd4ff',
  hud: '#eaf6ff',
  hudDim: '#9db8cc',
  warning: '#ff5a3c',
};
