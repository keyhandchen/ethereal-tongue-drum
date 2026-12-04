/**
 * Web Audio API Steel Tongue Drum Synthesizer (空靈鼓音色合成引擎)
 *
 * Models the acoustic characteristics of a steel tongue drum:
 * 1. Pure, warm fundamental sine tone with rounded attack and long meditative decay
 * 2. Tuned 2nd harmonic (~2.001x) for ethereal "halo" shimmer
 * 3. Subtle 3rd steel overtone (~2.992x) that fades quickly for metallic sweetness
 * 4. Hollow steel chamber body resonance (short low-frequency thump)
 * 5. Soft rubber/felt mallet strike transient
 * 6. Procedural stereo convolution reverb for spaciousness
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

    this.volume = 0.82;
    this.reverbMix = 0.42;
    this.sustainScale = 1.0;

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
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.005;
      this.compressor.release.value = 0.25;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;

      this.dryGain = this.ctx.createGain();
      this.wetGain = this.ctx.createGain();
      this._applyReverbMix();

      this.convolver = this.ctx.createConvolver();
      this.convolver.buffer = this._createReverbImpulse(3.2, 2.6);

      // Warm low-pass on reverb return so tail stays silky, never harsh
      const reverbFilter = this.ctx.createBiquadFilter();
      reverbFilter.type = 'lowpass';
      reverbFilter.frequency.value = 2800;

      this.dryGain.connect(this.compressor);
      this.wetGain.connect(this.convolver);
      this.convolver.connect(reverbFilter);
      reverbFilter.connect(this.compressor);

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      if (typeof this.ctx.createMediaStreamDestination === 'function') {
        this.recordDest = this.ctx.createMediaStreamDestination();
        this.masterGain.connect(this.recordDest);
      }

      this.noiseBuffer = this._createNoiseBuffer(0.08);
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

  _applyReverbMix() {
    if (!this.dryGain || !this.wetGain || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.dryGain.gain.setTargetAtTime(1.0 - this.reverbMix * 0.35, now, 0.03);
    this.wetGain.gain.setTargetAtTime(this.reverbMix * 0.85, now, 0.03);
  }

  /**
   * Play a steel tongue drum note.
   * @param {number} freq - Fundamental frequency in Hz
   * @param {object} options - { velocity: 0..1, pan: -1..1 }
   */
  playNote(freq, { velocity = 0.85, pan = 0 } = {}) {
    this.ensureContext();
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Lower notes naturally sustain slightly longer than higher notes
    const pitchFactor = Math.max(0.65, Math.min(1.35, 300 / freq));
    const decayBase = 3.2 * pitchFactor * this.sustainScale;

    // Per-note output bus with stereo panner
    const noteBus = ctx.createGain();
    noteBus.gain.value = 0.55 * velocity;

    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-0.55, Math.min(0.55, pan * 0.55));
    noteBus.connect(panner);
    panner.connect(this.dryGain);
    panner.connect(this.wetGain);

    // 1. Fundamental tone (pure warm sine with gentle pitch bloom)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq * 1.004, now);
    osc1.frequency.exponentialRampToValueAtTime(freq, now + 0.045);

    gain1.gain.setValueAtTime(0.0001, now);
    gain1.gain.linearRampToValueAtTime(0.92, now + 0.012);
    gain1.gain.exponentialRampToValueAtTime(0.32, now + decayBase * 0.35);
    gain1.gain.exponentialRampToValueAtTime(0.0001, now + decayBase);

    osc1.connect(gain1);
    gain1.connect(noteBus);
    osc1.start(now);
    osc1.stop(now + decayBase + 0.05);

    // 2. Ethereal 2nd harmonic (octave shimmer with tiny natural detune for beating)
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.0015, now);

    const decay2 = decayBase * 0.58;
    gain2.gain.setValueAtTime(0.0001, now);
    gain2.gain.linearRampToValueAtTime(0.24 * velocity, now + 0.009);
    gain2.gain.exponentialRampToValueAtTime(0.0001, now + decay2);

    osc2.connect(gain2);
    gain2.connect(noteBus);
    osc2.start(now);
    osc2.stop(now + decay2 + 0.05);

    // 3. Subtle 3rd steel-tongue harmonic (gentle bell sweetness)
    const osc3 = ctx.createOscillator();
    const gain3 = ctx.createGain();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * 2.988, now);

    const decay3 = decayBase * 0.24;
    gain3.gain.setValueAtTime(0.0001, now);
    gain3.gain.linearRampToValueAtTime(0.075 * velocity, now + 0.006);
    gain3.gain.exponentialRampToValueAtTime(0.0001, now + decay3);

    osc3.connect(gain3);
    gain3.connect(noteBus);
    osc3.start(now);
    osc3.stop(now + decay3 + 0.05);

    // 4. Hollow chamber cavity thump (warm woody low-end body resonance)
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'triangle';
    const bodyFreq = Math.max(95, Math.min(175, freq * 0.5));
    bodyOsc.frequency.setValueAtTime(bodyFreq * 1.15, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(bodyFreq * 0.88, now + 0.09);

    const bodyFilter = ctx.createBiquadFilter();
    bodyFilter.type = 'lowpass';
    bodyFilter.frequency.value = 320;

    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.linearRampToValueAtTime(0.18 * velocity, now + 0.005);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    bodyOsc.connect(bodyFilter);
    bodyFilter.connect(bodyGain);
    bodyGain.connect(noteBus);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.18);

    // 5. Soft felt/rubber mallet strike transient
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.value = Math.min(2200, freq * 3.5);
      bandpass.Q.value = 1.6;

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.0001, now);
      noiseGain.gain.linearRampToValueAtTime(0.12 * velocity, now + 0.003);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);

      noise.connect(bandpass);
      bandpass.connect(noiseGain);
      noiseGain.connect(noteBus);
      noise.start(now);
      noise.stop(now + 0.045);
    }
  }

  _createNoiseBuffer(durationSec) {
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.25));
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
        // Smooth fade-in to avoid metallic pre-ringing, exponential tail
        const env = Math.min(1, i / (sampleRate * 0.025)) * Math.pow(1 - t, decayPower);
        data[i] = (Math.random() * 2 - 1) * env;
      }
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
