// Petal Rush GP boot and game loop. Screens: a car-select menu over the
// circuit, then the race itself. The simulation always steps at a fixed
// 60 Hz; rendering and sound read the state it leaves behind.

import { STEP, VIEW } from './config.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createRace, stepRace } from './race.js';
import { placeCarAtDistance } from './cars.js';
import { createRenderer, menuLayout, resultsLayout } from './render.js';
import { stageShot } from './shots.js';
import { createTrack } from './track.js';

const canvas = document.getElementById('game');
const statusLine = document.getElementById('status');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

function fitCanvasToWindow() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
}
window.addEventListener('resize', fitCanvasToWindow);
fitCanvasToWindow();

let selectedTrack = 0;
let nightMode = false;
let track = createTrack(selectedTrack);
const renderer = createRenderer(canvas);
renderer.prepareTrack(track, nightMode);
const input = createInput(canvas);
const audio = createAudio();

let selectedModel = 0;
let screen = 'menu';
let menuRace = createRace(track, selectedModel, 7);
let race = null;
let paused = false;
let resultsTimer = 0;
let showResults = false;
let lastThudAt = 0;
let bestLap = loadBestLap(track.id);

function loadBestLap(trackId) {
  try {
    const stored = Number(window.localStorage.getItem(`petal-rush.best-lap.${trackId}`));
    return Number.isFinite(stored) && stored > 0 ? stored : 0;
  } catch {
    return 0;
  }
}

function saveBestLap(trackId, value) {
  try {
    window.localStorage.setItem(`petal-rush.best-lap.${trackId}`, String(value));
  } catch {
    // Storage is a nicety; the race never depends on it.
  }
}

function announce(text) {
  if (statusLine) statusLine.textContent = text;
}

function startRace() {
  const seed = (Date.now() % 90000) + 1;
  race = createRace(track, selectedModel, seed);
  renderer.prepareTrack(track, nightMode);
  screen = 'race';
  paused = false;
  resultsTimer = 0;
  showResults = false;
  input.clearPressed();
  announce(`Race starting. Three laps of ${track.name}.`);
}

function goToMenu() {
  screen = 'menu';
  menuRace = createRace(track, selectedModel, 7);
  renderer.prepareTrack(track, nightMode);
  audio.setEngine(0, 0, 0, false);
  announce('Petal Rush GP menu. Choose a car and start the race.');
}

function selectModel(index) {
  if (index === selectedModel) return;
  selectedModel = index;
  menuRace = createRace(track, selectedModel, 7);
  audio.click();
}

function selectTrack(index) {
  if (index === selectedTrack) return;
  selectedTrack = index;
  track = createTrack(selectedTrack);
  menuRace = createRace(track, selectedModel, 7);
  renderer.prepareTrack(track, nightMode);
  bestLap = loadBestLap(track.id);
  audio.click();
  announce(`${track.name} selected.`);
}

function selectMode(night) {
  if (night === nightMode) return;
  nightMode = night;
  renderer.prepareTrack(track, nightMode);
  audio.click();
  announce(nightMode ? 'Night GP. Headlights on.' : 'Day GP.');
}

function pointInRect(point, rect) {
  return point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h;
}

function handleClicks() {
  const clicks = input.takeClicks();
  if (clicks.length === 0) return;
  audio.resume();
  for (const click of clicks) {
    if (screen === 'menu') {
      const layout = menuLayout();
      layout.tracks.forEach((rect, index) => {
        if (pointInRect(click, rect)) selectTrack(index);
      });
      layout.modes.forEach((rect, index) => {
        if (pointInRect(click, rect)) selectMode(index === 1);
      });
      layout.cards.forEach((rect, index) => {
        if (pointInRect(click, rect)) selectModel(index);
      });
      if (pointInRect(click, layout.start)) startRace();
    } else if (screen === 'race' && showResults) {
      const layout = resultsLayout();
      if (pointInRect(click, layout.again)) startRace();
      else if (pointInRect(click, layout.menu)) goToMenu();
    }
  }
}

function handleKeys() {
  if (input.wasPressed('KeyM')) {
    const muted = audio.setMuted(!audio.isMuted());
    announce(muted ? 'Sound off.' : 'Sound on.');
  }
  if (screen === 'menu') {
    if (input.wasPressed('Digit1')) selectModel(0);
    if (input.wasPressed('Digit2')) selectModel(1);
    if (input.wasPressed('Digit3')) selectModel(2);
    if (input.wasPressed('ArrowLeft')) selectTrack(0);
    if (input.wasPressed('ArrowRight')) selectTrack(1);
    if (input.wasPressed('KeyN')) selectMode(!nightMode);
    if (input.wasPressed('Enter') || input.wasPressed('Space')) {
      audio.resume();
      startRace();
    }
    return;
  }
  if (input.wasPressed('KeyP')) paused = !paused;
  if (input.wasPressed('Escape')) goToMenu();
  if (input.wasPressed('KeyR') && race && race.state === 'racing') {
    placeCarAtDistance(race.player, track, race.player.trackDistance, 0);
    announce('Back on the road.');
  }
  if (showResults && input.wasPressed('Enter')) startRace();
}

function drainRaceEvents(now) {
  for (const event of race.events) {
    if (event === 'countdownBeep') audio.countdownBeep();
    else if (event === 'go') {
      audio.goBeep();
      announce('Go! Lap one of three.');
    } else if (event === 'lap') {
      audio.lapChime();
      announce(`Lap ${race.player.lap} of 3. Position ${race.player.position}.`);
    } else if (event === 'finalLap') {
      audio.lapChime();
      announce('Final lap.');
    } else if (event === 'finish') {
      audio.finishJingle(race.player.position === 1);
      announce(`Finished in position ${race.player.position}.`);
      if (race.player.bestLapTime > 0 && (bestLap === 0 || race.player.bestLapTime < bestLap)) {
        bestLap = race.player.bestLapTime;
        saveBestLap(track.id, bestLap);
      }
    } else if (event === 'contact' && race.player.scrapeTimer > 0 && now - lastThudAt > 0.25) {
      lastThudAt = now;
      audio.contactThud();
    }
  }
  race.events.length = 0;
}

function stepGame(dt, now) {
  if (screen !== 'race' || !race || paused) return;
  const carScreen = renderer.worldToScreen(race.player.x, race.player.y);
  const driveInput = input.readDriveInput(carScreen);
  stepRace(race, dt, driveInput);
  renderer.stepEffects(race, dt);
  renderer.updateCamera(race, 'follow', dt);
  drainRaceEvents(now);

  const player = race.player;
  if (race.state === 'countdown') {
    audio.setEngine(driveInput.throttle * 0.45, driveInput.throttle, 0, true);
  } else {
    const rpm = Math.min(1, Math.abs(player.forwardSpeed) / player.model.topSpeed);
    audio.setEngine(rpm, driveInput.throttle, player.driftAmount, true);
  }

  if (race.state === 'finished') {
    resultsTimer += dt;
    showResults = resultsTimer > 1.4;
  }
}

function draw() {
  if (screen === 'menu') {
    renderer.drawMenu({
      race: menuRace,
      selectedModel,
      selectedTrack,
      night: nightMode,
      pointer: input.pointer,
      bestLap,
    });
  } else if (race) {
    renderer.drawRace(race, { paused, showResults, pointer: input.pointer });
  }
}

// Staged screenshot mode: build one real race moment and hold it still.
const shotName = new URLSearchParams(window.location.search).get('shot');
if (shotName) {
  // The battle and night frames run on Ember Loop so both circuits
  // appear in shots; the night frame adds headlights after dark.
  const shotTrack = shotName === 'battle' || shotName === 'night' ? createTrack(1) : track;
  renderer.prepareTrack(shotTrack, shotName === 'night');
  let effectSteps = 0;
  const staged = stageShot(shotName, shotTrack, (stagedRace, dt) => {
    // Effects at half rate: skid marks stay continuous, staging stays fast.
    effectSteps += 1;
    if (effectSteps % 2 === 0) renderer.stepEffects(stagedRace, dt * 2);
  });
  race = staged.race;
  screen = 'race';
  showResults = staged.showResults;
  if (staged.cameraMode === 'overview') {
    renderer.overviewCamera();
  } else {
    for (let index = 0; index < 160; index += 1) {
      renderer.updateCamera(race, 'follow', STEP);
    }
  }
  draw();
  window.__shotReady = true;
  // A DOM attribute as well: some browser automation reads the page
  // through a wrapper that hides window expandos but not attributes.
  document.documentElement.dataset.shotReady = 'true';
} else {
  let lastTimestamp = performance.now();
  let accumulator = 0;
  function frame(timestamp) {
    const frameSeconds = Math.min(0.1, (timestamp - lastTimestamp) / 1000);
    lastTimestamp = timestamp;
    handleClicks();
    handleKeys();
    accumulator += frameSeconds;
    while (accumulator >= STEP) {
      stepGame(STEP, timestamp / 1000);
      accumulator -= STEP;
    }
    draw();
    window.requestAnimationFrame(frame);
  }
  window.requestAnimationFrame(frame);
}
