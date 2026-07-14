const express = require('express');
const pool = require('../db');
const { requireAdmin } = require('../middleware/auth');

const router = express.Router();

// GET /api/rooms — public (used if you later render rooms dynamically
// on suites.html) and admin dashboard both use this.
router.get('/', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM rooms ORDER BY sort_order ASC');
    res.json({ data: rows });
  } catch (err) {
    console.error('List rooms error:', err);
    res.status(500).json({ error: 'Could not fetch rooms.' });
  }
});

// POST /api/rooms — admin only
router.post('/', requireAdmin, async (req, res) => {
  const { name, description, price, capacity, units } = req.body || {};
  if (!name || price == null) {
    return res.status(400).json({ error: 'name and price are required.' });
  }
  try {
    await pool.query(
      `INSERT INTO rooms (name, description, base_price, capacity, total_units, active)
       VALUES ($1,$2,$3,$4,$5,true)`,
      [name, description || null, price, capacity || 1, units || 1]
    );
    res.json({ ok: true });
  } catch (err) {
    console.error('Create room error:', err);
    res.status(500).json({ error: 'Could not create room.' });
  }
});

// PATCH /api/rooms/:id — admin only (price/capacity/units)
router.patch('/:id', requireAdmin, async (req, res) => {
  const { base_price, capacity, total_units } = req.body || {};
  try {
    await pool.query(
      `UPDATE rooms SET
         base_price  = COALESCE($1, base_price),
         capacity    = COALESCE($2, capacity),
         total_units = COALESCE($3, total_units)
       WHERE id = $4`,
      [base_price, capacity, total_units, req.params.id]
    );
    res.json({ ok: true });
  } catch (err) {
    console.error('Update room error:', err);
    res.status(500).json({ error: 'Could not update room.' });
  }
});

// PATCH /api/rooms/:id/active — admin only (toggle visibility)
router.patch('/:id/active', requireAdmin, async (req, res) => {
  const { active } = req.body || {};
  try {
    await pool.query('UPDATE rooms SET active = $1 WHERE id = $2', [!!active, req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    console.error('Toggle room active error:', err);
    res.status(500).json({ error: 'Could not update room.' });
  }
});

// DELETE /api/rooms/:id — admin only
router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    await pool.query('DELETE FROM rooms WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete room error:', err);
    res.status(500).json({ error: 'Could not delete room.' });
  }
});

module.exports = router;
