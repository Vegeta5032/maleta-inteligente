#pragma once
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>
#include <atomic>
#include "BleProtocol.h"

// Callbacks only enqueue commands. Weight/calibration always stay on loop().
// A disconnected connection's queued commands cannot survive its epoch.
namespace BleControl {
constexpr char SERVICE[] = "14d20000-7b6d-4f20-9b52-2e678e491f10";
constexpr char COMMAND[] = "14d20001-7b6d-4f20-9b52-2e678e491f10";
constexpr char REPLY[] = "14d20002-7b6d-4f20-9b52-2e678e491f10";
constexpr char STATUS[] = "14d20003-7b6d-4f20-9b52-2e678e491f10";
constexpr char WEIGHT[] = "14d20004-7b6d-4f20-9b52-2e678e491f10";
struct Queued { uint32_t epoch; uint8_t data[20]; };
QueueHandle_t queue = nullptr;
BLECharacteristic *reply = nullptr, *status = nullptr, *measurement = nullptr;
std::atomic<bool> connected{false}, advertiseAgain{false};
std::atomic<uint32_t> epoch{0};
uint32_t lease = 0, lastPublish = 0;
bool ready = false;

class ServerCallbacks : public BLEServerCallbacks {
  void onConnect(BLEServer *) override {
    xSemaphoreTake(motorMutex, portMAX_DELAY);
    ++epoch; connected = true; lease = 0; drive.stop(millis()); applyOutput();
    xSemaphoreGive(motorMutex);
  }
  void onDisconnect(BLEServer *) override {
    xSemaphoreTake(motorMutex, portMAX_DELAY);
    connected = false; ++epoch; lease = 0; drive.stop(millis()); applyOutput();
    xSemaphoreGive(motorMutex);
    advertiseAgain = true;
  }
};
class CommandCallbacks : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic *characteristic) override {
    const String value = characteristic->getValue();
    if (!connected || value.length() != 20) return;
    Queued item{}; item.epoch = epoch.load(); memcpy(item.data, value.c_str(), 20);
    // No blocking BLE callback and no fabricated ACK if the queue is full.
    xQueueSend(queue, &item, 0);
  }
};

void publish() {
  using namespace MochilaBle;
  uint8_t s[20] = {1, 0x4d, 2, 2, uint8_t(outputsReady)};
  xSemaphoreTake(motorMutex, portMAX_DELAY);
  s[5] = uint8_t(drive.left.direction); s[6] = uint8_t(drive.right.direction);
  xSemaphoreGive(motorMutex);
  s[7] = uint8_t(INVERT_LEFT) | (uint8_t(INVERT_RIGHT) << 1);
  status->setValue(s, sizeof(s));
  const uint32_t now = millis(); const auto &w = weight.state;
  const char *state = w.status(now);
  const uint8_t stateCode = !strcmp(state, "disconnected") ? 0 : !strcmp(state, "stale") ? 1 :
    !strcmp(state, "uncalibrated") ? 2 : !strcmp(state, "taring") ? 3 : 4;
  uint8_t p[20] = {1, stateCode, uint8_t(w.calibrated | (w.zeroKnown << 1) | (w.tareInProgress << 2)),
    errorCode(weight.storageError ? "storage_error" : w.lastError)};
  put32(p + 4, w.tareRevision);
  putFloat(p + 8, stateCode == 4 ? float(w.kilograms()) : NAN);
  putFloat(p + 12, w.fresh(now) ? float(w.rawMean()) : NAN);
  put32(p + 16, w.hasSample() ? w.age(now) : 0xffffffff);
  measurement->setValue(p, sizeof(p));
}

void execute(const Queued &item) {
  using namespace MochilaBle;
  Command c{};
  if (!decode(item.data, sizeof(item.data), c)) return;
  uint8_t result = MochilaBle::OK; uint32_t expectedTare = 0, responseLease = 0;
  xSemaphoreTake(motorMutex, portMAX_DELAY);
  if (!connected || item.epoch != epoch.load()) { xSemaphoreGive(motorMutex); return; }
  drive.tick(millis());
  if (c.op == STOP) { drive.stop(millis()); lease = 0; }
  else if (c.op == ACQUIRE) {
    if (weight.state.tareInProgress) result = TARE_BUSY;
    else if (!drive.acquire(millis())) result = CONTROL_BUSY;
    else { do { lease = esp_random(); } while (!lease); responseLease = lease; }
  } else if (c.op == MOTOR) {
    const bool owner = drive.leased() && c.ticket == lease;
    if (!owner || !drive.move(millis(), c.target == 2 ? 0 : c.direction, c.target == 1 ? 0 : c.direction, c.seq)) {
      if (owner) { drive.stop(millis()); lease = 0; }
      result = INVALID;
    }
  } else if (drive.leased() || drive.left.direction || drive.right.direction) result = CONTROL_BUSY;
  // Holding this mutex ensures a disconnect cannot race a new motor lease.
  applyOutput();
  xSemaphoreGive(motorMutex);
  if (!result && c.op == TARE) {
    if (weight.state.tareInProgress) result = TARE_BUSY;
    else if (!weight.state.startTare(millis())) result = SENSOR;
    else expectedTare = weight.state.tareRevision + 1;
  }
  if (!result && c.op == CALIBRATE) {
    const WeightState before = weight.state;
    result = errorCode(weight.state.calibrate(c.mass, millis()));
    if (!result && !weight.save()) { weight.state = before; result = STORAGE; }
  }
  publish();
  if (!connected || item.epoch != epoch.load()) return;
  uint8_t ack[20] = {1, c.op, uint8_t(c.id), uint8_t(c.id >> 8), result};
  put32(ack + 6, responseLease); put32(ack + 10, expectedTare);
  reply->setValue(ack, sizeof(ack)); reply->notify();
}

bool begin() {
  queue = xQueueCreate(8, sizeof(Queued));
  if (!queue || !BLEDevice::init("Mochila")) return false;
  BLEServer *server = BLEDevice::createServer(); server->setCallbacks(new ServerCallbacks());
  BLEService *service = server->createService(SERVICE);
  auto *command = service->createCharacteristic(COMMAND, BLECharacteristic::PROPERTY_WRITE);
  command->setCallbacks(new CommandCallbacks());
  reply = service->createCharacteristic(REPLY, BLECharacteristic::PROPERTY_NOTIFY);
  reply->addDescriptor(new BLE2902());
  status = service->createCharacteristic(STATUS, BLECharacteristic::PROPERTY_READ);
  measurement = service->createCharacteristic(WEIGHT, BLECharacteristic::PROPERTY_READ);
  publish(); service->start();
  auto *adv = BLEDevice::getAdvertising(); adv->addServiceUUID(SERVICE);
  adv->setScanResponse(true); adv->setMinPreferred(0x06); adv->setMaxPreferred(0x12);
  BLEDevice::startAdvertising(); ready = true; return true;
}
void poll() {
  if (!ready) return;
  if (advertiseAgain.exchange(false) && !connected) BLEDevice::startAdvertising();
  Queued item{};
  for (int i = 0; i < 4 && xQueueReceive(queue, &item, 0) == pdTRUE; ++i) execute(item);
  if (uint32_t(millis() - lastPublish) >= 250) { lastPublish = millis(); publish(); }
}
}
