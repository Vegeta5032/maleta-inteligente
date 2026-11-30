# Mochila para tu iPhone — Bluetooth BLE

Proyecto académico: 13351S-O26 Proyecto de Ingeniería I, IBERO Puebla. Versión 2.1.0 (3).

El proyecto nativo está en `app/ios/App/App.xcodeproj`. Incluye la misma interfaz roja y blanca, control de dos motores, parada y consulta/calibración de peso que Android. Bluetooth se implementa con el plugin Capacitor Community Bluetooth LE 8.4.0; el teléfono actúa como central y la XIAO ESP32-C6 como periférico. No usa Bluetooth clásico.

## Para instalarlo en tu propio iPhone

1. Instala **Xcode 26 o posterior** desde la App Store de la Mac y ábrelo para completar la instalación de sus componentes. Esta Mac actualmente sólo tiene Command Line Tools; no se ha compilado ni firmado una app iOS.
2. Con Node.js 22 o posterior y npm, entra en `app` y ejecuta `npm ci`, `npm test` y `npm run sync`. Puedes ejecutar `bash Preparar-iPhone.command` para preparar las dependencias y abrir Xcode.
3. Conecta tu iPhone a la Mac, desbloquéalo y acepta Confiar si lo solicita. Si iOS lo requiere para desarrollo, activa Modo de desarrollador siguiendo las instrucciones de Xcode.
4. En Xcode inicia sesión con tu Apple Account. Selecciona el target App, Signing & Capabilities, Automatically manage signing y tu Personal Team. El identificador actual es `com.mandoesp32.control`; si no está disponible para tu equipo, cambia sólo el identificador del target por uno único.
5. Selecciona tu iPhone como destino y pulsa Run. La firma/instalación se realiza con tu cuenta en Xcode; no se incluye un IPA firmado. El simulador no permite validar Bluetooth de este plugin: hay que probarlo en un iPhone real.
6. Carga en la XIAO el firmware de `firmware/MandoESP32`, con `MOCHILA_USE_WIFI 0`. Activa Bluetooth en el iPhone, abre Mochila, acepta su permiso de Bluetooth, pulsa Conectar y elige Mochila. No necesitas cambiar de red Wi-Fi.

La app conserva la parada al soltar y al pasar a segundo plano. La ESP32 conserva un watchdog independiente de 700 ms y detiene los dos canales al desconectarse Bluetooth. No se reanuda movimiento automáticamente. La prueba de los motores se hace con las ruedas levantadas.

## Estado real

El código y los permisos iOS están preparados y sincronizados. Falta compilar y firmar con Xcode, instalar y probar BLE en el iPhone. El último diagnóstico del HX711 no recibió lecturas válidas; Bluetooth no repara su alimentación, cableado ni calibración. La inversión de motores conserva la última configuración y debe comprobarse físicamente.

## Referencias

- https://capacitorjs.com/docs/getting-started/environment-setup
- https://github.com/capacitor-community/bluetooth-le
- https://developer.apple.com/help/account/basics/about-your-developer-account/
