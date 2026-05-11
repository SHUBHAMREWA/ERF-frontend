'use client';
import { ThemeProvider } from './ThemeProvider';
import { AuthProvider } from '@/context/AuthContext';
import { Toaster } from 'react-hot-toast';

export function ClientProviders({ children }) {
  return (
    <ThemeProvider defaultTheme="dark">
      <AuthProvider>
        <div className="min-h-screen bg-background text-foreground transition-colors duration-300">
          {children}
        </div>
        <Toaster
          position="top-center"
          toastOptions={{
            style: {
              background: 'hsl(var(--card))',
              color: 'hsl(var(--card-foreground))',
              border: '1px solid hsl(var(--border))',
            },
            success: { iconTheme: { primary: 'hsl(var(--primary))', secondary: 'hsl(var(--card))' } },
            error: { iconTheme: { primary: 'hsl(var(--destructive))', secondary: 'hsl(var(--card))' } },
          }}
        />
      </AuthProvider>
    </ThemeProvider>
  );
}
