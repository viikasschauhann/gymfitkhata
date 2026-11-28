import { app } from './app.js';
import { env } from './config/env.js';
import { appBrand } from './config/branding.js';
import { prisma } from './db/prisma.js';

async function startServer(): Promise<void> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    console.info('PostgreSQL database connection established.');
  } catch (error) {
    const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : 'unknown';
    console.error(`PostgreSQL connection failed (code: ${code}); API startup aborted. Check DATABASE_URL and network access.`);
    await prisma.$disconnect();
    process.exitCode = 1;
    return;
  }

  const server = app.listen(env.PORT, () => {
    console.info(`${appBrand.displayName} API listening on port ${env.PORT}`);
  });

  const shutdown = (signal: NodeJS.Signals): void => {
    console.info(`${signal} received; closing ${appBrand.displayName} API.`);
    server.close(() => {
      void prisma.$disconnect().then(() => process.exit(0));
    });
  };

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

void startServer();
