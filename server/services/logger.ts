import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import pino from 'pino';

export const logger = pino({
  level: process.env.LOG_LEVEL || (process.env.NODE_ENV === 'test' ? 'silent' : 'info'),
  base: { service: 'safarsetu-api', env: process.env.NODE_ENV || 'development' },
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'req.body.password',
      'req.body.currentPassword',
      'req.body.newPassword',
      'req.body.totpCode',
      'req.body.passportNumber',
    ],
    censor: '[REDACTED]',
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});

export interface RequestWithId extends Request {
  requestId?: string;
}

export function requestIdMiddleware(req: RequestWithId, res: Response, next: NextFunction) {
  const incoming = req.headers['x-request-id'];
  const id = typeof incoming === 'string' && incoming.trim().length > 0
    ? incoming.trim().slice(0, 64)
    : `req_${crypto.randomBytes(6).toString('hex')}`;
  req.requestId = id;
  res.setHeader('X-Request-Id', id);
  next();
}

export function captureException(err: unknown, context?: Record<string, unknown>) {
  // Optional Sentry hook — log structured payload cleanly when SENTRY_DSN is configured
  const payload = {
    err: err instanceof Error ? { name: err.name, message: err.message, stack: err.stack } : String(err),
    sentryEnabled: Boolean(process.env.SENTRY_DSN),
    ...(context || {}),
  };
  logger.error(payload, 'Unhandled exception captured');
}

export function centralErrorHandler(
  err: unknown,
  req: RequestWithId,
  res: Response,
  _next: NextFunction,
) {
  const status =
    typeof (err as { status?: number })?.status === 'number'
      ? (err as { status: number }).status
      : typeof (err as { statusCode?: number })?.statusCode === 'number'
        ? (err as { statusCode: number }).statusCode
        : 500;

  captureException(err, {
    requestId: req.requestId,
    method: req.method,
    path: req.originalUrl,
    status,
  });

  if (res.headersSent) return;

  const isProd = process.env.NODE_ENV === 'production';
  const safeMessage =
    status >= 500 && isProd
      ? 'Something went wrong on our end. Please retry in a moment.'
      : err instanceof Error
        ? err.message
        : 'Unexpected server error.';

  res.status(status).json({
    ok: false,
    error: {
      code: status >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR',
      message: safeMessage,
      requestId: req.requestId,
    },
    message: safeMessage,
  });
}
