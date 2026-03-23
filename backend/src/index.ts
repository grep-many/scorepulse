import express from "express";
import http from "http";
import { commentaryRouter, matchRouter } from "./routes";
import { attachWebSocketServer } from "./ws";
import { securityMiddleware } from "./arcjet";
import cors from "cors";

const app = express();
const PORT = Number(process.env.PORT || 8000);
const HOST = process.env.HOST || "0.0.0.0";

app.use(express.json());
app.use(
  cors({
    origin: process.env.FRONTEND_URL,
  }),
);

const server = http.createServer(app);

app.get("/", (req, res) => {
  res.send(`Hello world`);
});

app.use(securityMiddleware());

app.use("/matches", matchRouter);
app.use("/matches/:id/commentary", commentaryRouter);

const { broadcastMatchCreated, broadcastCommentary } =
  attachWebSocketServer(server);
app.locals = { broadcastMatchCreated, broadcastCommentary };

server.listen(PORT, HOST, () => {
  const baseUrl =
    HOST === "0.0.0.0" ? `http://localhost:${PORT}` : `http://${HOST}:${PORT}`;
  console.log(`Server is listening at ${baseUrl}`);
  console.log(
    `WebSocket Server is listening at ${baseUrl.replace("http", "ws")}/ws`,
  );
});
