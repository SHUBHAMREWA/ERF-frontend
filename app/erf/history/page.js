'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { erfAPI } from '@/lib/api';
import toast from 'react-hot-toast';
import { ThemeToggle } from '@/components/ThemeToggle';

export default function ERFHistoryPage() {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    fetchHistory();
  }, []);

  const fetchHistory = async () => {
    try {
      const { data } = await erfAPI.getHistory();
      setHistory(data.data || []);
    } catch {
      toast.error('Failed to load history');
    } finally {
      setLoading(false);
    }
  };

  const statusStyles = {
    completed: 'bg-green-500/10 text-green-500 border-green-500/20',
    cancelled: 'bg-destructive/10 text-destructive border-destructive/20',
  };

  return (
    <div className="min-h-screen bg-background pb-20 transition-colors duration-300">
      {/* Header */}
      <div className="bg-card border-b border-border px-4 py-4 sticky top-0 z-10 glass">
        <div className="flex items-center justify-between max-w-2xl mx-auto">
          <div className="flex items-center gap-3">
            <button onClick={() => router.back()} className="text-muted-foreground hover:text-foreground text-xl">←</button>
            <div>
              <h1 className="text-sm font-black text-foreground tracking-tight uppercase tracking-widest">Mission History</h1>
              <p className="text-[9px] text-muted-foreground font-bold uppercase tracking-widest">Your Past Rescues</p>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </div>

      <div className="px-4 py-6 max-w-2xl mx-auto space-y-4">
        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-32 bg-card border border-border rounded-3xl animate-pulse" />
            ))}
          </div>
        ) : history.length === 0 ? (
          <div className="text-center py-24 bg-secondary/20 rounded-[2.5rem] border border-dashed border-border">
            <p className="text-5xl mb-4">📜</p>
            <p className="font-black text-muted-foreground text-sm uppercase tracking-widest">No missions recorded yet</p>
            <p className="text-muted-foreground/60 text-[10px] mt-2 uppercase tracking-widest font-bold">Your completed missions will appear here</p>
          </div>
        ) : (
          <div className="space-y-4">
            {history.map((req) => (
              <div key={req._id} className="bg-card border border-border rounded-3xl p-5 shadow-sm space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-foreground font-black text-lg tracking-tight capitalize leading-none">
                        {req.type?.replace(/_/g, ' ')}
                      </p>
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase border ${statusStyles[req.status]}`}>
                        {req.status}
                      </span>
                    </div>
                    <p className="text-muted-foreground text-[10px] font-bold mt-1 uppercase tracking-widest">
                      {req.animalType || 'Unknown Animal'}
                    </p>
                  </div>
                  <p className="text-muted-foreground/50 text-[10px] font-black uppercase tracking-widest" suppressHydrationWarning>
                    {new Date(req.createdAt).toLocaleDateString()}
                  </p>
                </div>

                <div className="p-4 bg-secondary/30 rounded-2xl border border-border/50">
                  <p className="text-foreground text-xs leading-relaxed line-clamp-2 italic opacity-80">"{req.description}"</p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-border/50">
                   <div className="flex items-center gap-2">
                     <span className="text-xs">👤</span>
                     <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                       {req.user?.name || 'User'}
                     </p>
                   </div>
                   <Link 
                     href={`/erf/dashboard`} // Since we don't have a detail view, we go to dashboard
                     className="text-primary text-[10px] font-black uppercase tracking-widest hover:underline"
                   >
                     View Detail →
                   </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
