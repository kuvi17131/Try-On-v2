export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly isOperational: boolean;

  constructor(statusCode: number, code: string, message: string, isOperational = true) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = isOperational;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export function badRequest(code: string, message: string): AppError {
  return new AppError(400, code, message);
}

export function unauthorized(code = 'UNAUTHORIZED', message = 'Authentication required'): AppError {
  return new AppError(401, code, message);
}

export function forbidden(code = 'FORBIDDEN', message = 'Access denied'): AppError {
  return new AppError(403, code, message);
}

export function notFound(code = 'NOT_FOUND', message = 'Resource not found'): AppError {
  return new AppError(404, code, message);
}

export function unprocessableEntity(code: string, message: string): AppError {
  return new AppError(422, code, message);
}

export function tooManyRequests(code: string, message: string): AppError {
  return new AppError(429, code, message);
}

export function badGateway(code: string, message: string): AppError {
  return new AppError(502, code, message);
}
