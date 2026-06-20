import mongoose from 'mongoose';

const bookingSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    seatNumbers: [{ type: String, required: true, trim: true }]
  },
  { timestamps: true }
);

export const Booking = mongoose.model('Booking', bookingSchema);
