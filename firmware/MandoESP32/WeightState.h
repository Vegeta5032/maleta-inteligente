#pragma once
#include <stdint.h>
#include <stddef.h>
#include <math.h>
#include <string.h>

// Hardware-independent calibration/filtering state. All methods run on loop().
class WeightState {
public:
  static constexpr size_t WINDOW = 16;
  static constexpr uint32_t STALE_MS = 1500;
  static constexpr uint32_t TARE_TIMEOUT_MS = 5000;
  bool zeroKnown = false, calibrated = false, tareInProgress = false;
  bool changed = false;
  uint32_t tareRevision = 0;
  const char *lastError = nullptr;
  double zero = 0, countsPerKg = 0;

  bool restore(double savedZero, double savedFactor, bool savedZeroKnown, bool savedCalibrated) {
    if (!isfinite(savedZero) || fabs(savedZero) > 8388608.0 || !isfinite(savedFactor) ||
        (savedCalibrated && (!savedZeroKnown || fabs(savedFactor) < 1.0))) return false;
    zero = savedZero; countsPerKg = savedFactor;
    zeroKnown = savedZeroKnown; calibrated = savedCalibrated;
    return true;
  }
  void sample(int32_t raw, uint32_t now) {
    // ADC rails indicate saturation or wiring failure, never valid weight.
    if (raw <= -8388608 || raw >= 8388607) { invalidSample = true; lastError = "sensor_saturated"; return; }
    invalidSample = false;
    if (lastError && strcmp(lastError, "sensor_saturated") == 0) lastError = nullptr;
    if (everSeen && uint32_t(now - lastSample) >= STALE_MS) { count = 0; index = 0; }
    readings[index] = raw; index = (index + 1) % WINDOW;
    if (count < WINDOW) ++count;
    lastSample = now; everSeen = true;
    if (tareInProgress) {
      tareSum += raw;
      if (++tareCount == WINDOW) {
        zero = tareSum / double(WINDOW); zeroKnown = true;
        tareInProgress = false; ++tareRevision; changed = true; lastError = nullptr;
      }
    }
  }
  void tick(uint32_t now) {
    if (tareInProgress && uint32_t(now - tareStarted) >= TARE_TIMEOUT_MS) {
      tareInProgress = false; lastError = "tare_timeout";
    }
  }
  bool fresh(uint32_t now) const { return everSeen && !invalidSample && count == WINDOW && uint32_t(now - lastSample) < STALE_MS; }
  bool hasSample() const { return everSeen; }
  uint32_t age(uint32_t now) const { return uint32_t(now - lastSample); }
  double rawMean() const {
    double sum = 0; for (size_t i = 0; i < count; ++i) sum += readings[i];
    return count ? sum / double(count) : 0;
  }
  double spread() const {
    if (!count) return 0;
    int32_t low = readings[0], high = readings[0];
    for (size_t i = 1; i < count; ++i) { if (readings[i] < low) low = readings[i]; if (readings[i] > high) high = readings[i]; }
    return double(high) - low;
  }
  const char *status(uint32_t now) const {
    if (tareInProgress) return "taring";
    if (!everSeen) return "disconnected";
    if (!fresh(now)) return "stale";
    return calibrated ? "ready" : "uncalibrated";
  }
  double kilograms() const { return (rawMean() - zero) / countsPerKg; }
  bool startTare(uint32_t now) {
    tick(now);
    if (!fresh(now) || tareInProgress) return false;
    tareInProgress = true; tareStarted = now; tareCount = 0; tareSum = 0; lastError = nullptr;
    return true;
  }
  // Returns a stable machine-readable error code, or nullptr on success.
  const char *calibrate(double massKg, uint32_t now) {
    tick(now);
    if (!isfinite(massKg) || massKg <= 0.01 || massKg > 200) return "invalid_mass";
    if (tareInProgress) return "tare_busy";
    if (!fresh(now)) return "sensor_unavailable";
    if (!zeroKnown) return "tare_required";
    const double delta = rawMean() - zero;
    if (fabs(delta) < 100.0 || spread() > fmax(100.0, fabs(delta) * 0.03)) return "unstable";
    const double factor = delta / massKg;
    if (!isfinite(factor) || fabs(factor) < 1.0) return "unstable";
    countsPerKg = factor; calibrated = true; changed = true; lastError = nullptr;
    return nullptr;
  }
private:
  int32_t readings[WINDOW] = {};
  size_t index = 0, count = 0;
  bool everSeen = false, invalidSample = false;
  uint32_t lastSample = 0, tareStarted = 0;
  size_t tareCount = 0;
  double tareSum = 0;
};
