import path from 'path';

const requiredEnv = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env var: ${name}`);
  return value;
};

export const config = {
  port: parseInt(process.env.PORT || '3001', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  jwt: {
    secret: process.env.JWT_SECRET || 'smart-ledger-dev-secret-change-in-prod',
    expiresIn: '7d',
  },
  db: {
    path: process.env.DB_PATH || path.join(__dirname, '../../data/smart-ledger.db'),
  },
  cors: {
    origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  },
} as const;
