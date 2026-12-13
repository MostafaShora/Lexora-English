import type { Model } from 'mongoose';
import type {
  ReviewRepository,
  ReviewStatePayload,
  StoredReviewState,
} from '../types/review.types.js';

export class MongooseReviewRepository implements ReviewRepository {
  constructor(private readonly model: Model<StoredReviewState>) {}

  async findByOwner(ownerId: string): Promise<StoredReviewState | null> {
    return this.model.findOne({ ownerId }).lean().exec();
  }

  async createForOwner(
    ownerId: string,
    state: ReviewStatePayload,
  ): Promise<StoredReviewState> {
    const created = new this.model({
      ...state,
      ownerId,
      revision: 0,
    });
    await created.save();
    return created.toObject();
  }

  async replaceIfRevisionMatches(
    ownerId: string,
    expectedRevision: number,
    state: ReviewStatePayload,
  ): Promise<StoredReviewState | null> {
    return this.model.findOneAndUpdate(
      { ownerId, revision: expectedRevision },
      {
        $set: {
          schemaVersion: state.schemaVersion,
          schedulerConfig: state.schedulerConfig,
          cards: state.cards,
          history: state.history,
        },
        $inc: { revision: 1 },
      },
      { new: true, runValidators: true },
    ).lean().exec();
  }
}
