(function (global) {
  "use strict";

  class RhythmAudio {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.masterGain = null;
    }

    unlock() {
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.65;
        this.masterGain.connect(this.ctx.destination);
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(
          this.muted ? 0 : 0.65,
          this.ctx.currentTime,
          0.015
        );
      }
    }

    toggleMute() {
      this.setMuted(!this.muted);
      return this.muted;
    }

    _ready() {
      return Boolean(this.ctx && !this.muted && this.ctx.state === "running");
    }

    playBeat(beatIndex, levelId) {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const step = beatIndex % 4;

      // Punchy rhythm kick on beats 0 and 2 (or every beat in Level 3)
      if (step === 0 || (levelId >= 2 && step === 2) || levelId === 3) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(step === 0 ? 145 : 112, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);

        gain.gain.setValueAtTime(step === 0 ? 0.42 : step === 2 ? 0.28 : 0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.14);
      }

      // Crisp metronome woodblock / rim click on every beat so timing is unmistakable
      const clickOsc = this.ctx.createOscillator();
      const clickGain = this.ctx.createGain();
      clickOsc.type = step === 0 ? "triangle" : "sine";
      const clickFreq = step === 0 ? 980 : 660;
      clickOsc.frequency.setValueAtTime(clickFreq, now);
      clickOsc.frequency.exponentialRampToValueAtTime(clickFreq * 0.65, now + 0.045);

      clickGain.gain.setValueAtTime(step === 0 ? 0.22 : 0.14, now);
      clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

      clickOsc.connect(clickGain);
      clickGain.connect(this.masterGain);
      clickOsc.start(now);
      clickOsc.stop(now + 0.06);

      // Subtle minor-pentatonic bass groove to keep momentum
      const bassNotes = levelId === 1
        ? [110, 110, 130.81, 146.83] // A2, A2, C3, D3
        : levelId === 2
        ? [123.47, 146.83, 164.81, 185.0] // B2, D3, E3, F#3
        : [146.83, 174.61, 196.0, 220.0]; // D3, F3, G3, A3
      const bassOsc = this.ctx.createOscillator();
      const bassGain = this.ctx.createGain();
      bassOsc.type = levelId === 3 ? "sawtooth" : "triangle";
      bassOsc.frequency.setValueAtTime(bassNotes[step], now);

      bassGain.gain.setValueAtTime(levelId === 3 ? 0.08 : 0.11, now);
      bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

      bassOsc.connect(bassGain);
      bassGain.connect(this.masterGain);
      bassOsc.start(now);
      bassOsc.stop(now + 0.24);
    }

    playShoot(judgment) {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      if (judgment === "OFF_BEAT") {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(160, now);
        osc.frequency.exponentialRampToValueAtTime(95, now + 0.09);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      } else {
        // Crisp bowstring twang
        osc.type = "triangle";
        osc.frequency.setValueAtTime(judgment === "PERFECT" ? 540 : 420, now);
        osc.frequency.exponentialRampToValueAtTime(190, now + 0.09);
        gain.gain.setValueAtTime(0.22, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      }

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.11);
    }

    playHit(judgment) {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;

      if (judgment === "PERFECT") {
        // Bright harmonic dual-chime
        [880, 1318.5].forEach((freq, idx) => {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, now + idx * 0.025);
          gain.gain.setValueAtTime(0.2, now + idx * 0.025);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
          osc.connect(gain);
          gain.connect(this.masterGain);
          osc.start(now + idx * 0.025);
          osc.stop(now + 0.26);
        });
      } else if (judgment === "GOOD") {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(740, now);
        osc.frequency.exponentialRampToValueAtTime(980, now + 0.08);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.17);
      } else {
        // Metallic clank / deflect
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "square";
        osc.frequency.setValueAtTime(210, now);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.11);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.13);
      }
    }

    playSwitch() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      [523.25, 659.25, 1046.5].forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "triangle";
        const t = now + idx * 0.04;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.22, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.24);
      });
    }

    playBossDamage() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      [392.0, 587.33].forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sawtooth";
        const t = now + idx * 0.03;
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.25, t + 0.14);
        gain.gain.setValueAtTime(0.16, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.18);
      });
    }

    playWin() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "triangle";
        const t = now + idx * 0.085;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.24, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.38);
      });
    }

    playLose() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      [311.13, 277.18, 220.0].forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sawtooth";
        const t = now + idx * 0.13;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.14, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.34);
      });
    }
  }

  global.RhythmAudio = RhythmAudio;
})(window);

