import os
import logging
import onnxruntime as ort
import numpy as np
from PIL import Image

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


class DeepfakeDetector:
    """
    ONNX-based deepfake detection model.
    Loads the model once at startup and provides inference functionality.
    """

    def __init__(self, model_path=None):
        """
        Initialize the deepfake detector.
        
        Args:
            model_path: Path to the ONNX model file
        """
        self.model_path = model_path or os.getenv('MODEL_PATH', '/app/model/deepfake_detector.onnx')
        self.input_size = int(os.getenv('MODEL_INPUT_SIZE', 224))
        self.session = None
        self.input_name = None
        self.output_name = None
        
        self._load_model()

    def _load_model(self):
        """Load the ONNX model into memory."""
        try:
            if not os.path.exists(self.model_path):
                logger.warning(f"Model not found at {self.model_path}. Using mock detector.")
                self.session = None
                return
            
            logger.info(f"Loading ONNX model from {self.model_path}")
            
            # Create ONNX Runtime session
            self.session = ort.InferenceSession(
                self.model_path,
                providers=['CPUExecutionProvider']  # Use CPU, add 'CUDAExecutionProvider' for GPU
            )
            
            # Get input and output names
            input_info = self.session.get_inputs()[0]
            output_info = self.session.get_outputs()[0]
            
            self.input_name = input_info.name
            self.output_name = output_info.name
            
            logger.info(f"Model loaded successfully. Input: {self.input_name}, Output: {self.output_name}")
        except Exception as e:
            logger.error(f"Error loading model: {e}")
            self.session = None

    def preprocess(self, image_path):
        """
        Preprocess image for model inference.
        
        Args:
            image_path: Path to the image file
            
        Returns:
            Preprocessed image as numpy array (1, 3, 224, 224)
        """
        try:
            # Open image
            image = Image.open(image_path).convert('RGB')
            
            # Resize to model input size
            image = image.resize((self.input_size, self.input_size), Image.Resampling.LANCZOS)
            
            # Convert to numpy array
            img_array = np.array(image, dtype=np.float32)
            
            # Normalize to [0, 1]
            img_array = img_array / 255.0
            
            # Transpose to (3, 224, 224) for model
            img_array = np.transpose(img_array, (2, 0, 1))
            
            # Add batch dimension (1, 3, 224, 224)
            img_array = np.expand_dims(img_array, axis=0)
            
            logger.debug(f"Image preprocessed: shape {img_array.shape}, dtype {img_array.dtype}")
            return img_array
            
        except Exception as e:
            logger.error(f"Error preprocessing image {image_path}: {e}")
            raise

    def predict(self, image_path):
        """
        Run inference on the image.
        
        Args:
            image_path: Path to the image file
            
        Returns:
            Dictionary with 'verdict' (REAL/FAKE) and 'confidence' (float 0-1)
        """
        try:
            # If no model loaded, return mock prediction
            if self.session is None:
                logger.warning("Model not available, returning mock prediction")
                return {
                    'verdict': 'REAL',
                    'confidence': 0.95,
                }
            
            # Preprocess image
            img_array = self.preprocess(image_path)
            
            # Run inference
            outputs = self.session.run(
                [self.output_name],
                {self.input_name: img_array}
            )
            
            # Process output
            raw_output = outputs[0][0]  # Get first sample's output
            
            # Apply softmax to get probabilities
            exp_output = np.exp(raw_output - np.max(raw_output))
            probabilities = exp_output / np.sum(exp_output)
            
            # Get verdict: class 0 = REAL, class 1 = FAKE
            # (or adjust based on actual model training)
            fake_prob = probabilities[1] if len(probabilities) > 1 else probabilities[0]
            real_prob = probabilities[0] if len(probabilities) > 1 else 1 - probabilities[0]
            
            # Determine verdict and confidence
            if fake_prob > real_prob:
                verdict = 'FAKE'
                confidence = float(fake_prob)
            else:
                verdict = 'REAL'
                confidence = float(real_prob)
            
            logger.info(f"Prediction for {os.path.basename(image_path)}: {verdict} ({confidence:.2%})")
            
            return {
                'verdict': verdict,
                'confidence': confidence,
            }
            
        except Exception as e:
            logger.error(f"Error running prediction: {e}")
            raise


# Load model at module level (once at startup)
detector = None


def get_detector():
    """Get or create the global detector instance."""
    global detector
    if detector is None:
        detector = DeepfakeDetector()
    return detector
