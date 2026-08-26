#include <Arduino.h>
#include <Wire.h>
#include "config.h"
#include "device_state.h"

/**
 * @brief Prints hardware mapping and system initialization banner over Serial.
 */
void printSystemBanner() {
    Serial.println();
    Serial.println("==================================================");
    Serial.println("         PV SCADA SYSTEM - ESP32 FIRMWARE         ");
    Serial.println("==================================================");
    Serial.printf("Device ID       : %s\n", DEVICE_ID);
    Serial.printf("Firmware Version: %s\n", FIRMWARE_VERSION);
    Serial.printf("I2C Bus Pins    : SDA=GPIO%d, SCL=GPIO%d\n", I2C_SDA_PIN, I2C_SCL_PIN);
    Serial.printf("TCA9548A Address: 0x%02X\n", TCA9548A_I2C_ADDR);
    Serial.printf("PV Panels Count : %d (PV1-PV%d on TCA CH0-CH%d)\n", NUM_PV_PANELS, NUM_PV_PANELS, NUM_PV_PANELS - 1);
    Serial.printf("Relay Channels  : %d mapped (K1-K15, inactive)\n", NUM_RELAYS);
    Serial.printf("Initial State   : %s\n", deviceStateManager.getStateStr());
    Serial.println("==================================================");
}

void setup() {
    // 1. Initialize Serial Communication for console output and diagnostics
    Serial.begin(SERIAL_BAUD_RATE);
    delay(1000); // Guard delay for USB-CDC/Serial monitor connection

    // 2. Initialize State Machine in INITIALIZING state
    deviceStateManager.begin();

    // 3. Print System Banner with documented hardware metadata
    printSystemBanner();

    // 4. Initialize Hardware I2C Bus using documented GPIO21 (SDA) and GPIO22 (SCL)
    Serial.print("[INIT] Initializing I2C bus on SDA=GPIO21, SCL=GPIO22... ");
    Wire.begin(I2C_SDA_PIN, I2C_SCL_PIN, I2C_BUS_SPEED_HZ);
    Serial.println("OK");

    // 5. Hardware Safety Policy Check:
    // Physical relays are kept unasserted (floating / default safe).
    // INA219 sensors, Wi-Fi, and MQTT are deliberately uninitialized in this foundation phase.
    Serial.println("[SAFETY] Relays remain unasserted (safe/inactive).");
    Serial.println("[SAFETY] Sensors and networking bypassed in foundation phase.");

    // 6. Transition to SAFE_STANDBY as per startup specification
    deviceStateManager.setState(DeviceState::SAFE_STANDBY);
    Serial.printf("[STATE] State transition: INITIALIZING -> %s\n", deviceStateManager.getStateStr());
    Serial.println("[SYSTEM] System entered SAFE_STANDBY successfully.");
}

void loop() {
    // Non-blocking diagnostic heartbeat in SAFE_STANDBY
    static unsigned long lastHeartbeatMs = 0;
    unsigned long currentMs = millis();

    if (currentMs - lastHeartbeatMs >= 5000) {
        lastHeartbeatMs = currentMs;
        Serial.printf("[HEARTBEAT] Uptime: %lu s | State: %s\n", 
                      currentMs / 1000, 
                      deviceStateManager.getStateStr());
    }

    // Yield control to FreeRTOS background scheduler
    delay(10);
}
