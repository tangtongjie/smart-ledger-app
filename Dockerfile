FROM node:20-slim

# Install build dependencies for better-sqlite3 native addon
RUN apt-get update && apt-get install -y python3 make g++ && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy all package files first (for layer caching)
COPY package.json ./
COPY server/package.json ./server/
COPY client/package.json ./client/

# Install dependencies
RUN cd server && npm install
RUN cd client && npm install

# Copy source code
COPY server/ ./server/
COPY client/ ./client/

# Build client (Vite -> dist/)
RUN cd client && npm run build

# Move client dist to server so it can serve static files
RUN cp -r client/dist server/client-dist

# Create data directory for SQLite (will be overridden by volume mount)
RUN mkdir -p /app/data

# Dynamic PORT from Railway
ENV NODE_ENV=production
ENV DB_PATH=/app/data/smart-ledger.db
ENV JWT_SECRET=smart-ledger-prod-secret-2026

EXPOSE 3001

# Use tsx to run TypeScript directly (avoid tsc build issues)
CMD ["npx", "tsx", "server/src/index.ts"]
