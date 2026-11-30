# Peso de la mochila: cuatro celdas y un HX711

Se preparó el firmware para **cuatro celdas de carga de tres cables y un HX711**, tal como confirmó el usuario. Las cuatro forman una sola báscula: la app muestra **el peso total**, no cuatro lecturas independientes. No se ha conectado ni calibrado físicamente el sensor en esta sesión ; el firmware ya se cargó en la placa sana con el motor izquierdo invertido.

La referencia del video es la [guía de Indrek Luuk, autor de Circuit Journal](https://circuitjournal.com/50kg-load-cells-with-HX711). Identifica el cable central de cada celda midiendo sus resistencias: no basta con su color. Entre los dos extremos debe medirse aproximadamente el doble que entre el central y cada extremo. Usa el [diagrama del autor para cuatro celdas](https://circuitjournal.com/img/articles/10_50kg_load_cell/HX711_4x50kg_load_cell_diagram.jpg?v=19) y verifica que las cuatro celdas sean equivalentes antes de conectarlas.

## HX711 a XIAO ESP32-C6

| HX711 | XIAO ESP32-C6 | Función |
| --- | --- | --- |
| DT / DOUT | D4 / GPIO22 | Datos del peso |
| SCK / PD_SCK | D5 / GPIO23 | Reloj del peso |
| GND | GND | Referencia común |
| VCC del módulo compatible | 3V3 | Alimentación y lógica de 3,3 V |

Usa un módulo que funcione a 3,3 V. Si tiene alimentación analógica y digital separadas, confirma su esquema antes de conectarlo. **DOUT no debe entregar 5 V a la XIAO.** La [hoja de datos original del HX711](https://cdn.sparkfun.com/datasheets/Sensors/ForceFlex/hx711_english.pdf) indica que la alimentación digital debe coincidir con la del microcontrolador. No conectes la batería del motor ni la entrada de 12/24 V del driver al HX711 o a la XIAO.

Los motores conservan sus conexiones: izquierdo IN1=D3 e IN2=D2; derecho IN3=D9 e IN4=D10; ENA y ENB con puentes. D4/D5 no se comparten con ellos. GPIO3 y GPIO14 siguen reservados al conmutador de antena de la XIAO.

## Las cuatro celdas al HX711

Nombra C al cable central de cada sensor, y A/B a sus extremos, identificados de forma consistente. En el diagrama, numera 1 la celda superior izquierda, 2 la superior derecha, 3 la inferior derecha y 4 la inferior izquierda. Una representación del puente del diagrama es:

| Unión | Cables |
| --- | --- |
| Esquina 1–2 | A1 con A2 |
| Esquina 2–3 | B2 con B3 |
| Esquina 3–4 | A3 con A4 |
| Esquina 4–1 | B4 con B1 |
| Excitación | C1 a E+; C3 a E− |
| Medida | C4 a A+; C2 a A− |

Las cuatro uniones entre extremos se aíslan: no van a GND ni a otros bornes. B+ y B− del HX711 quedan libres, porque se usa el canal A. Comprueba esta tabla frente al diagrama y tu modelo concreto antes de alimentar. Si el cableado o la orientación mecánica no corresponden a esas etiquetas, hay que corregirlos; no adivines los colores.

Monta las cuatro celdas bajo una base rígida que reciba el peso de la mochila; la carga debe atravesar su parte sensible. Una correa, rueda, tornillo u otro apoyo que puentee esa base puede desviar el peso. Comprueba las cuatro esquinas con la misma masa. No se certifica capacidad ni exactitud de esta mochila; que la API acepte una masa de calibración hasta 200 kg es sólo un límite de entrada de software, **no una carga autorizada del sistema**.

## Poner a cero y calibrar

1. Con los motores detenidos, coloca la mochila vacía en una posición estable. La puesta a cero descuenta lo que esté sobre las celdas en ese momento; decide si quieres mostrar contenido neto o peso total y mantén esa referencia.
2. Abre el mando conectado a la ESP32 y pulsa la acción de poner a cero. Se promedian 16 conversiones nuevas, sin bloquear el mando. Espera a que termine; si no llegan datos en cinco segundos, la operación falla sin cambiar el cero previo.
3. Coloca una masa conocida, mantenla inmóvil y escribe su masa real en kg en la calibración. Debe ser mayor de 0,01 kg; el límite de entrada es 200 kg, sujeto siempre a la capacidad real del montaje. Evita objetos cuya masa sólo estés estimando.
4. Guarda la calibración y comprueba con otra masa conocida y en distintas esquinas. El factor puede ser positivo o negativo; el código conserva el signo para admitir ambas polaridades del puente.

El cero y el factor se guardan juntos en NVS. **No se pone a cero al encender**: una mochila que arranca cargada no debe perder automáticamente su referencia. Si cambias celdas, montaje o cableado, repite la calibración. La lectura durante movimiento puede ser inestable; para pesar, detén la mochila y espera a que se asiente.

## Qué hará la app si hay un problema

Sin HX711 no se publica un peso cero: se devuelve `weightKg: null` y estado de sensor no disponible. Sin calibración también se devuelve `null`. Una lectura deja de ser reciente a los 1.500 ms; el filtro requiere 16 muestras nuevas después de una interrupción larga. Los extremos de saturación del ADC se rechazan de inmediato. Una línea DOUT trabada a LOW se rechaza al comprobar el final de la trama; 32 palabras crudas exactamente iguales dejan de renovar la frescura, de forma conservadora.

Estas comprobaciones detectan algunos fallos de comunicación y datos, pero **no pueden comprobar por sí mismas que las cuatro celdas estén conectadas o correctamente montadas**. Un HX711 alimentado sin puente puede entregar números de ruido que no representan peso. Una calibración aparentemente aceptada tampoco certifica la precisión mecánica.

Tara y calibración se rechazan mientras haya una sesión de movimiento. Durante la tara no se puede adquirir una sesión de motor. La lectura del HX711 no espera conversiones ni usa `delay` de milisegundos: sólo lee una trama ya preparada. El watchdog de ambos motores sigue en una tarea independiente.

## API y código Arduino

No hay bibliotecas de terceros nuevas que instalar. `WeightSensor.h` implementa el protocolo acotado de 24 bits, canal A y ganancia 128 según la hoja de datos; `WeightState.h` separa filtro y calibración para poder probarlos en la computadora. `Preferences` pertenece al core de Espressif.

- `GET /api/weight`: `status`, `weightKg`, `calibrated`, `rawCounts`, `tareReady`, `tareInProgress`, `tareRevision`, `sampleAgeMs`, `lastError`.
- `POST /api/weight/tare`: responde 202 con `expectedTareRevision`; se incrementa `tareRevision` sólo al completar la tara. Un timeout deja la revisión sin incrementar y `lastError: "tare_timeout"`.
- `POST /api/weight/calibrate`: cuerpo `application/x-www-form-urlencoded`, campo `massKg`; responde 200 con la lectura/estado o un error con `code` y `error`.

Estados: `disconnected`, `stale`, `uncalibrated`, `taring`, `ready`. Sólo `ready` publica `weightKg`. Errores de ajuste: `invalid_mass`, `tare_required`, `tare_busy`, `sensor_unavailable`, `unstable`, `motors_running`, `storage_error`. El protocolo del mando de motores sigue siendo 2.


Corrección de giro del26Nov: INVERT_LEFT=true e INVERT_RIGHT=false. La inversión se aplica en la ESP32 a todas las órdenes del motor izquierdo, tanto individualmente como junto al derecho. El APK no necesita reinstalarse.
