#include <cassert>
#include <cstdio>
#include "../MandoESP32/MotorState.h"
int main() {
  MotorState m;
  assert(m.direction == 0 && m.speed == 0 && !m.leased);
  assert(!m.move(0, 1, 30, 1));
  assert(m.acquire(0)); assert(!m.acquire(1));
  assert(m.move(10, 1, 35, 1));
  assert(!m.move(20, 1, 35, 1)); // replay
  assert(!m.move(20, -1, 35, 2)); // no live reversal
  assert(!m.move(20, 1, 101, 2));
  m.tick(709); assert(m.speed == 35);
  m.tick(710); assert(m.speed == 0 && !m.leased);
  assert(!m.move(711, 1, 35, 2)); // a delayed packet cannot restart
  assert(m.acquire(720));
  assert(!m.move(720, -1, 35, 1)); // reversal cooldown
  assert(m.move(1010, -1, 40, 1));
  m.stop(1020); assert(m.speed == 0 && m.direction == 0 && !m.leased);
  assert(m.acquire(1400)); assert(m.move(1400, 1, 100, 1));
  assert(m.move(1410, 1, 0, 2)); assert(m.direction == 0);
  assert(!m.move(1420, -1, 50, 3));
  assert(m.move(1720, -1, 50, 3));
  MotorState rollover;
  assert(rollover.acquire(UINT32_MAX - 100));
  assert(rollover.move(UINT32_MAX - 100, 1, 10, 1));
  rollover.tick(598); assert(rollover.leased);
  rollover.tick(599); assert(!rollover.leased && rollover.speed == 0);
  puts("MotorState: arranque, PWM, lease, replay, watchdog, reversa y rollover OK");
}
