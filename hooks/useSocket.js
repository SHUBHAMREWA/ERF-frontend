'use client';
import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from '@/context/AuthContext';

let socketInstance = null;

export function useSocket() {
  const { token } = useAuth();
  const [connected, setConnected] = useState(false);
  const socketRef = useRef(null);

  useEffect(() => {
    if (!token) return;

    // Reuse existing connection
    if (socketInstance && socketInstance.connected) {
      socketRef.current = socketInstance;
      setConnected(true);
      return;
    }

    let socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:5001';
    if (typeof window !== 'undefined' && socketUrl.includes('localhost') && window.location.hostname !== 'localhost') {
      socketUrl = socketUrl.replace('localhost', window.location.hostname);
    }

    const socket = io(socketUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });

    socket.on('connect', () => {
      console.log('✅ Socket connected:', socket.id);
      setConnected(true);
    });

    socket.on('disconnect', () => {
      console.log('❌ Socket disconnected');
      setConnected(false);
    });

    socket.on('connect_error', (err) => {
      console.error('Socket error:', err.message);
    });

    socketInstance = socket;
    socketRef.current = socket;

    return () => {
      // Don't disconnect on unmount — keep persistent connection
    };
  }, [token]);

  return { socket: socketRef.current, connected };
}
