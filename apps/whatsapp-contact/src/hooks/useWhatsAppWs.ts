'use client';

import { useEffect, useRef } from 'react';

interface WsMessage {
  code: string;
  message: string;
  result?: any;
}

export function useWhatsAppWs(onMessage: (msg: WsMessage) => void) {
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    const wsUrl = 'ws://localhost:8610/ws';
    let socket: WebSocket;

    function connect() {
      console.log('Connecting to WACM WebSocket Hub...', wsUrl);
      socket = new WebSocket(wsUrl);
      wsRef.current = socket;

      socket.onopen = () => {
        console.log('Successfully connected to WACM WebSocket Hub');
      };

      socket.onmessage = (event) => {
        try {
          const data: WsMessage = JSON.parse(event.data);
          console.log('WACM WebSocket event:', data);
          onMessage(data);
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
        socket.close();
      }
    };
  }, [onMessage]);

  const send = (code: string, result?: any) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ code, message: '', result }));
    } else {
      console.warn('WS is not connected');
    }
  };

  return { send };
}
