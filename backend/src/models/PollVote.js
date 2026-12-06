import mongoose from 'mongoose';

const pollVoteSchema = new mongoose.Schema(
  {
    pollId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Poll',
      required: [true, 'Poll ID is required.'],
    },
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: [true, 'Event ID is required.'],
    },
    participantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Participant ID is required.'],
    },
    selectedOptions: {
      type: [Number],
      required: [true, 'At least one option must be selected.'],
      validate: {
        validator(values) {
          if (!Array.isArray(values) || values.length === 0) return false;
          const allIntegers = values.every((idx) => Number.isInteger(idx) && idx >= 0);
          if (!allIntegers) return false;
          return new Set(values).size === values.length;
        },
        message: 'Selected options must be a non-empty list of unique valid option indexes.',
      },
    },
    votedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: false,
  },
);

pollVoteSchema.index({ pollId: 1, participantId: 1 }, { unique: true });
pollVoteSchema.index({ eventId: 1, pollId: 1 });

const PollVote = mongoose.model('PollVote', pollVoteSchema);

export default PollVote;
