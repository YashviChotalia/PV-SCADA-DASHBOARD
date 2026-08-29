#ifndef MQTT_CLIENT_MANAGER_H
#define MQTT_CLIENT_MANAGER_H

#include <Arduino.h>
#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include "config.h"
#include "sensor_manager.h"
#include "device_state.h"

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
     * @brief Inbound MQTT message dispatcher.
     * @param topic Topic on which message arrived.
     * @param payload Raw payload bytes.
     * @param length Number of payload bytes.
     */
    void handleIncomingMessage(char* topic, byte* payload, unsigned int length);

    /**
     * @brief Formats and publishes an ACK response payload to the ACK topic.
     * @param commandId ID of the inbound command.
     * @param action Command type/action.
     * @param status Status string (SUCCESS, REJECTED, FAILED, INVALID_PARAMS).
     * @param message Human-readable detail message.
     * @param executionTimeMs Time elapsed during command processing in milliseconds.
     */
    bool sendAck(const char* commandId, const char* action, const char* status, const char* message, uint32_t executionTimeMs);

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
    void subscribeTopics();
    void processCommand(const char* jsonStr, uint32_t startTimeMs);
};

extern MqttClientManager mqttClientManager;

#endif // MQTT_CLIENT_MANAGER_H
