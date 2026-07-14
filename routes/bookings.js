const express = require('express');
const pool = require('../db');
const { requireAdmin } = require('../middleware/auth');

const router = express.Router();

const HUBTEL_INITIATE_URL = 'https://payproxyapi.hubtel.com/items/initiate';

function hubtelAuthHeader() {
  const basic = Buffer.from(
    `${process.env.HUBTEL_CLIENT_ID}:${process.env.HUBTEL_CLIENT_SECRET}`
  ).toString('base64');
  return `Basic ${basic}`;
}

// ── POST /api/bookings/initiate-payment ──────────────────────────────
// Replaces the old `action: 'initiate_payment'` branch of the Netlify
// function. Called from book-now.html's launchHubtel().
router.post('/initiate-payment', async (req, res) => {
  const {
    totalAmount,
    description,
    clientReference,
    payeeName,
    payeeMobileNumber,
    payeeEmail,
  } = req.body || {};

  if (!totalAmount || !clientReference) {
    return res.status(400).json({ error: 'totalAmount and clientReference are required.' });
  }

  const appUrl = process.env.PUBLIC_APP_URL; // e.g. https://africanhillresort.com

  try {
    const hubtelRes = await fetch(HUBTEL_INITIATE_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: hubtelAuthHeader(),
      },
      body: JSON.stringify({
        totalAmount: Number(totalAmount),
        description: description || 'African Hill Resort Booking',
        callbackUrl: `${process.env.API_PUBLIC_URL}/api/hubtel/webhook`,
        returnUrl: `${appUrl}/book-now.html?hubtel=success&clientReference=${encodeURIComponent(clientReference)}`,
        cancellationUrl: `${appUrl}/book-now.html?hubtel=cancelled&clientReference=${encodeURIComponent(clientReference)}`,
        merchantAccountNumber: process.env.HUBTEL_MERCHANT_ACCOUNT_NUMBER,
        clientReference,
      }),
    });

    const data = await hubtelRes.json();

    // Hubtel's response shape has varied across API versions; support the
    // common ones defensively rather than assuming one exact path.
    const checkoutUrl =
      data.checkoutUrl ||
      (data.data && data.data.checkoutUrl) ||
      (data.data && data.data.checkoutDirectUrl);

    if (!checkoutUrl) {
      console.error('Hubtel initiate response missing checkoutUrl:', data);
      return res.status(502).json({ error: 'Hubtel did not return a checkout URL.', raw: data });
    }

    await pool.query(
      `INSERT INTO payments (ref_no, amount, status, raw_payload)
       VALUES ($1, $2, 'initiated', $3)`,
      [clientReference, totalAmount, JSON.stringify({ request: { payeeName, payeeMobileNumber, payeeEmail }, response: data })]
    );

    res.json({ checkoutUrl });
  } catch (err) {
    console.error('Hubtel initiate error:', err);
    res.status(500).json({ error: 'Could not reach Hubtel.' });
  }
});

// ── POST /api/bookings/check-availability ────────────────────────────
router.post('/check-availability', async (req, res) => {
  const { roomId, checkIn, checkOut } = req.body || {};
  if (!roomId || !checkIn || !checkOut) {
    return res.json({ available: true });
  }

  try {
    const roomRes = await pool.query('SELECT total_units FROM rooms WHERE id = $1', [roomId]);
    const room = roomRes.rows[0];
    if (!room) return res.json({ available: true });

    const overlapRes = await pool.query(
      `SELECT COUNT(*)::int AS cnt FROM bookings
       WHERE room_id = $1
         AND status != 'cancelled'
         AND check_in < $3
         AND check_out > $2`,
      [roomId, checkIn, checkOut]
    );

    const bookedUnits = overlapRes.rows[0].cnt;
    res.json({ available: bookedUnits < room.total_units });
  } catch (err) {
    console.error('Availability check error:', err);
    res.status(500).json({ error: 'Could not check availability.' });
  }
});

// ── POST /api/bookings ────────────────────────────────────────────────
// Replaces `action: 'save_booking'`. Public — called right after a
// successful Hubtel redirect back to book-now.html. Saves the *whole*
// booking (every selected service, not just the room) as one row, with
// `services` holding the full itemized list for the admin receipt view.
router.post('/', async (req, res) => {
  const b = req.body || {};
  if (!b.name || !b.email || !b.phone) {
    return res.status(400).json({ error: 'name, email and phone are required.' });
  }

  try {
    await pool.query(
      `INSERT INTO bookings
        (booking_ref, room_id, room_type, guest_name, email, phone, nationality, guests,
         check_in, check_out, nights, total_price, services, payment_method, payment_ref,
         special_requests, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'confirmed')`,
      [
        b.refNo || null,
        b.roomId || null,
        b.roomName || null,
        b.name,
        b.email,
        b.phone,
        b.nationality || null,
        b.guests || null,
        b.checkIn || null,
        b.checkOut || null,
        b.nights || null,
        b.totalPrice || 0,
        b.services ? JSON.stringify(b.services) : null,
        b.paymentMethod || 'Hubtel Online',
        b.hubtelRef || null,
        b.specialRequests || null,
      ]
    );
    res.json({ ok: true });
  } catch (err) {
    console.error('Save booking error:', err);
    res.status(500).json({ error: 'Could not save booking.' });
  }
});

// ── GET /api/bookings — admin only ──────────────────────────────────
router.get('/', requireAdmin, async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM bookings ORDER BY created_at DESC');
    res.json({ data: rows });
  } catch (err) {
    console.error('List bookings error:', err);
    res.status(500).json({ error: 'Could not fetch bookings.' });
  }
});

// ── PATCH /api/bookings/:id — admin only (update status) ────────────
router.patch('/:id', requireAdmin, async (req, res) => {
  const { status } = req.body || {};
  if (!status) return res.status(400).json({ error: 'status is required.' });

  try {
    await pool.query('UPDATE bookings SET status = $1 WHERE id = $2', [status, req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    console.error('Update booking error:', err);
    res.status(500).json({ error: 'Could not update booking.' });
  }
});

module.exports = router;
