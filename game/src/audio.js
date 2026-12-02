// Procedural sound with WebAudio: an engine whose pitch follows speed, a
// filtered-noise skid, countdown beeps and a short finish jingle. No audio
// files, so the game stays a handful of static text files.

export function createAudio() {
  let context = null;
  let engineOscillator = null;
  let engineSubOscillator = null;
  let engineGain = null;
  let skidGain = null;
  let masterGain = null;
  let muted = false;

  function ensureContext() {
    if (context) return true;
    try {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return false;
      context = new AudioCtor();
      masterGain = context.createGain();
      masterGain.gain.value = muted ? 0 : 0.9;
      masterGain.connect(context.destination);

      engineOscillator = context.createOscillator();
      engineOscillator.type = 'sawtooth';
      engineSubOscillator = context.createOscillator();
      engineSubOscillator.type = 'square';
      const engineFilter = context.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 900;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      engineOscillator.connect(engineFilter);
      engineSubOscillator.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(masterGain);
      engineOscillator.start();
      engineSubOscillator.start();

      const noiseLength = context.sampleRate;
      const noiseBuffer = context.createBuffer(1, noiseLength, context.sampleRate);
      const channel = noiseBuffer.getChannelData(0);
      for (let index = 0; index < noiseLength; index += 1) {
        channel[index] = Math.random() * 2 - 1;
      }
      const noiseSource = context.createBufferSource();
      noiseSource.buffer = noiseBuffer;
      noiseSource.loop = true;
      const skidFilter = context.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 1100;
      skidFilter.Q.value = 1.4;
      skidGain = context.createGain();
      skidGain.gain.value = 0;
      noiseSource.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(masterGain);
      noiseSource.start();
      return true;
    } catch {
      context = null;
      return false;
    }
  }

  function resume() {
    if (!ensureContext()) return;
    if (context.state === 'suspended') context.resume();
  }

  function setMuted(nextMuted) {
    muted = nextMuted;
    if (masterGain) masterGain.gain.value = muted ? 0 : 0.9;
    return muted;
  }

  function isMuted() {
    return muted;
  }

  /** rpm is 0..1 of top speed; drift is the car's 0..1 slide amount. */
  function setEngine(rpm, throttle, drift, racing) {
    if (!context || !engineOscillator) return;
    const now = context.currentTime;
    const frequency = 52 + rpm * 270 + throttle * 26;
    engineOscillator.frequency.setTargetAtTime(frequency, now, 0.05);
    engineSubOscillator.frequency.setTargetAtTime(frequency * 0.5 + 3, now, 0.05);
    engineGain.gain.setTargetAtTime(racing ? 0.028 + throttle * 0.03 + rpm * 0.02 : 0, now, 0.08);
    skidGain.gain.setTargetAtTime(drift * 0.16, now, 0.05);
  }

  function tone(frequency, seconds, gainValue, type = 'sine', delay = 0) {
    if (!context) return;
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(gainValue, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    oscillator.connect(gain);
    gain.connect(masterGain);
    oscillator.start(start);
    oscillator.stop(start + seconds + 0.02);
  }

  function countdownBeep() {
    tone(440, 0.16, 0.16, 'square');
  }

  function goBeep() {
    tone(880, 0.34, 0.2, 'square');
  }

  function lapChime() {
    tone(660, 0.12, 0.1, 'sine');
    tone(990, 0.16, 0.1, 'sine', 0.09);
  }

  function contactThud() {
    if (!context) return;
    const start = context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(120, start);
    oscillator.frequency.exponentialRampToValueAtTime(45, start + 0.16);
    gain.gain.setValueAtTime(0.24, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);
    oscillator.connect(gain);
    gain.connect(masterGain);
    oscillator.start(start);
    oscillator.stop(start + 0.2);
  }

  function click() {
    tone(720, 0.06, 0.08, 'triangle');
  }

  function finishJingle(won) {
    const notes = won ? [523, 659, 784, 1047] : [392, 330, 262];
    notes.forEach((frequency, index) => {
      tone(frequency, 0.24, 0.14, 'triangle', index * 0.13);
    });
  }

  return {
    resume,
    setMuted,
    isMuted,
    setEngine,
    countdownBeep,
    goBeep,
    lapChime,
    contactThud,
    click,
    finishJingle,
  };
}
