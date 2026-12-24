const router = require('express').Router();
const { requireAuth } = require('../middleware/auth');
const { getEmotion } = require('../repositories/emotion');

router.use(requireAuth);
router.get('/', async (req, res) => {
  res.json(await getEmotion(Number(req.auth.sub)));
});

module.exports = router;
