import { getDatabaseStatus } from '../config/db.js';
import { env } from '../config/env.js';

export function getHealthStatus(_req, res) {
  const dbStatus = getDatabaseStatus();
  const isHealthy = dbStatus === 'connected';

  res.status(isHealthy ? 200 : 503).json({
    status: isHealthy ? 'ok' : 'degraded',
    service: 'pulse-api',
    environment: env.nodeEnv,
    database: dbStatus,
    timestamp: new Date().toISOString(),
  });
}
