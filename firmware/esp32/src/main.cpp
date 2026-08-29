#include <Arduino.h>
#include <Wire.h>
#include "config.h"
#include "device_state.h"
#include "sensor_manager.h"
#include "mqtt_client_manager.h"
#include "modbus_manager.h"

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
    Serial.printf("EMQX Broker     : %s:%d\n", MQTT_BROKER_HOST, MQTT_BROKER_PORT);
    Serial.printf("Modbus TCP Port : %d (Slave ID: %d)\n", MODBUS_TCP_PORT, MODBUS_SLAVE_ID);
    Serial.printf("Modbus RTU Pins : RX=GPIO%d, TX=GPIO%d, Baud=%d\n", MODBUS_RTU_RX_PIN, MODBUS_RTU_TX_PIN, MODBUS_RTU_BAUD_RATE);
    Serial.printf("Telemetry Topic : %s\n", MQTT_TOPIC_TELEMETRY);
    Serial.printf("Command Topic   : %s\n", MQTT_TOPIC_COMMAND);
    Serial.printf("ACK Topic       : %s\n", MQTT_TOPIC_ACK);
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

    // 5. Initialize Sensor Acquisition Layer (TCA9548A + INA219 sensors)
    Serial.println("[INIT] Initializing Sensor Manager...");
    sensorManager.begin();

    // 6. Initialize Network & MQTT Subsystem (EMQX)
    Serial.println("[INIT] Initializing MQTT Manager...");
    mqttClientManager.begin();

    // 7. Initialize Modbus Server Layer (Requirement #5 & #8)
    Serial.println("[INIT] Initializing Modbus Manager...");
    modbusManager.begin();

    // 8. Hardware Safety Policy Check:
    // Physical relays are kept unasserted (floating / default safe).
    // Command handling, relay actuation, and optimization are bypassed.
    Serial.println("[SAFETY] Relays remain unasserted (safe/inactive).");
    Serial.println("[SAFETY] Relay control and optimization logic inactive.");

    // 9. Transition to SAFE_STANDBY as per startup specification
    deviceStateManager.setState(DeviceState::SAFE_STANDBY);
    Serial.printf("[STATE] State transition: INITIALIZING -> %s\n", deviceStateManager.getStateStr());
    Serial.println("[SYSTEM] System entered SAFE_STANDBY successfully.");
}

void loop() {
    static unsigned long lastHeartbeatMs = 0;
    static unsigned long lastTelemetryMs = 0;
    unsigned long currentMs = millis();

    // 1. Maintain Wi-Fi and MQTT connectivity (non-blocking)
    mqttClientManager.update();

    // 2. Process Modbus Communication (non-blocking)
    modbusManager.update();

    // 3. Periodic Sensor Acquisition & MQTT Telemetry Publishing
    if (currentMs - lastTelemetryMs >= MQTT_TELEMETRY_INTERVAL_MS) {
        lastTelemetryMs = currentMs;

        // Acquire sensor measurements from all 6 PV channels
        sensorManager.readAllSensors();
        sensorManager.printMeasurementsToSerial();

        // Publish telemetry payload to EMQX
        mqttClientManager.publishTelemetry(sensorManager);
    }

    // 4. Periodic State Heartbeat (every 10000 ms)
    if (currentMs - lastHeartbeatMs >= 10000) {
        lastHeartbeatMs = currentMs;
        Serial.printf("[HEARTBEAT] Uptime: %lu s | State: %s | WiFi: %s | MQTT: %s | Modbus: %s\n", 
                      currentMs / 1000, 
                      deviceStateManager.getStateStr(),
                      mqttClientManager.isWifiConnected() ? "CONNECTED" : "DISCONNECTED",
                      mqttClientManager.isMqttConnected() ? "CONNECTED" : "DISCONNECTED",
                      modbusManager.isModbusAlive() ? "ALIVE" : "OFFLINE");
    }

    // Yield control to FreeRTOS background scheduler
    delay(10);
}
