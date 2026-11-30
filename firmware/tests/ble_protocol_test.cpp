#include "../MandoESP32/BleProtocol.h"
#include <cassert>
#include <cstdio>
int main() {
  using namespace MochilaBle;
  uint8_t p[20] = {0x01,0x02,0x34,0x12,0x12,0x34,0x56,0x78,0x04,0x03,0x02,0x01,0x01,0xff,0x00,0x00,0xc0,0x3f,0,0};
  Command c{}; assert(decode(p,20,c));
  assert(c.id==0x1234 && c.ticket==0x78563412 && c.seq==0x01020304 && c.target==1 && c.direction==-1 && c.mass==1.5f);
  assert(!decode(p,19,c));p[0]=2;assert(!decode(p,20,c));p[0]=1;
  p[18]=1;assert(!decode(p,20,c));p[18]=0;
  p[12]=3;assert(!decode(p,20,c));p[12]=1;
  p[13]=0;assert(!decode(p,20,c));p[13]=1;
  put32(p+8,0);assert(!decode(p,20,c));put32(p+8,1);
  put32(p+4,0);assert(!decode(p,20,c));
  p[1]=CALIBRATE;putFloat(p+14,2.5f);assert(decode(p,20,c) && c.mass==2.5f);
  assert(errorCode("sensor_unavailable")==SENSOR && errorCode("tare_timeout")==TARE_TIMEOUT);
  puts("BLE protocol: JS golden vector, MTU20, validation and calibration float OK");
}
