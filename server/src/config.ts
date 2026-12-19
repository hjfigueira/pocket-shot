const num = (v: string | undefined, d: number) => (v && Number.isFinite(Number(v)) ? Number(v) : d);

export const config = {
  port: num(process.env.PORT, 3000),
  host: process.env.HOST ?? '0.0.0.0',
  dbPath: process.env.DB_PATH ?? './data/pocket-shot.db',
  staticDir: process.env.STATIC_DIR ?? new URL('../../../client/', import.meta.url).pathname,
  /** Rooms nobody entered for this many days are deleted. */
  inactiveDays: num(process.env.INACTIVE_DAYS, 365),
  /** How often the server runs the cleanup on its own (0 disables it). */
  cleanupIntervalHours: num(process.env.CLEANUP_INTERVAL_HOURS, 24),
  maxPlayersPerRoom: num(process.env.MAX_PLAYERS_PER_ROOM, 8),
  maxNarratorsPerRoom: num(process.env.MAX_NARRATORS_PER_ROOM, 4),
  /** Open WebSocket connections allowed per client IP. */
  maxConnectionsPerIp: num(process.env.MAX_CONNECTIONS_PER_IP, 20),
  /**
   * Reverse proxies in front of the server that append to X-Forwarded-For (Traefik/Dokploy = 1).
   * 0 = use the socket address and ignore the header, which clients can forge.
   */
  trustProxy: num(process.env.TRUST_PROXY, 0),
  /** Extra origins allowed to open the WebSocket, comma separated (the page's own host is always allowed). */
  allowedOrigins: (process.env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
  /** Roll history kept per room. */
  rollHistory: num(process.env.ROLL_HISTORY, 50),
};
