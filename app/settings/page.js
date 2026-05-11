'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ThemeToggle } from '@/components/ThemeToggle';
import toast from 'react-hot-toast';

export default function SettingsPage() {
  const router = useRouter();
  
  // State for settings
  const [settings, setSettings] = useState({
    notifications: true,
    sound: true,
    location: true,
  });

  // Load settings from localStorage on mount
  useEffect(() => {
    const saved = {
      notifications: localStorage.getItem('erf_notifications') !== 'false',
      sound: localStorage.getItem('erf_sound_enabled') !== 'false',
      location: localStorage.getItem('erf_location_sharing') !== 'false',
    };
    setSettings(saved);
  }, []);

  const toggleSetting = (key) => {
    const newVal = !settings[key];
    setSettings(prev => ({ ...prev, [key]: newVal }));
    
    // Save to localStorage
    const storageKeys = {
      notifications: 'erf_notifications',
      sound: 'erf_sound_enabled',
      location: 'erf_location_sharing'
    };
    localStorage.setItem(storageKeys[key], newVal);

    // If sound is disabled, we also clear the unlock keys so it asks again when re-enabled
    if (key === 'sound' && !newVal) {
       localStorage.removeItem('erf_audio_v2');
       localStorage.removeItem('user_audio_v1');
    }

    // Specific logic for notifications
    if (key === 'notifications' && newVal) {
      if ('Notification' in window) {
        Notification.requestPermission();
      }
    }

    toast.success(`${key.charAt(0).toUpperCase() + key.slice(1)} ${newVal ? 'Enabled' : 'Disabled'}`);
    
    // Refresh page or trigger custom event to notify components
    window.dispatchEvent(new Event('storage'));
  };

  return (
    <div className="min-h-screen bg-background pb-20">
      {/* Header */}
      <div className="bg-card border-b border-border px-4 py-4 sticky top-0 z-10 glass">
        <div className="flex items-center justify-between max-w-lg mx-auto">
          <div className="flex items-center gap-3">
            <button onClick={() => router.back()} className="text-muted-foreground hover:text-foreground text-xl">←</button>
            <h1 className="text-sm font-black text-foreground tracking-tight uppercase tracking-widest">Settings</h1>
          </div>
          <ThemeToggle />
        </div>
      </div>

      <div className="px-4 py-8 max-w-lg mx-auto space-y-8">
        <div className="space-y-6">
          <h2 className="text-foreground font-black text-xs uppercase tracking-[0.2em] opacity-50 px-2">App Preferences</h2>
          
          <div className="space-y-3">
            {/* Notifications */}
            <div className="flex items-center justify-between p-6 bg-card border border-border rounded-3xl">
              <div className="flex items-center gap-4">
                <span className="text-2xl">🔔</span>
                <div>
                  <p className="text-sm font-black text-foreground tracking-tight">Push Notifications</p>
                  <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest mt-1">Receive rescue alerts</p>
                </div>
              </div>
              <button 
                onClick={() => toggleSetting('notifications')}
                className={`w-14 h-8 rounded-full transition-all duration-300 relative ${settings.notifications ? 'bg-primary' : 'bg-secondary'}`}
              >
                <div className={`absolute top-1 w-6 h-6 bg-white rounded-full transition-all duration-300 ${settings.notifications ? 'left-7' : 'left-1'}`} />
              </button>
            </div>

            {/* Sound */}
            <div className="flex items-center justify-between p-6 bg-card border border-border rounded-3xl">
              <div className="flex items-center gap-4">
                <span className="text-2xl">🔊</span>
                <div>
                  <p className="text-sm font-black text-foreground tracking-tight">Alert Sounds</p>
                  <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest mt-1">Critical mission audio</p>
                </div>
              </div>
              <button 
                onClick={() => toggleSetting('sound')}
                className={`w-14 h-8 rounded-full transition-all duration-300 relative ${settings.sound ? 'bg-primary' : 'bg-secondary'}`}
              >
                <div className={`absolute top-1 w-6 h-6 bg-white rounded-full transition-all duration-300 ${settings.sound ? 'left-7' : 'left-1'}`} />
              </button>
            </div>

            {/* Location */}
            <div className="flex items-center justify-between p-6 bg-card border border-border rounded-3xl">
              <div className="flex items-center gap-4">
                <span className="text-2xl">📍</span>
                <div>
                  <p className="text-sm font-black text-foreground tracking-tight">Location Sharing</p>
                  <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest mt-1">Enable real-time tracking</p>
                </div>
              </div>
              <button 
                onClick={() => toggleSetting('location')}
                className={`w-14 h-8 rounded-full transition-all duration-300 relative ${settings.location ? 'bg-primary' : 'bg-secondary'}`}
              >
                <div className={`absolute top-1 w-6 h-6 bg-white rounded-full transition-all duration-300 ${settings.location ? 'left-7' : 'left-1'}`} />
              </button>
            </div>
          </div>
        </div>

        {/* Alert Sound Selection */}
        <div className="space-y-6">
          <h2 className="text-foreground font-black text-xs uppercase tracking-[0.2em] opacity-50 px-2">Alert Customization</h2>
          <div className="grid grid-cols-2 gap-3">
            {[
              { id: 'siren', label: '🚨 Siren', desc: 'Classic urgent' },
              { id: 'pulse', label: '📡 Pulse', desc: 'Modern rapid' },
              { id: 'beeps', label: '🔊 Beeps', desc: 'Standard alert' },
              { id: 'radar', label: '🛰️ Radar', desc: 'Sweeping tone' },
            ].map((sound) => {
              const isActive = (typeof window !== 'undefined' ? localStorage.getItem('erf_alert_sound_type') : 'siren') === sound.id || (sound.id === 'siren' && !localStorage.getItem('erf_alert_sound_type'));
              
              return (
                <button
                  key={sound.id}
                  onClick={() => {
                    localStorage.setItem('erf_alert_sound_type', sound.id);
                    const { unlockAudio, playEmergencySound } = require('@/components/SoundEnableBanner');
                    unlockAudio();
                    playEmergencySound('alert');
                    toast.success(`${sound.label} Selected`);
                    setSettings({...settings}); // trigger re-render
                  }}
                  className={`p-4 rounded-3xl border-2 text-left transition-all ${
                    isActive ? 'border-primary bg-primary/5' : 'border-border bg-card'
                  }`}
                >
                  <p className="text-sm font-black text-foreground">{sound.label}</p>
                  <p className="text-[10px] text-muted-foreground font-bold uppercase mt-1">{sound.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Audio Activation Section */}
        <div className="space-y-6">
          <h2 className="text-foreground font-black text-xs uppercase tracking-[0.2em] opacity-50 px-2">System Activation</h2>
          <div className="p-6 bg-primary/5 border border-primary/20 rounded-3xl space-y-4">
            <div className="flex items-center gap-4">
              <span className="text-2xl">⚡</span>
              <div>
                <p className="text-sm font-black text-foreground tracking-tight">Audio System Check</p>
                <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest mt-1">Unlock browser audio manually</p>
              </div>
            </div>
            <button 
              onClick={() => {
                const { unlockAudio, playEmergencySound } = require('@/components/SoundEnableBanner');
                unlockAudio();
                playEmergencySound('alert');
                localStorage.setItem('erf_audio_v2', '1');
                localStorage.setItem('user_audio_v1', '1');
                toast.success('Audio System Activated & Tested!');
                window.dispatchEvent(new Event('storage'));
              }}
              className="w-full py-4 bg-primary text-primary-foreground font-black text-xs uppercase tracking-widest rounded-2xl shadow-lg shadow-primary/20 active:scale-95 transition-all"
            >
              Enable & Test Alert Sound 🔊
            </button>
          </div>
        </div>

        <div className="space-y-6">
          <h2 className="text-foreground font-black text-xs uppercase tracking-[0.2em] opacity-50 px-2">Support</h2>
          <div className="p-6 bg-secondary/30 border border-dashed border-border rounded-3xl text-center">
            <p className="text-xs font-bold text-muted-foreground">Version 2.0.1 (PWA-ERF)</p>
            <p className="text-[10px] font-medium text-muted-foreground/60 mt-1 uppercase tracking-widest">Always up to date via Service Worker</p>
          </div>
        </div>
      </div>
    </div>
  );
}
