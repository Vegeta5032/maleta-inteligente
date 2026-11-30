#include <cassert>
#include <cmath>
#include <cstring>
#include <cstdio>
#include "../MandoESP32/WeightState.h"
static void fill(WeightState &w, int32_t raw, uint32_t start) {
  for (uint32_t i = 0; i < 16; ++i) w.sample(raw + (i % 2), start + i * 100);
}
int main() {
  WeightState w;
  assert(!w.calibrated && !w.zeroKnown && !w.fresh(0));
  assert(strcmp(w.status(0), "disconnected") == 0);
  assert(!w.startTare(0));
  assert(strcmp(w.calibrate(1, 0), "sensor_unavailable") == 0);
  fill(w, 10000, 0);
  assert(strcmp(w.status(1500), "uncalibrated") == 0);
  assert(strcmp(w.calibrate(1, 1500), "tare_required") == 0);
  assert(w.startTare(1500));
  assert(strcmp(w.status(1500), "taring") == 0);
  assert(strcmp(w.calibrate(1, 1500), "tare_busy") == 0);
  assert(!w.startTare(1500));
  fill(w, 10000, 1600);
  assert(w.tareRevision == 1 && !w.tareInProgress && w.zeroKnown && !w.calibrated);
  assert(std::fabs(w.zero - 10000.5) < .01);
  assert(strcmp(w.calibrate(0, 3100), "invalid_mass") == 0);
  assert(strcmp(w.calibrate(NAN, 3100), "invalid_mass") == 0);
  assert(strcmp(w.calibrate(INFINITY, 3100), "invalid_mass") == 0);
  assert(strcmp(w.calibrate(1, 3100), "unstable") == 0);
  fill(w, 12000, 3200);
  assert(w.calibrate(2, 4700) == nullptr);
  assert(w.calibrated && std::fabs(w.countsPerKg - 1000) < .01);
  assert(std::fabs(w.kilograms() - 2) < .001);
  assert(strcmp(w.status(4700), "ready") == 0);
  assert(strcmp(w.status(6200), "stale") == 0);
  assert(strcmp(w.calibrate(2, 6200), "sensor_unavailable") == 0);
  w.sample(12000, 6300); assert(!w.fresh(6300)); // refill after stale gap
  fill(w, 12000, 6400); assert(w.fresh(7900));
  w.sample(8388607, 8000); assert(!w.fresh(8000)); // saturation invalidates immediately
  w.sample(-8388608, 8000); assert(!w.fresh(8000));
  w.sample(12000, 8100); assert(w.fresh(8100));
  assert(w.startTare(8100)); w.tick(13100);
  assert(!w.tareInProgress && w.tareRevision == 1);
  assert(strcmp(w.lastError, "tare_timeout") == 0);
  assert(std::fabs(w.zero - 10000.5) < .01); // incomplete tare keeps previous zero
  WeightState negative;
  assert(negative.restore(10000, -2000, true, true));
  fill(negative, 6000, 0);
  assert(std::fabs(negative.kilograms() - 1.99975) < .001);
  assert(negative.calibrate(2, 1500) == nullptr && negative.countsPerKg < 0);
  assert(!negative.restore(NAN, 1, true, true));
  assert(!negative.restore(0, 0, true, true));
  assert(!negative.restore(0, 1, false, true));
  WeightState noisy;
  assert(noisy.restore(10000, 1000, true, true));
  for (uint32_t i = 0; i < 16; ++i) noisy.sample(i % 2 ? 16000 : 12000, i * 100);
  assert(strcmp(noisy.calibrate(2, 1500), "unstable") == 0);
  assert(noisy.countsPerKg == 1000); // failed calibration keeps previous factor
  WeightState wrap;
  assert(wrap.restore(0, 100, true, true));
  for (uint32_t i = 0; i < 16; ++i) wrap.sample(100 + (i % 2), UINT32_MAX - 1000 + i * 100);
  assert(wrap.fresh(500));
  assert(!wrap.fresh(2000));
  puts("WeightState: absence, calibration, signed scale, tare revision/timeout, saturation, staleness, refill and millis rollover OK");
}
