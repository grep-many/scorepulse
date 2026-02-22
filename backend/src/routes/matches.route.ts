import { Request, Response, Router } from "express";
import { createMatchSchema, listMatchesQuerySchema } from "../validation";
import { db, matches } from "../db";
import { getMatchStatus } from "../utils";
import { desc } from "drizzle-orm";

const MAX_LIMIT = 100;

export const matchRouter = Router();

matchRouter.get("/", async (req: Request, res: Response) => {
  const parsed = listMatchesQuerySchema.safeParse(req.query);
  if (!parsed.success)
    return res.status(400).json({
      error: "Invalid query!",
      details: parsed.error.issues,
    });

  const limit = Math.min(parsed.data.limit ?? 50, MAX_LIMIT);

  try {
    const data = await db
      .select()
      .from(matches)
      .orderBy(desc(matches.createdAt))
      .limit(limit);
    return res.json({ data });
  } catch (err) {
    return res
      .status(500)
      .json({ error: "Failed to list matches!", details: JSON.stringify(err) });
  }
});

matchRouter.post("/", async (req: Request, res: Response) => {
  const parsed = createMatchSchema.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({
      error: "Invalid payload!",
      details: parsed.error.issues,
    });

  const {
    data: { startTime, endTime, homeScore, awayScore },
  } = parsed;

  const status = getMatchStatus(startTime, endTime);

  if (!status) return res.status(400).json({ error: "Invalid time range!" });

  try {
    const [event] = await db
      .insert(matches)
      .values({
        ...parsed.data,
        startTime: new Date(startTime),
        endTime: new Date(endTime),
        homeScore: homeScore ?? 0,
        awayScore: awayScore ?? 0,
        status,
      })
      .returning();
    const broadcastMatchCreated = res.app.locals.broadcastMatchCreated;

    if (broadcastMatchCreated) {
      broadcastMatchCreated(event);
    }

    return res.status(201).json({ data: event });
  } catch (error) {
    console.error("Failed to create match!", error);
    return res.status(500).json({
      error: "Failed to create match!",
      details: JSON.stringify(error),
    });
  }
});
