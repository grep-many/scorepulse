import "dotenv/config";
import fs from "node:fs/promises";

/* ============================================================
   CONFIG
============================================================ */

const CONFIG = {
  API_URL: process.env.API_URL || "http://localhost:3000",
  DELAY: Number.parseInt(process.env.DELAY_MS ?? "200", 10),
  DURATION: Number.parseInt(
    process.env.SEED_MATCH_DURATION_MINUTES ?? "120",
    10,
  ),
  DATA_FILE: new URL("../../data/dummy.json", import.meta.url),
};

/* ============================================================
   TYPES
============================================================ */

interface SeedMatch {
  id: number;
  sport: string;
  homeTeam: string;
  awayTeam: string;
  startTime?: string;
  endTime?: string;
  homeScore?: number;
  awayScore?: number;
}

interface CommentaryEntry {
  matchId: number;
  message: string;
  [key: string]: any;
}

interface Match extends SeedMatch {
  id: number;
  startTime: string;
  endTime: string;
  homeScore: number;
  awayScore: number;
}

/* ============================================================
   API CLIENT
============================================================ */

class ApiClient {
  static async get<T>(path: string): Promise<T[]> {
    const res = await fetch(`${CONFIG.API_URL}${path}`);
    if (!res.ok) return [];
    const body = await res.json();
    return Array.isArray(body.data) ? body.data : [];
  }

  static async post<T>(path: string, payload: object): Promise<T> {
    const res = await fetch(`${CONFIG.API_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`POST ${path} failed (${res.status}): ${text}`);
    }
    const body = await res.json();
    return body.data;
  }
}

/* ============================================================
   UTILITIES
============================================================ */

const Utils = {
  sleep: (ms: number) => new Promise((r) => setTimeout(r, ms)),

  buildTimes: (seed: SeedMatch) => {
    const start = seed.startTime
      ? new Date(seed.startTime)
      : new Date(Date.now() - 300000);
    const end = seed.endTime
      ? new Date(seed.endTime)
      : new Date(start.getTime() + CONFIG.DURATION * 60000);
    return { startTime: start.toISOString(), endTime: end.toISOString() };
  },

  loadData: async () => {
    const raw = await fs.readFile(CONFIG.DATA_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return {
      seedMatches: (parsed.matches || []) as SeedMatch[],
      seedFeed: (parsed.feed || parsed.commentary || []) as CommentaryEntry[],
    };
  },
};

/* ============================================================
   SEED LOGIC
============================================================ */

async function seed() {
  console.log("🔍 Checking database state...");

  // Check both tables
  const existingMatches = await ApiClient.get<Match>("/matches?limit=1");

  // To check commentary, we usually need a match ID.
  // We'll check if the first match (if it exists) has any commentary.
  let commentaryExists = false;
  if (existingMatches.length > 0) {
    const samples = await ApiClient.get<any>(
      `/matches/${existingMatches[0].id}/commentary?limit=1`,
    );
    commentaryExists = samples.length > 0;
  }

  const matchesEmpty = existingMatches.length === 0;
  const commentaryEmpty = !commentaryExists;

  if (!matchesEmpty && !commentaryEmpty) {
    console.log("✅ Data already exists in both tables. Skipping seed.");
    return;
  }

  const { seedMatches, seedFeed } = await Utils.loadData();
  const matchIdMap = new Map<number, number>();

  // 1️⃣ Handle Matches
  if (matchesEmpty) {
    console.log("🌱 Matches table empty. Seeding matches...");
    for (const s of seedMatches) {
      const times = Utils.buildTimes(s);
      const created = await ApiClient.post<Match>("/matches", {
        ...s,
        ...times,
      });
      matchIdMap.set(s.id, created.id);
      console.log(
        `🏟 Created Match: ${created.homeTeam} vs ${created.awayTeam}`,
      );
    }
  } else {
    console.log("ℹ Matches exist. Mapping existing matches to seed IDs...");
    // If matches exist, we fetch them to map our seed file IDs to the DB IDs
    const allDbMatches = await ApiClient.get<Match>("/matches");
    seedMatches.forEach((sm) => {
      const found = allDbMatches.find(
        (dbm) => dbm.homeTeam === sm.homeTeam && dbm.awayTeam === sm.awayTeam,
      );
      if (found) matchIdMap.set(sm.id, found.id);
    });
  }

  // 2️⃣ Handle Commentary
  if (commentaryEmpty) {
    console.log("📣 Commentary empty. Seeding feed...");
    for (const entry of seedFeed) {
      const realId = matchIdMap.get(entry.matchId);
      if (!realId) continue;

      await ApiClient.post(`/matches/${realId}/commentary`, entry);
      console.log(`💬 [Match ${realId}] ${entry.message.substring(0, 50)}...`);

      if (CONFIG.DELAY > 0) await Utils.sleep(CONFIG.DELAY);
    }
  } else {
    console.log("✅ Commentary already present. Skipping feed seed.");
  }

  console.log("✨ Seeding process finished.");
}

/* ============================================================
   RUN
============================================================ */

seed().catch((err) => {
  console.error("❌ Seed failed:", err);
  process.exit(1);
});
