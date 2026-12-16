const { Router } = require('express');
const authenticate = require('../middleware/auth');
const controller = require('../controllers/avoided.controller');

const router = Router();

router.use(authenticate);

router.get('/', controller.list);
router.post('/', controller.create);
router.get('/:id', controller.detail);
router.patch('/:id', controller.update);
router.delete('/:id', controller.remove);

module.exports = router;
