import { useState, useEffect } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuth } from '../components/AuthProvider';

export function useSocket() {
  const { user, profile } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);

  useEffect(() => {
    const s = io(window.location.origin);
    setSocket(s);

    if (user) {
      s.emit('join-room', user.uid);
      if (user.email) {
        s.emit('join-room', user.email.toLowerCase().trim());
      }
      if (profile?.role) {
        s.emit('join-room', profile.role);
      }
    }

    return () => {
      s.disconnect();
    };
  }, [user, profile]);

  const emitStatusUpdate = (visitId: string, visitorId: string, hostId: string, status: string) => {
    if (socket) {
      socket.emit('status-update', { visitId, visitorId, hostId, status });
    }
  };

  const emitVisitorScanned = (data: {
    visitId: string;
    visitorName: string;
    hostId: string;
    hostEmail: string;
    pnr: string;
    arrivalTime: string;
    scannedAt: string;
    earlyByMinutes?: number;
  }) => {
    if (socket) {
      socket.emit('visitor-scanned', data);
    }
  };

  const emitNewInternalNote = (data: {
    visitId: string;
    note: any;
    hostId?: string;
    hostEmail?: string;
  }) => {
    if (socket) {
      socket.emit('new-internal-note', data);
    }
  };

  const joinVisitRoom = (visitId: string) => {
    if (socket) {
      socket.emit('join-room', `visit-${visitId}`);
    }
  };

  return { socket, emitStatusUpdate, emitVisitorScanned, emitNewInternalNote, joinVisitRoom };
}
