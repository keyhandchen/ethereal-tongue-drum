import { SCALES, getScale, KEY_BINDINGS } from './scales.js';
import { TongueDrumAudioEngine } from './audioEngine.js';
import { TongueDrumScene } from './drumScene.js';
import { PUBLIC_DOMAIN_SONGS } from './songs.js';
import { buildPianoChordMap } from './pianoHarmony.js';

/**
 * Main Application Controller (支援 10音 / 15音 切換 + 手機觸控調奏)
 */
class EtherealDrumApp {
  constructor() {
    this.audio = new TongueDrumAudioEngine();
    this.noteCount = 15;
    this.transposeSemitones = 0;
    this.currentScale = getScale('c-major', this.noteCount);

    // Song playback state
    this.activeSong = null;
    this.activeChordMap = null;
    this.accompanimentMode = 'piano'; // 'piano' | 'guitar' | 'off'
    this.activeCategory = 'all';
    this.playMode = 'once'; // 'once' | 'repeat-one' | 'repeat-all'
    this.isPlaying = false;
    this.isPaused = false;
    this.speedMultiplier = 1.0;
    this.noteIndex = 0;
    this.nextNoteTimer = null;

    // Recording & playback state
    this.isRecording = false;
    this.recStartTime = 0;
    this.recTimerInterval = null;
    this.recEvents = [];
    this.lastRecording = null;
    this.lastAudioFile = null;
    this.isPlayingRecording = false;
    this.playbackTimers = [];

    this._cacheDOM();
    this._initScene();
    this._setupResponsiveControls();
    this._bindControls();
    this._renderSongList();
    this._applyModeAndScale(this.noteCount, 'c-major');
  }

  _cacheDOM() {
    this.appEl = document.getElementById('app');
    this.stageEl = document.querySelector('.stage');
    this.canvasContainer = document.getElementById('canvas-container');
    this.brandBadge = document.getElementById('brand-badge');
    this.keyboardHint = document.getElementById('keyboard-hint');
    this.modeBtns = document.querySelectorAll('.mode-btn');

    this.scaleSelect = document.getElementById('scale-select');
    this.scaleDesc = document.getElementById('scale-desc');

    this.noteReadout = document.getElementById('note-readout');
    this.noteJianpu = this.noteReadout.querySelector('.note-jianpu');
    this.noteName = this.noteReadout.querySelector('.note-name');
    this.noteFreq = this.noteReadout.querySelector('.note-freq');

    this.btnRec = document.getElementById('btn-rec');
    this.recBtnLabel = document.getElementById('rec-btn-label');
    this.recTimerEl = document.getElementById('rec-timer');
    this.btnRecPlay = document.getElementById('btn-rec-play');
    this.btnRecDownload = document.getElementById('btn-rec-download');

    this.soundControlsEl = document.getElementById('sound-controls');
    this.mobileTuneSlot = document.getElementById('mobile-tune-slot');
    this.mobileTabsEl = document.getElementById('mobile-tabs');
    this.drawerToggleBtn = document.getElementById('drawer-toggle-btn');
    this.fabLabel = document.getElementById('fab-label');
    this.toggleUiBtn = document.getElementById('toggle-ui-btn');
    this.drawerCloseBtn = document.getElementById('drawer-close-btn');
    this.drawerBackdrop = document.getElementById('drawer-backdrop');

    this.transposeSlider = document.getElementById('transpose-slider');
    this.transposeVal = document.getElementById('transpose-val');
    this.reverbSlider = document.getElementById('reverb-slider');
    this.reverbVal = document.getElementById('reverb-val');
    this.volumeSlider = document.getElementById('volume-slider');
    this.volumeVal = document.getElementById('volume-val');

    this.colorSwatches = document.querySelectorAll('.color-swatch');
    this.accompBtns = document.querySelectorAll('.accomp-btn');
    this.btnToggleStrikeMode = document.getElementById('toggle-strike-mode');
    this.btnToggleLabels = document.getElementById('toggle-labels');
    this.btnToggleMallet = document.getElementById('toggle-mallet');
    this.btnResetCamera = document.getElementById('reset-camera');

    this.playerCard = document.getElementById('player-card');
    this.playerSongTitle = document.getElementById('player-song-title');
    this.playerSongMeta = document.getElementById('player-song-meta');
    this.btnPlayPause = document.getElementById('btn-play-pause');
    this.btnStop = document.getElementById('btn-stop');
    this.playerProgress = document.getElementById('player-progress');
    this.noteRibbon = document.getElementById('note-ribbon');
    this.speedSlider = document.getElementById('speed-slider');
    this.speedVal = document.getElementById('speed-val');
    this.playModeBtns = document.querySelectorAll('.play-mode-btn');

    this.categoryTabsEl = document.getElementById('category-tabs');
    this.songListEl = document.getElementById('song-list');
    this.quickPadTitle = document.getElementById('quick-pad-title');
    this.quickPadEl = document.getElementById('quick-pad');
  }

  _initScene() {
    this.scene = new TongueDrumScene(this.canvasContainer, {
      noteCount: this.noteCount,
      onStrike: (pitchIndex, velocity) => this.playTongue(pitchIndex, velocity),
      onLotusClick: (finish) => {
        this._syncColorSwatches(finish.id);
        this.noteJianpu.textContent = '✿';
        this.noteName.textContent = `鼓身烤漆：${finish.name}`;
        this.noteFreq.textContent = '點擊中央蓮花切換顏色';
        this.noteReadout.classList.remove('pulse');
        void this.noteReadout.offsetWidth;
        this.noteReadout.classList.add('pulse');
      },
      onHover: (pitchIndex) => {
        if (pitchIndex >= 0 && !this.isPlaying) {
          const n = this.currentScale.notes[pitchIndex];
          if (n) {
            const freq = this._transposedFreq(n.freq);
            this.noteJianpu.textContent = n.jianpu;
            this.noteName.textContent = `${n.note} · 按鍵 ${KEY_BINDINGS[pitchIndex]}`;
            this.noteFreq.textContent = `${freq.toFixed(1)} Hz`;
          }
        }
      },
    });
  }

  /**
   * Moves the sound-controls block into the mobile/tablet "調音設定" tab on <=1024px screens,
   * and back to the floating 3D HUD footer on desktop screens.
   */
  _setupResponsiveControls() {
    const mq = window.matchMedia('(max-width: 1024px), (hover: none) and (pointer: coarse) and (max-width: 1366px)');
    const syncPlacement = () => {
      if (mq.matches) {
        if (this.soundControlsEl.parentElement !== this.mobileTuneSlot) {
          this.mobileTuneSlot.appendChild(this.soundControlsEl);
        }
      } else {
        this._setDrawerOpen(false);
        if (this.soundControlsEl.parentElement !== this.stageEl) {
          this.stageEl.appendChild(this.soundControlsEl);
        }
      }
      // Recalculate 3D viewport size after layout change
      requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    };

    syncPlacement();
    mq.addEventListener('change', syncPlacement);
  }

  _setDrawerOpen(isOpen) {
    this.appEl.dataset.drawerOpen = String(Boolean(isOpen));
    if (this.drawerToggleBtn) {
      this.drawerToggleBtn.setAttribute('aria-expanded', String(Boolean(isOpen)));
    }
    if (this.drawerBackdrop) {
      this.drawerBackdrop.setAttribute('aria-hidden', String(!isOpen));
    }
  }

  _transposedFreq(baseFreq) {
    if (this.transposeSemitones === 0) return baseFreq;
    return baseFreq * Math.pow(2, this.transposeSemitones / 12);
  }

  _updateScaleSelectLabels() {
    Array.from(this.scaleSelect.options).forEach((opt) => {
      const sc = SCALES[opt.value];
      if (sc) {
        opt.textContent = this.noteCount === 10 ? sc.name10 : sc.name15;
      }
    });
  }

  _applyModeAndScale(noteCount, scaleId) {
    this.noteCount = noteCount === 10 ? 10 : 15;
    this.currentScale = getScale(scaleId || this.currentScale.id, this.noteCount);

    // Update mode toggle buttons
    this.modeBtns.forEach((btn) => {
      const isMatch = Number(btn.dataset.count) === this.noteCount;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-pressed', String(isMatch));
    });

    this.brandBadge.textContent = `${this.noteCount} 音空靈鼓`;
    this.keyboardHint.innerHTML = this.noteCount === 10
      ? '點擊蓮花音舌或按鍵盤 <code>1–0</code> 自由演奏 · 拖曳空白處旋轉視角'
      : '點擊蓮花音舌或按鍵盤 <code>1–0</code> <code>Q–T</code> 自由演奏 · 拖曳空白處旋轉視角';

    this.quickPadTitle.textContent = this.noteCount === 10
      ? '10 音階演奏鍵盤 (觸控支援多指 · 鍵盤 1–0)'
      : '15 音階演奏鍵盤 (觸控支援多指 · 鍵盤 1–0, Q–T)';

    this._updateScaleSelectLabels();
    this.scaleSelect.value = this.currentScale.id;
    this.scaleDesc.textContent = this.currentScale.description;

    this.scene.setNoteCount(this.noteCount, this.currentScale);
    this._renderQuickPad();
  }

  playTongue(pitchIndex, velocity = 0.85, { fromPlayback = false } = {}) {
    const noteInfo = this.currentScale.notes[pitchIndex];
    if (!noteInfo) return;

    if (this.isRecording && !fromPlayback) {
      this.recEvents.push({
        timeMs: performance.now() - this.recStartTime,
        pitchIndex,
        velocity,
        noteCount: this.noteCount,
        scaleId: this.currentScale.id,
        transpose: this.transposeSemitones,
      });
    }

    const freq = this._transposedFreq(noteInfo.freq);
    const pan = this.scene.getTonguePan(pitchIndex);
    this.audio.playNote(freq, { velocity, pan });
    this.scene.triggerVisualStrike(pitchIndex, velocity);

    // Update live note readout pill
    const transposeLabel = this.transposeSemitones === 0
      ? ''
      : ` (${this.transposeSemitones > 0 ? '+' : ''}${this.transposeSemitones})`;
    this.noteJianpu.textContent = noteInfo.jianpu;
    this.noteName.textContent = `${noteInfo.note}${transposeLabel} · ${this.currentScale.shortName}`;
    this.noteFreq.textContent = `${freq.toFixed(1)} Hz`;

    this.noteReadout.classList.remove('pulse');
    void this.noteReadout.offsetWidth;
    this.noteReadout.classList.add('pulse');

    // Flash quick pad button
    const padBtn = this.quickPadEl.children[pitchIndex];
    if (padBtn) {
      padBtn.classList.add('active');
      clearTimeout(padBtn._flashTimer);
      padBtn._flashTimer = setTimeout(() => padBtn.classList.remove('active'), 200);
    }
  }

  _renderQuickPad() {
    this.quickPadEl.innerHTML = '';
    this.currentScale.notes.forEach((n, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pad-btn';
      btn.setAttribute('aria-label', `演奏 ${n.note} 簡譜 ${n.jianpu}`);
      btn.innerHTML = `
        <span class="pad-jianpu">${n.jianpu}</span>
        <span class="pad-note">${n.note} [${KEY_BINDINGS[idx]}]</span>
      `;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.playTongue(idx, 0.9);
      });
      this.quickPadEl.appendChild(btn);
    });
  }

  _songNeeds15Notes(song) {
    // In C/D/G Major, index 9 is 7 (Si) in 15-note mode vs high 1 in 10-note mode;
    // any song reaching index >= 9 in major or >= 10 in minor/pentatonic uses 15-note mode.
    let maxIdx = 0;
    for (const [p] of song.notes) {
      if (Array.isArray(p)) {
        for (const n of p) if (n > maxIdx) maxIdx = n;
      } else if (p > maxIdx) {
        maxIdx = p;
      }
    }
    if (song.scaleId === 'c-major' || song.scaleId === 'd-major' || song.scaleId === 'g-major') {
      return maxIdx >= 9;
    }
    return maxIdx >= 10;
  }

  _renderSongList() {
    this.songListEl.innerHTML = '';
    const filtered = this.activeCategory === 'all'
      ? PUBLIC_DOMAIN_SONGS
      : PUBLIC_DOMAIN_SONGS.filter((s) => s.category === this.activeCategory);

    for (const song of filtered) {
      const scale = getScale(song.scaleId, 15);
      const needs15 = this._songNeeds15Notes(song);
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'song-item';
      item.dataset.songId = song.id;
      item.setAttribute('role', 'listitem');
      item.innerHTML = `
        <div class="song-item-header">
          <div class="song-item-title">${song.title}<small>${song.subtitle}</small></div>
          <span class="play-pill">▶ 演奏</span>
        </div>
        <div class="song-item-desc">${song.description}</div>
        <div class="song-item-tags">
          <span class="tag license">${song.license}</span>
          <span class="tag">${scale.shortName}</span>
          <span class="tag notes-tag">${needs15 ? '15音' : '10/15音通用'}</span>
        </div>
      `;
      item.addEventListener('click', () => this.startSong(song));
      this.songListEl.appendChild(item);
    }
    this._updateSongListUI();
  }

  _updateSongListUI() {
    const items = this.songListEl.querySelectorAll('.song-item');
    items.forEach((el) => {
      const isActive = this.activeSong && el.dataset.songId === this.activeSong.id;
      el.classList.toggle('active', Boolean(isActive));
      const pill = el.querySelector('.play-pill');
      if (pill) {
        if (isActive && this.isPlaying) {
          pill.textContent = '♪ 演奏中';
        } else if (isActive && this.isPaused) {
          pill.textContent = '❚❚ 已暫停';
        } else {
          pill.textContent = '▶ 演奏';
        }
      }
    });

    if (this.drawerToggleBtn && this.fabLabel) {
      if (this.activeSong && this.isPlaying) {
        this.drawerToggleBtn.classList.add('is-playing');
        this.fabLabel.textContent = `演奏中 · ${this.activeSong.title}`;
      } else if (this.activeSong && this.isPaused) {
        this.drawerToggleBtn.classList.remove('is-playing');
        this.fabLabel.textContent = `已暫停 · ${this.activeSong.title}`;
      } else {
        this.drawerToggleBtn.classList.remove('is-playing');
        this.fabLabel.textContent = '樂曲・調音';
      }
    }
  }

  startSong(song) {
    this.stopRecordingPlayback();
    this.stopSong();
    this.audio.ensureContext();

    // Auto-switch to 15-note mode if song requires the extended upper range
    const targetCount = this._songNeeds15Notes(song) ? 15 : this.noteCount;
    if (this.noteCount !== targetCount || this.currentScale.id !== song.scaleId) {
      this._applyModeAndScale(targetCount, song.scaleId);
    }

    this.activeSong = song;
    this.activeChordMap = buildPianoChordMap(song);
    this.noteIndex = 0;
    this.isPlaying = true;
    this.isPaused = false;

    this.playerCard.classList.remove('is-idle');
    this.playerCard.classList.add('is-playing');
    this.playerSongTitle.textContent = `${song.title} · ${song.subtitle}`;
    this.playerSongMeta.textContent = `${song.origin} · ${song.license}`;
    this.btnPlayPause.disabled = false;
    this.btnStop.disabled = false;
    this.btnPlayPause.textContent = '❚❚';

    this._updateSongListUI();
    this._scheduleNextNote();
  }

  togglePause() {
    if (!this.activeSong) return;
    if (this.isPlaying) {
      this.isPlaying = false;
      this.isPaused = true;
      clearTimeout(this.nextNoteTimer);
      this.playerCard.classList.remove('is-playing');
      this.btnPlayPause.textContent = '▶';
    } else {
      this.audio.ensureContext();
      this.isPlaying = true;
      this.isPaused = false;
      this.playerCard.classList.add('is-playing');
      this.btnPlayPause.textContent = '❚❚';
      this._scheduleNextNote();
    }
    this._updateSongListUI();
  }

  stopSong() {
    clearTimeout(this.nextNoteTimer);
    this.isPlaying = false;
    this.isPaused = false;
    this.noteIndex = 0;
    this.activeSong = null;

    this.playerCard.classList.add('is-idle');
    this.playerCard.classList.remove('is-playing');
    this.playerSongTitle.textContent = '尚未選擇樂曲';
    this.playerSongMeta.textContent = '點擊下方任一樂曲即可開始';
    this.btnPlayPause.disabled = true;
    this.btnStop.disabled = true;
    this.btnPlayPause.textContent = '▶';
    this.playerProgress.style.width = '0%';
    this.noteRibbon.innerHTML = '<span class="ribbon-placeholder">演奏時將在此同步顯示簡譜音符</span>';

    this._updateSongListUI();
  }

  _scheduleNextNote() {
    if (!this.isPlaying || !this.activeSong) return;

    const notes = this.activeSong.notes;
    if (this.noteIndex >= notes.length) {
      this.playerProgress.style.width = '100%';
      if (this.playMode === 'repeat-one') {
        const current = this.activeSong;
        this.noteIndex = 0;
        this.nextNoteTimer = setTimeout(() => {
          if (this.isPlaying && this.activeSong === current) {
            this._scheduleNextNote();
          }
        }, 1400);
        return;
      }

      if (this.playMode === 'repeat-all') {
        const pool = this.activeCategory === 'all'
          ? PUBLIC_DOMAIN_SONGS
          : PUBLIC_DOMAIN_SONGS.filter((s) => s.category === this.activeCategory);
        const list = pool.length > 0 ? pool : PUBLIC_DOMAIN_SONGS;
        const currIdx = list.findIndex((s) => s.id === this.activeSong.id);
        const nextSong = list[(currIdx + 1) % list.length];
        this.nextNoteTimer = setTimeout(() => {
          if (this.isPlaying) {
            this.startSong(nextSong);
          }
        }, 1600);
        return;
      }

      this.isPlaying = false;
      this.playerCard.classList.remove('is-playing');
      this.btnPlayPause.textContent = '▶';
      this.noteIndex = 0;
      this._updateSongListUI();
      return;
    }

    // Play selected accompaniment chord (piano or guitar) on harmonic boundaries
    if (this.accompanimentMode !== 'off' && this.activeChordMap) {
      const chord = this.activeChordMap.get(this.noteIndex);
      if (chord) {
        const transposedChord = chord.freqs.map((f) => this._transposedFreq(f));
        const secPerBeat = 60 / (this.activeSong.bpm * this.speedMultiplier);
        const durationSec = Math.max(1.8, chord.durationBeats * secPerBeat * 1.15);
        if (this.accompanimentMode === 'guitar') {
          this.audio.playGuitarChord(transposedChord, {
            velocity: 0.46,
            durationSec,
          });
        } else {
          this.audio.playPianoChord(transposedChord, {
            velocity: 0.44,
            durationSec,
          });
        }
      }
    }

    const [pitchSpec, beats, velocity = 0.84] = notes[this.noteIndex];
    if (Array.isArray(pitchSpec)) {
      pitchSpec.forEach((p, idx) => {
        // Slight softer touch on bass accompaniment (idx 0) so melody sings clearly
        const v = idx === 0 && pitchSpec.length > 1 ? velocity * 0.78 : velocity;
        this.playTongue(p, v);
      });
    } else {
      this.playTongue(pitchSpec, velocity);
    }
    this._renderRibbon(this.noteIndex);

    const progress = ((this.noteIndex + 1) / notes.length) * 100;
    this.playerProgress.style.width = `${progress}%`;

    this.noteIndex += 1;

    const msPerBeat = (60 / (this.activeSong.bpm * this.speedMultiplier)) * 1000;
    const delayMs = Math.max(80, beats * msPerBeat);

    this.nextNoteTimer = setTimeout(() => this._scheduleNextNote(), delayMs);
  }

  _renderRibbon(currentIdx) {
    if (!this.activeSong) return;
    const notes = this.activeSong.notes;
    const windowSize = 9;
    const start = Math.max(0, currentIdx - 1);
    const end = Math.min(notes.length, start + windowSize);

    this.noteRibbon.innerHTML = '';
    for (let i = start; i < end; i++) {
      const [pitchSpec] = notes[i];
      const pitchIdx = Array.isArray(pitchSpec) ? pitchSpec[pitchSpec.length - 1] : pitchSpec;
      const info = this.currentScale.notes[pitchIdx];
      const chip = document.createElement('span');
      chip.className = 'ribbon-chip' + (i === currentIdx ? ' current' : '');
      chip.textContent = info ? info.jianpu : '?';
      this.noteRibbon.appendChild(chip);
    }
  }

  _formatDuration(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const m = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const s = String(totalSec % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  async toggleRecording() {
    if (this.isRecording) {
      await this.stopRecording();
    } else {
      this.startRecording();
    }
  }

  startRecording() {
    this.stopRecordingPlayback();
    this.audio.ensureContext();

    this.isRecording = true;
    this.recStartTime = performance.now();
    this.recEvents = [];
    this.recMeta = {
      noteCount: this.noteCount,
      scaleId: this.currentScale.id,
      transpose: this.transposeSemitones,
    };

    this.audio.startAudioRecording();

    this.btnRec.classList.add('is-recording');
    this.btnRec.setAttribute('aria-pressed', 'true');
    this.recBtnLabel.textContent = '停止';
    this.recTimerEl.hidden = false;
    this.recTimerEl.textContent = '00:00';
    this.btnRecPlay.disabled = true;
    this.btnRecDownload.disabled = true;

    clearInterval(this.recTimerInterval);
    this.recTimerInterval = setInterval(() => {
      this.recTimerEl.textContent = this._formatDuration(performance.now() - this.recStartTime);
    }, 200);
  }

  async stopRecording() {
    if (!this.isRecording) return;
    this.isRecording = false;
    clearInterval(this.recTimerInterval);

    const durationMs = performance.now() - this.recStartTime;
    const audioFile = await this.audio.stopAudioRecording();

    this.btnRec.classList.remove('is-recording');
    this.btnRec.setAttribute('aria-pressed', 'false');
    this.recBtnLabel.textContent = '錄音';
    this.recTimerEl.hidden = true;

    if (this.recEvents.length > 0) {
      // Shift events so playback starts immediately after a short 80ms lead-in
      const firstOffset = this.recEvents[0].timeMs;
      const normalized = this.recEvents.map((ev) => ({
        ...ev,
        timeMs: Math.max(0, ev.timeMs - firstOffset) + 80,
      }));
      const totalPlayMs = normalized[normalized.length - 1].timeMs + 600;

      this.lastRecording = {
        events: normalized,
        durationMs: totalPlayMs,
        ...this.recMeta,
      };
      this.lastAudioFile = audioFile;

      this.btnRecPlay.disabled = false;
      this.btnRecDownload.disabled = !audioFile;

      this.noteJianpu.textContent = '●';
      this.noteName.textContent = `已錄製 ${normalized.length} 個音符`;
      this.noteFreq.textContent = this._formatDuration(durationMs);
    } else {
      this.btnRecPlay.disabled = !this.lastRecording;
      this.btnRecDownload.disabled = !this.lastAudioFile;
      this.noteName.textContent = '尚未敲擊音符';
      this.noteFreq.textContent = '請於錄音時點擊鼓面';
    }
  }

  toggleRecordingPlayback() {
    if (this.isPlayingRecording) {
      this.stopRecordingPlayback();
    } else {
      this.startRecordingPlayback();
    }
  }

  startRecordingPlayback() {
    if (!this.lastRecording || this.lastRecording.events.length === 0) return;
    if (this.isRecording) return;

    this.stopSong();
    this.stopRecordingPlayback();
    this.audio.ensureContext();

    // Restore the drum mode, scale, and transpose used during recording
    const rec = this.lastRecording;
    if (this.noteCount !== rec.noteCount || this.currentScale.id !== rec.scaleId) {
      this._applyModeAndScale(rec.noteCount, rec.scaleId);
    }
    if (this.transposeSemitones !== rec.transpose) {
      this.transposeSemitones = rec.transpose;
      this.transposeSlider.value = String(rec.transpose);
      this.transposeVal.textContent = rec.transpose > 0 ? `+${rec.transpose}` : `${rec.transpose}`;
    }

    this.isPlayingRecording = true;
    this.btnRecPlay.classList.add('is-playing');
    this.btnRecPlay.textContent = '■ 停止';

    for (const ev of rec.events) {
      const id = setTimeout(() => {
        if (!this.isPlayingRecording) return;
        if (this.noteCount !== ev.noteCount || this.currentScale.id !== ev.scaleId) {
          this._applyModeAndScale(ev.noteCount, ev.scaleId);
        }
        this.transposeSemitones = ev.transpose;
        this.playTongue(ev.pitchIndex, ev.velocity, { fromPlayback: true });
      }, ev.timeMs);
      this.playbackTimers.push(id);
    }

    const endId = setTimeout(() => {
      this.stopRecordingPlayback();
    }, rec.durationMs);
    this.playbackTimers.push(endId);
  }

  stopRecordingPlayback() {
    for (const id of this.playbackTimers) {
      clearTimeout(id);
    }
    this.playbackTimers = [];
    this.isPlayingRecording = false;
    if (this.btnRecPlay) {
      this.btnRecPlay.classList.remove('is-playing');
      this.btnRecPlay.textContent = '▶ 播放';
    }
  }

  downloadRecording() {
    if (!this.lastAudioFile) return;
    const url = URL.createObjectURL(this.lastAudioFile.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `keyhand-ethereal-drum.${this.lastAudioFile.ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  _syncColorSwatches(colorId) {
    this.colorSwatches.forEach((s) => {
      const active = s.dataset.color === colorId;
      s.classList.toggle('active', active);
      s.setAttribute('aria-pressed', String(active));
    });
  }

  _bindControls() {
    // Unlock Web Audio immediately on first touch (iOS / Android mobile)
    const unlockAudio = () => {
      this.audio.ensureContext();
      window.removeEventListener('touchstart', unlockAudio);
      window.removeEventListener('pointerdown', unlockAudio);
    };
    window.addEventListener('touchstart', unlockAudio, { passive: true });
    window.addEventListener('pointerdown', unlockAudio, { passive: true });

    // 10音 / 15音 Mode Toggle
    this.modeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextCount = Number(btn.dataset.count);
        if (nextCount === this.noteCount) return;
        if (this.isPlaying) this.stopSong();
        this._applyModeAndScale(nextCount, this.currentScale.id);
      });
    });

    // Scale dropdown
    this.scaleSelect.addEventListener('change', (e) => {
      if (this.isPlaying) this.stopSong();
      this._applyModeAndScale(this.noteCount, e.target.value);
    });

    // Transpose slider (-6 to +6 semitones)
    this.transposeSlider.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      this.transposeSemitones = v;
      this.transposeVal.textContent = v > 0 ? `+${v}` : `${v}`;
    });

    this.reverbSlider.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      this.reverbVal.textContent = `${v}%`;
      this.audio.setReverbMix(v / 100);
    });

    this.volumeSlider.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      this.volumeVal.textContent = `${v}%`;
      this.audio.setVolume(v / 100);
    });

    this.speedSlider.addEventListener('input', (e) => {
      const v = Number(e.target.value) / 100;
      this.speedMultiplier = v;
      this.speedVal.textContent = `${v.toFixed(1)}x`;
    });

    // Playback mode: once / repeat-one / repeat-all
    this.playModeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.playMode = btn.dataset.playMode || 'once';
        this.playModeBtns.forEach((b) => {
          const active = b === btn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-pressed', String(active));
        });
      });
    });

    this.colorSwatches.forEach((btn) => {
      btn.addEventListener('click', () => {
        const colorId = btn.dataset.color || 'indigo';
        this.scene.setDrumColor(colorId);
        this._syncColorSwatches(colorId);
      });
    });

    this.accompBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.accompanimentMode = btn.dataset.accomp || 'piano';
        this.accompBtns.forEach((b) => {
          const active = b === btn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-pressed', String(active));
        });
      });
    });

    if (this.btnToggleStrikeMode) {
      this.btnToggleStrikeMode.addEventListener('click', () => {
        const nextMode = this.audio.strikeMode === 'mallet' ? 'hand' : 'mallet';
        this.audio.setStrikeMode(nextMode);
        this.btnToggleStrikeMode.textContent = nextMode === 'mallet' ? '橡膠鼓槌' : '徒手敲擊';
        this.btnToggleStrikeMode.classList.toggle('active', nextMode === 'mallet');
      });
    }

    this.btnToggleLabels.addEventListener('click', () => {
      const next = !this.btnToggleLabels.classList.contains('active');
      this.btnToggleLabels.classList.toggle('active', next);
      this.scene.setShowLabels(next);
    });

    this.btnToggleMallet.addEventListener('click', () => {
      const next = !this.btnToggleMallet.classList.contains('active');
      this.btnToggleMallet.classList.toggle('active', next);
      this.scene.setShowMallet(next);
    });

    this.btnResetCamera.addEventListener('click', () => {
      this.scene.resetCamera();
    });

    this.btnPlayPause.addEventListener('click', () => this.togglePause());
    this.btnStop.addEventListener('click', () => this.stopSong());

    // Recording & Playback buttons
    if (this.btnRec) {
      this.btnRec.addEventListener('click', () => this.toggleRecording());
    }
    if (this.btnRecPlay) {
      this.btnRecPlay.addEventListener('click', () => this.toggleRecordingPlayback());
    }
    if (this.btnRecDownload) {
      this.btnRecDownload.addEventListener('click', () => this.downloadRecording());
    }

    // Mobile/Tablet drawer open & close
    if (this.drawerToggleBtn) {
      this.drawerToggleBtn.addEventListener('click', () => {
        const isOpen = this.appEl.dataset.drawerOpen === 'true';
        this._setDrawerOpen(!isOpen);
      });
    }
    if (this.drawerCloseBtn) {
      this.drawerCloseBtn.addEventListener('click', () => this._setDrawerOpen(false));
    }
    if (this.drawerBackdrop) {
      this.drawerBackdrop.addEventListener('click', () => this._setDrawerOpen(false));
    }

    // Hide/Show UI (Zen Focus Mode)
    if (this.toggleUiBtn) {
      this.toggleUiBtn.addEventListener('click', () => {
        const nextHidden = this.appEl.dataset.uiHidden !== 'true';
        this.appEl.dataset.uiHidden = String(nextHidden);
        this.toggleUiBtn.textContent = nextHidden ? '顯示介面' : '隱藏介面';
        this.toggleUiBtn.setAttribute('aria-pressed', String(nextHidden));
        if (nextHidden) this._setDrawerOpen(false);
        requestAnimationFrame(() => this.scene.onResize());
      });
    }

    // Mobile/Tablet drawer tabs
    if (this.mobileTabsEl) {
      this.mobileTabsEl.addEventListener('click', (e) => {
        const btn = e.target.closest('.mobile-tab');
        if (!btn) return;
        const tab = btn.dataset.tab;
        this.appEl.dataset.mobileTab = tab;
        this.mobileTabsEl.querySelectorAll('.mobile-tab').forEach((t) => {
          const active = t === btn;
          t.classList.toggle('active', active);
          t.setAttribute('aria-selected', String(active));
        });
      });
    }

    // Category filter tabs
    if (this.categoryTabsEl) {
      this.categoryTabsEl.addEventListener('click', (e) => {
        const btn = e.target.closest('.cat-tab');
        if (!btn) return;
        this.activeCategory = btn.dataset.cat || 'all';
        this.categoryTabsEl.querySelectorAll('.cat-tab').forEach((t) => {
          const active = t === btn;
          t.classList.toggle('active', active);
          t.setAttribute('aria-selected', String(active));
        });
        this._renderSongList();
      });
    }

    // Keyboard shortcuts: 1-9, 0 (+ Q-T in 15-note mode)
    window.addEventListener('keydown', (e) => {
      if (e.repeat || e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return;
      const idx = KEY_BINDINGS.indexOf(e.key.toUpperCase());
      if (idx >= 0 && idx < this.noteCount) {
        this.playTongue(idx, 0.88);
      } else if (e.code === 'Space' && this.activeSong) {
        e.preventDefault();
        this.togglePause();
      }
    });
  }
}

new EtherealDrumApp();
