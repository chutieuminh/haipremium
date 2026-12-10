import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { env } from './config.js';
import authRoutes from './modules/auth/routes.js';
import publicRoutes from './routes/public.js';
import userRoutes from './routes/user.js';
import adminRoutes from './routes/admin.js';
import notificationRoutes from './modules/notifications/routes.js';
import { errorHandler, notFound } from './middleware.js';
import { success } from './common/http.js';
import { addServerTiming, sanitizeRequestBody } from './http/requestMiddleware.js';

const app = express();
app.set('trust proxy', process.env.TRUST_PROXY === '1' ? 1 : false);
app.disable('x-powered-by');
app.use('/api/v1', addServerTiming);

const allowedOrigins = env.frontendUrl.split(',').map((item) => item.trim()).filter(Boolean);
const isDevOrigin = (origin) => {
  if (env.nodeEnv === 'production') return false;
  return /^http:\/\/(localhost|127\.0\.0\.1|\[::1\]):\d+$/.test(origin)
    || /^http:\/\/(192\.168|10|172\.(1[6-9]|2\d|3[0-1]))\.\d+\.\d+:\d+$/.test(origin);
};
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin) || isDevOrigin(origin)) return callback(null, true);
    const error = new Error('Nguồn truy cập không được phép bởi CORS.'); error.status = 403; return callback(error);
  },
  credentials: true,
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());

app.use(sanitizeRequestBody);

for (const folder of ['products', 'avatars', 'settings']) {
  const directory = path.join(env.uploadDir, folder);
  fs.mkdirSync(directory, { recursive: true });
  app.use(`/uploads/${folder}`, express.static(directory, { fallthrough: false, maxAge: env.nodeEnv === 'production' ? '7d' : 0 }));
}

app.get('/api/v1/health', (_req, res) => success(res, { status: 'ok', environment: env.nodeEnv }, 'Hải Premium API đang hoạt động.'));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.nodeEnv === 'production' ? 80 : 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Bạn thao tác quá nhiều lần. Vui lòng thử lại sau.', errors: [] },
});
app.use('/api/v1/auth', authLimiter, authRoutes);
app.use('/api/v1', publicRoutes);
app.use('/api/v1/admin', adminRoutes);
app.use('/api/v1/notifications', notificationRoutes);
app.use('/api/v1', userRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
