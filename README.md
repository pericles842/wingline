# Wingline

Juego de combate aéreo y naval voxel **10 vs 10** con conquista de bases (A, B, C, D), hecho con Three.js + Vite.

## Jugar en local

```bash
npm install
npm run dev
```

## Controles

Al empezar (y al morir o pausar) eliges qué vas a comandar: **Avión**, **Destructor** (capitán o artillero), **Barco** o **Submarino**.

### Avión

| Tecla | Acción |
|---|---|
| Ratón | Apuntar |
| Clic | Disparar |
| Clic derecho | Munición especial de la clase: 3 cargas, se recargan en el portaaviones |
| F | Habilidad de clase |
| W / S | Velocidad |
| A / D | Alabeo |
| Q / E | Tonel |
| Shift | Impulso |
| Tab | Marcador |
| Esc | Menú |

### Barcos

| Tecla | Acción |
|---|---|
| W / S | Máquinas (la velocidad se mantiene al soltar) |
| A / D | Timón |
| Ratón | Apuntar |
| Clic | Disparar |
| F / clic derecho | Cargas de profundidad (destructor) |
| Shift | Sumergir o emerger (submarino) |
| Q / E, o el cursor en el borde de la pantalla | Girar la cámara |

---

## Contexto del desarrollo (qué se hizo y por qué)

### Gráficos

Lo que ya no es como antes:

- **Iluminación y sombras:** sol con sombras de 4096 px, luz hemisférica y cielo con halo solar.
- **Postproceso:** bloom suave, solo en lo que supera el valor 1.0, y MSAA (antialiasing).
- **Agua:** shader con zonas poco profundas, espuma en la costa, destellos del sol y sombras de nubes sobre el mar.
- **Nubes:** se mantuvo el estilo voxel translúcido original, pero ahora hay más, con variaciones (1–3 lóbulos, nubecillas satélite, tamaños distintos) y con sombra.
- **Aviones:** modelos rediseñados, bonitos y legibles, sin buscar realismo. Se quitó el punto blanco "neón" (estrobo de cola y brillo del escape).
- **Bases:**
  - plataforma, mástil con barra de progreso, bandera con la letra y torreta;
  - se conservó la decoración de las islas.
- **Partículas:** explosiones, humo, salpicaduras y chispas mejoradas, con brillo moderado. Al usuario no le gustan los efectos tipo neón.

Lo que se mantiene igual:

- Los **sonidos** son los originales. Se probaron otros, no gustaron y se restauraron.

### Proyectiles por clase (sin neón)

- **Caza:** balas trazadoras con chispas amarillas.
- **Enjambre:** pulsos verde lima visibles.
- **Artillado:** cañón de 37 mm con estela de humo e impacto con explosión compacta. Es potente, pero no exagerado.

### Mira y cámara

Lo que ya no es como antes:

- **Mira:** es la mira redonda original, pero ahora se abre suavemente al disparar.
- **Tonel (Q / E):** el giro es más suave, acelera y frena. Su duración como esquive no cambió.
- **Kill-cam:** al morir, la cámara sigue al que te derribó.

Lo que se mantiene igual:

- Los indicadores rojos de dirección de daño.
- Los puntos que aparecen al alejar la mira.

### Mapa y balance

- **Partida:** 10 vs 10 en un mapa más compacto, con 4 bases y 400 tickets.
- **Captura de bases:** radio de captura reducido a **115** y radio en que los derribos ayudan a capturar reducido a **185**, para dejar espacio a las tropas navales.
- **Clases rebalanceadas, manteniendo su identidad:**

| Clase | Vida | Daño | Cadencia |
|---|---|---|---|
| Caza | 58 | 9.5 | 12 |
| Enjambre | 72 | 12.5 | — |
| Artillado | 120 | 24 + splash | — |

### Fuerzas navales (`src/game/naval.js`)

**Por equipo:**

| Unidad | Cantidad | Detalle |
|---|---|---|
| Aviones | 10 | — |
| Destructor | 1 | 2 puestos (ver abajo) |
| Barcos | 4 | Solo cañón de cubierta, **sin antiaérea automática** |
| Submarinos | 2 | Torpedos; sumergidos son invisibles para radar y marcadores e inmunes a las balas; oxígeno limitado |

**Puestos del destructor:** el jugador elige uno y la IA ocupa el otro.

- **Capitán:** conduce, dispara los cañones principales y lanza cargas de profundidad.
- **Artillero:** maneja la antiaérea.

**Sonar del destructor:** detecta los submarinos enemigos que pasan a menos de 190 m.

**Vida y daño:**

| Unidad | Vida | Arma |
|---|---|---|
| Destructor | 480 | — |
| Barco | 190 | — |
| Submarino | 160 | Torpedo de 135 de daño |

- Las ametralladoras de los aviones hacen el 40% del daño a los cascos.

**Tickets al hundir:**

| Unidad | Tickets |
|---|---|
| Destructor | 8 |
| Submarino | 4 |
| Barco | 3 |

**Reaparición:**

| Unidad | Tiempo |
|---|---|
| Barco | 18 s |
| Submarino | 24 s |
| Destructor | 32 s |

- Los barcos reaparecen junto al portaaviones de su equipo.

**IA naval:**

- Patrulla las aguas de las bases.
- Se enfrenta a barcos enemigos y esquiva las islas.
- Los submarinos se sumergen cuando hay amenazas y salen a respirar cuando está tranquilo.

**Aviones de la IA contra barcos:** hacen pasadas de ataque contra barcos enemigos, sobre todo el Artillado.

### Munición especial de los aviones (clic derecho)

- Cada avión lleva **3 cargas**.
- Solo se recargan al **aterrizar en el portaaviones** o al reaparecer.
- La habilidad de clase sigue en **F**.

| Clase | Clic derecho |
|---|---|
| Caza | 3 misiles guiados al avión fijado |
| Artillado | 3 bombas antibuque con gravedad (120 de daño en área). En pantalla un rombo amarillo marca dónde van a caer. También dañan submarinos sumergidos cercanos. |
| Enjambre | 3 pulsos de sonar que revelan los submarinos enemigos en 480 m durante 14 s |

- La IA de los aviones también usa esta munición.
- Bajo la mira se ven las cargas que quedan.

### Pendiente o ideas

- Los barcos no capturan bases (por ahora solo combaten).
- El marcador (Tab) solo cuenta las bajas hechas en avión.
- Afinar los números del balance jugando.

## Estructura

| Archivo | Contenido |
|---|---|
| `src/game/engine.js` | Bucle principal, cámara, entrada, daño, tickets, despliegue de unidades |
| `src/game/world.js` | Islas, bases, portaaviones, océano, nubes, cielo |
| `src/game/aircraft.js`, `classes.js`, `ai.js` | Aviones, clases y su IA |
| `src/game/naval.js` | Destructor, barcos, submarinos, torpedos, cargas de profundidad |
| `src/game/weapons.js`, `effects.js` | Proyectiles (incluye bombas) y partículas |
| `src/game/hud.js` | HUD, menú de selección de unidad, panel naval |
