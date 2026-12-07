function localDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Booking dates use YYYY-MM-DD and local times use HH:mm.
function createSampleBookings(date) {
  const key = localDateKey(date);
  return [
    { date: key, room: 'Birk', start: '13:00', end: '14:30' },
    { date: key, room: 'Birk', start: '09:00', end: '10:00' },
    { date: key, room: 'Eg', start: '10:30', end: '12:00' },
  ];
}

function bookingsForDate(bookings, date) {
  const key = localDateKey(date);
  return bookings.filter((booking) => booking.date === key)
    .sort((first, second) => first.start.localeCompare(second.start));
}

function renderBookings(table, emptyMessage, bookings) {
  const body = table.tBodies[0];
  body.replaceChildren();

  for (const { room, start, end } of bookings) {
    const row = body.insertRow();
    row.insertCell().textContent = room;
    row.insertCell().textContent = start;
    row.insertCell().textContent = end;
  }

  table.hidden = bookings.length === 0;
  emptyMessage.hidden = bookings.length > 0;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { createSampleBookings, bookingsForDate, renderBookings };
} else {
  const today = new Date();
  renderBookings(
    document.getElementById('booking-table'),
    document.getElementById('booking-empty'),
    bookingsForDate(createSampleBookings(today), today),
  );
}
