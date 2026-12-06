import mongoose from 'mongoose';

export const POLL_STATUSES = ['draft', 'active', 'closed'];

const pollSchema = new mongoose.Schema(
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
    question: {
      type: String,
      required: [true, 'Poll question is required.'],
      trim: true,
      minlength: [3, 'Poll question must be at least 3 characters.'],
      maxlength: [300, 'Poll question cannot exceed 300 characters.'],
    },
    options: {
      type: [
        {
          type: String,
          trim: true,
          required: [true, 'Poll option text cannot be empty.'],
          minlength: [1, 'Poll option text cannot be empty.'],
          maxlength: [150, 'Each poll option cannot exceed 150 characters.'],
        },
      ],
      required: [true, 'Poll options are required.'],
      validate: [
        {
          validator(value) {
            return Array.isArray(value) && value.length >= 2 && value.length <= 6;
          },
          message: 'A poll must have between 2 and 6 options.',
        },
        {
          validator(value) {
            if (!Array.isArray(value)) return false;
            return value.every((opt) => typeof opt === 'string' && opt.trim().length > 0);
          },
          message: 'Poll options cannot be empty.',
        },
      ],
    },
    status: {
      type: String,
      enum: {
        values: POLL_STATUSES,
        message: 'Poll status must be draft, active, or closed.',
      },
      default: 'draft',
    },
    allowMultipleAnswers: {
      type: Boolean,
      default: false,
    },
    showResults: {
      type: Boolean,
      default: true,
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

pollSchema.pre('validate', function validateSchedule(next) {
  if (this.startsAt && this.endsAt && this.endsAt.getTime() < this.startsAt.getTime()) {
    this.invalidate('endsAt', 'Poll end time cannot be earlier than start time.');
  }
  next();
});

pollSchema.index({ eventId: 1, createdAt: -1 });
pollSchema.index({ eventId: 1, status: 1 });
pollSchema.index(
  { eventId: 1 },
  {
    name: 'unique_active_poll_per_event',
    unique: true,
    partialFilterExpression: { status: 'active' },
  },
);

const Poll = mongoose.model('Poll', pollSchema);

export default Poll;
