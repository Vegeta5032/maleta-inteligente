# Validación Bluetooth — 30 de noviembre de 2026

Se conserva VALIDACION.md como registro de la versión Wi-Fi anterior. Esta actualización corresponde a la 2.1.0 (código 3) y no acredita pruebas físicas BLE.

- 16 pruebas Node aprobadas, incluidas 6 de BLE: paquete de 20 bytes, lectura inválida, handshake/sesión/tara, parada prioritaria, cancelación de órdenes en cola, ACK ausente y desconexión de una sesión anterior.
- Cuatro ejecutables C++17 con Clang -Wall -Wextra -Werror aprobados: MotorState, DriveState, WeightState y BleProtocol. El vector binario coincide entre JavaScript y C++.
- Firmware BLE compilado para XIAO ESP32-C6, Arduino-ESP32 3.3.7: 749990 bytes (57%) de flash y 18636 bytes (5%) de RAM global.
- Modo Wi-Fi alternativo compilado: 1034786 bytes (78%) de flash y 42788 bytes (13%) de RAM global.
- Interfaz de navegador validada a 390/320 px: demo, peso, ausencia de sensor, tara/calibración y heartbeats. Puente nativo iOS simulado en Chromium: selección BLE, codec del plugin, ACKs, pulsación/soltar, peso ausente, parada al pasar a segundo plano y desconexión. Son simulaciones.
- APK Android real generada con JDK21, Gradle8.14.3 y SDK36: 4065567 bytes, versión 2.1.0/código3, firma v2 válida, recursos HTML/CSS/JS idénticos a app/dist. SHA256: 4b2b682ab28ab2f232352aca51a599df8317f5ca60db852ba002361099f1f7a9. Permisos BLE comprobados; ubicación limitada a API30 y anteriores.
- Proyecto iPhone sincronizado con el plugin BLE y NSBluetoothAlwaysUsageDescription; plist y proyecto Xcode válidos sintácticamente. No se compiló ni firmó: falta Xcode completo.
- La XIAO sana no apareció conectada por USB durante la preparación; no se cargó este firmware ni se activaron motores. Se detectó un Samsung, no se instaló ni operó automáticamente esta APK BLE en él.
- Persisten pendientes físicos: lecturas del HX711, calibración del puente y sentido de giro. No se prometen mediciones ni movimiento verificados por estas pruebas.
