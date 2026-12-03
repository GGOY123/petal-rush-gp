// Rendering: a pre-rendered Sunpetal Circuit, cars with distinct
// silhouettes, drift smoke and skid marks, and a HUD that stays in the
// corners. The menu and results share button geometry with main.js through
// the layout functions below, so clicks always land where buttons are drawn.

import {
  CAR_BODY, CAR_MODELS, FONT, KMH_PER_PIXEL_SECOND, NIGHT, PALETTE, RACE,
  ROAD_HALF_WIDTH, VIEW, WORLD,
} from './config.js';
import { formatRaceTime, getResults } from './race.js';
import { sampleAtDistance, seededRandom, TRACK_DEFS } from './track.js';

export function menuLayout() {
  const cardWidth = 262;
  const cardHeight = 186;
  const gap = 22;
  const totalWidth = cardWidth * 3 + gap * 2;
  const startX = (VIEW.width - totalWidth) / 2;
  const trackWidth = 400;
  const trackGap = 20;
  const trackStartX = (VIEW.width - (trackWidth * 2 + trackGap)) / 2;
  return {
    tracks: [0, 1].map((index) => ({
      x: trackStartX + index * (trackWidth + trackGap),
      y: 298,
      w: trackWidth,
      h: 44,
    })),
    modes: [0, 1].map((index) => ({
      x: trackStartX + index * (trackWidth + trackGap),
      y: 350,
      w: trackWidth,
      h: 40,
    })),
    cards: [0, 1, 2].map((index) => ({
      x: startX + index * (cardWidth + gap),
      y: 408,
      w: cardWidth,
      h: cardHeight,
    })),
    start: { x: VIEW.width / 2 - 150, y: 606, w: 300, h: 54 },
  };
}

export function resultsLayout() {
  return {
    panel: { x: VIEW.width / 2 - 290, y: 112, w: 580, h: 484 },
    again: { x: VIEW.width / 2 - 252, y: 520, w: 240, h: 50 },
    menu: { x: VIEW.width / 2 + 12, y: 520, w: 240, h: 50 },
  };
}

function roundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function edgePoint(sample, lateral) {
  return {
    x: sample.x + -sample.ty * lateral,
    y: sample.y + sample.tx * lateral,
  };
}

function buildStaticTrack(track, night = false) {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD.width;
  canvas.height = WORLD.height;
  const ctx = canvas.getContext('2d');
  const samples = track.samples;
  const P = night ? NIGHT : PALETTE;

  // Grass with mow stripes and speckle.
  ctx.fillStyle = P.grassDark;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  ctx.fillStyle = P.grassLight;
  for (let x = 0; x < WORLD.width; x += 130) {
    if ((x / 130) % 2 === 0) ctx.fillRect(x, 0, 130, WORLD.height);
  }
  const speckle = seededRandom(9917);
  ctx.fillStyle = night ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.05)';
  for (let index = 0; index < 2600; index += 1) {
    ctx.fillRect(speckle() * WORLD.width, speckle() * WORLD.height, 3, 3);
  }

  // Infield lake with a sand rim; moonlight glints on it after dark.
  const lake = track.decorations.lake;
  ctx.fillStyle = P.sand;
  ctx.beginPath();
  ctx.ellipse(lake.x, lake.y, lake.radiusX + 16, lake.radiusY + 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = P.lake;
  ctx.beginPath();
  ctx.ellipse(lake.x, lake.y, lake.radiusX, lake.radiusY, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = night ? 'rgba(190,215,255,0.30)' : 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.ellipse(lake.x - 50, lake.y - 26, 90, 26, -0.3, 0, Math.PI * 2);
  ctx.fill();

  // Road surface from the two edge lines.
  ctx.beginPath();
  samples.forEach((sample, index) => {
    const point = edgePoint(sample, -ROAD_HALF_WIDTH - 7);
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  for (let index = samples.length - 1; index >= 0; index -= 1) {
    const point = edgePoint(samples[index], ROAD_HALF_WIDTH + 7);
    ctx.lineTo(point.x, point.y);
  }
  ctx.closePath();
  ctx.fillStyle = P.asphalt;
  ctx.fill();

  // Worn racing line down the middle of the road.
  ctx.beginPath();
  samples.forEach((sample, index) => {
    if (index === 0) ctx.moveTo(sample.x, sample.y);
    else ctx.lineTo(sample.x, sample.y);
  });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(0,0,0,0.10)';
  ctx.lineWidth = 54;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.045)';
  ctx.lineWidth = 96;
  ctx.stroke();

  // Rumble strips where the road bends hard.
  samples.forEach((sample, index) => {
    if (Math.abs(sample.kappa) < 0.0042 || index % 3 !== 0) return;
    const next = samples[(index + 3) % samples.length];
    ctx.fillStyle = (index / 3) % 2 === 0 ? P.rumbleRed : P.rumbleWhite;
    for (const side of [-1, 1]) {
      const a = edgePoint(sample, side * (ROAD_HALF_WIDTH + 1));
      const b = edgePoint(next, side * (ROAD_HALF_WIDTH + 1));
      const c = edgePoint(next, side * (ROAD_HALF_WIDTH + 10));
      const d = edgePoint(sample, side * (ROAD_HALF_WIDTH + 10));
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.closePath();
      ctx.fill();
    }
  });

  // Edge lines; after dark they are lit strips guiding the eye round.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    samples.forEach((sample, index) => {
      const point = edgePoint(sample, side * ROAD_HALF_WIDTH);
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });
    ctx.closePath();
    ctx.strokeStyle = P.roadLine;
    ctx.lineWidth = 4;
    if (night) {
      ctx.shadowColor = NIGHT.roadLine;
      ctx.shadowBlur = 9;
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  drawStartLine(ctx, track, night);
  drawGridSlots(ctx, track);
  drawGrandstand(ctx, track, night);
  drawTrees(ctx, track, P);
  drawBarriers(ctx, track, P);
  drawCones(ctx, track, P);
  return canvas;
}

function drawStartLine(ctx, track, night = false) {
  const atLine = sampleAtDistance(track, 0);
  const angle = Math.atan2(atLine.ty, atLine.tx);
  const P = night ? NIGHT : PALETTE;
  ctx.save();
  ctx.translate(atLine.x, atLine.y);
  ctx.rotate(angle);
  const columns = 10;
  const rows = 2;
  const cell = (ROAD_HALF_WIDTH * 2) / columns;
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      ctx.fillStyle = (row + column) % 2 === 0 ? P.startLight : P.startDark;
      ctx.fillRect(-cell, -ROAD_HALF_WIDTH + column * cell, cell, cell);
      ctx.fillRect(0, -ROAD_HALF_WIDTH + column * cell, cell, cell);
    }
  }
  // Gantry beam over the line with the circuit name; lit lamps at night.
  ctx.fillStyle = night ? NIGHT.gantryBeam : '#232833';
  ctx.fillRect(-7, -ROAD_HALF_WIDTH - 26, 14, ROAD_HALF_WIDTH * 2 + 52);
  if (night) {
    ctx.fillStyle = NIGHT.floodlight;
    ctx.beginPath();
    ctx.ellipse(0, 0, 90, ROAD_HALF_WIDTH + 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = NIGHT.gantryLight;
    ctx.shadowColor = NIGHT.gantryLight;
    ctx.shadowBlur = 12;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(0, side * (ROAD_HALF_WIDTH + 18), 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
  }
  ctx.fillStyle = PALETTE.accent;
  ctx.font = `700 17px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.rotate(Math.PI / 2);
  ctx.fillText(track.gantryText, 0, 1);
  ctx.restore();
  ctx.restore();
}

function drawGridSlots(ctx, track) {
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 3;
  const slots = [
    { distance: -34, lateral: -21 }, { distance: -34, lateral: 21 },
    { distance: -102, lateral: -21 }, { distance: -102, lateral: 21 },
    { distance: -170, lateral: -21 }, { distance: -170, lateral: 21 },
  ];
  for (const slot of slots) {
    const point = sampleAtDistance(track, slot.distance);
    const x = point.x + -point.ty * slot.lateral;
    const y = point.y + point.tx * slot.lateral;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(point.ty, point.tx));
    ctx.strokeRect(-22, -13, 44, 26);
    ctx.restore();
  }
}

function drawGrandstand(ctx, track, night = false) {
  const stand = track.decorations.grandstand;
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(stand.x + 6, stand.y + 8, stand.width, stand.height);
  const rowColours = night
    ? ['#2c4a7a', '#7a332e', '#8a7434', '#1d6a61', '#8b95a5']
    : ['#4f8ff7', '#e5534b', '#f2c94c', '#2ec4b6', '#e8eef7'];
  for (let row = 0; row < 5; row += 1) {
    ctx.fillStyle = rowColours[row];
    ctx.fillRect(stand.x, stand.y + row * 11, stand.width, 8);
  }
  ctx.fillStyle = night ? NIGHT.gantryBeam : '#232833';
  ctx.fillRect(stand.x - 6, stand.y - 10, stand.width + 12, 10);
  if (night) {
    // Floodlights wash the stand and the grass in front of it.
    ctx.fillStyle = NIGHT.floodlight;
    ctx.beginPath();
    ctx.ellipse(stand.x + stand.width / 2, stand.y + 30, stand.width * 0.75, 70, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = NIGHT.gantryLight;
    ctx.shadowColor = NIGHT.gantryLight;
    ctx.shadowBlur = 14;
    for (const fx of [0.08, 0.5, 0.92]) {
      ctx.beginPath();
      ctx.arc(stand.x + stand.width * fx, stand.y - 5, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
  }
}

function drawTrees(ctx, track, P = PALETTE) {
  for (const tree of track.decorations.trees) {
    ctx.fillStyle = 'rgba(0,0,0,0.20)';
    ctx.beginPath();
    ctx.ellipse(tree.x + 5, tree.y + 6, tree.radius, tree.radius * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = P.trunk;
    ctx.fillRect(tree.x - 2, tree.y - 2, 4, 5);
    ctx.fillStyle = tree.shade > 0.5 ? P.treeLight : P.treeDark;
    ctx.beginPath();
    ctx.arc(tree.x, tree.y, tree.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.beginPath();
    ctx.arc(tree.x - tree.radius * 0.3, tree.y - tree.radius * 0.3, tree.radius * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBarriers(ctx, track, P = PALETTE) {
  for (const barrier of track.barriers) {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.arc(barrier.x + 3, barrier.y + 4, barrier.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#22262e';
    ctx.beginPath();
    ctx.arc(barrier.x, barrier.y, barrier.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = P.rumbleWhite;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(barrier.x, barrier.y, barrier.radius - 3, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawCones(ctx, track, P = PALETTE) {
  // Cones mark the inside of the left-hand kink.
  const kink = sampleAtDistance(track, track.length * 0.815);
  for (let index = 0; index < 4; index += 1) {
    const point = sampleAtDistance(track, track.length * 0.815 + index * 34);
    const x = point.x + -point.ty * (ROAD_HALF_WIDTH - 9);
    const y = point.y + point.tx * (ROAD_HALF_WIDTH - 9);
    ctx.fillStyle = '#f2994a';
    ctx.beginPath();
    ctx.moveTo(x, y - 7);
    ctx.lineTo(x + 6, y + 6);
    ctx.lineTo(x - 6, y + 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = P.rumbleWhite;
    ctx.fillRect(x - 3, y + 1, 6, 2);
  }
  void kink;
}

function drawCarShape(ctx, car, scale = 1, night = false) {
  const length = CAR_BODY.length * scale;
  const width = CAR_BODY.width * scale;
  ctx.save();
  ctx.rotate(car.angle ?? 0);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(2, 4, length * 0.52, width * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();
  // Wheels; the front pair turns with the steering.
  ctx.fillStyle = '#14171d';
  const wheelW = 9 * scale;
  const wheelH = 5 * scale;
  const frontX = length * 0.30;
  const rearX = -length * 0.32;
  const trackY = width * 0.52;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(frontX, side * trackY);
    ctx.rotate((car.steer ?? 0) * 0.42);
    ctx.fillRect(-wheelW / 2, -wheelH / 2, wheelW, wheelH);
    ctx.restore();
    ctx.fillRect(rearX - wheelW / 2, side * trackY - wheelH / 2, wheelW, wheelH);
  }
  // Body by silhouette.
  ctx.fillStyle = car.bodyColour;
  ctx.beginPath();
  if (car.model.silhouette === 'longnose') {
    ctx.moveTo(length * 0.58, 0);
    ctx.lineTo(length * 0.22, -width * 0.42);
    ctx.lineTo(-length * 0.30, -width * 0.5);
    ctx.lineTo(-length * 0.5, -width * 0.44);
    ctx.lineTo(-length * 0.5, width * 0.44);
    ctx.lineTo(-length * 0.30, width * 0.5);
    ctx.lineTo(length * 0.22, width * 0.42);
  } else if (car.model.silhouette === 'widebody') {
    ctx.moveTo(length * 0.5, -width * 0.30);
    ctx.lineTo(length * 0.34, -width * 0.58);
    ctx.lineTo(-length * 0.34, -width * 0.58);
    ctx.lineTo(-length * 0.5, -width * 0.4);
    ctx.lineTo(-length * 0.5, width * 0.4);
    ctx.lineTo(-length * 0.34, width * 0.58);
    ctx.lineTo(length * 0.34, width * 0.58);
    ctx.lineTo(length * 0.5, width * 0.30);
  } else {
    ctx.moveTo(length * 0.54, 0);
    ctx.lineTo(length * 0.28, -width * 0.46);
    ctx.lineTo(-length * 0.36, -width * 0.5);
    ctx.lineTo(-length * 0.5, -width * 0.4);
    ctx.lineTo(-length * 0.5, width * 0.4);
    ctx.lineTo(-length * 0.36, width * 0.5);
    ctx.lineTo(length * 0.28, width * 0.46);
  }
  ctx.closePath();
  ctx.fill();
  if (car.isPlayer) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.2 * scale;
    ctx.stroke();
  }
  // Accent stripe and cockpit.
  ctx.fillStyle = car.accentColour;
  ctx.fillRect(-length * 0.42, -width * 0.13, length * 0.8, width * 0.26);
  ctx.fillStyle = '#1b2230';
  roundedRect(ctx, -length * 0.16, -width * 0.30, length * 0.34, width * 0.6, 4 * scale);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fillRect(length * 0.05, -width * 0.24, length * 0.08, width * 0.48);
  // Racing number on the roof: every car reads as its own entry.
  if (car.number) {
    ctx.fillStyle = '#f5f5f5';
    ctx.beginPath();
    ctx.arc(-length * 0.02, 0, width * 0.30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#171a20';
    ctx.font = `900 ${Math.round(10 * scale)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.number), -length * 0.02, 0.5 * scale);
  }
  // Rear wing or scoop by silhouette.
  ctx.fillStyle = car.accentColour;
  if (car.model.silhouette === 'widebody') {
    roundedRect(ctx, -length * 0.30, -width * 0.18, length * 0.16, width * 0.36, 3 * scale);
    ctx.fill();
  } else {
    const wingSpan = car.model.silhouette === 'longnose' ? width * 1.06 : width * 0.9;
    ctx.fillRect(-length * 0.56, -wingSpan / 2, length * 0.09, wingSpan);
    ctx.fillRect(-length * 0.50, -width * 0.06, length * 0.10, width * 0.12);
  }
  // Brake lights; at night the tail lights glow even off the brakes and
  // the headlamps burn at the nose.
  if (night) {
    ctx.fillStyle = NIGHT.taillight;
    ctx.shadowColor = NIGHT.taillight;
    ctx.shadowBlur = (car.braking ? 16 : 7) * scale;
    ctx.fillRect(-length * 0.52, -width * 0.38, 3 * scale, width * 0.2);
    ctx.fillRect(-length * 0.52, width * 0.18, 3 * scale, width * 0.2);
    ctx.fillStyle = '#fff3c4';
    ctx.shadowColor = '#fff3c4';
    ctx.shadowBlur = 10 * scale;
    ctx.fillRect(length * 0.47, -width * 0.36, 3 * scale, width * 0.16);
    ctx.fillRect(length * 0.47, width * 0.20, 3 * scale, width * 0.16);
    ctx.shadowBlur = 0;
  } else if (car.braking) {
    ctx.fillStyle = '#ff3b30';
    ctx.shadowColor = '#ff3b30';
    ctx.shadowBlur = 8 * scale;
    ctx.fillRect(-length * 0.52, -width * 0.38, 3 * scale, width * 0.2);
    ctx.fillRect(-length * 0.52, width * 0.18, 3 * scale, width * 0.2);
    ctx.shadowBlur = 0;
  }
  ctx.restore();
}

// One car's headlight cone: a soft wedge of light thrown down the road.
function drawHeadlightCone(ctx, car) {
  const length = NIGHT.headlightLength;
  const spread = NIGHT.headlightSpread;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  const gradient = ctx.createLinearGradient(0, 0, length, 0);
  gradient.addColorStop(0, NIGHT.headlightCore);
  gradient.addColorStop(1, NIGHT.headlightEdge);
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.moveTo(CAR_BODY.length * 0.4, 0);
  ctx.lineTo(length, -Math.tan(spread) * length);
  ctx.lineTo(length, Math.tan(spread) * length);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const skidCanvas = document.createElement('canvas');
  skidCanvas.width = WORLD.width;
  skidCanvas.height = WORLD.height;
  const skidCtx = skidCanvas.getContext('2d');
  const particles = [];
  const previousRear = new Map();
  const camera = { x: WORLD.width / 2, y: WORLD.height / 2, zoom: 0.4 };
  let staticCanvas = null;
  let shake = 0;
  let elapsed = 0;
  let nightMode = false;

  function prepareTrack(track, night = false) {
    nightMode = night;
    staticCanvas = buildStaticTrack(track, night);
    skidCtx.clearRect(0, 0, WORLD.width, WORLD.height);
    particles.length = 0;
    previousRear.clear();
  }

  function overviewCamera() {
    camera.x = WORLD.width / 2;
    camera.y = WORLD.height / 2;
    camera.zoom = Math.min(VIEW.width / WORLD.width, VIEW.height / WORLD.height);
  }

  function updateCamera(race, mode, dt) {
    if (mode === 'overview') {
      overviewCamera();
      return;
    }
    const player = race.player;
    const speedFraction = Math.min(1, Math.abs(player.forwardSpeed) / player.model.topSpeed);
    const targetZoom = 1.04 - speedFraction * 0.2;
    const targetX = player.x + player.vx * 0.34;
    const targetY = player.y + player.vy * 0.34;
    const ease = Math.min(1, dt * 4.2);
    camera.x += (targetX - camera.x) * ease;
    camera.y += (targetY - camera.y) * ease;
    camera.zoom += (targetZoom - camera.zoom) * Math.min(1, dt * 2.4);
    if (player.scrapeTimer > 0.12) shake = Math.min(6, shake + dt * 26);
    shake = Math.max(0, shake - dt * 14);
  }

  function worldToScreen(x, y) {
    return {
      x: (x - camera.x) * camera.zoom + VIEW.width / 2,
      y: (y - camera.y) * camera.zoom + VIEW.height / 2,
    };
  }

  function spawnParticle(kind, x, y, vx, vy, life, size) {
    if (particles.length > 420) particles.shift();
    particles.push({ kind, x, y, vx, vy, life, maxLife: life, size });
  }

  function rearWheelPositions(car) {
    const back = CAR_BODY.length * 0.34;
    const side = CAR_BODY.width * 0.5;
    const cos = Math.cos(car.angle);
    const sin = Math.sin(car.angle);
    return [-1, 1].map((sign) => ({
      x: car.x - cos * back + -sin * side * sign,
      y: car.y - sin * back + cos * side * sign,
    }));
  }

  function stepEffects(race, dt) {
    elapsed += dt;
    for (const car of race.cars) {
      const wheels = rearWheelPositions(car);
      const previous = previousRear.get(car.name);
      if (car.driftAmount > 0.12) {
        if (previous) {
          skidCtx.strokeStyle = 'rgba(18,18,22,0.38)';
          skidCtx.lineWidth = 5;
          skidCtx.lineCap = 'round';
          wheels.forEach((wheel, index) => {
            skidCtx.beginPath();
            skidCtx.moveTo(previous[index].x, previous[index].y);
            skidCtx.lineTo(wheel.x, wheel.y);
            skidCtx.stroke();
          });
        }
        if (Math.random() < car.driftAmount * 0.9) {
          const wheel = wheels[Math.random() > 0.5 ? 0 : 1];
          spawnParticle('smoke', wheel.x, wheel.y, -car.vx * 0.12, -car.vy * 0.12, 0.7, 7 + Math.random() * 7);
        }
      }
      if (car.offRoad && Math.abs(car.forwardSpeed) > 130 && Math.random() < 0.5) {
        const wheel = wheels[Math.random() > 0.5 ? 0 : 1];
        spawnParticle('dust', wheel.x, wheel.y, -car.vx * 0.2, -car.vy * 0.2, 0.55, 6 + Math.random() * 6);
      }
      if (car.scrapeTimer > 0.1) {
        for (let index = 0; index < 3; index += 1) {
          spawnParticle('spark', car.x, car.y, (Math.random() - 0.5) * 320, (Math.random() - 0.5) * 320, 0.28, 2.4);
        }
      }
      previousRear.set(car.name, wheels);
    }
    for (let index = particles.length - 1; index >= 0; index -= 1) {
      const particle = particles[index];
      particle.life -= dt;
      if (particle.life <= 0) {
        particles.splice(index, 1);
        continue;
      }
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= 0.92;
      particle.vy *= 0.92;
      if (particle.kind === 'smoke') particle.size += dt * 16;
    }
  }

  function drawParticles(kind) {
    for (const particle of particles) {
      if (particle.kind !== kind) continue;
      const fade = particle.life / particle.maxLife;
      if (kind === 'smoke') ctx.fillStyle = `rgba(210,214,220,${0.30 * fade})`;
      else if (kind === 'dust') ctx.fillStyle = `rgba(190,160,110,${0.34 * fade})`;
      else ctx.fillStyle = `rgba(255,190,70,${0.9 * fade})`;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawWorld(race, showLabels) {
    ctx.fillStyle = nightMode ? NIGHT.grassEdge : PALETTE.grassEdge;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.save();
    const shakeX = shake > 0 ? (Math.random() - 0.5) * shake : 0;
    const shakeY = shake > 0 ? (Math.random() - 0.5) * shake : 0;
    ctx.translate(VIEW.width / 2 + shakeX, VIEW.height / 2 + shakeY);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-camera.x, -camera.y);
    if (staticCanvas) ctx.drawImage(staticCanvas, 0, 0);
    ctx.drawImage(skidCanvas, 0, 0);
    drawParticles('dust');
    drawParticles('smoke');
    // Slipstream streaks: air lines streaming off a tucked-in car.
    ctx.lineCap = 'round';
    for (const car of race.cars) {
      if (car.slipstream < 0.35) continue;
      const speed = Math.hypot(car.vx, car.vy);
      if (speed < 60) continue;
      const ux = car.vx / speed;
      const uy = car.vy / speed;
      ctx.strokeStyle = `rgba(255,255,255,${0.34 * car.slipstream})`;
      ctx.lineWidth = 2.2;
      for (const side of [-9, 0, 9]) {
        const bx = car.x - ux * 20 - uy * side;
        const by = car.y - uy * 20 + ux * side;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx - ux * 34, by - uy * 34);
        ctx.stroke();
      }
    }
    if (nightMode) {
      // Headlight cones add light over the dark road before the cars.
      ctx.globalCompositeOperation = 'lighter';
      for (const car of race.cars) drawHeadlightCone(ctx, car);
      ctx.globalCompositeOperation = 'source-over';
    }
    for (const car of race.cars) {
      ctx.save();
      ctx.translate(car.x, car.y);
      drawCarShape(ctx, car, 1, nightMode);
      ctx.restore();
    }
    drawParticles('spark');
    ctx.restore();

    if (showLabels) {
      for (const car of race.cars) {
        const point = worldToScreen(car.x, car.y);
        if (point.x < -60 || point.x > VIEW.width + 60 || point.y < -40 || point.y > VIEW.height + 40) continue;
        drawNameLabel(car, point.x, point.y - 30);
      }
    }
    drawPlayerMarker(race.player);
    drawSpeedStreaks(race.player);
    drawVignette();
  }

  function drawNameLabel(car, x, y) {
    ctx.font = `700 12px ${FONT}`;
    const label = car.isPlayer ? 'YOU' : car.name.toUpperCase();
    const width = ctx.measureText(label).width + 14;
    ctx.fillStyle = car.isPlayer ? 'rgba(255,217,77,0.92)' : 'rgba(13,17,23,0.72)';
    roundedRect(ctx, x - width / 2, y - 10, width, 19, 6);
    ctx.fill();
    ctx.fillStyle = car.isPlayer ? '#171a20' : PALETTE.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y);
  }

  function drawPlayerMarker(player) {
    const point = worldToScreen(player.x, player.y);
    const bounce = Math.sin(elapsed * 5) * 3;
    ctx.fillStyle = PALETTE.accent;
    ctx.beginPath();
    ctx.moveTo(point.x, point.y - 44 + bounce);
    ctx.lineTo(point.x - 8, point.y - 56 + bounce);
    ctx.lineTo(point.x + 8, point.y - 56 + bounce);
    ctx.closePath();
    ctx.fill();
  }

  function drawSpeedStreaks(player) {
    const speed = Math.abs(player.forwardSpeed);
    if (speed < 430 || camera.zoom < 0.6) return;
    const strength = Math.min(1, (speed - 430) / 190);
    ctx.strokeStyle = `rgba(255,255,255,${0.16 * strength})`;
    ctx.lineWidth = 2;
    const random = seededRandom(Math.floor(elapsed * 18));
    for (let index = 0; index < 16; index += 1) {
      const edge = random();
      const x = edge < 0.5 ? random() * 130 : VIEW.width - random() * 130;
      const y = random() * VIEW.height;
      const length = 26 + random() * 46 * strength;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (x < VIEW.width / 2 ? -length : length), y + length * 0.24);
      ctx.stroke();
    }
  }

  function drawVignette() {
    const gradient = ctx.createRadialGradient(
      VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.42,
      VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.86,
    );
    gradient.addColorStop(0, 'rgba(0,0,0,0)');
    gradient.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  function panel(x, y, width, height) {
    ctx.fillStyle = PALETTE.panel;
    roundedRect(ctx, x, y, width, height, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function drawMinimap(race) {
    const box = { x: VIEW.width - 232, y: 14, w: 218, h: 156 };
    panel(box.x, box.y, box.w, box.h);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `700 11px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(race.track.name.toUpperCase(), box.x + 10, box.y + 7);
    const scale = Math.min((box.w - 20) / WORLD.width, (box.h - 34) / WORLD.height);
    const originX = box.x + (box.w - WORLD.width * scale) / 2;
    const originY = box.y + 24 + (box.h - 34 - WORLD.height * scale) / 2;
    ctx.beginPath();
    race.track.samples.forEach((sample, index) => {
      const x = originX + sample.x * scale;
      const y = originY + sample.y * scale;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.strokeStyle = '#9aa5b5';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = '#eef1f5';
    ctx.lineWidth = 2;
    ctx.stroke();
    const start = sampleAtDistance(race.track, 0);
    ctx.fillStyle = PALETTE.accent;
    ctx.fillRect(originX + start.x * scale - 3, originY + start.y * scale - 3, 6, 6);
    for (const car of race.cars) {
      const x = originX + car.x * scale;
      const y = originY + car.y * scale;
      ctx.fillStyle = car.bodyColour;
      ctx.beginPath();
      ctx.arc(x, y, car.isPlayer ? 5 : 4, 0, Math.PI * 2);
      ctx.fill();
      if (car.isPlayer) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }

  function drawHud(race, ui) {
    const player = race.player;
    // Lap panel, top-left.
    panel(14, 14, 218, 104);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 30px ${FONT}`;
    ctx.fillText(`LAP ${player.lap}/${RACE.totalLaps}`, 26, 22);
    ctx.font = `600 14px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`TIME  ${formatRaceTime(race.raceTime)}`, 26, 60);
    ctx.fillText(`LAST  ${formatRaceTime(player.lastLapTime)}`, 26, 79);
    ctx.fillText(`BEST  ${formatRaceTime(player.bestLapTime)}`, 26, 98);

    // Position, top-centre.
    const flash = race.positionFlashTimer > 0 ? 1 + race.positionFlashTimer * 0.12 : 1;
    ctx.save();
    ctx.translate(VIEW.width / 2, 44);
    ctx.scale(flash, flash);
    ctx.fillStyle = race.positionFlashTimer > 0 ? PALETTE.accent : PALETTE.text;
    ctx.font = `900 42px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 6;
    ctx.fillText(`P${player.position}/6`, 0, 0);
    ctx.restore();
    const leader = race.cars.reduce((best, car) => (car.totalProgress > best.totalProgress ? car : best), race.cars[0]);
    ctx.font = `700 14px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 4;
    if (player.position === 1) {
      ctx.fillText('LEADER', VIEW.width / 2, 76);
    } else {
      const gap = (leader.totalProgress - player.totalProgress) / Math.max(200, Math.abs(player.forwardSpeed));
      ctx.fillText(`+${gap.toFixed(1)}s to ${leader.name}`, VIEW.width / 2, 76);
    }
    ctx.shadowBlur = 0;

    drawMinimap(race);

    // Speed, bottom-right.
    const kmh = Math.round(Math.abs(player.forwardSpeed) * KMH_PER_PIXEL_SECOND);
    panel(VIEW.width - 232, VIEW.height - 118, 218, 104);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `900 46px ${FONT}`;
    ctx.fillText(String(kmh), VIEW.width - 92, VIEW.height - 104);
    ctx.font = `700 15px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('km/h', VIEW.width - 28, VIEW.height - 84);
    const speedFraction = Math.min(1, Math.abs(player.forwardSpeed) / player.model.topSpeed);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    roundedRect(ctx, VIEW.width - 218, VIEW.height - 48, 190, 12, 6);
    ctx.fill();
    ctx.fillStyle = player.driftAmount > 0.12 ? PALETTE.accent : PALETTE.good;
    roundedRect(ctx, VIEW.width - 218, VIEW.height - 48, Math.max(10, 190 * speedFraction), 12, 6);
    ctx.fill();
    ctx.textAlign = 'right';
    ctx.font = `800 13px ${FONT}`;
    if (player.driftAmount > 0.12) {
      ctx.fillStyle = PALETTE.accent;
      ctx.fillText('DRIFT', VIEW.width - 28, VIEW.height - 70);
    } else if (player.slipstream > 0.35) {
      ctx.fillStyle = '#7fd4ff';
      ctx.fillText('SLIPSTREAM', VIEW.width - 28, VIEW.height - 70);
    } else if (player.offRoad) {
      ctx.fillStyle = '#f2994a';
      ctx.fillText('OFF TRACK', VIEW.width - 28, VIEW.height - 70);
    }

    // Controls hint, bottom-left.
    ctx.textAlign = 'left';
    ctx.font = `600 12.5px ${FONT}`;
    ctx.fillStyle = 'rgba(238,241,245,0.82)';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 3;
    ctx.fillText('WASD / Arrows drive · Space drift · R reset', 16, VIEW.height - 38);
    ctx.fillText('Hold mouse: steer + go · Right mouse: brake · P pause · M mute', 16, VIEW.height - 20);
    ctx.shadowBlur = 0;

    if (race.state === 'countdown') drawCountdownLights(race);
    if (race.banner.timer > 0 && race.banner.text) drawBanner(race.banner.text, race.banner.timer);
    if (race.wrongWay && Math.floor(elapsed * 3) % 2 === 0) {
      ctx.fillStyle = PALETTE.danger;
      ctx.font = `900 34px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('WRONG WAY', VIEW.width / 2, 150);
    }
    if (ui.paused) drawPaused();
    if (ui.showResults) drawResults(race, ui);
  }

  function drawCountdownLights(race) {
    const lit = race.countdownTime > 2.4 ? 1 : race.countdownTime > 1.6 ? 2 : 3;
    ctx.save();
    ctx.translate(VIEW.width / 2, 150);
    ctx.fillStyle = PALETTE.panel;
    roundedRect(ctx, -92, -34, 184, 68, 12);
    ctx.fill();
    for (let index = 0; index < 3; index += 1) {
      ctx.beginPath();
      ctx.arc(-52 + index * 52, 0, 19, 0, Math.PI * 2);
      ctx.fillStyle = index < lit ? '#ff3b30' : 'rgba(255,255,255,0.14)';
      ctx.fill();
      if (index < lit) {
        ctx.shadowColor = '#ff3b30';
        ctx.shadowBlur = 16;
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    }
    ctx.restore();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 20px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('GET READY', VIEW.width / 2, 196);
  }

  function drawBanner(text, timer) {
    const scale = timer > 1.9 ? 1 + (timer - 1.9) * 0.6 : 1;
    ctx.save();
    ctx.translate(VIEW.width / 2, 210);
    ctx.scale(scale, scale);
    ctx.font = `900 44px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 8;
    ctx.fillStyle = text === 'GO!' ? PALETTE.good : PALETTE.accent;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8,10,14,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `900 40px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2 - 12);
    ctx.font = `600 16px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Press P to keep racing', VIEW.width / 2, VIEW.height / 2 + 24);
  }

  function drawResults(race, ui) {
    const layout = resultsLayout();
    const results = getResults(race);
    const playerResult = results.find((entry) => entry.car.isPlayer);
    ctx.fillStyle = 'rgba(8,10,14,0.45)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(layout.panel.x, layout.panel.y, layout.panel.w, layout.panel.h);
    ctx.textAlign = 'center';
    ctx.fillStyle = race.player.position === 1 ? PALETTE.accent : PALETTE.text;
    ctx.font = `900 38px ${FONT}`;
    ctx.fillText(race.player.position === 1 ? 'VICTORY!' : `FINISHED P${race.player.position}`, VIEW.width / 2, layout.panel.y + 42);
    ctx.font = `600 15px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(
      `Your time ${formatRaceTime(race.player.finishTime)} · Best lap ${formatRaceTime(race.player.bestLapTime)}`,
      VIEW.width / 2, layout.panel.y + 74,
    );
    ctx.textAlign = 'left';
    results.forEach((entry, index) => {
      const y = layout.panel.y + 112 + index * 52;
      if (entry.car.isPlayer) {
        ctx.fillStyle = 'rgba(255,217,77,0.16)';
        roundedRect(ctx, layout.panel.x + 18, y - 22, layout.panel.w - 36, 44, 8);
        ctx.fill();
      }
      ctx.fillStyle = entry.car.bodyColour;
      ctx.beginPath();
      ctx.arc(layout.panel.x + 48, y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.font = `800 19px ${FONT}`;
      ctx.fillText(`P${entry.car.position}  ${entry.car.name}`, layout.panel.x + 70, y - 8);
      ctx.font = `600 13px ${FONT}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(entry.car.model.name, layout.panel.x + 70, y + 12);
      ctx.textAlign = 'right';
      ctx.fillStyle = PALETTE.text;
      ctx.font = `800 18px ${FONT}`;
      ctx.fillText(entry.gapText, layout.panel.x + layout.panel.w - 30, y - 8);
      ctx.font = `600 12.5px ${FONT}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(`best ${formatRaceTime(entry.car.bestLapTime)}`, layout.panel.x + layout.panel.w - 30, y + 12);
      ctx.textAlign = 'left';
    });
    void playerResult;
    drawButton(layout.again, 'RACE AGAIN', true, ui.pointer);
    drawButton(layout.menu, 'MENU', false, ui.pointer);
  }

  function drawButton(rect, label, primary, pointer) {
    const hovered = pointer && pointer.x >= rect.x && pointer.x <= rect.x + rect.w
      && pointer.y >= rect.y && pointer.y <= rect.y + rect.h;
    ctx.fillStyle = primary ? (hovered ? '#ffe066' : PALETTE.accent) : (hovered ? 'rgba(255,255,255,0.20)' : 'rgba(255,255,255,0.10)');
    roundedRect(ctx, rect.x, rect.y, rect.w, rect.h, 10);
    ctx.fill();
    ctx.strokeStyle = primary ? 'rgba(0,0,0,0.25)' : PALETTE.panelEdge;
    ctx.stroke();
    ctx.fillStyle = primary ? '#171a20' : PALETTE.text;
    ctx.font = `900 19px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1);
  }

  function drawStatDots(x, y, value) {
    for (let index = 0; index < 5; index += 1) {
      ctx.fillStyle = index < value ? PALETTE.accent : 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.arc(x + index * 16, y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawMenu(menu) {
    overviewCamera();
    drawWorld(menu.race, false);
    ctx.fillStyle = 'rgba(8,10,14,0.34)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);

    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = PALETTE.text;
    ctx.font = `900 64px ${FONT}`;
    ctx.fillText('PETAL RUSH GP', VIEW.width / 2, 66);
    ctx.font = `700 19px ${FONT}`;
    ctx.fillStyle = PALETTE.accent;
    const chosenTrack = TRACK_DEFS[menu.selectedTrack] || TRACK_DEFS[0];
    ctx.fillText(`${chosenTrack.name} · 3 laps · 6 racers · ${chosenTrack.tagline}${menu.night ? ' · Night GP' : ''}`, VIEW.width / 2, 108);
    ctx.shadowBlur = 0;
    if (menu.bestLap > 0) {
      ctx.textAlign = 'right';
      ctx.font = `700 15px ${FONT}`;
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(`Best lap ${formatRaceTime(menu.bestLap)}`, VIEW.width - 22, 30);
    }

    const layout = menuLayout();
    // Circuit picker: two loops, different shapes, different winners.
    TRACK_DEFS.forEach((def, index) => {
      const rect = layout.tracks[index];
      const selected = index === menu.selectedTrack;
      panel(rect.x, rect.y, rect.w, rect.h);
      if (selected) {
        ctx.strokeStyle = PALETTE.accent;
        ctx.lineWidth = 3;
        roundedRect(ctx, rect.x, rect.y, rect.w, rect.h, 10);
        ctx.stroke();
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = selected ? PALETTE.accent : PALETTE.text;
      ctx.font = `900 17px ${FONT}`;
      ctx.fillText(def.name.toUpperCase(), rect.x + rect.w / 2, rect.y + rect.h / 2 + 1);
      ctx.textBaseline = 'top';
    });
    // Day or Night GP: same race, headlights after dark.
    ['DAY GP', 'NIGHT GP'].forEach((label, index) => {
      const rect = layout.modes[index];
      const selected = (index === 1) === Boolean(menu.night);
      panel(rect.x, rect.y, rect.w, rect.h);
      if (selected) {
        ctx.strokeStyle = PALETTE.accent;
        ctx.lineWidth = 3;
        roundedRect(ctx, rect.x, rect.y, rect.w, rect.h, 10);
        ctx.stroke();
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = selected ? PALETTE.accent : PALETTE.text;
      ctx.font = `900 15px ${FONT}`;
      ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1);
      ctx.textBaseline = 'top';
    });
    CAR_MODELS.forEach((model, index) => {
      const rect = layout.cards[index];
      const selected = index === menu.selectedModel;
      panel(rect.x, rect.y, rect.w, rect.h);
      if (selected) {
        ctx.strokeStyle = PALETTE.accent;
        ctx.lineWidth = 3;
        roundedRect(ctx, rect.x, rect.y, rect.w, rect.h, 10);
        ctx.stroke();
      }
      const preview = {
        angle: -Math.PI / 2,
        steer: 0.25,
        braking: false,
        isPlayer: selected,
        model,
        bodyColour: model.bodyColour,
        accentColour: model.accentColour,
      };
      ctx.save();
      ctx.translate(rect.x + rect.w / 2, rect.y + 52);
      drawCarShape(ctx, preview, 2.1, Boolean(menu.night));
      ctx.restore();
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.text;
      ctx.font = `900 23px ${FONT}`;
      ctx.fillText(model.name.toUpperCase(), rect.x + rect.w / 2, rect.y + 100);
      ctx.font = `600 13px ${FONT}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(model.tagline, rect.x + rect.w / 2, rect.y + 120);
      ctx.textAlign = 'left';
      ctx.font = `700 11px ${FONT}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText('SPEED', rect.x + 18, rect.y + 138);
      ctx.fillText('LAUNCH', rect.x + 18, rect.y + 154);
      ctx.fillText('GRIP', rect.x + 18, rect.y + 170);
      drawStatDots(rect.x + 92, rect.y + 135, model.stats.speed);
      drawStatDots(rect.x + 92, rect.y + 151, model.stats.launch);
      drawStatDots(rect.x + 92, rect.y + 167, model.stats.grip);
      if (selected) {
        ctx.textAlign = 'right';
        ctx.fillStyle = PALETTE.accent;
        ctx.font = `900 12px ${FONT}`;
        ctx.fillText('SELECTED', rect.x + rect.w - 14, rect.y + 22);
      }
    });

    drawButton(layout.start, 'START RACE', true, menu.pointer);
    ctx.textAlign = 'center';
    ctx.font = `600 14px ${FONT}`;
    ctx.fillStyle = 'rgba(238,241,245,0.9)';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 3;
    ctx.fillText('Pick a circuit, day or night, and a car — or press 1 / 2 / 3, ← / →, N and Enter', VIEW.width / 2, 686);
    ctx.fillText('WASD / Arrows drive · Space drift · Mouse hold steers · R reset', VIEW.width / 2, 706);
    ctx.shadowBlur = 0;
  }

  function drawRace(race, ui) {
    drawWorld(race, camera.zoom > 0.55);
    drawHud(race, ui);
  }

  return {
    prepareTrack,
    updateCamera,
    overviewCamera,
    worldToScreen,
    stepEffects,
    drawMenu,
    drawRace,
    getCamera: () => camera,
  };
}
