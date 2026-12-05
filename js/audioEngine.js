/**
 * Physical-Modeling Steel Tongue Drum Synthesizer (空靈鼓物理建模音色引擎)
 *
 * Models the real acoustics of a 14-inch lotus steel tongue drum:
 * 1. Fundamental mode (f0) + coupled steel-shell secondary sine (+1.8 Hz beating)
 *    for the iconic meditative "嗡——" breathing sustain tail
 * 2. Tuned lotus octave overtone (2.0012 * f0)
 * 3. Cantilever steel-tongue inharmonic modes (2.756 * f0 & 4.18 * f0)
 *    for authentic "water-drop" struck-steel character
 * 4. Fixed Helmholtz hollow steel chamber resonance (~124 Hz)
 * 5. Switchable strike excitation: Rubber Mallet (橡膠鼓槌) vs Bare Hand (徒手敲擊)
 * 6. Studio warmth EQ + stereo meditation-room convolution reverb
 */

export class TongueDrumAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.dryGain = null;
    this.wetGain = null;
    this.convolver = null;
    this.compressor = null;
    this.noiseBuffer = null;

    this.volume = 0.84;
    this.reverbMix = 0.42;
    this.sustainScale = 1.0;
    this.strikeMode = 'mallet'; // 'mallet' | 'hand'

    // MediaRecorder audio capture state
    this.recordDest = null;
    this.mediaRecorder = null;
    this.recordedChunks = [];
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -13;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 3.5;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.28;

      // Studio warmth EQ: subtle woody body boost + silky high roll-off
      const warmthEq = this.ctx.createBiquadFilter();
      warmthEq.type = 'peaking';
      warmthEq.frequency.value = 240;
      warmthEq.Q.value = 0.9;
      warmthEq.gain.value = 2.2;

      const airFilter = this.ctx.createBiquadFilter();
      airFilter.type = 'lowpass';
      airFilter.frequency.value = 6200;
      airFilter.Q.value = 0.5;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;

      this.dryGain = this.ctx.createGain();
      this.wetGain = this.ctx.createGain();
      this._applyReverbMix();

      this.convolver = this.ctx.createConvolver();
      this.convolver.buffer = this._createReverbImpulse(3.4, 2.5);

      // Silky low-pass + high-pass on reverb return so room tail never gets muddy
      const reverbLP = this.ctx.createBiquadFilter();
      reverbLP.type = 'lowpass';
      reverbLP.frequency.value = 2600;

      const reverbHP = this.ctx.createBiquadFilter();
      reverbHP.type = 'highpass';
      reverbHP.frequency.value = 160;

      this.dryGain.connect(warmthEq);
      this.wetGain.connect(this.convolver);
      this.convolver.connect(reverbHP);
      reverbHP.connect(reverbLP);
      reverbLP.connect(warmthEq);

      warmthEq.connect(airFilter);
      airFilter.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      if (typeof this.ctx.createMediaStreamDestination === 'function') {
        this.recordDest = this.ctx.createMediaStreamDestination();
        this.masterGain.connect(this.recordDest);
      }

      this.noiseBuffer = this._createNoiseBuffer(0.09);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  setReverbMix(val) {
    this.reverbMix = Math.max(0, Math.min(0.85, val));
    this._applyReverbMix();
  }

  setSustain(val) {
    this.sustainScale = Math.max(0.5, Math.min(1.6, val));
  }

  setStrikeMode(mode) {
    this.strikeMode = mode === 'hand' ? 'hand' : 'mallet';
  }

  _applyReverbMix() {
    if (!this.dryGain || !this.wetGain || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.dryGain.gain.setTargetAtTime(1.0 - this.reverbMix * 0.32, now, 0.03);
    this.wetGain.gain.setTargetAtTime(this.reverbMix * 0.82, now, 0.03);
  }

  /**
   * Play a physically modeled steel tongue drum note.
   * @param {number} freq - Fundamental frequency in Hz
   * @param {object} options - { velocity: 0..1, pan: -1..1 }
   */
  playNote(freq, { velocity = 0.85, pan = 0 } = {}) {
    this.ensureContext();
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const isHand = this.strikeMode === 'hand';

    // Lower tongues naturally ring significantly longer than higher tongues
    const pitchFactor = Math.max(0.62, Math.min(1.42, Math.pow(320 / freq, 0.55)));
    const decayBase = (isHand ? 3.1 : 3.9) * pitchFactor * this.sustainScale;

    // Per-note stereo bus
    const noteBus = ctx.createGain();
    noteBus.gain.value = 0.56 * velocity;

    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-0.55, Math.min(0.55, pan * 0.52));
    noteBus.connect(panner);
    panner.connect(this.dryGain);
    panner.connect(this.wetGain);

    // ------------------------------------------------------------------
    // 1. Primary Fundamental (f0) — warm, rounded steel tongue resonance
    // ------------------------------------------------------------------
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq * 1.0035, now);
    osc1.frequency.exponentialRampToValueAtTime(freq, now + 0.038);

    const attack1 = isHand ? 0.016 : 0.009;
    gain1.gain.setValueAtTime(0.0001, now);
    gain1.gain.linearRampToValueAtTime(0.88, now + attack1);
    gain1.gain.exponentialRampToValueAtTime(0.36, now + decayBase * 0.32);
    gain1.gain.exponentialRampToValueAtTime(0.0001, now + decayBase);

    osc1.connect(gain1);
    gain1.connect(noteBus);
    osc1.start(now);
    osc1.stop(now + decayBase + 0.05);

    // ------------------------------------------------------------------
    // 1b. Coupled Shell Breathing Mode (f0 + ~1.9 Hz)
    // Creates the authentic slow "嗡——嗡——" acoustic beating in the tail
    // ------------------------------------------------------------------
    const oscBeat = ctx.createOscillator();
    const gainBeat = ctx.createGain();
    oscBeat.type = 'sine';
    const beatHz = 1.55 + Math.min(1.4, freq / 520); // ~1.9–2.9 Hz gentle pulse
    oscBeat.frequency.setValueAtTime(freq + beatHz, now);

    const decayBeat = decayBase * 0.92;
    gainBeat.gain.setValueAtTime(0.0001, now);
    gainBeat.gain.linearRampToValueAtTime(0.15, now + 0.065);
    gainBeat.gain.exponentialRampToValueAtTime(0.0001, now + decayBeat);

    oscBeat.connect(gainBeat);
    gainBeat.connect(noteBus);
    oscBeat.start(now);
    oscBeat.stop(now + decayBeat + 0.05);

    // ------------------------------------------------------------------
    // 2. Tuned Lotus Octave Overtone (2.0012 * f0)
    // ------------------------------------------------------------------
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.0012, now);

    const decay2 = decayBase * (isHand ? 0.36 : 0.54);
    const amp2 = (isHand ? 0.11 : 0.22) * velocity;
    gain2.gain.setValueAtTime(0.0001, now);
    gain2.gain.linearRampToValueAtTime(amp2, now + (isHand ? 0.012 : 0.007));
    gain2.gain.exponentialRampToValueAtTime(0.0001, now + decay2);

    osc2.connect(gain2);
    gain2.connect(noteBus);
    osc2.start(now);
    osc2.stop(now + decay2 + 0.05);

    // ------------------------------------------------------------------
    // 3. Cantilever Steel-Tongue Inharmonic Mode (~2.756 * f0)
    // Gives the unmistakable "water-drop / struck steel" signature
    // ------------------------------------------------------------------
    const mode2Freq = freq * 2.756;
    if (mode2Freq < 5200) {
      const oscSteel1 = ctx.createOscillator();
      const gainSteel1 = ctx.createGain();
      oscSteel1.type = 'sine';
      oscSteel1.frequency.setValueAtTime(mode2Freq, now);

      const decaySteel1 = (isHand ? 0.16 : 0.34) * pitchFactor;
      const ampSteel1 = (isHand ? 0.028 : 0.088) * velocity;
      gainSteel1.gain.setValueAtTime(0.0001, now);
      gainSteel1.gain.linearRampToValueAtTime(ampSteel1, now + 0.004);
      gainSteel1.gain.exponentialRampToValueAtTime(0.0001, now + decaySteel1);

      oscSteel1.connect(gainSteel1);
      gainSteel1.connect(noteBus);
      oscSteel1.start(now);
      oscSteel1.stop(now + decaySteel1 + 0.04);
    }

    // ------------------------------------------------------------------
    // 4. High Steel-Tip Sheen Mode (~4.18 * f0, ultra-brief transient)
    // ------------------------------------------------------------------
    const mode3Freq = freq * 4.18;
    if (!isHand && mode3Freq < 6000) {
      const oscSteel2 = ctx.createOscillator();
      const gainSteel2 = ctx.createGain();
      oscSteel2.type = 'sine';
      oscSteel2.frequency.setValueAtTime(mode3Freq, now);

      const decaySteel2 = 0.075 * pitchFactor;
      gainSteel2.gain.setValueAtTime(0.0001, now);
      gainSteel2.gain.linearRampToValueAtTime(0.032 * velocity, now + 0.0025);
      gainSteel2.gain.exponentialRampToValueAtTime(0.0001, now + decaySteel2);

      oscSteel2.connect(gainSteel2);
      gainSteel2.connect(noteBus);
      oscSteel2.start(now);
      oscSteel2.stop(now + decaySteel2 + 0.03);
    }

    // ------------------------------------------------------------------
    // 5. Fixed Helmholtz Hollow Steel Chamber Resonance (~124 Hz)
    // Shared air-cavity resonance of the hollow drum body
    // ------------------------------------------------------------------
    const cavityOsc = ctx.createOscillator();
    const cavityGain = ctx.createGain();
    cavityOsc.type = 'triangle';
    const cavityBase = 124; // Fixed 14-inch steel drum Helmholtz air cavity
    cavityOsc.frequency.setValueAtTime(cavityBase * 1.12, now);
    cavityOsc.frequency.exponentialRampToValueAtTime(cavityBase * 0.96, now + 0.085);

    const cavityFilter = ctx.createBiquadFilter();
    cavityFilter.type = 'lowpass';
    cavityFilter.frequency.value = 260;

    const cavityAmp = (isHand ? 0.28 : 0.16) * velocity;
    const cavityDecay = isHand ? 0.19 : 0.14;
    cavityGain.gain.setValueAtTime(0.0001, now);
    cavityGain.gain.linearRampToValueAtTime(cavityAmp, now + 0.006);
    cavityGain.gain.exponentialRampToValueAtTime(0.0001, now + cavityDecay);

    cavityOsc.connect(cavityFilter);
    cavityFilter.connect(cavityGain);
    cavityGain.connect(noteBus);
    cavityOsc.start(now);
    cavityOsc.stop(now + cavityDecay + 0.04);

    // ------------------------------------------------------------------
    // 6. Mallet Rubber Bounce / Hand Skin Tap Transient
    // ------------------------------------------------------------------
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const strikeFilter = ctx.createBiquadFilter();
      if (isHand) {
        strikeFilter.type = 'lowpass';
        strikeFilter.frequency.value = 640;
      } else {
        strikeFilter.type = 'bandpass';
        strikeFilter.frequency.value = Math.max(750, Math.min(1800, freq * 2.6));
        strikeFilter.Q.value = 1.9;
      }

      const noiseGain = ctx.createGain();
      const nAmp = (isHand ? 0.14 : 0.11) * velocity;
      const nDecay = isHand ? 0.042 : 0.024;
      noiseGain.gain.setValueAtTime(0.0001, now);
      noiseGain.gain.linearRampToValueAtTime(nAmp, now + 0.003);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + nDecay);

      noise.connect(strikeFilter);
      strikeFilter.connect(noiseGain);
      noiseGain.connect(noteBus);
      noise.start(now);
      noise.stop(now + nDecay + 0.02);
    }
  }

  _createNoiseBuffer(durationSec) {
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.24));
    }
    return buffer;
  }

  _createReverbImpulse(durationSec, decayPower) {
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const impulse = this.ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        // Soft room onset + silky stereo tail
        const env = Math.min(1, i / (sampleRate * 0.022)) * Math.pow(1 - t, decayPower);
        data[i] = (Math.random() * 2 - 1) * env;
      }
      // Subtle warm wooden-room early reflections (14ms, 27ms, 43ms)
      const taps = ch === 0 ? [0.014, 0.029, 0.046] : [0.017, 0.033, 0.051];
      taps.forEach((sec, idx) => {
        const pos = Math.floor(sec * sampleRate);
        if (pos < length) {
          data[pos] += (0.28 / (idx + 1)) * (idx % 2 === 0 ? 1 : -1);
        }
      });
    }
    return impulse;
  }

  /**
   * Starts capturing synthesized stereo audio via MediaRecorder (if supported by browser).
   */
  startAudioRecording() {
    this.ensureContext();
    if (!this.recordDest || typeof MediaRecorder === 'undefined') {
      return false;
    }
    try {
      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const mimeType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';
      this.recordedChunks = [];
      this.mediaRecorder = mimeType
        ? new MediaRecorder(this.recordDest.stream, { mimeType })
        : new MediaRecorder(this.recordDest.stream);

      this.mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          this.recordedChunks.push(e.data);
        }
      };
      this.mediaRecorder.start(200);
      return true;
    } catch {
      this.mediaRecorder = null;
      return false;
    }
  }

  /**
   * Stops audio capture and resolves to { blob, ext } or null.
   */
  stopAudioRecording() {
    return new Promise((resolve) => {
      if (!this.mediaRecorder || this.mediaRecorder.state === 'inactive') {
        resolve(null);
        return;
      }
      const recorder = this.mediaRecorder;
      const mime = recorder.mimeType || 'audio/webm';
      recorder.onstop = () => {
        const blob = new Blob(this.recordedChunks, { type: mime });
        const ext = mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm';
        this.mediaRecorder = null;
        resolve(blob.size > 0 ? { blob, ext } : null);
      };
      try {
        recorder.stop();
      } catch {
        this.mediaRecorder = null;
        resolve(null);
      }
    });
  }
}
