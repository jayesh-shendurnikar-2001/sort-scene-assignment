import { useEffect, useMemo, useState } from 'react';
import { api } from './api.js';

function getSavedUser() {
  try {
    const rawUser = localStorage.getItem('ticket_user');
    return rawUser ? JSON.parse(rawUser) : null;
  } catch (_error) {
    localStorage.removeItem('ticket_token');
    localStorage.removeItem('ticket_user');
    return null;
  }
}

function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(new Date(value));
}

function AuthPanel({ onAuth }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      const data = await api(`/auth/${mode}`, {
        method: 'POST',
        body: JSON.stringify(form)
      });
      localStorage.setItem('ticket_token', data.token);
      localStorage.setItem('ticket_user', JSON.stringify(data.user));
      onAuth(data.user);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="auth-shell">
      <div className="auth-panel">
        <p className="eyebrow">Seat reservations</p>
        <h1>Book event tickets without losing your seats.</h1>
        <form onSubmit={submit} className="stack">
          {mode === 'register' && (
            <label>
              Name
              <input
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                autoComplete="name"
              />
            </label>
          )}
          <label>
            Email
            <input
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
              autoComplete="email"
              type="email"
            />
          </label>
          <label>
            Password
            <input
              value={form.password}
              onChange={(event) => setForm({ ...form, password: event.target.value })}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              type="password"
            />
          </label>
          {error && <div className="alert">{error}</div>}
          <button className="primary" disabled={loading}>
            {loading ? 'Please wait...' : mode === 'login' ? 'Log in' : 'Create account'}
          </button>
        </form>
        <button className="link-button" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
          {mode === 'login' ? 'Need an account?' : 'Already registered?'}
        </button>
      </div>
    </section>
  );
}

function EventList({ events, selectedEventId, onSelect }) {
  return (
    <aside className="event-list">
      <div className="section-heading">
        <span>Events</span>
        <strong>{events.length}</strong>
      </div>
      {events.map((event) => (
        <button
          key={event._id}
          className={`event-card ${selectedEventId === event._id ? 'active' : ''}`}
          onClick={() => onSelect(event._id)}
        >
          <span>{event.name}</span>
          <small>{event.venue}</small>
          <small>{formatDate(event.dateTime)}</small>
          <b>{event.availableSeats} seats left</b>
        </button>
      ))}
    </aside>
  );
}

function SeatGrid({ seats, selectedSeats, onToggle, disabled }) {
  return (
    <div className="seat-grid" aria-label="Seat grid">
      {seats.map((seat) => {
        const isSelected = selectedSeats.includes(seat.seatNumber);
        return (
          <button
            key={seat._id}
            className={`seat ${seat.status} ${isSelected ? 'selected' : ''}`}
            disabled={disabled || seat.status !== 'available'}
            onClick={() => onToggle(seat.seatNumber)}
            title={`${seat.seatNumber} is ${seat.status}`}
          >
            {seat.seatNumber}
          </button>
        );
      })}
    </div>
  );
}

function Countdown({ expiresAt, onExpired }) {
  const [now, setNow] = useState(Date.now());
  const remaining = Math.max(0, new Date(expiresAt).getTime() - now);
  const minutes = Math.floor(remaining / 60000);
  const seconds = Math.floor((remaining % 60000) / 1000);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (remaining === 0) {
      onExpired();
    }
  }, [remaining, onExpired]);

  return (
    <div className="timer">
      <span>Reservation expires in</span>
      <strong>
        {String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}
      </strong>
    </div>
  );
}

function BookingFlow({ eventId }) {
  const [event, setEvent] = useState(null);
  const [seats, setSeats] = useState([]);
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [reservation, setReservation] = useState(null);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  async function loadEvent() {
    if (!eventId) return;
    const data = await api(`/events/${eventId}`);
    setEvent(data.event);
    setSeats(data.seats);
    return data;
  }

  async function loadActiveReservation() {
    if (!eventId) return;
    try {
      const data = await api(`/reserve/active?eventId=${eventId}`);
      if (data.reservation) {
        setReservation(data.reservation);
        setSelectedSeats(data.reservation.seatNumbers);
        setMessage('You have an active reservation. Confirm before the timer ends.');
      }
    } catch (_error) {
      // No active reservation or not authenticated — ignore
    }
  }

  useEffect(() => {
    setEvent(null);
    setSeats([]);
    setSelectedSeats([]);
    setReservation(null);
    setMessage('');
    loadEvent()
      .then(() => loadActiveReservation())
      .catch((error) => setMessage(error.message));
  }, [eventId]);

  const selectedLabel = useMemo(() => selectedSeats.join(', '), [selectedSeats]);

  function toggleSeat(seatNumber) {
    setSelectedSeats((current) =>
      current.includes(seatNumber) ? current.filter((item) => item !== seatNumber) : [...current, seatNumber]
    );
  }

  async function reserveSeats() {
    setMessage('');
    setLoading(true);

    try {
      const data = await api('/reserve', {
        method: 'POST',
        body: JSON.stringify({ eventId, seatNumbers: selectedSeats })
      });
      setReservation(data.reservation);
      await loadEvent();
      setMessage('Seats reserved. Confirm before the timer ends.');
    } catch (error) {
      setReservation(null);
      await loadEvent().catch(() => {});
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function confirmBooking() {
    setMessage('');
    setLoading(true);

    try {
      await api('/bookings', {
        method: 'POST',
        body: JSON.stringify({ reservationId: reservation._id })
      });
      setReservation(null);
      setSelectedSeats([]);
      await loadEvent();
      setMessage('Booking confirmed. Your seats are locked in.');
    } catch (error) {
      await loadEvent().catch(() => {});
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  if (!eventId) {
    return <main className="empty-state">Select an event to view seats.</main>;
  }

  if (!event) {
    return <main className="empty-state">Loading seats...</main>;
  }

  return (
    <main className="booking-flow">
      <header className="event-header">
        <div>
          <h2>{event.name}</h2>
          <p>
            {event.venue} - {formatDate(event.dateTime)}
          </p>
        </div>
        <div className="legend">
          <span><i className="dot available-dot" />Available</span>
          <span><i className="dot reserved-dot" />Reserved</span>
          <span><i className="dot booked-dot" />Booked</span>
        </div>
      </header>

      <SeatGrid
        seats={seats}
        selectedSeats={selectedSeats}
        onToggle={toggleSeat}
        disabled={Boolean(reservation) || loading}
      />

      <footer className="action-bar">
        <div>
          <span className="muted">Selected seats</span>
          <strong>{selectedSeats.length ? selectedLabel : 'None'}</strong>
        </div>
        <div className="actions">
          {reservation && (
            <Countdown
              expiresAt={reservation.expiresAt}
              onExpired={() => {
                setReservation(null);
                setMessage('Reservation expired. Please select seats again.');
                loadEvent().catch(() => {});
              }}
            />
          )}
          {!reservation ? (
            <button className="primary" onClick={reserveSeats} disabled={!selectedSeats.length || loading}>
              Reserve
            </button>
          ) : (
            <button className="primary success" onClick={confirmBooking} disabled={loading}>
              Confirm booking
            </button>
          )}
        </div>
      </footer>

      {message && <div className={message.includes('confirmed') || message.includes('reserved') ? 'notice' : 'alert'}>{message}</div>}
    </main>
  );
}

export default function App() {
  const [user, setUser] = useState(getSavedUser);
  const [events, setEvents] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [error, setError] = useState('');

  async function loadEvents() {
    const data = await api('/events');
    setEvents(data.events);
    setSelectedEventId((current) => current || data.events[0]?._id || '');
  }

  useEffect(() => {
    if (!user) return;
    loadEvents().catch((loadError) => setError(loadError.message));
  }, [user]);

  if (!user) {
    return <AuthPanel onAuth={setUser} />;
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Ticket desk</p>
          <h1>Event booking</h1>
        </div>
        <div className="user-box">
          <span>{user.name}</span>
          <button
            className="ghost"
            onClick={() => {
              localStorage.removeItem('ticket_token');
              localStorage.removeItem('ticket_user');
              setUser(null);
            }}
          >
            Log out
          </button>
        </div>
      </header>

      {error && <div className="alert">{error}</div>}

      <div className="content-grid">
        <EventList events={events} selectedEventId={selectedEventId} onSelect={setSelectedEventId} />
        <BookingFlow eventId={selectedEventId} />
      </div>
    </div>
  );
}
