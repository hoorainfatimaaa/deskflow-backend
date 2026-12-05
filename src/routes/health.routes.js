const { Router } = require('express');
const { mongoStatus } = require('../config/db');
const { redisStatus } = require('../config/redis');
const { kafkaStatus } = require('../config/kafka');

const router = Router();

router.get('/live', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

router.get('/ready', (req, res) => {
  const checks = {
    mongodb: mongoStatus(),
    redis: redisStatus(),
    kafka: kafkaStatus(),
  };

  let status = 'ok';
  if (checks.redis === 'down' || checks.kafka === 'down') status = 'degraded';
  if (checks.mongodb === 'down') status = 'down';

  res.status(status === 'down' ? 503 : 200).json({ status, checks });
});

module.exports = router;