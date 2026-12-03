// Two closed loops built from Catmull-Rom splines through hand-placed
// control points. Sunpetal Circuit is the signature shape: a long start
// straight, a fast right sweeper, a tight hairpin that punishes late
// braking, an S-bend, and a left-side kink back to the line. Ember Loop
// trades the hairpin for a fast climb, a top chicane, and a long downhill
// run into a tight final left, so the two circuits reward different cars.

import { ROAD_HALF_WIDTH, WORLD } from './config.js';

/** Control points in driving order; the start line sits at the first one. */
export const CONTROL_POINTS = [
  [620, 1520],
  [1150, 1540],
  [1720, 1500],
  [2160, 1320],
  [2320, 980],
  [2220, 640],
  [1900, 470],
  [1620, 560],
  [1380, 760],
  [1120, 600],
  [800, 470],
  [460, 620],
  [380, 950],
  [470, 1240],
];

const EMBER_POINTS = [
  [700, 1500],
  [1400, 1520],
  [2000, 1460],
  [2280, 1180],
  [2150, 900],
  [2280, 620],
  [2050, 420],
  [1700, 380],
  [1450, 520],
  [1200, 400],
  [900, 420],
  [640, 560],
  [520, 860],
  [560, 1180],
];

/** The circuits on offer, in menu order. */
export const TRACK_DEFS = [
  {
    id: 'sunpetal',
    name: 'Sunpetal Circuit',
    gantryText: 'SUNPETAL',
    tagline: 'one hairpin, one S-bend',
    points: CONTROL_POINTS,
    decorSeed: 20261203,
    lake: { x: 1250, y: 1080, radiusX: 205, radiusY: 112 },
    grandstand: { x: 940, y: 1630, width: 330, height: 58 },
  },
  {
    id: 'ember',
    name: 'Ember Loop',
    gantryText: 'EMBER',
    tagline: 'fast climb, top chicane',
    points: EMBER_POINTS,
    decorSeed: 20261204,
    lake: { x: 1500, y: 950, radiusX: 170, radiusY: 95 },
    grandstand: { x: 1180, y: 1620, width: 330, height: 58 },
  },
];

const SAMPLES_PER_SEGMENT = 90;

/** Deterministic random source so decorations and shots never change. */
export function seededRandom(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildSamples(points) {
  const count = points.length;
  const raw = [];
  for (let segment = 0; segment < count; segment += 1) {
    const p0 = points[(segment - 1 + count) % count];
    const p1 = points[segment];
    const p2 = points[(segment + 1) % count];
    const p3 = points[(segment + 2) % count];
    for (let step = 0; step < SAMPLES_PER_SEGMENT; step += 1) {
      const [x, y] = catmullRom(p0, p1, p2, p3, step / SAMPLES_PER_SEGMENT);
      raw.push({ x, y });
    }
  }
  const total = raw.length;
  const samples = raw.map((point, index) => {
    const before = raw[(index - 1 + total) % total];
    const after = raw[(index + 1) % total];
    const dx = after.x - before.x;
    const dy = after.y - before.y;
    const length = Math.hypot(dx, dy) || 1;
    return { x: point.x, y: point.y, tx: dx / length, ty: dy / length, dist: 0, kappa: 0 };
  });
  let travelled = 0;
  for (let index = 0; index < total; index += 1) {
    samples[index].dist = travelled;
    const next = samples[(index + 1) % total];
    travelled += Math.hypot(next.x - samples[index].x, next.y - samples[index].y);
  }
  // Signed curvature: how fast the heading turns per pixel of road.
  for (let index = 0; index < total; index += 1) {
    const here = samples[index];
    const ahead = samples[(index + 6) % total];
    const cross = here.tx * ahead.ty - here.ty * ahead.tx;
    const dot = here.tx * ahead.tx + here.ty * ahead.ty;
    const angle = Math.atan2(cross, dot);
    const span = Math.max(12, (ahead.dist - here.dist + travelled) % travelled);
    here.kappa = angle / span;
  }
  // Smooth curvature so AI braking zones do not jitter.
  const smoothed = samples.map((sample, index) => {
    let sum = 0;
    for (let offset = -4; offset <= 4; offset += 1) {
      sum += samples[(index + offset + total) % total].kappa;
    }
    return sum / 9;
  });
  samples.forEach((sample, index) => {
    sample.kappa = smoothed[index];
  });
  return { samples, length: travelled };
}

function buildBarriers(samples) {
  // Tire stacks guard the outside of the sharpest corner, the hairpin.
  let apex = 0;
  let sharpest = 0;
  samples.forEach((sample, index) => {
    if (Math.abs(sample.kappa) > sharpest) {
      sharpest = Math.abs(sample.kappa);
      apex = index;
    }
  });
  const barriers = [];
  const total = samples.length;
  const turnSign = Math.sign(samples[apex].kappa) || 1;
  for (let offset = -24; offset <= 24; offset += 6) {
    const sample = samples[(apex + offset + total) % total];
    const lateral = -turnSign * (ROAD_HALF_WIDTH + 15);
    barriers.push({
      x: sample.x + -sample.ty * lateral,
      y: sample.y + sample.tx * lateral,
      radius: 13,
    });
  }
  return barriers;
}

function buildDecorations(samples, def) {
  const random = seededRandom(def.decorSeed);
  const trees = [];
  let guard = 0;
  while (trees.length < 110 && guard < 4000) {
    guard += 1;
    const x = 60 + random() * (WORLD.width - 120);
    const y = 60 + random() * (WORLD.height - 120);
    let clear = true;
    for (let index = 0; index < samples.length; index += 4) {
      const dx = samples[index].x - x;
      const dy = samples[index].y - y;
      if (dx * dx + dy * dy < (ROAD_HALF_WIDTH + 52) * (ROAD_HALF_WIDTH + 52)) {
        clear = false;
        break;
      }
    }
    if (!clear) continue;
    const lakeDx = (x - def.lake.x) / (def.lake.radiusX + 35);
    const lakeDy = (y - def.lake.y) / (def.lake.radiusY + 38);
    if (lakeDx * lakeDx + lakeDy * lakeDy < 1) continue;
    trees.push({ x, y, radius: 14 + random() * 16, shade: random() });
  }
  return {
    trees,
    lake: def.lake,
    grandstand: def.grandstand,
  };
}

export function createTrack(defIndex = 0) {
  const def = TRACK_DEFS[defIndex] || TRACK_DEFS[0];
  const { samples, length } = buildSamples(def.points);
  return {
    id: def.id,
    name: def.name,
    gantryText: def.gantryText,
    samples,
    length,
    barriers: buildBarriers(samples),
    decorations: buildDecorations(samples, def),
    controlPoints: def.points,
  };
}

/** Interpolated centreline point at a distance along the lap (wraps). */
export function sampleAtDistance(track, distance) {
  const wrapped = ((distance % track.length) + track.length) % track.length;
  const samples = track.samples;
  let low = 0;
  let high = samples.length - 1;
  while (low < high) {
    const mid = Math.floor((low + high + 1) / 2);
    if (samples[mid].dist <= wrapped) low = mid;
    else high = mid - 1;
  }
  const here = samples[low];
  const next = samples[(low + 1) % samples.length];
  const span = (next.dist - here.dist + track.length) % track.length || 1;
  const fraction = Math.min(1, Math.max(0, (wrapped - here.dist) / span));
  const tx = here.tx + (next.tx - here.tx) * fraction;
  const ty = here.ty + (next.ty - here.ty) * fraction;
  const tangentLength = Math.hypot(tx, ty) || 1;
  return {
    x: here.x + (next.x - here.x) * fraction,
    y: here.y + (next.y - here.y) * fraction,
    tx: tx / tangentLength,
    ty: ty / tangentLength,
    kappa: here.kappa + (next.kappa - here.kappa) * fraction,
    index: low,
  };
}

/**
 * Refresh a car's place on the track: nearest sample near its last one,
 * signed lateral offset (positive is the right-hand side), and road test.
 */
export function locateCar(track, car) {
  const samples = track.samples;
  const total = samples.length;
  let bestIndex = car.sampleIndex;
  let bestDistance = Infinity;
  for (let offset = -70; offset <= 70; offset += 1) {
    const index = (car.sampleIndex + offset + total) % total;
    const dx = car.x - samples[index].x;
    const dy = car.y - samples[index].y;
    const distance = dx * dx + dy * dy;
    if (distance < bestDistance) {
      bestDistance = distance;
      bestIndex = index;
    }
  }
  const sample = samples[bestIndex];
  const dx = car.x - sample.x;
  const dy = car.y - sample.y;
  car.sampleIndex = bestIndex;
  car.trackDistance = sample.dist + dx * sample.tx + dy * sample.ty;
  car.lateral = dx * -sample.ty + dy * sample.tx;
  car.onRoad = Math.abs(car.lateral) <= ROAD_HALF_WIDTH;
  car.trackTangent = Math.atan2(sample.ty, sample.tx);
  return car;
}

/** Lateral offset of the racing line: lean toward the inside of the bend ahead. */
export function racingLineOffset(track, distance) {
  let weighted = 0;
  let weight = 0;
  for (let ahead = 40; ahead <= 260; ahead += 44) {
    const sample = sampleAtDistance(track, distance + ahead);
    const w = 1 - ahead / 320;
    weighted += sample.kappa * w;
    weight += w;
  }
  const kappa = weighted / Math.max(weight, 0.001);
  return Math.max(-36, Math.min(36, kappa * 2800));
}
