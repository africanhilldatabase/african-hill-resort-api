const express = require('express');
const pool = require('../db');

const router = express.Router();

// POST /api/hubtel/webhook
// Hubtel calls this directly from their servers after a payment completes,
// independent of whether the customer's browser makes it back to
// book-now.html. This is the piece the old Netlify/Supabase setup was
// missing — without it, a payment can succeed on Hubtel's side while the
// browser redirect fails (closed tab, network drop, etc.) and the booking
// never gets recorded.
router.post('/webhook', async (req, res) => {
  const body = req.body || {};

  // Hubtel's callback payload shape varies by integration type; log the
  // raw body so you can see the real shape in Railway logs on first use
  // and adjust the field names below if needed.
  console.log('Hubtel webhook received:', JSON.stringify(body));

  const clientReference =
    body.ClientReference || body.clientReference || (body.Data && body.Data.ClientReference);
  const status =
    (body.Status || body.status || (body.Data && body.Data.Status) || '').toLowerCase();
  const hubtelRef =
    body.TransactionId || body.transactionId || (body.Data && body.Data.TransactionId);

  try {
    if (clientReference) {
      await pool.query(
        `UPDATE payments SET status = $1, hubtel_ref = COALESCE($2, hubtel_ref), raw_payload = raw_payload || $3
         WHERE ref_no = $4`,
        [
          status.includes('success') || status.includes('paid') ? 'success' : status || 'unknown',
          hubtelRef || null,
          JSON.stringify({ webhook: body }),
          clientReference,
        ]
      );
    }
    // Always 200 — Hubtel will retry on non-2xx responses.
    res.sendStatus(200);
  } catch (err) {
    console.error('Hubtel webhook processing error:', err);
    res.sendStatus(200);
  }
});

module.exports = router;
