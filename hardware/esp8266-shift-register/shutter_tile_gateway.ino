/**
 * Shutter Studio — ESP8266 + 74HC595 Shift Register (from your original firmware)
 * Migrated to MQTT sync protocol while keeping your relay bit patterns.
 *
 * Original: HTTP POST to /api/webhook/ with answer + isRight response
 * New: MQTT gateway sync (recommended) + same shift register logic
 *
 * Libraries: ESP8266WiFi, PubSubClient, ArduinoJson
 */

#include <Arduino.h>
#include <ESP8266WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>

// ============ WiFi (from your file) ============
const char* WIFI_SSID = "Rr";
const char* WIFI_PASS = "Kk.12345";

// ============ MQTT broker = Shutter Studio server on LAN ============
const char* MQTT_HOST = "10.42.0.1";   // Same machine as old serverIP
const int MQTT_PORT = 1883;
const char* GATEWAY_ID = "esp8266-floor-01";
const char* MQTT_ENV = "prod";

// Tile number sent in your original code when sensor pressed
const int TILE_INDEX = 2;
const int GRID_ROWS = 6;
const int GRID_COLS = 6;

// ============ 74HC595 pins (from your file) ============
const int dataPin  = 4;   // D2
const int latchPin = 12;  // D6
const int clockPin = 14;  // D5
const int sensorPin = 5;  // D1 — digitalInput1Pin

// Active Low relay patterns (from your file)
const byte PATTERN_WHITE = 0b11111111;
const byte PATTERN_GREEN = 0b11111010;
const byte PATTERN_RED   = 0b11111001;

int marker = 0;

WiFiClient wifiClient;
PubSubClient mqtt(wifiClient);

String tRegister()  { return "shutter/" + String(MQTT_ENV) + "/gateway/" + GATEWAY_ID + "/register"; }
String tTrigger()   { return "shutter/" + String(MQTT_ENV) + "/gateway/" + GATEWAY_ID + "/trigger"; }
String tCommand()   { return "shutter/" + String(MQTT_ENV) + "/gateway/" + GATEWAY_ID + "/command"; }
String tSyncPush()  { return "shutter/" + String(MQTT_ENV) + "/gateway/" + GATEWAY_ID + "/sync/push"; }
String tStateReport(){ return "shutter/" + String(MQTT_ENV) + "/gateway/" + GATEWAY_ID + "/state/report"; }

void updateShiftRegister(byte data) {
  digitalWrite(latchPin, LOW);
  shiftOut(dataPin, clockPin, MSBFIRST, data);
  digitalWrite(latchPin, HIGH);
}

void setColorByName(const char* color) {
  if (strcmp(color, "green") == 0) {
    updateShiftRegister(PATTERN_GREEN);
    Serial.println("LED: Green ON");
  } else if (strcmp(color, "red") == 0) {
    updateShiftRegister(PATTERN_RED);
    Serial.println("LED: Red ON");
  } else {
    updateShiftRegister(PATTERN_WHITE);
    Serial.println("LED: White (idle)");
  }
}

void publishRegister() {
  StaticJsonDocument<512> doc;
  doc["gatewayId"] = GATEWAY_ID;
  doc["tileCount"] = GRID_ROWS * GRID_COLS;
  doc["gridRows"] = GRID_ROWS;
  doc["gridCols"] = GRID_COLS;
  doc["firmwareVersion"] = "esp8266-74hc595-v2";
  doc["protocol"] = "wifi";

  JsonArray map = doc.createNestedArray("tileMap");
  JsonObject t = map.add<JsonObject>();
  t["tileIndex"] = TILE_INDEX;
  t["row"] = TILE_INDEX / GRID_COLS;
  t["col"] = TILE_INDEX % GRID_COLS;

  char buf[512];
  serializeJson(doc, buf);
  mqtt.publish(tRegister().c_str(), buf, true);
}

void publishTrigger() {
  StaticJsonDocument<256> doc;
  doc["gatewayId"] = GATEWAY_ID;
  doc["tileIndex"] = TILE_INDEX;
  doc["occupied"] = true;
  doc["triggered"] = true;
  doc["timestamp"] = millis();
  char buf[256];
  serializeJson(doc, buf);
  mqtt.publish(tTrigger().c_str(), buf);
}

void mqttCallback(char* topic, byte* payload, unsigned int length) {
  StaticJsonDocument<1024> doc;
  deserializeJson(doc, payload, length);
  String topicStr = String(topic);

  if (topicStr.endsWith("/command")) {
    bool valid = doc["valid"] | false;
    const char* color = doc["color"] | "white";
    Serial.printf("MQTT command: color=%s valid=%d\n", color, valid);
    if (valid) {
      setColorByName(color);
    } else {
      updateShiftRegister(PATTERN_RED);
    }
  } else if (topicStr.endsWith("/sync/push")) {
    JsonArray tiles = doc["tiles"];
    for (JsonObject tile : tiles) {
      if ((tile["tileIndex"] | -1) == TILE_INDEX) {
        bool valid = tile["valid"] | true;
        const char* color = tile["color"] | "white";
        if (valid) setColorByName(color);
        else updateShiftRegister(PATTERN_RED);
        break;
      }
    }
  }
}

void connectMqtt() {
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setCallback(mqttCallback);
  mqtt.setBufferSize(1024);

  while (!mqtt.connected()) {
    String cid = GATEWAY_ID + String(random(0xffff), HEX);
    if (mqtt.connect(cid.c_str())) {
      mqtt.subscribe(tCommand().c_str());
      mqtt.subscribe(tSyncPush().c_str());
      publishRegister();
      updateShiftRegister(PATTERN_WHITE);
      Serial.println("MQTT connected + registered");
    } else {
      delay(2000);
    }
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(dataPin, OUTPUT);
  pinMode(latchPin, OUTPUT);
  pinMode(clockPin, OUTPUT);
  pinMode(sensorPin, INPUT_PULLUP);

  updateShiftRegister(PATTERN_WHITE);

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  Serial.print("Connecting WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    Serial.print('.');
    delay(500);
  }
  Serial.println("\nWiFi OK");

  connectMqtt();
}

void loop() {
  if (!mqtt.connected()) connectMqtt();
  mqtt.loop();

  int answer = 0;

  if (digitalRead(sensorPin) == LOW) {
    delay(100);
    if (digitalRead(sensorPin) == LOW) {
      answer = TILE_INDEX;
    }
  }

  if (answer != 0 && answer != marker) {
    marker = answer;
    Serial.printf("Tile %d pressed — sending trigger\n", answer);
    publishTrigger();
    delay(3000);
  }

  if (digitalRead(sensorPin) == HIGH) {
    updateShiftRegister(PATTERN_WHITE);
    marker = 0;
  }

  delay(50);
}
