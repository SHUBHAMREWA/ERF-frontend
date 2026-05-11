'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/hooks/useSocket';
import { requestAPI, erfAPI } from '@/lib/api';
import toast from 'react-hot-toast';
import { ThemeToggle } from '@/components/ThemeToggle';
import { SoundEnableBanner, playEmergencySound } from '@/components/SoundEnableBanner';
import { usePushNotifications } from '@/hooks/usePushNotifications';

const Map = dynamic(() => import('@/components/LeafletMap'), { 
  ssr: false,
  loading: () => <div className="h-full w-full bg-secondary animate-pulse rounded-[2rem]" />
});

const statusColors = {
  pending: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
  accepted: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
  in_progress: 'bg-orange-500/20 text-orange-400 border-orange-500/30',
  completed: 'bg-green-500/20 text-green-400 border-green-500/30',
  cancelled: 'bg-muted text-muted-foreground border-border',
};

const statusLabels = {
  pending: '⏳ Pending',
  accepted: '✅ Accepted',
  in_progress: '🚗 On the way',
  completed: '🎉 Completed',
  cancelled: '❌ Cancelled',
};

export default function UserDashboard() {
  const { user, logout } = useAuth();
  const { socket } = useSocket();
  const router = useRouter();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [erfMarkers, setErfMarkers] = useState([]);

  // Role-based protection
  useEffect(() => {
    if (user && user.role === 'admin') {
      router.replace('/admin/dashboard');
    }
  }, [user, router]);

  // Register push subscription for user
  usePushNotifications();

  useEffect(() => {
    fetchMyRequests();
  }, []);

  // Listen for request_accepted socket event → play sound
  useEffect(() => {
    if (!socket) return;

    socket.on('request_accepted', (data) => {
      // Update request status in list
      setRequests((prev) =>
        prev.map((r) => (r._id === data._id ? { ...r, status: 'accepted' } : r))
      );

      // Play gentle accepted sound
      playEmergencySound('accepted');

      toast('✅ A responder is on the way to you!', {
        duration: 8000,
        style: { background: '#22c55e', color: '#fff', fontWeight: '900', fontSize: '13px' },
        icon: '🦺',
      });
    });

    socket.on('request_status_update', ({ requestId, status }) => {
      setRequests((prev) =>
        prev.map((r) => (r._id === requestId ? { ...r, status } : r))
      );
    });

    return () => {
      socket.off('request_accepted');
      socket.off('request_status_update');
    };
  }, [socket]);

  const fetchMyRequests = async () => {
    try {
      const { data } = await requestAPI.getMyRequests();
      setRequests(data.data || []);
    } catch {
      toast.error('Failed to load your requests');
    } finally {
      setLoading(false);
    }
  };

  // Fetch live responders periodically
  useEffect(() => {
    const fetchResponders = async () => {
      try {
        const { data } = await erfAPI.getAllLocations();
        setErfMarkers(data.data || []);
      } catch (e) {}
    };

    fetchResponders();
    const interval = setInterval(fetchResponders, 10000);
    return () => clearInterval(interval);
  }, []);

  const activeRequest = requests.find((r) => ['pending', 'accepted', 'in_progress'].includes(r.status));

  return (
    <div className="min-h-screen bg-background pb-24 transition-colors duration-300">
      {/* Header */}
      <div className="bg-card border-b border-border px-4 py-4 sticky top-0 z-10 glass">
        <div className="flex items-center justify-between">
          <Link href="/profile" className="flex items-center gap-3 active:scale-95 transition-transform">
            <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center border border-primary/20">
              <span className="text-xl">👤</span>
            </div>
            <div>
              <h1 className="text-sm font-bold text-foreground capitalize">👋 {user?.name?.split(' ')[0]}</h1>
              <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-bold">Rescue Dashboard</p>
            </div>
          </Link>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link href="/settings" className="w-8 h-8 flex items-center justify-center rounded-full bg-secondary border border-border">
               <span className="text-sm">⚙️</span>
            </Link>
          </div>
        </div>
      </div>

      {/* 🔔 Sound Enable Banner for users */}
      <SoundEnableBanner storageKey="user_audio_v1" label="Enable Rescue Alert Sound" />

      <div className="px-4 pt-6 max-w-6xl mx-auto space-y-6">
        {/* Live Responder Map */}
        <div className="relative h-64 lg:h-96 w-full bg-card border border-border rounded-[2.5rem] overflow-hidden shadow-xl shadow-black/5">
           <Map center={[22.5937, 78.9629]} zoom={5} erfMarkers={erfMarkers} />
           <div className="absolute top-4 left-4 z-[1000] bg-background/90 backdrop-blur-md px-4 py-2 rounded-2xl border border-border shadow-sm">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                <p className="text-[10px] font-black uppercase tracking-widest text-foreground">
                  {erfMarkers.length} Responders Active Nearby
                </p>
              </div>
           </div>
        </div>
        {/* Active Request Alert */}
        {activeRequest && (
          <Link href={`/user/track/${activeRequest._id}`}>
            <div className="bg-destructive/10 border border-destructive/30 rounded-2xl p-4 flex items-center justify-between shadow-lg shadow-destructive/5">
              <div>
                <p className="text-destructive font-bold text-xs uppercase tracking-tight">🔴 Active Request</p>
                <p className="text-foreground font-bold text-sm mt-1 capitalize">{activeRequest.type?.replace(/_/g, ' ')}</p>
                <div className="mt-2">
                  <p className={`text-[10px] font-bold px-2 py-0.5 rounded-full border inline-block uppercase ${statusColors[activeRequest.status]}`}>
                    {statusLabels[activeRequest.status]}
                  </p>
                </div>
              </div>
              <span className="text-muted-foreground text-xl">→</span>
            </div>
          </Link>
        )}

        {/* SOS Button */}
        {!activeRequest && (
          <Link href="/user/request">
            <div className="bg-destructive rounded-2xl p-8 text-center shadow-2xl shadow-destructive/20 active:scale-95 transition-all group overflow-hidden relative">
              <div className="absolute inset-0 bg-white/5 opacity-0 group-hover:opacity-100 transition-opacity" />
              <span className="text-6xl block mb-4 group-hover:scale-110 transition-transform duration-300">🆘</span>
              <p className="text-white font-black text-2xl tracking-tighter">EMERGENCY SOS</p>
              <p className="text-white/80 text-xs mt-2 font-medium">Tap to send immediate rescue request</p>
            </div>
          </Link>
        )}

        {/* Past Requests */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-foreground font-black text-sm uppercase tracking-wider">Your Requests</h2>
            <span className="text-[10px] text-muted-foreground font-bold bg-secondary px-2 py-0.5 rounded-full border border-border">
              {requests.length} Total
            </span>
          </div>

          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="bg-secondary/50 rounded-2xl h-24 animate-pulse border border-border" />
              ))}
            </div>
          ) : requests.length === 0 ? (
            <div className="text-center py-20 bg-card/50 rounded-3xl border border-dashed border-border">
              <p className="text-5xl mb-4">📭</p>
              <p className="text-muted-foreground font-bold text-sm">No rescue requests found</p>
              <p className="text-muted-foreground/60 text-[10px] mt-1">Your rescue history will appear here</p>
            </div>
          ) : (
            <div className="space-y-4">
              {requests.map((req) => (
                <Link key={req._id} href={`/user/track/${req._id}`}>
                  <div className="bg-card border border-border rounded-2xl p-5 flex items-center justify-between hover:border-primary/40 hover:shadow-xl hover:shadow-primary/5 transition-all group">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-lg">📍</span>
                        <p className="text-foreground text-sm font-bold capitalize">{req.type?.replace(/_/g, ' ')}</p>
                      </div>
                      <p className="text-muted-foreground text-[11px] mt-1 line-clamp-1 font-medium">{req.description}</p>
                      <p className="text-muted-foreground/50 text-[10px] mt-2 font-bold uppercase tracking-widest" suppressHydrationWarning>
                        {new Date(req.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      <span className={`text-[10px] font-black px-3 py-1 rounded-full border uppercase tracking-wider ${statusColors[req.status]}`}>
                        {statusLabels[req.status]}
                      </span>
                      <span className="text-muted-foreground/30 group-hover:text-primary transition-colors">→</span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
