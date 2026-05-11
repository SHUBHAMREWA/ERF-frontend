'use client';
import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { requestAPI, erfAPI } from '@/lib/api';
import { useSocket } from '@/hooks/useSocket';
import { useAuth } from '@/context/AuthContext';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { SoundEnableBanner, playEmergencySound } from '@/components/SoundEnableBanner';
import toast from 'react-hot-toast';
import { ThemeToggle } from '@/components/ThemeToggle';

const Map = dynamic(() => import('@/components/LeafletMap'), { 
  ssr: false,
  loading: () => <div className="h-full w-full bg-secondary animate-pulse rounded-[2.5rem]" />
});

export default function ERFDashboard() {
  const { user, logout } = useAuth();
  const { socket, connected } = useSocket();

  // 🔔 Auto-register push notifications for ERF persons
  usePushNotifications();

  const [pendingRequests, setPendingRequests] = useState([]);
  const [activeRequest, setActiveRequest] = useState(null);
  const [isAvailable, setIsAvailable] = useState(user?.isAvailable ?? true);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(null);
  const [otpInput, setOtpInput] = useState('');
  const [showOtpInput, setShowOtpInput] = useState(false);
  const [erfMarkers, setErfMarkers] = useState([]);
  const [viewingRequest, setViewingRequest] = useState(null); // Request details modal
  const watchIdRef = useRef(null);
  const generalWatchIdRef = useRef(null);
  const router = useRouter();

  // Role-based protection
  useEffect(() => {
    if (user && user.role === 'admin') {
      router.replace('/admin/dashboard');
    }
  }, [user, router]);

  // Fetch initial data
  useEffect(() => {
    const init = async () => {
      try {
        const [pendingRes, activeRes] = await Promise.all([
          requestAPI.getPending(),
          erfAPI.getActiveRequest(),
        ]);
        setPendingRequests(pendingRes.data.data || []);
        setActiveRequest(activeRes.data.data || null);
      } catch {
        toast.error('Failed to load data');
      } finally {
        setLoading(false);
      }
    };
    init();
  }, []);

  // Socket events
  useEffect(() => {
    if (!socket) return;

    // New request comes in
    socket.on('new_request', (req) => {
      setPendingRequests((prev) => [req, ...prev]);
      playEmergencySound('alert');
      if (navigator.vibrate) navigator.vibrate([300, 100, 300, 100, 600]);
      toast('🚨 NEW EMERGENCY REQUEST!', {
        duration: 8000,
        style: { background: '#ef4444', color: '#fff', fontWeight: '900', fontSize: '13px' },
        icon: '🚨',
      });
    });

    // User confirmed this ERF person — set as active mission
    socket.on('request_authorized', (data) => {
      setActiveRequest(data);
      setPendingRequests((prev) => prev.filter((r) => r._id !== data._id));
      playEmergencySound('alert'); // High priority alert for the selected one
      toast.success('✅ User selected YOU! You are authorized — proceed to rescue!', { 
        duration: 10000,
        style: { background: '#22c55e', color: '#fff', fontWeight: '900' }
      });
      if (navigator.vibrate) navigator.vibrate([100, 50, 100, 50, 500]);
    });

    // User selected someone else
    socket.on('request_taken_by_user', ({ requestId }) => {
      setPendingRequests((prev) => prev.filter((r) => r._id !== requestId));
      playEmergencySound('taken'); // Descending low tone
      toast('❌ This mission was taken by another responder.', {
        duration: 8000,
        style: { background: '#374151', color: '#fff', fontWeight: 'bold' },
        icon: '🚫'
      });
    });

    // Request taken by first accept (legacy)
    socket.on('request_taken', ({ requestId }) => {
      setPendingRequests((prev) => prev.filter((r) => r._id !== requestId));
    });

    // Request cancelled by user
    socket.on('request_cancelled', ({ requestId }) => {
      setPendingRequests((prev) => prev.filter((r) => r._id !== requestId));
      setActiveRequest((prev) => (prev?._id === requestId ? null : prev));
      toast('❌ Rescue request was cancelled by the user.', { icon: '⚠️' });
    });

    return () => {
      socket.off('new_request');
      socket.off('request_authorized');
      socket.off('request_taken_by_user');
      socket.off('request_taken');
      socket.off('request_cancelled');
    };
  }, [socket]);

  // Periodic location update to DB (every 30s) + Fetch all responders
  useEffect(() => {
    const updateDB = async (lat, lng) => {
      try { await erfAPI.updateLocation(lat, lng); } catch (e) {}
    };

    const fetchAllResponders = async () => {
      try {
        const { data } = await erfAPI.getAllLocations();
        setErfMarkers(data.data || []);
      } catch (e) {}
    };

    if (navigator.geolocation) {
      generalWatchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          updateDB(pos.coords.latitude, pos.coords.longitude);
        },
        null,
        { enableHighAccuracy: false, maximumAge: 60000 }
      );
    }

    const interval = setInterval(fetchAllResponders, 10000);
    fetchAllResponders();

    return () => {
      if (generalWatchIdRef.current) navigator.geolocation.clearWatch(generalWatchIdRef.current);
      clearInterval(interval);
    };
  }, []);

  // Start sharing location when there's an active request
  useEffect(() => {
    if (!activeRequest || !socket) return;
    if (!['accepted', 'in_progress'].includes(activeRequest.status)) return;

    socket.emit('join:tracking', { requestId: activeRequest._id });

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        socket.emit('erf:location_update', {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          requestId: activeRequest._id,
        });
      },
      null,
      { enableHighAccuracy: true, maximumAge: 3000 }
    );

    return () => {
      if (watchIdRef.current) navigator.geolocation.clearWatch(watchIdRef.current);
    };
  }, [activeRequest, socket]);

  const handleAccept = async (requestId) => {
    try {
      setAccepting(requestId);
      const { data } = await requestAPI.respond(requestId);
      
      // Update local state immediately so UI reflects "Responded" without reload
      setPendingRequests(prev => prev.map(req => {
        if (req._id === requestId) {
          return {
            ...req,
            interestedERF: [
              ...(req.interestedERF || []),
              { erfId: user._id, respondedAt: new Date().toISOString() }
            ]
          };
        }
        return req;
      }));

      toast('🦺 Response sent! Waiting for user to select you.', {
        duration: 6000,
        style: { background: '#1d4ed8', color: '#fff', fontWeight: '900' },
        icon: '⏳',
      });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to respond');
    } finally {
      setAccepting(null);
    }
  };

  const handleStatusUpdate = async (status) => {
    try {
      const payload = { status };
      if (status === 'completed') {
        if (!otpInput || otpInput.length !== 6) {
          toast.error('Please enter the 6-digit OTP from the user');
          return;
        }
        payload.otp = otpInput;
      }
      await requestAPI.updateStatus(activeRequest._id, payload);
      setActiveRequest((prev) => ({ ...prev, status }));
      if (status === 'completed' || status === 'cancelled') {
        setActiveRequest(null);
        toast.success(status === 'completed' ? '✅ Rescue completed!' : 'Request cancelled');
      }
    } catch {
      toast.error('Failed to update status');
    }
  };

  const toggleAvailability = async () => {
    try {
      await erfAPI.toggleAvailability(!isAvailable);
      setIsAvailable(!isAvailable);
      toast(isAvailable ? 'You are now offline' : '✅ You are now available');
    } catch {
      toast.error('Failed to update availability');
    }
  };

  return (
    <div className="min-h-screen bg-background pb-20 transition-colors duration-300">
      <div className="bg-card border-b border-border px-4 py-4 sticky top-0 z-20 glass shadow-sm">
        <div className="flex items-center justify-between max-w-6xl mx-auto">
          <Link href="/profile" className="flex items-center gap-3 active:scale-95 transition-transform">
            <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center border border-primary/20">
              <span className="text-xl">🦺</span>
            </div>
            <div>
              <h1 className="text-sm font-bold text-foreground capitalize">{user?.name?.split(' ')[0]}</h1>
              <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-bold">ERF Responder</p>
            </div>
          </Link>
          <div className="flex items-center gap-3">
            <button
              onClick={toggleAvailability}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-[10px] font-black uppercase transition-all ${
                isAvailable
                  ? 'bg-green-500/10 text-green-500 border border-green-500/30'
                  : 'bg-secondary text-muted-foreground border border-border'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${isAvailable ? 'bg-green-500 animate-pulse' : 'bg-muted-foreground'}`} />
              {isAvailable ? 'Online' : 'Offline'}
            </button>
            <ThemeToggle />
            <Link href="/settings" className="w-8 h-8 flex items-center justify-center rounded-full bg-secondary border border-border">
               <span className="text-sm">⚙️</span>
            </Link>
          </div>
        </div>
        <div className={`mt-3 text-[10px] font-bold uppercase tracking-widest flex items-center gap-2 max-w-6xl mx-auto ${connected ? 'text-green-500/60' : 'text-destructive/60'}`}>
          <div className={`w-1 h-1 rounded-full ${connected ? 'bg-green-500' : 'bg-destructive animate-ping'}`} />
          {connected ? 'Live Sync Active' : 'Connecting...'}
        </div>
      </div>

      <SoundEnableBanner storageKey="erf_audio_v2" label="Enable Emergency Alert Sound" />

      <div className="px-4 pt-6 max-w-6xl mx-auto">
        {activeRequest ? (
          <div className="bg-primary/5 border border-primary/20 rounded-3xl p-6 shadow-xl shadow-primary/5 space-y-6">
            <div className="flex items-center gap-2">
               <span className="flex h-2 w-2 rounded-full bg-primary animate-ping" />
               <h2 className="text-primary font-black text-xs uppercase tracking-widest">Active Mission</h2>
            </div>
            
            <div className="space-y-4">
              <div>
                 <div className="flex items-center gap-2">
                   <p className="text-foreground text-xl font-black capitalize tracking-tight">{activeRequest.type?.replace(/_/g, ' ')}</p>
                   <span className="px-2 py-0.5 bg-primary/10 text-primary text-[10px] font-bold rounded-full border border-primary/20 capitalize">
                     {activeRequest.animalType || 'Unknown'}
                   </span>
                 </div>
                 <p className="text-muted-foreground text-sm mt-1 leading-relaxed italic">"{activeRequest.description}"</p>
                 {activeRequest.photos && activeRequest.photos.length > 0 && (
                   <div className="flex gap-3 overflow-x-auto no-scrollbar py-3 mt-2">
                     {activeRequest.photos.map((p, i) => (
                       <img key={i} src={p} alt="Rescue Scene" className="w-24 h-24 rounded-2xl object-cover border border-primary/20 shadow-lg" />
                     ))}
                   </div>
                 )}
              </div>

              <div className="relative h-48 w-full bg-secondary rounded-[2rem] overflow-hidden border border-border shadow-inner">
                <Map 
                  center={[activeRequest.userLocation?.lat || 20.5937, activeRequest.userLocation?.lng || 78.9629]}
                  zoom={15}
                  markers={[{ lat: activeRequest.userLocation?.lat, lng: activeRequest.userLocation?.lng, label: 'Rescue Spot' }]}
                />
              </div>

              <div className="p-4 bg-background/50 rounded-2xl border border-border space-y-3">
                <div className="flex items-center gap-3">
                   <span className="text-lg">👤</span>
                   <div>
                      <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">Contact Person</p>
                      <p className="text-xs font-bold text-foreground">{activeRequest.user?.name} • {activeRequest.user?.phone}</p>
                   </div>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${activeRequest.userLocation?.lat},${activeRequest.userLocation?.lng}`}
                target="_blank" rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 w-full py-4 bg-primary text-primary-foreground text-sm font-black rounded-2xl shadow-lg hover:opacity-90 active:scale-[0.98] transition-all uppercase tracking-widest"
              >
                🗺️ Start Navigation
              </a>
              
              {showOtpInput ? (
                <div className="bg-background/50 p-6 rounded-[2rem] border-2 border-primary shadow-2xl space-y-4">
                  <div className="flex items-center justify-between">
                    <p className="text-[10px] text-primary font-black uppercase tracking-widest">Verify Completion OTP</p>
                    <button onClick={() => setShowOtpInput(false)} className="text-muted-foreground text-[10px] font-black uppercase tracking-widest">Cancel</button>
                  </div>
                  <input
                    type="text" maxLength={6} autoFocus value={otpInput}
                    onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ''))}
                    placeholder="ENTER CODE"
                    className="w-full bg-card border border-border rounded-2xl py-5 text-center text-2xl font-black tracking-[0.4em] outline-none focus:border-primary transition-all"
                  />
                  <button onClick={() => handleStatusUpdate('completed')} className="w-full py-4 bg-green-500 text-white text-sm font-black rounded-2xl shadow-lg hover:opacity-90 transition-all uppercase tracking-widest">
                    Verify & Finish Mission ✅
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  {activeRequest.status === 'accepted' && (
                    <button onClick={() => handleStatusUpdate('in_progress')} className="py-4 bg-secondary border border-border text-foreground text-xs font-black rounded-2xl hover:bg-secondary/80 transition-all uppercase tracking-wider">
                      At Location 📍
                    </button>
                  )}
                  <button onClick={() => setShowOtpInput(true)} className="py-4 bg-green-500 text-white text-xs font-black rounded-2xl shadow-lg hover:opacity-90 transition-all uppercase tracking-wider">
                    Finish Mission ✅
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Column: Live Map */}
            <div className="lg:col-span-7 space-y-6 lg:sticky lg:top-32">
              <div className="relative h-[300px] lg:h-[600px] w-full bg-card border border-border rounded-[2.5rem] overflow-hidden shadow-xl shadow-black/5">
                 <Map center={[20.5937, 78.9629]} zoom={5} erfMarkers={erfMarkers} />
                 <div className="absolute top-4 left-4 z-[1000] bg-background/90 backdrop-blur-md px-4 py-2 rounded-2xl border border-border shadow-sm">
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                      <p className="text-[10px] font-black uppercase tracking-widest text-foreground">{erfMarkers.length} Responders Live</p>
                    </div>
                 </div>
              </div>
            </div>

            {/* Right Column: Signals List */}
            <div className="lg:col-span-5 space-y-6">
              <div className="flex items-center justify-between mb-2 px-1">
                <h2 className="text-foreground font-black text-sm uppercase tracking-wider">Pending SOS Signals</h2>
                <span className="bg-destructive/10 text-destructive text-[10px] font-black px-3 py-1 rounded-full border border-destructive/20 animate-pulse">
                  {pendingRequests.length} QUEUED
                </span>
              </div>

              {loading ? (
                <div className="space-y-4">
                  {[1, 2].map((i) => <div key={i} className="bg-secondary/50 h-32 rounded-3xl animate-pulse border border-border" />)}
                </div>
              ) : pendingRequests.length === 0 ? (
                <div className="text-center py-24 bg-card/30 rounded-3xl border border-dashed border-border">
                  <p className="text-6xl mb-4">🛸</p>
                  <p className="font-black text-muted-foreground/60 text-sm uppercase tracking-widest">Scanning for signals...</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4">
                  {pendingRequests.map((req) => {
                    const hasResponded = req.interestedERF?.some(e => (e.erfId?._id || e.erfId)?.toString() === user?._id?.toString());
                    const responseTime = req.interestedERF?.find(e => (e.erfId?._id || e.erfId)?.toString() === user?._id?.toString())?.respondedAt;
                    return (
                      <div key={req._id} className="bg-card border border-border rounded-3xl p-6 shadow-xl shadow-black/5 hover:border-primary/30 transition-all">
                        <div className="flex items-start justify-between mb-5">
                          <div className="space-y-2">
                            <div className="flex items-center gap-2">
                               <div className={`w-2 h-2 rounded-full ${hasResponded ? 'bg-green-500' : 'bg-destructive animate-ping'}`} />
                               <p className="text-foreground font-black text-lg tracking-tight capitalize">{req.type?.replace(/_/g, ' ')}</p>
                               <span className="px-2 py-0.5 bg-secondary text-muted-foreground text-[10px] font-bold rounded-full border border-border capitalize">{req.animalType || 'Unknown'}</span>
                            </div>
                            <p className="text-muted-foreground text-xs line-clamp-2 leading-relaxed font-medium">{req.description}</p>
                            <div className="flex flex-wrap gap-4 pt-2">
                               <p className="text-muted-foreground/60 text-[10px] font-black uppercase tracking-widest">👤 {req.user?.name}</p>
                               <p className="text-muted-foreground/60 text-[10px] font-black uppercase tracking-widest">⏰ {new Date(req.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                               {hasResponded && <p className="text-green-500/80 text-[10px] font-black uppercase tracking-widest">✅ RESPONDED AT {new Date(responseTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>}
                            </div>
                            {req.photos && req.photos.length > 0 && (
                              <div className="flex gap-2 overflow-x-auto no-scrollbar pt-3">
                                {req.photos.map((p, i) => (
                                  <img key={i} src={p} alt="Rescue" className="w-16 h-16 rounded-xl object-cover border border-border flex-shrink-0 shadow-sm cursor-pointer" onClick={() => setViewingRequest(req)} />
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="flex gap-2">
                           <button 
                             onClick={() => setViewingRequest(req)}
                             className="flex-1 py-3 bg-secondary text-foreground text-[10px] font-black rounded-xl border border-border uppercase tracking-widest hover:bg-secondary/80 transition-all"
                           >
                             View Details 🔍
                           </button>
                           <button
                             onClick={() => !hasResponded && handleAccept(req._id)}
                             disabled={accepting === req._id || hasResponded}
                             className={`flex-[2] py-3 font-black rounded-xl text-[10px] tracking-widest uppercase transition-all shadow-lg ${
                               hasResponded ? 'bg-green-500/10 text-green-500 border border-green-500/20 cursor-default' : 'bg-primary text-primary-foreground shadow-primary/20 hover:opacity-90'
                             }`}
                           >
                             {accepting === req._id ? 'SENDING...' : hasResponded ? '📩 RESPONDED' : '🦺 RESPOND'}
                           </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Detailed View Modal */}
      {viewingRequest && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-background/80 backdrop-blur-xl animate-in fade-in duration-300">
          <div className="bg-card border border-border w-full max-w-lg max-h-[90vh] rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col scale-in duration-300">
            {/* Modal Header */}
            <div className="p-6 border-b border-border flex items-center justify-between sticky top-0 bg-card/80 backdrop-blur-md z-10">
              <div>
                <h3 className="text-foreground font-black text-lg uppercase tracking-tight">{viewingRequest.type?.replace(/_/g, ' ')}</h3>
                <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest mt-1">Full Mission Briefing</p>
              </div>
              <button onClick={() => setViewingRequest(null)} className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center text-foreground font-bold border border-border hover:bg-destructive/10 hover:text-destructive transition-all">✕</button>
            </div>

            {/* Modal Content */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Image Gallery */}
              {viewingRequest.photos && viewingRequest.photos.length > 0 && (
                <div className="space-y-3">
                  <p className="text-[10px] text-muted-foreground font-black uppercase tracking-widest">Rescue Scene Evidence</p>
                  <div className="grid grid-cols-1 gap-4">
                    {viewingRequest.photos.map((p, i) => (
                      <img key={i} src={p} alt="Rescue Scene" className="w-full h-64 object-cover rounded-3xl border border-border shadow-xl" />
                    ))}
                  </div>
                </div>
              )}

              {/* Description */}
              <div className="bg-secondary/30 p-5 rounded-3xl border border-border/50">
                 <p className="text-[10px] text-primary font-black uppercase tracking-widest mb-2">Description</p>
                 <p className="text-foreground text-sm leading-relaxed italic">"{viewingRequest.description}"</p>
              </div>

              {/* User Info */}
              <div className="space-y-4">
                 <p className="text-[10px] text-muted-foreground font-black uppercase tracking-widest">Requester Information</p>
                 <div className="grid grid-cols-1 gap-3">
                    <div className="flex items-center gap-3 bg-card border border-border p-4 rounded-2xl">
                       <span className="text-xl">👤</span>
                       <div>
                          <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest">Full Name</p>
                          <p className="text-sm font-black text-foreground">{viewingRequest.user?.name || viewingRequest.userInfo?.name}</p>
                       </div>
                    </div>
                    {(viewingRequest.user?.phone || viewingRequest.userInfo?.phone) && (
                      <a href={`tel:${viewingRequest.user?.phone || viewingRequest.userInfo?.phone}`} className="flex items-center gap-3 bg-green-500/10 border border-green-500/20 p-4 rounded-2xl hover:bg-green-500/20 transition-all">
                         <span className="text-xl">📞</span>
                         <div>
                            <p className="text-[10px] text-green-600 font-bold uppercase tracking-widest">Contact Phone</p>
                            <p className="text-sm font-black text-green-600">{viewingRequest.user?.phone || viewingRequest.userInfo?.phone}</p>
                         </div>
                      </a>
                    )}
                 </div>
              </div>

              {/* Map Preview */}
              <div className="space-y-3">
                 <p className="text-[10px] text-muted-foreground font-black uppercase tracking-widest">Incident Location</p>
                 <div className="h-48 w-full rounded-3xl overflow-hidden border border-border">
                    <Map 
                      center={[viewingRequest.userLocation?.lat, viewingRequest.userLocation?.lng]} 
                      zoom={15} 
                      markers={[{ lat: viewingRequest.userLocation?.lat, lng: viewingRequest.userLocation?.lng, label: 'SOS Location' }]} 
                    />
                 </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-6 border-t border-border bg-secondary/20">
               <button
                 onClick={() => {
                   handleAccept(viewingRequest._id);
                   setViewingRequest(null);
                 }}
                 disabled={accepting === viewingRequest._id || viewingRequest.interestedERF?.some(e => (e.erfId?._id || e.erfId)?.toString() === user?._id?.toString())}
                 className="w-full py-4 bg-primary text-primary-foreground font-black rounded-2xl text-xs uppercase tracking-[0.2em] shadow-lg shadow-primary/20 transition-all hover:scale-[1.02] active:scale-95"
               >
                 {viewingRequest.interestedERF?.some(e => (e.erfId?._id || e.erfId)?.toString() === user?._id?.toString()) ? '📩 RESPONSE ALREADY SENT' : '🦺 ACCEPT THIS MISSION NOW'}
               </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
