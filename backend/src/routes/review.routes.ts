import express, {
  type ErrorRequestHandler,
  type RequestHandler,
} from 'express';
import { ReviewController } from '../controllers/review.controller.js';
import {
  requireAuthenticatedUser,
} from '../middlewares/review-auth.middleware.js';
import { ReviewPersistenceService } from '../services/review.service.js';

export function createReviewRouter(
  authenticate: RequestHandler,
  service: ReviewPersistenceService,
): express.Router {
  const router = express.Router();
  const controller = new ReviewController(service);

  router.use(express.json({ limit: '2mb' }));
  router.use(authenticate, requireAuthenticatedUser);

  router.get('/', controller.loadState);
  router.get('/due', controller.getDueCards);
  router.get('/statistics', controller.getStatistics);
  router.put('/migration', controller.migrateLocalState);
  router.post('/:wordId/reviews', controller.recordRating);

  const safeErrorHandler: ErrorRequestHandler = (error, _request, response, next) => {
    if (response.headersSent) {
      next(error);
      return;
    }
    const status = isPayloadTooLargeError(error) ? 413 : 500;
    response.status(status).json({
      error: status === 413
        ? 'Request payload exceeds the allowed size.'
        : 'Review request could not be completed.',
    });
  };
  router.use(safeErrorHandler);

  return router;
}

function isPayloadTooLargeError(error: unknown): boolean {
  return typeof error === 'object'
    && error !== null
    && 'status' in error
    && error.status === 413;
}
