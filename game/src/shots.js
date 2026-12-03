// Staged screenshots behind ?shot=cover|drift|battle|night|finish. Each scene
// plays the real race forward with the AI driver steering the player's car,
// so every frame is a moment a short race genuinely reaches. A first pass
// finds the best step for the scene; a second identical pass stops there,
// which keeps the frames deterministic for a given seed.

import { STEP } from './config.js';
import { createRace, stepRace } from './race.js';

const IDLE_INPUT = { steer: 0, throttle: 0, brake: 0, handbrake: false };
const MAX_STEPS = 60 * 260;

function freshRace(track) {
  const race = createRace(track, 0, 7);
  race.autopilotPlayer = true;
  return race;
}

function hairpinDistance(track) {
  let best = 0;
  let sharpest = 0;
  for (const sample of track.samples) {
    if (Math.abs(sample.kappa) > sharpest) {
      sharpest = Math.abs(sample.kappa);
      best = sample.dist;
    }
  }
  return best;
}

function driftScore(race, hairpin) {
  const player = race.player;
  if (race.raceTime < 12) return -1;
  const nearHairpin = Math.abs(player.trackDistance - hairpin) < 240 ? 1.2 : 0;
  return player.driftAmount * 2.4 + nearHairpin + Math.abs(player.forwardSpeed) / 700;
}

function battleScore(race) {
  const player = race.player;
  if (race.raceTime < 30) return -1;
  let closeRivals = 0;
  let sideBySide = 0;
  for (const car of race.cars) {
    if (car.isPlayer) continue;
    const dx = car.x - player.x;
    const dy = car.y - player.y;
    if (dx * dx + dy * dy < 330 * 330) closeRivals += 1;
    // Wheel-to-wheel: level on progress, a car width apart sideways.
    const progressGap = Math.abs(car.totalProgress - player.totalProgress);
    const lateralGap = Math.abs(car.lateral - player.lateral);
    if (progressGap < 75 && lateralGap > 15 && lateralGap < 48) sideBySide += 1;
  }
  const onStartStraight = player.trackDistance < 420 || player.trackDistance > race.track.length - 260;
  return closeRivals * 1.6
    + sideBySide * 2.3
    + player.slipstream * 1.5
    + (player.lap === 3 ? 1.4 : 0)
    + Math.abs(player.forwardSpeed) / 650
    + (onStartStraight ? 0 : 0.5);
}

function findBestStep(track, scoreFn) {
  const race = freshRace(track);
  let bestStep = 60 * 30;
  let bestScore = -Infinity;
  for (let step = 0; step < MAX_STEPS; step += 1) {
    stepRace(race, STEP, IDLE_INPUT);
    race.events.length = 0;
    if (race.state !== 'racing') continue;
    const score = scoreFn(race);
    if (score > bestScore) {
      bestScore = score;
      bestStep = step;
    }
    if (race.player.finished) break;
  }
  return bestStep;
}

function runToStep(track, targetStep, onStep) {
  const race = freshRace(track);
  for (let step = 0; step <= targetStep; step += 1) {
    stepRace(race, STEP, IDLE_INPUT);
    race.events.length = 0;
    if (onStep) onStep(race, STEP);
  }
  return race;
}

/**
 * Stage one named scene. onStep runs after every simulated step so the
 * renderer can lay skid marks and smoke along the way.
 */
export function stageShot(name, track, onStep) {
  if (name === 'drift') {
    const hairpin = hairpinDistance(track);
    const step = findBestStep(track, (race) => driftScore(race, hairpin));
    return { race: runToStep(track, step, onStep), cameraMode: 'follow', showResults: false };
  }
  if (name === 'battle' || name === 'night') {
    // The night frame reuses the battle moment: a close pack throws the
    // most headlight cones into one picture.
    const step = findBestStep(track, battleScore);
    return { race: runToStep(track, step, onStep), cameraMode: 'follow', showResults: false };
  }
  if (name === 'finish') {
    const race = freshRace(track);
    for (let step = 0; step < MAX_STEPS; step += 1) {
      stepRace(race, STEP, IDLE_INPUT);
      race.events.length = 0;
      if (onStep) onStep(race, STEP);
      if (race.player.finished && race.raceTime > race.playerFinishTime + 1.6) break;
    }
    return { race, cameraMode: 'follow', showResults: true };
  }
  // Cover: the whole circuit at the moment the final lap begins, banner
  // up, so the frame carries both the track shape and the race stakes.
  const race = freshRace(track);
  for (let step = 0; step < MAX_STEPS; step += 1) {
    stepRace(race, STEP, IDLE_INPUT);
    race.events.length = 0;
    if (onStep) onStep(race, STEP);
    if (race.banner.text === 'FINAL LAP' && race.banner.timer > 1.3) break;
    if (race.raceTime >= 44) break;
  }
  return { race, cameraMode: 'overview', showResults: false };
}
