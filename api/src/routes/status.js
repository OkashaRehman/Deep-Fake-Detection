const express = require('express');
const logger = require('../config/logger');
const redis = require('../config/redis');
const { getQueue } = require('../services/queue');

const router = express.Router();

// GET /api/status/:taskId - Get task status and result
router.get('/status/:taskId', async (req, res) => {
  try {
    const { taskId } = req.params;
    const queue = getQueue();

    // Get job from queue
    const job = await queue.getJob(taskId);

    if (!job) {
      logger.warn(`Status check for unknown taskId: ${taskId}`);
      return res.status(404).json({
        error: 'Task not found',
      });
    }

    // Get job state
    const state = await job.getState();
    const progress = job.progress();

    // Build response
    const response = {
      taskId,
      status: state,
      progress,
      submittedAt: job.data.submittedAt,
    };

    // If completed, get result from Redis
    if (state === 'completed') {
      const resultKey = `result:${taskId}`;
      const resultStr = await redis.get(resultKey);
      
      if (resultStr) {
        const result = JSON.parse(resultStr);
        response.verdict = result.verdict;
        response.confidence = result.confidence;
        response.completedAt = result.completedAt;
      }
    }

    // If failed, get error info
    if (state === 'failed') {
      response.error = job.failedReason;
      response.attempts = job.attemptsMade;
      response.maxAttempts = job.opts.attempts;
    }

    logger.info(`Status check for ${taskId}: ${state}`);
    res.json(response);
  } catch (error) {
    logger.error('Error checking status:', error);
    res.status(500).json({
      error: 'Failed to check status',
      message: error.message,
    });
  }
});

module.exports = router;
