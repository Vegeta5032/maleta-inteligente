# Mochila

App para controlar una mochila móvil y consultar su peso total. Diseño claro y minimalista, con acentos rojos y fondo blanco, inspirado en la preferencia del usuario por los colores de IBERO. Es un proyecto personal, sin afiliación institucional ni logotipos oficiales.

La aplicación conserva los controles de avance, reversa, selección Ambos/Izquierdo/Derecho y parada. El motor se activa sólo mientras se mantiene pulsado el control. ENA y ENB siguen con puentes: potencia fija, sin regulador de velocidad.

## Android

Se entrega Mochila-Android.apk por separado como versión de prueba instalable. Copia o descarga el archivo en tu Android, ábrelo y autoriza la instalación desde esa aplicación si Android lo solicita. No hace falta Play Store. El estado real de compilación y firma está en VALIDACION.md.

La app no se conecta automáticamente al Wi-Fi de la mochila. En los ajustes de Android selecciona **Mando-ESP32**, clave de pruebas **MotorESP32!**, y acepta permanecer conectado aunque no tenga Internet. Abre **Mochila** y pulsa Conectar. El nombre interno de la red se conserva para los equipos ya configurados.

También se puede usar la interfaz desde Safari o Chrome en **http://192.168.4.1**, conectado a esa red. Después de actualizar la placa, recarga la página para obtener la interfaz nueva. No abras app/src/index.html para controlar hardware.

## Peso total: cuatro celdas y un HX711

El usuario confirmó cuatro celdas de tres cables como las del video y un amplificador HX711. Se combinan en un puente para producir una lectura del conjunto; no se obtiene el peso de cada celda por separado. El [artículo del autor del video](https://circuitjournal.com/50kg-load-cells-with-HX711) contiene el diagrama de cuatro celdas.

Lee **SENSOR_PESO.md** antes de conectar. La propuesta usa D4/GPIO22 para DT y D5/GPIO23 para SCK, con lógica de 3.3 V. No altera los pines de los motores. Identifica las funciones de los cables de las celdas mediante medición; no se garantizan por su color.

El peso no aparece como cero si el sensor está ausente, sin calibrar o con datos vencidos. Primero vacía la mochila y utiliza Poner a cero. Después coloca una masa de referencia conocida, espera estabilidad, introduce sus kilogramos y guarda la calibración. El factor y el cero se conservan en la placa, incluso tras desconectarla. No se hace cero automáticamente al encender con una mochila cargada.

Para una lectura útil, la carga debe transmitirse mecánicamente a las cuatro celdas sin caminos que la desvíen. Las vibraciones del movimiento afectan la medición. La capacidad nominal de las celdas no equivale a la capacidad estructural de la mochila, sus soportes o el conjunto.

**El firmware con peso y la corrección del giro izquierdo ya se cargó en la XIAO sana. El último diagnóstico del HX711 no recibió lecturas válidas: falta resolverlo antes de calibrar. El sentido físico de los motores está pendiente de confirmación.** El firmware anterior de dos motores no incluye la API de peso: se requiere actualizar la XIAO para esta función. No se enviaron órdenes de movimiento durante este trabajo.

## Arduino / ESP32

Proyecto: firmware/MandoESP32/MandoESP32.ino, placa **Seeed Studio XIAO ESP32-C6**. Conserva todos los archivos .h en su carpeta; la guía del sensor indica si necesita alguna biblioteca externa. La interfaz se integra en web_assets.h, sin carga de sistema de archivos.

Cableado de motores confirmado previamente:

| Canal | Driver | XIAO |
| --- | --- | --- |
| Izquierdo | IN1 | D3 / GPIO21 |
| Izquierdo | IN2 | D2 / GPIO2 |
| Derecho | IN3 | D9 / GPIO20 |
| Derecho | IN4 | D10 / GPIO18 |
| Ambos | ENA y ENB | Puentes instalados |

GND de la XIAO, HX711 y driver debe ser común. La corriente de los motores y su batería no pasa por los pines de la XIAO ni por las pistas de una protoboard. La placa anterior se calentó fuertemente y dejó de detectarse; su causa no fue determinada. Revisa la alimentación y conexiones antes de incorporar sensores o reconectar el driver a la placa sana. Consulta TU_HARDWARE.md para el registro eléctrico anterior.

La parada con ENA/ENB puenteados pone ambas entradas de cada canal en LOW: frenado eléctrico, sin cortar físicamente la alimentación. El watchdog conserva la revocación de sesión a los 700 ms sin órdenes válidas. No se reanuda movimiento automáticamente. La adquisición de peso y la calibración no deben bloquearlo.

## Código, demo y compilación

En app, con Node.js 22+ y npm:

```sh
npm ci
npm test
npm run sync
npm run preview
```

Para generar Android desde Android Studio, abre app/android después del sync y usa Build APK(s). Se requiere el SDK/JDK indicado por Capacitor. Para iPhone, el proyecto app/ios requiere una Mac con Xcode completo y firma Apple; no se entrega IPA firmado. Los [requisitos oficiales de Capacitor](https://capacitorjs.com/docs/getting-started/environment-setup) describen el entorno.

Demo.html es una demostración autónoma, con datos simulados identificados como demo. No usa sensores ni envía órdenes al motor. La vista previa local se abre en http://127.0.0.1:4173 tras npm run preview.

No edites web_assets.h manualmente: npm run build vuelve a generarlo desde app/src. Cada cambio de interfaz integrada o de sensor requiere cargar el firmware actualizado en la XIAO. Cambia la contraseña de pruebas antes de utilizar la red fuera del banco de trabajo.

Carpetas: app/src (interfaz), app/android y app/ios (proyectos móviles), firmware/MandoESP32 (C++), app/tests y firmware/tests (comprobaciones). VALIDACION.md registra lo que se compiló y verificó realmente; Los registros locales de cargas y diagnósticos USB no se incluyen en este repositorio.


Corrección de giro del26Nov: INVERT_LEFT=false e INVERT_RIGHT=false. La inversión se aplica en la ESP32 a todas las órdenes del motor izquierdo, tanto individualmente como junto al derecho. El APK no necesita reinstalarse.
