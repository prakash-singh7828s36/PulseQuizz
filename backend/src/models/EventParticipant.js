import mongoose from 'mongoose';

const eventParticipantSchema = new mongoose.Schema(
  {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: [true, 'Event reference is required.'],
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User reference is required.'],
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: false,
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

eventParticipantSchema.index({ eventId: 1, userId: 1 }, { unique: true });
eventParticipantSchema.index({ userId: 1, joinedAt: -1 });

const EventParticipant = mongoose.model('EventParticipant', eventParticipantSchema);

export default EventParticipant;
