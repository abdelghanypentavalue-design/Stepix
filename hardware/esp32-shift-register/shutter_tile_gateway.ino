/**
 * Shutter Studio — ESP32 Gateway (Shift Register LED + Pressure Sensors)
 *
 * Architecture:
 *   ESP32 → Shift Register IC → Tile LEDs
 *   ESP32 → MQTT (local network) → Shutter Studio Server
 *
 * Protocol: see docs/HARDWARE_SYNC_PROTOCOL.md
 *
 * Required libraries: WiFi, PubSubClient, ArduinoJson
 */

#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>

// ============ CONFIG — edit for your venue ============
const char* WIFI_SSID = "YOUR_WIFI";
const char* WIFI_PASS = "YOUR_PASSWORD";
const char* MQTT_HOST = "192.168.1.100";  // Server PC IP on LAN
const int MQTT_PORT = 1883;
const char* MQTT_USER = "";
const char* MQTT_PASS = "";
const char* GATEWAY_ID = "esp-floor-01";
const char* MQTT_ENV = "prod";

const int TILE_COUNT = 36;
const int GRID_ROWS = 6;
const int GRID_COLS = 6;

// Shift register pins (match your PCB)
const int SR_DATA_PIN = 23;
const int SR_CLOCK_PIN = 18;
const int SR_LATCH_PIN = 5;

// Sensor pins — one per tile or multiplexed (implement readSensor)
const int SENSOR_PINS[TILE_COUNT] = { /* fill per hardware */ };

// ============ MQTT topics ============
String topicRegister() { return String("shutter/") + MQTT_ENV + "/gateway/" + GATEWAY_ID + "/register"; }
String topicTrigger() { return String("shutter/") + MQTT_ENV + "/gateway/" + GATEWAY_ID + "/trigger"; }
String topicStateReport() { return String("shutter/") + MQTT_ENV + "/gateway/" + GATEWAY_ID + "/state/report"; }
String topicCommand() { return String("shutter/") + MQTT_ENV + "/gateway/" + GATEWAY_ID + "/command"; }
String topicSyncPush() { return String("shutter/") + MQTT_ENV + "/gateway/" + GATEWAY_ID + "/sync/push"; }
String topicRegisterAck() { return String("shutter/") + MQTT_ENV + "/gateway/" + GATEWAY_ID + "/register/ack"; }

WiFiClient wifiClient;
PubSubClient mqtt(wifiClient);

enum TileColor { COLOR_WHITE, COLOR_GREEN, COLOR_RED, COLOR_BLUE };
TileColor tileColors[TILE_COUNT];
bool tileOccupied[TILE_COUNT];
bool lastOccupied[TILE_COUNT];

unsigned long lastReportMs = 0;
const unsigned long REPORT_INTERVAL_MS = 2000;

// ============ Shift register / LED ============
void setTileColor(int tileIndex, TileColor color) {
  if (tileIndex < 0 || tileIndex >= TILE_COUNT) return;
  tileColors[tileIndex] = color;
  // TODO: Map color to shift-register bits for your LED wiring
  // updateShiftRegisterOutputs();
}

TileColor parseColor(const char* s) {
  if (strcmp(s, "green") == 0) return COLOR_GREEN;
  if (strcmp(s, "red") == 0) return COLOR_RED;
  if (strcmp(s, "blue") == 0) return COLOR_BLUE;
  return COLOR_WHITE;
}

const char* colorName(TileColor c) {
  switch (c) {
    case COLOR_GREEN: return "green";
    case COLOR_RED: return "red";
    case COLOR_BLUE: return "blue";
    default: return "white";
  }
}

bool readSensor(int tileIndex) {
  if (tileIndex < 0 || tileIndex >= TILE_COUNT) return false;
  // return digitalRead(SENSOR_PINS[tileIndex]) == LOW;
  return false;
}

// ============ MQTT ============
void publishRegister() {
  StaticJsonDocument<1024> doc;
  doc["gatewayId"] = GATEWAY_ID;
  doc["tileCount"] = TILE_COUNT;
  doc["gridRows"] = GRID_ROWS;
  doc["gridCols"] = GRID_COLS;
  doc["protocol"] = "wifi";
  doc["ledType"] = "rgb";
  doc["firmwareVersion"] = "2.0.0-sync";

  JsonArray map = doc.createNestedArray("tileMap");
  for (int i = 0; i < TILE_COUNT; i++) {
    JsonObject t = map.add<JsonObject>();
    t["tileIndex"] = i;
    t["row"] = i / GRID_COLS;
    t["col"] = i % GRID_COLS;
  }

  char buf[1024];
  serializeJson(doc, buf);
  mqtt.publish(topicRegister().c_str(), buf, true);
}

void publishTrigger(int tileIndex, bool occupied) {
  StaticJsonDocument<256> doc;
  doc["gatewayId"] = GATEWAY_ID;
  doc["tileIndex"] = tileIndex;
  doc["occupied"] = occupied;
  doc["triggered"] = occupied;
  doc["timestamp"] = millis();
  char buf[256];
  serializeJson(doc, buf);
  mqtt.publish(topicTrigger().c_str(), buf);
}

void publishStateReport(int tileIndex) {
  StaticJsonDocument<256> doc;
  doc["gatewayId"] = GATEWAY_ID;
  doc["tileIndex"] = tileIndex;
  doc["occupied"] = tileOccupied[tileIndex];
  doc["currentColor"] = colorName(tileColors[tileIndex]);
  doc["timestamp"] = millis();
  char buf[256];
  serializeJson(doc, buf);
  mqtt.publish(topicStateReport().c_str(), buf);
}

void handleCommand(JsonDocument& doc) {
  int tileIndex = doc["tileIndex"] | -1;
  const char* colorStr = doc["color"] | "white";
  bool valid = doc["valid"] | false;

  if (tileIndex < 0 || tileIndex >= TILE_COUNT) return;

  if (valid) {
    setTileColor(tileIndex, parseColor(colorStr));
  } else {
    setTileColor(tileIndex, COLOR_RED);
  }
}

void handleSyncPush(JsonDocument& doc) {
  JsonArray tiles = doc["tiles"];
  for (JsonObject t : tiles) {
    int idx = t["tileIndex"] | -1;
    const char* colorStr = t["color"] | "white";
    bool valid = t["valid"] | true;
    if (idx >= 0 && idx < TILE_COUNT) {
      setTileColor(idx, valid ? parseColor(colorStr) : COLOR_RED);
    }
  }
}

void mqttCallback(char* topic, byte* payload, unsigned int length) {
  StaticJsonDocument<2048> doc;
  deserializeJson(doc, payload, length);
  String t = String(topic);

  if (t.endsWith("/command")) {
    handleCommand(doc);
  } else if (t.endsWith("/sync/push")) {
    handleSyncPush(doc);
  } else if (t.endsWith("/register/ack")) {
    Serial.println("[MQTT] Registered with server");
  }
}

void connectMqtt() {
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setCallback(mqttCallback);
  mqtt.setBufferSize(2048);

  while (!mqtt.connected()) {
    String clientId = String(GATEWAY_ID) + "-" + String(random(0xffff), HEX);
    if (mqtt.connect(clientId.c_str(), MQTT_USER, MQTT_PASS)) {
      mqtt.subscribe(topicCommand().c_str());
      mqtt.subscribe(topicSyncPush().c_str());
      mqtt.subscribe(topicRegisterAck().c_str());
      publishRegister();
      for (int i = 0; i < TILE_COUNT; i++) {
        setTileColor(i, COLOR_WHITE);
      }
    } else {
      delay(2000);
    }
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(SR_LATCH_PIN, OUTPUT);
  pinMode(SR_CLOCK_PIN, OUTPUT);
  pinMode(SR_DATA_PIN, OUTPUT);

  for (int i = 0; i < TILE_COUNT; i++) {
    tileColors[i] = COLOR_WHITE;
    tileOccupied[i] = false;
    lastOccupied[i] = false;
  }

  WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) delay(300);

  connectMqtt();
}

void loop() {
  if (!mqtt.connected()) connectMqtt();
  mqtt.loop();

  for (int i = 0; i < TILE_COUNT; i++) {
    tileOccupied[i] = readSensor(i);
    if (tileOccupied[i] != lastOccupied[i]) {
      lastOccupied[i] = tileOccupied[i];
      publishTrigger(i, tileOccupied[i]);
      publishStateReport(i);
    }
  }

  if (millis() - lastReportMs > REPORT_INTERVAL_MS) {
    lastReportMs = millis();
    for (int i = 0; i < TILE_COUNT; i++) {
      publishStateReport(i);
    }
  }
}
