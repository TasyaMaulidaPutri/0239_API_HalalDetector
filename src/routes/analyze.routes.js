const { Router } = require('express');
const authenticate = require('../middleware/auth');
const controller = require('../controllers/analyze.controller');

const router = Router();

router.post('/', authenticate, controller.analyze);

module.exports = router;
