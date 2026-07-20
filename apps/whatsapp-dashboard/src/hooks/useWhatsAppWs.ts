'use client';

import { useEffect, useRef } from 'react';

interface WsMessage {
  code: string;
  message: string;
  result?: any;
}

export function useWhatsAppWs(onMessage: (msg: WsMessage) => void, deviceId: string | null) {
  const wsRef = useRef<WebSocket | null>(null);
  const latestOnMessage = useRef(onMessage);

  // Keep ref up to date on every render
  useEffect(() => {
    latestOnMessage.current = onMessage;
  });

  useEffect(() => {
    if (!deviceId) {
      return;
    }

    const wsHubUrl = process.env.NEXT_PUBLIC_WS_URL || 'http://127.0.0.1:8610';
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') || '' : '';
    const wsUrl = `${wsHubUrl.replace(/^http/, 'ws')}/ws?device_id=${encodeURIComponent(deviceId)}&token=${encodeURIComponent(token)}`;
    let socket: WebSocket;

    function connect() {
      console.log('Connecting to WACM WebSocket Hub...', wsUrl);
      socket = new WebSocket(wsUrl);
      wsRef.current = socket;

      socket.onopen = () => {
        console.log('Successfully connected to WACM WebSocket Hub for device:', deviceId);
      };

      socket.onmessage = (event) => {
        try {
          const data: WsMessage = JSON.parse(event.data);
          console.log('WACM WebSocket event:', data);
          latestOnMessage.current(data);
        } catch (err) {
          console.error('Failed to parse WS payload:', err);
        }
      };

      socket.onclose = () => {
        console.log('WACM WebSocket connection closed. Reconnecting in 3s...');
        setTimeout(connect, 3000);
      };

      socket.onerror = (err) => {
        console.error('WACM WebSocket encountered error:', err);
        socket.close();
      };
    }

    connect();

    return () => {
      if (socket) {
        socket.onclose = null;
        socket.onerror = null;
        socket.close();
      }
    };
  }, [deviceId]);

  const send = (code: string, result?: any) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ code, message: '', result }));
    } else {
      console.warn('WS is not connected');
    }
  };

  return { send };
}
