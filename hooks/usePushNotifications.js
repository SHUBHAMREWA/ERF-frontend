'use client';
import { useEffect, useRef } from 'react';
import { useAuth } from '@/context/AuthContext';
import { unlockAudio, playEmergencySound } from '@/components/SoundEnableBanner';
import toast from 'react-hot-toast';

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  return Uint8Array.from([...rawData].map((c) => c.charCodeAt(0)));
}

async function sendSubscriptionToBackend(subscription, token) {
  try {
    const apiBase = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001/api').replace('/api', '');
    await fetch(`${apiBase}/api/push/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ subscription }),
    });
  } catch (err) {
    console.error('Subscription error:', err.message);
  }
}

export function usePushNotifications() {
  const { token, user } = useAuth();
  const subscribed = useRef(false);

  // ── Listen for SW → client messages ───────────────────────────
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    const handleMessage = (event) => {
      if (event.data?.type === 'PLAY_EMERGENCY_SOUND') {
        // Try to unlock in case banner hasn't been clicked yet
        unlockAudio();
        const mode = event.data?.payload?.mode || 'alert';
        playEmergencySound(mode);
        toast('🚨 NEW EMERGENCY REQUEST!', {
          duration: 8000,
          style: { background: '#ef4444', color: '#fff', fontWeight: '900', fontSize: '13px' },
        });
      }
      if (event.data?.type === 'PUSH_SUBSCRIPTION_CHANGED' && token) {
        sendSubscriptionToBackend(event.data.subscription, token);
      }
    };

    navigator.serviceWorker.addEventListener('message', handleMessage);
    return () => navigator.serviceWorker.removeEventListener('message', handleMessage);
  }, [token]);

  // ── Register push subscription (works for both ERF and User) ──
  useEffect(() => {
    if (!token || !user || subscribed.current) return;

    const setup = async () => {
      try {
        if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;

        const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
        await navigator.serviceWorker.ready;

        // Check current permission before requesting
        if (Notification.permission === 'denied') {
          console.warn('Push notifications are denied by the user.');
          return;
        }

        const permission = await Notification.requestPermission();
        if (permission !== 'granted') {
          // Only show toast if permission was explicitly denied or dismissed
          // but don't be annoying if it was already granted.
          return;
        }

        const apiBase = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001/api').replace('/api', '');
        const res = await fetch(`${apiBase}/api/push/vapid-public-key`);
        const { publicKey } = await res.json();

        const subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });

        await sendSubscriptionToBackend(subscription.toJSON(), token);
        subscribed.current = true;
        console.log(`✅ Push subscription active for ${user.role}`);
      } catch (err) {
        // Mark as subscribed even on failure to prevent infinite loops in dev
        subscribed.current = true; 
        console.warn('Push setup failed (likely browser push service issue):', err.message);
      }
    };

    setup();
  }, [token, user]);
}
