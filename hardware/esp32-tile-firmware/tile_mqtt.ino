/**
 * Shutter Studio - ESP32 Tile Reference Firmware
 * Hardware is I/O only. All game logic runs on the backend.
 */
#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>

const char* WIFI_SSID = "YOUR_SSID";
const char* WIFI_PASS = "YOUR_PASSWORD";
const char* MQTT_HOST = "192.168.1.100";
const int MQTT_PORT = 1883;
const char* MQTT_USER = "shutter_mqtt";
const char* MQTT_PASS = "your-mqtt-password";
const char* HARDWARE_ID = "tile-001";
const int GRID_ROW = 0;
const int GRID_COL = 0;
const int SENSOR_PIN = 4;

WiFiClient wifiClient;
PubSubClient mqtt(wifiClient);
unsigned long lastHeartbeat = 0;

String topicRegister() { return "shutter/prod/tiles/register"; }
String topicHeartbeat() { return "shutter/prod/tiles/" + String(HARDWARE_ID) + "/heartbeat"; }
String topicTrigger() { return "shutter/prod/tiles/" + String(HARDWARE_ID) + "/trigger"; }
String topicCommand() { return "shutter/prod/tiles/" + String(HARDWARE_ID) + "/command"; }

void connectWiFi() {
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) delay(500);
}

void mqttCallback(char* topic, byte* payload, unsigned int length) {
  StaticJsonDocument<256> doc;
  deserializeJson(doc, payload, length);
  const char* color = doc["color"];
  // Map color to LED driver (RGB or WS2812) — implement per hardware
  if (color) setTileColor(color);
}

void setTileColor(const char* color) {
  // TODO: Drive RGB / addressable LEDs based on server command
}

void registerTile() {
  StaticJsonDocument<256> doc;
  doc["hardwareId"] = HARDWARE_ID;
  doc["row"] = GRID_ROW;
  doc["col"] = GRID_COL;
  doc["protocol"] = "wifi";
  doc["ledType"] = "addressable";
  char buf[256];
  serializeJson(doc, buf);
  mqtt.publish(topicRegister().c_str(), buf);
}

void sendHeartbeat() {
  StaticJsonDocument<128> doc;
  doc["hardwareId"] = HARDWARE_ID;
  doc["timestamp"] = millis();
  char buf[128];
  serializeJson(doc, buf);
  mqtt.publish(topicHeartbeat().c_str(), buf);
}

void sendTrigger() {
  StaticJsonDocument<128> doc;
  doc["hardwareId"] = HARDWARE_ID;
  doc["triggered"] = true;
  doc["timestamp"] = millis();
  char buf[128];
  serializeJson(doc, buf);
  mqtt.publish(topicTrigger().c_str(), buf);
}

void connectMqtt() {
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setCallback(mqttCallback);
  while (!mqtt.connected()) {
    if (mqtt.connect(HARDWARE_ID, MQTT_USER, MQTT_PASS)) {
      mqtt.subscribe(topicCommand().c_str());
      registerTile();
    } else delay(2000);
  }
}

void setup() {
  pinMode(SENSOR_PIN, INPUT_PULLUP);
  connectWiFi();
  connectMqtt();
}

void loop() {
  if (!mqtt.connected()) connectMqtt();
  mqtt.loop();

  if (digitalRead(SENSOR_PIN) == LOW) {
    sendTrigger();
    delay(300); // debounce — server anti-cheat also validates timing
  }

  if (millis() - lastHeartbeat > 5000) {
    sendHeartbeat();
    lastHeartbeat = millis();
  }
}
