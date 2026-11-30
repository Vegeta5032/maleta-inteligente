# Maleta Inteligente

**Equipo:** Oscar David de la Cruz Alvarado, Felik Gabriel Ortiz Gomez y Sergio Eduardo Tapia Portal.

## Problema

Al empacar para viajar, trabajar o estudiar, es fácil olvidar algún objeto o no saber si la maleta cumple con el límite de peso; además, una maleta cargada puede resultar difícil de mover.

Además, mover una maleta con una carga considerable puede resultar incómodo y requerir un mayor esfuerzo físico.



Ante esta situación, se plantea desarrollar una maleta inteligente que incorpore herramientas tecnológicas para facilitar el control del peso y mejorar la movilidad del equipaje.

## Usuario

Viajeros, estudiantes, ingenieros y otras personas que necesitan transportar equipaje, herramientas o materiales.

Usuarios que buscan una alternativa más cómoda y funcional para transportar sus pertenencias.



## Sensa / Responde

* Mide el peso total de la maleta con un sensor de peso.
* Envía la lectura al celular por Bluetooth para consultar el peso y comparar cargas; el prototipo también contempla controlar el movimiento de la maleta con un joystick en el celular.
* Conectividad: se plantea transmitir la información del peso al teléfono celular mediante Bluetooth, permitiendo al usuario consultar los datos y comparar diferentes cargas.
* Control de movimiento: se contempla implementar un joystick desde el celular para controlar el desplazamiento de la maleta mediante un sistema motorizado.

## Fabricación

Caja con compartimentos de corte láser para organizar el interior y una base impresa en 3D que sirve de soporte para montar las ruedas nuevas.

La integración de estos elementos permitirá desarrollar una estructura que combine organización, resistencia y funcionalidad.



## Nivel

Pro.

## Declaración de uso de IA

Se usó ChatGPT (Codex) para adaptar las notas del equipo a la plantilla del profesor, corregir la redacción y distinguir la medición de peso del control de movimiento previsto para el prototipo.

## Código de la app Mochila

El código de este repositorio implementa una app para controlar dos motores y consultar el peso con una XIAO ESP32-C6 y cuatro celdas de carga conectadas a un HX711. Esta implementación usa **Wi-Fi local**, mediante la red de la ESP32; Bluetooth y el joystick descritos arriba pertenecen a la propuesta del proyecto. Los controles disponibles son Avanzar, Retroceder, selección de motores y Parar.

- [Descargar APK de prueba para Android](https://github.com/Vegeta5032/maleta-inteligente/releases/download/v2.0.0-prueba/Mochila-Android.apk) (versión 2.0.0).
- [Instalación y uso](LEEME.md).
- [Conexión y calibración del peso](SENSOR_PESO.md).
- [Cableado de motores](TU_HARDWARE.md).
- [Validaciones y limitaciones](VALIDACION.md).
- [Código de la interfaz](app/src), [proyecto Android](app/android) y [proyecto iPhone](app/ios).
- [Firmware Arduino C++ para la XIAO ESP32-C6](firmware/MandoESP32).

Para desarrollar: instala Node.js 22 o posterior, entra en `app` y ejecuta `npm ci`, `npm test` y `npm run sync`. Android se compila desde Android Studio; iPhone requiere Xcode y firma Apple. El firmware se abre en Arduino IDE seleccionando XIAO ESP32-C6. Consulta LEEME.md para el resto de las instrucciones.

**Estado del prototipo:** APK de prueba compilada e instalada en un Samsung. Firmware cargado en la XIAO; el último diagnóstico del HX711 no recibió lecturas válidas y falta calibrar el montaje. La última corrección del sentido izquierdo aún requiere confirmar el giro físico. No se incluye un IPA firmado.

La interfaz, el firmware y las guías del prototipo también se desarrollaron con asistencia de ChatGPT (Codex).
