"""
REVARQ ML Module - Feature Extraction and Transformation
Calculates rate-of-change and deviation metrics from raw telemetry.
"""

import numpy as np
import pandas as pd
from typing import List, Dict, Any
from .schema import FEATURE_COLUMNS, PanelTelemetryInput

def extract_features_from_input(item: PanelTelemetryInput, dt_seconds: float = 1.0) -> List[float]:
    """
    Computes deterministic feature vector for a single panel telemetry reading.
    """
    # 1. Rate of change (dP / dt in W/s)
    rate_of_change = (item.power - item.prev_power) / max(dt_seconds, 0.1)
    
    # 2. Percentage deviation from array average power
    if item.array_average_power > 0.05:
        deviation = (item.power - item.array_average_power) / item.array_average_power
    else:
        deviation = 0.0

    return [
        float(item.voltage),
        float(item.current),
        float(item.power),
        float(item.temperature),
        float(rate_of_change),
        float(deviation),
    ]

def dataframe_to_feature_matrix(df: pd.DataFrame) -> pd.DataFrame:
    """
    Validates and aligns DataFrame columns with deterministic FEATURE_COLUMNS.
    """
    # Ensure calculated columns exist
    if "rate_of_change" not in df.columns:
        df["rate_of_change"] = (df["power"] - df["prev_power"]) / df.get("dt", 1.0)
    
    if "deviation_from_array_average_power" not in df.columns:
        df["deviation_from_array_average_power"] = (df["power"] - df["array_average_power"]) / df["array_average_power"].replace(0, 1e-5)

    return df[FEATURE_COLUMNS]
