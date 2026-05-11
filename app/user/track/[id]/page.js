'use client';
import { useState, useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import { useParams, useRouter } from 'next/navigation';
import { requestAPI } from '@/lib/api';
import { useSocket } from '@/hooks/useSocket';
import { useAuth } from '@/context/AuthContext';
import toast from 'react-hot-toast';
import { ThemeToggle } from '@/components/ThemeToggle';
import { playEmergencySound } from '@/components/SoundEnableBanner';

const Map = dynamic(() => import('@/components/LeafletMap'), { 
  ssr: false,
  loading: () => <div className="h-full w-full bg-secondary animate-pulse" />
});

const STATUS_INFO = {
  pending: { label: '⏳ Signal Broadcasted. Waiting for ERF...', color: 'text-yellow-500', bg: 'bg-yellow-500/10' },
  accepted: { label: '✅ Responder Assigned. En Route!', color: 'text-primary', bg: 'bg-primary/10' },
  in_progress: { label: '🚗 Responder Arrived at Scene', color: 'text-green-500', bg: 'bg-green-500/10' },
  completed: { label: '🎉 Mission Successfully Completed', color: 'text-green-500', bg: 'bg-green-500/10' },
  cancelled: { label: '❌ Request Deactivated', color: 'text-muted-foreground', bg: 'bg-muted/10' },
};

export default function TrackPage() {
  const { id } = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const { socket } = useSocket();
  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [erfLocation, setErfLocation] = useState(null);
  const [eta, setEta] = useState(null);
  const [confirming, setConfirming] = useState(null); // erfId being confirmed
  const watchIdRef = useRef(null);

  // Initial Fetch Effect
  useEffect(() => {
    const fetch = async () => {
      try {
        const { data } = await requestAPI.getRequest(id);
        setRequest(data.data);
      } catch {
        toast.error('Mission data lost');
        router.replace('/user/dashboard');
      } finally {
        setLoading(false);
      }
    };
    fetch();
  }, [id, router]);

  // Socket events
  useEffect(() => {
    if (!socket || !request) return;

    socket.emit('join:tracking', { requestId: id });

    socket.on('erf:location', ({ lat, lng }) => {
      setErfLocation({ lat, lng });
    });

    socket.on('request_status_update', ({ requestId, status }) => {
      if (requestId === id) {
        setRequest((prev) => ({ ...prev, status }));
        toast(STATUS_INFO[status]?.label || `Status Updated: ${status}`, { icon: '📢' });
      }
    });

    socket.on('erf:eta', ({ eta: etaVal, message }) => {
      setEta({ time: etaVal, message });
    });

    // New ERF person responded to this request — update interested list
    socket.on('erf_responded', ({ requestId, erfResponder, totalResponders }) => {
      if (requestId?.toString() !== id?.toString()) return;
      setRequest((prev) => {
        if (!prev) return prev;
        const exists = prev.interestedERFDetails?.some(e => e.erfId?.toString() === erfResponder.erfId?.toString());
        if (exists) return prev;
        return {
          ...prev,
          interestedERFDetails: [...(prev.interestedERFDetails || []), erfResponder],
        };
      });
      playEmergencySound('accepted');
      toast(`🦺 ${erfResponder.name || 'An ERF responder'} is available to help! Tap to select.`, {
        duration: 8000,
        style: { background: '#1d4ed8', color: '#fff', fontWeight: '900' },
        icon: '🦺',
      });
    });

    // User's own request got accepted (after they confirm)
    socket.on('request_accepted', (data) => {
      if (data._id?.toString() === id?.toString()) {
        setRequest(data);
        playEmergencySound('accepted');
        toast.success('✅ Responder confirmed and on the way!');
      }
    });

    return () => {
      socket.off('erf:location');
      socket.off('request_status_update');
      socket.off('erf:eta');
      socket.off('erf_responded');
      socket.off('request_accepted');
      socket.emit('leave:tracking', { requestId: id });
    };
  }, [socket, request, id]);

  // Effect for user's own location sharing
  useEffect(() => {
    if (!socket || !request || !id) return;
    if (navigator.geolocation && ['accepted', 'in_progress'].includes(request.status)) {
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          socket.emit('user:location_update', {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            requestId: id,
          });
        },
        null,
        { enableHighAccuracy: true, maximumAge: 3000 }
      );
    }
    return () => {
      if (watchIdRef.current) navigator.geolocation.clearWatch(watchIdRef.current);
    };
  }, [socket, request?.status, id]);

  // ─── Confirm a specific ERF person ──────────────────────────────────
  const handleConfirmERF = async (erfId) => {
    try {
      setConfirming(erfId);
      const { data } = await requestAPI.confirmERF(id, erfId);
      setRequest(data.data);
      toast.success('✅ Responder confirmed! They are on the way.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to confirm responder');
    } finally {
      setConfirming(null);
    }
  };

  const handleCancelRequest = async () => {
    if (!window.confirm('Are you sure you want to cancel this rescue request?')) return;
    try {
      const { data } = await requestAPI.updateStatus(id, { status: 'cancelled' });
      setRequest(data.data);
      toast.success('Request cancelled successfully');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to cancel request');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-4">
        <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin shadow-lg shadow-primary/20" />
        <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground animate-pulse">Initializing Interface...</p>
      </div>
    );
  }

  const statusInfo = STATUS_INFO[request?.status] || {};
  const interestedERF = request?.interestedERFDetails || [];

  return (
    <div className="min-h-screen bg-background flex flex-col transition-colors duration-300">
      {/* Header */}
      <div className="bg-card border-b border-border px-4 py-4 flex items-center justify-between sticky top-0 z-20 glass">
        <div className="flex items-center gap-3">
          <button onClick={() => router.replace('/user/dashboard')} className="text-muted-foreground hover:text-foreground text-xl">←</button>
          <div>
            <h1 className="text-sm font-black text-foreground tracking-tight">MISSION STATUS</h1>
            <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest">{request?.type?.replace(/_/g, ' ')}</p>
          </div>
        </div>
        <ThemeToggle />
      </div>

      {/* Status Banner */}
      <div className={`px-4 py-4 ${statusInfo.bg} border-b border-border/50 backdrop-blur-sm z-10`}>
        <div className="flex items-center gap-3">
           <div className={`h-2 w-2 rounded-full bg-current ${statusInfo.color} animate-pulse`} />
           <p className={`font-black text-xs uppercase tracking-tighter ${statusInfo.color}`}>{statusInfo.label}</p>
        </div>
        {eta && (
          <div className="mt-3 flex items-center gap-2 bg-background/40 p-2 rounded-lg border border-border/40 inline-flex">
            <span className="text-xs">🕐</span>
            <p className="text-foreground text-[10px] font-bold uppercase tracking-widest">ETA: {eta.time} — {eta.message}</p>
          </div>
        )}
      </div>

      {/* Map Section */}
      <div className="flex-1 relative bg-secondary/20" style={{ minHeight: '300px' }}>
         <Map 
            center={[request?.userLocation?.lat || 20.5937, request?.userLocation?.lng || 78.9629]}
            zoom={15}
            markers={[
              { lat: request?.userLocation?.lat, lng: request?.userLocation?.lng, label: 'Your Location' }
            ]}
            erfMarkers={erfLocation ? [{ _id: 'assigned', name: 'Responder', ...erfLocation, type: 'En Route' }] : []}
         />
         <div className="absolute inset-0 pointer-events-none shadow-[inset_0_0_80px_rgba(0,0,0,0.1)] z-[1000]" />
      </div>

      {/* ── PENDING: Show available ERF responders to select ── */}
      {request?.status === 'pending' && (
        <div className="bg-card border-t border-border p-6 rounded-t-[2.5rem] shadow-[0_-10px_30px_rgba(0,0,0,0.1)] z-20 max-h-[60vh] overflow-y-auto">
          {interestedERF.length === 0 ? (
            <div className="text-center py-8">
              <div className="w-14 h-14 border-[4px] border-primary/20 border-t-primary rounded-full animate-spin mx-auto mb-5 shadow-xl shadow-primary/5" />
              <p className="text-foreground font-black text-sm tracking-tight">BROADCASTING SOS SIGNAL...</p>
              <p className="text-muted-foreground text-[10px] font-bold mt-2 uppercase tracking-[0.2em] opacity-60">Waiting for ERF responders to respond</p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-foreground font-black text-sm uppercase tracking-wider">🦺 Available Responders</h2>
                <span className="bg-primary/10 text-primary text-[10px] font-black px-3 py-1 rounded-full border border-primary/20">
                  {interestedERF.length} Ready
                </span>
              </div>
              <p className="text-muted-foreground text-[10px] font-bold uppercase tracking-widest mb-4 opacity-60">
                Select a responder to confirm them for your rescue
              </p>
              <div className="space-y-3">
                {interestedERF.map((erf, i) => (
                  <div key={erf.erfId || i} className="bg-secondary/50 border border-border rounded-2xl p-4 flex items-center justify-between gap-3 hover:border-primary/40 transition-all">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center border border-primary/20">
                        <span className="text-lg">🦺</span>
                      </div>
                      <div>
                        <p className="text-foreground font-black text-sm">{erf.name || 'ERF Responder'}</p>
                        {erf.phone && <p className="text-muted-foreground text-[10px] font-bold mt-0.5">{erf.phone}</p>}
                        <p className="text-muted-foreground/50 text-[9px] font-bold uppercase tracking-widest mt-1" suppressHydrationWarning>
                          Responded {erf.respondedAt ? new Date(erf.respondedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => handleConfirmERF(erf.erfId)}
                      disabled={confirming === erf.erfId}
                      className="shrink-0 px-4 py-2.5 bg-primary text-primary-foreground text-[10px] font-black uppercase tracking-wider rounded-xl hover:opacity-90 active:scale-95 disabled:opacity-50 transition-all shadow-lg shadow-primary/20"
                    >
                      {confirming === erf.erfId ? '⏳ Confirming...' : '✅ Select'}
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* Cancel Request Button */}
          <div className="mt-6 pt-4 border-t border-border">
            <button
              onClick={handleCancelRequest}
              className="w-full py-3 bg-secondary/50 text-muted-foreground hover:bg-destructive/10 hover:text-destructive border border-border hover:border-destructive/30 rounded-xl font-bold text-xs uppercase tracking-widest transition-all"
            >
              Cancel Rescue Request
            </button>
          </div>
        </div>
      )}

      {/* ── ACCEPTED: Show assigned ERF info ── */}
      {request?.erfPerson && request?.status !== 'pending' && (
        <div className="bg-card border-t border-border p-6 rounded-t-[2.5rem] shadow-[0_-10px_30px_rgba(0,0,0,0.1)] z-20">
          <p className="text-[10px] text-muted-foreground font-black uppercase tracking-widest mb-3 opacity-60">Your Assigned Responder</p>
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-primary/10 rounded-2xl flex items-center justify-center border border-primary/20 shadow-inner">
              <span className="text-2xl">🦺</span>
            </div>
            <div className="flex-1">
              <p className="text-foreground font-black text-lg tracking-tight leading-none">{request.erfInfo?.name || request.erfPerson?.name}</p>
              <p className="text-muted-foreground text-xs font-bold mt-1 uppercase tracking-widest opacity-60">Field Responder</p>
            </div>
            {(request.erfInfo?.phone || request.erfPerson?.phone) && (
              <a
                href={`tel:${request.erfInfo?.phone || request.erfPerson?.phone}`}
                className="w-12 h-12 bg-green-500 text-white rounded-2xl flex items-center justify-center shadow-lg shadow-green-500/30 hover:scale-110 active:scale-95 transition-all"
              >
                📞
              </a>
            )}
          </div>
          {erfLocation && (
            <div className="mt-4 flex items-center gap-2 px-3 py-1 bg-secondary rounded-full border border-border w-fit">
              <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-ping" />
              <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest leading-none" suppressHydrationWarning>
                Live Tracking • {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
          )}

          {/* OTP Section for Completion */}
          {request.status !== 'completed' && request.status !== 'cancelled' && (
            <div className="mt-6 p-4 bg-primary/5 border border-primary/20 rounded-2xl">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[10px] text-primary font-black uppercase tracking-widest opacity-80">Completion OTP</p>
                  <p className="text-muted-foreground text-[9px] font-medium leading-tight mt-1 max-w-[180px]">
                    Share this code with the responder only when the rescue is done.
                  </p>
                </div>
                <div className="bg-primary text-primary-foreground px-4 py-2 rounded-xl text-lg font-black tracking-[0.2em] shadow-lg shadow-primary/20 border border-white/10">
                  {request.otp}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
