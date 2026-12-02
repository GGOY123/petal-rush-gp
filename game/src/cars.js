// Car physics: an arcade model with a real drift state. Velocity is split
// into forward and lateral parts each step; grip bleeds the lateral part
// away, and the handbrake nearly switches that grip off, which is what
// makes a slide readable on screen.

import { CAR_BODY, PHYSICS, WORLD } from './config.js';
import { locateCar, sampleAtDistance } from './track.js';

export function createCar({ name, isPlayer, model, bodyColour, accentColour, skill = 1, aggression = 0.5, number = 0 }) {
  return {
    name,
    isPlayer,
    model,
    bodyColour,
    accentColour,
    skill,
    aggression,
    number,
    /** 0..1 slipstream strength, set by race control each step. */
    slipstream: 0,
    /** Seconds left of a rival's wide-run mistake; AI only. */
    mistakeTimer: 0,
    mistakeOffset: 0,
    /** Per-car seeded random source so staged scenes stay deterministic. */
    rng: null,
    x: 0,
    y: 0,
    angle: 0,
    vx: 0,
    vy: 0,
    steer: 0,
    forwardSpeed: 0,
    lateralSpeed: 0,
    driftAmount: 0,
    braking: false,
    offRoad: false,
    scrapeTimer: 0,
    sampleIndex: 0,
    trackDistance: 0,
    prevTrackDistance: 0,
    lateral: 0,
    onRoad: true,
    trackTangent: 0,
    totalProgress: 0,
    lap: 1,
    lapStartTime: 0,
    lastLapTime: 0,
    bestLapTime: 0,
    finished: false,
    finishTime: 0,
    position: 1,
    laneOffset: 0,
    input: { steer: 0, throttle: 0, brake: 0, handbrake: false },
  };
}

/** Put a car on the grid or back on the road after a reset. */
export function placeCarAtDistance(car, track, distance, lateralOffset) {
  const point = sampleAtDistance(track, distance);
  car.x = point.x + -point.ty * lateralOffset;
  car.y = point.y + point.tx * lateralOffset;
  car.angle = Math.atan2(point.ty, point.tx);
  car.vx = 0;
  car.vy = 0;
  car.steer = 0;
  car.forwardSpeed = 0;
  car.lateralSpeed = 0;
  car.sampleIndex = point.index;
  locateCar(track, car);
  car.prevTrackDistance = car.trackDistance;
  return car;
}

function angleWrap(angle) {
  let wrapped = angle;
  while (wrapped > Math.PI) wrapped -= Math.PI * 2;
  while (wrapped < -Math.PI) wrapped += Math.PI * 2;
  return wrapped;
}

/**
 * Advance one car by dt. Input is steer -1..1, throttle 0..1, brake 0..1
 * and a handbrake flag. Track location is refreshed first so grip and drag
 * match the surface under the car this step.
 */
export function stepCar(car, dt, track) {
  locateCar(track, car);
  const input = car.input;
  const model = car.model;

  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  const rightX = -forwardY;
  const rightY = forwardX;
  let forwardSpeed = car.vx * forwardX + car.vy * forwardY;
  let lateralSpeed = car.vx * rightX + car.vy * rightY;

  // Steering eases toward the driver's ask; the handbrake sharpens the turn.
  // The heading itself turns after the velocity update below: velocity stays
  // in the world frame while the nose rotates, and that gap between where
  // the car points and where it travels is the drift.
  const steerTarget = Math.max(-1, Math.min(1, input.steer));
  const steerEase = Math.min(1, dt * 9);
  car.steer += (steerTarget - car.steer) * steerEase;
  const speedFactor = Math.max(-1, Math.min(1, forwardSpeed / 130));
  const topSpeedFade = 1 - 0.22 * Math.min(1, Math.abs(forwardSpeed) / model.topSpeed);
  const turnBoost = input.handbrake && Math.abs(forwardSpeed) > 120 ? PHYSICS.handbrakeTurnBoost : 1;
  const turnRate = car.steer * model.steerRate * speedFactor * topSpeedFade * turnBoost;

  // Engine, brake and drag act on forward speed only. A slipstream raises
  // the effective top speed, which is what makes a slingshot pass work.
  const effectiveTopSpeed = model.topSpeed * (1 + PHYSICS.slipstreamBoost * car.slipstream);
  car.braking = input.brake > 0.05 && forwardSpeed > 4;
  if (input.throttle > 0) {
    const headroom = Math.max(0, 1 - forwardSpeed / effectiveTopSpeed);
    forwardSpeed += model.acceleration * input.throttle * (0.35 + 0.65 * headroom) * dt;
  }
  if (input.brake > 0) {
    if (forwardSpeed > 6) {
      forwardSpeed -= PHYSICS.brakeDeceleration * input.brake * dt;
    } else {
      forwardSpeed = Math.max(-PHYSICS.reverseTopSpeed, forwardSpeed - model.acceleration * 0.55 * input.brake * dt);
    }
  }
  const drag = PHYSICS.rollingDrag + (car.onRoad ? 0 : PHYSICS.grassDrag);
  forwardSpeed -= forwardSpeed * drag * dt;
  if (input.handbrake) forwardSpeed -= forwardSpeed * 0.55 * dt;
  forwardSpeed = Math.max(-PHYSICS.reverseTopSpeed, Math.min(effectiveTopSpeed * 1.04, forwardSpeed));

  // Grip: the surface and handbrake decide how fast sideways motion dies.
  // A sliding tire also scrubs forward speed, so a long drift costs pace.
  let grip = model.grip;
  if (!car.onRoad) grip *= PHYSICS.grassGripFactor;
  if (input.handbrake) grip *= PHYSICS.handbrakeGripFactor;
  lateralSpeed *= Math.exp(-grip * dt);
  forwardSpeed -= Math.abs(lateralSpeed) * 0.30 * dt;

  // Rebuild velocity on the heading the car had when the step began, then
  // turn the nose. Next step's split sees the new lateral component.
  car.vx = forwardX * forwardSpeed + rightX * lateralSpeed;
  car.vy = forwardY * forwardSpeed + rightY * lateralSpeed;
  car.angle = angleWrap(car.angle + turnRate * dt);
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  car.forwardSpeed = forwardSpeed;
  car.lateralSpeed = lateralSpeed;
  car.driftAmount = Math.abs(lateralSpeed) > PHYSICS.driftSmokeThreshold && Math.abs(forwardSpeed) > 140
    ? Math.min(1, (Math.abs(lateralSpeed) - 40) / 180)
    : 0;
  car.offRoad = !car.onRoad;
  car.scrapeTimer = Math.max(0, car.scrapeTimer - dt);

  hitBarriers(car, track);
  keepInWorld(car);
  return car;
}

function hitBarriers(car, track) {
  for (const barrier of track.barriers) {
    const dx = car.x - barrier.x;
    const dy = car.y - barrier.y;
    const reach = barrier.radius + CAR_BODY.collisionRadius;
    const distanceSq = dx * dx + dy * dy;
    if (distanceSq >= reach * reach || distanceSq === 0) continue;
    const distance = Math.sqrt(distanceSq);
    const nx = dx / distance;
    const ny = dy / distance;
    car.x = barrier.x + nx * reach;
    car.y = barrier.y + ny * reach;
    const intoWall = car.vx * nx + car.vy * ny;
    if (intoWall < 0) {
      car.vx -= intoWall * nx * 1.35;
      car.vy -= intoWall * ny * 1.35;
      car.vx *= 0.72;
      car.vy *= 0.72;
      car.scrapeTimer = 0.25;
    }
  }
}

function keepInWorld(car) {
  const margin = 36;
  if (car.x < margin) { car.x = margin; car.vx = Math.abs(car.vx) * 0.4; car.scrapeTimer = 0.2; }
  if (car.x > WORLD.width - margin) { car.x = WORLD.width - margin; car.vx = -Math.abs(car.vx) * 0.4; car.scrapeTimer = 0.2; }
  if (car.y < margin) { car.y = margin; car.vy = Math.abs(car.vy) * 0.4; car.scrapeTimer = 0.2; }
  if (car.y > WORLD.height - margin) { car.y = WORLD.height - margin; car.vy = -Math.abs(car.vy) * 0.4; car.scrapeTimer = 0.2; }
}

/** Soft car-to-car contact: push apart, trade a little speed, mark the scrape. */
export function collideCars(cars) {
  let anyHit = false;
  for (let a = 0; a < cars.length; a += 1) {
    for (let b = a + 1; b < cars.length; b += 1) {
      const first = cars[a];
      const second = cars[b];
      const dx = second.x - first.x;
      const dy = second.y - first.y;
      const reach = CAR_BODY.collisionRadius * 2;
      const distanceSq = dx * dx + dy * dy;
      if (distanceSq >= reach * reach || distanceSq === 0) continue;
      const distance = Math.sqrt(distanceSq);
      const nx = dx / distance;
      const ny = dy / distance;
      const overlap = (reach - distance) / 2;
      first.x -= nx * overlap;
      first.y -= ny * overlap;
      second.x += nx * overlap;
      second.y += ny * overlap;
      const closing = (first.vx - second.vx) * nx + (first.vy - second.vy) * ny;
      if (closing > 0) {
        const impulse = closing * 0.55;
        first.vx -= impulse * nx;
        first.vy -= impulse * ny;
        second.vx += impulse * nx;
        second.vy += impulse * ny;
        first.scrapeTimer = Math.max(first.scrapeTimer, 0.2);
        second.scrapeTimer = Math.max(second.scrapeTimer, 0.2);
        anyHit = true;
      }
    }
  }
  return anyHit;
}
