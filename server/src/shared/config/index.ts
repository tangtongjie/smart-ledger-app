import path from 'path';

export const config = {
  port: parseInt(process.env.PORT || '3001', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  jwt: {
    secret: process.env.JWT_SECRET || 'smart-ledger-dev-secret-change-in-prod',
    expiresIn: '7d',
  },
  db: {
    path: process.env.DB_PATH || path.join(process.env.RENDER_DISK_PATH || path.join(process.cwd(), 'data'), 'smartledger.db'),
  },
  cors: {
    origin: process.env.CORS_ORIGIN || '*',
  },
} as const;
