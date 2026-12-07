"""Crop recommendation inference module with trained-model loading and deterministic fallback."""

from __future__ import annotations

import math
import os
from pathlib import Path
from typing import Any, Dict, List, Optional

import joblib
import numpy as np
import pandas as pd

from app.ml.train_crop_model import BACKEND_ROOT, CROP_PROFILES, DEFAULT_MODEL_PATH, FEATURE_COLUMNS


class CropPredictor:
    """Predicts optimal crops from soil NPK, pH, and climate parameters."""

    def __init__(self, model_path: Optional[Path] = None) -> None:
        env_path = os.getenv("CROP_MODEL_PATH")
        if model_path is not None:
            self.model_path = model_path
        elif env_path:
            p = Path(env_path)
            self.model_path = p if p.is_absolute() else BACKEND_ROOT / p
        else:
            self.model_path = DEFAULT_MODEL_PATH

        self._bundle: Optional[Dict[str, Any]] = None
        self._load_error: Optional[str] = None
        self.load_model()

    def load_model(self) -> bool:
        """Attempt to load the trained crop model bundle from disk."""
        if not self.model_path.exists():
            self._bundle = None
            self._load_error = "Model artifact not found; using deterministic agronomic fallback."
            return False
        try:
            self._bundle = joblib.load(self.model_path)
            self._load_error = None
            return True
        except Exception as exc:
            self._bundle = None
            self._load_error = f"Failed to load model artifact ({exc}); using deterministic fallback."
            return False

    @property
    def status(self) -> str:
        """Human-readable status string for /api/health."""
        if self._bundle is not None:
            name = self._bundle.get("model_name", "TrainedML")
            f1 = self._bundle.get("metrics", {}).get("f1_score")
            return f"loaded ({name}, F1={f1})" if f1 is not None else f"loaded ({name})"
        return f"fallback ({self._load_error or 'centroid heuristic'})"

    def predict(
        self,
        N: float,
        P: float,
        K: float,
        temperature: float,
        humidity: float,
        ph: float,
        rainfall: float,
    ) -> Dict[str, Any]:
        """Return top recommended crop, confidence percentage, and top 3 alternatives."""
        features = {"N": N, "P": P, "K": K, "temperature": temperature, "humidity": humidity, "ph": ph, "rainfall": rainfall}

        if self._bundle is not None:
            return self._predict_with_ml(features)
        return self._predict_fallback(features)

    def _predict_with_ml(self, features: Dict[str, float]) -> Dict[str, Any]:
        bundle = self._bundle
        assert bundle is not None
        model = bundle["model"]
        encoder = bundle["label_encoder"]
        cols = bundle.get("features", FEATURE_COLUMNS)

        X = pd.DataFrame([[features[c] for c in cols]], columns=cols)
        if hasattr(model, "predict_proba"):
            probs = model.predict_proba(X)[0]
            ranked_indices = np.argsort(probs)[::-1]
            top_idx = int(ranked_indices[0])
            top_crop = str(encoder.inverse_transform([top_idx])[0])
            top_conf = round(float(probs[top_idx]) * 100.0, 2)

            alternatives: List[Dict[str, Any]] = []
            for idx in ranked_indices[1:4]:
                crop_label = str(encoder.inverse_transform([int(idx)])[0])
                alternatives.append(
                    {"crop": crop_label.title(), "confidence": round(float(probs[int(idx)]) * 100.0, 2)}
                )
        else:
            pred_idx = int(model.predict(X)[0])
            top_crop = str(encoder.inverse_transform([pred_idx])[0])
            top_conf = 85.0
            alternatives = []

        return {
            "recommended_crop": top_crop.title(),
            "confidence": top_conf,
            "alternative_crops": alternatives,
            "model_used": f"ML ({bundle.get('model_name', 'Classifier')})",
            "agronomic_notes": self._build_notes(top_crop, features),
        }

    def _predict_fallback(self, features: Dict[str, float]) -> Dict[str, Any]:
        """Deterministic Gaussian likelihood scoring across 22 crop profiles."""
        scores: List[tuple[str, float]] = []
        for crop_name, stats in CROP_PROFILES.items():
            sq_dist = 0.0
            for feat in FEATURE_COLUMNS:
                mean, std = stats[feat]
                z = (features[feat] - mean) / max(std, 1e-3)
                sq_dist += z * z
            likelihood = math.exp(-0.18 * sq_dist)
            scores.append((crop_name, likelihood))

        total = sum(s for _, s in scores) or 1.0
        normalized = sorted(((c, s / total) for c, s in scores), key=lambda x: x[1], reverse=True)

        top_crop, top_prob = normalized[0]
        alternatives = [
            {"crop": c.title(), "confidence": round(p * 100.0, 2)}
            for c, p in normalized[1:4]
        ]

        return {
            "recommended_crop": top_crop.title(),
            "confidence": round(top_prob * 100.0, 2),
            "alternative_crops": alternatives,
            "model_used": "Deterministic Agronomic Fallback",
            "agronomic_notes": self._build_notes(top_crop, features),
        }

    @staticmethod
    def _build_notes(crop_name: str, features: Dict[str, float]) -> str:
        profile = CROP_PROFILES.get(crop_name.lower())
        if not profile:
            return f"Conditions align well with {crop_name.title()} cultivation."

        ph_mean = profile["ph"][0]
        rain_mean = profile["rainfall"][0]
        temp_mean = profile["temperature"][0]
        return (
            f"{crop_name.title()} typically thrives around pH {ph_mean:.1f}, "
            f"~{temp_mean:.0f}°C, and ~{rain_mean:.0f} mm seasonal rainfall. "
            f"Your input (pH {features['ph']:.1f}, {features['temperature']:.1f}°C, "
            f"{features['rainfall']:.0f} mm) matches this agro-climatic profile."
        )


crop_predictor = CropPredictor()
