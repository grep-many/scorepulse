declare namespace NodeJS {
  interface ProcessEnv {
    PORT: string;
    HOST: string;
    DATABASE_URL: string;
    NODE_ENV: "development" | "production" | "test";
    ARCJET_KEY: string;
    ARCJET_ENV: "development" | "production";
    ARCJET_MODE: "DRY_RUN" | "LIVE";
    FRONTEND_URL: string;
    API_URL: string;
    BROADCAST: string;
    DELAY_MS: string;
    MATCH_COUNT: string;
  }
}
