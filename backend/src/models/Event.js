import mongoose from 'mongoose';

export const EVENT_STATUSES = [
  'draft',
  'upcoming',
  'live',
  'completed',
  'cancelled',
];

function isValidHttpUrl(value) {
  if (!value) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const eventSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Event title is required.'],
      trim: true,
      minlength: [3, 'Event title must be at least 3 characters.'],
      maxlength: [120, 'Event title cannot exceed 120 characters.'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [2000, 'Description cannot exceed 2000 characters.'],
      default: '',
    },
    eventCode: {
      type: String,
      required: [true, 'Event code is required.'],
      unique: true,
      uppercase: true,
      trim: true,
      minlength: [4, 'Event code must be at least 4 characters.'],
      maxlength: [10, 'Event code cannot exceed 10 characters.'],
      match: [/^[A-Z0-9]+$/, 'Event code must contain only uppercase letters and numbers.'],
    },
    organizer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Organizer reference is required.'],
    },
    startDate: {
      type: Date,
      required: [true, 'Start date and time are required.'],
    },
    endDate: {
      type: Date,
      required: [true, 'End date and time are required.'],
      validate: {
        validator(value) {
          if (!this.startDate || !value) return true;
          return new Date(value).getTime() > new Date(this.startDate).getTime();
        },
        message: 'End date must be after the start date.',
      },
    },
    location: {
      type: String,
      required: [true, 'Event location is required.'],
      trim: true,
      minlength: [2, 'Location must be at least 2 characters.'],
      maxlength: [200, 'Location cannot exceed 200 characters.'],
    },
    coverImage: {
      type: String,
      trim: true,
      default: '',
      validate: {
        validator: isValidHttpUrl,
        message: 'Cover image must be a valid http or https URL.',
      },
    },
    status: {
      type: String,
      enum: {
        values: EVENT_STATUSES,
        message: 'Status must be draft, upcoming, live, completed, or cancelled.',
      },
      default: 'upcoming',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id;
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  },
);

eventSchema.index({ organizer: 1, createdAt: -1 });
eventSchema.index({ status: 1, isActive: 1, startDate: 1 });

const Event = mongoose.model('Event', eventSchema);

export default Event;
