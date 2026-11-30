#pragma once
#include <Arduino.h>
#include <Preferences.h>
#include "WeightState.h"

// Bounded HX711 channel-A / gain-128 reader. Never waits for a conversion.
// Protocol reference: HX711 data sheet; timing/protection approach also used
// by bogde/HX711. 24 data clocks + 1 gain-selection clock, SCK idle LOW.
class WeightSensor {
public:
  WeightState state;
  bool storageError = false;
  void begin(uint8_t dout, uint8_t clock) {
    dataPin = dout; clockPin = clock;
    digitalWrite(clockPin, LOW); pinMode(clockPin, OUTPUT);
    pinMode(dataPin, INPUT_PULLUP); // missing HX711 remains not-ready
    started = true;
    storageReady = preferences.begin("mochila-weight", false);
    Saved saved{};
    if (storageReady && preferences.getBytesLength("settings") == sizeof(saved) &&
        preferences.getBytes("settings", &saved, sizeof(saved)) == sizeof(saved) && saved.version == 1) {
      state.restore(saved.zero, saved.factor, saved.flags & 1, saved.flags & 2);
    }
  }
  void poll(uint32_t now) {
    if (!started) return;
    state.tick(now);
    if (digitalRead(dataPin) == LOW) {
      int32_t raw = 0;
      if (readReady(raw)) {
        if (settlingReads) --settlingReads;
        else {
          if (havePrevious && raw == previousRaw) { if (identicalCount < 33) ++identicalCount; }
          else { identicalCount = 0; previousRaw = raw; havePrevious = true; }
          // Repeating a cached/stuck ADC word must not keep telemetry fresh.
          // Genuine identical samples for this long are also conservatively stale.
          if (identicalCount < 32) state.sample(raw, now);
        }
      }
    }
    if (state.changed && !state.tareInProgress) save();
  }
  bool save() {
    Saved saved{}; saved.version = 1; saved.zero = state.zero; saved.factor = state.countsPerKg;
    saved.flags = (state.zeroKnown ? 1 : 0) | (state.calibrated ? 2 : 0);
    const bool okay = storageReady && preferences.putBytes("settings", &saved, sizeof(saved)) == sizeof(saved);
    state.changed = false; storageError = !okay;
    return okay;
  }
private:
  struct Saved { uint32_t version; double zero, factor; uint8_t flags; };
  Preferences preferences;
  bool storageReady = false, started = false;
  uint8_t dataPin = 0, clockPin = 0, settlingReads = 4;
  bool havePrevious = false;
  int32_t previousRaw = 0;
  uint8_t identicalCount = 0;
  portMUX_TYPE readMux = portMUX_INITIALIZER_UNLOCKED;
  bool readReady(int32_t &out) {
    uint32_t bits = 0;
    bool okay;
    portENTER_CRITICAL(&readMux);
    // Do not call wait_ready/read_average: no path may spin waiting for data.
    if (digitalRead(dataPin) != LOW) { portEXIT_CRITICAL(&readMux); return false; }
    for (int bit = 0; bit < 24; ++bit) {
      digitalWrite(clockPin, HIGH); delayMicroseconds(1);
      bits = (bits << 1) | (digitalRead(dataPin) ? 1 : 0);
      digitalWrite(clockPin, LOW); delayMicroseconds(1);
    }
    digitalWrite(clockPin, HIGH); delayMicroseconds(1);
    digitalWrite(clockPin, LOW); delayMicroseconds(1);
    // After clock 25 DOUT must be HIGH while the next conversion runs.
    // A stuck-low/shorted wire must not produce a fake stream of zero samples.
    okay = digitalRead(dataPin) == HIGH;
    portEXIT_CRITICAL(&readMux);
    if (!okay) return false;
    out = (bits & 0x800000) ? int32_t(bits | 0xff000000) : int32_t(bits);
    return true;
  }
};
