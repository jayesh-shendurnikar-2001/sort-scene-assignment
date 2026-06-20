import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import mongoose from 'mongoose';
import { authRouter } from './src-routes/auth.js';
import { bookingRouter } from './src-routes/bookings.js';
import { eventRouter } from './src-routes/events.js';
import { reserveRouter } from './src-routes/reserve.js';
import { seedDatabase } from './utils/seed.js';

dotenv.config();

const app = express();
const port = process.env.PORT || 5000;

const allowedOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    if (/^https?:\/\/localhost:\d+$/.test(origin) || origin === allowedOrigin) {
      return callback(null, true);
    }
    callback(new Error('Not allowed by CORS'));
  }
}));
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/auth', authRouter);
app.use('/api/events', eventRouter);
app.use('/api/reserve', reserveRouter);
app.use('/api/bookings', bookingRouter);

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ message: err.message || 'Something went wrong' });
});

async function start() {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/ticket-booking';
  await mongoose.connect(uri);
  await seedDatabase();
  app.listen(port, () => {
    console.log(`API running on http://localhost:${port}`);
  });
}

start().catch((error) => {
  console.error('Failed to start API', error);
  process.exit(1);
});
