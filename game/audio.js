// Sunset Strikers — audio.js
// All sound is synthesised with the Web Audio API: no audio files, no
// network. The game never crashes when audio is unavailable (headless
// browsers, muted tabs); every public method guards the audio context.

export class SoundBank {
  constructor() {
    this.context = null;
    this.master = null;
    this.muted = false;
  }

  // Call from a user gesture (click or key press). Safe to call repeatedly.
  unlock() {
    if (this.context) {
      if (this.context.state === 'suspended') this.context.resume();
      return;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.context.destination);
    } catch {
      this.context = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  // A short burst of filtered noise, used for kicks and crowd swells.
  playNoiseBurst(duration, filterFrequency, peakVolume, when = 0) {
    if (!this.context || !this.master || this.muted) return;
    const start = this.context.currentTime + when;
    const length = Math.max(1, Math.floor(this.context.sampleRate * duration));
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    const filter = this.context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFrequency;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(peakVolume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    source.connect(filter).connect(gain).connect(this.master);
    source.start(start);
    source.stop(start + duration);
  }

  // A pitched blip: whistle peeps, UI clicks, the goal chime.
  playTone(frequency, duration, type, peakVolume, slideTo = null, when = 0) {
    if (!this.context || !this.master || this.muted) return;
    const start = this.context.currentTime + when;
    const oscillator = this.context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (slideTo !== null) oscillator.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(peakVolume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    oscillator.connect(gain).connect(this.master);
    oscillator.start(start);
    oscillator.stop(start + duration);
  }

  // A boot striking the ball: low thump.
  playKick(power = 1) {
    this.playNoiseBurst(0.09, 320, 0.35 * power);
    this.playTone(150, 0.1, 'sine', 0.4 * power, 60);
  }

  playPass() {
    this.playNoiseBurst(0.06, 700, 0.22);
  }

  // The referee's whistle: two sharp peeps for a goal, one long blast for
  // full time, one short peep for kick-off.
  playWhistle(blasts) {
    blasts.forEach((length, i) => {
      this.playTone(2350, length, 'square', 0.12, 2250, i * (length + 0.12));
    });
  }

  // The crowd roars when the ball crosses the line: a rising swell of noise
  // under a little three-note chime.
  playGoalCheer() {
    this.playNoiseBurst(1.6, 900, 0.5);
    this.playNoiseBurst(1.2, 1400, 0.3, 0.15);
    [523, 659, 784].forEach((note, i) => this.playTone(note, 0.35, 'triangle', 0.22, null, 0.1 + i * 0.12));
  }

  playClick() {
    this.playTone(880, 0.06, 'sine', 0.15);
  }

  playBounce() {
    this.playNoiseBurst(0.05, 500, 0.14);
  }
}
