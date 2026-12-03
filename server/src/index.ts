import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { Server as SocketIOServer } from 'socket.io';
import { ensurePlayersSeeded } from './data/seed.js';
import { authRouter } from './routes/auth.js';
import { roomsRouter } from './routes/rooms.js';
import { playersRouter } from './routes/players.js';
import { registerSocketHandlers } from './socket/registerSocketHandlers.js';
import { auctionManager } from './auction/AuctionRoomManager.js';

const PORT = Number(process.env.PORT || 4000);
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
app.set('trust proxy', 1);
const server = http.createServer(app);

app.use(
  cors({
    origin: true,
    credentials: true,
  })
);
app.use(express.json({ limit: '512kb' }));
app.use(cookieParser());

const authLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'ipl-auction-server', timestamp: Date.now() });
});

app.use('/api/auth', authLimiter, authRouter);
app.use('/api/rooms', roomsRouter);
app.use('/api/players', playersRouter);

// Serve built client static files as fallback on port 4000 so http://localhost:4000 also works directly
const clientDistCandidates = [
  path.resolve(__dirname, '../../../client/dist'),
  path.resolve(__dirname, '../../../../client/dist'),
  path.resolve(process.cwd(), '../client/dist'),
  path.resolve(process.cwd(), 'client/dist'),
];
const clientDistDir = clientDistCandidates.find((d) => fs.existsSync(path.join(d, 'index.html')));

if (clientDistDir) {
  app.use(express.static(clientDistDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
      next();
      return;
    }
    res.sendFile(path.join(clientDistDir, 'index.html'));
  });
}

const io = new SocketIOServer(server, {
  cors: {
    origin: true,
    credentials: true,
  },
});

registerSocketHandlers(io);

async function bootstrap(): Promise<void> {
  const playerCount = await ensurePlayersSeeded();
  await auctionManager.restoreActiveRoomsFromDb();

  server.listen(PORT, '0.0.0.0', () => {
    console.log(
      `IPL Auction Server running at http://localhost:${PORT} (${playerCount} verified players loaded)`
    );
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
