import express from 'express';
import mongoose from 'mongoose';
import { Event } from '../models/Event.js';
import { Seat } from '../models/Seat.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { cleanupExpiredReservations } from '../utils/cleanup.js';

export const eventRouter = express.Router();

eventRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    await cleanupExpiredReservations();

    const events = await Event.aggregate([
      {
        $lookup: {
          from: 'seats',
          localField: '_id',
          foreignField: 'eventId',
          as: 'seats'
        }
      },
      {
        $project: {
          name: 1,
          dateTime: 1,
          venue: 1,
          totalSeats: 1,
          availableSeats: {
            $size: {
              $filter: {
                input: '$seats',
                as: 'seat',
                cond: { $eq: ['$$seat.status', 'available'] }
              }
            }
          }
        }
      },
      { $sort: { dateTime: 1 } }
    ]);

    res.json({ events });
  })
);

eventRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid event id' });
    }

    await cleanupExpiredReservations();

    const event = await Event.findById(req.params.id);
    if (!event) {
      return res.status(404).json({ message: 'Event not found' });
    }

    const seats = await Seat.find({ eventId: event._id })
      .select('seatNumber status reservedUntil')
      .sort({ seatNumber: 1 });

    res.json({ event, seats });
  })
);
