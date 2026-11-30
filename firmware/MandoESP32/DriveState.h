#pragma once
#include "MotorState.h"

// Both channels share one lease. Validate on copies, then commit atomically.
class DriveState {
public:
  MotorState left, right;
  bool leased() const { return left.leased && right.leased; }
  void stop(uint32_t now) { left.stop(now); right.stop(now); }
  void tick(uint32_t now) { left.tick(now); right.tick(now); }
  bool acquire(uint32_t now) {
    tick(now);
    if (left.leased || right.leased) return false;
    return left.acquire(now) && right.acquire(now);
  }
  bool move(uint32_t now, int leftDirection, int rightDirection, uint32_t seq) {
    tick(now);
    if (!leased() || leftDirection < -1 || leftDirection > 1 || rightDirection < -1 || rightDirection > 1) return false;
    MotorState nextLeft = left, nextRight = right;
    if (!nextLeft.move(now, leftDirection == 0 ? 1 : leftDirection, leftDirection == 0 ? 0 : 100, seq) ||
        !nextRight.move(now, rightDirection == 0 ? 1 : rightDirection, rightDirection == 0 ? 0 : 100, seq)) return false;
    left = nextLeft; right = nextRight;
    return true;
  }
};
