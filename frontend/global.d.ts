declare global {
  interface Match {
    id: string | number;
    sport: string;
    homeTeam: string;
    awayTeam: string;
    status: string; // Allow flexible status strings from API
    startTime: string;
    endTime?: string;
    homeScore: number;
    awayScore: number;
    createdAt?: string;
  }

  interface MatchResponse {
    data: Match[];
  }

  type ConnectionStatus =
    | "disconnected"
    | "connecting"
    | "connected"
    | "reconnecting"
    | "error";

  interface Commentary {
    id: string | number;
    matchId: string | number;
    minute?: number;
    sequence?: number;
    period?: string;
    eventType?: string;
    actor?: string;
    team?: string;
    message: string;
    metadata?: Record<string, unknown>;
    tags?: string[];
    createdAt?: string;
  }

  interface CommentaryResponse {
    data: Commentary[];
  }

  // WebSocket Message Types
  interface WSMessageCommentary {
    type: "commentary";
    data: Commentary;
  }

  interface WSMessageScore {
    type: "score_update";
    matchId: string | number;
    data: {
      homeScore: number;
      awayScore: number;
    };
  }

  interface WSMessageWelcome {
    type: "welcome";
    message?: string;
  }

  interface WSMessagePong {
    type: "pong";
  }

  interface WSMessageError {
    type: "error";
    code: string;
    message: string;
  }

  interface WSMessageSubscribed {
    type: "subscribed";
    matchId: string | number;
  }

  interface WSMessageUnsubscribed {
    type: "unsubscribed";
    matchId: string | number;
  }

  interface WSMessageSubscriptions {
    type: "subscriptions";
    matchIds: Array<string | number>;
  }

  interface WSMessageSubscribedAll {
    type: "subscribed_all";
  }

  interface WSMessageUnsubscribedAll {
    type: "unsubscribed_all";
  }

  type WSMessage =
    | WSMessageCommentary
    | WSMessageScore
    | WSMessageWelcome
    | WSMessagePong
    | WSMessageError
    | WSMessageSubscribed
    | WSMessageUnsubscribed
    | WSMessageSubscriptions
    | WSMessageSubscribedAll
    | WSMessageUnsubscribedAll;
}
export {};
