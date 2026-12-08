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

Bluetooth BLE se comprobó entre la XIAO y un iPhone físico. La placa recibió órdenes para ambas salidas y volvió a detenerlas. El firmware incluye la inversión del motor derecho y un diagnóstico USB de la señal DOUT del HX711.

La app incluye modo oscuro, vista de dos columnas para iPhone Duo abierto y un aviso local en iPhone si el peso estable baja al menos 40 g respecto a una referencia guardada. El widget muestra la última lectura. Se visualizó en CarPlay con peso simulado. El aviso requiere la app abierta y lecturas del sensor, y se probó con datos simulados. La calibración y el aviso con peso físico quedan pendientes de documentar.

Para la actividad del repositorio, cada integrante debe hacer su propia aportación y entregar la liga desde su cuenta.
