/**
 * Shutter Studio — Production IoT Tile Node
 * ESP8266 + 74HC595 shift register + digital sensor
 *
 * Libraries: ESP8266WiFi, PubSubClient, ArduinoJson
 *
 * Game protocol (Shutter Studio backend):
 *   TX  floor/hits              {"tile_id": N}
 *   RX  floor/tile/N/color       plain text: white|green|red|blue
 *
 * Extended remote control:
 *   TX  tile/N/heartbeat|state|sensor|ack
 *   RX  tile/N/command|config|reset|led|mode
 */

#include <Arduino.h>
#include <ESP8266WiFi.h>
#include "config.h"
#include "led_controller.h"
#include "sensor_reader.h"
#include "connection_manager.h"
#include "command_parser.h"
#include "mqtt_handler.h"

// --- Module instances ---
LedController led;
SensorReader sensor;
ConnectionManager conn;
CommandParser commands(led, sensor);
MqttHandler mqttHandler(conn, commands, led, sensor);

unsigned long bootMs = 0;
unsigned long lastHeartbeatMs = 0;
unsigned long lastStateMs = 0;
unsigned long lastHitMs = 0;
bool mqttSubscriptionsDone = false;

void onMqttMessage(char* topic, byte* payload, unsigned int len) {
  mqttHandler.handleMessage(topic, payload, len);
}

void setup() {
  Serial.begin(115200);
  delay(100);
  Serial.println();
  Serial.println(F("=== Shutter Studio Production Tile Node ==="));
  Serial.printf("Firmware %s | TILE_ID=%d\n", FIRMWARE_VERSION, TILE_ID);

  bootMs = millis();
  randomSeed(ESP.getChipId());

  led.begin();
  sensor.begin();
  conn.begin(onMqttMessage);
  conn.tick(millis());
  Serial.println(F("[SYS] Setup complete"));
}

void loop() {
  unsigned long now = millis();

  conn.tick(now);
  sensor.tick(now);
  led.tick(now);

  if (conn.isMqttReady()) {
    if (!mqttSubscriptionsDone) {
      mqttHandler.onMqttConnected();
      conn.setActive();
      mqttSubscriptionsDone = true;
    }

    if (now - lastHeartbeatMs >= HEARTBEAT_INTERVAL_MS) {
      lastHeartbeatMs = now;
      mqttHandler.publishHeartbeat(now - bootMs);
    }

    if (now - lastStateMs >= STATE_PUBLISH_INTERVAL_MS) {
      lastStateMs = now;
      mqttHandler.publishState(conn.stateName());
    }

    if (commands.isTileEnabled() && sensor.consumeHitEdge()) {
      if (now - lastHitMs >= HIT_COOLDOWN_MS) {
        lastHitMs = now;
        mqttHandler.publishHit();
      }
    }

    if (commands.consumeStatusRequest()) {
      mqttHandler.publishState("status_report");
    }
    if (commands.consumeReconnect()) {
      conn.forceReconnect();
      mqttSubscriptionsDone = false;
    }
    if (commands.consumeReset()) {
      mqttHandler.publishAck("reset", "rebooting", true);
      delay(100);
      ESP.restart();
    }
  } else {
    mqttSubscriptionsDone = false;
  }

  static bool wasOccupied = false;
  bool occupied = sensor.state().occupied;
  if (wasOccupied && !occupied && commands.isTileEnabled()) {
    led.setColor(LedColor::White);
  }
  wasOccupied = occupied;
}
