const logger = require('../config/logger');
const redis = require('../config/redis');
const { getQueue } = require('./queue');

function setupQueueListeners(queue, io) {
  // Listen for job completion
  queue.on('completed', async (job) => {
    logger.info(`Task completed: ${job.id} (taskId: ${job.data.taskId})`);
    
    try {
      // Retrieve result from Redis
      const resultKey = `result:${job.data.taskId}`;
      const result = await redis.get(resultKey);
      
      if (result) {
        const resultData = JSON.parse(result);
        // Emit to browser via Socket.io
        io.to(job.data.taskId).emit('task:completed', resultData);
        logger.info(`Emitted completion event for taskId: ${job.data.taskId}`);
      }
    } catch (error) {
      logger.error(`Error handling completion for task ${job.data.taskId}:`, error);
    }
  });

  // Listen for job failure
  queue.on('failed', (job, err) => {
    logger.error(`Task failed: ${job.id} (taskId: ${job.data.taskId}) - ${err.message}`);
    io.to(job.data.taskId).emit('task:failed', {
      taskId: job.data.taskId,
      error: err.message,
      attempt: job.attemptsMade,
      maxAttempts: job.opts.attempts,
    });
  });

  // Listen for job stalled
  queue.on('stalled', (jobId) => {
    logger.warn(`Task stalled: ${jobId} - will be requeued`);
  });

  // Listen for job error
  queue.on('error', (err) => {
    logger.error('Queue error:', err);
  });
}

module.exports = { setupQueueListeners };
