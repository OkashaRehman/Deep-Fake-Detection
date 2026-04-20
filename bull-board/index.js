#!/usr/bin/env node
/**
 * Bull Board standalone server
 * Provides a web dashboard for monitoring BullMQ queues
 */

const express = require('express');
const { createBullBoard } = require('@bull-board/express');
const { ExpressAdapter } = require('@bull-board/express');
const { BullMQAdapter } = require('@bull-board/api/bullMQAdapter');
const { Queue } = require('bullmq');
const Redis = require('ioredis');
const path = require('path');

const PORT = process.env.BULL_BOARD_PORT || 4001;
const HOST = process.env.BULL_BOARD_HOST || '0.0.0.0';

// Redis connection
const redis = new Redis({
  host: process.env.REDIS_HOST || 'localhost',
  port: process.env.REDIS_PORT || 6379,
  maxRetriesPerRequest: null,
});

const app = express();

// Create Bull Board adapter
const serverAdapter = new ExpressAdapter();

// Connect to existing queues
const imageTasksQueue = new Queue('image-tasks', { connection: redis });
const failedTasksQueue = new Queue('image-tasks-failed', { connection: redis });

// Create Bull Board
createBullBoard({
  queues: [
    new BullMQAdapter(imageTasksQueue),
    new BullMQAdapter(failedTasksQueue),
  ],
  serverAdapter,
});

// Mount Bull Board
serverAdapter.setBasePath('/admin/queues');
app.use('/admin/queues', serverAdapter.getRouter());

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'bull-board' });
});

// Redirect root to Bull Board
app.get('/', (req, res) => {
  res.redirect('/admin/queues');
});

// Start server
app.listen(PORT, HOST, () => {
  console.log(`Bull Board running at http://${HOST}:${PORT}`);
});
