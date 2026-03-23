import { useCallback, useEffect, useRef, useState } from "react";
import { fetchMatchCommentary, fetchMatches } from "@/services";
import { useWebSocket } from "@/hooks";

/**
 * 1. Unified Interface Definitions
 * This fixes the 'Cannot find name UseMatchData' error.
 */
export interface UseMatchData {
  matches: Match[];
  isLoading: boolean;
  error: string | null;
  commentary: Commentary[];
  isCommentaryLoading: boolean;
  wsError: string | null;
  status:
    | "disconnected"
    | "connecting"
    | "reconnecting"
    | "connected"
    | "error";
  activeMatchId: string | number | null;
  newMatchesCount: number;
  dismissNewMatches: () => void;
  watchMatch: (id: string | number) => void;
  unwatchMatch: (id: string | number) => void;
  reloadMatches: () => void;
}

// Unified WS message type to prevent type-name collisions
interface WSMessage {
  type: string;
  matchId?: string | number;
  data?: any;
  code?: number;
  message?: string;
}

export const useMatchData = (): UseMatchData => {
  const [matches, setMatches] = useState<Match[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [commentary, setCommentary] = useState<Commentary[]>([]);
  const [isCommentaryLoading, setIsCommentaryLoading] = useState(false);
  const [wsError, setWsError] = useState<string | null>(null);
  const [activeMatchId, setActiveMatchId] = useState<string | number | null>(
    null,
  );
  const [newMatchesCount, setNewMatchesCount] = useState(0);

  const latestMatchIdRef = useRef<string | number | null>(null);
  const subscribedMatchIdsRef = useRef(new Set<string>());
  const hasLoadedRef = useRef(false);
  const knownMatchIdsRef = useRef(new Set<string>());
  const newMatchesTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  /**
   * FIX: Stable Handler
   * Functional updates ensure we don't need 'matches' as a dependency.
   */
  const handleWSMessage = useCallback((msg: WSMessage) => {
    switch (msg.type) {
      case "score_update":
        if (!subscribedMatchIdsRef.current.has(String(msg.matchId))) return;
        setMatches((prevMatches) =>
          prevMatches.map((m) =>
            String(m.id) === String(msg.matchId)
              ? {
                  ...m,
                  homeScore: msg.data.homeScore,
                  awayScore: msg.data.awayScore,
                }
              : m,
          ),
        );
        break;

      case "commentary":
        if (
          latestMatchIdRef.current != null &&
          String(msg.data.matchId) === String(latestMatchIdRef.current)
        ) {
          const normalized = {
            ...msg.data,
            createdAt: msg.data.createdAt ?? new Date().toISOString(),
          };
          setCommentary((prev) => [normalized, ...prev]);
        }
        break;

      case "error":
        setWsError(`${msg.code ?? "Error"}: ${msg.message ?? "Unknown"}`);
        break;
    }
  }, []);

  const { status, connectGlobal, subscribeMatch, unsubscribeMatch } =
    useWebSocket(handleWSMessage);

  /**
   * FIX: Firefox Handshake Guard
   * Delaying the connection prevents the "Interrupted while loading" error.
   */
  useEffect(() => {
    let isMounted = true;
    const timer = setTimeout(() => {
      if (isMounted) {
        connectGlobal();
      }
    }, 250); // 250ms allows the browser thread to settle

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [connectGlobal]);

  const loadMatches = useCallback(async () => {
    if (!hasLoadedRef.current) setIsLoading(true);
    setError(null);
    try {
      const data = await fetchMatches(100);
      const nextMatches = data.data || [];
      const nextMatchIds = new Set(
        nextMatches.map((match) => String(match.id)),
      );

      setMatches((prevMatches) => {
        const prevById = new Map(
          prevMatches.map((match) => [String(match.id), match]),
        );
        return nextMatches.map((match) => {
          const matchId = String(match.id);
          const prev = prevById.get(matchId);
          if (prev && subscribedMatchIdsRef.current.has(matchId)) {
            return {
              ...match,
              homeScore: prev.homeScore,
              awayScore: prev.awayScore,
            };
          }
          return match;
        });
      });

      if (knownMatchIdsRef.current.size > 0) {
        let newCount = 0;
        nextMatchIds.forEach((id) => {
          if (!knownMatchIdsRef.current.has(id)) newCount++;
        });
        if (newCount > 0) {
          setNewMatchesCount((prev) => prev + newCount);
          if (newMatchesTimeoutRef.current)
            clearTimeout(newMatchesTimeoutRef.current);
          newMatchesTimeoutRef.current = setTimeout(
            () => setNewMatchesCount(0),
            5000,
          );
        }
      }
      knownMatchIdsRef.current = nextMatchIds;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load matches");
    } finally {
      setIsLoading(false);
      hasLoadedRef.current = true;
    }
  }, []);

  useEffect(() => {
    loadMatches();
    const interval = setInterval(loadMatches, 5000);
    return () => clearInterval(interval);
  }, [loadMatches]);

  useEffect(() => {
    latestMatchIdRef.current = activeMatchId;
  }, [activeMatchId]);

  const watchMatch = useCallback(
    (id: string | number) => {
      setCommentary([]);
      setIsCommentaryLoading(true);
      setWsError(null);

      if (activeMatchId != null && activeMatchId != id) {
        subscribedMatchIdsRef.current.delete(String(activeMatchId));
        unsubscribeMatch(activeMatchId);
      }

      setActiveMatchId(id);
      subscribedMatchIdsRef.current.add(String(id));
      subscribeMatch(id);

      fetchMatchCommentary(id)
        .then((data) => {
          if (latestMatchIdRef.current == id) setCommentary(data.data || []);
        })
        .finally(() => {
          if (latestMatchIdRef.current == id) setIsCommentaryLoading(false);
        });
    },
    [activeMatchId, subscribeMatch, unsubscribeMatch],
  );

  const unwatchMatch = useCallback(
    (id: string | number) => {
      unsubscribeMatch(id);
      subscribedMatchIdsRef.current.delete(String(id));
      if (activeMatchId == id) {
        setActiveMatchId(null);
        setCommentary([]);
      }
    },
    [activeMatchId, unsubscribeMatch],
  );

  const dismissNewMatches = useCallback(() => {
    if (newMatchesTimeoutRef.current)
      clearTimeout(newMatchesTimeoutRef.current);
    setNewMatchesCount(0);
  }, []);

  return {
    matches,
    isLoading,
    error,
    commentary,
    isCommentaryLoading,
    wsError,
    status,
    activeMatchId,
    newMatchesCount,
    dismissNewMatches,
    watchMatch,
    unwatchMatch,
    reloadMatches: loadMatches,
  };
};
