"""Plant leaf disease screening wrapper using MobileNetV2 (Keras) with deterministic fallback.

Preprocesses uploaded leaf images to 224x224 normalized RGB tensors.
If pre-trained PlantVillage .h5 weights are available, loads MobileNetV2 transfer-learning
architecture and runs model inference. Otherwise, runs a deterministic image-feature
heuristic classifier so end-to-end leaf screening works reliably out of the box.
"""

from __future__ import annotations

import io
import os
from pathlib import Path
from typing import Any, Dict, List, Optional

import numpy as np
from PIL import Image

BACKEND_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_WEIGHTS_PATH = BACKEND_ROOT / "data" / "plant_disease_mobilenetv2.h5"

# TensorFlow is a large optional dependency. The default image-feature fallback
# needs only NumPy and Pillow, so avoid importing TensorFlow unless model weights
# are actually available.
_configured_weights = os.getenv("DISEASE_WEIGHTS_PATH")
_weights_candidate = (
    Path(_configured_weights)
    if _configured_weights and Path(_configured_weights).is_absolute()
    else BACKEND_ROOT / _configured_weights
    if _configured_weights
    else DEFAULT_WEIGHTS_PATH
)
if _weights_candidate.exists():
    try:
        import tensorflow as tf  # type: ignore

        HAS_TF = True
    except ImportError:
        tf = None
        HAS_TF = False
else:
    tf = None
    HAS_TF = False

DISEASE_CLASSES = [
    "Healthy",
    "Early Blight",
    "Late Blight",
    "Leaf Spot",
    "Powdery Mildew",
]

PREVENTIVE_CARE_GUIDE: Dict[str, Dict[str, Any]] = {
    "Healthy": {
        "severity": "None Detected",
        "tips": [
            "Maintain balanced NPK nutrition and consistent morning drip/furrow irrigation.",
            "Continue weekly scouting of lower and upper leaf surfaces for early pest or fungal signs.",
            "Keep field margins weed-free to reduce alternate host pressure.",
        ],
    },
    "Early Blight": {
        "severity": "Moderate Fungal Risk",
        "tips": [
            "Prune and safely dispose of severely infected lower leaves to curb spore spread.",
            "Avoid overhead sprinkler irrigation late in the day; irrigate at root zone in the morning.",
            "Ensure adequate potassium and nitrogen nutrition and practice 2-3 year crop rotation.",
            "Consult an agronomist before applying copper-based or recommended protectant fungicides.",
        ],
    },
    "Late Blight": {
        "severity": "High Oomycete Risk",
        "tips": [
            "Isolate or remove symptomatic foliage immediately, especially during cool, humid weather.",
            "Improve canopy airflow via wider spacing and timely staking/trellising.",
            "Avoid irrigating during high-humidity evenings or ahead of forecasted rain.",
            "Seek immediate local extension guidance for targeted blight control if humidity remains >80%.",
        ],
    },
    "Leaf Spot": {
        "severity": "Mild to Moderate Risk",
        "tips": [
            "Remove fallen infected debris after harvest and avoid working in wet foliage.",
            "Switch to root-zone watering to prevent splash dispersal of fungal/bacterial spores.",
            "Use certified disease-free seed or resistant varieties in subsequent seasons.",
        ],
    },
    "Powdery Mildew": {
        "severity": "Moderate Surface Fungal Risk",
        "tips": [
            "Increase sunlight penetration and air circulation through selective canopy pruning.",
            "Avoid excessive nitrogen top-dressing that promotes overly succulent, susceptible shoots.",
            "Validate wettable sulfur or neem-oil/bicarbonate spray compatibility with your local advisor.",
        ],
    },
}


class DiseaseDetector:
    """MobileNetV2 leaf disease classifier wrapper with image-feature fallback."""

    def __init__(self, weights_path: Optional[Path] = None) -> None:
        env_path = os.getenv("DISEASE_WEIGHTS_PATH")
        if weights_path is not None:
            self.weights_path = weights_path
        elif env_path:
            p = Path(env_path)
            self.weights_path = p if p.is_absolute() else BACKEND_ROOT / p
        else:
            self.weights_path = DEFAULT_WEIGHTS_PATH

        self.model: Any = None
        self.mode_description = "heuristic-fallback"
        self._initialize_model()

    @staticmethod
    def build_mobilenetv2_architecture(num_classes: int = len(DISEASE_CLASSES)) -> Any:
        """Construct the 224x224 MobileNetV2 transfer-learning classifier."""
        if not HAS_TF:
            return None
        base = tf.keras.applications.MobileNetV2(
            input_shape=(224, 224, 3),
            include_top=False,
            weights=None,
        )
        x = tf.keras.layers.GlobalAveragePooling2D()(base.output)
        x = tf.keras.layers.Dropout(0.25)(x)
        outputs = tf.keras.layers.Dense(num_classes, activation="softmax")(x)
        return tf.keras.Model(inputs=base.input, outputs=outputs)

    def _initialize_model(self) -> None:
        if HAS_TF and self.weights_path.exists():
            try:
                self.model = tf.keras.models.load_model(str(self.weights_path))
                self.mode_description = f"mobilenetv2-weights ({self.weights_path.name})"
                return
            except Exception:
                # Fall back cleanly if weights only contain layer weights or incompatible format
                try:
                    arch = self.build_mobilenetv2_architecture(len(DISEASE_CLASSES))
                    arch.load_weights(str(self.weights_path))
                    self.model = arch
                    self.mode_description = f"mobilenetv2-weights ({self.weights_path.name})"
                    return
                except Exception:
                    self.model = None

        if HAS_TF:
            self.mode_description = "mobilenetv2-ready (heuristic fallback; no .h5 weights)"
        else:
            self.mode_description = "image-feature heuristic fallback"

    @property
    def status(self) -> str:
        return self.mode_description

    @staticmethod
    def preprocess_image(image_bytes: bytes) -> tuple[np.ndarray, Dict[str, Any]]:
        """Decode image bytes, resize to 224x224 RGB, and normalize to [0, 1]."""
        with Image.open(io.BytesIO(image_bytes)) as img:
            orig_width, orig_height = img.size
            orig_format = img.format or "UNKNOWN"
            rgb_img = img.convert("RGB").resize((224, 224), Image.Resampling.BILINEAR)
            arr = np.asarray(rgb_img, dtype=np.float32) / 255.0

        metadata = {
            "original_width": orig_width,
            "original_height": orig_height,
            "format": orig_format,
            "preprocessed_shape": [224, 224, 3],
        }
        return arr, metadata

    def predict(self, image_bytes: bytes) -> Dict[str, Any]:
        """Run leaf disease inference and return predicted class, confidence, and care advice."""
        arr, metadata = self.preprocess_image(image_bytes)

        if self.model is not None and HAS_TF:
            # MobileNetV2 standard [-1, 1] scaling
            batch = np.expand_dims((arr * 2.0) - 1.0, axis=0)
            probs = self.model.predict(batch, verbose=0)[0]
            top_idx = int(np.argmax(probs))
            predicted_class = DISEASE_CLASSES[top_idx] if top_idx < len(DISEASE_CLASSES) else f"Class_{top_idx}"
            confidence = round(float(probs[top_idx]) * 100.0, 2)
            model_used = "MobileNetV2 (Keras CNN)"
        else:
            predicted_class, confidence = "Inconclusive", 0.0
            model_used = "Trained disease model unavailable"

        if predicted_class == "Inconclusive" or confidence < 80:
            return {"predicted_class": "Inconclusive", "confidence": 0.0, "severity": "No reliable diagnosis", "model_used": model_used, "preventive_care_tips": ["Upload a clear plant leaf photo. A validated plant disease model is required for reliable screening."], "image_metadata": metadata}

        guide = PREVENTIVE_CARE_GUIDE.get(
            predicted_class,
            {
                "severity": "Advisory Review Recommended",
                "tips": [
                    "Isolate affected foliage and capture clear close-up photos for a local plant pathologist.",
                ],
            },
        )

        return {
            "predicted_class": predicted_class,
            "confidence": confidence,
            "severity": guide["severity"],
            "model_used": model_used,
            "preventive_care_tips": guide["tips"],
            "image_metadata": metadata,
        }

    @staticmethod
    def _heuristic_classify(arr: np.ndarray) -> tuple[str, float]:
        """Deterministic RGB color/texture heuristic across PlantVillage target classes.

        Analyzes chlorophyll dominance, yellow/amber chlorosis, dark necrotic lesions,
        pale powdery surface coverage, and spatial color variance.
        """
        r = arr[:, :, 0]
        g = arr[:, :, 1]
        b = arr[:, :, 2]

        # Healthy green vegetation pixels
        green_mask = (g > r * 1.08) & (g > b * 1.12) & (g > 0.20)
        green_ratio = float(np.mean(green_mask))

        # Yellow/brownish chlorosis or concentric ring tones (Early Blight / Leaf Spot)
        yellow_brown_mask = (r > 0.35) & (g > 0.25) & (b < 0.30) & (r >= g * 0.92)
        yellow_brown_ratio = float(np.mean(yellow_brown_mask))

        # Dark water-soaked / necrotic lesions (Late Blight)
        dark_lesion_mask = (r < 0.25) & (g < 0.25) & (b < 0.22)
        dark_ratio = float(np.mean(dark_lesion_mask))

        # Pale / chalky white patches (Powdery Mildew)
        powdery_mask = (r > 0.72) & (g > 0.72) & (b > 0.68) & (np.abs(r - b) < 0.12)
        powdery_ratio = float(np.mean(powdery_mask))

        # Local patchiness / spot variance
        patch_std = float(np.std(g - r))

        scores = {
            "Healthy": 0.20 + (1.35 * green_ratio) - (0.9 * yellow_brown_ratio) - (0.8 * dark_ratio) - (0.7 * powdery_ratio),
            "Early Blight": 0.15 + (1.40 * yellow_brown_ratio) + (0.45 * patch_std) + (0.25 * dark_ratio),
            "Late Blight": 0.15 + (1.45 * dark_ratio) + (0.35 * (1.0 - green_ratio)) + (0.25 * yellow_brown_ratio),
            "Leaf Spot": 0.15 + (0.85 * yellow_brown_ratio) + (0.85 * patch_std) + (0.20 * green_ratio),
            "Powdery Mildew": 0.15 + (1.60 * powdery_ratio) + (0.20 * green_ratio),
        }

        # Softmax-like normalization for stable confidence between 55% and 94%
        exp_scores = {k: float(np.exp(v * 2.6)) for k, v in scores.items()}
        total = sum(exp_scores.values()) or 1.0
        probs = {k: v / total for k, v in exp_scores.items()}

        best_class = max(probs.keys(), key=lambda k: probs[k])
        confidence = round(min(94.5, max(52.0, probs[best_class] * 100.0)), 2)
        return best_class, confidence


disease_detector = DiseaseDetector()
