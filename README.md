<div align="center">

<img src="assets/readme/hero.svg" alt="TinkiPlay: la mesa de cartas para la previa con tus amigos. Juegos Todito, Yo nunca nunca, Quién es más probable y Carta mayor, en un celular o cada uno desde el suyo con QR." width="100%" />

# TinkiPlay · Juegos de previa

Web app instalable para jugar a tomar en grupo: un solo celular en la mesa o **cada uno desde su teléfono**, escaneando un QR.

[![App](https://img.shields.io/badge/app-tinki--play.vercel.app-f4b93f?style=for-the-badge&logo=vercel&logoColor=140a24)](https://tinki-play.vercel.app)

![HTML](https://img.shields.io/badge/HTML-5-140a24?logo=html5&logoColor=f4b93f)
![CSS](https://img.shields.io/badge/CSS-3-140a24?logo=css&logoColor=f4b93f)
![JavaScript](https://img.shields.io/badge/JavaScript-sin%20framework-140a24?logo=javascript&logoColor=f4b93f)
![PeerJS](https://img.shields.io/badge/PeerJS-1.5.5-140a24?logo=webrtc&logoColor=f4b93f)
![PWA](https://img.shields.io/badge/PWA-offline-140a24?logo=pwa&logoColor=f4b93f)
![Vercel](https://img.shields.io/badge/Vercel-estático-140a24?logo=vercel&logoColor=f4b93f)

<a href="#qué-incluye"><b>Juegos</b></a>&nbsp;&nbsp;&nbsp;
<a href="#cómo-se-juega-con-salas"><b>Salas con QR</b></a>&nbsp;&nbsp;&nbsp;
<a href="#cómo-correrlo-en-local"><b>Correrlo en local</b></a>&nbsp;&nbsp;&nbsp;
<a href="https://tinki-play.vercel.app"><b>Abrir la app</b></a>

</div>

---

## Contenido

- [Sobre TinkiPlay](#sobre-tinkiplay)
- [Qué incluye](#qué-incluye)
- [Stack](#stack)
- [Estructura del repositorio](#estructura-del-repositorio)
- [Cómo correrlo en local](#cómo-correrlo-en-local)
- [Dónde cambiar el contenido](#dónde-cambiar-el-contenido)
- [Flujo de trabajo](#flujo-de-trabajo)
- [Despliegue](#despliegue)
- [Estado del proyecto](#estado-del-proyecto)

## Sobre TinkiPlay

TinkiPlay reúne los juegos clásicos de previa en una sola app: se registran los jugadores en el orden en que están sentados y la app reparte turnos, cartas y castigos en sentido horario. Funciona sin internet en el modo de un celular y, con internet, abre salas para que cada amigo juegue desde su teléfono.

> Hecho para divertirse en grupo. Tomen con responsabilidad: cualquier "toma" se puede cambiar por un reto o un sorbo de agua.

### Identidad de marca

Concepto: **mesa de cartas nocturna**, fieltro morado profundo con acentos de casino.

| | Color | Uso |
|---|---|---|
| ![#140a24](https://img.shields.io/badge/-%20%20%20%20%20-140a24?style=flat-square) | `#140a24` felt-deep | Fondo principal |
| ![#1c1030](https://img.shields.io/badge/-%20%20%20%20%20-1c1030?style=flat-square) | `#1c1030` felt | Fondo y `theme-color` de la PWA |
| ![#271a42](https://img.shields.io/badge/-%20%20%20%20%20-271a42?style=flat-square) | `#271a42` panel | Tarjetas y paneles |
| ![#f4b93f](https://img.shields.io/badge/-%20%20%20%20%20-f4b93f?style=flat-square)![#ffd27a](https://img.shields.io/badge/-%20%20-ffd27a?style=flat-square) | `#f4b93f` gold · `#ffd27a` gold-soft | Acento principal, botones y "Play" del logo |
| ![#ff4d6d](https://img.shields.io/badge/-%20%20%20%20%20-ff4d6d?style=flat-square) | `#ff4d6d` ember | "Toma", alertas y el play del isotipo |
| ![#38d996](https://img.shields.io/badge/-%20%20%20%20%20-38d996?style=flat-square) | `#38d996` mint | Éxito y "Yo nunca nunca" |
| ![#f6f0e4](https://img.shields.io/badge/-%20%20%20%20%20-f6f0e4?style=flat-square) | `#f6f0e4` paper | Cartas |

> Los colores salen de los tokens de `styles.css` (`:root`); el isotipo y los íconos, de `icons/`. Los títulos usan **Bricolage Grotesque** (licencia OFL), auto-alojada en `fonts/` para funcionar 100 % offline.

## Qué incluye

| Juego | Cómo se juega |
|---|---|
| **Tinki Party** | El tablero de la previa, como Mario Party: de 2 a 8 fichas peruanas (huaco erótico, cabeza clava, mototaxi, combi, llama, carretilla, rata con terno y cuy) recorren la Ruta Tinki con dado. Las azules dan soles, las rojas quitan soles y te hacen tomar, y hay eventos (Temblor, Huaico, Pollada…), la rata con terno, la ruleta loca, atajos de 5 soles y las últimas 5 rondas. Con 20 soles compras el vaso; gana quien junte más vasos en 12 rondas (o 6). Con sala cada uno tira desde su celular; sin sala se pasa el celular. |
| **Todito** | Cartas J · Q · K · A: toma el de tu izquierda, el de tu derecha, tú, o eliges a quién. |
| **Todito Party** | 8 cartas: suma 2 (mujeres), 3 (hombres), 4 (todos) y 5 (pones una regla hasta tu próximo turno). |
| **Yo nunca nunca** | 100 frases sin repetir hasta agotarlas; confiesa o toma. |
| **Quién es más probable** | 100 frases; el grupo apunta y toma el elegido. |
| **Carta mayor** | Números del 1 al 100: ¿el siguiente es mayor, menor o igual? Fallar es 1 sorbo. Si aciertas, pasas turno o sigues la racha: fallar en racha son 2 sorbos y 3 aciertos seguidos te dejan mandar 2 sorbos. Atinarle al Igual también manda 2. |
| **Papa Caliente** | Sale una categoría y se enciende la papa: di algo de la categoría y pasa el celular. Explota entre 15 y 45 segundos (no se sabe cuándo; el tic-tac se acelera). Quien la tiene toma un fondito o un shot. |
| **Reto, Verdad o Shot** | Por turnos: eliges verdad (pregunta incómoda) o reto (acción rápida). Si no quieres, botón rojo: shot. |
| **Toman los que…** | Un toque, una condición al toque: "Toman los que tengan iPhone", "Toma el último en tocarse la nariz". |
| **Carta mayor party** | Con sala: cada uno recibe una carta tapada, puede cambiarla a ciegas 2 veces y toca Listo. Cuenta 3, 2, 1: la más baja toma; si hay empate, desempate. |
| **TinkUNO** | Con sala, de 2 a 10: cada uno ve su mano en su celular. Mismo color o número, con Salta, Reversa, Color, +2 y +4; los vasos de la carta son los sorbos. El que se queda con más cartas toma un shot. |
| **Golpeado** | Con sala, de 2 a 6: jalas o robas y botas hasta armar tus 7 cartas en tríos y escaleras. Lo que armas al robar queda en la mesa y a otros les sirve para conectar. Los perdedores toman un shot y el ganador se lleva un premio. |
| **21 (Blackjack)** | Con sala, de 2 a 8 contra la banca, que la maneja la app. Apuestas de 1 a 3 sorbos y pides, te plantas o doblas. Si pierdes los tomas; si ganas los repartes. |

- **Modo Regla global**: se activa en el menú. Cada 5 turnos, en cualquier juego, sale una regla para todos ("Prohibido decir sí o no", "Solo se toma con la izquierda"). Dura 10 minutos o hasta la siguiente; el botón de la estrella la muestra o saca otra.
- **Modo picante +18 y Fueguito**: se prende desde el menú o con el Fueguito, el botón de llama en la cabecera de Yo nunca nunca y Quién es más probable. Siempre pide confirmar la edad. En esos dos juegos el mazo cambia al toque y sale una carta picante más o menos cada dos, marcada con una llamita: preguntas sobre crushes, ex, secretos y atracción dentro del grupo, pensadas para que los amigos se conozcan mejor, con doble sentido y nada explícito. También suma cartas a Reto/Verdad/Shot, Toman los que, Papa Caliente y las reglas. Nadie está obligado: cualquiera puede pasar tomando y los retos con contacto son solo si la otra persona acepta. En la sala online solo el anfitrión lo prende y los invitados ven la llamita. Se apaga al cerrar el navegador.
- **Jugadores en orden de asiento**: se guardan en el navegador, se reordenan y el turno pasa a la izquierda.
- **Multijugador con QR**: el celular del anfitrión es la sala; los amigos escanean el QR o escriben un código de 5 letras. Cada uno juega su turno, **vota en vivo** en "Quién es más probable" y marca "Yo sí lo hice" en "Yo nunca nunca". Se reconecta solo si alguien recarga.
- **PWA instalable**: ícono en la pantalla de inicio, pantalla completa, modo sin conexión y aviso de nueva versión.

### Cómo se juega con salas

<p align="center">
  <img src="assets/readme/flujo.svg" alt="Cuatro pasos: 1, crear sala, el anfitrión pone su nombre; 2, escanear el QR o escribir el código; 3, jugar tu turno, sacas carta o adivinas; 4, votar en vivo y ver quién toma." width="100%" />
</p>

<details>
<summary>Pasos en texto</summary>

1. **Crear sala**: en la pantalla de jugadores, el anfitrión toca "Crear sala" y pone su nombre.
2. **Escanear el QR**: cada amigo lo escanea con la cámara o toca "Unirme" y escribe el código de 5 letras. Si el anfitrión agregó su WiFi, la sala muestra antes otro QR para entrar a la misma red, donde el juego va más fluido.
3. **Jugar tu turno**: en Todito sacas carta, eliges quién toma o pones la regla; en Carta mayor adivinas mayor, menor o igual y decides si sigues la racha.
4. **Votar en vivo**: en "Quién es más probable" todos votan y se revela quién toma; en "Yo nunca nunca" marcas "Yo sí lo hice".

</details>

### Modo tele

Desde una compu o un televisor con navegador, **Usar esta pantalla como tele** (o abrir `/?tele`) muestra el QR en grande. La tele no es un jugador: todos entran con su celular y lo usan de control. El primero que entra tiene el control: elige el juego y maneja lo que en una sala normal toca el anfitrión; si se va, pasa al siguiente. En la tele, espacio aprieta el botón principal y Esc vuelve. Los minijuegos también salen ahí: la tele muestra el mapa y cada celular pasa solo a su control, sin escanear otra vez.

### Tinki Party en 3D

Hay tres tableros: Ruta Tinki, una isla con costa, sierra y selva; Lima de noche; y Vuelta al Perú, un viaje con curvas y alturas por Lima, Nazca, Cusco, la selva, el Huascarán y Trujillo. En la tele llena toda la pantalla y los celulares muestran solo los controles; sin tele, también se ve en 3D en el celular (un toque aleja o acerca la cámara). Si el equipo no puede con el 3D, vuelve solo el tablero 2D. Las reglas están en `tablero.js`; `tablero3d.js` solo dibuja.

### Minijuegos 3D de Tinki Party

Salen al final de cada ronda junto a los de siempre, sin repetirse hasta que salgan todos. Cada uno vive en su archivo `mg-*.js` con sus reglas, su control y su escena; `mg-base.js` explica cómo agregar otro.

| Juego | Cómo se juega |
|---|---|
| **Sirve la chela** | Mantienes apretado y sueltas en la línea. El más cercano gana; el más lejano y los que derraman toman. |
| **¿Cuánto cuesta?** | Tres productos peruanos: cada uno pone su precio en secreto. El más cercano gana y el más lejano toma. Los precios se editan en `precios.js`. |
| **Que no te chape el huaico** | Cinco carriles y piedras que avisan con su sombra, cada vez más rápido. El último en pie gana; el primero en caer toma. Necesita un celular por persona. |
| **Carrera de combis** | Acelerar y frenar: para en los paraderos, cuidado con baches y semáforos. Cobran las primeras y toma la última. Necesita un celular por persona. |
| **Jala la soga** | Dos equipos al azar; se jala tocando al ritmo. El equipo que pierde cae al barro y toma. Desde 4 fichas y con un celular por persona. |
| **Tumba la torre** | Por turnos, sacas bloques de la chakana parando la aguja en verde. Al que se le cae toma y paga. También con un solo celular. |

## Stack

| Capa | Tecnología |
|---|---|
| Interfaz | HTML, CSS y JavaScript sin framework ni build |
| Multijugador | [PeerJS](https://peerjs.com) 1.5.5 (WebRTC) y [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 2.0.4, servidos desde `vendor/` |
| Offline | Service worker (`sw.js`) y `manifest.webmanifest` |
| Hosting | Vercel, sitio estático |

<p align="center">
  <img src="assets/readme/arquitectura.svg" alt="Arquitectura del multijugador: dos celulares invitados envían por WebRTC su carta, voto o confesión al celular anfitrión, que guarda el estado del juego con script.js y multiplayer.js y devuelve una foto en vivo a cada invitado y el resultado de votos y confesiones. El servidor público de PeerJS solo sirve para que los celulares se encuentren." width="100%" />
</p>

<details>
<summary>Arquitectura en texto</summary>

| Pieza | Qué hace |
|---|---|
| Celular anfitrión | Corre el juego (`script.js`), guarda el estado, valida cada acción y envía una "foto" del juego a los invitados (`multiplayer.js`). |
| Celular invitado | Se une con QR o código, muestra la foto en vivo y envía sus acciones: carta, elección, regla, voto o confesión. |
| WebRTC (PeerJS) | Canal directo entre celulares; si están en el mismo WiFi, el tráfico va por la red local. |
| Enlace directo | Con Supabase, cada celular intenta además un canal WebRTC con el anfitrión. En la misma WiFi las jugadas dejan de pasar por internet; si no se puede o se corta, sigue por Supabase solo. Para entrar a la sala siempre hace falta internet. |
| Servidor público de PeerJS | Solo presenta a los celulares al inicio; no ve las jugadas. |

</details>

El anfitrión es la única fuente de verdad: envía una "foto" del juego a los invitados y valida sus acciones. El servidor de PeerJS solo presenta a los celulares; las jugadas viajan entre ellos.

## Estructura del repositorio

```text
.
├── index.html             # Todas las pantallas (jugadores, menú, juegos, sala, invitado)
├── styles.css             # Tokens de marca y estilos
├── script.js              # Lógica de los juegos en un solo celular
├── toma.js                # Resultado en grande: quién toma y cuánto
├── menu.js                # Pestañas del menú y crear sala desde un juego
├── tele.js                # Modo tele: QR en grande, control del capitán y teclado
├── navegacion.js          # Botón atrás del celular y pantalla encendida al jugar
├── multiplayer.js         # Salas, QR, sincronización y votos en vivo
├── asientos.js            # Un celular, varios jugadores: a quién le toca y "pásale el celular"
├── sonido.js              # Sonidos generados en el momento y botón de silencio
├── sala.js                # Sumar gente sin salir del juego: QR, enlace y nombres
├── mesa.js                # Mesa de cartas compartida: gira sola, montón, mano y rivales
├── tinkuno.js             # TinkUNO: reglas, mano privada y mesa
├── golpeado.js            # Golpeado: reglas, mano privada y mesa
├── blackjack.js           # 21: apuestas en sorbos, turnos y banca
├── carta-party.js         # Carta mayor party: cartas tapadas, cuenta y desempate
├── picante.js             # Modo picante +18: cartas extra y aviso de edad
├── tablero.js             # Tinki Party: motor del tablero, turnos, casillas y vista
├── tablero3d.js           # Tinki Party en 3D: isla, cámara, dado y animaciones (three.js)
├── tablero3d-fichas.js    # Las 8 fichas y el paisaje, modelados con formas simples
├── frases.js              # Frases propias del grupo
├── escaner.js             # Lector de QR dentro de la app (cámara)
├── wifi.js                # QR del WiFi en la sala: la clave no sale del anfitrión
├── corcho3d.js            # Escena 3D del Cañón de corchos
├── mg-base.js             # Base de los minijuegos 3D de Tinki Party: cuenta 3-2-1, control y escena
├── mg-chela.js            # Sirve la chela
├── mg-cuesta.js           # ¿Cuánto cuesta?
├── precios.js             # Productos y precios referenciales de ¿Cuánto cuesta?
├── tablero-data.js        # Tableros: casillas y atajos de Ruta Tinki y Lima de noche
├── tablero/               # Tablero SVG, vaso y las 8 fichas peruanas
├── party-decks.js         # Mazos de Papa Caliente, Reto/Verdad/Shot, Toman los que y reglas
├── party-games.js         # Papa Caliente, Reto/Verdad/Shot, Toman los que y modo Regla global
├── yo-nunca-nunca.js      # Frases de "Yo nunca nunca"
├── mas-probable.js        # Frases de "Quién es más probable"
├── pwa.js                 # Registro del service worker, instalar y actualizar
├── sw.js                  # Caché offline (CACHE_VERSION)
├── manifest.webmanifest   # Nombre, colores e íconos de la PWA
├── vercel.json            # Cabeceras de sw.js y del manifest
├── icons/                 # Íconos de la app, favicon e isotipo
├── cards/                 # Baraja de marca (SVG); normal/ sin cinta de efecto
├── fonts/                 # Bricolage Grotesque (OFL) para los títulos
├── vendor/                # PeerJS y qrcode-generator (MIT)
└── assets/readme/         # Banner y diagramas animados de este README (SVG)
```

## Cómo correrlo en local

**Requisitos:** un navegador moderno y cualquier servidor estático, por ejemplo [Python 3](https://www.python.org/downloads/) o [Node.js](https://nodejs.org).

### 1. Clonar

```bash
git clone https://github.com/AngelOncoy/TinkiPlay.git
cd TinkiPlay
```

### 2. Servir la carpeta

```bash
python -m http.server 8000      # o: npx serve .
```

Abre `http://localhost:8000`. No hay dependencias que instalar ni paso de build.

> Ábrelo desde `localhost`, no con doble clic en `index.html`: el service worker y el multijugador no funcionan con `file://`.

> Para probar el multijugador con tu celular en la misma red, entra a la IP de tu PC (`http://192.168.x.x:8000`). La cámara y la instalación como app pueden pedir HTTPS; para eso usa la versión de Vercel.

<details>
<summary><strong>Problemas comunes</strong></summary>

| Síntoma | Causa y solución |
|---|---|
| No veo mis cambios | El service worker sirve la versión en caché. Recarga dos veces o, en DevTools → Application, marca "Update on reload". |
| "No encontramos la sala" | El anfitrión cerró la app, se le bloqueó el celular o el código está mal. Que vuelva a abrir la sala. |
| Los celulares no se conectan en un WiFi | Algunas redes (universidad, hotel) bloquean la conexión entre dispositivos. Prueben con datos móviles. |
| El botón "Instalar" no aparece | En iPhone se instala desde Compartir → "Agregar a inicio". En Android aparece cuando el navegador lo permite. |
| No se crea la sala | El emparejamiento necesita internet un momento; revisa la conexión del anfitrión. |

</details>

## Dónde cambiar el contenido

| Qué | Dónde |
|---|---|
| Frases de "Yo nunca nunca" | `yo-nunca-nunca.js` (`YO_NUNCA_STATEMENTS`) |
| Frases de "Quién es más probable" | `mas-probable.js` (`MAS_PROBABLE_STATEMENTS`) |
| Cartas y su significado en Todito | `script.js` (`TODITO_CARDS`, `TODITO_PARTY_CARDS`, `CARD_MEANINGS`) |
| Reglas de Carta mayor (rango, racha) | `script.js` (`CM_STREAK_GOAL`, `randomNumber`) |
| Colores | `styles.css` (`:root`) y `manifest.webmanifest` |
| Íconos de la app | `icons/` |

> Al agregar o quitar frases, el juego vuelve a mostrarlas todas: las ya vistas se guardan en el navegador de cada celular.

## Flujo de trabajo

- **Ramas** desde `master` con prefijo: `feat/`, `fix/`, `docs/`, `refactor/`, `chore/`.
- **Commits** convencionales en inglés (`feat(pwa): …`, `docs: …`).
- **PR** a `master`, asignado a [@AngelOncoy](https://github.com/AngelOncoy) y con `Closes #N` del issue que resuelve.

## Despliegue

Vercel publica `master` como sitio estático en [tinki-play.vercel.app](https://tinki-play.vercel.app); `vercel.json` evita que `sw.js` quede en caché.

> En cada cambio publicado, sube `CACHE_VERSION` en `sw.js` para que los celulares reciban la nueva versión y vean el aviso "Actualizar".

## Estado del proyecto

En uso. Listos: PWA ([#2](https://github.com/AngelOncoy/TinkiPlay/issues/2)), multijugador con QR ([#1](https://github.com/AngelOncoy/TinkiPlay/issues/1)), sistema de marca ([#10](https://github.com/AngelOncoy/TinkiPlay/issues/10)) y Ocho Locos ([#5](https://github.com/AngelOncoy/TinkiPlay/issues/5)).

---

<div align="center">

Desarrollado por **Angel Oncoy**

Proyecto personal. Todos los derechos reservados.

</div>
