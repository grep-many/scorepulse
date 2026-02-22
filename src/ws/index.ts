import { Server } from "http";
import { WebSocket, WebSocketServer } from "ws";
import { Request } from "express";
import { wsArcJet } from "../arcjet";

type HeartbeatSocket = WebSocket & { isAlive?: boolean };

function sendJson(socket: WebSocket, payload: unknown) {
  if (socket.readyState !== WebSocket.OPEN) return;
  socket.send(JSON.stringify(payload));
}

function broadcast(wss: WebSocketServer, payload: unknown) {
  for (const client of wss.clients) {
    if (client.readyState !== WebSocket.OPEN) continue;
    client.send(JSON.stringify(payload));
  }
}

export function attachWebSocketServer(server: Server) {
  const wss = new WebSocketServer({
    server,
    path: "/ws",
    maxPayload: 1024 * 1024,
  });

  server.on("upgrade", async (req: Request, socket: HeartbeatSocket) => {
    if (wsArcJet) {
      try {
        const decision = await wsArcJet.protect(req);

        if (decision.isDenied()) {
          const rateLimit = decision.reason.isRateLimit();
          const code = rateLimit
            ? 1013 //try again later
            : 1008; //policy violation
          const reason = rateLimit ? "Rate limit exceeded!" : "Access denied!";
          return socket.close(code, reason);
        }
      } catch (error) {
        console.log(`WS connection error ${error}`);
        return socket.close(1011, "Server Security Error");
      }
    }
  });

  wss.on("connection", async (socket: HeartbeatSocket) => {
    socket.isAlive = true;
    socket.on("pong", () => {
      socket.isAlive = true;
    });
    sendJson(socket, { type: "welcome" });
    socket.on("error", (error) => {
      socket.isAlive = false;
      console.error(error);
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
    broadcast(wss, { type: "match_created", data: match });
  }

  return { broadcastMatchCreated };
}
