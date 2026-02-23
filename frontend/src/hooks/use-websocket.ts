import { useState, useEffect, useRef, useCallback } from "react";
import {
  WS_BASE_URL,
  INITIAL_RECONNECT_DELAY,
  MAX_RECONNECT_DELAY,
} from "@/constants";

type ConnectionStatus =
  | "disconnected"
  | "connecting"
  | "reconnecting"
  | "connected"
  | "error";
interface WSMessage {
  type: string;
  matchId?: string | number;
  [key: string]: any;
}

interface UseWebSocketReturn {
  status: ConnectionStatus;
  connectGlobal: () => void;
  subscribeMatch: (matchId: string | number) => void;
  unsubscribeMatch: (matchId: string | number) => void;
  disconnect: () => void;
}

export const useWebSocket = (
  onMessage: (msg: WSMessage) => void,
): UseWebSocketReturn => {
  const [status, setStatus] = useState<ConnectionStatus>("disconnected");

  const ws = useRef<WebSocket | null>(null);
  const reconnectTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectAttempts = useRef(0);
  const isIntentionalClose = useRef(false);
  const subscribedMatchIdsRef = useRef(new Set<string>());

  // FIX 1: Use a Ref for the message callback.
  // This prevents the WebSocket from resetting if the parent component
  // passes an anonymous function that changes on every render.
  const onMessageRef = useRef(onMessage);
  useEffect(() => {
    onMessageRef.current = onMessage;
  }, [onMessage]);

  const normalizeId = (matchId: string | number) => String(matchId);

  const sendMessage = useCallback(
    (message: WSMessage | Record<string, unknown>) => {
      if (ws.current && ws.current.readyState === WebSocket.OPEN) {
        ws.current.send(JSON.stringify(message));
      }
    },
    [],
  );

  const initConnection = useCallback(() => {
    // FIX 2: Guard against duplicate connections.
    // If we're already connecting or open, do nothing.
    if (
      ws.current &&
      (ws.current.readyState === WebSocket.CONNECTING ||
        ws.current.readyState === WebSocket.OPEN)
    ) {
      return;
    }

    // Clear any existing reconnect timers
    if (reconnectTimeout.current) {
      clearTimeout(reconnectTimeout.current);
      reconnectTimeout.current = null;
    }

    setStatus(reconnectAttempts.current > 0 ? "reconnecting" : "connecting");
    isIntentionalClose.current = false;

    try {
      const socket = new WebSocket(WS_BASE_URL);
      ws.current = socket;

      socket.onopen = () => {
        console.log("[WebSocket] Connected successfully");
        setStatus("connected");
        reconnectAttempts.current = 0;

        // Re-subscribe to matches if we were disconnected
        if (subscribedMatchIdsRef.current.size > 0) {
          socket.send(
            JSON.stringify({
              type: "setSubscriptions",
              matchIds: Array.from(subscribedMatchIdsRef.current),
            }),
          );
        }
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          // Use the Ref here so the closure always has the latest logic
          onMessageRef.current(data);
        } catch (e) {
          console.error("[WebSocket] Failed to parse message:", e);
        }
      };

      socket.onerror = () => {
        console.warn("[WebSocket] Connection error occurred");
        if (ws.current?.readyState === WebSocket.OPEN) {
          setStatus("error");
        }
      };

      socket.onclose = (event) => {
        // Clear the ref so initConnection knows the slot is empty
        ws.current = null;

        if (!isIntentionalClose.current) {
          setStatus("disconnected");

          const delay = Math.min(
            INITIAL_RECONNECT_DELAY * Math.pow(2, reconnectAttempts.current),
            MAX_RECONNECT_DELAY,
          );

          console.log(
            `[WebSocket] Disconnected (Code: ${event.code}). Reconnecting in ${delay}ms...`,
          );

          reconnectTimeout.current = setTimeout(() => {
            reconnectAttempts.current += 1;
            initConnection();
          }, delay);
        } else {
          setStatus("disconnected");
        }
      };
    } catch (e) {
      ws.current = null;
      console.error("[WebSocket] Connection creation failed:", e);
      setStatus("error");
    }
  }, []); // Dependencies are now empty because we use Refs for changing values.

  const connectGlobal = useCallback(() => {
    reconnectAttempts.current = 0;
    initConnection();
  }, [initConnection]);

  const subscribeMatch = useCallback(
    (matchId: string | number) => {
      const normalized = normalizeId(matchId);
      subscribedMatchIdsRef.current.add(normalized);
      sendMessage({ type: "subscribe", matchId: Number(normalized) });
    },
    [sendMessage],
  );

  const unsubscribeMatch = useCallback(
    (matchId: string | number) => {
      const normalized = normalizeId(matchId);
      subscribedMatchIdsRef.current.delete(normalized);
      sendMessage({ type: "unsubscribe", matchId: Number(normalized) });
    },
    [sendMessage],
  );

  const disconnect = useCallback(() => {
    isIntentionalClose.current = true;
    if (reconnectTimeout.current) clearTimeout(reconnectTimeout.current);

    if (ws.current) {
      ws.current.close();
      ws.current = null;
    }
    setStatus("disconnected");
  }, []);

  useEffect(() => {
    return () => {
      // Cleanup: Ensure the socket is destroyed when the component unmounts
      isIntentionalClose.current = true;
      if (reconnectTimeout.current) clearTimeout(reconnectTimeout.current);
      if (ws.current) {
        ws.current.close();
        ws.current = null;
      }
    };
  }, []);

  return {
    status,
    connectGlobal,
    subscribeMatch,
    unsubscribeMatch,
    disconnect,
  };
};
