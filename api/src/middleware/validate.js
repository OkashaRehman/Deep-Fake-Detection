const logger = require('../config/logger');

const ALLOWED_TYPES = ['image/jpeg', 'image/png'];
const MAX_FILE_SIZE = parseInt(process.env.MAX_FILE_SIZE || 10485760); // 10MB

function validateFileUpload(req, res, next) {
  // Check if file exists
  if (!req.file) {
    logger.warn('Validation failed: no file provided');
    return res.status(400).json({
      error: 'No file provided',
      message: 'Please upload an image file',
    });
  }

  // Check MIME type
  if (!ALLOWED_TYPES.includes(req.file.mimetype)) {
    logger.warn(`Validation failed: invalid MIME type - ${req.file.mimetype}`);
    return res.status(400).json({
      error: 'Invalid file type',
      message: `Only JPEG and PNG images are allowed. Got: ${req.file.mimetype}`,
    });
  }

  // Check file size
  if (req.file.size > MAX_FILE_SIZE) {
    logger.warn(`Validation failed: file too large - ${req.file.size} bytes`);
    return res.status(400).json({
      error: 'File too large',
      message: `Maximum file size is ${MAX_FILE_SIZE / (1024 * 1024)}MB. Got: ${(req.file.size / (1024 * 1024)).toFixed(2)}MB`,
    });
  }

  next();
}

module.exports = { validateFileUpload };
