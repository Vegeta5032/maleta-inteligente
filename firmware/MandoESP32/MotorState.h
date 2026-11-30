#pragma once
#include <stdint.h>

// Pure state machine, also compiled on the host by tests/motor_state_test.cpp.
class MotorState {
public:
  static constexpr uint32_t WATCHDOG_MS = 700;
  static constexpr uint32_t REVERSE_PAUSE_MS = 300;
  bool leased = false;
  int direction = 0;
  unsigned speed = 0;
  uint32_t lastHeartbeat = 0;
  uint32_t sequence = 0;

  void stop(uint32_t now) {
    if (direction != 0 && speed > 0) {
      lastDirection = direction;
      lastStop = now;
      hasRun = true;
    }
    direction = 0; speed = 0; leased = false;
  }
  void tick(uint32_t now) {
    if (leased && uint32_t(now - lastHeartbeat) >= WATCHDOG_MS) stop(now);
  }
  bool acquire(uint32_t now) {
    tick(now);
    if (leased) return false;
    leased = true; lastHeartbeat = now; sequence = 0;
    return true;
  }
  bool move(uint32_t now, int requestedDirection, unsigned requestedSpeed, uint32_t seq) {
    tick(now);
    if (!leased || seq <= sequence || (requestedDirection != 1 && requestedDirection != -1) || requestedSpeed > 100) return false;
    if (requestedSpeed > 0 && direction != 0 && requestedDirection != direction) return false;
    if (requestedSpeed > 0 && hasRun && requestedDirection != lastDirection && uint32_t(now - lastStop) < REVERSE_PAUSE_MS) return false;
    if (requestedSpeed == 0 && speed > 0) {
      lastDirection = direction; lastStop = now; hasRun = true;
    }
    direction = requestedSpeed ? requestedDirection : 0;
    speed = requestedSpeed; sequence = seq; lastHeartbeat = now;
    return true;
  }
private:
  int lastDirection = 0;
  uint32_t lastStop = 0;
  bool hasRun = false;
};
