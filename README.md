# Maleta Inteligente

**Equipo:** Oscar David de la Cruz Alvarado, Felik Gabriel Ortiz Gomez y Sergio Eduardo Tapia Portal.

## Problema
Transportar equipaje pesado requiere esfuerzo y es difícil saber su peso total antes de viajar.

## Usuario
Viajeros, estudiantes y personas que transportan equipaje, herramientas o materiales.

## Sensa / Responde
- Mide el peso total con cuatro celdas de carga de tres cables y un módulo HX711 conectado a una XIAO ESP32-C6.
- Presenta el peso calibrado en la app y permite mover manualmente dos motores con un driver L298N mediante controles de avance, reversa y parada por Bluetooth BLE.

## Fabricación
Diseño previsto: caja con compartimentos de corte láser y una base impresa en 3D para sujetar las ruedas; las evidencias de fabricación deben incorporarse cuando estén disponibles.

## Nivel
Pro.

## Declaración de uso de IA
Usamos ChatGPT (Codex) para organizar el README, generar y modificar la app, integrar el HX711, preparar Bluetooth y revisar el firmware C++; el equipo definió las conexiones y pidió cambios de diseño y sentido de motores. Se conservan las pruebas automatizadas y se identifican las comprobaciones físicas pendientes.

---

Proyecto académico de **13351S-O26 Proyecto de Ingeniería I, IBERO Puebla**. [Revisión de los requisitos de la actividad](ENTREGA_IBERO.md).

## Código y uso

- [APK Android Bluetooth 2.1.0 de prueba](https://github.com/Vegeta5032/maleta-inteligente/releases/download/v2.1.0-ble-prueba/Mochila-Android.apk).
- [Instalar en tu propio iPhone](INSTALAR_IPHONE.md): se requiere Xcode y firma con tu Apple Account. No hay IPA firmado.
- [Instalación y desarrollo](LEEME.md), [Bluetooth](BLUETOOTH.md), [sensor de peso](SENSOR_PESO.md) y [cableado](TU_HARDWARE.md).
- [Interfaz](app/src), [Android](app/android), [iPhone](app/ios), [firmware Arduino C++](firmware/MandoESP32) y [pruebas/limitaciones Bluetooth](VALIDACION_BLUETOOTH.md).

Desde `app`: `npm ci`, `npm test` y `npm run sync` (Node.js 22 o posterior). Compila Android con Android Studio e iPhone con Xcode 26 o posterior. Abre `firmware/MandoESP32/MandoESP32.ino` en Arduino IDE con la placa XIAO ESP32-C6.

La app busca **Mochila** por Bluetooth y se controla manteniendo pulsado un botón. Soltar, perder conexión o pasar a segundo plano provoca parada; la ESP32 mantiene además un watchdog independiente de 700 ms. El modo predeterminado del nuevo firmware es BLE; el modo web Wi-Fi es una compilación alternativa, descrita en BLUETOOTH.md.

## Estado del prototipo

La APK Bluetooth y el firmware se compilan y la interfaz/protocolo tienen pruebas simuladas. Falta cargar este firmware en la XIAO y comprobar Bluetooth con el teléfono real. iPhone está preparado en código, pendiente de compilar y firmar con Xcode. El último diagnóstico físico del HX711 no recibió lecturas válidas; falta resolverlo y calibrar. La última corrección del sentido izquierdo aún requiere confirmar el giro físico. Las capturas identificadas como simuladas no representan medidas reales.

Para la actividad del repositorio faltan el tercer colaborador y su commit real, según la revisión de GitHub. Cada integrante debe entregar la liga desde su propia cuenta; no se generan contribuciones en nombre de otros.
