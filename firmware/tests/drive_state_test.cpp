#include <cassert>
#include <cstdio>
#include "../MandoESP32/DriveState.h"
int main() {
  DriveState d;
  assert(!d.move(0, 1, 1, 1));
  assert(d.acquire(0)); assert(!d.acquire(1));
  assert(d.move(10, 1, 1, 1));
  assert(d.left.direction == 1 && d.right.direction == 1);
  assert(!d.move(20, 1, 1, 1));
  assert(!d.move(20, 0, -1, 2));
  assert(d.left.direction == 1 && d.left.sequence == 1); // no partial commit
  assert(d.move(30, 1, 0, 2));
  assert(d.left.direction == 1 && d.right.direction == 0);
  d.tick(729); assert(d.leased());
  d.tick(730); assert(!d.leased());
  assert(d.left.speed == 0 && d.right.speed == 0);
  assert(!d.move(731, 1, 1, 3));
  assert(d.acquire(1100)); assert(d.move(1100, 0, -1, 1));
  assert(d.left.speed == 0 && d.right.direction == -1);
  d.stop(1110); assert(!d.leased());
  assert(d.acquire(1200)); assert(!d.move(1200, 1, 1, 1)); // right cooldown
  assert(d.left.speed == 0 && d.right.speed == 0);
  assert(d.move(1410, -1, 1, 1));
  assert(!d.move(1420, 2, 1, 2));
  DriveState wrap;
  assert(wrap.acquire(UINT32_MAX - 100));
  assert(wrap.move(UINT32_MAX - 100, 1, -1, 1));
  wrap.tick(599); assert(!wrap.leased() && wrap.left.speed == 0 && wrap.right.speed == 0);
  puts("DriveState: dos motores, seleccion, atomicidad, secuencias, watchdog y reversa OK");
}
