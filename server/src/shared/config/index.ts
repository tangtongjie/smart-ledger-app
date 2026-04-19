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
    url: process.env.DATABASE_URL || `postgresql://localhost:5432/smartledger`,
  },
  cors: {
    origin: process.env.CORS_ORIGIN || '*',
  },
} as const;
