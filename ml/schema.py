"""
REVARQ ML Module - Feature Schema & Definitions
Deterministic ordering and versioned feature engineering for PV module anomaly classification.
"""

from typing import List
from pydantic import BaseModel, Field

FEATURE_SCHEMA_VERSION = "1.0.0"

# Strictly deterministic feature order for scikit-learn model inference
FEATURE_COLUMNS: List[str] = [
    "voltage",
    "current",
    "power",
    "temperature",
    "rate_of_change",
    "deviation_from_array_average_power",
]

TARGET_CLASSES: List[str] = [
    "ACTIVE",
    "SHADED",
    "DEGRADED",
    "FAULT",
]

class PanelTelemetryInput(BaseModel):
    panel_id: str = Field(..., description="Unique module identifier, e.g. PV1..PV6")
    voltage: float = Field(..., description="Measured panel voltage in Volts")
    current: float = Field(..., description="Measured panel current in Amperes")
    power: float = Field(..., description="Measured panel power in Watts")
    temperature: float = Field(..., description="Module surface temperature in Celsius")
    prev_power: float = Field(..., description="Previous sampled power (for rate of change calculation)")
    array_average_power: float = Field(..., description="Mean power of all healthy array panels")

class BatchPredictionRequest(BaseModel):
    device_id: str
    timestamp: str
    panels: List[PanelTelemetryInput]

class PanelPredictionResult(BaseModel):
    panel_id: str
    predicted_class: str
    confidence: float
    probabilities: dict
    model_version: str

class BatchPredictionResponse(BaseModel):
    device_id: str
    timestamp: str
    model_version: str
    predictions: List[PanelPredictionResult]
