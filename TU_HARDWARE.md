# Tu cableado confirmado: dos motores

Se identificó una **Seeed Studio XIAO ESP32-C6**. El usuario confirmó estas conexiones de su módulo L298N:

| Motor | Entrada del driver | Pin XIAO | GPIO real |
| --- | --- | --- | --- |
| Izquierdo, canal A | IN1 | D3 | GPIO21 |
| Izquierdo, canal A | IN2 | D2 | GPIO2 |
| Derecho, canal B | IN3 | D9 | GPIO20 |
| Derecho, canal B | IN4 | D10 | GPIO18 |
| Ambos | ENA y ENB | Sin cable a GPIO | Ambos puentes/jumpers instalados |
| Alimentación | GND del driver | GND de ESP32 y negativo de batería | Masa común |
| Alimentación | Entrada 12V / +Vm / Vs | Positivo de batería | Tensión real pendiente de medir |
| Alimentación | Borne 5V | Libre | No conectado a batería ni ESP32 |

Los números D corresponden a la placa, no a las filas de la protoboard. El [mapa oficial de Seeed](https://wiki.seeedstudio.com/xiao_esp32c6_getting_started/) confirma su relación con los GPIO. Esta versión sustituye el esquema anterior de un motor: **no conectes D0 a ENA ni D1 a IN1 para este programa**.

Con los dos puentes instalados, el programa controla giro y parada a **potencia fija**. No incluye regulador de velocidad. Los puentes ENA/ENB son distintos del puente del regulador lógico, habitualmente marcado 5V-EN. El borne 5V libre no demuestra por sí mismo que la alimentación lógica sea correcta: hay que verificar el regulador y su puente según el módulo y la tensión real de entrada.

En la foto del motor Shayang Ye se lee DC 24 V y referencia IG320189X00078R. La batería parece marcada 12 V. No se midió su tensión ni la de los convertidores. No se confirmó la corriente de arranque/bloqueo ni la capacidad del módulo completo para ese motor. No ajustes convertidores ni conectes 12/24 V a la XIAO. Alimenta la XIAO por USB para las pruebas. Lleva la corriente de los motores por cables adecuados, fuera de las pistas de la protoboard.

Para evitar entradas flotantes durante un reset, se recomiendan resistencias de 10 kΩ de IN1, IN2, IN3 e IN4 a GND. Es una recomendación de conexión, no una confirmación de que ya existan en tu montaje.

En esta configuración, detener significa poner las dos entradas de cada canal en LOW manteniendo su enable alto: es **frenado eléctrico**, no desconexión de alimentación. El freno y la corriente del motor deben respetar los límites del driver; consulta la [tabla de control y notas del L298](https://www.st.com/resource/en/datasheet/l298.pdf). Un corte físico de la batería sigue siendo necesario para desconectar la potencia.

Para usar el mando:

1. Conéctate a Mando-ESP32, contraseña MotorESP32!.
2. Abre http://192.168.4.1 y **recarga la página** después de actualizar el firmware.
3. Pulsa Conectar y selecciona Ambos, Izquierdo o Derecho.
4. Mantén pulsado Avanzar o Reversa. Al soltar se ordena detener ambos motores. PARAR AMBOS siempre actúa sobre ambos canales.
5. Suelta y espera medio segundo antes de invertir el giro.

El primer ensayo físico requiere revisar alimentación y conexiones, y mantener ruedas/ejes sin carga y despejados. El sentido físico de giro no puede deducirse de IN1/IN2: si un motor gira al revés del sentido deseado, se ajusta INVERT_LEFT o INVERT_RIGHT en el código y se vuelve a cargar. No se accionaron motores automáticamente para adivinarlo.
