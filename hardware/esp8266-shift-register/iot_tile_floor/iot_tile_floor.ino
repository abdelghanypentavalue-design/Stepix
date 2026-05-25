/**
 * Shutter Studio — Floor Tile (your latest IoT code + network gate)
 *
 * Does NOT run game logic until:
 *   1) Connected to WiFi SSID "Rr"
 *   2) MQTT broker reachable on same LAN
 *
 * Topics (match server):
 *   TX  floor/hits           {"tile_id": N}
 *   RX  floor/tile/N/color   white | green | red | blue
 */

#include <Arduino.h>
#include <ESP8266WiFi.h>
#include <PubSubClient.h>
#include "config.h"

// --- Relay patterns (from your IOT Code.txt) ---
#define PAT_WHITE  0b11111000
#define PAT_GREEN  0b11111101
#define PAT_RED    0b11111110
#define PAT_BLUE   0b11111001  // adjust if your hardware differs

enum class DeviceState : uint8_t {
  WaitingWifi,
  WaitingMqtt,
  Active
};

WiFiClient espClient;
PubSubClient mqtt(espClient);

String topicColor;
const char* topicHits = "floor/hits";

DeviceState state = DeviceState::WaitingWifi;
unsigned long lastWifiAttempt = 0;
unsigned long lastMqttAttempt = 0;
unsigned long lastDebounce = 0;
int lastButtonState = HIGH;
int marker = 0;

void logState(const char* msg) {
  Serial.printf("[TILE-%d] %s | WiFi=%s MQTT=%s\n",
                TILE_ID, msg,
                WiFi.status() == WL_CONNECTED ? WiFi.SSID().c_str() : "down",
                mqtt.connected() ? "up" : "down");
}

void updateShiftRegister(byte data) {
  digitalWrite(PIN_SR_LATCH, LOW);
  shiftOut(PIN_SR_DATA, PIN_SR_CLOCK, MSBFIRST, data);
  digitalWrite(PIN_SR_LATCH, HIGH);
}

bool onExpectedNetwork() {
  return WiFi.status() == WL_CONNECTED && WiFi.SSID() == WIFI_SSID;
}

void applyColorMessage(const String& message) {
  if (message == "green") {
    updateShiftRegister(PAT_GREEN);
  } else if (message == "red") {
    updateShiftRegister(PAT_RED);
  } else if (message == "blue") {
    updateShiftRegister(PAT_BLUE);
  } else if (message == "white") {
    updateShiftRegister(PAT_WHITE);
  } else if (message == "flash") {
    updateShiftRegister(PAT_RED);
    delay(70);
    updateShiftRegister(0b11111111);
  }
}

void mqttCallback(char* topic, byte* payload, unsigned int length) {
  if (state != DeviceState::Active) return;

  String message;
  message.reserve(length + 1);
  for (unsigned int i = 0; i < length; i++) {
    message += (char)payload[i];
  }
  message.trim();
  for (size_t i = 0; i < message.length(); i++) {
    if (message[i] >= 'A' && message[i] <= 'Z') message.setCharAt(i, message[i] + 32);
  }

  Serial.printf("[MQTT] color cmd: %s\n", message.c_str());
  applyColorMessage(message);
}

void printMqttError(int rc) {
  Serial.printf("[MQTT] connect FAILED rc=%d -> ", rc);
  switch (rc) {
    case -4: Serial.println(F("timeout (check IP/firewall/port 1883)")); break;
    case -3: Serial.println(F("connection lost")); break;
    case -2: Serial.println(F("broker unreachable (wrong MQTT_HOST or not same LAN)")); break;
    case -1: Serial.println(F("disconnected")); break;
    case 1:  Serial.println(F("bad protocol")); break;
    case 2:  Serial.println(F("client id rejected")); break;
    case 3:  Serial.println(F("server unavailable")); break;
    case 4:  Serial.println(F("bad user/password")); break;
    case 5:  Serial.println(F("not authorized")); break;
    default: Serial.println(F("unknown")); break;
  }
  Serial.printf("[MQTT] broker %s:%d | ESP IP %s | gateway %s\n",
                MQTT_HOST, MQTT_PORT,
                WiFi.localIP().toString().c_str(),
                WiFi.gatewayIP().toString().c_str());
}

bool testBrokerTcp() {
  WiFiClient probe;
  Serial.printf("[TCP] probe %s:%d ...\n", MQTT_HOST, MQTT_PORT);
  bool ok = probe.connect(MQTT_HOST, MQTT_PORT, 5000);
  if (ok) {
    Serial.println(F("[TCP] OK — port 1883 reachable"));
    probe.stop();
    return true;
  }
  Serial.println(F("[TCP] FAILED — see fixes below:"));
  Serial.println(F("  1) ESP + PC must be SAME WiFi (not PC hotspot + ESP on Rr)"));
  Serial.println(F("  2) MQTT_HOST = PC ipconfig IP on that WiFi"));
  Serial.println(F("  3) Windows hotspot often BLOCKS ESP->PC (use router Rr instead)"));
  Serial.println(F("  4) Firewall allow TCP 1883 on server PC"));
  return false;
}

bool connectMqtt() {
  if (!onExpectedNetwork()) return false;
  if (mqtt.connected()) return true;

  if (!testBrokerTcp()) return false;

  Serial.printf("[MQTT] connecting to %s:%d ...\n", MQTT_HOST, MQTT_PORT);
  mqtt.setSocketTimeout(8);

  String clientId = "TileClient-" + String(TILE_ID) + "-" + String(ESP.getChipId(), HEX);
  bool ok = mqtt.connect(clientId.c_str());
  if (ok) {
    mqtt.subscribe(topicColor.c_str());
    logState("MQTT connected — ACTIVE");
    state = DeviceState::Active;
    updateShiftRegister(PAT_WHITE);
    return true;
  }
  printMqttError(mqtt.state());
  return false;
}

void connectWifi() {
  if (onExpectedNetwork()) {
    state = DeviceState::WaitingMqtt;
    return;
  }

  WiFi.disconnect(true);
  WiFi.mode(WIFI_STA);

#if USE_STATIC_IP
  WiFi.config(IPAddress(STATIC_IP), IPAddress(STATIC_GW), IPAddress(STATIC_SN));
#endif

  WiFi.begin(WIFI_SSID, WIFI_PASS);
  state = DeviceState::WaitingWifi;
  logState("Connecting WiFi (Rr)...");
}

void setup() {
  Serial.begin(115200);
  delay(100);
  Serial.println();
  Serial.println(F("=== Shutter Studio Tile ==="));
  Serial.printf("TILE_ID=%d | Required WiFi: %s\n", TILE_ID, WIFI_SSID);
  Serial.printf("MQTT broker: %s:%d\n", MQTT_HOST, MQTT_PORT);

  pinMode(PIN_SR_DATA, OUTPUT);
  pinMode(PIN_SR_LATCH, OUTPUT);
  pinMode(PIN_SR_CLOCK, OUTPUT);
  pinMode(PIN_SENSOR, INPUT_PULLUP);

  topicColor = "floor/tile/" + String(TILE_ID) + "/color";
  updateShiftRegister(PAT_WHITE);

  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setCallback(mqttCallback);
  mqtt.setBufferSize(512);

  connectWifi();
}

void loop() {
  unsigned long now = millis();

  // --- Network gate: no sensor / no game until WiFi + MQTT ready ---
  if (!onExpectedNetwork()) {
    if (state == DeviceState::Active) logState("Lost WiFi — paused");
    state = DeviceState::WaitingWifi;
    if (now - lastWifiAttempt > 5000) {
      lastWifiAttempt = now;
      connectWifi();
    }
    delay(50);
    return;
  }

  if (state == DeviceState::WaitingWifi) {
    state = DeviceState::WaitingMqtt;
    Serial.printf("[WiFi] IP=%s GW=%s RSSI=%d\n",
                  WiFi.localIP().toString().c_str(),
                  WiFi.gatewayIP().toString().c_str(),
                  WiFi.RSSI());
    logState("WiFi OK — waiting MQTT");
  }

  if (!mqtt.connected()) {
    state = DeviceState::WaitingMqtt;
    mqtt.disconnect();
    if (now - lastMqttAttempt > 3000) {
      lastMqttAttempt = now;
      connectMqtt();
    }
    delay(10);
    return;
  }

  if (state != DeviceState::Active) {
    connectMqtt();
    if (state != DeviceState::Active) return;
  }

  mqtt.loop();

  // --- Sensor (only when ACTIVE) ---
  int reading = digitalRead(PIN_SENSOR);

  if (reading != lastButtonState) {
    lastDebounce = now;
  }

  if ((now - lastDebounce) > 50) {
    if (reading == LOW && lastButtonState == HIGH) {
      if (marker != TILE_ID) {
        marker = TILE_ID;
        String jsonPayload = "{\"tile_id\":" + String(TILE_ID) + "}";
        mqtt.publish(topicHits, jsonPayload.c_str());
        Serial.printf("[MQTT] hit -> %s %s\n", topicHits, jsonPayload.c_str());
      }
      lastButtonState = LOW;
    } else if (reading == HIGH && lastButtonState == LOW) {
      lastButtonState = HIGH;
      marker = 0;
      updateShiftRegister(PAT_WHITE);
    }
  }
}
