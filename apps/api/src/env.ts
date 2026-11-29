/** Worker bindings and configuration (wrangler.toml, .dev.vars, secrets). */
export type Env = {
  DB: D1Database;
  PHOTOS: R2Bucket;
  BIB_QUEUE: Queue<BibJob>;
  AI?: Ai;
  EMAIL?: SendEmail;
  ASSETS?: Fetcher;
  PUBLIC_LIMIT?: RateLimit;
  AUTH_LIMIT?: RateLimit;

  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  CORS_ORIGINS?: string;
  PLATFORM_FEE_PCT?: string;
  BIB_MODEL?: string;
  MIDTRANS_SERVER_KEY?: string;
  MIDTRANS_IS_PRODUCTION?: string;
  ALLOW_DEV_PAYMENTS?: string;
  EMAIL_FROM?: string;
};

export type BibJob = { photoId: string };

export type SessionUser = { id: string; name: string; email: string };

export type AppEnv = {
  Bindings: Env;
  Variables: { user: SessionUser | null };
};
