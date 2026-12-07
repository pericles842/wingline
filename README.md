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

- **Partida:** 10 vs 10 con 4 bases y 600 tickets.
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
| Caza | 3 misiles guiados al avión fijado (la F es el looping 360°) |
| Artillado | 3 bombas antibuque con gravedad (120 de daño en área). En pantalla un rombo amarillo marca dónde van a caer. También dañan submarinos sumergidos cercanos. |
| Enjambre | 3 pulsos de sonar que revelan los submarinos enemigos en 480 m durante 14 s |

- La IA de los aviones también usa esta munición.
- Bajo la mira se ven las cargas que quedan.

### Pase de diciembre (sonido BF1, barcos voxel, balance naval)

- **Sonido:** solo cambian los disparos (estilo BF1: chasquido + "tat" + golpe grave + clac del mecanismo) y el sonido de baja (golpe grave + "thock" + clanc metálico). Todo lo demás es el sonido original.
- **Explosiones:** la espuma de las estelas tiene su propia reserva de partículas (antes les robaba los bloques a las explosiones y las hacía desaparecer de golpe); la bola de fuego, los restos y el humo duran más y se apagan suavemente.
- **Avisos de bajas:** el aviso central bajó del 16% al 7% de la pantalla (ya no tapa la mira), máximo 2 filas, las bajas seguidas se agrupan en una fila (DOBLE BAJA…), los avisos repetidos se refrescan en vez de apilarse. Killfeed: 4 entradas, 5 s.
- **Barcos voxel:** los cascos se generan en una rejilla de bloques (proa escalonada, fondo en V, submarino redondo) con tono por bloque.
- **Jugabilidad naval:** la cámara gira en cuanto el cursor sale de la mitad central; los barcos de IA cañonean la AA de bases enemigas y las lanchas disparan a aviones bajos.
- **Propósito del destructor:** reabastece a aviones aliados que vuelan bajo cerca (150 m, <120 m de altura): repara 5 HP/s y +1 munición especial cada 9 s.
- **Balance:** submarino (torpedo 140 de daño, recarga 4.2 s, salva 14 s, inmersión 24 s); sonar del destructor 250 m; cargas de profundidad radio 50 y recarga 3.4 s; la AA de IA ya no es casi perfecta (error según distancia y velocidad del avión).

- **Puntería contra aviones (estilo BF1):** el círculo rojo usa anticipación en línea recta, suavizada para que se deslice con el enemigo sin temblar; las balas van exactamente a ese punto. Asistencia al poner el cursor a menos de 48 px del círculo (antes 36); sobre el círculo las armas pueden desviarse unos 30° del morro (antes 26°). La ayuda principal es invisible: las balas del jugador tienen 1,6 m extra de margen contra aviones. Si el enemigo está fuera del alcance de tus balas, el círculo se ve atenuado (el Caza fija a 650 m pero sus balas llegan a 480 m).
- **Submarino sumergido = camuflaje total:** sumergido es invisible e inmune a todo (balas, torpedos, cargas de profundidad, bombas). El sonar del destructor solo detecta submarinos en superficie. Disparar sí te delata: aunque estés sumergido, apareces en el radar y los marcadores enemigos durante unos segundos (≈5 s tras un torpedo, ≈6 s tras la salva) y luego vuelves al anonimato; ese aviso no te hace vulnerable. Solo un **Enjambre** (radar pasivo a 280 m o pulso de sonar) puede detectarte bajo el agua; mientras te tenga detectado, las cargas y las bombas sí te dañan. Al salir a respirar vuelves a ser detectable.
- **Artillado (cañón 37 mm), en prueba:** misma cadencia y balística que el Caza (12 disparos/s, 480 m/s). El daño se reparte entre más disparos para mantener el daño por segundo: 4,5 por disparo (3,2 a aviones, unos 38/s; antes unos 31/s) y unos 7,5 a barcos y torretas (unos 90/s, igual que antes; el destructor mantiene su resistencia extra). Explosión de 4 m (antes 7). Los mínimos de daño por explosión ahora son proporcionales al proyectil.
- **Disparos iguales para todos:** Enjambre y Artillado usan la balística del Caza (480 m/s, dispersión 0.008). Cada avión mantiene su daño y su cadencia.
- **Giroscopio (avión):** minimalista, abajo en el centro y sin tarjeta: anillo fino, línea de horizonte (gira con la inclinación y sube o baja con el cabeceo) sobre un tinte oscuro muy suave, dos marcas de cabeceo a ±20°, el símbolo del avión, un punto amarillo de inclinación y el rumbo debajo. En los barcos, una brújula en cinta con las bases A–D.
- **Enjambre más ágil:** el tonel (Q / E) se recarga en 1,3 s (el resto de aviones, 2,6 s).
- **Bots más humanos:** cada piloto tiene su altura de crucero (110–300 m; techo 360 m), mandos suavizados, un ligero deambular y decisiones cada 1,4–2,7 s. Uno de cada tres patrulla libre entre bases buscando combate; capturar pesa menos y a las bases tranquilas no se lanzan en picado.
- **Barcos de la IA más humanos:** cambian de rumbo con menos frecuencia (cada 2,6–4,2 s), timón y máquinas suavizados (mantienen el rumbo en vez de corregir sin parar), un ligero deambular alrededor de su destino y un tiempo de reacción de 0,7–1,6 s antes del primer disparo a un objetivo nuevo.
- **Mapa más amplio:** las bases A–D pasan de ≈330 m a ≈530 m del centro; los portaaviones capturables y los de origen se alejan con ellas, para que ninguno quede encima de una zona de captura.
- **Partidas más largas:** 600 puntos de victoria (tickets) por equipo, antes 400; la fase final empieza a 150.
- **Artillado:** vida 120 → 100.
- **Gráficos en modo rápido por defecto** (resolución 1×, sin postproceso); con G se pasa a Alto.
- **Bug del cuadrado negro:** los cubos opacos de humo y restos que quedaban pegados a la cámara tapaban la pantalla; ahora se encogen y desaparecen al acercarse a ella.
- **Las balas van al cursor:** (A) las armas convergen a la distancia real de lo que hay bajo el cursor (el enemigo fijado, medido a lo largo de la línea del cursor desde la cámara, o el mar), no a 360 m fijos, así que desaparece la paralaje entre la cámara y las alas. (B) Las armas del jugador pueden apuntar hasta 45° del morro (antes 26°), así que al mover el cursor a un lado las balas siguen yendo a él mientras el avión gira. Medido: con un enemigo a 200 m y el cursor a ~38° del morro, el error pasa de ~55 m a 0 m.
- **Las balas heredan la velocidad del avión:** antes salían a velocidad fija y la ráfaga se quedaba atrás del avión en movimiento (unos 42 m cada medio segundo a velocidad de crucero). Ahora la velocidad del avión se suma a la de la bala, y el disparo y el círculo de anticipación la compensan para que las balas lleguen al punto del cursor. Medido en vuelo: pasan a 0,3–0,6 m del punto apuntado.
- **Ambiente aleatorio por partida:** cada partida sortea Día (el original), Otoño al atardecer (cielo dorado, sol bajo, árboles naranja y rojo, hierba ocre) o Noche (más oscura, luna, mar nocturno). El mundo se repinta en vivo, islas y árboles incluidos, sin recargar. De noche las explosiones y los fogonazos cercanos iluminan el entorno (4 luces de explosión más 2 de fogonazo; de día solo 1, como antes).
- **Música original (`src/game/music.js`):** tema épico de batalla en Re menor a 112 BPM (Rem–Si♭–Fa–Do): tambores de guerra, timbales, cuerdas en ostinato y sostenidas, metales heroicos y coro, con una reverberación de sala propia. Todo se sintetiza en vivo; arranca con el primer clic, baja en combate y la tecla M la silencia.
- **Caza: F = Looping 360°** (antes era un impulso de velocidad): endereza las alas y hace un looping vertical completo en ~2,1 s. Termina con el mismo rumbo, cabeceo y altura con los que empezó, y la cámara gira con el avión al pasar boca abajo. Recarga de 6,5 s. Los bots Caza lo usan para quitarse a un enemigo de la cola cuando les disparan.
- **Nubes altas:** la capa alta pasa de 8 a 12 nubes, algo más grandes y a 240–300 m, para poder volar por encima de ellas (techo 420 m).
- **Bots: combate vertical y dificultad −2:** en combate y patrulla eligen cada 3–7 s subir (+90–180 m), picar (−60–130 m) o nivelarse, y entran en ello suavemente. Son menos precisos: el doble de error al apuntar, anticipación más corta, ráfagas más cortas con pausas más largas, reacción más lenta, misiles con menos frecuencia y menor distancia para entrar en combate.
- **Rendimiento (HUD):** el canvas del HUD no usa `shadowBlur` (era la causa de la caída de ~60 a ~30 FPS); el contraste del texto se hace con un contorno fino. Los círculos del panel solo se repintan cuando su valor cambia al menos un 1 %. En la misma escena de prueba se pasó de 22–24 a 60 FPS.
- **Rendimiento (agua):** la distancia a la costa se precalcula al cargar en una textura de 256×256; el shader del agua solo hace el cálculo exacto cerca de la orilla, en vez de recorrer 32 formas en cada píxel.
- **Vida de los aviones:** Caza 70 (antes 58), Enjambre 64 (antes 72), Artillado 100.
- **Marcadores de base:** fondo oscuro con borde blanco fino (estilo del menú), letra en el color del dueño y barra de color debajo.
- **Panel inferior derecho con círculos:** las barras del avión y del barco ahora son indicadores circulares. La vida/casco es el círculo grande; velocidad/máquinas, impulso/turbo, armas y oxígeno son círculos pequeños con su estado al lado. Sin recuadro: el contraste lo da un degradado desde el borde inferior de la pantalla (el mismo lenguaje que el menú), más un disco oscuro detrás de cada círculo y avisos en tarjetas con borde blanco fino.
### Cómo funciona la puntería de Wingline (y en qué se diferencia del estándar)

Wingline es un juego **casual**, para echar una partida y pasarlo bien, no para dedicarle horas a aprender a pilotar. Por eso la puntería es **híbrida**: toma lo estándar de los juegos de aviones y le añade una ayuda de shooter.

**Lo que es igual que en los juegos de aviones (War Thunder Arcade, World of Warplanes, Battlefield):**

- **El ratón dirige el avión:** el cursor marca hacia dónde quieres ir y el avión gira solo hacia él.
- **Las balas heredan la velocidad del avión:** la ráfaga viaja con el avión y no se queda atrás.
- **Círculo de anticipación** sobre el enemigo fijado, que marca dónde disparar.

**Lo que es propio de Wingline ("jugabilidad libre"):**

- **Las armas giran hacia el cursor**, hasta **45° del morro**. Las balas van donde pones el ratón aunque el avión todavía apunte a otro lado; se apunta como en un shooter.
- Las armas convergen a la **distancia real** de lo que hay bajo el cursor (el enemigo fijado o el mar), así que no hay paralaje entre la cámara y las alas.
- El disparo **compensa la velocidad del propio avión**, así que las balas llegan al cursor también en movimiento.
- Ayudas invisibles: las balas del jugador tienen **1,6 m extra de margen** contra aviones, y la ayuda de puntería se activa al poner el cursor sobre el círculo rojo.

**Cómo es el estándar ("armas fijas al morro"):**

- Las armas van **fijas al morro**: las balas salen siempre recto desde el avión.
- La mira es un punto fijo delante del morro, separado del cursor. Para acertar hay que **colocar el avión**, poniendo el morro por delante del enemigo.
- Es más difícil al principio y premia pilotar: los duelos son persecuciones.

| | Wingline (libre) | Estándar (armas fijas al morro) |
|---|---|---|
| Curva de aprendizaje | Corta: se apunta con el ratón | Larga: hay que aprender a colocar el avión |
| Qué premia | Apuntar rápido | Pilotar y maniobrar |
| Sensación | Shooter aéreo arcade | Simulador arcade |
| Bots | Disparan siempre hacia su morro (como el estándar) | Igual |

### Pendiente o ideas

- Afinar los números del balance jugando.
- **Modo de puntería "estándar" opcional (idea a futuro):** añadir en Ajustes un selector *Puntería: Libre / Estándar*. En el modo estándar las armas irían fijas al morro (o con un cono pequeño, de unos 10–15°), la mira se fijaría delante del morro en la distancia de convergencia y el cursor quedaría solo como punto de dirección. La jugabilidad libre seguiría siendo la predeterminada. Ya se probó una versión ("convergencia", tecla V) y se retiró para mantener el juego sencillo; si se recupera, debería ser opcional y estar en Ajustes, no en una tecla.

## Estructura

| Archivo | Contenido |
|---|---|
| `src/game/engine.js` | Bucle principal, cámara, entrada, daño, tickets, despliegue de unidades |
| `src/game/world.js` | Islas, bases, portaaviones, océano, nubes, cielo |
| `src/game/aircraft.js`, `classes.js`, `ai.js` | Aviones, clases y su IA |
| `src/game/naval.js` | Destructor, barcos, submarinos, torpedos, cargas de profundidad |
| `src/game/weapons.js`, `effects.js` | Proyectiles (incluye bombas) y partículas |
| `src/game/hud.js` | HUD, menú de selección de unidad, panel naval |
