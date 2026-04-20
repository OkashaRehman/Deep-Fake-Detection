const express = require('express');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const fs = require('fs');

const logger = require('../config/logger');
const { getQueue } = require('../services/queue');
const { validateFileUpload } = require('../middleware/validate');

const router = express.Router();

// Configure multer
const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      const uploadDir = process.env.UPLOAD_DIR || '/uploads';
      if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
      }
      cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
      const uniqueName = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}${path.extname(file.originalname)}`;
      cb(null, uniqueName);
    },
  }),
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE || 10485760), // 10MB
  },
});

// POST /api/submit - Upload and enqueue image for processing
router.post('/submit', validateFileUpload, upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      logger.warn('Upload attempted without file');
      return res.status(400).json({
        error: 'No file provided',
      });
    }

    const taskId = uuidv4();
    const filepath = req.file.path;
    const filename = req.file.filename;

    logger.info(`Enqueuing task ${taskId} - file: ${filename}`);

    // Get queue and add job
    const queue = getQueue();
    const job = await queue.add(
      'detect-deepfake',
      {
        taskId,
        filename,
        filepath,
        submittedAt: new Date().toISOString(),
      },
      {
        jobId: taskId,
      }
    );

    logger.info(`Task ${taskId} enqueued with job ID ${job.id}`);

    res.json({
      taskId,
      status: 'queued',
      message: 'Image submitted successfully',
      submittedAt: new Date().toISOString(),
    });
  } catch (error) {
    logger.error('Error submitting task:', error);
    res.status(500).json({
      error: 'Failed to process upload',
      message: error.message,
    });
  }
});

module.exports = router;
