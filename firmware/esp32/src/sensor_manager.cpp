#include "sensor_manager.h"
#include <Wire.h>

// =============================================================================
// INA219 Register Definitions
// =============================================================================
#define INA219_REG_CONFIG       0x00
#define INA219_REG_SHUNTVOLTAGE 0x01
#define INA219_REG_BUSVOLTAGE   0x02
#define INA219_REG_POWER        0x03
#define INA219_REG_CURRENT      0x04
#define INA219_REG_CALIBRATION  0x05

// Default config: 32V Range, 320mV Shunt Gain, 12-bit Bus ADC, 12-bit Shunt ADC, Continuous
#define INA219_CONFIG_DEFAULT   0x399F

// Standard shunt resistor on typical INA219 breakout modules (0.1 Ohm)
#define SHUNT_RESISTANCE_OHMS   0.1f

// Global Singleton Instance
SensorManager sensorManager;

SensorManager::SensorManager() : _tcaAvailable(false) {
    for (uint8_t i = 0; i < NUM_PV_PANELS; i++) {
        _measurements[i].panelId = i + 1; // PV1 to PV6
        _measurements[i].tcaChannel = TCA_CHANNELS[i];
        _measurements[i].voltage_v = 0.0f;
        _measurements[i].shunt_voltage_mv = 0.0f;
        _measurements[i].current_a = 0.0f;
        _measurements[i].power_w = 0.0f;
        _measurements[i].isAvailable = false;
        _measurements[i].lastReadTimestampMs = 0;
    }
}

bool SensorManager::begin() {
    // 1. Probe TCA9548A Multiplexer at documented address 0x70
    Wire.beginTransmission(TCA9548A_I2C_ADDR);
    uint8_t err = Wire.endTransmission();

    if (err != 0) {
        Serial.printf("[SENSOR_MGR] ERROR: TCA9548A not detected at 0x%02X (I2C error code %d)\n", 
                      TCA9548A_I2C_ADDR, err);
        _tcaAvailable = false;
        return false;
    }

    _tcaAvailable = true;
    Serial.printf("[SENSOR_MGR] TCA9548A Multiplexer detected at 0x%02X\n", TCA9548A_I2C_ADDR);

    // 2. Probe and configure each INA219 on channels CH0 - CH5
    for (uint8_t i = 0; i < NUM_PV_PANELS; i++) {
        uint8_t ch = TCA_CHANNELS[i];
        if (selectTcaChannel(ch)) {
            if (probeINA219()) {
                configureINA219();
                _measurements[i].isAvailable = true;
                Serial.printf("[SENSOR_MGR] PV%d (TCA CH%d): INA219 detected at 0x%02X [ONLINE]\n", 
                              i + 1, ch, INA219_I2C_ADDR);
            } else {
                _measurements[i].isAvailable = false;
                Serial.printf("[SENSOR_MGR] PV%d (TCA CH%d): INA219 not responding [OFFLINE/NOT CONNECTED]\n", 
                              i + 1, ch);
            }
        } else {
            _measurements[i].isAvailable = false;
            Serial.printf("[SENSOR_MGR] PV%d (TCA CH%d): Failed to select TCA channel\n", i + 1, ch);
        }
    }

    disableTcaChannels();
    return true;
}

void SensorManager::readAllSensors() {
    if (!_tcaAvailable) {
        // Attempt recovery if multiplexer was missing on startup
        Wire.beginTransmission(TCA9548A_I2C_ADDR);
        if (Wire.endTransmission() == 0) {
            _tcaAvailable = true;
        } else {
            return;
        }
    }

    for (uint8_t i = 0; i < NUM_PV_PANELS; i++) {
        uint8_t ch = TCA_CHANNELS[i];

        if (!selectTcaChannel(ch)) {
            _measurements[i].isAvailable = false;
            continue;
        }

        float v = 0.0f;
        float vShunt = 0.0f;
        float curr = 0.0f;
        float pwr = 0.0f;

        if (readINA219(v, vShunt, curr, pwr)) {
            _measurements[i].voltage_v = v;
            _measurements[i].shunt_voltage_mv = vShunt;
            _measurements[i].current_a = curr;
            _measurements[i].power_w = pwr;
            _measurements[i].isAvailable = true;
            _measurements[i].lastReadTimestampMs = millis();
        } else {
            // Graceful handling of disconnected sensor
            _measurements[i].isAvailable = false;
            _measurements[i].voltage_v = 0.0f;
            _measurements[i].shunt_voltage_mv = 0.0f;
            _measurements[i].current_a = 0.0f;
            _measurements[i].power_w = 0.0f;
        }
    }

    disableTcaChannels();
}

const PVMeasurement& SensorManager::getMeasurement(uint8_t panelIndex) const {
    if (panelIndex >= NUM_PV_PANELS) {
        return _measurements[0];
    }
    return _measurements[panelIndex];
}

bool SensorManager::isSensorAvailable(uint8_t panelIndex) const {
    if (panelIndex >= NUM_PV_PANELS) return false;
    return _measurements[panelIndex].isAvailable;
}

void SensorManager::printMeasurementsToSerial() const {
    Serial.println("--------------------------------------------------------------------------------");
    Serial.println("Panel | TCA CH | Status   | Bus Voltage (V) | Shunt (mV) | Current (A) | Power (W) ");
    Serial.println("--------------------------------------------------------------------------------");

    for (uint8_t i = 0; i < NUM_PV_PANELS; i++) {
        const PVMeasurement &m = _measurements[i];
        if (m.isAvailable) {
            Serial.printf("PV%d   | CH%d    | ONLINE   | %15.2f | %10.2f | %11.3f | %9.2f\n",
                          m.panelId, m.tcaChannel, m.voltage_v, m.shunt_voltage_mv, m.current_a, m.power_w);
        } else {
            Serial.printf("PV%d   | CH%d    | OFFLINE  |             N/A |        N/A |         N/A |       N/A\n",
                          m.panelId, m.tcaChannel);
        }
    }
    Serial.println("--------------------------------------------------------------------------------");
}

// =============================================================================
// TCA9548A Multiplexer Control
// =============================================================================
bool SensorManager::selectTcaChannel(uint8_t channel) {
    if (channel >= 8) return false;

    Wire.beginTransmission(TCA9548A_I2C_ADDR);
    Wire.write(1 << channel);
    return (Wire.endTransmission() == 0);
}

void SensorManager::disableTcaChannels() {
    Wire.beginTransmission(TCA9548A_I2C_ADDR);
    Wire.write(0x00);
    Wire.endTransmission();
}

// =============================================================================
// INA219 Low-Level Register Operations
// =============================================================================
bool SensorManager::probeINA219() {
    Wire.beginTransmission(INA219_I2C_ADDR);
    return (Wire.endTransmission() == 0);
}

bool SensorManager::configureINA219() {
    return writeRegister16(INA219_REG_CONFIG, INA219_CONFIG_DEFAULT);
}

bool SensorManager::readINA219(float &busVoltage, float &shuntVoltageMv, float &currentA, float &powerW) {
    uint16_t rawBus = 0;
    uint16_t rawShunt = 0;

    // 1. Read Bus Voltage Register (0x02)
    if (!readRegister16(INA219_REG_BUSVOLTAGE, rawBus)) {
        return false;
    }

    // 2. Read Shunt Voltage Register (0x01)
    if (!readRegister16(INA219_REG_SHUNTVOLTAGE, rawShunt)) {
        return false;
    }

    // Bus voltage is in bits [15:3], resolution 4 mV per LSB
    int16_t busMv = (int16_t)((rawBus >> 3) * 4);
    busVoltage = busMv * 0.001f;

    // Shunt voltage resolution is 10 uV (0.01 mV) per LSB (signed 16-bit)
    int16_t shuntRawSigned = (int16_t)rawShunt;
    shuntVoltageMv = shuntRawSigned * 0.01f;

    // Current derived from Ohm's law across shunt resistor (I = Vshunt / Rshunt)
    currentA = (shuntVoltageMv * 0.001f) / SHUNT_RESISTANCE_OHMS;

    // Power calculated deterministically: P = V_bus * I
    powerW = busVoltage * currentA;

    return true;
}

bool SensorManager::writeRegister16(uint8_t reg, uint16_t value) {
    Wire.beginTransmission(INA219_I2C_ADDR);
    Wire.write(reg);
    Wire.write((uint8_t)(value >> 8));   // High byte
    Wire.write((uint8_t)(value & 0xFF)); // Low byte
    return (Wire.endTransmission() == 0);
}

bool SensorManager::readRegister16(uint8_t reg, uint16_t &value) {
    Wire.beginTransmission(INA219_I2C_ADDR);
    Wire.write(reg);
    if (Wire.endTransmission() != 0) {
        return false;
    }

    uint8_t bytesReceived = Wire.requestFrom((uint8_t)INA219_I2C_ADDR, (uint8_t)2);
    if (bytesReceived < 2) {
        return false;
    }

    uint8_t highByte = Wire.read();
    uint8_t lowByte = Wire.read();
    value = ((uint16_t)highByte << 8) | lowByte;

    return true;
}
