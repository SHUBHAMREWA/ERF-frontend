'use client';
import { useEffect, useState } from 'react';

// ─── Shared AudioContext (module-level, persists across renders) ───
let _audioCtx = null;

export function unlockAudio() {
  if (_audioCtx) return true;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return false;
    _audioCtx = new Ctx();
    // Play 0-volume buffer to fully unlock autoplay policy
    const buf = _audioCtx.createBuffer(1, 1, 22050);
    const src = _audioCtx.createBufferSource();
    src.buffer = buf;
    src.connect(_audioCtx.destination);
    src.start(0);
    console.log('🔓 AudioContext unlocked, state:', _audioCtx.state);
    return true;
  } catch (e) {
    console.warn('unlockAudio failed:', e.message);
    return false;
  }
}

/**
 * Play emergency beeps. 
 * mode: 'alert' = 3 urgent beeps (for ERF), 'accepted' = 2 gentle beeps (for user)
 */
export function playEmergencySound(mode = 'alert') {
  if (!_audioCtx) return;

  // Get preferred sound type from localStorage
  const soundType = localStorage.getItem('erf_alert_sound_type') || 'siren';

  const doPlay = () => {
    const t = _audioCtx.currentTime;
    
    if (mode === 'accepted') {
      // Gentle confirmation for user
      const osc = _audioCtx.createOscillator();
      const gain = _audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, t);
      osc.frequency.exponentialRampToValueAtTime(880, t + 0.1);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.3, t + 0.05);
      gain.gain.linearRampToValueAtTime(0, t + 0.2);
      osc.connect(gain);
      gain.connect(_audioCtx.destination);
      osc.start(t);
      osc.stop(t + 0.2);
      return;
    }

    if (mode === 'taken') {
       // Request taken by others (Descending)
       const osc = _audioCtx.createOscillator();
       const gain = _audioCtx.createGain();
       osc.frequency.setValueAtTime(440, t);
       osc.frequency.linearRampToValueAtTime(220, t + 0.4);
       gain.gain.setValueAtTime(0.4, t);
       gain.gain.linearRampToValueAtTime(0, t + 0.4);
       osc.connect(gain); gain.connect(_audioCtx.destination);
       osc.start(); osc.stop(t + 0.4);
       return;
    }

    // Emergency Alert Patterns
    if (soundType === 'siren') {
      // Classic High-Low Siren
      for (let i = 0; i < 4; i++) {
        const start = t + i * 0.5;
        const osc = _audioCtx.createOscillator();
        const gain = _audioCtx.createGain();
        osc.frequency.setValueAtTime(i % 2 === 0 ? 800 : 600, start);
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(0.6, start + 0.05);
        gain.gain.setValueAtTime(0.6, start + 0.4);
        gain.gain.linearRampToValueAtTime(0, start + 0.45);
        osc.connect(gain); gain.connect(_audioCtx.destination);
        osc.start(start); osc.stop(start + 0.45);
      }
    } else if (soundType === 'pulse') {
      // Rapid Pulse
      for (let i = 0; i < 8; i++) {
        const start = t + i * 0.15;
        const osc = _audioCtx.createOscillator();
        const gain = _audioCtx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = 1000;
        gain.gain.setValueAtTime(0.5, start);
        gain.gain.linearRampToValueAtTime(0, start + 0.1);
        osc.connect(gain); gain.connect(_audioCtx.destination);
        osc.start(start); osc.stop(start + 0.1);
      }
    } else if (soundType === 'beeps') {
      // Standard Triple Beep
      for (let i = 0; i < 3; i++) {
        const start = t + i * 0.3;
        const osc = _audioCtx.createOscillator();
        const gain = _audioCtx.createGain();
        osc.frequency.value = 1200;
        gain.gain.setValueAtTime(0.6, start);
        gain.gain.linearRampToValueAtTime(0, start + 0.2);
        osc.connect(gain); gain.connect(_audioCtx.destination);
        osc.start(start); osc.stop(start + 0.2);
      }
    } else {
      // 'radar' - Sweeping sound
      const osc = _audioCtx.createOscillator();
      const gain = _audioCtx.createGain();
      osc.frequency.setValueAtTime(200, t);
      osc.frequency.exponentialRampToValueAtTime(2000, t + 1);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.5, t + 0.1);
      gain.gain.linearRampToValueAtTime(0, t + 1);
      osc.connect(gain); gain.connect(_audioCtx.destination);
      osc.start(t); osc.stop(t + 1);
    }
  };

  if (_audioCtx.state === 'suspended') {
    _audioCtx.resume().then(doPlay).catch(console.warn);
  } else {
    doPlay();
  }
}

/**
 * One-time banner shown to ERF or User to unlock audio.
 * storageKey should be unique per role to avoid conflicts.
 */
export function SoundEnableBanner({ storageKey = 'erf_audio_v2', label = 'Emergency Alert Sound' }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const checkVisibility = () => {
      const isSoundEnabled = localStorage.getItem('erf_sound_enabled') !== 'false';
      const isUnlocked = localStorage.getItem(storageKey);
      
      if (isSoundEnabled && !isUnlocked) {
        setVisible(true);
      } else {
        setVisible(false);
      }
    };

    checkVisibility();
    window.addEventListener('storage', checkVisibility);
    return () => window.removeEventListener('storage', checkVisibility);
  }, [storageKey]);

  if (!visible) return null;

  const handleEnable = () => {
    unlockAudio();

    // Play a short confirmation beep
    setTimeout(() => {
      if (_audioCtx) {
        const osc = _audioCtx.createOscillator();
        const gain = _audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 880;
        gain.gain.setValueAtTime(0.4, _audioCtx.currentTime);
        gain.gain.linearRampToValueAtTime(0, _audioCtx.currentTime + 0.35);
        osc.connect(gain);
        gain.connect(_audioCtx.destination);
        osc.start();
        osc.stop(_audioCtx.currentTime + 0.35);
      }
    }, 50);

    localStorage.setItem(storageKey, '1');
    setVisible(false);
  };

  return (
    <div className="mx-4 mt-4 flex items-center justify-between gap-3 bg-yellow-500/10 border border-yellow-500/40 rounded-2xl px-4 py-3">
      <div className="flex items-center gap-3">
        <span className="text-2xl animate-bounce">🔔</span>
        <div>
          <p className="text-yellow-500 font-black text-xs uppercase tracking-wider">{label}</p>
          <p className="text-muted-foreground text-[10px] font-medium mt-0.5">
            Tap once to enable alert sounds for this device
          </p>
        </div>
      </div>
      <button
        onClick={handleEnable}
        className="shrink-0 px-4 py-2.5 bg-yellow-500 text-black text-[10px] font-black uppercase tracking-wider rounded-xl hover:bg-yellow-400 active:scale-95 transition-all shadow-lg shadow-yellow-500/30"
      >
        Enable 🔊
      </button>
    </div>
  );
}
