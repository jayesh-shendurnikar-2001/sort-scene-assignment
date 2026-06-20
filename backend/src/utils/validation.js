export function normalizeSeatNumbers(seatNumbers) {
  if (!Array.isArray(seatNumbers)) {
    return [];
  }

  return [...new Set(seatNumbers.map((seat) => String(seat).trim().toUpperCase()).filter(Boolean))];
}
