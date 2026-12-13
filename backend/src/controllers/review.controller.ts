import type { Request, RequestHandler, Response } from 'express';
import { ZodError } from 'zod';
import {
  IsoDateSchema,
  MigrationRequestSchema,
  SubmitRatingRequestSchema,
} from '../validators/review.schemas.js';
import { getAuthenticatedOwnerId } from '../middlewares/review-auth.middleware.js';
import { ReviewPersistenceService } from '../services/review.service.js';
import {
  ReviewConflictError,
  ReviewNotFoundError,
  ReviewValidationError,
} from '../types/review.types.js';

export class ReviewController {
  constructor(private readonly service: ReviewPersistenceService) {}

  readonly loadState: RequestHandler = this.endpoint(async (request, response) => {
    response.json(await this.service.loadState(
      this.ownerId(request),
      this.queryDate(request.query['now']),
    ));
  });

  readonly getDueCards: RequestHandler = this.endpoint(async (request, response) => {
    response.json(await this.service.getDueCards(
      this.ownerId(request),
      this.queryDate(request.query['now']),
    ));
  });

  readonly getStatistics: RequestHandler = this.endpoint(async (request, response) => {
    response.json(await this.service.getStatistics(
      this.ownerId(request),
      this.queryDate(request.query['now']),
    ));
  });

  readonly migrateLocalState: RequestHandler = this.endpoint(async (request, response) => {
    const parsed = MigrationRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({
        error: 'Migration requires valid local review data and explicit confirmation.',
      });
      return;
    }
    response.status(201).json(await this.service.importLocalState(
      this.ownerId(request),
      parsed.data.state,
    ));
  });

  readonly recordRating: RequestHandler = this.endpoint(async (request, response) => {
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
    response.json(await this.service.recordReview(
      this.ownerId(request),
      wordId,
      parsed.data.rating,
      parsed.data.sessionId,
      new Date(parsed.data.reviewedAt),
      parsed.data.expectedRevision,
      parsed.data.expectedResult,
    ));
  });

  private ownerId(request: Request): string {
    const ownerId = getAuthenticatedOwnerId(request);
    if (!ownerId) throw new ReviewValidationError('Authenticated account identifier is unavailable.');
    return ownerId;
  }

  private queryDate(value: unknown): Date {
    if (value === undefined) return new Date();
    const parsed = IsoDateSchema.safeParse(value);
    if (!parsed.success) throw new ReviewValidationError('A valid ISO date query value is required.');
    return new Date(parsed.data);
  }

  private endpoint(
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
}
