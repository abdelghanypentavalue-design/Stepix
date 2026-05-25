# IoT MQTT Failed — Same Result Fix

## Root cause (most common with 2 laptops + hotspot)

**Windows Mobile Hotspot** lets devices get WiFi, but often **blocks** them from opening TCP to the PC running the hotspot (port 1883).

So you see:
- WiFi connected
- MQTT broker failed

`mosquitto_pub` from **localhost** on the PC still works — ESP from hotspot cannot reach the PC.

---

## Solution: use router WiFi **Rr** (not PC hotspot)

| Device | Network |
|--------|---------|
| Server laptop | WiFi **Rr** |
| ESP8266 | WiFi **Rr** |
| Phone (optional) | **Rr** |

Do **not** use PC hotspot for Shutter Studio MQTT.

---

## Steps

### 1) Server laptop — connect to **Rr** (disconnect hotspot)

```powershell
ipconfig
```

Note Wi-Fi IPv4, e.g. `192.168.1.50`.

### 2) Update ESP `config.h`

```cpp
#define WIFI_SSID   "Rr"
#define WIFI_PASS   "Kk.12345"
#define MQTT_HOST   "192.168.1.50"   // your ipconfig IP on Rr
#define USE_STATIC_IP 0
```

Re-flash firmware.

### 3) Serial Monitor

Good:
```
[TCP] OK — port 1883 reachable
MQTT connected — ACTIVE
```

Bad:
```
[TCP] FAILED
```
→ still wrong network or firewall.

### 4) Server

```powershell
docker compose up mosquitto -d
npm run dev
```

### 5) Test from **IoT laptop** on **Rr**

```powershell
Test-NetConnection -ComputerName 192.168.1.50 -Port 1883
```

`TcpTestSucceeded : True` required before ESP can work.

---

## If you must use hotspot

Use a **phone hotspot** or **WiFi router**, not Windows PC hotspot — or a USB WiFi router where all devices join the same LAN.

---

## `.env` on server PC

```env
IOT_MQTT_HOST=192.168.1.50
SKIP_MQTT=false
```

Match your real `ipconfig` IP on **Rr**.
