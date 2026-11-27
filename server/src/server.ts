import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';

import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { prisma } from './lib/prisma.js';
import { initSocketIO } from './lib/socket.js';
import { generalLimiter } from './middlewares/rateLimit.middleware.js';
import { errorMiddleware } from './middlewares/error.middleware.js';
import { startInvitationExpiryJob } from './jobs/expireInvitations.js';

// Routes
import authRoutes from './routes/auth.routes.js';
import userRoutes from './routes/user.routes.js';
import discoveryRoutes from './routes/discovery.routes.js';
import listingRoutes from './routes/listing.routes.js';
import requestRoutes from './routes/request.routes.js';
import friendshipRoutes from './routes/friendship.routes.js';
import conversationRoutes from './routes/conversation.routes.js';
import notificationRoutes from './routes/notification.routes.js';
import collectionRoutes from './routes/collection.routes.js';
import genreRoutes from './routes/genre.routes.js';
import clubRoutes from './routes/club.routes.js';
import clubInvitationRoutes from './routes/clubInvitation.routes.js';
import clubJoinRequestRoutes from './routes/clubJoinRequest.routes.js';
import safetyRoutes from './routes/safety.routes.js';
import adminRoutes from './routes/admin.routes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
app.set('trust proxy', 1);

// ── Security headers ──────────────────────────────────────────────────────────
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' }, // allow images from storage
  })
);

// ── CORS ─────────────────────────────────────────────────────────────────────
const allowedOrigins = env.CORS_ORIGINS.split(',').map((o) => o.trim());
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (mobile apps, curl, server-to-server)
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error(`CORS: origin '${origin}' not allowed`));
      }
    },
    credentials: true,
  })
);

// ── Body parsing & cookies ────────────────────────────────────────────────────
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());

// ── General rate limit (all routes) ──────────────────────────────────────────
app.use('/api', generalLimiter);

// ── Health check ─────────────────────────────────────────────────────────────
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ── API v1 routes ─────────────────────────────────────────────────────────────
const api = express.Router();

api.use('/auth', authRoutes);
api.use('/users', userRoutes);
api.use('/discovery', discoveryRoutes);
api.use('/listings', listingRoutes);
api.use('/requests', requestRoutes);
api.use('/friends', friendshipRoutes);
api.use('/conversations', conversationRoutes);
api.use('/notifications', notificationRoutes);
api.use('/collection', collectionRoutes);
api.use('/genres', genreRoutes);
api.use('/clubs', clubRoutes);
api.use('/club-invitations', clubInvitationRoutes);
api.use('/club-join-requests', clubJoinRequestRoutes);
api.use('/safety', safetyRoutes);
api.use('/admin', adminRoutes);

app.use('/api/v1', api);

// ── Local dev: serve uploaded files directly ──────────────────────────────────
if (env.NODE_ENV === 'development') {
  const uploadsDir = path.resolve(__dirname, '../../uploads');
  app.use('/uploads', express.static(uploadsDir));
}

// ── 404 for unknown API routes ────────────────────────────────────────────────
app.use('/api', (_req, res) => {
  res.status(404).json({
    statusCode: 404,
    success: false,
    message: 'API route not found.',
    data: { code: 'NOT_FOUND' },
  });
});

// ── Error handler (must be last) ──────────────────────────────────────────────
app.use(errorMiddleware);

// ── HTTP server + Socket.IO ───────────────────────────────────────────────────
const httpServer = http.createServer(app);
initSocketIO(httpServer);

// ── Start ─────────────────────────────────────────────────────────────────────
async function start() {
  try {
    await prisma.$connect();
    logger.info('[server] Database connection established');
  } catch (err) {
    logger.error({ err }, '[server] Failed to connect to database — check DATABASE_URL');
    process.exit(1);
  }

  startInvitationExpiryJob();
  logger.info('[server] Invitation expiry job scheduled');

  httpServer.listen(env.PORT, () => {
    logger.info(`[server] Treehouse API listening on port ${env.PORT} (${env.NODE_ENV})`);
    logger.info(`[server] Socket.IO attached`);
    logger.info(`[server] CORS origins: ${allowedOrigins.join(', ')}`);
  });
}

// ── Graceful shutdown ─────────────────────────────────────────────────────────
async function shutdown(signal: string) {
  logger.info(`[server] ${signal} received — shutting down gracefully`);
  await prisma.$disconnect();
  httpServer.close(() => {
    logger.info('[server] HTTP server closed');
    process.exit(0);
  });
  // Force-exit if close takes too long
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

start();
