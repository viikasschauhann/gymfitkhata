import { describe, expect, it, vi } from 'vitest';
import { getHealth } from './health.controller.js';

describe('GET /api/health controller', () => {
  it('returns a successful status and an ISO timestamp', () => {
    const response = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    getHealth({} as never, response as never);
    expect(response.status).toHaveBeenCalledWith(200);
    expect(response.json).toHaveBeenCalledWith({ success: true, data: { status: 'ok', timestamp: expect.any(String) } });
    expect(new Date(response.json.mock.calls[0][0].data.timestamp).toISOString()).toBe(response.json.mock.calls[0][0].data.timestamp);
  });
});
