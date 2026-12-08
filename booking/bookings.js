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

function bookingsForDate(bookings, date, room = '') {
  const key = typeof date === 'string' ? date : localDateKey(date);
  return bookings.filter((booking) => booking.date === key && (!room || booking.room === room))
    .sort((first, second) => first.start.localeCompare(second.start));
}

function hasBookingConflict(bookings, candidate) {
  return bookings.some((booking) =>
    booking.room === candidate.room && booking.date === candidate.date &&
    booking.start < candidate.end && candidate.start < booking.end
  );
}

const roomLabels = new Map([['Birk', 'Rum 1'], ['Eg', 'Rum 2']]);
const bookingStorageKey = 'group-room-bookings';

function loadBookings() {
  try {
    const saved = globalThis.localStorage?.getItem(bookingStorageKey);
    if (saved == null) return createSampleBookings(new Date());

    const bookings = JSON.parse(saved);
    if (!Array.isArray(bookings)) return [];

    const datePattern = /^\d{4}-\d{2}-\d{2}$/;
    const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
    return bookings.filter((booking) => booking &&
      roomLabels.has(booking.room) &&
      typeof booking.date === 'string' && datePattern.test(booking.date) &&
      typeof booking.start === 'string' && timePattern.test(booking.start) &&
      typeof booking.end === 'string' && timePattern.test(booking.end) &&
      booking.start < booking.end
    );
  } catch {
    return [];
  }
}

function renderBookings(table, emptyMessage, bookings) {
  const body = table.tBodies[0];
  body.replaceChildren();

  for (const { room, start, end } of bookings) {
    const row = body.insertRow();
    row.insertCell().textContent = roomLabels.get(room) ?? room;
    row.insertCell().textContent = start;
    row.insertCell().textContent = end;
  }

  table.hidden = bookings.length === 0;
  emptyMessage.hidden = bookings.length > 0;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { createSampleBookings, bookingsForDate, renderBookings };
} else {
  const bookings = loadBookings();
  const table = document.getElementById('booking-table');
  const count = table && document.getElementById('booking-count');
  const emptyMessage = document.getElementById('booking-empty');
  const filters = table && document.getElementById('booking-filters');
  const filterDate = filters && filters.querySelector('#filter-date');
  const filterRoom = filters && filters.querySelector('#filter-room');

  function updateSchedule() {
    if (!table || !emptyMessage) return;

    const date = filterDate?.value || new Date();
    const room = filterRoom?.value || '';
    const visibleBookings = bookingsForDate(bookings, date, room);
    renderBookings(table, emptyMessage, visibleBookings);
    if (count) count.textContent = `Antal bookinger: ${visibleBookings.length}`;
  }

  filters?.addEventListener('change', updateSchedule);
  updateSchedule();

  const form = document.getElementById('booking-form');
  if (form) {
    const error = document.getElementById('booking-error');
    const status = document.getElementById('booking-status');

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      status.textContent = '';

      const { room, date, start, end } = form.elements;
      if (!room.value || !date.value || !start.value || !end.value) {
        error.textContent = 'Vælg et rum, og udfyld dato, starttid og sluttid.';
        return;
      }
      if (end.value <= start.value) {
        error.textContent = 'Sluttiden skal være efter starttiden.';
        return;
      }

      const candidate = { room: room.value, date: date.value, start: start.value, end: end.value };
      if (hasBookingConflict(bookings, candidate)) {
        error.textContent = 'Rummet er allerede booket i det valgte tidsrum.';
        return;
      }

      bookings.push(candidate);
      updateSchedule();
      error.textContent = '';
      form.reset();
      try {
        localStorage.setItem(bookingStorageKey, JSON.stringify(bookings));
        status.textContent = 'Bookingen er gemt.';
      } catch {
        status.textContent = 'Bookingen vises på denne side. Browseren kunne ikke gemme den til næste besøg.';
      }
    });
  }
}
