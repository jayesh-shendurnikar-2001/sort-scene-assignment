import mongoose from 'mongoose';

const reservationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    seatNumbers: [{ type: String, required: true, trim: true }],
    expiresAt: { type: Date, required: true, index: true }
  },
  { timestamps: true }
);

export const Reservation = mongoose.model('Reservation', reservationSchema);
