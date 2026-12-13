const router = require('express').Router();
const requireAuth = require('../middleware/auth');
const validate = require('../middleware/validate');
const { monitorSchema } = require('../utils/schemas');
const c = require('../controllers/monitorController');

router.use(requireAuth);

router.route('/').get(c.list).post(validate(monitorSchema), c.create);
router.route('/:id').get(c.getOne).put(validate(monitorSchema), c.update).delete(c.remove);
router.patch('/:id/toggle', c.toggle);
router.post('/:id/check-now', c.checkNow);
router.get('/:id/checks', c.getChecks);
router.get('/:id/stats', c.getMonitorStats);
router.get('/:id/incidents', c.getIncidents);

module.exports = router;
