# Mochila 2.1.0 — Bluetooth BLE

App para mover una mochila con dos motores y consultar su peso. Proyecto académico de 13351S-O26 Proyecto de Ingeniería I, IBERO Puebla. Diseño blanco y rojo, minimalista, sin logotipos oficiales. El estado comprobado y los pendientes están en VALIDACION.md y ENTREGA_IBERO.md.

## Teléfono

**iPhone:** el proyecto nativo está listo en código y sincronizado, pendiente de compilar y firmar. Sigue INSTALAR_IPHONE.md. Esta Mac no tiene Xcode completo; para instalar en tu propio iPhone necesitas Xcode 26 o posterior y tu Apple Account. No se entrega un IPA firmado.

**Android:** se entrega una APK de prueba 2.1.0 con firma de depuración y Android mínimo 7/API24 con WebView actualizado. Usa la APK Bluetooth de la versión correspondiente en Releases. La APK 2.0.0 anterior era Wi-Fi. Consulta INSTALAR_ANDROID.txt.

Activa Bluetooth, abre Mochila, pulsa Conectar, concede el permiso y elige **Mochila**. Se conecta dentro de la app; no usa un puerto serie Bluetooth clásico y no necesitas cambiar de red Wi-Fi. ENA y ENB tienen puentes: potencia fija, sin control de velocidad. El motor sólo se activa mientras mantienes pulsado. Puedes seleccionar Ambos, Izquierdo o Derecho.

## ESP32 y motores

Abre `firmware/MandoESP32/MandoESP32.ino` en Arduino IDE, conserva todos los .h de su carpeta y selecciona **Seeed Studio XIAO ESP32-C6**. Se comprobó con Arduino-ESP32 3.3.7. BLE usa la biblioteca incluida en el núcleo de Espressif. Por defecto `MOCHILA_USE_WIFI` vale `0`.

| Motor | Driver | XIAO |
| --- | --- | --- |
| Izquierdo | IN1 | D3 / GPIO21 |
| Izquierdo | IN2 | D2 / GPIO2 |
| Derecho | IN3 | D9 / GPIO20 |
| Derecho | IN4 | D10 / GPIO18 |
| Ambos | ENA y ENB | Puentes instalados |

Se conserva la última configuración `INVERT_LEFT=false`, `INVERT_RIGHT=false`; el giro físico todavía debe confirmarse con las ruedas levantadas. El GND del driver, de la XIAO, del HX711 y el negativo de la batería deben ser comunes. La potencia de los motores no pasa por la XIAO ni por la protoboard. El borne 5V del driver se dejó sin conexión. TU_HARDWARE.md contiene el registro de alimentación anterior; no sustituye revisar los límites eléctricos del módulo real. La primera XIAO se sobrecalentó y quedó fuera de servicio.

Soltar, perder BLE o pasar a segundo plano ordena detenerse. Un watchdog independiente corta las órdenes tras 700 ms sin heartbeat válido. La desconexión invalida la sesión y las órdenes en cola; no hay reconexión ni movimiento automático. Con ENA/ENB puenteados, poner IN1/IN2 e IN3/IN4 en LOW es frenado eléctrico, no desconexión física de la batería.

## Peso

Se combinan cuatro celdas de tres cables y un HX711 en un único puente para medir el peso total. DT va a D4/GPIO22 y SCK a D5/GPIO23; alimentación/lógica compatibles con 3.3V y GND común. No se garantizan los colores de los cables: lee SENSOR_PESO.md y usa mediciones para identificar las funciones. El montaje debe transmitir la carga a las celdas sin otros apoyos que la desvíen.

El último diagnóstico físico no recibió muestras válidas del HX711. No se ha resuelto ni calibrado. La app muestra una raya si no hay lectura, los datos están vencidos o falta calibración; nunca inventa un cero. Cuando funcione, vacía la mochila, pulsa Poner en cero, añade una masa conocida, espera estabilidad y guarda su valor en kg. Cero y factor se conservan en la XIAO. No hace cero automáticamente al encender con carga. Calibrar no certifica la capacidad de la estructura.

## Desarrollo

Desde `app`, con Node.js 22 o posterior y npm:

```sh
npm ci
npm test
npm run sync
```

Abre `app/android` en Android Studio para generar Android, o `app/ios/App/App.xcodeproj` en Xcode para iPhone. El sync incluye el plugin BLE y los permisos de cada plataforma. La prueba Bluetooth de iPhone requiere un dispositivo real, no el simulador.

`npm run preview` abre una vista local en http://127.0.0.1:4173; `npm run test:ui` valida la interfaz Wi-Fi/demo y `node tests/ble-browser.mjs` simula el puente nativo iOS en navegador. No son ensayos de radio. Demo.html es autónomo, muestra datos simulados y no mueve motores. `npm run build` genera app/dist y los recursos web_assets.h: no edites ese archivo manualmente.

## Modo web alternativo

Compilar con `MOCHILA_USE_WIFI 1` habilita la interfaz web anterior en la red Mando-ESP32, clave de pruebas MotorESP32!, y http://192.168.4.1. Es un modo alternativo al firmware BLE; no funciona simultáneamente. La app nativa 2.1.0 usa BLE y necesita el firmware BLE. BLUETOOTH.md documenta el protocolo y las diferencias.
