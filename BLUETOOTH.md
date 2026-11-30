# Conexión Bluetooth BLE — Mochila 2.1.0

La app nativa de iPhone y Android utiliza BLE y busca **Mochila**. El dispositivo debe llevar este firmware actualizado. La APK anterior 2.0.0 es Wi-Fi y no se conecta a este modo Bluetooth.

El código conserva un modo alternativo web: `MOCHILA_USE_WIFI 1` compila el servidor Wi-Fi para usar el navegador. El valor predeterminado es `0` (BLE). Son modos alternativos; en modo BLE no se crea la red Mando-ESP32 ni se sirve la web. No hay cambio automático de transporte. La demo web sigue siendo una simulación.

## Uso

En el teléfono activa Bluetooth, abre Mochila y pulsa Conectar; acepta el permiso y selecciona Mochila. La selección es dentro de la app. No utiliza puerto serie Bluetooth clásico ni pide un PIN de emparejamiento. En Android 12 o posterior se solicitan dispositivos cercanos, sin usar el escaneo para obtener ubicación; en Android 11 o anterior el sistema puede exigir ubicación para escanear. En iPhone se utiliza el permiso Bluetooth. No se activa el modo de control en segundo plano.

## Protocolo para desarrollar

Servicio `14d20000-7b6d-4f20-9b52-2e678e491f10`. Características con el mismo UUID, sustituyendo `0000` por `0001` (escritura de órdenes), `0002` (notificación de respuesta), `0003` (lectura de estado) y `0004` (lectura de peso). Todos los paquetes miden 20 bytes y usan enteros little endian/float32, por lo que no necesitan negociar un MTU superior al mínimo. Los formatos exactos están en `app/src/ble-protocol.mjs` y `firmware/MandoESP32/BleProtocol.h`.

La app serializa GATT. La orden de parada se antepone a las lecturas pendientes y cancela órdenes de movimiento que aún no se enviaron. Cada orden recibe una respuesta con ID y operación coincidentes; al faltar confirmación se desconecta y no reenvía el movimiento. La ESP32 usa una sesión aleatoria, secuencia creciente, retardo de inversión y watchdog independiente de 700 ms. La desconexión invalida órdenes pendientes de esa conexión y detiene los dos motores. El procesamiento de peso y calibración sigue en loop(), fuera de los callbacks BLE.

El canal del peso informa ausencia, datos vencidos, sin calibrar, tara y lectura válida. No convierte ausencia en cero. La calibración se bloquea mientras hay una sesión de movimiento y el movimiento se bloquea durante la tara. Cero y factor persisten en la XIAO.

Es un prototipo académico: no implementa emparejamiento BLE cifrado/autenticación de propietario. Los motores mantienen los puentes ENA/ENB y potencia fija. El sentido lógico izquierdo/derecho conserva la configuración anterior.

## Verificación y pendientes

Firmware BLE compilado para XIAO ESP32-C6 con Arduino-ESP32 3.3.7. Las pruebas con cliente BLE simulado cubren mensajes, desconexión, parada prioritaria, ACK ausente, respuesta antigua y lecturas no válidas. Esto no equivale a un ensayo de radio ni de motores reales. Consulta VALIDACION.md para los resultados y el estado de carga física.
