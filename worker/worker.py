"""
Python Celery worker for distributed deepfake detection.
Consumes tasks from Redis queue, runs ONNX inference, and stores results.
"""

import os
import sys
import signal
import logging
import json
from datetime import datetime
from celery import Celery
from redis import Redis
import traceback

# Import detector
from model import get_detector

# Configure logging
logging.basicConfig(
    level=os.getenv('LOG_LEVEL', 'INFO'),
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Redis configuration
REDIS_HOST = os.getenv('REDIS_HOST', 'localhost')
REDIS_PORT = int(os.getenv('REDIS_PORT', 6379))

# Create Celery app
app = Celery('deepfake_worker')
app.conf.update(
    broker=f'redis://{REDIS_HOST}:{REDIS_PORT}/0',
    result_backend=f'redis://{REDIS_HOST}:{REDIS_PORT}/1',
    task_serializer='json',
    accept_content=['json'],
    result_serializer='json',
    timezone='UTC',
    enable_utc=True,
    worker_prefetch_multiplier=1,
    worker_max_tasks_per_child=None,
    task_acks_late=True,
)

# Load model at startup (once)
logger.info("Loading deepfake detection model...")
detector = get_detector()
logger.info("Model loaded and ready for inference")

# Graceful shutdown flag
shutting_down = False


def handle_sigterm(signum, frame):
    """Handle SIGTERM signal for graceful shutdown."""
    global shutting_down
    logger.info("SIGTERM received - starting graceful shutdown")
    shutting_down = True
    app.control.shutdown()


# Register signal handler
signal.signal(signal.SIGTERM, handle_sigterm)


@app.task(name='process_image', bind=True, autoretry_for=(Exception,), retry_kwargs={'max_retries': 3})
def process_image(self, task_data):
    """
    Process an image for deepfake detection.
    
    Args:
        task_data: Dictionary containing taskId, filepath, filename, submittedAt
        
    Returns:
        Dictionary with verdict, confidence, and completedAt timestamp
    """
    task_id = task_data.get('taskId')
    filepath = task_data.get('filepath')
    
    logger.info(f"Worker picked up task {task_id}")
    
    try:
        # Validate inputs
        if not os.path.exists(filepath):
            raise FileNotFoundError(f"Image file not found: {filepath}")
        
        logger.info(f"Running inference on {filepath}")
        
        # Run model inference
        result = detector.predict(filepath)
        
        # Prepare result
        completed_result = {
            'taskId': task_id,
            'verdict': result['verdict'],
            'confidence': result['confidence'],
            'completedAt': datetime.utcnow().isoformat() + 'Z',
            'workerPid': os.getpid(),
        }
        
        # Store result in Redis with 1-hour TTL
        redis_client = Redis(
            host=REDIS_HOST,
            port=REDIS_PORT,
            db=1,  # Use DB 1 for results
            decode_responses=True
        )
        
        result_key = f"result:{task_id}"
        redis_client.setex(
            result_key,
            3600,  # TTL: 1 hour
            json.dumps(completed_result)
        )
        
        logger.info(f"Task {task_id} done - verdict {result['verdict']} at {result['confidence']:.1%} confidence")
        logger.info(f"Result stored in Redis: {result_key}")
        
        return completed_result
        
    except Exception as e:
        logger.error(f"Error processing task {task_id}: {str(e)}")
        logger.error(f"Traceback: {traceback.format_exc()}")
        
        # Store error in Redis
        try:
            redis_client = Redis(
                host=REDIS_HOST,
                port=REDIS_PORT,
                db=1,
                decode_responses=True
            )
            error_key = f"error:{task_id}"
            error_info = {
                'taskId': task_id,
                'error': str(e),
                'errorAt': datetime.utcnow().isoformat() + 'Z',
                'attempt': self.request.retries + 1,
            }
            redis_client.setex(
                error_key,
                3600,
                json.dumps(error_info)
            )
            logger.info(f"Error stored in Redis: {error_key}")
        except Exception as redis_err:
            logger.error(f"Failed to store error in Redis: {redis_err}")
        
        # Re-raise to trigger Celery retry logic
        raise


@app.task(name='heartbeat')
def heartbeat():
    """Simple heartbeat task for monitoring worker status."""
    logger.debug(f"Worker heartbeat - PID {os.getpid()}")
    return {'status': 'alive', 'pid': os.getpid()}


if __name__ == '__main__':
    logger.info(f"Starting Celery worker (PID: {os.getpid()})")
    logger.info(f"Redis: {REDIS_HOST}:{REDIS_PORT}")
    
    try:
        # Start worker
        app.worker_main(
            argv=[
                'worker',
                '--loglevel=info',
                '--concurrency=1',  # Process one task at a time per container
                '-n', f'worker-{os.getpid()}@%h',
            ]
        )
    except KeyboardInterrupt:
        logger.info("Worker interrupted by user")
        sys.exit(0)
    except Exception as e:
        logger.error(f"Worker error: {e}")
        logger.error(traceback.format_exc())
        sys.exit(1)
