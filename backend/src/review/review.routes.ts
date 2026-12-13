import express, {
  type ErrorRequestHandler,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import { ZodError } from 'zod';
import {
  IsoDateSchema,
  MigrationRequestSchema,
  SubmitRatingRequestSchema,
} from './review.schemas.js';
import {
  getAuthenticatedOwnerId,
  requireAuthenticatedUser,
} from './authenticated-user.js';
import { ReviewPersistenceService } from './review-persistence.service.js';
import {
  ReviewConflictError,
  ReviewNotFoundError,
  ReviewValidationError,
} from './review.types.js';

export function createReviewRouter(
  authenticate: RequestHandler,
  service: ReviewPersistenceService,
): express.Router {
  const router = express.Router();
  router.use(express.json({ limit: '2mb' }));
  router.use(authenticate, requireAuthenticatedUser);

  router.get('/', endpoint(async (request, response) => {
    const snapshot = await service.loadState(ownerId(request), queryDate(request.query['now']));
    response.json(snapshot);
  }));

  router.get('/due', endpoint(async (request, response) => {
    response.json(await service.getDueCards(ownerId(request), queryDate(request.query['now'])));
  }));

  router.get('/statistics', endpoint(async (request, response) => {
    response.json(await service.getStatistics(ownerId(request), queryDate(request.query['now'])));
  }));

  router.put('/migration', endpoint(async (request, response) => {
    const parsed = MigrationRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: 'Migration requires valid local review data and explicit confirmation.' });
      return;
    }
    response.status(201).json(await service.importLocalState(ownerId(request), parsed.data.state));
  }));

  router.post('/:wordId/reviews', endpoint(async (request, response) => {
    const wordId = Number(request.params['wordId']);
    if (!Number.isSafeInteger(wordId) || wordId <= 0) {
      response.status(400).json({ error: 'A valid vocabulary word ID is required.' });
      return;
    }
    const parsed = SubmitRatingRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: 'Review rating request is invalid.' });
      return;
    }

    const result = await service.recordReview(
      ownerId(request),
      wordId,
      parsed.data.rating,
      parsed.data.sessionId,
      new Date(parsed.data.reviewedAt),
      parsed.data.expectedRevision,
      parsed.data.expectedResult,
    );
    response.json(result);
  }));

  const safeErrorHandler: ErrorRequestHandler = (error, _request, response, next) => {
    if (response.headersSent) {
      next(error);
      return;
    }
    const status = isPayloadTooLargeError(error) ? 413 : 500;
    response.status(status).json({
      error: status === 413 ? 'Request payload exceeds the allowed size.' : 'Review request could not be completed.',
    });
  };
  router.use(safeErrorHandler);

  return router;
}

function endpoint(
  handler: (request: Request, response: Response) => Promise<void>,
): RequestHandler {
  return (request, response, next) => {
    void handler(request, response).catch((error: unknown) => {
      if (error instanceof ReviewValidationError || error instanceof ZodError) {
        response.status(400).json({ error: error.message });
        return;
      }
      if (error instanceof ReviewConflictError) {
        response.status(409).json({ error: error.message });
        return;
      }
      if (error instanceof ReviewNotFoundError) {
        response.status(404).json({ error: error.message });
        return;
      }
      next(error);
    });
  };
}

function ownerId(request: Request): string {
  const ownerId = getAuthenticatedOwnerId(request);
  if (!ownerId) throw new ReviewValidationError('Authenticated account identifier is unavailable.');
  return ownerId;
}

function queryDate(value: unknown): Date {
  if (value === undefined) return new Date();
  const parsed = IsoDateSchema.safeParse(value);
  if (!parsed.success) throw new ReviewValidationError('A valid ISO date query value is required.');
  return new Date(parsed.data);
}

function isPayloadTooLargeError(error: unknown): boolean {
  return typeof error === 'object'
    && error !== null
    && 'status' in error
    && error.status === 413;
}
