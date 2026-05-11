'use client';
import { useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ThemeToggle } from '@/components/ThemeToggle';

export default function ProfilePage() {
  const { user, logout } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!user) {
      router.replace('/');
    }
  }, [user, router]);

  const handleLogout = () => {
    logout();
    router.replace('/');
  };

  if (!user) return null;

  return (
    <div className="min-h-screen bg-background pb-20">
      {/* Header */}
      <div className="bg-card border-b border-border px-4 py-4 sticky top-0 z-10 glass">
        <div className="flex items-center justify-between max-w-lg mx-auto">
          <div className="flex items-center gap-3">
            <button onClick={() => router.back()} className="text-muted-foreground hover:text-foreground text-xl">←</button>
            <h1 className="text-sm font-black text-foreground tracking-tight uppercase tracking-widest">My Profile</h1>
          </div>
          <ThemeToggle />
        </div>
      </div>

      <div className="px-4 py-8 max-w-lg mx-auto space-y-8">
        {/* Avatar Section */}
        <div className="flex flex-col items-center text-center space-y-4">
          <div className="w-24 h-24 bg-primary/10 rounded-[2rem] flex items-center justify-center border-2 border-primary/20 shadow-xl shadow-primary/5">
            <span className="text-4xl">👤</span>
          </div>
          <div>
            <h2 className="text-2xl font-black text-foreground tracking-tight">{user.name}</h2>
            <p className="text-primary text-xs font-black uppercase tracking-[0.2em]">{user.role}</p>
          </div>
        </div>

        {/* Info Cards */}
        <div className="space-y-3">
          <div className="p-5 bg-card border border-border rounded-3xl space-y-1">
            <p className="text-[10px] text-muted-foreground font-black uppercase tracking-widest">Email Address</p>
            <p className="text-sm font-bold text-foreground">{user.email}</p>
          </div>

          <div className="p-5 bg-card border border-border rounded-3xl space-y-1">
            <p className="text-[10px] text-muted-foreground font-black uppercase tracking-widest">Mobile Number</p>
            <p className="text-sm font-bold text-foreground">{user.mobileNumber || 'Not provided'}</p>
          </div>

          <div className="p-5 bg-card border border-border rounded-3xl space-y-1">
            <p className="text-[10px] text-muted-foreground font-black uppercase tracking-widest">Joined On</p>
            <p className="text-sm font-bold text-foreground">
              {new Date(user.createdAt).toLocaleDateString('en-US', { 
                day: 'numeric', 
                month: 'long', 
                year: 'numeric' 
              })}
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="space-y-3 pt-4">
          {user.role === 'erf' && (
            <Link 
              href="/erf/history"
              className="w-full flex items-center justify-between p-5 bg-secondary/50 border border-border rounded-3xl hover:border-primary/30 transition-all group"
            >
              <div className="flex items-center gap-4">
                <span className="text-xl">📜</span>
                <span className="text-sm font-black text-foreground uppercase tracking-widest">Mission History</span>
              </div>
              <span className="text-muted-foreground group-hover:translate-x-1 transition-transform">→</span>
            </Link>
          )}

          <Link 
            href="/settings"
            className="w-full flex items-center justify-between p-5 bg-secondary/50 border border-border rounded-3xl hover:border-primary/30 transition-all group"
          >
            <div className="flex items-center gap-4">
              <span className="text-xl">⚙️</span>
              <span className="text-sm font-black text-foreground uppercase tracking-widest">Settings</span>
            </div>
            <span className="text-muted-foreground group-hover:translate-x-1 transition-transform">→</span>
          </Link>

          <button 
            onClick={handleLogout}
            className="w-full flex items-center gap-4 p-5 bg-destructive/5 text-destructive border border-destructive/10 rounded-3xl hover:bg-destructive/10 transition-all font-black text-sm uppercase tracking-widest"
          >
            <span className="text-xl">🚪</span>
            Log Out
          </button>
        </div>
      </div>
    </div>
  );
}
