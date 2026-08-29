#ifndef CONFIG_H
#define CONFIG_H

#include <Arduino.h>

// =============================================================================
// Device Identification & Build Metadata
// =============================================================================
#define DEVICE_ID "ESP32_PV_SCADA_01"
#define FIRMWARE_VERSION "0.1.0-alpha"

// =============================================================================
// I2C & Multiplexer (TCA9548A) Configuration
// =============================================================================
#define I2C_SDA_PIN 21
#define I2C_SCL_PIN 22
#define I2C_BUS_SPEED_HZ 100000 // 100 kHz standard I2C clock

#define TCA9548A_I2C_ADDR 0x70

// =============================================================================
// Photovoltaic Panels & Sensor Channels (PV1 - PV6)
// =============================================================================
#define NUM_PV_PANELS 6

// Mapping of PV panels to TCA9548A Multiplexer Channels:
// TCA CH0 -> INA219 / PV1
// TCA CH1 -> INA219 / PV2
// TCA CH2 -> INA219 / PV3
// TCA CH3 -> INA219 / PV4
// TCA CH4 -> INA219 / PV5
// TCA CH5 -> INA219 / PV6
const uint8_t TCA_CHANNELS[NUM_PV_PANELS] = {0, 1, 2, 3, 4, 5};

// INA219 default I2C address behind each multiplexer channel
#define INA219_I2C_ADDR 0x40

// =============================================================================
// Documented Prototype Relay GPIO Mapping
// (Constants only - physical relays are NOT activated or driven in this phase)
// =============================================================================
#define NUM_RELAYS 15

#define RELAY_K1_PIN  16
#define RELAY_K2_PIN  17
#define RELAY_K3_PIN  18
#define RELAY_K4_PIN  19
#define RELAY_K5_PIN  23
#define RELAY_K6_PIN  25
#define RELAY_K7_PIN  26
#define RELAY_K8_PIN  27
#define RELAY_K9_PIN  32
#define RELAY_K10_PIN 33
#define RELAY_K11_PIN 14
#define RELAY_K12_PIN 13
#define RELAY_K13_PIN 4
#define RELAY_K14_PIN 2
#define RELAY_K15_PIN 15

const uint8_t RELAY_PINS[NUM_RELAYS] = {
    RELAY_K1_PIN,  // K1  - GPIO16
    RELAY_K2_PIN,  // K2  - GPIO17
    RELAY_K3_PIN,  // K3  - GPIO18
    RELAY_K4_PIN,  // K4  - GPIO19
    RELAY_K5_PIN,  // K5  - GPIO23
    RELAY_K6_PIN,  // K6  - GPIO25
    RELAY_K7_PIN,  // K7  - GPIO26
    RELAY_K8_PIN,  // K8  - GPIO27
    RELAY_K9_PIN,  // K9  - GPIO32
    RELAY_K10_PIN, // K10 - GPIO33
    RELAY_K11_PIN, // K11 - GPIO14
    RELAY_K12_PIN, // K12 - GPIO13
    RELAY_K13_PIN, // K13 - GPIO4
    RELAY_K14_PIN, // K14 - GPIO2
    RELAY_K15_PIN  // K15 - GPIO15
};

// =============================================================================
// Wi-Fi Configuration Placeholders
// (Keep actual credentials out of source control - replace with local config)
// =============================================================================
#ifndef WIFI_SSID
#define WIFI_SSID "YOUR_WIFI_SSID_HERE"
#endif

#ifndef WIFI_PASSWORD
#define WIFI_PASSWORD "YOUR_WIFI_PASSWORD_HERE"
#endif

#define WIFI_RECONNECT_INTERVAL_MS 5000

// =============================================================================
// EMQX MQTT Broker Configuration
// =============================================================================
#ifndef MQTT_BROKER_HOST
#define MQTT_BROKER_HOST "broker.emqx.io" // Default public test broker or local IP
#endif

#ifndef MQTT_BROKER_PORT
#define MQTT_BROKER_PORT 1883
#endif

#ifndef MQTT_CLIENT_USER
#define MQTT_CLIENT_USER "" // Optional username
#endif

#ifndef MQTT_CLIENT_PASS
#define MQTT_CLIENT_PASS "" // Optional password
#endif

// MQTT Topics & Publishing Intervals
#define MQTT_TOPIC_TELEMETRY "PV/device/" DEVICE_ID "/telemetry"
#define MQTT_TOPIC_COMMAND   "PV/device/" DEVICE_ID "/command"
#define MQTT_TOPIC_ACK       "PV/device/" DEVICE_ID "/ack"
#define MQTT_TELEMETRY_INTERVAL_MS 3000 // Publish every 3 seconds
#define MQTT_RECONNECT_INTERVAL_MS 5000 // Non-blocking reconnection interval
#define MQTT_BUFFER_SIZE           1024 // Buffer for multi-panel JSON payloads

// =============================================================================
// Modbus Protocol Configuration (Requirement #5 & #8)
// =============================================================================
#define MODBUS_SLAVE_ID 1
#define MODBUS_COMM_TIMEOUT_MS 5000

// Modbus TCP Configuration
#ifndef MODBUS_TCP_PORT
#define MODBUS_TCP_PORT 502
#endif
#define MODBUS_TCP_MAX_CLIENTS 4

// Modbus RTU (RS-485) Hardware Configuration
#define MODBUS_RTU_BAUD_RATE 115200
#define MODBUS_RTU_RX_PIN 16
#define MODBUS_RTU_TX_PIN 17
#define MODBUS_RTU_DERE_PIN 4

// =============================================================================
// Serial Communication
// =============================================================================
#define SERIAL_BAUD_RATE 115200

#endif // CONFIG_H
