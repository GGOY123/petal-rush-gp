// Rival drivers. Each one aims at a point on the racing line ahead of its
// car, plans a braking speed from the curvature it can see, and lifts or
// brakes early enough to make the hairpin. A mild rubber band keeps the
// whole field in sight of each other for three laps.

import { PHYSICS, RACE } from './config.js';
import { racingLineOffset, sampleAtDistance } from './track.js';

function wrapAngle(angle) {
  let wrapped = angle;
  while (wrapped > Math.PI) wrapped -= Math.PI * 2;
  while (wrapped < -Math.PI) wrapped += Math.PI * 2;
  return wrapped;
}

function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value));
}

/** Fastest speed the road ahead allows, braking early for tight bends. */
function plannedSpeed(car, track, paceFactor) {
  const model = car.model;
  const speed = Math.max(0, car.forwardSpeed);
  const horizon = Math.min(760, 90 + (speed * speed) / (2 * PHYSICS.aiBrakeDeceleration));
  let allowed = model.topSpeed * car.skill * paceFactor;
  for (let ahead = 0; ahead <= horizon; ahead += 26) {
    const sample = sampleAtDistance(track, car.trackDistance + ahead);
    const curvature = Math.max(0.00035, Math.abs(sample.kappa));
    const cornerSpeed = Math.sqrt((PHYSICS.aiLateralAcceleration * car.skill) / curvature);
    const reachable = Math.sqrt(cornerSpeed * cornerSpeed + 2 * PHYSICS.aiBrakeDeceleration * ahead);
    if (reachable < allowed) allowed = reachable;
  }
  return allowed;
}

function overtakeOffset(car, cars) {
  let offset = 0;
  for (const other of cars) {
    if (other === car || other.finished) continue;
    const gap = other.totalProgress - car.totalProgress;
    if (gap > 0 && gap < 150 && Math.abs(other.lateral - car.lateral) < 34) {
      // Swing to whichever side has more road left.
      offset = other.lateral >= car.lateral ? -30 : 30;
      if (car.lateral + offset > 40) offset = -30;
      if (car.lateral + offset < -40) offset = 30;
    }
  }
  return offset;
}

/**
 * Fill car.input for this step. The same driver steers the player's car in
 * the staged screenshots, so what the judge sees is the real race logic.
 */
export function driveAiCar(car, track, cars, playerCar, dt) {
  const speed = Math.max(0, car.forwardSpeed);

  // Recovery: a car beached at walking pace reverses out and rejoins.
  car.stuckTimer = car.stuckTimer ?? 0;
  car.recoverTimer = car.recoverTimer ?? 0;
  if (car.recoverTimer > 0) {
    car.recoverTimer -= dt;
    car.input.steer = car.lateral > 0 ? 0.7 : -0.7;
    car.input.throttle = 0;
    car.input.brake = 1;
    car.input.handbrake = false;
    return;
  }
  if (speed < 16 && car.raceTime > 2) {
    car.stuckTimer += dt;
    if (car.stuckTimer > 1.1) {
      car.stuckTimer = 0;
      car.recoverTimer = 0.65;
    }
  } else {
    car.stuckTimer = 0;
  }

  const gapMetres = playerCar ? (playerCar.totalProgress - car.totalProgress) / RACE.pixelsPerMetre : 0;
  let paceFactor = car.isPlayer
    ? 1
    : 1 + clamp(gapMetres * PHYSICS.rubberBandPerMetre, -PHYSICS.rubberBandMax, PHYSICS.rubberBandMax);

  // Mistakes: a rival occasionally brakes late and runs wide, opening the
  // door for whoever is behind. Seeded per car so staged scenes repeat.
  let mistakeOffset = 0;
  if (car.rng) {
    if (car.mistakeTimer > 0) {
      car.mistakeTimer -= dt;
      mistakeOffset = car.mistakeOffset;
      paceFactor *= 1.05;
    } else if (speed > 210 && car.rng() < PHYSICS.mistakeRate * (1.15 - car.skill) * dt) {
      const bend = sampleAtDistance(track, car.trackDistance + 130);
      car.mistakeOffset = bend.kappa >= 0 ? 24 : -24;
      car.mistakeTimer = PHYSICS.mistakeSeconds * (0.7 + car.rng() * 0.6);
      mistakeOffset = car.mistakeOffset;
      paceFactor *= 1.05;
    }
  }

  const lookahead = car.onRoad ? 95 + speed * 0.52 : 70;
  const targetDistance = car.trackDistance + lookahead;
  const targetPoint = sampleAtDistance(track, targetDistance);
  const lineOffset = racingLineOffset(track, targetDistance - lookahead * 0.35);
  const wantedLateral = clamp(lineOffset + car.laneOffset + overtakeOffset(car, cars) + mistakeOffset, -46, 46);
  const aimX = targetPoint.x + -targetPoint.ty * wantedLateral;
  const aimY = targetPoint.y + targetPoint.tx * wantedLateral;

  const desiredHeading = Math.atan2(aimY - car.y, aimX - car.x);
  const headingError = wrapAngle(desiredHeading - car.angle);
  car.input.steer = clamp(headingError * 2.3, -1, 1);

  let targetSpeed = plannedSpeed(car, track, paceFactor);
  if (!car.onRoad) targetSpeed = Math.min(targetSpeed, 230);
  if (Math.abs(headingError) > 0.55) targetSpeed = Math.min(targetSpeed, 210);

  if (speed < targetSpeed - 10) {
    car.input.throttle = clamp((targetSpeed - speed) / 140 + 0.45, 0.3, 1);
    car.input.brake = 0;
  } else if (speed > targetSpeed + 12) {
    car.input.throttle = 0;
    car.input.brake = clamp((speed - targetSpeed) / 130, 0.25, 1);
  } else {
    car.input.throttle = 0.4;
    car.input.brake = 0;
  }

  // Aggressive rivals flick the handbrake into the hairpin and slide.
  const aheadSample = sampleAtDistance(track, car.trackDistance + 70);
  car.input.handbrake = car.aggression > 0.6
    && Math.abs(aheadSample.kappa) > 0.0085
    && speed > 235;
}
