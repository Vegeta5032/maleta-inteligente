#pragma once
#include <stdint.h>
#include <stddef.h>
#include <string.h>
#include <math.h>

namespace MochilaBle {
constexpr size_t SIZE = 20;
enum Op : uint8_t { ACQUIRE = 1, MOTOR = 2, STOP = 3, TARE = 4, CALIBRATE = 5 };
enum Error : uint8_t { OK = 0, CONTROL_BUSY = 1, INVALID = 2, SENSOR = 3, TARE_REQUIRED = 4,
  UNSTABLE = 5, TARE_BUSY = 6, INVALID_MASS = 7, STORAGE = 8, TARE_TIMEOUT = 9, SATURATED = 10 };
inline uint32_t get32(const uint8_t *p) { return uint32_t(p[0]) | uint32_t(p[1]) << 8 | uint32_t(p[2]) << 16 | uint32_t(p[3]) << 24; }
inline void put32(uint8_t *p, uint32_t v) { for (int i = 0; i < 4; ++i) p[i] = uint8_t(v >> (i * 8)); }
inline float getFloat(const uint8_t *p) { uint32_t n = get32(p); float f; memcpy(&f, &n, 4); return f; }
inline void putFloat(uint8_t *p, float f) { uint32_t n; memcpy(&n, &f, 4); put32(p, n); }
struct Command {
  uint8_t op = 0, target = 0;
  uint16_t id = 0;
  uint32_t ticket = 0, seq = 0;
  int8_t direction = 0;
  float mass = 0;
};
inline bool decode(const uint8_t *p, size_t n, Command &c) {
  if (n != SIZE || p[0] != 1 || p[1] < ACQUIRE || p[1] > CALIBRATE || p[18] || p[19]) return false;
  c.op = p[1]; c.id = uint16_t(p[2]) | uint16_t(p[3]) << 8;
  c.ticket = get32(p + 4); c.seq = get32(p + 8); c.target = p[12]; c.direction = int8_t(p[13]); c.mass = getFloat(p + 14);
  if (!c.id) return false;
  if (c.op == MOTOR && (!c.ticket || !c.seq || c.seq > 0x7fffffff || c.target > 2 || (c.direction != 1 && c.direction != -1))) return false;
  return true;
}
inline uint8_t errorCode(const char *e) {
  if (!e) return OK;
  if (!strcmp(e, "sensor_unavailable")) return SENSOR;
  if (!strcmp(e, "tare_required")) return TARE_REQUIRED;
  if (!strcmp(e, "unstable")) return UNSTABLE;
  if (!strcmp(e, "tare_busy")) return TARE_BUSY;
  if (!strcmp(e, "invalid_mass")) return INVALID_MASS;
  if (!strcmp(e, "storage_error")) return STORAGE;
  if (!strcmp(e, "tare_timeout")) return TARE_TIMEOUT;
  if (!strcmp(e, "sensor_saturated")) return SATURATED;
  return INVALID;
}
}
