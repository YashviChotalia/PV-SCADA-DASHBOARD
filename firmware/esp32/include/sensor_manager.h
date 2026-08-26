#ifndef SENSOR_MANAGER_H
#define SENSOR_MANAGER_H

#include <Arduino.h>
#include "config.h"

// =============================================================================
// Measurement Data Structure for Photovoltaic Panel Channels
// =============================================================================
struct PVMeasurement {
    uint8_t panelId;              // Panel ID (1 to 6, corresponding to PV1..PV6)
    uint8_t tcaChannel;           // TCA9548A Multiplexer channel (0 to 5)
    float voltage_v;              // Measured bus voltage (Volts)
    float shunt_voltage_mv;       // Measured shunt drop (millivolts)
    float current_a;              // Measured current (Amperes)
    float power_w;                // Calculated power: P = V * I (Watts)
    bool isAvailable;             // Sensor online/communication status flag
    uint32_t lastReadTimestampMs; // Millis timestamp of last successful sample
};

// =============================================================================
// Sensor Manager Class Definition
// =============================================================================
class SensorManager {
public:
    SensorManager();

    /**
     * @brief Probes TCA9548A and initializes INA219 channels.
     * @return true if TCA9548A multiplexer is responsive.
     */
    bool begin();

    /**
     * @brief Sequentially selects TCA channels and acquires measurements for PV1-PV6.
     */
    void readAllSensors();

    /**
     * @brief Gets measurement for a specific panel index (0 to NUM_PV_PANELS - 1).
     */
    const PVMeasurement& getMeasurement(uint8_t panelIndex) const;

    /**
     * @brief Checks if a specific panel's sensor is healthy and online.
     */
    bool isSensorAvailable(uint8_t panelIndex) const;

    /**
     * @brief Prints tabular sensor readings to the Serial monitor.
     */
    void printMeasurementsToSerial() const;

private:
    PVMeasurement _measurements[NUM_PV_PANELS];
    bool _tcaAvailable;

    // Multiplexer Control
    bool selectTcaChannel(uint8_t channel);
    void disableTcaChannels();

    // INA219 Hardware Register Methods
    bool probeINA219();
    bool configureINA219();
    bool readINA219(float &busVoltage, float &shuntVoltageMv, float &currentA, float &powerW);
    
    bool writeRegister16(uint8_t reg, uint16_t value);
    bool readRegister16(uint8_t reg, uint16_t &value);
};

extern SensorManager sensorManager;

#endif // SENSOR_MANAGER_H
