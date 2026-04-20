require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { Server } = require('socket.io');
const http = require('http');
const path = require('path');

const logger = require('./config/logger');
const { setupQueues } = require('./services/queue');
const uploadRoutes = require('./routes/upload');
const statusRoutes = require('./routes/status');
const statsRoutes = require('./routes/stats');
const { setupQueueListeners } = require('./services/queueListeners');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logging
app.use((req, res, next) => {
  logger.info(`${req.method} ${req.path}`);
  next();
});

// Routes
app.use('/api', uploadRoutes);
app.use('/api', statusRoutes);
app.use('/api', statsRoutes);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Initialize services
async function initializeServices() {
  try {
    logger.info('Initializing queues...');
    const { queue, failedQueue, queueScheduler } = await setupQueues();
    
    logger.info('Setting up queue event listeners...');
    setupQueueListeners(queue, io);
    
    logger.info('All services initialized successfully');
    
    return { queue, failedQueue, queueScheduler, io };
  } catch (error) {
    logger.error('Failed to initialize services:', error);
    process.exit(1);
  }
}

// Socket.io connection handler
io.on('connection', (socket) => {
  logger.info(`Client connected: ${socket.id}`);
  
  // Client subscribes to task updates
  socket.on('subscribe', (taskId) => {
    logger.info(`Client ${socket.id} subscribed to task ${taskId}`);
    socket.join(taskId);
  });
  
  socket.on('unsubscribe', (taskId) => {
    logger.info(`Client ${socket.id} unsubscribed from task ${taskId}`);
    socket.leave(taskId);
  });
  
  socket.on('disconnect', () => {
    logger.info(`Client disconnected: ${socket.id}`);
  });
});

// Start server
const PORT = process.env.API_PORT || 4000;
const HOST = process.env.API_HOST || '0.0.0.0';

async function start() {
  try {
    await initializeServices();
    
    server.listen(PORT, HOST, () => {
      logger.info(`API server running at http://${HOST}:${PORT}`);
      logger.info(`Environment: ${process.env.NODE_ENV}`);
    });
  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM signal received: closing HTTP server');
  server.close(() => {
    logger.info('HTTP server closed');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  logger.info('SIGINT signal received: closing HTTP server');
  server.close(() => {
    logger.info('HTTP server closed');
    process.exit(0);
  });
});

start();

module.exports = { app, io };
