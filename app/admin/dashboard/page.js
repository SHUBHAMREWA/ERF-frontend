'use client';
import { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { adminAPI, requestAPI } from '@/lib/api';
import { useSocket } from '@/hooks/useSocket';
import { useAuth } from '@/context/AuthContext';
import toast from 'react-hot-toast';
import Link from 'next/link';
import { ThemeToggle } from '@/components/ThemeToggle';

const Map = dynamic(() => import('@/components/LeafletMap'), { 
  ssr: false,
  loading: () => <div className="h-full w-full bg-secondary animate-pulse rounded-3xl" />
});

const TABS = [
  { id: 'overview', label: '📊 Overview' },
  { id: 'live_map', label: '🗺️ Live Operations' },
  { id: 'requests', label: '🆘 SOS Signals' },
  { id: 'erf_team', label: '🦺 Rescue Force' }
];

export default function AdminDashboard() {
  const { user, logout } = useAuth();
  const { socket } = useSocket();
  const [tab, setTab] = useState('overview');
  const [stats, setStats] = useState(null);
  const [requests, setRequests] = useState([]);
  const [erfUsers, setErfUsers] = useState([]);
  const [mapData, setMapData] = useState({ responders: [], requests: [] });
  const [loading, setLoading] = useState(true);
  const [selectedReq, setSelectedReq] = useState(null); // Full request data for details view
  const [erfLocation, setErfLocation] = useState(null); // Real-time location for individual track

  // New ERF form
  const [newERF, setNewERF] = useState({ name: '', email: '', password: '', phone: '' });
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const init = async () => {
      try {
        const [statsRes, requestsRes, erfRes] = await Promise.all([
          adminAPI.getStats(),
          adminAPI.getAllRequests({ limit: 50 }),
          adminAPI.getAllUsers('erf'),
        ]);
        setStats(statsRes.data.data);
        setRequests(requestsRes.data.data || []);
        setErfUsers(erfRes.data.data || []);
      } catch {
        toast.error('Failed to load command data');
      } finally {
        setLoading(false);
      }
    };
    init();
  }, []);

  // Fetch global map data periodically
  useEffect(() => {
    const fetchMap = async () => {
      try {
        const { data } = await adminAPI.getMapData();
        setMapData(data.data);
      } catch {}
    };
    
    fetchMap();
    const interval = setInterval(fetchMap, 10000);
    return () => clearInterval(interval);
  }, []);

  // Individual tracking for selected request
  useEffect(() => {
    if (!socket || !selectedReq) {
      setErfLocation(null);
      return;
    }

    socket.emit('join:tracking', { requestId: selectedReq._id });

    socket.on('erf:location', ({ lat, lng }) => {
      setErfLocation({ lat, lng });
    });

    socket.on('request_status_update', ({ requestId, status }) => {
      if (requestId === selectedReq._id) {
        setSelectedReq(prev => ({ ...prev, status }));
      }
    });

    return () => {
      socket.off('erf:location');
      socket.off('request_status_update');
      socket.emit('leave:tracking', { requestId: selectedReq._id });
    };
  }, [socket, selectedReq?._id]);

  const viewRequestDetails = async (id) => {
    try {
      const { data } = await requestAPI.getRequest(id);
      setSelectedReq(data.data);
      setTab('details');
    } catch {
      toast.error('Failed to load mission details');
    }
  };

  const handleCreateERF = async (e) => {
    e.preventDefault();
    try {
      setCreating(true);
      await adminAPI.createERFUser(newERF);
      toast.success(`ERF account created for ${newERF.name}`);
      setNewERF({ name: '', email: '', password: '', phone: '' });
      const { data } = await adminAPI.getAllUsers('erf');
      setErfUsers(data.data || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create ERF user');
    } finally {
      setCreating(false);
    }
  };

  // Real-time updates for requests list
  useEffect(() => {
    if (!socket) return;

    socket.on('new_request', (req) => {
      setRequests(prev => [req, ...prev]);
      setStats(prev => ({ ...prev, totalRequests: (prev?.totalRequests || 0) + 1, pendingRequests: (prev?.pendingRequests || 0) + 1 }));
    });

    socket.on('request_cancelled', ({ requestId }) => {
      setRequests(prev => prev.map(r => r._id === requestId ? { ...r, status: 'cancelled', cancelledAt: new Date().toISOString() } : r));
      setStats(prev => ({ ...prev, pendingRequests: Math.max(0, (prev?.pendingRequests || 1) - 1) }));
      toast('⚠️ A rescue request was cancelled by the user.', { icon: '⚠️', duration: 6000 });
      if (selectedReq?._id === requestId) {
        setSelectedReq(prev => ({ ...prev, status: 'cancelled', cancelledAt: new Date().toISOString() }));
      }
    });

    return () => {
      socket.off('new_request');
      socket.off('request_cancelled');
    };
  }, [socket, selectedReq?._id]);

  return (
    <div className="min-h-screen bg-background pb-20 transition-colors duration-300">
      {/* Header */}
      <div className="bg-card border-b border-border px-4 py-4 sticky top-0 z-20 glass shadow-sm">
        <div className="flex items-center justify-between max-w-7xl mx-auto">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center border border-primary/20">
              <span className="text-xl">⚙️</span>
            </div>
            <div>
              <h1 className="text-sm font-bold text-foreground capitalize">Command Center</h1>
              <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-bold">Administrator Access</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <button onClick={logout} className="px-4 py-2 bg-secondary text-foreground text-xs font-bold rounded-full border border-border hover:bg-destructive/10 hover:text-destructive transition-all">
              Sign Out
            </button>
          </div>
        </div>

        {/* Dynamic Tabs */}
        <div className="flex gap-2 mt-6 overflow-x-auto no-scrollbar max-w-7xl mx-auto px-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-6 py-2.5 rounded-full text-xs font-black uppercase tracking-widest transition-all border ${
                tab === t.id
                  ? 'bg-primary text-primary-foreground border-primary shadow-lg shadow-primary/20'
                  : 'bg-secondary text-muted-foreground border-border hover:border-primary/30'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 pt-8 max-w-7xl mx-auto">
        {/* Overview Tab */}
        {tab === 'overview' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              { label: 'Total Missions', value: stats?.totalRequests, icon: '🚨', color: 'text-blue-500' },
              { label: 'Pending Signals', value: stats?.pendingRequests, icon: '⏳', color: 'text-amber-500' },
              { label: 'Saved Animals', value: stats?.completedRequests, icon: '🐾', color: 'text-green-500' },
              { label: 'Active Force', value: stats?.totalERF, icon: '🦺', color: 'text-primary' },
            ].map((s) => (
              <div key={s.label} className="bg-card border border-border rounded-3xl p-8 shadow-xl shadow-black/5 group hover:border-primary/20 transition-all">
                <div className="flex items-center justify-between mb-4">
                   <span className="text-3xl">{s.icon}</span>
                   <span className="w-8 h-8 rounded-full bg-primary/5 flex items-center justify-center text-primary group-hover:scale-110 transition-transform">→</span>
                </div>
                <p className={`text-4xl font-black ${s.color}`}>{loading ? '...' : s.value}</p>
                <p className="text-muted-foreground text-[10px] font-black uppercase tracking-[0.2em] mt-2">{s.label}</p>
              </div>
            ))}
          </div>
        )}

        {/* Live Operations Tab (THE MAP) */}
        {tab === 'live_map' && (
          <div className="space-y-6">
            <div className="relative h-[600px] lg:h-[750px] w-full bg-card border border-border rounded-[3rem] overflow-hidden shadow-2xl">
               <Map 
                 center={[22.5937, 78.9629]} 
                 zoom={5} 
                 erfMarkers={mapData.responders}
                 markers={mapData.requests.map(r => ({
                   lat: r.lat,
                   lng: r.lng,
                   label: `${r.animal} Rescue (${r.status})`
                 }))}
               />
               <div className="absolute top-6 left-6 z-[1000] space-y-3">
                  <div className="bg-background/90 backdrop-blur-md px-6 py-3 rounded-2xl border border-border shadow-2xl">
                    <div className="flex items-center gap-3">
                      <div className="w-3 h-3 rounded-full bg-green-500 animate-pulse" />
                      <div>
                        <p className="text-xs font-black uppercase tracking-widest text-foreground">Active Operations</p>
                        <p className="text-[10px] text-muted-foreground font-bold">{mapData.responders.length} Responders • {mapData.requests.length} Requests</p>
                      </div>
                    </div>
                  </div>
               </div>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-8">
               <h3 className="col-span-full text-foreground font-black text-sm uppercase tracking-widest mb-2 px-2">Active Rescue Personnel</h3>
               {mapData.responders.map(erf => (
                 <div key={erf._id} className="bg-card border border-border rounded-2xl p-4 flex items-center justify-between shadow-sm">
                    <div className="flex items-center gap-3">
                       <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center border border-border">
                          <span className="text-lg">🦺</span>
                       </div>
                       <div>
                          <p className="text-sm font-bold text-foreground">{erf.name}</p>
                          <p className={`text-[10px] font-black uppercase ${erf.isAvailable ? 'text-green-500' : 'text-muted-foreground'}`}>
                             {erf.isAvailable ? 'Online & Available' : 'Offline'}
                          </p>
                       </div>
                    </div>
                    <a 
                      href={`https://www.google.com/maps/dir/?api=1&destination=${erf.lat},${erf.lng}`}
                      target="_blank" rel="noopener noreferrer"
                      className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary hover:bg-primary hover:text-white transition-all"
                    >
                      📍
                    </a>
                 </div>
               ))}
            </div>
          </div>
        )}

        {/* SOS Signals Tab */}
        {tab === 'requests' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {requests.map((req) => (
              <div key={req._id} className="bg-card border border-border rounded-3xl p-6 shadow-xl shadow-black/5 hover:border-primary/30 transition-all flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center gap-2">
                       <div className={`w-2 h-2 rounded-full ${req.status === 'pending' ? 'bg-destructive animate-ping' : req.status === 'cancelled' ? 'bg-muted-foreground' : 'bg-green-500'}`} />
                       <p className="text-foreground font-black text-lg tracking-tight capitalize">{req.type?.replace(/_/g, ' ')}</p>
                    </div>
                    <span className={`px-3 py-1 text-[10px] font-bold rounded-full border uppercase tracking-widest ${
                      req.status === 'cancelled' ? 'bg-destructive/10 text-destructive border-destructive/20' : 'bg-secondary text-muted-foreground border-border'
                    }`}>
                      {req.status}
                    </span>
                  </div>
                  <p className="text-muted-foreground text-xs line-clamp-2 leading-relaxed italic">"{req.description}"</p>
                  <div className="mt-6 p-4 bg-background/50 rounded-2xl border border-border space-y-3">
                    <div className="flex items-center gap-3">
                       <span className="text-lg">👤</span>
                       <div>
                          <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">Requested By</p>
                          <p className="text-xs font-bold text-foreground">{req.user?.name || req.userInfo?.name}</p>
                       </div>
                    </div>
                  </div>
                </div>
                <div className="mt-6 flex items-center gap-2">
                   <button 
                    onClick={() => viewRequestDetails(req._id)}
                    className="flex-1 py-3 bg-secondary text-foreground text-xs font-black rounded-xl border border-border hover:bg-secondary/80 transition-all uppercase tracking-widest"
                   >
                     View Mission 🛰️
                   </button>
                   <a 
                     href={`https://www.google.com/maps/dir/?api=1&destination=${req.userLocation?.lat},${req.userLocation?.lng}`}
                     target="_blank" rel="noopener noreferrer"
                     className="px-4 py-3 bg-primary text-white text-xs font-black rounded-xl shadow-lg shadow-primary/20 hover:opacity-90 transition-all"
                   >
                     🧭
                   </a>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Individual Mission Control (Details) */}
        {tab === 'details' && selectedReq && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
               <button onClick={() => setTab('requests')} className="text-muted-foreground hover:text-foreground text-xs font-bold uppercase tracking-widest">← Back to Signals</button>
               <h2 className="text-foreground font-black text-sm uppercase tracking-widest">Mission Control: {selectedReq._id.slice(-6).toUpperCase()}</h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
               {/* Map Tracking */}
               <div className="lg:col-span-8 relative h-[500px] bg-card border border-border rounded-[2.5rem] overflow-hidden shadow-2xl">
                  <Map 
                    center={[selectedReq.userLocation?.lat, selectedReq.userLocation?.lng]}
                    zoom={15}
                    markers={[{ lat: selectedReq.userLocation?.lat, lng: selectedReq.userLocation?.lng, label: 'User Location' }]}
                    erfMarkers={erfLocation ? [{ _id: 'assigned', name: 'Assigned Responder', ...erfLocation, type: 'Live Tracking' }] : []}
                  />
                  <div className="absolute bottom-6 right-6 z-[1000]">
                    <div className="bg-background/90 backdrop-blur-md px-4 py-2 rounded-xl border border-border shadow-xl">
                       <p className="text-[10px] font-black uppercase tracking-widest text-foreground flex items-center gap-2">
                         <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                         Live Mission Tracking
                       </p>
                    </div>
                  </div>
               </div>

               {/* History & Status */}
               <div className="lg:col-span-4 space-y-6">
                  <div className="bg-card border border-border rounded-[2rem] p-6 shadow-xl">
                     <h3 className="text-foreground font-black text-xs uppercase tracking-widest mb-4 border-b border-border pb-2">Mission Timeline</h3>
                     <div className="space-y-6 relative before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-[2px] before:bg-border/50">
                        {/* Signal Arrival */}
                        <div className="relative pl-8">
                           <div className="absolute left-0 top-1 w-[24px] h-[24px] bg-destructive/10 border border-destructive/20 rounded-full flex items-center justify-center z-10">
                              <span className="text-[10px]">🚨</span>
                           </div>
                           <p className="text-xs font-black text-foreground uppercase tracking-widest">Signal Received</p>
                           <p className="text-[10px] text-muted-foreground font-bold mt-0.5" suppressHydrationWarning>
                              {new Date(selectedReq.createdAt).toLocaleString()}
                           </p>
                        </div>

                        {/* Interested Responders */}
                        {(selectedReq.interestedERFDetails || []).map((erf, i) => (
                           <div key={i} className="relative pl-8">
                              <div className="absolute left-0 top-1 w-[24px] h-[24px] bg-primary/10 border border-primary/20 rounded-full flex items-center justify-center z-10">
                                 <span className="text-[10px]">🦺</span>
                              </div>
                              <p className="text-xs font-bold text-foreground">{erf.name} responded</p>
                              <p className="text-[10px] text-muted-foreground mt-0.5" suppressHydrationWarning>
                                 {new Date(erf.respondedAt).toLocaleTimeString()}
                              </p>
                           </div>
                        ))}

                        {/* Confirmation */}
                        {selectedReq.acceptedAt && (
                           <div className="relative pl-8">
                              <div className="absolute left-0 top-1 w-[24px] h-[24px] bg-green-500 text-white rounded-full flex items-center justify-center z-10">
                                 <span className="text-[10px]">✅</span>
                              </div>
                              <p className="text-xs font-black text-green-500 uppercase tracking-widest">Responder Confirmed</p>
                              <p className="text-[10px] text-muted-foreground font-bold mt-0.5" suppressHydrationWarning>
                                 {new Date(selectedReq.acceptedAt).toLocaleTimeString()}
                              </p>
                              <p className="text-[10px] text-foreground font-bold mt-1 bg-secondary/50 px-2 py-1 rounded w-fit">
                                 Mission assigned to {selectedReq.erfInfo?.name}
                              </p>
                           </div>
                        )}

                        {/* Final Completion */}
                        {selectedReq.completedAt && (
                           <div className="relative pl-8">
                              <div className="absolute left-0 top-1 w-[24px] h-[24px] bg-blue-500 text-white rounded-full flex items-center justify-center z-10">
                                 <span className="text-[10px]">🏆</span>
                              </div>
                              <p className="text-xs font-black text-blue-500 uppercase tracking-widest">Mission Completed</p>
                              <p className="text-[10px] text-muted-foreground font-bold mt-0.5" suppressHydrationWarning>
                                 {new Date(selectedReq.completedAt).toLocaleString()}
                              </p>
                           </div>
                        )}

                        {/* Cancellation */}
                        {selectedReq.status === 'cancelled' && (
                           <div className="relative pl-8">
                              <div className="absolute left-0 top-1 w-[24px] h-[24px] bg-destructive text-white rounded-full flex items-center justify-center z-10">
                                 <span className="text-[10px]">✕</span>
                              </div>
                              <p className="text-xs font-black text-destructive uppercase tracking-widest">Mission Cancelled</p>
                              <p className="text-[10px] text-muted-foreground font-bold mt-0.5" suppressHydrationWarning>
                                 {selectedReq.cancelledAt ? new Date(selectedReq.cancelledAt).toLocaleString() : 'Just now'}
                              </p>
                              {selectedReq.cancellationReason && (
                                <p className="text-[10px] text-destructive/70 font-bold mt-1 bg-destructive/5 px-2 py-1 rounded w-fit italic">
                                   Reason: {selectedReq.cancellationReason}
                                </p>
                              )}
                           </div>
                        )}
                     </div>
                  </div>

                  <div className="bg-card border border-border rounded-[2rem] p-6 shadow-xl">
                     <h3 className="text-foreground font-black text-xs uppercase tracking-widest mb-4 border-b border-border pb-2">User Details</h3>
                     <div className="space-y-3">
                        <div className="flex items-center gap-3 bg-secondary/30 p-3 rounded-xl border border-border/50">
                           <span className="text-lg">👤</span>
                           <div>
                              <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest">Requester</p>
                              <p className="text-xs font-bold text-foreground">{selectedReq.userInfo?.name}</p>
                           </div>
                        </div>
                        <div className="flex items-center gap-3 bg-secondary/30 p-3 rounded-xl border border-border/50">
                           <span className="text-lg">📞</span>
                           <div>
                              <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest">Phone</p>
                              <p className="text-xs font-bold text-foreground">{selectedReq.userInfo?.phone}</p>
                           </div>
                        </div>
                     </div>
                  </div>

                  {/* Photos Section for Admin */}
                  {selectedReq.photos && selectedReq.photos.length > 0 && (
                    <div className="bg-card border border-border rounded-[2rem] p-6 shadow-xl">
                       <h3 className="text-foreground font-black text-xs uppercase tracking-widest mb-4 border-b border-border pb-2">Rescue Scene Photos</h3>
                       <div className="grid grid-cols-2 gap-3">
                          {selectedReq.photos.map((p, i) => (
                             <img key={i} src={p} alt="Rescue Scene" className="w-full h-32 rounded-2xl object-cover border border-border shadow-sm hover:scale-105 transition-transform cursor-pointer" />
                          ))}
                       </div>
                    </div>
                  )}
               </div>
            </div>
          </div>
        )}

        {/* Rescue Force Management Tab */}
        {tab === 'erf_team' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Create Form */}
            <div className="lg:col-span-4 bg-card border border-border rounded-[2.5rem] p-8 shadow-2xl lg:sticky lg:top-40">
              <h3 className="text-foreground font-black text-lg mb-6 uppercase tracking-widest">Deploy New Responder</h3>
              <form onSubmit={handleCreateERF} className="space-y-4">
                {[
                  { name: 'name', placeholder: 'FULL NAME', type: 'text' },
                  { name: 'email', placeholder: 'EMAIL ADDRESS', type: 'email' },
                  { name: 'phone', placeholder: 'PHONE NUMBER', type: 'tel' },
                  { name: 'password', placeholder: 'ASSIGN PASSWORD', type: 'password' },
                ].map((f) => (
                  <input
                    key={f.name}
                    type={f.type}
                    placeholder={f.placeholder}
                    value={newERF[f.name]}
                    onChange={(e) => setNewERF({ ...newERF, [f.name]: e.target.value })}
                    className="w-full px-5 py-4 bg-background border border-border rounded-2xl text-foreground placeholder:text-muted-foreground/40 text-xs font-bold focus:outline-none focus:border-primary transition-all"
                    required={f.name !== 'phone'}
                  />
                ))}
                <button
                  type="submit"
                  disabled={creating}
                  className="w-full py-4 bg-primary hover:bg-primary/90 disabled:opacity-50 text-primary-foreground font-black rounded-2xl text-xs uppercase tracking-[0.2em] shadow-lg shadow-primary/20 transition-all mt-4"
                >
                  {creating ? 'DEPLOYING...' : 'DEPLOY RESPONDER 🦺'}
                </button>
              </form>
            </div>

            {/* Force List */}
            <div className="lg:col-span-8 space-y-4">
               <h3 className="text-foreground font-black text-sm uppercase tracking-widest mb-2 px-2">Rescue Force Roster ({erfUsers.length})</h3>
               <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {erfUsers.map((erf) => (
                  <div key={erf._id} className="bg-card border border-border rounded-3xl p-6 shadow-xl shadow-black/5 group hover:border-primary/20 transition-all">
                    <div className="flex items-center gap-4 mb-4">
                      <div className="w-12 h-12 rounded-full bg-secondary flex items-center justify-center border border-border group-hover:scale-110 transition-transform">
                         <span className="text-xl">🦺</span>
                      </div>
                      <div>
                        <p className="text-foreground font-bold text-base capitalize">{erf.name}</p>
                        <p className="text-muted-foreground text-[10px] font-bold uppercase tracking-widest">{erf.email}</p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-4 border-t border-border">
                       <span className={`text-[10px] font-black px-3 py-1 rounded-full border uppercase tracking-widest ${erf.isActive ? 'bg-green-500/10 text-green-500 border-green-500/20' : 'bg-destructive/10 text-destructive border-destructive/20'}`}>
                         {erf.isActive ? 'ACTIVE DUTY' : 'INACTIVE'}
                       </span>
                       <p className="text-muted-foreground text-[10px] font-bold">{erf.phone || 'No Contact'}</p>
                    </div>
                  </div>
                ))}
               </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
