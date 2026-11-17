const express = require('express');
const pool = require('../config/database');
const authRoutes = require('./authRoutes');
const clientRoutes = require('./clientRoutes');
const adminRoutes = require('./adminRoutes');
const complianceRoutes = require('./complianceRoutes');
const aiRoutes = require('./aiRoutes');
const documentRoutes = require('./documentRoutes');

const router = express.Router();

router.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', db: 'connected', app: 'compliance-api', timestamp: new Date().toISOString() });
  } catch (err) {
    res.status(500).json({ status: 'error', db: 'disconnected', error: err.message });
  }
});

router.use('/auth', authRoutes);
router.use('/clients', clientRoutes);
router.use('/admin', adminRoutes);
router.use('/compliance', complianceRoutes);
router.use('/ai', aiRoutes);
router.use('/documents', documentRoutes);

module.exports = router;
