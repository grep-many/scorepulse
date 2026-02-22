import arcjet, { detectBot, shield, slidingWindow } from "@arcjet/node";
import { NextFunction, Request, Response } from "express";

const arcjetKey = process.env.ARCJET_KEY;
const arcjetMode = process.env.ARCJET_MODE === "DRY_RUN" ? "DRY_RUN" : "LIVE";
const development = process.env.NODE_ENV === "development";

if (!arcjetKey) throw new Error("ARCJET_KEY environment variable is missing!");

export const httpArcjet = development
  ? null
  : arcjet({
      key: arcjetKey,
      rules: [
        shield({ mode: arcjetMode }),
        detectBot({
          mode: arcjetMode,
          allow: ["CATEGORY:SEARCH_ENGINE", "CATEGORY:PREVIEW"],
        }),
        slidingWindow({ mode: arcjetMode, interval: "10s", max: 50 }),
      ],
    });

export const wsArcJet = development
  ? null
  : arcjet({
      key: arcjetKey,
      rules: [
        shield({ mode: arcjetMode }),
        detectBot({
          mode: arcjetMode,
          allow: ["CATEGORY:SEARCH_ENGINE", "CATEGORY:PREVIEW"],
        }),
        slidingWindow({ mode: arcjetMode, interval: "2s", max: 5 }),
      ],
    });

export function securityMiddleware() {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (development || !httpArcjet) return next();

    try {
      const decision = await httpArcjet.protect(req);

      if (decision.isDenied()) {
        if (decision.reason.isRateLimit())
          return res.status(429).json({ error: "Too many request's!" });
        return res.status(401).json({ error: "Forbidden!" });
      }
    } catch (error) {
      console.log(`Arcjet middleware error ${error}`);
      return res.status(503).json({ error: "Service Unavailable!" });
    }
    next();
  };
}
