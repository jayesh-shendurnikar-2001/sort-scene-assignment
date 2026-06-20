import { Reservation } from '../models/Reservation.js';
import { Seat } from '../models/Seat.js';

export async function cleanupExpiredReservations() {
  const now = new Date();
  const expiredReservations = await Reservation.find({ expiresAt: { $lte: now } });

  for (const reservation of expiredReservations) {
    await Seat.updateMany(
      {
        eventId: reservation.eventId,
        seatNumber: { $in: reservation.seatNumbers },
        status: 'reserved',
        reservationId: reservation._id
      },
      {
        $set: { status: 'available' },
        $unset: { reservationId: '', reservedUntil: '' }
      }
    );
  }

  if (expiredReservations.length > 0) {
    await Reservation.deleteMany({ _id: { $in: expiredReservations.map((item) => item._id) } });
  }
}
