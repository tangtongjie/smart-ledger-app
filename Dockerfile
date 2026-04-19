FROM node:20-slim

# Install build dependencies for better-sqlite3
RUN apt-get update && apt-get install -y python3 make g++ && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy root package files
COPY package.json package-lock.json ./

# Copy server package files
COPY server/package.json server/package-lock.json* ./server/

# Copy client package files
COPY client/package.json client/package-lock.json* ./client/

# Install all dependencies
RUN npm install --ignore-scripts && \
    cd server && npm install && \
    cd ../client && npm install

# Copy source code
COPY server/ ./server/
COPY client/ ./client/

# Build client
RUN cd client && npm run build

# Build server
RUN cd server && npm run build

# Create data directory for SQLite
RUN mkdir -p /app/data

# Expose port
EXPOSE 3001

# Set environment variables
ENV NODE_ENV=production
ENV PORT=3001
ENV DB_PATH=/app/data/smart-ledger.db
ENV JWT_SECRET=smart-ledger-prod-secret-2026

# Start server
CMD ["node", "server/dist/index.js"]
