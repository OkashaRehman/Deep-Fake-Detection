const { Queue, QueueScheduler } = require('bullmq');
const redis = require('../config/redis');
const logger = require('../config/logger');

let queue = null;
let failedQueue = null;
let queueScheduler = null;

async function setupQueues() {
  try {
    // Create the main task queue
    queue = new Queue('image-tasks', {
      connection: redis,
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
        removeOnComplete: {
          age: 3600, // Keep completed jobs for 1 hour
        },
      },
    });

    // Create failed queue for dead-letter handling
    failedQueue = new Queue('image-tasks-failed', {
      connection: redis,
    });

    // Initialize queue scheduler for stalled job detection
    queueScheduler = new QueueScheduler('image-tasks', {
      connection: redis,
      stalledInterval: 10000, // Check for stalled jobs every 10 seconds
      maxStalledCount: 1, // Move job back to queue after 1 stall
    });

    logger.info('Queues initialized successfully');

    return { queue, failedQueue, queueScheduler };
  } catch (error) {
    logger.error('Error setting up queues:', error);
    throw error;
  }
}

function getQueue() {
  if (!queue) {
    throw new Error('Queue not initialized');
  }
  return queue;
}

function getFailedQueue() {
  if (!failedQueue) {
    throw new Error('Failed queue not initialized');
  }
  return failedQueue;
}

module.exports = {
  setupQueues,
  getQueue,
  getFailedQueue,
};
