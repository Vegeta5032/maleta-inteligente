/* Mando ESP32 v2 — Seeed XIAO ESP32-C6, two motors through L298N.
   ENA and ENB jumpers installed: fixed power, no PWM on enable pins.
   Left IN1=D3, IN2=D2. Right IN3=D9, IN4=D10. Common ground.
   Do not connect motor power to the ESP32. See TU_HARDWARE.md.
*/
#include <Arduino.h>
#define MOCHILA_USE_WIFI 0 // 0: Bluetooth BLE (iPhone/Android). 1: legacy Wi-Fi web.
#if MOCHILA_USE_WIFI
#include <WiFi.h>
#include <WebServer.h>
#include "web_assets.h"
#endif
#include <esp_system.h>
#include "DriveState.h"
#include "WeightSensor.h"

#if !defined(ARDUINO_XIAO_ESP32C6)
#error "Selecciona XIAO_ESP32C6. Esta version usa el cableado confirmado por el usuario."
#endif
constexpr int PIN_IN1 = D3; // GPIO21 -> motor izquierdo
constexpr int PIN_IN2 = D2; // GPIO2 -> L298N IN2
constexpr int PIN_IN3 = D9; // GPIO20 -> motor derecho
constexpr int PIN_IN4 = D10; // GPIO18 -> L298N IN4
constexpr int PIN_HX711_DT = D4; // GPIO22, HX711 DOUT, 3.3 V logic
constexpr int PIN_HX711_SCK = D5; // GPIO23, HX711 PD_SCK
// Change only after a physical test if a motor's forward direction is reversed.
constexpr bool INVERT_LEFT = false;
constexpr bool INVERT_RIGHT = true;
#if MOCHILA_USE_WIFI
constexpr char WIFI_SSID[] = "Mando-ESP32";
constexpr char WIFI_PASSWORD[] = "MotorESP32!"; // Change before using outside a bench.
WebServer server(80);
#endif
DriveState drive;
WeightSensor weight;
SemaphoreHandle_t motorMutex;
String ticket;
bool outputsReady = false;

void writeChannel(int in1, int in2, int direction, int &previous) {
  if (direction == previous) return;
  digitalWrite(in1, LOW); digitalWrite(in2, LOW);
  if (direction > 0) digitalWrite(in1, HIGH);
  if (direction < 0) digitalWrite(in2, HIGH);
  previous = direction;
}

// Called only while holding motorMutex (except startup before tasks start).
void applyOutput() {
  static int previousLeft = 0, previousRight = 0;
  writeChannel(PIN_IN1, PIN_IN2, drive.left.direction * (INVERT_LEFT ? -1 : 1), previousLeft);
  writeChannel(PIN_IN3, PIN_IN4, drive.right.direction * (INVERT_RIGHT ? -1 : 1), previousRight);
}

void watchdogTask(void *) {
  for (;;) {
    xSemaphoreTake(motorMutex, portMAX_DELAY);
    drive.tick(millis());
    applyOutput();
    xSemaphoreGive(motorMutex);
    vTaskDelay(pdMS_TO_TICKS(10));
  }
}

#if MOCHILA_USE_WIFI
void json(int code, const String &body) {
  server.sendHeader("Cache-Control", "no-store");
  // Browser UI is same-origin. Native app uses CapacitorHttp; no wildcard CORS.
  server.send(code, "application/json", body);
}
#endif

String weightJson() {
  const uint32_t now = millis();
  const WeightState &s = weight.state;
  const bool ready = s.calibrated && s.fresh(now) && !s.tareInProgress;
  const char *error = weight.storageError ? "storage_error" : s.lastError;
  String body = String("{\"status\":\"") + s.status(now) + "\",\"weightKg\":";
  body += ready ? String(s.kilograms(), 3) : String("null");
  body += String(",\"calibrated\":") + (s.calibrated ? "true" : "false");
  body += ",\"rawCounts\":";
  body += s.fresh(now) ? String(s.rawMean(), 1) : String("null");
  body += String(",\"tareReady\":") + (s.zeroKnown ? "true" : "false");
  body += String(",\"tareInProgress\":") + (s.tareInProgress ? "true" : "false");
  body += String(",\"tareRevision\":") + s.tareRevision;
  body += ",\"sampleAgeMs\":";
  body += s.hasSample() ? String(s.age(now)) : String("null");
  body += ",\"lastError\":";
  body += error ? String("\"") + error + "\"" : String("null");
  return body + "}";
}

#if !MOCHILA_USE_WIFI
#include "BleControl.h"
#else
bool weightOperationAllowed() {
  xSemaphoreTake(motorMutex, portMAX_DELAY);
  drive.tick(millis()); applyOutput();
  const bool stopped = !drive.leased() && drive.left.direction == 0 && drive.right.direction == 0;
  xSemaphoreGive(motorMutex);
  if (!stopped) json(409, "{\"code\":\"motors_running\",\"error\":\"Deten los motores antes de ajustar el peso.\"}");
  return stopped;
}

bool unsignedArg(const char *name, uint32_t &out, uint32_t maximum) {
  if (!server.hasArg(name)) return false;
  const String value = server.arg(name);
  if (value.length() == 0 || value.length() > 10) return false;
  uint64_t parsed = 0;
  for (size_t i = 0; i < value.length(); ++i) {
    if (value[i] < '0' || value[i] > '9') return false;
    parsed = parsed * 10 + uint8_t(value[i] - '0');
    if (parsed > maximum) return false;
  }
  out = uint32_t(parsed);
  return true;
}

void serveAsset(const char *mime, const uint8_t *bytes, size_t count) {
  server.sendHeader("Content-Encoding", "gzip");
  server.sendHeader("Cache-Control", "no-store");
  server.sendHeader("X-Content-Type-Options", "nosniff");
  server.send_P(200, mime, reinterpret_cast<const char *>(bytes), count);
}
#endif

void setup() {
  Serial.begin(115200);
  for (const int pin : {PIN_IN1, PIN_IN2, PIN_IN3, PIN_IN4}) {
    digitalWrite(pin, LOW); pinMode(pin, OUTPUT);
  }
  applyOutput();
  motorMutex = xSemaphoreCreateMutex();
  if (!motorMutex || xTaskCreate(watchdogTask, "motor_watchdog", 3072, nullptr, 3, nullptr) != pdPASS) {
    Serial.println("ERROR watchdog. Entradas de ambos motores en LOW."); return;
  }
  outputsReady = true;
  weight.begin(PIN_HX711_DT, PIN_HX711_SCK);
#if defined(ARDUINO_XIAO_ESP32C6)
  // Seeed RF switch: GPIO3 LOW powers the switch, GPIO14 LOW selects
  // the onboard antenna. GPIO14 is NOT available as a motor pin here.
  pinMode(WIFI_ENABLE, OUTPUT); digitalWrite(WIFI_ENABLE, LOW);
  pinMode(WIFI_ANT_CONFIG, OUTPUT); digitalWrite(WIFI_ANT_CONFIG, LOW);
#endif
#if MOCHILA_USE_WIFI
  WiFi.mode(WIFI_AP);
  WiFi.softAPConfig(IPAddress(192,168,4,1), IPAddress(192,168,4,1), IPAddress(255,255,255,0));
  if (!WiFi.softAP(WIFI_SSID, WIFI_PASSWORD, 1, false, 1)) {
    Serial.println("ERROR Wi-Fi. Reinicia la placa."); return;
  }
  server.on("/", HTTP_GET, [] { serveAsset("text/html; charset=utf-8", INDEX_GZ, sizeof(INDEX_GZ)); });
  server.on("/style.css", HTTP_GET, [] { serveAsset("text/css", STYLE_GZ, sizeof(STYLE_GZ)); });
  server.on("/app.js", HTTP_GET, [] { serveAsset("text/javascript", APP_GZ, sizeof(APP_GZ)); });
  server.on("/api/status", HTTP_GET, [] {
    xSemaphoreTake(motorMutex, portMAX_DELAY);
    const String body = String("{\"device\":\"MandoESP32\",\"protocol\":2,\"ready\":true,\"motors\":2,\"pwm\":false,\"weightSensor\":true,\"leftDirection\":") + drive.left.direction + ",\"rightDirection\":" + drive.right.direction + "}";
    xSemaphoreGive(motorMutex);
    json(200, body);
  });
  server.on("/api/acquire", HTTP_POST, [] {
    if (weight.state.tareInProgress) {
      json(409, "{\"code\":\"tare_busy\",\"error\":\"Espera a que termine la puesta a cero.\"}"); return;
    }
    xSemaphoreTake(motorMutex, portMAX_DELAY);
    const bool acquired = drive.acquire(millis());
    applyOutput();
    String body;
    if (acquired) {
      char buffer[33];
      snprintf(buffer, sizeof(buffer), "%08lx%08lx%08lx%08lx", (unsigned long)esp_random(), (unsigned long)esp_random(), (unsigned long)esp_random(), (unsigned long)esp_random());
      ticket = buffer;
      body = "{\"ticket\":\"" + ticket + "\",\"watchdogMs\":700}";
    }
    xSemaphoreGive(motorMutex);
    json(acquired ? 200 : 409, acquired ? body : "{\"error\":\"Mando ocupado. Suelta y vuelve a intentar.\"}");
  });
  server.on("/api/motor", HTTP_POST, [] {
    uint32_t seq = 0;
    const String direction = server.arg("direction");
    const String target = server.arg("target");
    const bool valid = unsignedArg("seq", seq, 0x7fffffff) && seq > 0 && (direction == "1" || direction == "-1") && (target == "both" || target == "left" || target == "right");
    const int requested = direction == "1" ? 1 : -1;
    const int leftDirection = target == "right" ? 0 : requested;
    const int rightDirection = target == "left" ? 0 : requested;
    xSemaphoreTake(motorMutex, portMAX_DELAY);
    drive.tick(millis());
    const bool ownLease = drive.leased() && server.arg("ticket") == ticket;
    const bool accepted = valid && ownLease && drive.move(millis(), leftDirection, rightDirection, seq);
    // Invalid commands from the lease owner revoke the lease. A timed-out lease
    // can never be restarted by delayed requests; a new press must acquire it.
    if (!accepted && ownLease) drive.stop(millis());
    applyOutput();
    xSemaphoreGive(motorMutex);
    json(accepted ? 200 : 409, accepted ? "{\"ok\":true}" : "{\"error\":\"Orden rechazada. Suelta, espera medio segundo y vuelve a conectar.\"}");
  });
  server.on("/api/stop", HTTP_POST, [] {
    xSemaphoreTake(motorMutex, portMAX_DELAY);
    drive.stop(millis()); applyOutput(); ticket = "";
    xSemaphoreGive(motorMutex);
    json(200, "{\"ok\":true}");
  });
  server.on("/api/weight", HTTP_GET, [] { json(200, weightJson()); });
  server.on("/api/weight/tare", HTTP_POST, [] {
    if (!weightOperationAllowed()) return;
    if (weight.state.tareInProgress) {
      json(409, "{\"code\":\"tare_busy\",\"error\":\"La puesta a cero sigue en curso.\"}"); return;
    }
    if (!weight.state.startTare(millis())) {
      json(503, "{\"code\":\"sensor_unavailable\",\"error\":\"No hay suficientes lecturas recientes del HX711.\"}"); return;
    }
    json(202, String("{\"status\":\"taring\",\"tareInProgress\":true,\"tareRevision\":") + weight.state.tareRevision +
         ",\"expectedTareRevision\":" + (weight.state.tareRevision + 1) + "}");
  });
  server.on("/api/weight/calibrate", HTTP_POST, [] {
    if (!weightOperationAllowed()) return;
    const String text = server.arg("massKg");
    char *end = nullptr;
    const double mass = strtod(text.c_str(), &end);
    if (!text.length() || end == text.c_str() || *end != '\0' || !isfinite(mass)) {
      json(400, "{\"code\":\"invalid_mass\",\"error\":\"Introduce una masa conocida valida en kg.\"}"); return;
    }
    const WeightState before = weight.state;
    const char *error = weight.state.calibrate(mass, millis());
    if (error) {
      int code = strcmp(error, "invalid_mass") == 0 ? 400 : strcmp(error, "sensor_unavailable") == 0 ? 503 : 409;
      String message = strcmp(error, "tare_required") == 0 ? "Primero vacia la mochila y pon el peso a cero." :
        strcmp(error, "invalid_mass") == 0 ? "La masa debe ser mayor que 0.01 kg y no superar 200 kg." :
        strcmp(error, "tare_busy") == 0 ? "Espera a que termine la puesta a cero." :
        strcmp(error, "sensor_unavailable") == 0 ? "El HX711 no entrega lecturas recientes." :
        "Coloca una masa conocida, espera a que se estabilice y vuelve a intentar.";
      json(code, String("{\"code\":\"") + error + "\",\"error\":\"" + message + "\"}"); return;
    }
    if (!weight.save()) {
      weight.state = before;
      json(500, "{\"code\":\"storage_error\",\"error\":\"No se pudo guardar la calibracion.\"}"); return;
    }
    json(200, weightJson());
  });
  server.onNotFound([] { json(404, "{\"error\":\"Ruta no disponible\"}"); });
  server.begin();
  Serial.print("Mando listo: red Mando-ESP32, http://"); Serial.println(WiFi.softAPIP());
#else
  if (!BleControl::begin()) { outputsReady = false; Serial.println("ERROR Bluetooth. Motores detenidos."); return; }
  Serial.println("Mochila lista por Bluetooth BLE. Abre la app y pulsa Conectar.");
#endif
  Serial.println("Dos motores detenidos. ENA/ENB con puente, potencia fija. Envia ? para estado.");
}

void loop() {
  weight.poll(millis());
#if MOCHILA_USE_WIFI
  if (outputsReady && motorMutex) server.handleClient();
#else
  if (outputsReady && motorMutex) BleControl::poll();
#endif
  // Read-only USB diagnostic. No motor command is accepted over Serial.
  if (Serial.available() && Serial.read() == '?') {
    int leftDirection = 0, rightDirection = 0;
    if (motorMutex) {
      xSemaphoreTake(motorMutex, portMAX_DELAY);
      leftDirection = drive.left.direction; rightDirection = drive.right.direction;
      xSemaphoreGive(motorMutex);
    }
    Serial.print("MandoESP32 board=");
#if defined(ARDUINO_XIAO_ESP32C6)
    Serial.print("XIAO_ESP32C6");
#else
    Serial.print("ESP32_DEV");
#endif
#if MOCHILA_USE_WIFI
    Serial.print(" transport=wifi ip="); Serial.print(WiFi.softAPIP());
#else
    Serial.printf(" transport=ble name=Mochila bleReady=%d bleConnected=%d", BleControl::ready, BleControl::connected.load());
#endif
    Serial.printf(" protocol=2 ready=%d left=%d right=%d pwm=0 invertLeft=%d invertRight=%d\n", outputsReady, leftDirection, rightDirection, INVERT_LEFT, INVERT_RIGHT);
    Serial.print("HX711 "); Serial.println(weightJson());
    if (digitalRead(PIN_HX711_DT) == HIGH && digitalRead(PIN_HX711_SCK) == LOW) {
      // A weak pull-down distinguishes an undriven data line from a strong HIGH.
      // Leave the clock untouched and restore normal input bias before polling.
      pinMode(PIN_HX711_DT, INPUT_PULLDOWN);
      delayMicroseconds(200);
      const int withPullDown = digitalRead(PIN_HX711_DT);
      pinMode(PIN_HX711_DT, INPUT_PULLUP);
      delayMicroseconds(200);
      const int withPullUp = digitalRead(PIN_HX711_DT);
      Serial.printf("HX711 DT bias check: pullDown=%d pullUp=%d\n", withPullDown, withPullUp);
    }
    Serial.printf("HX711 pins DT=D4/GPIO22 level=%d SCK=D5/GPIO23 level=%d\n", digitalRead(PIN_HX711_DT), digitalRead(PIN_HX711_SCK));
  }
  delay(2);
}
