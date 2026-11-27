import type { ErrorRequestHandler } from 'express';

export const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
  if (response.headersSent) {
    _next(error);
    return;
  }
  // express.json() failures are client mistakes, not server faults.
  const bodyErrorType = typeof error === 'object' && error !== null && 'type' in error ? String(error.type) : '';
  if (bodyErrorType === 'entity.parse.failed') {
    response.status(400).json({ success: false, error: { code: 'INVALID_JSON', message: 'Request body must be valid JSON' } });
    return;
  }
  if (bodyErrorType === 'entity.too.large') {
    response.status(413).json({ success: false, error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large' } });
    return;
  }
  // Keep Prisma/driver details out of API responses; they can disclose schema,
  // filesystem paths, and connection metadata. Detailed diagnostics stay server-side.
  const errorCode = typeof error === 'object' && error !== null && 'code' in error
    ? String(error.code)
    : 'UNKNOWN';
  console.error('Unhandled API error', {
    name: error instanceof Error ? error.name : 'UnknownError',
    code: errorCode,
  });
  response.status(500).json({
    success: false,
    error: { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again later.' },
  });
};
