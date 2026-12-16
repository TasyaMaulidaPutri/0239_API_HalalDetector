const { Router } = require('express');
const authenticate = require('../middleware/auth');
const controller = require('../controllers/scan.controller');

const router = Router();

// Semua endpoint riwayat & favorit wajib login (REQ-AUTH-9)
router.use(authenticate);

router.get('/', controller.list);
router.post('/', controller.create);
router.post('/bulk-delete', controller.bulkRemove);
router.get('/:id', controller.detail);
router.patch('/:id', controller.update);
router.delete('/:id', controller.remove);

module.exports = router;
