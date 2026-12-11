/* ============================================================
   NIDAAN — ESP32 vitals node
   Posts heart rate, SpO2, skin temperature and BP to the server
   every 2 s:  POST /api/vitals  {"device":"esp32-ward-1", ...}

   Hardware
     ESP32-S3 (or any ESP32 dev board)
     MAX30102  -> I2C  SDA 21, SCL 22   (HR + SpO2)
     MLX90614  -> I2C  SDA 21, SCL 22   (skin temperature)
     Optional:  AD8232 ECG, or a BP cuff module on UART

   Libraries (Arduino Library Manager)
     "SparkFun MAX3010x Pulse and Proximity Sensor Library"
     "Adafruit MLX90614 Library"
     "Adafruit BusIO"

   Set WIFI_SSID / WIFI_PASS / SERVER_HOST below, then flash.
   ============================================================ */

#include <WiFi.h>
#include <HTTPClient.h>
#include <Wire.h>
#include "MAX30105.h"
#include "heartRate.h"
#include <Adafruit_MLX90614.h>

/* ---------------- configuration ---------------- */
const char* WIFI_SSID   = "YOUR_WIFI";
const char* WIFI_PASS   = "YOUR_PASSWORD";
const char* SERVER_HOST = "http://192.168.1.10:8080";   // your NIDAAN host, no trailing slash
const char* DEVICE_ID   = "esp32-ward-1";
const unsigned long POST_INTERVAL_MS = 2000;

/* ---------------- sensors ---------------- */
MAX30105 particleSensor;
Adafruit_MLX90614 mlx = Adafruit_MLX90614();

const byte RATE_SIZE = 8;
byte rates[RATE_SIZE];
byte rateSpot = 0;
long lastBeat = 0;
float beatsPerMinute = 0;
int beatAvg = 0;

float spo2 = 98.0;
float skinTemp = 36.5;

unsigned long lastPost = 0;
unsigned long lastPrint = 0;

void setup() {
  Serial.begin(115200);
  delay(400);
  Serial.println("\nNIDAAN vitals node starting");

  Wire.begin(21, 22);

  if (!particleSensor.begin(Wire, I2C_SPEED_FAST)) {
    Serial.println("MAX30102 not found - check wiring");
  } else {
    particleSensor.setup(60, 4, 2, 100, 411, 4096);   // power, avg, mode, sample rate
    particleSensor.setPulseAmplitudeRed(0x0A);
    particleSensor.setPulseAmplitudeGreen(0);
    Serial.println("MAX30102 ready");
  }

  if (!mlx.begin()) {
    Serial.println("MLX90614 not found - temperature will stay at default");
  } else {
    Serial.println("MLX90614 ready");
  }

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  Serial.print("WiFi");
  unsigned long t0 = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - t0 < 20000) {
    delay(400);
    Serial.print(".");
  }
  Serial.println();
  if (WiFi.status() == WL_CONNECTED) {
    Serial.print("Connected: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println("WiFi failed - will retry in loop");
  }
}

/* crude ratio-of-ratios SpO2; replace with a validated algorithm
   before any real use - this is for a demo only. */
float estimateSpO2() {
  long ir = particleSensor.getIR();
  long red = particleSensor.getRed();
  if (ir < 5000) return spo2;                 // finger not present
  float ratio = (float)red / (float)ir;
  float value = 110.0 - 25.0 * ratio;         // empirical curve
  if (value > 100) value = 100;
  if (value < 70)  value = 70;
  return value;
}

void readPulse() {
  long irValue = particleSensor.getIR();

  if (checkForBeat(irValue)) {
    long delta = millis() - lastBeat;
    lastBeat = millis();
    beatsPerMinute = 60.0 / (delta / 1000.0);
    if (beatsPerMinute > 20 && beatsPerMinute < 255) {
      rates[rateSpot++] = (byte)beatsPerMinute;
      rateSpot %= RATE_SIZE;
      int sum = 0;
      for (byte i = 0; i < RATE_SIZE; i++) sum += rates[i];
      beatAvg = sum / RATE_SIZE;
    }
  }
  spo2 = estimateSpO2();
}

void postVitals() {
  if (WiFi.status() != WL_CONNECTED) return;

  float tempC = mlx.readObjectTempC();
  if (isnan(tempC) || tempC < 20 || tempC > 45) tempC = skinTemp;
  else skinTemp = tempC;

  int hr = beatAvg > 0 ? beatAvg : (int)beatsPerMinute;
  if (hr < 20 || hr > 240) hr = 0;

  /* Blood pressure is not measured by this hardware. Either leave the
     fields out, or feed them from a cuff module. Sent as null here. */
  String payload = "{\"device\":\"" + String(DEVICE_ID) + "\","
                 + "\"hr\":" + String(hr) + ","
                 + "\"spo2\":" + String(spo2, 1) + ","
                 + "\"temp\":" + String(skinTemp, 2) + "}";

  HTTPClient http;
  String url = String(SERVER_HOST) + "/api/vitals";
  http.begin(url);
  http.addHeader("Content-Type", "application/json");
  int code = http.POST(payload);
  if (code > 0) {
    Serial.print("POST ");
    Serial.print(code);
    Serial.print("  ");
    Serial.println(payload);
  } else {
    Serial.print("POST failed: ");
    Serial.println(http.errorToString(code));
  }
  http.end();
}

void loop() {
  readPulse();

  if (millis() - lastPrint > 500) {
    lastPrint = millis();
    Serial.printf("IR=%ld  BPM=%.0f (avg %d)  SpO2=%.1f  T=%.2fC\n",
                  particleSensor.getIR(), beatsPerMinute, beatAvg, spo2, skinTemp);
  }

  if (millis() - lastPost > POST_INTERVAL_MS) {
    lastPost = millis();
    postVitals();
  }

  if (WiFi.status() != WL_CONNECTED) {
    WiFi.reconnect();
    delay(500);
  }
}
