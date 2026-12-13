import type { Request, RequestHandler } from 'express';
import { OwnerIdSchema } from '../validators/review.schemas.js';

declare global {
  namespace Express {
    interface Request {
      authenticatedUser?: {
        id: string;
      };
    }
  }
}

export function getAuthenticatedOwnerId(request: Request): string | null {
  const parsed = OwnerIdSchema.safeParse(request.authenticatedUser?.id);
  return parsed.success ? parsed.data : null;
}

export const requireAuthenticatedUser: RequestHandler = (request, response, next) => {
  if (!getAuthenticatedOwnerId(request)) {
    response.status(401).json({ error: 'Authentication is required.' });
    return;
  }
  next();
};
