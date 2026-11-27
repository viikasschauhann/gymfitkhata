import type { Request, Response } from 'express';
import { prisma } from '../../db/prisma.js';

export function getHealth(_request: Request, response: Response): void {
  response.status(200).json({
    success: true,
    data: { status: 'ok', timestamp: new Date().toISOString() },
  });
}

export async function getReadiness(_request: Request, response: Response): Promise<void> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    response.status(200).json({ success: true, data: { status: 'ready', database: 'ok' } });
  } catch {
    response.status(503).json({
      success: false,
      error: { code: 'DATABASE_UNAVAILABLE', message: 'Database is not ready' },
    });
  }
}
