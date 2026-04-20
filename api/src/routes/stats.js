const express = require('express');
const logger = require('../config/logger');
const { getQueue } = require('../services/queue');

const router = express.Router();

// GET /api/stats - Get queue statistics
router.get('/stats', async (req, res) => {
  try {
    const queue = getQueue();

    // Get counts from queue
    const counts = await queue.getJobCounts();

    const stats = {
      queued: counts.waiting || 0,
      processing: counts.active || 0,
      completed: counts.completed || 0,
      failed: counts.failed || 0,
      delayed: counts.delayed || 0,
      timestamp: new Date().toISOString(),
    };

    logger.info(`Stats requested - queued: ${stats.queued}, processing: ${stats.processing}, completed: ${stats.completed}`);

    res.json(stats);
  } catch (error) {
    logger.error('Error getting stats:', error);
    res.status(500).json({
      error: 'Failed to get statistics',
      message: error.message,
    });
  }
});

module.exports = router;
