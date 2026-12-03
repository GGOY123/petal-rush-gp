// Petal Rush GP — every tuning number and colour in one place.
// The world is a fixed 2600x1800 field of pixels; the renderer scales a
// 1280x720 view of it to the window, so no rule depends on screen size.

export const WORLD = { width: 2600, height: 1800 };
export const VIEW = { width: 1280, height: 720 };

/** Fixed simulation step in seconds: 60 updates a second at any refresh rate. */
export const STEP = 1 / 60;

export const RACE = {
  totalLaps: 3,
  countdownSeconds: 3.2,
  /** Pixels per metre, only for gap readouts. */
  pixelsPerMetre: 10,
};

/** Road half-width in pixels; beyond it a car is on grass. */
export const ROAD_HALF_WIDTH = 58;

/** Speed readout factor: pixels per second to kilometres per hour. */
export const KMH_PER_PIXEL_SECOND = 0.42;

export const CAR_BODY = { length: 36, width: 18, collisionRadius: 16 };

/**
 * The three selectable cars. They play differently on purpose: the Sparrow
 * is balanced, the Comet is fastest in a straight line but loose, and the
 * Badger turns hardest and launches quickest at a lower top speed.
 */
export const CAR_MODELS = [
  {
    id: 'sparrow',
    name: 'Sparrow',
    tagline: 'Balanced all-rounder',
    topSpeed: 565,
    acceleration: 305,
    grip: 7.6,
    steerRate: 2.9,
    bodyColour: '#2ec4b6',
    accentColour: '#0b5563',
    silhouette: 'wing',
    stats: { speed: 3, launch: 3, grip: 3 },
  },
  {
    id: 'comet',
    name: 'Comet',
    tagline: 'Top speed, loose rear',
    topSpeed: 630,
    acceleration: 288,
    grip: 6.1,
    steerRate: 2.68,
    bodyColour: '#ff6b5e',
    accentColour: '#7a1f1a',
    silhouette: 'longnose',
    stats: { speed: 5, launch: 2, grip: 2 },
  },
  {
    id: 'badger',
    name: 'Badger',
    tagline: 'Grip and launch',
    topSpeed: 528,
    acceleration: 340,
    grip: 8.7,
    steerRate: 3.12,
    bodyColour: '#f2c94c',
    accentColour: '#6e5410',
    silhouette: 'widebody',
    stats: { speed: 2, launch: 5, grip: 5 },
  },
];

/** Rival drivers: name, car model index, paint, and driving character. */
export const RIVAL_DRIVERS = [
  { name: 'Mara', model: 1, number: 4, bodyColour: '#e5534b', accentColour: '#5e1712', skill: 0.99, aggression: 0.8 },
  { name: 'Juno', model: 0, number: 9, bodyColour: '#4f8ff7', accentColour: '#173a6e', skill: 0.97, aggression: 0.5 },
  { name: 'Kaito', model: 2, number: 12, bodyColour: '#9b7ff2', accentColour: '#3d2a75', skill: 0.98, aggression: 0.65 },
  { name: 'Petra', model: 1, number: 21, bodyColour: '#f2994a', accentColour: '#6e3a10', skill: 0.96, aggression: 0.45 },
  { name: 'Rocco', model: 0, number: 33, bodyColour: '#e8eef7', accentColour: '#5a6b80', skill: 0.95, aggression: 0.9 },
];

/** The player's racing number, painted on the roof. */
export const PLAYER_NUMBER = 30;

export const PHYSICS = {
  brakeDeceleration: 520,
  reverseTopSpeed: 150,
  rollingDrag: 0.32,
  grassDrag: 1.15,
  grassGripFactor: 0.3,
  handbrakeGripFactor: 0.16,
  handbrakeTurnBoost: 1.4,
  driftSmokeThreshold: 80,
  /** Lateral acceleration the AI plans corners with, px/s^2. */
  aiLateralAcceleration: 480,
  aiBrakeDeceleration: 430,
  /** Rubber-banding: AI pace scales by gap to the player, kept subtle. */
  rubberBandPerMetre: 0.00045,
  rubberBandMax: 0.045,
  /** Slipstream: tuck in behind a rival to gain top speed, then slingshot past. */
  slipstreamGap: 135,
  slipstreamLateral: 22,
  slipstreamBoost: 0.055,
  slipstreamRamp: 1.6,
  /** Rival mistakes: rare wide runs that open a door for the car behind. */
  mistakeRate: 0.085,
  mistakeSeconds: 1.5,
};

export const PALETTE = {
  grassLight: '#3d7a3a',
  grassDark: '#356b33',
  grassEdge: '#2c5a2b',
  asphalt: '#3a3f47',
  asphaltLight: '#454b55',
  roadLine: '#eef1f5',
  rumbleRed: '#d84a4a',
  rumbleWhite: '#f5f5f5',
  startDark: '#171a20',
  startLight: '#f5f5f5',
  treeDark: '#24512a',
  treeLight: '#2f6b35',
  trunk: '#5a4230',
  lake: '#3d7ea6',
  sand: '#cbb37a',
  panel: 'rgba(13, 17, 23, 0.78)',
  panelEdge: 'rgba(255, 255, 255, 0.16)',
  text: '#eef1f5',
  muted: '#a7b0bf',
  accent: '#ffd94d',
  danger: '#ff6b5e',
  good: '#5ee08a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/**
 * Night GP: the same circuits after dark. Only the rendering changes —
 * physics, AI and lap records are shared with the day race.
 */
export const NIGHT = {
  grassLight: '#16281f',
  grassDark: '#122118',
  grassEdge: '#0b1712',
  asphalt: '#22262e',
  roadLine: '#ffe9a8',
  rumbleRed: '#8e2f2f',
  rumbleWhite: '#cfd6df',
  startLight: '#e8ecf2',
  startDark: '#10131a',
  treeDark: '#0e2417',
  treeLight: '#14301f',
  trunk: '#2c2018',
  lake: '#17394f',
  sand: '#4d4632',
  gantryBeam: '#39415a',
  gantryLight: '#ffd94d',
  floodlight: 'rgba(255, 236, 170, 0.20)',
  headlightLength: 210,
  headlightSpread: 0.30,
  headlightCore: 'rgba(255, 244, 196, 0.34)',
  headlightEdge: 'rgba(255, 244, 196, 0)',
  taillight: '#ff5147',
};
