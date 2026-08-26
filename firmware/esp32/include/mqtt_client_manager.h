#ifndef MQTT_CLIENT_MANAGER_H
#define MQTT_CLIENT_MANAGER_H

#include <Arduino.h>
#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include "config.h"
#include "sensor_manager.h"

// =============================================================================
// MQTT Client Manager Class
// =============================================================================
class MqttClientManager {
public:
    MqttClientManager();

    /**
     * @brief Initializes Wi-Fi in Station mode and sets up MQTT client parameters.
     */
    void begin();

    /**
     * @brief Non-blocking connection and message loop handler.
     * Must be called in each iteration of loop().
     */
    void update();

    /**
     * @brief Serializes current SensorManager measurements into JSON and publishes to EMQX.
     * @param sensors Reference to the active SensorManager instance.
     * @return true if payload was published successfully.
     */
    bool publishTelemetry(const SensorManager &sensors);

    /**
     * @brief Formats the telemetry JSON payload into an output buffer.
     * @param sensors Reference to the active SensorManager.
     * @param output Destination String for serialized JSON.
     */
    void buildTelemetryJson(const SensorManager &sensors, String &output);

    /**
     * @brief Network and broker connection status queries.
     */
    bool isWifiConnected() const;
    bool isMqttConnected();
    bool isConnected();

private:
    WiFiClient _wifiClient;
    PubSubClient _mqttClient;

    unsigned long _lastWifiReconnectAttemptMs;
    unsigned long _lastMqttReconnectAttemptMs;

    void connectWifi();
    bool connectMqtt();
};

extern MqttClientManager mqttClientManager;

#endif // MQTT_CLIENT_MANAGER_H
