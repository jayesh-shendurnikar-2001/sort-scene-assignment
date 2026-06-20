import { Event } from '../models/Event.js';
import { Seat } from '../models/Seat.js';

const seedEvents = [
  {
    name: 'Indie Night Live',
    venue: 'Riverfront Arena',
    dateTime: new Date('2026-08-12T19:30:00.000Z'),
    totalSeats: 48
  },
  {
    name: 'Standup Saturday',
    venue: 'Civic Arts Theater',
    dateTime: new Date('2026-09-05T18:00:00.000Z'),
    totalSeats: 40
  },
  {
    name: 'Tech Founders Mixer',
    venue: 'Downtown Conference Hall',
    dateTime: new Date('2026-10-18T15:00:00.000Z'),
    totalSeats: 36
  }
];

function seatNumbers(totalSeats) {
  const rows = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  return Array.from({ length: totalSeats }, (_item, index) => {
    const row = rows[Math.floor(index / 8)];
    const number = (index % 8) + 1;
    return `${row}${number}`;
  });
}

export async function seedDatabase() {
  const eventCount = await Event.countDocuments();

  if (eventCount > 0) {
    return;
  }

  for (const eventData of seedEvents) {
    const event = await Event.create(eventData);
    const seats = seatNumbers(event.totalSeats).map((seatNumber) => ({
      eventId: event._id,
      seatNumber,
      status: 'available'
    }));
    await Seat.insertMany(seats);
  }
}
