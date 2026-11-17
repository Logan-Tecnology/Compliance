const express = require('express');
const pool = require('../config/database');
const { createAuthMiddleware } = require('../middlewares/auth');
const { requireClientAccess } = require('../middlewares/clientAccess');
const clientController = require('../controllers/clientController');

const router = express.Router();
const authenticate = createAuthMiddleware(pool);

router.get('/', authenticate, clientController.listClients);
router.get('/:clientId/contracts', authenticate, requireClientAccess(), clientController.listContracts);

module.exports = router;
