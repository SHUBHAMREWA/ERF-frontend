'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { authAPI } from '@/lib/api';
import toast from 'react-hot-toast';
import { GoogleOAuthProvider, GoogleLogin } from '@react-oauth/google';
import { ThemeToggle } from '@/components/ThemeToggle';

export default function LoginPage() {
  const [loginType, setLoginType] = useState('user'); // 'user' | 'erf'
  const [form, setForm] = useState({ email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const router = useRouter();

  const handleGoogleSuccess = async (credentialResponse) => {
    try {
      setLoading(true);
      const { data } = await authAPI.googleLogin({ 
        token: credentialResponse.credential, 
        loginType 
      });
      login(data.user, data.token);
      toast.success(`Welcome, ${data.user.name}!`);

      if (data.user.role === 'admin') router.replace('/admin/dashboard');
      else if (data.user.role === 'erf') router.replace('/erf/dashboard');
      else router.replace('/user/dashboard');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Google Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.email || !form.password) {
      toast.error('Please fill all fields');
      return;
    }
    try {
      setLoading(true);
      const { data } = await authAPI.login({ ...form, loginType });
      login(data.user, data.token);
      toast.success(`Welcome, ${data.user.name}!`);

      // Role-based redirect
      if (data.user.role === 'admin') router.replace('/admin/dashboard');
      else if (data.user.role === 'erf') router.replace('/erf/dashboard');
      else router.replace('/user/dashboard');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-background flex flex-col items-center justify-center px-4 relative">
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>

      <div className="w-full max-w-sm">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-primary/20 rounded-full flex items-center justify-center mx-auto mb-4 border border-primary/50 shadow-[0_0_20px_rgba(var(--primary),0.3)]">
            <span className="text-2xl">🚨</span>
          </div>
          <h1 className="text-2xl font-bold text-foreground">Sign In to ERF</h1>
          <p className="text-muted-foreground text-sm mt-1">Emergency Response Force App</p>
        </div>

        {/* Login Type Toggle */}
        <div className="flex bg-secondary rounded-xl p-1 mb-6 border border-border">
          <button
            onClick={() => setLoginType('user')}
            className={`flex-1 py-2.5 rounded-lg text-sm font-semibold transition-all ${
              loginType === 'user'
                ? 'bg-primary text-primary-foreground shadow-lg'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            👤 Normal User
          </button>
          <button
            onClick={() => setLoginType('erf')}
            className={`flex-1 py-2.5 rounded-lg text-sm font-semibold transition-all ${
              loginType === 'erf'
                ? 'bg-destructive text-destructive-foreground shadow-lg'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            🦺 ERF Person
          </button>
        </div>

        {/* Context hint */}
        {loginType === 'erf' && (
          <div className="mb-4 p-3 bg-accent/10 border border-accent/30 rounded-xl">
            <p className="text-accent-foreground text-xs text-center font-medium">
              ERF credentials are provided by the admin after approval.
            </p>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-muted-foreground mb-1">Email</label>
            <input
              type="email"
              name="email"
              value={form.email}
              onChange={handleChange}
              placeholder="you@example.com"
              className="w-full px-4 py-3 bg-card border border-border rounded-xl text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-muted-foreground mb-1">Password</label>
            <input
              type="password"
              name="password"
              value={form.password}
              onChange={handleChange}
              placeholder="••••••••"
              className="w-full px-4 py-3 bg-card border border-border rounded-xl text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
              required
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className={`w-full py-4 disabled:opacity-50 text-white font-semibold rounded-xl transition-all shadow-md active:scale-95 mt-2 ${
              loginType === 'erf' ? 'bg-destructive hover:bg-destructive/90' : 'bg-primary hover:bg-primary/90'
            }`}
          >
            {loading ? (
              <span className="flex items-center justify-center gap-2">
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Signing in...
              </span>
            ) : `Sign In as ${loginType === 'erf' ? 'ERF Person' : 'User'}`}
          </button>
        </form>

        <div className="flex items-center gap-4 my-6">
          <div className="flex-1 h-px bg-border"></div>
          <span className="text-muted-foreground text-xs font-bold uppercase tracking-wider">OR</span>
          <div className="flex-1 h-px bg-border"></div>
        </div>

        <div className="flex justify-center w-full overflow-hidden rounded-xl border border-border shadow-sm">
          <GoogleOAuthProvider clientId={process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || ''}>
            <GoogleLogin
              onSuccess={handleGoogleSuccess}
              onError={() => {
                toast.error('Google Sign-In failed');
              }}
              theme="filled_black"
              shape="rectangular"
              width="384"
              text={loginType === 'erf' ? 'signin_with' : 'signin_with'}
            />
          </GoogleOAuthProvider>
        </div>

        {/* Footer */}
        <div className="mt-8 text-center space-y-3">
          {loginType === 'user' && (
            <p className="text-muted-foreground text-sm">
              Don&apos;t have an account?{' '}
              <Link href="/register" className="text-primary hover:underline font-bold transition-all">
                Register
              </Link>
            </p>
          )}
          <Link href="/" className="block text-muted-foreground hover:text-foreground text-xs transition-colors font-medium">
            ← Back to home
          </Link>
        </div>
      </div>
    </main>
  );
}
