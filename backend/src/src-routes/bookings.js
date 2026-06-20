import express from 'express';
import mongoose from 'mongoose';
import { requireAuth } from '../middleware/auth.js';
import { Booking } from '../models/Booking.js';
import { Reservation } from '../models/Reservation.js';
import { Seat } from '../models/Seat.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { cleanupExpiredReservations } from '../utils/cleanup.js';

export const bookingRouter = express.Router();

bookingRouter.post(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { reservationId } = req.body;

    if (!mongoose.Types.ObjectId.isValid(reservationId)) {
      return res.status(400).json({ message: 'Valid reservationId is required' });
    }

    await cleanupExpiredReservations();

    const reservation = await Reservation.findOne({
      _id: reservationId,
      userId: req.user._id,
      expiresAt: { $gt: new Date() }
    });

    if (!reservation) {
      return res.status(409).json({ message: 'Reservation expired or not found' });
    }

    const updateResult = await Seat.updateMany(
      {
        eventId: reservation.eventId,
        seatNumber: { $in: reservation.seatNumbers },
        status: 'reserved',
        reservationId: reservation._id
      },
      {
        $set: { status: 'booked' },
        $unset: { reservationId: '', reservedUntil: '' }
      }
    );

    if (updateResult.modifiedCount !== reservation.seatNumbers.length) {
      return res.status(409).json({ message: 'Reserved seats are no longer available for booking' });
    }

    const booking = await Booking.create({
      userId: req.user._id,
      eventId: reservation.eventId,
      seatNumbers: reservation.seatNumbers
    });

    await Reservation.deleteOne({ _id: reservation._id });
    res.status(201).json({ booking });
  })
);
