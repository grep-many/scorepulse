import express from "express";
import { matchRouter } from "./routes";

const app = express();
const port = process.env.PORT ?? 8000;

app.use(express.json());

app.get("/", (req, res) => {
  res.send(`Hello world`);
});

app.use("/matches", matchRouter);

app.listen(port, () => {
  console.log(`Server is listening at http://localhost:${port}`);
});
