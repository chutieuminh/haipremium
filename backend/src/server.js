import { createServer } from 'node:http';
import app from './app.js';
import { env, sequelize } from './config.js';
import './models.js';
import { startMaintenance } from './services/maintenance.js';
import { ensureNotificationTable } from './services/notifications.js';
import { ensureCatalogColumns } from './services/catalogSchema.js';
import { ensurePasswordResetTable } from './services/passwordReset.js';
import { ensureStoreAnnouncements } from './services/storeAnnouncements.js';

const start = async () => {
  try {
    await sequelize.authenticate();
    await ensureCatalogColumns();
    await ensureNotificationTable();
    await ensurePasswordResetTable();
    await ensureStoreAnnouncements();
    console.log('Da ket noi MySQL');
    const server = createServer(app);

    server.on('error', (error) => {
      if (error.code === 'EADDRINUSE') {
        console.error(`Port ${env.port} dang duoc su dung. Hay tat backend dang chay hoac doi PORT trong backend/.env.`);
      } else {
        console.error('Khong the khoi dong backend:', error.message);
      }
      process.exit(1);
    });

    server.listen(env.port, () => {
      console.log(`Hai Premium API: http://localhost:${env.port}/api/v1`);
      console.info(`[Telegram] Configuration: token=${process.env.TELEGRAM_BOT_TOKEN?.trim() ? 'set' : 'missing'}, chat ID=${process.env.TELEGRAM_CHAT_ID?.trim() ? 'set' : 'missing'}.`);
      const stop = startMaintenance();
      server.once('close', stop);
    });
  } catch (error) {
    console.error('Khong the khoi dong backend:', error.message);
    process.exit(1);
  }
};

start();
