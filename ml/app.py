"""
REVARQ ML Serving Microservice - FastAPI
Loads Random Forest model once at startup and serves low-latency batch predictions.
"""

import os
import json
import joblib
import numpy as np
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager

from schema import (
    FEATURE_COLUMNS,
    FEATURE_SCHEMA_VERSION,
    TARGET_CLASSES,
    BatchPredictionRequest,
    BatchPredictionResponse,
    PanelPredictionResult,
)
from features import extract_features_from_input

MODEL_PATH = os.path.join(os.path.dirname(__file__), "models", "pv_fault_classifier_v1.joblib")
METADATA_PATH = os.path.join(os.path.dirname(__file__), "models", "metadata.json")

# Global model instance
model = None
metadata = {}

@asynccontextmanager
async def lifespan(app: FastAPI):
    global model, metadata
    if os.path.exists(MODEL_PATH):
        print(f"Loading Random Forest model from {MODEL_PATH}...")
        model = joblib.load(MODEL_PATH)
    else:
        print("Model file not found. Running initial training pipeline...")
        from train import train_and_evaluate
        metadata = train_and_evaluate()
        model = joblib.load(MODEL_PATH)

    if os.path.exists(METADATA_PATH):
        with open(METADATA_PATH, "r") as f:
            metadata = json.load(f)
    yield
    print("Shutting down ML inference microservice...")

app = FastAPI(
    title="REVARQ ML Anomaly Classification Service",
    version=FEATURE_SCHEMA_VERSION,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/health")
def health_check():
    return {
        "status": "HEALTHY",
        "service": "REVARQ-ML-Classifier",
        "model_loaded": model is not None,
        "version": FEATURE_SCHEMA_VERSION,
    }

@app.get("/metadata")
def get_metadata():
    return metadata

@app.post("/predict", response_model=BatchPredictionResponse)
def predict_batch(request: BatchPredictionRequest):
    if model is None:
        raise HTTPException(status_code=503, detail="Model is not initialized")

    if not request.panels:
        raise HTTPException(status_code=400, detail="Empty panels list in request")

    # 1. Feature extraction in strict deterministic order
    feature_matrix = []
    for item in request.panels:
        row = extract_features_from_input(item)
        feature_matrix.append(row)

    X = np.array(feature_matrix)

    # 2. Batch Inference
    predictions = model.predict(X)
    probabilities = model.predict_proba(X)
    classes = list(model.classes_)

    results = []
    for idx, item in enumerate(request.panels):
        pred_class = predictions[idx]
        probs = {classes[i]: float(np.round(probabilities[idx][i], 4)) for i in range(len(classes))}
        confidence = float(np.max(probabilities[idx]))

        results.append(
            PanelPredictionResult(
                panel_id=item.panel_id,
                predicted_class=pred_class,
                confidence=confidence,
                probabilities=probs,
                model_version=FEATURE_SCHEMA_VERSION,
            )
        )

    return BatchPredictionResponse(
        device_id=request.device_id,
        timestamp=request.timestamp,
        model_version=FEATURE_SCHEMA_VERSION,
        predictions=results,
    )
