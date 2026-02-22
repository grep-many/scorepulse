import { Server } from "http";
import { WebSocket, WebSocketServer, RawData } from "ws";
import { wsArcJet } from "../arcjet";
import { Socket } from "net";

type HeartbeatSocket = WebSocket & {
  isAlive: boolean;
  subscriptions: Set<number>;
};

const matchSubscribers = new Map<number, Set<HeartbeatSocket>>();

function subscribe(matchId: number, socket: HeartbeatSocket) {
  if (!matchSubscribers.has(matchId)) {
    matchSubscribers.set(matchId, new Set());
  }

  matchSubscribers.get(matchId)!.add(socket);
}

function unsubscribe(matchId: number, socket: HeartbeatSocket) {
  const subscribers = matchSubscribers.get(matchId);
  if (!subscribers) return;

  subscribers.delete(socket);

  if (subscribers.size === 0) {
    matchSubscribers.delete(matchId);
  }
}

function cleanupSubscription(socket: HeartbeatSocket) {
  for (const matchId of socket.subscriptions) {
    unsubscribe(matchId, socket);
  }
}

function sendJson(socket: WebSocket, payload: unknown) {
  if (socket.readyState !== WebSocket.OPEN) return;
  socket.send(JSON.stringify(payload));
}

function broadcastToAll(wss: WebSocketServer, payload: unknown) {
  const message = JSON.stringify(payload);

  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  }
}

function broadcastToMatch(matchId: number, payload: unknown) {
  const subscribers = matchSubscribers.get(matchId);
  if (!subscribers || subscribers.size === 0) return;

  const message = JSON.stringify(payload);

  for (const client of subscribers) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  }
}

function handleMessage(socket: HeartbeatSocket, data: RawData) {
  let message: any;

  try {
    message = JSON.parse(data.toString());
  } catch {
    return sendJson(socket, { type: "error", message: "Invalid JSON" });
  }

  if (message?.type === "subscribe" && Number.isInteger(message.matchId)) {
    subscribe(message.matchId, socket);
    socket.subscriptions.add(message.matchId);
    return sendJson(socket, { type: "subscribed", matchId: message.matchId });
  }

  if (message?.type === "unsubscribe" && Number.isInteger(message.matchId)) {
    unsubscribe(message.matchId, socket);
    socket.subscriptions.delete(message.matchId);
    return sendJson(socket, { type: "unsubscribed", matchId: message.matchId });
  }
}

export function attachWebSocketServer(server: Server) {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 1024 * 1024,
  });

  server.on("upgrade", async (req: any, socket: Socket, head: Buffer) => {
    const { pathname } = new URL(req.url!, `http://${req.headers.host}`);

    if (pathname !== "/ws") return;

    if (wsArcJet) {
      try {
        const decision = await wsArcJet.protect(req);

        if (decision.isDenied()) {
          if (decision.reason.isRateLimit()) {
            socket.write("HTTP/1.1 429 Too Many Requests\r\n\r\n");
          } else {
            socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
          }
          socket.destroy();
          return;
        }
      } catch (e) {
        console.error("WS upgrade protection error", e);
        socket.write("HTTP/1.1 500 Internal Server Error\r\n\r\n");
        socket.destroy();
        return;
      }
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit("connection", ws, req);
    });
  });

  wss.on("connection", (socket: WebSocket) => {
    const ws = socket as HeartbeatSocket;

    ws.isAlive = true;
    ws.subscriptions = new Set();

    ws.on("pong", () => {
      ws.isAlive = true;
    });

    sendJson(ws, { type: "welcome" });

    ws.on("message", (data: RawData) => {
      handleMessage(ws, data);
    });

    ws.on("close", () => {
      cleanupSubscription(ws);
    });

    ws.on("error", (err) => {
      console.error(err);
      ws.terminate();
    });
  });

  const interval = setInterval(() => {
    wss.clients.forEach((client) => {
      const ws = client as HeartbeatSocket;

      if (!ws.isAlive) {
        return ws.terminate();
      }

      ws.isAlive = false;
      ws.ping();
    });
  }, 30000);

  wss.on("close", () => clearInterval(interval));

  function broadcastMatchCreated(match: unknown) {
    broadcastToAll(wss, {
      type: "match_created",
      data: match,
    });
  }

  function broadcastCommentary(matchId: number, comment: unknown) {
    broadcastToMatch(matchId, {
      type: "commentary",
      data: comment,
    });
  }

  return {
    broadcastMatchCreated,
    broadcastCommentary,
  };
}
