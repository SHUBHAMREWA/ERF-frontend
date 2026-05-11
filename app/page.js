'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import Link from 'next/link';

export default function HomePage() {
  const { user, loading, isAuthenticated } = useAuth();
  const router = useRouter();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    if (!loading && isAuthenticated) {
      if (user.role === 'admin') router.replace('/admin/dashboard');
      else if (user.role === 'erf') router.replace('/erf/dashboard');
      else router.replace('/user/dashboard');
    }
  }, [loading, isAuthenticated, user, router]);

  if (!mounted || loading) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-4">
        <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" />
        <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground animate-pulse">Initializing Interface...</p>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-background flex flex-col items-center justify-center px-4 relative overflow-hidden">
      {/* Background Decor */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[500px] h-[500px] bg-primary/5 rounded-full blur-[120px] pointer-events-none" />
      
      {/* Hero */}
      <div className="text-center mb-12 relative z-10">
        <div className="w-24 h-24 bg-primary/10 rounded-3xl flex items-center justify-center mx-auto mb-8 border border-primary/20 shadow-2xl shadow-primary/5 rotate-3 hover:rotate-0 transition-transform duration-500">
          <span className="text-5xl">🚨</span>
        </div>
        <h1 className="text-5xl font-black text-foreground mb-4 tracking-tighter leading-none uppercase">
          Emergency<br/><span className="text-primary">Response</span> Force
        </h1>
        <p className="text-muted-foreground text-sm font-bold max-w-[280px] mx-auto uppercase tracking-widest leading-relaxed opacity-70">
          State-of-the-art animal rescue coordination system
        </p>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-3 gap-8 mb-16 relative z-10 w-full max-w-sm">
        {[
          { label: 'Response', value: '< 15m' },
          { label: 'Rescues', value: '500+' },
          { label: 'Service', value: '24/7' },
        ].map((s) => (
          <div key={s.label} className="text-center">
            <p className="text-xl font-black text-foreground">{s.value}</p>
            <p className="text-[9px] text-muted-foreground font-black uppercase tracking-widest mt-1">{s.label}</p>
          </div>
        ))}
      </div>

      {/* CTA Buttons */}
      <div className="w-full max-w-xs flex flex-col gap-4 relative z-10">
        <Link
          href="/login"
          className="w-full py-5 bg-primary text-primary-foreground text-center font-black rounded-2xl shadow-xl shadow-primary/20 hover:opacity-90 active:scale-[0.98] transition-all text-xs uppercase tracking-[0.2em]"
        >
          🔐 Secure Access
        </Link>
        <Link
          href="/register"
          className="w-full py-5 bg-secondary text-foreground text-center font-black rounded-2xl border border-border hover:bg-secondary/80 active:scale-[0.98] transition-all text-xs uppercase tracking-[0.2em]"
        >
          📝 Join the Force
        </Link>
      </div>

      <p className="mt-12 text-muted-foreground text-[10px] text-center font-bold uppercase tracking-widest opacity-40">
        Authorized Personnel Only • v1.0.0-erf
      </p>
    </main>
  );
}
