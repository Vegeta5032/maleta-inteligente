# Validación — Mochila — 26 de noviembre de 2026

## Android entregado

APK final: **Mochila-Android.apk**, versión **2.0.0**, código de versión **2**, applicationId com.mandoesp32.control. Nombre visible e icono: Mochila. Android mínimo API24 (Android 7), target API36. Versión de prueba con firma de depuración v2 comprobada por apksigner; no es una publicación en Play Store.

- Tamaño: **3 994 229 bytes**.
- SHA256: `7a7a2a334afce572433f4bf511ca96e0e45602553feedfa827245233815ca9bd`.
- Integridad ZIP y firma verificadas. Nombre y versiones contrastados con aapt.
- HTML, CSS y JavaScript del APK coinciden byte a byte con app/dist.
- HTTP local habilitado para la red de la mochila. Permisos: INTERNET y un permiso interno del receptor AndroidX.
- Compilación real con JDK21, Gradle8.14.3 y SDK36; herramientas oficiales dentro de work/android-tooling, sin instalación global.
- La APK se instaló por ADB en un Samsung SM-S928B y se verificó el paquete versión 2.0.0. Las pruebas automatizadas de interfaz se hicieron en navegador con API simulada. La lectura de peso física no funciona todavía.

## Interfaz

Marca Mochila y diseño blanco/rojo #C9182B, iconografía propia; retirados los encabezados anteriores de ESP32/dos motores. Revisada visualmente a 390 px y con pruebas a 320 px, sin desbordamiento horizontal.

10 pruebas Node aprobadas: control por pulsación, sesión y parada, respuestas tardías, fallos de red, selección individual, filtrado de estados de peso, cero auténtico frente a valor ausente, polling sin solapamientos e invalidación de respuestas previas.

Playwright aprobado: conexión y demo identificada; peso calibrado; sensor ausente, sin calibrar, datos inválidos y firmware anterior404; tara202 con revisión de finalización; calibración conocida; fallo de peso mientras los heartbeats de motores continúan; bloqueo al cerrar el diálogo con tara pendiente; fallback de diálogo para iOS15 inicial. Al pasar a segundo plano se invalida el peso mostrado.

Las capturas son de simulación: no representan medidas reales del sensor. Demo.html es una demostración autónoma con peso simulado y no mueve motores.

## Firmware Arduino

Compilación final correcta para **esp32:esp32:XIAO_ESP32C6**, Arduino-ESP32 **3.3.7**, con la interfaz final integrada:

- Flash: **1 028 452 bytes**, 78 % de la partición de aplicación.
- Variables globales: **42 788 bytes**, 13 % de RAM.
- Los tres ensayos C++ MotorState, DriveState y WeightState pasan con Clang, C++17, -Wall -Wextra -Werror.
- Comprobados en lógica pura: calibración con factores positivos/negativos, rechazo de NaN/Inf y masas inválidas, ausencia/saturación, filtro, timeout y revisión de tara, datos vencidos, recuperación con muestras nuevas y rollover de millis. Conservadas las pruebas de sesión, revocación, secuencias, watchdog y reversa de ambos motores.
- DT=D4/GPIO22 y SCK=D5/GPIO23. Lector HX711 acotado, sin esperas por conversión. Sin nuevas bibliotecas de terceros.
- Los recursos comprimidos de web_assets.h coinciden exactamente con app/dist.

**Actualización: firmware cargado en la XIAO sana el26Nov**, con escritura verificada y diagnóstico USB: invertLeft=0, invertRight=0, left=0, right=0. Se desactivó la inversión lógica izquierda según el último ensayo del usuario; el sentido físico requiere comprobación por el usuario. No se enviaron órdenes de movimiento ni se calibraron las celdas durante esta corrección.

La calibración no prueba el montaje mecánico ni detecta todos los fallos del puente. La capacidad real de la mochila y corriente del driver siguen sin certificarse. El caso previo de calentamiento de la primera placa no fue diagnosticado; esa placa debe permanecer desconectada.

## Archivos históricos y reproducción

Los registros USB locales y respaldos de placas no se publican. Las instrucciones del código están en LEEME.md y SENSOR_PESO.md.

Desde app: npm ci, npm test y npm run sync. Para la prueba de navegador: npm run preview y, desde otra terminal, npm run test:ui (Playwright Chromium instalado). Arduino CLI: arduino-cli compile --fqbn esp32:esp32:XIAO_ESP32C6 firmware/MandoESP32, desde la raíz del proyecto. Android Studio puede generar APK desde app/android tras sincronizar; se incluye el proyecto iOS, sin IPA firmado ni compilación Xcode.


Corrección de giro del26Nov: INVERT_LEFT=false e INVERT_RIGHT=false. La inversión se aplica en la ESP32 a todas las órdenes del motor izquierdo, tanto individualmente como junto al derecho. El APK no necesita reinstalarse.

Preparación para GitHub (30 de noviembre de 2026): 10 pruebas Node aprobadas nuevamente. El último diagnóstico físico del HX711 fue disconnected y rawCounts=null. El giro físico tras el último cambio sigue pendiente de confirmación.
