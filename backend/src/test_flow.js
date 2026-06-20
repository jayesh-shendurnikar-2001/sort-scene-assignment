import mongoose from 'mongoose';
import { User } from './models/User.js';
import { Event } from './models/Event.js';
import { Seat } from './models/Seat.js';
import { Reservation } from './models/Reservation.js';
import { Booking } from './models/Booking.js';

const API_URL = 'http://localhost:5000/api';

async function runTests() {
  console.log('--- Starting Booking Flow Verification ---');
  
  // 1. Connect to MongoDB for direct verification/modifications
  const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/ticket-booking';
  await mongoose.connect(mongoUri);
  console.log('Connected to MongoDB.');

  // Clean test users if they exist
  await User.deleteMany({ email: { $in: ['usera@test.com', 'userb@test.com'] } });

  // 2. Register User A and User B
  console.log('\nRegistering User A...');
  const resRegA = await fetch(`${API_URL}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'User A', email: 'usera@test.com', password: 'password123' })
  });
  const dataRegA = await resRegA.json();
  if (!resRegA.ok) throw new Error(`User A registration failed: ${dataRegA.message}`);
  const tokenA = dataRegA.token;
  console.log('User A registered. Token received.');

  console.log('\nRegistering User B...');
  const resRegB = await fetch(`${API_URL}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'User B', email: 'userb@test.com', password: 'password123' })
  });
  const dataRegB = await resRegB.json();
  if (!resRegB.ok) throw new Error(`User B registration failed: ${dataRegB.message}`);
  const tokenB = dataRegB.token;
  console.log('User B registered. Token received.');

  // 3. Fetch events
  console.log('\nFetching events...');
  const resEvents = await fetch(`${API_URL}/events`);
  const { events } = await resEvents.json();
  if (events.length === 0) throw new Error('No events available.');
  const event = events[0];
  console.log(`Using event: "${event.name}" at ${event.venue} (ID: ${event._id})`);

  // Ensure seats A1, A2, A3 are available in DB first
  await Seat.updateMany(
    { eventId: event._id, seatNumber: { $in: ['A1', 'A2', 'A3'] } },
    { $set: { status: 'available' }, $unset: { reservationId: '', reservedUntil: '' } }
  );
  // Delete existing bookings/reservations for these seats
  await Reservation.deleteMany({ eventId: event._id });
  await Booking.deleteMany({ eventId: event._id, seatNumbers: { $in: ['A1', 'A2', 'A3'] } });

  // 4. User A reserves A1 & A2
  console.log('\nUser A reserving seats A1 and A2...');
  const resReserveA = await fetch(`${API_URL}/reserve`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${tokenA}`
    },
    body: JSON.stringify({ eventId: event._id, seatNumbers: ['A1', 'A2'] })
  });
  const dataReserveA = await resReserveA.json();
  if (!resReserveA.ok) throw new Error(`User A reserve failed: ${dataReserveA.message}`);
  const reservationA = dataReserveA.reservation;
  console.log(`Reservation A created (ID: ${reservationA._id}). Expires at: ${reservationA.expiresAt}`);

  // 5. Test Double-Booking Prevention: User B tries to reserve A2 & A3
  console.log('\nUser B attempting to reserve overlapping seats A2 and A3...');
  const resReserveB = await fetch(`${API_URL}/reserve`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${tokenB}`
    },
    body: JSON.stringify({ eventId: event._id, seatNumbers: ['A2', 'A3'] })
  });
  const dataReserveB = await resReserveB.json();
  console.log(`Response status code: ${resReserveB.status}`);
  console.log(`Response message: ${dataReserveB.message}`);

  if (resReserveB.status !== 409) {
    throw new Error('Expected 409 Conflict status for overlapping reservation, but got ' + resReserveB.status);
  }
  console.log('SUCCESS: Overlapping reservation correctly blocked!');

  // Verify A3 was rolled back to 'available'
  const seatA3 = await Seat.findOne({ eventId: event._id, seatNumber: 'A3' });
  if (seatA3.status !== 'available') {
    throw new Error(`Expected seat A3 to be available, but got: ${seatA3.status}`);
  }
  console.log('SUCCESS: Seat A3 rolled back to "available" correctly.');

  // 6. Test Expiration Cleanup
  console.log('\nSetting up User B reservation for A3...');
  const resReserveB2 = await fetch(`${API_URL}/reserve`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${tokenB}`
    },
    body: JSON.stringify({ eventId: event._id, seatNumbers: ['A3'] })
  });
  const dataReserveB2 = await resReserveB2.json();
  if (!resReserveB2.ok) throw new Error(`User B reservation failed: ${dataReserveB2.message}`);
  const reservationB = dataReserveB2.reservation;
  console.log(`User B reserved A3 (Reservation ID: ${reservationB._id}).`);

  // Manually expire User B's reservation in DB
  console.log('Expiring User B\'s reservation in DB...');
  const pastDate = new Date(Date.now() - 1000);
  await Reservation.updateOne({ _id: reservationB._id }, { $set: { expiresAt: pastDate } });
  await Seat.updateOne({ reservationId: reservationB._id }, { $set: { reservedUntil: pastDate } });

  // Try to confirm User B's booking (should fail because reservation is expired)
  console.log('User B attempting to confirm booking of expired reservation...');
  const resBookingB = await fetch(`${API_URL}/bookings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${tokenB}`
    },
    body: JSON.stringify({ reservationId: reservationB._id })
  });
  const dataBookingB = await resBookingB.json();
  console.log(`Response status code: ${resBookingB.status}`);
  console.log(`Response message: ${dataBookingB.message}`);

  if (resBookingB.status !== 409) {
    throw new Error('Expected 409 Conflict for expired booking, but got ' + resBookingB.status);
  }
  console.log('SUCCESS: Booking of expired reservation correctly blocked!');

  // Verify seat A3 was automatically released back to available by cleanup during the request
  const releasedSeatA3 = await Seat.findOne({ eventId: event._id, seatNumber: 'A3' });
  if (releasedSeatA3.status !== 'available') {
    throw new Error(`Expected seat A3 to be released to available after expired booking request, but got: ${releasedSeatA3.status}`);
  }
  console.log('SUCCESS: Seat A3 automatically released back to "available" by cleanup.');

  // 7. Confirm User A's reservation (A1 & A2)
  console.log('\nUser A confirming booking...');
  const resBookingA = await fetch(`${API_URL}/bookings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${tokenA}`
    },
    body: JSON.stringify({ reservationId: reservationA._id })
  });
  const dataBookingA = await resBookingA.json();
  if (!resBookingA.ok) throw new Error(`User A booking failed: ${dataBookingA.message}`);
  console.log('User A booking confirmed successfully!');

  // Verify seats A1 & A2 status in DB
  const seatsA1A2 = await Seat.find({ eventId: event._id, seatNumber: { $in: ['A1', 'A2'] } });
  for (const seat of seatsA1A2) {
    if (seat.status !== 'booked') {
      throw new Error(`Expected seat ${seat.seatNumber} to be "booked", but got: ${seat.status}`);
    }
  }
  console.log('SUCCESS: Seats A1 and A2 marked as "booked" in DB.');

  // Clean up test data
  await User.deleteMany({ email: { $in: ['usera@test.com', 'userb@test.com'] } });
  await Seat.updateMany(
    { eventId: event._id, seatNumber: { $in: ['A1', 'A2', 'A3'] } },
    { $set: { status: 'available' }, $unset: { reservationId: '', reservedUntil: '' } }
  );

  console.log('\n--- All Automated Verification Tests Passed! ---');
  await mongoose.disconnect();
  process.exit(0);
}

runTests().catch(async (error) => {
  console.error('\nFAILURE:', error.message);
  try {
    await mongoose.disconnect();
  } catch {}
  process.exit(1);
});
