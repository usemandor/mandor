# Plan 04 — Importar es una lista de documentos y una cola que se puede dejar atrás

## Contexto

- **El diálogo está hecho para un documento.** `packages/exchange/src/import/components/dialog/ImportDialog.tsx`
  pasa de la zona de soltar a un árbol de endpoints con su resumen. Con 28 documentos no hay dónde
  verlos, y elegir endpoints al importar no lo pide nadie: el usuario lo descartó.
- **La ventana espera mirando.** `useImportFlow` (`packages/exchange/src/import/hooks/useImportFlow.ts:129`)
  tiene el diálogo abierto mientras se escribe, y no hay forma de seguir trabajando.
- **Un fallo es un aviso que se va.** `fail` (`useImportFlow.ts:79`) lo dice en un toast y lo guarda en la
  consola; de qué archivo, no se ve.
- **Se recarga a mano.** `onImported` y `notifyImported` (`packages/exchange/src/import/lib/imported-signal.ts`)
  avisan a cada vista. Desde el [plan 02](02-cola-de-importar.md) main empuja `repo:changed`, y las vistas
  ya lo escuchan.

## Decisiones base

- **La lista es de documentos.** Una fila por archivo o carpeta reconocida: casilla, nombre, lo que pasa
  con él. Sin árbol de endpoints.
- **Importar cierra el diálogo.** Lo que sigue lo cuenta una tarjeta sobre la barra de estado, que se puede
  ocultar. La app no se bloquea en ningún momento.
- **Las filas son de la ventana, no del diálogo ni del workspace.** Cerrar el diálogo sin importar las
  olvida; una vez en la cola, siguen aunque se cambie de workspace u origen. `reading`, `ready` y
  `unreadable` son del diálogo; `waiting`, `running`, `done` y `failed`, de la tarjeta. Lo que «Detener»
  quita de la espera vuelve al diálogo y se ve al reabrirlo.
- **Lo que falla se queda.** La tarjeta se va sola cuando todo entró. Si algo no entró, queda solo eso, con
  su motivo y «Reintentar». No hay informe, ni aviso al terminar.
- **Nada se apaga.** «Importar» sin nada marcado cierra: no había nada que hacer. Con filas que todavía
  se leen, el botón lleva el anillo y empieza todo junto cuando termina la última; cerrar lo cancela.
- **Las pérdidas van en su fila.** Un botón de nota que abre un globo con cada una. Los scripts que esperan
  aprobación son una nota más y el aviso de hoy desaparece.

## No entra aquí

- Exportar: [plan 05](05-dialogo-de-exportar.md). Reutiliza la tarjeta y las medidas de aquí.
- Cambiar el campo de curl: ya está y se queda en su sitio, el primero del estado vacío de Request.

## Librerías antes que código

Sin dependencias nuevas. Lista larga: `useRowWindow` de `ui`. Diálogo, select, casilla, globo, anillo y
buscador: los de `ui`.

## Las dos apps

| Pieza                           | Dónde vive  | Quién la usa                                |
| ------------------------------- | ----------- | ------------------------------------------- |
| Lista, diálogo, tarjeta, estado | `exchange`  | las dos                                     |
| Formatos que se nombran         | cada app    | la suya: son los de la tabla de diferencias |
| Campo de curl                   | `apps/sync` | Request: Realtime no tiene curl             |

## Criterios de entrada

La tarjeta nace en `exchange` y la montan las dos apps en el mismo commit.

### [x] Fase 1: La ventana sabe qué documentos hay y cómo va cada uno

**Objetivo.** Las filas que empuja main se ven en la ventana, ordenadas y con sus palabras.

```check
file packages/exchange/src/import/import-rows-store.ts
tested packages/exchange/src/import/import-rows-store.ts
file packages/exchange/src/import/lib/document-groups.ts
tested packages/exchange/src/import/lib/document-groups.ts
file packages/exchange/src/import/lib/problem-words.ts
tested packages/exchange/src/import/lib/problem-words.ts
```

**Reglas.**

- El store es de la ventana (`// store-scope: window`): filas por id en el orden de main, lo marcado, y la
  manera de cada una (`update` si no se tocó). Pide `import:rows` al montarse: una ventana recargada
  recupera lo que había.
- Una fila entra marcada. La que no se puede leer no tiene casilla.
- Grupos: primero «No se puede leer»; después uno por formato, en el orden de la app. Una carpeta suelta
  dentro del grupo de su formato. Los entornos y globales van en el grupo de su formato, después de las
  colecciones.
- El motivo sale de una tabla `code → mensaje` tipada; un código sin fila no compila. `detail` no se pinta en
  la fila: va en el globo y a la consola.

Textos nuevos (es), sin rutas ni palabras de git:

| Código            | Se lee                                                     |
| ----------------- | ---------------------------------------------------------- |
| `cut`             | JSON cortado en la línea 812 · YAML cortado en la línea 40 |
| `broken`          | JSON con un error en la línea 12                           |
| `unknown`         | No es de ningún formato que Mandor lea                     |
| `newer`           | Lo escribió una versión más nueva de Mandor                |
| `other-app`       | Es de Mandor Realtime · Es de Mandor Request               |
| `refused`         | OpenAPI no acepta este documento                           |
| `too-big`         | Pasa de 256 MB                                             |
| `too-slow`        | Tardó demasiado en leerse                                  |
| `too-much-memory` | Necesita más memoria de la que hay                         |
| `locked`          | Otro programa tiene abierto el archivo                     |
| `missing`         | El archivo ya no está                                      |
| `no-room`         | No queda espacio en el disco                               |
| `workspace-gone`  | El workspace ya no está                                    |
| `failed`          | No se pudo guardar                                         |

El tope de una tanda (1 GB en total) no es de una fila: `add` contesta el fallo `import-too-large` y se
dice en la hoja, donde estaba la zona de soltar o sobre la lista: «Pasa de 1 GB en total: añade menos a la
vez».

**No hacer.** Pintar nada todavía ni borrar el flujo viejo.

**Cierre.** Pruebas del store con empujes fuera de orden, filas que se van y una ventana que se recarga.

### [x] Fase 2: El diálogo es esa lista

**Objetivo.** Soltar una carpeta enseña sus documentos en el momento, se marca lo que entra y se importa.

```check
file packages/exchange/src/import/components/list/DocumentList.tsx
tested packages/exchange/src/import/components/list/DocumentList.tsx
file packages/exchange/src/import/components/list/DocumentRow.tsx
tested packages/exchange/src/import/components/list/DocumentRow.tsx
no-file packages/exchange/src/import/components/dialog/ImportSummaryCard.tsx
no-file packages/exchange/src/import/lib/import-plan-tree.ts
no-file packages/exchange/src/import/hooks/useImportFlow.ts
```

**Medidas.** Hoja de 640×524 de alto fijo, también vacía: nada salta al llenarse. Cuerpo 16/24/20, hueco 12.
Barra de 32 con el filtro y dos `IconButton`: «Añadir archivos», «Añadir una carpeta». Lista con borde
`border-subtle`, radio 10 y relleno 6. Filas de 32, radio 6; casilla en columna de 34; sangría de 18 por
nivel. Nombre de grupo en semibold, sin fondo ni conteo. Motivo y selector en 12,5 px. Pie con un solo botón
primario, «Importar». La × es la última parada de Tab.

**Estados.**

- Vacío: en Request el campo «Pega un curl» arriba y con el foco; debajo, la zona «Suelta archivos o una
  carpeta», los formatos de la app en una línea y dos botones: «Elegir archivos», «Elegir carpeta». Al
  arrastrar encima, borde y glifo en acento.
- Buscando: desde que se elige o se suelta hasta que `add` contesta, el anillo está en la zona de soltar;
  con la lista ya llena, en el botón que se pulsó. Una carpeta enorme tarda en listarse.
- Leyendo: la fila lleva el anillo en el sitio de la casilla y el nombre del archivo. Cuando termina toma el
  nombre del documento sin moverse.
- Ya estaba (`here`): a la derecha, un selector sin borde: «Actualizar» (abierto: «Actualizar y conservar lo
  editado», «Reemplazar todo», «Importar como copia»).
- Con pérdidas: un botón de nota de 24×24 cuyo globo las lista, también con el teclado.
- Filtro sin resultados: «Nada con ese nombre». El filtro no desmarca lo que esconde.
- Soltar otra cosa con el diálogo abierto, sobre cualquier parte de la hoja, suma filas.
- Cerrar el diálogo, o importar con filas sin marcar, es `forget({ ids: 'unstarted' })`: lo que aún se
  lista también se corta, y `add` contesta `null`.

**Teclado.** Una parada de Tab para la lista. Flechas, Inicio y Fin recorren; Espacio y Enter marcan;
derecha e izquierda pasan de la fila a su selector y su nota. Esc limpia el filtro y, limpio, cierra. Al
cerrar, el foco vuelve a la puerta.

**Rendimiento.** Mil filas: solo se pintan las visibles, y un empuje repinta las que cambiaron.

**No hacer.** Conteos, descripciones bajo el título, botón «Cancelar», una tarjeta dentro de otra.

**Cierre.** App abierta: vacío, arrastrando, leyendo, mezclado con uno roto, filtrado y con mil filas; todo el
recorrido solo con teclado.

### [x] Fase 3: La cola se ve y se puede dejar atrás

**Objetivo.** Importar cierra el diálogo y una tarjeta cuenta cómo va; se oculta, se detiene y se reintenta.

```check
file packages/exchange/src/corner/components/card/ExchangeCards.tsx
tested packages/exchange/src/corner/components/card/ExchangeCards.tsx
file packages/exchange/src/queue/components/status-line/QueueStatus.tsx
tested packages/exchange/src/queue/components/status-line/QueueStatus.tsx
exports @mandor/exchange ExchangeCards
contains apps/sync/src/renderer/app/SyncApp.tsx "ExchangeCards"
contains apps/async/src/renderer/app/AsyncApp.tsx "ExchangeCards"
```

**Forma.** Tarjeta de 380 sobre la barra de estado, del lado derecho, con la superficie, el borde, el radio y
la sombra de los avisos. Cabecera de 44: «Importando 4 de 16», «Detener» y «Ocultar» como `IconButton`.
Debajo, un avance de 2 px en gris, nunca en acento. La lista mide como mucho 268, relleno 6, filas de 30.

| Fila      | Se ve                                                                                       |
| --------- | ------------------------------------------------------------------------------------------- |
| en espera | un círculo vacío y el nombre, en secundario                                                 |
| corriendo | anillo y nombre                                                                             |
| hecha     | ✓ y nombre en secundario; pulsarla abre la colección en el lateral. Sin `landed`, no abre   |
| falló     | dos renglones: el nombre y debajo el motivo; «Reintentar» siempre visible; detalle en globo |

**Reglas.**

- La lista sigue a lo que corre mientras nadie la mueva. Un desplazamiento de la persona la suelta.
- «Detener» quita lo que espera y deja terminar lo que corre.
- Todo dentro: la tarjeta se va a los 900 ms; con el ratón o el foco encima, espera.
- Algo no entró: el título pasa a «Sin importar», quedan solo esas filas, «Reintentar» y «Descartar».
- La barra de estado lleva un botón mientras haya cola: abre y oculta la tarjeta. Con la tarjeta abierta dice
  «Importando»; oculta, «Importando 4 de 16» o «2 sin importar». «Ocultar» hace lo mismo desde la cabecera.
- Los avisos que salen por ese rincón se apilan encima de la tarjeta, a 8 px.
- `role="region"` con nombre y un `aria-live="polite"` que dice cuándo empieza, cuándo falla algo y cuándo
  termina; nunca cada documento.
- Un workspace importado se abre al aterrizar. Una colección no roba el foco ni abre pestañas.

**No hacer.** Un aviso al terminar. Una segunda superficie flotante con su propia sombra: se usa la de los
avisos.

**Cierre.** App abierta con 28 documentos: seguir editando un request mientras corre, ocultar, volver a abrir,
detener y reintentar uno que falló; con un aviso saliendo por el mismo rincón y con la consola abierta.

### [x] Fase 4: Lo que solo usaba el diálogo viejo desaparece

**Objetivo.** Queda un camino para importar.

```check
no-file packages/host/src/import/plan-builder.ts
no-file packages/host/src/import/format-of-files.ts
no-file packages/host/src/import/read-in-worker.ts
no-file packages/exchange/src/import/lib/read-dropped.ts
no-file packages/exchange/src/import/lib/imported-signal.ts
absent packages/ipc/src/channel/channels.ts "'import:apply'"
absent packages/ipc/src/channel/channels.ts "'import:plan'"
absent apps/async/src/renderer/app/AsyncApp.tsx "onImported"
no-match packages/i18n/src/lang/es/import.json /scriptsToAdjust/
```

**Reglas.** Se va todo lo que `npm run unused` señale, sus textos y sus pruebas. La CLI conserva `readPicked`,
`buildImportPlan` y `applyImportPlan`. Las vistas releen por `repo:changed`: si alguna no lo hace, se arregla
esa vista y no se vuelve a poner la señal.

**No hacer.** Dejar un canal, un texto o un tipo «por si acaso».

**Cierre.** `npm run unused` limpio y las pruebas de `exchange`, `host`, `ipc` y las dos apps en verde.

### [x] Fase 5: Una carpeta de verdad, de punta a punta

**Objetivo.** Un e2e por app suelta una carpeta mezclada y comprueba lo que quedó en disco y en pantalla.

```check
file apps/sync/tests/e2e/import-folder.spec.ts
file apps/async/tests/e2e/import-folder.spec.ts
contains docs/specs/mandor.md "Sin importar"
```

**Casos.** Request: dos Postman, un OpenAPI, un Bruno, un entorno, un JSON cortado y un archivo que no es de
nadie; se desmarca uno, se importa, se sigue editando otro request mientras corre, se reimporta con
«Actualizar» tras editar uno. Realtime: dos AsyncAPI, uno de ellos roto. Para elegir carpeta sin el diálogo
del sistema, un doble como `save-stand-in.ts`, que solo existe sin empaquetar.

Los apoyos e2e de hoy (`import-flow.ts`, `exchange-flow.ts`) se cambian una vez y los usan todos los specs que
importan. `mandor.md`: §Intercambio, §Límites (el tope de archivo es por documento) y la fila de curl en la
tabla de diferencias si falta.

**No hacer.** Correr la suite e2e entera: solo los specs que importan.

**Cierre.** `npm run ci:e2e -- <esos specs>` en las dos apps.

## Deudas

Ninguna todavía.
