"""
REVARQ ML Module - Random Forest Training & Evaluation Pipeline
Trains, evaluates, and serializes the PV anomaly classifier model.
"""

import os
import json
import joblib
import pandas as pd
from datetime import datetime
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report, accuracy_score, confusion_matrix

from schema import FEATURE_COLUMNS, FEATURE_SCHEMA_VERSION, TARGET_CLASSES
from dataset import generate_historian_dataset

MODEL_DIR = os.path.join(os.path.dirname(__file__), "models")
MODEL_PATH = os.path.join(MODEL_DIR, "pv_fault_classifier_v1.joblib")
METADATA_PATH = os.path.join(MODEL_DIR, "metadata.json")

def train_and_evaluate(num_samples: int = 5000) -> dict:
    os.makedirs(MODEL_DIR, exist_ok=True)

    print(f"Generating {num_samples} training samples from historical data export...")
    df = generate_historian_dataset(num_samples=num_samples)

    X = df[FEATURE_COLUMNS]
    y = df["label"]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.20, random_state=42, stratify=y
    )

    print("Training Random Forest Classifier (n_estimators=100, max_depth=8)...")
    clf = RandomForestClassifier(
        n_estimators=100,
        max_depth=8,
        min_samples_split=4,
        random_state=42,
        class_weight="balanced"
    )
    clf.fit(X_train, y_train)

    y_pred = clf.predict(X_test)
    accuracy = accuracy_score(y_test, y_pred)
    report = classification_report(y_test, y_pred, output_dict=True)
    cm = confusion_matrix(y_test, y_pred, labels=TARGET_CLASSES).tolist()

    print(f"Model Training Complete! Accuracy: {accuracy * 100:.2f}%")

    metadata = {
        "model_name": "REVARQ-RandomForest-PVClassifier",
        "version": FEATURE_SCHEMA_VERSION,
        "trained_at": datetime.utcnow().isoformat() + "Z",
        "algorithm": "RandomForestClassifier",
        "hyperparameters": {
            "n_estimators": 100,
            "max_depth": 8,
            "min_samples_split": 4,
            "class_weight": "balanced",
        },
        "feature_order": FEATURE_COLUMNS,
        "target_classes": TARGET_CLASSES,
        "metrics": {
            "overall_accuracy": float(accuracy),
            "classification_report": report,
            "confusion_matrix": {
                "labels": TARGET_CLASSES,
                "matrix": cm,
            },
        },
    }

    # Save model and metadata
    joblib.dump(clf, MODEL_PATH)
    with open(METADATA_PATH, "w") as f:
        json.dump(metadata, f, indent=2)

    print(f"Serialized model saved to: {MODEL_PATH}")
    print(f"Evaluation metadata saved to: {METADATA_PATH}")

    return metadata

if __name__ == "__main__":
    train_and_evaluate()
