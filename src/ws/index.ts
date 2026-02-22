import { Server } from "http";
import { WebSocket, WebSocketServer } from "ws";
import { Request } from "express";
import { wsArcJet } from "../arcjet";
import { Socket } from "net";

type HeartbeatSocket = WebSocket & {
  isAlive?: boolean;
  subscriptions?: Set<number>;
};

const matchSubscribers = new Map();

function subscribe(matchId: number, socket: HeartbeatSocket) {
  if (!matchSubscribers.has(matchId)) {
    matchSubscribers.set(matchId, new Set());
  }
  matchSubscribers.get(matchId).add(socket);
}

function unsubscribe(matchId: number, socket: HeartbeatSocket) {
  const subscribers = matchSubscribers.get(matchId);
  if (!subscribers) return;
  subscribers.delete(socket);
  if (subscribers.size === 0) {
    matchSubscribers.delete(matchId);
  }
}

function cleanupSubscription(socket: Required<HeartbeatSocket>) {
  for (const matchId of socket.subscriptions) {
    unsubscribe(matchId, socket);
  }
}

function sendJson(socket: WebSocket, payload: unknown) {
  if (socket.readyState !== WebSocket.OPEN) return;
  socket.send(JSON.stringify(payload));
}

function broadcastToAll(wss: WebSocketServer, payload: unknown) {
  for (const client of wss.clients) {
    if (client.readyState !== WebSocket.OPEN) continue;
    client.send(JSON.stringify(payload));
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

function handleMessage(socket: Required<HeartbeatSocket>, data: [unknown]) {
  let message;
  try {
    message = JSON.parse(data.toString());
  } catch (error) {
    return sendJson(socket, { type: "error", message: "Invalid JSON" });
  }

  if (message?.type === "subscribe" && Number.isInteger(message.matchId)) {
    subscribe(message.matchId, socket);
    socket.subscriptions.add(message.matchId);
    return sendJson(socket, { type: "subscribe", matchId: message.matchId });
  }

  if (message?.type === "unsubscribe" && Number.isInteger(message.matchId)) {
    unsubscribe(message.matchId, socket);
    socket.subscriptions.delete(message.matchId);
    return sendJson(socket, { type: "unsubscribed", matchId: message.matchId });
  }
  unsubscribe(message.matchId, socket);
  return socket.subscriptions.delete(message.matchId);
}

export function attachWebSocketServer(server: Server) {
  const wss = new WebSocketServer({
    server,
    path: "/ws",
    maxPayload: 1024 * 1024,
  });

  server.on("upgrade", async (req: Request, socket: Socket, head: Buffer) => {
    const { pathname } = new URL(req.url, `http://${req.headers.host}`);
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
        return socket.destroy();
      }
    }
    // wss.handleUpgrade(req, socket, head, (ws) => {
    //   wss.emit("connection", ws, req);
    // });
  });

  wss.on("connection", async (socket: Required<HeartbeatSocket>) => {
    socket.isAlive = true;

    socket.on("pong", () => {
      socket.isAlive = true;
    });

    socket.subscriptions = new Set();

    sendJson(socket, { type: "welcome" });

    socket.on("message", (data: [unknown]) => {
      handleMessage(socket, data);
    });

    socket.on("close", () => {
      cleanupSubscription(socket);
    });

    socket.on("error", (error) => {
      socket.isAlive = false;
      console.error(error);
      socket.terminate();
    });
  });

  const interval = setInterval(() => {
    wss.clients.forEach((client: HeartbeatSocket) => {
      if (client.isAlive === false) return client.terminate();
      client.isAlive = false;
      client.ping();
    });
  }, 30000);

  wss.on("close", () => clearInterval(interval));

  function broadcastMatchCreated(match: unknown) {
    broadcastToAll(wss, { type: "match_created", data: match });
  }
  function broadcastCommentary(matchId: number, comment: [unknown]) {
    broadcastToMatch(matchId, { type: "commentary", data: comment });
  }

  return { broadcastMatchCreated, broadcastCommentary };
}
