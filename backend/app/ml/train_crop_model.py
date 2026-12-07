"""Crop Recommendation training pipeline for AgroNexa.

Supports standard Indian agricultural crop datasets (N, P, K, temperature,
humidity, ph, rainfall -> label) such as Kaggle's Crop_recommendation.csv.
If no CSV is placed in backend/data/, generates a realistic synthetic seed
dataset across 22 staple Indian & horticultural crops, compares Decision Tree,
Random Forest, and XGBoost, logs Accuracy / Precision / Recall / F1-score,
and exports the best model bundle to backend/app/ml/artifacts/crop_model.pkl.
"""

from __future__ import annotations

import json
import logging
import os
from pathlib import Path
from typing import Any, Dict, Tuple

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import LabelEncoder
from sklearn.tree import DecisionTreeClassifier

try:
    from xgboost import XGBClassifier

    HAS_XGBOOST = True
except ImportError:
    HAS_XGBOOST = False

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("agronexa.train_crop_model")

FEATURE_COLUMNS = ["N", "P", "K", "temperature", "humidity", "ph", "rainfall"]
TARGET_COLUMN = "label"

# Agronomically grounded feature centroids (mean, std) per crop for synthetic seeding & fallback
CROP_PROFILES: Dict[str, Dict[str, Tuple[float, float]]] = {
    "rice": {"N": (80, 12), "P": (48, 8), "K": (40, 6), "temperature": (23.7, 2.2), "humidity": (82.3, 4.0), "ph": (6.4, 0.5), "rainfall": (236.0, 35.0)},
    "maize": {"N": (78, 12), "P": (48, 8), "K": (20, 4), "temperature": (22.4, 2.5), "humidity": (65.1, 6.0), "ph": (6.2, 0.4), "rainfall": (84.8, 16.0)},
    "chickpea": {"N": (40, 8), "P": (68, 8), "K": (80, 7), "temperature": (18.9, 1.8), "humidity": (16.9, 3.0), "ph": (7.3, 0.5), "rainfall": (80.1, 14.0)},
    "kidneybeans": {"N": (21, 6), "P": (68, 8), "K": (20, 4), "temperature": (20.1, 2.0), "humidity": (21.6, 3.5), "ph": (5.7, 0.3), "rainfall": (105.9, 18.0)},
    "pigeonpeas": {"N": (21, 6), "P": (68, 8), "K": (20, 4), "temperature": (27.7, 3.0), "humidity": (48.1, 8.0), "ph": (5.8, 0.5), "rainfall": (149.5, 25.0)},
    "mothbeans": {"N": (21, 6), "P": (48, 7), "K": (20, 4), "temperature": (28.2, 2.5), "humidity": (53.2, 7.0), "ph": (6.8, 0.7), "rainfall": (51.2, 12.0)},
    "mungbean": {"N": (21, 6), "P": (47, 7), "K": (20, 4), "temperature": (28.5, 1.5), "humidity": (85.5, 3.5), "ph": (6.7, 0.3), "rainfall": (48.4, 10.0)},
    "blackgram": {"N": (40, 8), "P": (67, 8), "K": (19, 4), "temperature": (29.9, 2.0), "humidity": (65.1, 5.0), "ph": (7.1, 0.4), "rainfall": (67.9, 10.0)},
    "lentil": {"N": (19, 6), "P": (68, 8), "K": (19, 4), "temperature": (24.5, 2.5), "humidity": (64.8, 5.0), "ph": (6.9, 0.4), "rainfall": (45.7, 9.0)},
    "pomegranate": {"N": (19, 6), "P": (19, 6), "K": (40, 5), "temperature": (21.8, 2.0), "humidity": (90.1, 3.0), "ph": (6.4, 0.4), "rainfall": (107.5, 12.0)},
    "banana": {"N": (100, 12), "P": (82, 9), "K": (50, 6), "temperature": (27.4, 1.8), "humidity": (80.4, 3.5), "ph": (6.0, 0.4), "rainfall": (104.6, 15.0)},
    "mango": {"N": (20, 6), "P": (27, 6), "K": (30, 5), "temperature": (31.2, 2.2), "humidity": (50.2, 5.0), "ph": (5.8, 0.5), "rainfall": (94.7, 12.0)},
    "grapes": {"N": (23, 6), "P": (132, 10), "K": (200, 10), "temperature": (23.8, 5.0), "humidity": (81.9, 3.5), "ph": (6.0, 0.4), "rainfall": (69.6, 10.0)},
    "watermelon": {"N": (99, 12), "P": (17, 5), "K": (50, 6), "temperature": (25.6, 1.5), "humidity": (85.2, 3.0), "ph": (6.5, 0.3), "rainfall": (50.8, 8.0)},
    "muskmelon": {"N": (100, 12), "P": (18, 5), "K": (50, 6), "temperature": (28.7, 1.5), "humidity": (92.3, 2.5), "ph": (6.4, 0.3), "rainfall": (24.7, 5.0)},
    "apple": {"N": (21, 6), "P": (134, 10), "K": (200, 10), "temperature": (22.6, 1.5), "humidity": (92.3, 2.5), "ph": (5.9, 0.3), "rainfall": (112.7, 12.0)},
    "orange": {"N": (20, 6), "P": (17, 5), "K": (10, 3), "temperature": (22.8, 4.0), "humidity": (92.2, 2.5), "ph": (7.0, 0.4), "rainfall": (110.5, 10.0)},
    "papaya": {"N": (50, 10), "P": (59, 8), "K": (50, 6), "temperature": (33.7, 4.0), "humidity": (92.4, 2.5), "ph": (6.7, 0.3), "rainfall": (142.6, 35.0)},
    "coconut": {"N": (22, 6), "P": (17, 5), "K": (31, 5), "temperature": (27.4, 1.5), "humidity": (94.8, 2.5), "ph": (6.0, 0.4), "rainfall": (175.7, 25.0)},
    "cotton": {"N": (118, 12), "P": (46, 7), "K": (20, 4), "temperature": (24.0, 1.5), "humidity": (79.8, 3.5), "ph": (6.9, 0.4), "rainfall": (80.4, 12.0)},
    "jute": {"N": (78, 10), "P": (47, 7), "K": (40, 5), "temperature": (25.0, 1.5), "humidity": (79.6, 4.0), "ph": (6.7, 0.4), "rainfall": (174.8, 20.0)},
    "coffee": {"N": (101, 12), "P": (29, 6), "K": (30, 5), "temperature": (25.5, 1.5), "humidity": (58.9, 4.5), "ph": (6.8, 0.4), "rainfall": (158.1, 22.0)},
}

BACKEND_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DATASET_PATH = BACKEND_ROOT / "data" / "Crop_recommendation.csv"
SYNTHETIC_DATASET_PATH = BACKEND_ROOT / "data" / "synthetic_crop_recommendation.csv"
ARTIFACTS_DIR = Path(__file__).resolve().parent / "artifacts"
DEFAULT_MODEL_PATH = ARTIFACTS_DIR / "crop_model.pkl"
DEFAULT_META_PATH = ARTIFACTS_DIR / "crop_model_meta.json"


def generate_synthetic_crop_dataset(
    output_path: Path = SYNTHETIC_DATASET_PATH,
    samples_per_crop: int = 100,
    seed: int = 42,
) -> pd.DataFrame:
    """Generate a synthetic agricultural dataset matching standard NPK + climate columns."""
    rng = np.random.default_rng(seed)
    rows = []

    bounds = {
        "N": (0.0, 200.0),
        "P": (0.0, 200.0),
        "K": (0.0, 250.0),
        "temperature": (5.0, 48.0),
        "humidity": (10.0, 99.0),
        "ph": (3.5, 9.5),
        "rainfall": (10.0, 400.0),
    }

    for crop_name, stats in CROP_PROFILES.items():
        for _ in range(samples_per_crop):
            row: Dict[str, Any] = {}
            for feat in FEATURE_COLUMNS:
                mean, std = stats[feat]
                lo, hi = bounds[feat]
                val = float(np.clip(rng.normal(mean, std), lo, hi))
                row[feat] = round(val, 2)
            row[TARGET_COLUMN] = crop_name
            rows.append(row)

    df = pd.DataFrame(rows)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(output_path, index=False)
    logger.info("Generated synthetic crop dataset (%d rows) at %s", len(df), output_path)
    return df


def load_dataset() -> Tuple[pd.DataFrame, str]:
    """Load real dataset if present, otherwise generate/load synthetic dataset."""
    custom_path = os.getenv("CROP_DATASET_PATH")
    candidate = Path(custom_path) if custom_path else DEFAULT_DATASET_PATH
    if not candidate.is_absolute():
        candidate = BACKEND_ROOT / candidate

    if candidate.exists():
        df = pd.read_csv(candidate)
        logger.info("Loaded dataset from %s (%d rows)", candidate, len(df))
        return df, str(candidate)

    df = generate_synthetic_crop_dataset(SYNTHETIC_DATASET_PATH)
    return df, str(SYNTHETIC_DATASET_PATH)


def evaluate_model(y_true: np.ndarray, y_pred: np.ndarray) -> Dict[str, float]:
    """Compute weighted classification metrics."""
    return {
        "accuracy": round(float(accuracy_score(y_true, y_pred)), 4),
        "precision": round(float(precision_score(y_true, y_pred, average="weighted", zero_division=0)), 4),
        "recall": round(float(recall_score(y_true, y_pred, average="weighted", zero_division=0)), 4),
        "f1_score": round(float(f1_score(y_true, y_pred, average="weighted", zero_division=0)), 4),
    }


def train_and_export(model_output_path: Path = DEFAULT_MODEL_PATH) -> Dict[str, Any]:
    """Train candidate models, compare metrics, and export the best artifact."""
    df, dataset_source = load_dataset()

    missing_cols = [c for c in FEATURE_COLUMNS + [TARGET_COLUMN] if c not in df.columns]
    if missing_cols:
        raise ValueError(f"Dataset is missing required columns: {missing_cols}")

    X = df[FEATURE_COLUMNS].astype(float)
    y_raw = df[TARGET_COLUMN].astype(str).str.strip().str.lower()

    label_encoder = LabelEncoder()
    y = label_encoder.fit_transform(y_raw)

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )

    candidates: Dict[str, Any] = {
        "DecisionTree": DecisionTreeClassifier(max_depth=14, random_state=42),
        "RandomForest": RandomForestClassifier(n_estimators=150, random_state=42, n_jobs=-1),
    }
    if HAS_XGBOOST:
        candidates["XGBoost"] = XGBClassifier(
            n_estimators=150,
            max_depth=6,
            learning_rate=0.1,
            random_state=42,
            eval_metric="mlogloss",
            n_jobs=1,
        )

    results: Dict[str, Dict[str, float]] = {}
    trained_models: Dict[str, Any] = {}

    for name, clf in candidates.items():
        clf.fit(X_train, y_train)
        preds = clf.predict(X_test)
        metrics = evaluate_model(y_test, preds)
        results[name] = metrics
        trained_models[name] = clf
        logger.info(
            "%s -> Accuracy: %.4f | Precision: %.4f | Recall: %.4f | F1: %.4f",
            name,
            metrics["accuracy"],
            metrics["precision"],
            metrics["recall"],
            metrics["f1_score"],
        )

    best_name = max(
        results.keys(),
        key=lambda m: (results[m]["f1_score"], results[m]["accuracy"]),
    )
    best_model = trained_models[best_name]
    best_metrics = results[best_name]

    model_output_path.parent.mkdir(parents=True, exist_ok=True)
    bundle = {
        "model": best_model,
        "label_encoder": label_encoder,
        "model_name": best_name,
        "features": FEATURE_COLUMNS,
        "metrics": best_metrics,
        "all_model_metrics": results,
        "dataset_source": dataset_source,
        "num_classes": len(label_encoder.classes_),
    }
    joblib.dump(bundle, model_output_path)

    meta = {
        "best_model": best_name,
        "best_metrics": best_metrics,
        "all_model_metrics": results,
        "dataset_source": dataset_source,
        "classes": label_encoder.classes_.tolist(),
    }
    with open(DEFAULT_META_PATH, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)

    logger.info("Exported best model (%s, F1=%.4f) to %s", best_name, best_metrics["f1_score"], model_output_path)
    return meta


if __name__ == "__main__":
    train_and_export()
