import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'path';
import { config } from './shared/config';
import { initDatabase } from './shared/db';
import { errorHandler } from './shared/middleware';
import { authRouter } from './features/auth/routes';
import { ledgerRouter } from './features/ledger/routes';
import { categoryRouter } from './features/category/routes';
import { statsRouter } from './features/stats/routes';

const app = express();

// Middleware
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
  crossOriginOpenerPolicy: false,
  crossOriginResourcePolicy: false,
}));
app.use(cors({
  origin: true,
  credentials: true,
}));
app.use(express.json());

// Health check
app.get('/health', (_req, res) => res.json({ status: 'ok' }));

// API routes - must be before static files
app.use('/api/auth', authRouter);
app.use('/api/records', ledgerRouter);
app.use('/api/categories', categoryRouter);
app.use('/api/stats', statsRouter);

// Serve static frontend files
const clientDist = process.env.NODE_ENV === 'production'
  ? path.join(__dirname, '../client-dist')
  : path.join(__dirname, '../../client/dist');
app.use(express.static(clientDist, { maxAge: '1d' }));

// SPA fallback: all non-API, non-static routes return index.html
// This ensures React Router works on page refresh
app.get('*', (req, res, next) => {
  // Skip API routes (should have been handled above)
  if (req.path.startsWith('/api/')) {
    return next();
  }
  res.sendFile(path.join(clientDist, 'index.html'), (err) => {
    if (err) {
      console.error('Error serving index.html:', err);
      res.status(500).send('Internal Server Error');
    }
  });
});

// Error handler
app.use(errorHandler);

// Initialize and start
initDatabase();

const port = config.port;
app.listen(port, '0.0.0.0', () => {
  console.log(`🚀 Smart Ledger server running on port ${port}`);
  console.log(`   Environment: ${config.nodeEnv}`);
  console.log(`   Database: ${config.db.path}`);
});

export { app };
