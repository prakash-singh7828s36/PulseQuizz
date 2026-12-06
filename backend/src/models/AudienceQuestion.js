import mongoose from 'mongoose';

export const QA_STATUSES = ['pending', 'approved', 'rejected', 'answered'];

const audienceQuestionSchema = new mongoose.Schema(
  {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: [true, 'Event reference is required.'],
    },
    organizerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Organizer reference is required.'],
    },
    participantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Participant reference is required.'],
    },
    questionText: {
      type: String,
      required: [true, 'Question text is required.'],
      trim: true,
      minlength: [5, 'Question must be at least 5 characters.'],
      maxlength: [500, 'Question cannot exceed 500 characters.'],
      validate: {
        validator(value) {
          return typeof value === 'string' && value.trim().length >= 5 && value.trim().length <= 500;
        },
        message: 'Question must be between 5 and 500 characters.',
      },
    },
    status: {
      type: String,
      enum: {
        values: QA_STATUSES,
        message: 'Question status must be pending, approved, rejected, or answered.',
      },
      default: 'pending',
    },
    upvotesCount: {
      type: Number,
      default: 0,
      min: [0, 'Upvote count cannot be negative.'],
    },
    upvotedBy: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
        },
      ],
      default: [],
      validate: {
        validator(arr) {
          if (!Array.isArray(arr)) return false;
          const unique = new Set(arr.map((id) => id.toString()));
          return unique.size === arr.length;
        },
        message: 'Duplicate upvotes from the same participant are not allowed.',
      },
    },
    isPinned: {
      type: Boolean,
      default: false,
    },
    isHighlighted: {
      type: Boolean,
      default: false,
    },
    answerText: {
      type: String,
      trim: true,
      maxlength: [2000, 'Answer cannot exceed 2000 characters.'],
      default: '',
    },
    answeredAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

audienceQuestionSchema.pre('save', function syncUpvoteCount(next) {
  if (Array.isArray(this.upvotedBy)) {
    const seen = new Set();
    const deduped = [];
    for (const id of this.upvotedBy) {
      const key = id.toString();
      if (!seen.has(key)) {
        seen.add(key);
        deduped.push(id);
      }
    }
    this.upvotedBy = deduped;
    this.upvotesCount = deduped.length;
  } else {
    this.upvotesCount = 0;
  }

  if (this.status === 'pending' || this.status === 'rejected') {
    this.isPinned = false;
    this.isHighlighted = false;
  }

  next();
});

audienceQuestionSchema.index({ eventId: 1, status: 1, createdAt: -1 });
audienceQuestionSchema.index({ eventId: 1, createdAt: -1 });
audienceQuestionSchema.index({ status: 1, createdAt: -1 });
audienceQuestionSchema.index({ eventId: 1, participantId: 1, createdAt: -1 });
audienceQuestionSchema.index(
  { eventId: 1 },
  {
    unique: true,
    partialFilterExpression: { isPinned: true },
    name: 'unique_pinned_question_per_event',
  },
);

const AudienceQuestion = mongoose.model('AudienceQuestion', audienceQuestionSchema);

export default AudienceQuestion;
