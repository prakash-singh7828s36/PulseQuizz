import mongoose from 'mongoose';

export const QUIZ_STATUSES = ['draft', 'active', 'completed'];
export const QUIZ_QUESTION_STATUSES = ['open', 'closed'];

const quizQuestionSchema = new mongoose.Schema(
  {
    questionText: {
      type: String,
      required: [true, 'Question text is required.'],
      trim: true,
      minlength: [3, 'Question text must be at least 3 characters.'],
      maxlength: [400, 'Question text cannot exceed 400 characters.'],
    },
    options: {
      type: [
        {
          type: String,
          trim: true,
          required: [true, 'Option text cannot be empty.'],
          minlength: [1, 'Option text cannot be empty.'],
          maxlength: [150, 'Option text cannot exceed 150 characters.'],
        },
      ],
      required: [true, 'Question options are required.'],
      validate: [
        {
          validator(value) {
            return Array.isArray(value) && value.length >= 2 && value.length <= 6;
          },
          message: 'Each question must have between 2 and 6 options.',
        },
        {
          validator(value) {
            if (!Array.isArray(value)) return false;
            return value.every((opt) => typeof opt === 'string' && opt.trim().length > 0);
          },
          message: 'Question options cannot be empty.',
        },
      ],
    },
    correctOptionIndex: {
      type: Number,
      required: [true, 'Correct option index is required.'],
      validate: {
        validator(value) {
          return (
            Number.isInteger(value) &&
            Array.isArray(this.options) &&
            value >= 0 &&
            value < this.options.length
          );
        },
        message: 'Correct option index must point to a valid option.',
      },
    },
    points: {
      type: Number,
      required: [true, 'Question points are required.'],
      default: 100,
      validate: {
        validator(value) {
          return typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 10000;
        },
        message: 'Points must be a positive number up to 10,000.',
      },
    },
    explanation: {
      type: String,
      trim: true,
      maxlength: [500, 'Explanation cannot exceed 500 characters.'],
      default: '',
    },
  },
  { _id: false },
);

const quizSchema = new mongoose.Schema(
  {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: [true, 'Event ID is required.'],
    },
    organizerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Organizer ID is required.'],
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Quiz title is required.'],
      trim: true,
      minlength: [3, 'Quiz title must be at least 3 characters.'],
      maxlength: [150, 'Quiz title cannot exceed 150 characters.'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [1000, 'Quiz description cannot exceed 1,000 characters.'],
      default: '',
    },
    questions: {
      type: [quizQuestionSchema],
      required: [true, 'At least one question is required.'],
      validate: {
        validator(value) {
          return Array.isArray(value) && value.length >= 1 && value.length <= 50;
        },
        message: 'A quiz must contain between 1 and 50 questions.',
      },
    },
    durationPerQuestion: {
      type: Number,
      required: [true, 'Duration per question is required.'],
      default: 30,
      validate: {
        validator(value) {
          return Number.isInteger(value) && value >= 5 && value <= 300;
        },
        message: 'Duration per question must be between 5 and 300 seconds.',
      },
    },
    status: {
      type: String,
      enum: {
        values: QUIZ_STATUSES,
        message: 'Quiz status must be draft, active, or completed.',
      },
      default: 'draft',
    },
    currentQuestionIndex: {
      type: Number,
      default: -1,
    },
    questionStatus: {
      type: String,
      enum: {
        values: QUIZ_QUESTION_STATUSES,
        message: 'Question status must be open or closed.',
      },
      default: 'closed',
    },
    questionStartedAt: {
      type: Date,
      default: null,
    },
    questionEndsAt: {
      type: Date,
      default: null,
    },
    startsAt: {
      type: Date,
      default: null,
    },
    endsAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

quizSchema.index({ eventId: 1, createdAt: -1 });
quizSchema.index({ eventId: 1, status: 1 });
quizSchema.index(
  { eventId: 1 },
  {
    name: 'unique_active_quiz_per_event',
    unique: true,
    partialFilterExpression: { status: 'active' },
  },
);

const Quiz = mongoose.model('Quiz', quizSchema);

export default Quiz;
