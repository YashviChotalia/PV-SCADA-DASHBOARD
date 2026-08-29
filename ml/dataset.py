"""
REVARQ ML Module - Training Dataset Generator & Loader
Generates high-fidelity historical data based on prototype 6-module INA219 sensor specifications.
"""

import numpy as np
import pandas as pd
from typing import Tuple

def generate_historian_dataset(num_samples: int = 5000, random_state: int = 42) -> pd.DataFrame:
    """
    Synthesizes historical telemetry records for training the Random Forest Classifier.
    """
    np.random.seed(random_state)
    data = []

    # Distribution: 60% ACTIVE, 20% SHADED, 12% DEGRADED, 8% FAULT
    classes = np.random.choice(
        ["ACTIVE", "SHADED", "DEGRADED", "FAULT"],
        size=num_samples,
        p=[0.60, 0.20, 0.12, 0.08]
    )

    for cls in classes:
        array_avg_p = 2.15 + np.random.normal(0, 0.03)

        if cls == "ACTIVE":
            # Nominal healthy operating point
            voltage = 9.8 + np.random.normal(0, 0.1)
            current = 0.22 + np.random.normal(0, 0.005)
            power = voltage * current
            temp = 28.5 + np.random.normal(0, 1.5)
            prev_power = power + np.random.normal(0, 0.02)

        elif cls == "SHADED":
            # Partial shading: moderate voltage drop, major current drop
            voltage = 9.1 + np.random.normal(0, 0.2)
            current = 0.14 + np.random.normal(0, 0.015)
            power = voltage * current
            temp = 32.0 + np.random.normal(0, 2.0)  # localized thermal rise
            prev_power = 2.10 + np.random.normal(0, 0.05)  # rapid transient drop

        elif cls == "DEGRADED":
            # Long-term degradation / PID / hot-spot
            voltage = 8.6 + np.random.normal(0, 0.2)
            current = 0.18 + np.random.normal(0, 0.01)
            power = voltage * current
            temp = 38.5 + np.random.normal(0, 3.0)  # elevated temperature
            prev_power = power + np.random.normal(0, 0.01)  # slow steady drift

        else: # FAULT
            # Sensor timeout / open-circuit / bypass diode short
            fault_type = np.random.choice(["OPEN", "SHORT", "SENSOR_ERR"])
            if fault_type == "OPEN":
                voltage = 10.5 + np.random.normal(0, 0.3)
                current = 0.001
                power = 0.0
            elif fault_type == "SHORT":
                voltage = 0.05
                current = 0.25 + np.random.normal(0, 0.01)
                power = voltage * current
            else:
                voltage = -1.0  # sensor corruption
                current = 0.0
                power = 0.0
            temp = 25.0 + np.random.normal(0, 1.0)
            prev_power = 2.16

        rate_of_change = power - prev_power
        deviation = (power - array_avg_p) / array_avg_p

        data.append({
            "voltage": float(np.round(voltage, 4)),
            "current": float(np.round(current, 4)),
            "power": float(np.round(power, 4)),
            "temperature": float(np.round(temp, 2)),
            "prev_power": float(np.round(prev_power, 4)),
            "array_average_power": float(np.round(array_avg_p, 4)),
            "rate_of_change": float(np.round(rate_of_change, 4)),
            "deviation_from_array_average_power": float(np.round(deviation, 4)),
            "label": cls
        })

    df = pd.DataFrame(data)
    return df
