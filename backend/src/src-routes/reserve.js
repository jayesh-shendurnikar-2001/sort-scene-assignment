import express from 'express';
import mongoose from 'mongoose';
import { requireAuth } from '../middleware/auth.js';
import { Event } from '../models/Event.js';
import { Reservation } from '../models/Reservation.js';
import { Seat } from '../models/Seat.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { cleanupExpiredReservations } from '../utils/cleanup.js';
import { normalizeSeatNumbers } from '../utils/validation.js';

export const reserveRouter = express.Router();

reserveRouter.get(
  '/active',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { eventId } = req.query;

    if (!eventId || !mongoose.Types.ObjectId.isValid(eventId)) {
      return res.status(400).json({ message: 'Valid eventId query param is required' });
    }

    await cleanupExpiredReservations();

    const reservation = await Reservation.findOne({
      userId: req.user._id,
      eventId,
      expiresAt: { $gt: new Date() }
    });

    res.json({ reservation: reservation || null });
  })
);

reserveRouter.post(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { eventId } = req.body;
    const seatNumbers = normalizeSeatNumbers(req.body.seatNumbers);

    if (!mongoose.Types.ObjectId.isValid(eventId) || seatNumbers.length === 0) {
      return res.status(400).json({ message: 'Valid eventId and at least one seat are required' });
    }

    await cleanupExpiredReservations();

    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({ message: 'Event not found' });
    }

    const reservationId = new mongoose.Types.ObjectId();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    const updateResult = await Seat.updateMany(
      { eventId, seatNumber: { $in: seatNumbers }, status: 'available' },
      { $set: { status: 'reserved', reservationId, reservedUntil: expiresAt } }
    );

    if (updateResult.modifiedCount !== seatNumbers.length) {
      await Seat.updateMany(
        { eventId, reservationId, status: 'reserved' },
        { $set: { status: 'available' }, $unset: { reservationId: '', reservedUntil: '' } }
      );

      const currentlyAvailableSeats = await Seat.find({
        eventId,
        seatNumber: { $in: seatNumbers },
        status: 'available'
      }).select('seatNumber');
      const availableSet = new Set(currentlyAvailableSeats.map((seat) => seat.seatNumber));
      const unavailable = seatNumbers.filter((seatNumber) => !availableSet.has(seatNumber));

      return res.status(409).json({
        message: `Some seats are no longer available: ${unavailable.join(', ')}`
      });
    }

    const reservation = await Reservation.create({ _id: reservationId, userId: req.user._id, eventId, seatNumbers, expiresAt });
    res.status(201).json({ reservation });
  })
);
