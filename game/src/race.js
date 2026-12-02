// Race control: the grid, the countdown, lap counting, positions and the
// finish. Physics lives in cars.js and rival thinking in ai.js; this file
// only decides what stage the race is in and who is winning.

import { CAR_MODELS, PHYSICS, PLAYER_NUMBER, RACE, RIVAL_DRIVERS } from './config.js';
import { driveAiCar } from './ai.js';
import { collideCars, createCar, placeCarAtDistance, stepCar } from './cars.js';
import { seededRandom } from './track.js';

/** Grid slots behind the start line, two cars per row. */
const GRID_SLOTS = [
  { distance: -34, lateral: -21 },
  { distance: -34, lateral: 21 },
  { distance: -102, lateral: -21 },
  { distance: -102, lateral: 21 },
  { distance: -170, lateral: -21 },
  { distance: -170, lateral: 21 },
];

/** Grid order by slot: the player starts fourth and has work to do. */
const GRID_ORDER = ['Mara', 'Kaito', 'Juno', 'PLAYER', 'Petra', 'Rocco'];

export function formatRaceTime(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '--:--.--';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  const whole = Math.floor(rest);
  const hundredths = Math.floor((rest - whole) * 100);
  return `${minutes}:${String(whole).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

export function createRace(track, playerModelIndex, seed = 7) {
  const random = seededRandom(seed);
  const playerModel = CAR_MODELS[playerModelIndex];
  const player = createCar({
    name: 'YOU',
    isPlayer: true,
    model: playerModel,
    bodyColour: playerModel.bodyColour,
    accentColour: playerModel.accentColour,
    skill: 1.02,
    aggression: 0.7,
    number: PLAYER_NUMBER,
  });
  player.rng = seededRandom(seed * 31 + 3);
  const rivals = RIVAL_DRIVERS.map((driver, index) => {
    const car = createCar({
      name: driver.name,
      isPlayer: false,
      model: CAR_MODELS[driver.model],
      bodyColour: driver.bodyColour,
      accentColour: driver.accentColour,
      skill: driver.skill,
      aggression: driver.aggression,
      number: driver.number,
    });
    car.laneOffset = Math.round((random() * 2 - 1) * 13);
    car.rng = seededRandom(seed * 31 + index * 7 + 11);
    return car;
  });
  const cars = [player, ...rivals];
  const byName = new Map(cars.map((car) => [car.name, car]));
  GRID_ORDER.forEach((name, slot) => {
    const car = name === 'PLAYER' ? player : byName.get(name);
    const grid = GRID_SLOTS[slot];
    placeCarAtDistance(car, track, grid.distance, grid.lateral);
    car.totalProgress = grid.distance;
    car.lap = 1;
    car.lapStartTime = 0;
  });

  return {
    track,
    cars,
    player,
    state: 'countdown',
    countdownTime: RACE.countdownSeconds,
    lastCountdownSecond: Math.ceil(RACE.countdownSeconds),
    raceTime: 0,
    events: [],
    banner: { text: '', timer: 0 },
    wrongWay: false,
    autopilotPlayer: false,
    playerFinishTime: 0,
    finalLapAnnounced: false,
    lastPlayerPosition: 4,
    positionFlashTimer: 0,
  };
}

function updateProgress(race, car) {
  const length = race.track.length;
  let delta = car.trackDistance - car.prevTrackDistance;
  if (delta > length / 2) delta -= length;
  if (delta < -length / 2) delta += length;
  car.prevTrackDistance = car.trackDistance;
  car.totalProgress += delta;

  const lapsDone = Math.floor(car.totalProgress / length);
  if (lapsDone >= car.lap && !car.finished) {
    const lapTime = race.raceTime - car.lapStartTime;
    if (lapTime > 5) {
      car.lastLapTime = lapTime;
      if (car.bestLapTime === 0 || lapTime < car.bestLapTime) car.bestLapTime = lapTime;
    }
    car.lapStartTime = race.raceTime;
    car.lap = lapsDone + 1;
    if (car.isPlayer && car.lap === RACE.totalLaps && !race.finalLapAnnounced) {
      race.finalLapAnnounced = true;
      race.banner = { text: 'FINAL LAP', timer: 2.2 };
      race.events.push('finalLap');
    } else if (car.isPlayer && car.lap <= RACE.totalLaps) {
      race.banner = { text: `LAP ${car.lap}`, timer: 1.4 };
      race.events.push('lap');
    }
  }
  car.lap = Math.max(1, Math.min(RACE.totalLaps, Math.floor(car.totalProgress / length) + 1));

  if (!car.finished && car.totalProgress >= RACE.totalLaps * length) {
    car.finished = true;
    car.finishTime = race.raceTime;
    if (car.isPlayer) {
      race.state = 'finished';
      race.playerFinishTime = race.raceTime;
      race.events.push('finish');
    }
  }
}

/**
 * Slipstream: a car tucked close behind another on the same line gains top
 * speed until it pulls out. Strength ramps so the boost feels earned.
 */
function updateSlipstream(race, dt) {
  for (const car of race.cars) {
    let tucked = false;
    if (car.onRoad && !car.finished && car.forwardSpeed > 220) {
      for (const other of race.cars) {
        if (other === car || other.finished) continue;
        const gap = other.totalProgress - car.totalProgress;
        if (gap > 12 && gap < PHYSICS.slipstreamGap
          && Math.abs(other.lateral - car.lateral) < PHYSICS.slipstreamLateral) {
          tucked = true;
          break;
        }
      }
    }
    const target = tucked ? 1 : 0;
    const step = PHYSICS.slipstreamRamp * dt;
    car.slipstream += Math.max(-step, Math.min(step, target - car.slipstream));
  }
}

function updatePositions(race) {
  const ordered = [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  ordered.forEach((car, index) => {
    car.position = index + 1;
  });
  if (race.player.position !== race.lastPlayerPosition) {
    race.lastPlayerPosition = race.player.position;
    race.positionFlashTimer = 0.9;
  }
  return ordered;
}

/** Standings with display gaps: finish time for finishers, seconds behind otherwise. */
export function getResults(race) {
  const ordered = updatePositions(race);
  const leader = ordered[0];
  return ordered.map((car) => {
    let gapText;
    if (car.finished) {
      gapText = car.position === 1 ? formatRaceTime(car.finishTime) : `+${(car.finishTime - leader.finishTime).toFixed(2)}`;
    } else {
      const gapSeconds = (leader.totalProgress - car.totalProgress) / Math.max(190, Math.abs(car.forwardSpeed));
      gapText = `+${gapSeconds.toFixed(1)}s`;
    }
    return { car, gapText };
  });
}

function estimateUnfinished(race) {
  const length = race.track.length;
  for (const car of race.cars) {
    if (car.finished) continue;
    const remaining = RACE.totalLaps * length - car.totalProgress;
    car.finishTime = race.raceTime + remaining / (car.model.topSpeed * 0.6);
    car.finished = true;
    car.estimated = true;
  }
}

/**
 * Advance the race one fixed step. playerInput is ignored while the
 * countdown runs and replaced by the AI driver in staged screenshots.
 */
export function stepRace(race, dt, playerInput) {
  race.banner.timer = Math.max(0, race.banner.timer - dt);
  race.positionFlashTimer = Math.max(0, race.positionFlashTimer - dt);

  if (race.state === 'countdown') {
    race.countdownTime -= dt;
    const second = Math.ceil(race.countdownTime);
    if (second < race.lastCountdownSecond && second >= 1) {
      race.lastCountdownSecond = second;
      race.events.push('countdownBeep');
    }
    if (race.countdownTime <= 0) {
      race.state = 'racing';
      race.raceTime = 0;
      race.banner = { text: 'GO!', timer: 1.1 };
      race.events.push('go');
      for (const car of race.cars) car.lapStartTime = 0;
    }
    return race;
  }

  race.raceTime += dt;
  for (const car of race.cars) car.raceTime = race.raceTime;
  updateSlipstream(race, dt);

  for (const car of race.cars) {
    if (car.isPlayer && !race.autopilotPlayer) {
      car.input = playerInput;
    } else {
      driveAiCar(car, race.track, race.cars, race.player, dt);
    }
    stepCar(car, dt, race.track);
    updateProgress(race, car);
  }
  if (collideCars(race.cars)) race.events.push('contact');
  updatePositions(race);

  const headingError = Math.abs(Math.atan2(
    Math.sin(race.player.angle - race.player.trackTangent),
    Math.cos(race.player.angle - race.player.trackTangent),
  ));
  race.wrongWay = headingError > 2.25 && Math.abs(race.player.forwardSpeed) > 55 && !race.player.finished;

  if (race.state === 'finished') {
    const allFinished = race.cars.every((car) => car.finished);
    if (allFinished || race.raceTime > race.playerFinishTime + 22) {
      estimateUnfinished(race);
      updatePositions(race);
    }
  }
  return race;
}
