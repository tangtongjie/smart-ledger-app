import { Request, Response, NextFunction } from 'express';
import { AppError, ValidationError } from '../errors';

export function errorHandler(err: Error, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError && err.isOperational) {
    return res.status(err.statusCode).json({
      code: err.code,
      message: err.message,
      ...(err instanceof ValidationError && err.errors ? { errors: err.errors } : {}),
    });
  }
  console.error('Unexpected error:', err);
  res.status(500).json({ code: 'INTERNAL_ERROR', message: '服务器内部错误' });
}
