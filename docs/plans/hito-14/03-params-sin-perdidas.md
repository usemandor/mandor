# Plan 03 — Escribir en la URL o en el texto masivo de Params no borra lo que ahí no se ve

## Contexto

Hoy, en `main`:

- **Escribir en la barra de URL borra filas** (Request). `splitUrlOf`
  (`apps/sync/src/renderer/features/requests/lib/url-query.ts:28`) rehace la lista entera desde el
  texto, cada fila con `enabled: true`. Se van las filas apagadas, las descripciones, el tipo y el
  contrato (`schema`, `required`) que trajo un OpenAPI. Una fila encendida sin clave ni valor
  tampoco vuelve: `composeUrlOf` (línea 13) la escribe como par vacío y `splitUrlOf` la filtra.
- **El texto masivo pierde cosas** (las dos apps: `packages/env`). `linesOfBulk`
  (`packages/env/src/components/key-value/key-value-line.ts:144`) empareja por nombre: con claves
  repetidas, la segunda pierde su descripción. El borrador vive en `useKeyValueTableState.ts:74`
  (`bulkDraft`) y llega a las filas solo al volver a la tabla (`onToggleBulk`, línea 147): si se
  envía antes, sale lo viejo; si se cambia de sección, se pierde.
- **Una plantilla abierta cruza comillas.** `TEMPLATE = /\{\{[^}]*\}\}/g`
  (`packages/validate/src/template-mask/template-mask.ts:4`) toma `"{{x", "b": "y}}"` como una sola
  `{{…}}`. El editor JSONC (`packages/ui/src/editor/jsonc-diagnostics.ts`, `jsonc-format.ts`) y la
  validación del body ven entonces un texto que no está.

El arreglo ya existe, probado, en la rama `feat/params-como-json` del remoto, mezclado con una vista
JSON de los params que **se descartó** (motivo en [`mandor.md`](../../specs/mandor.md) §Descartado a
propósito). Este plan trae solo los arreglos. La rama es referencia: cada fase dice qué commits
leer, y de ellos se copia solo lo que la fase nombra. La rama no se fusiona nunca.

## Decisiones base

- **La fila que se conserva es la misma fila.** Lo escrito se empareja con las filas que había
  (`matchedRequestLines`): primero lo que no cambió desde los dos extremos; luego misma clave y
  valor, misma clave, una fila que acaba de salir, y por último un renombrado cuando sobran tantas
  escritas como filas libres. La fila emparejada guarda su id, descripción, tipo y estado; solo
  cambia lo escrito.
- **Lo que la URL no muestra vuelve a su sitio.** Una fila apagada, o encendida sin clave ni valor,
  vuelve detrás de la fila encendida que la precedía.
- **Lo borrado se recuerda mientras dura la edición.** `gone` son las filas que salieron,
  ofrecidas a la siguiente edición: escribirlas otra vez las recupera enteras, y una fila ofrecida
  no se usa dos veces. En la barra, el store las guarda por request mientras el request exista; en
  el texto masivo, mientras el texto esté abierto.
- **Un renombrado conserva lo que la tabla muestra y suelta el contrato.** Descripción, tipo y
  estado siguen; `schema` y `required` se van. El documento se los dio al nombre viejo y la tabla
  no los enseña: pasarlos a otra clave sería mentir sin que se vea. La rama no lo arregla
  (hallazgo 7 de su revisión).
- **Cada tecla del texto masivo escribe las filas.** Cerrar el texto ya no escribe nada. Si las
  filas cambian por otro lado (la barra, el disco, deshacer) con el texto abierto, el texto se
  vuelve a decir desde ellas en ese mismo dibujo.
- **Una tecla toca solo lo que cambió.** Las líneas iguales por delante y por detrás
  (`unchangedEdges`) quedan con su fila sin pasar por el emparejamiento; solo se empareja el tramo
  del medio.
- **Una plantilla es una palabra.** `TEMPLATE` pasa a `/\{\{[^}"\\\n]*\}\}/g`: no cruza comillas,
  barras invertidas ni saltos de línea.

## No entra aquí

- Vista o editor JSON de los params, y «pegar JSON como filas»: descartados (`mandor.md`
  §Descartado a propósito).
- Estilos de lista (`a[]=`, `a[0]=`) y de objeto: eran de la vista JSON.
- Socket.IO con claves repetidas: ya cerrado en `main` (`forceNode` en
  `packages/transport-async/src/client/socketio-dial.ts`).
- Cómo se codifica la URL al enviar: ya es un ajuste (`encodeUrl`).

## Librerías antes que código

| Pieza                 | Candidata                    | Decisión                                                                                                                                                                          |
| --------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `unchangedEdges`      | `diff` (jsdiff), `fast-diff` | No. Contar pares iguales desde los dos extremos es un bucle; un diff general resuelve otro problema (la menor edición) y devuelve operaciones que habría que volver a hacer filas |
| `matchedRequestLines` | ninguna                      | El emparejamiento es regla de dominio: qué fila es cuál. Ninguna librería sabe de filas con descripción y contrato                                                                |
| Plantilla             | ninguna                      | Un regex                                                                                                                                                                          |

El plan no añade dependencias a las apps. Las pruebas de propiedades usan `fast-check`, solo de
desarrollo: genera las ediciones con semilla fija y, al fallar, reduce el caso al mínimo.

## Las dos apps

| Pieza                                                   | Dónde vive          | Quién la usa                                                                        |
| ------------------------------------------------------- | ------------------- | ----------------------------------------------------------------------------------- |
| `typedRequestLines`, `unchangedEdges`                   | `packages/schema`   | barra de URL de Request; texto masivo de `packages/env`                             |
| Texto masivo (`useKeyValueBulk`, `linesOfBulk`)         | `packages/env`      | toda tabla clave-valor de las dos apps: params, headers, variables                  |
| Barra de URL que edita las filas (`splitUrlOf`, `gone`) | `apps/sync`         | solo Request: fila «Params y URL» de la tabla de diferencias, que escribe la fase 2 |
| Plantilla                                               | `packages/validate` | editor JSONC y validación del body, las dos apps                                    |

## Criterios de entrada

`matchedRequestLines` y `unchangedEdges` entran en `packages/schema` con dos consumidores reales
en este plan: la barra de Request (fase 2) y el texto masivo de `packages/env` (fases 3 y 4). Si
la fase 3 no llegara a usarlos, vuelven a `apps/sync`.

### [x] Fase 1: Una plantilla abierta ya no se come el texto de al lado

**Objetivo.** `{"a": "{{x", "b": "y}}"}` se valida y se formatea como dos textos, no como una
plantilla.

**Cambios.**

- `packages/validate/src/template-mask/template-mask.ts`: `TEMPLATE` como en Decisiones base; el
  comentario dice por qué.
- `packages/validate/tests/template-mask/template-mask.test.ts`: los casos de la rama
  (`git show fb3b6451 -- packages/validate/tests/template-mask/template-mask.test.ts`): no cruza
  comillas, ni barra invertida, ni salto de línea; `{{a b}}` sigue siendo plantilla.

**No hacer.** Nada de `fb3b6451` fuera de esos dos archivos: el commit trae también la vista JSON.

**Cierre.** `npm run ci:test -- packages/validate/tests/template-mask packages/ui/tests/editor/jsonc-diagnostics.test.ts packages/ui/tests/editor/jsonc-format.test.ts`
y `npm run ci:check -- packages/validate/src/template-mask packages/validate/tests/template-mask`.

```check
absent packages/validate/src/template-mask/template-mask.ts "/\{\{[^}]*\}\}/g"
contains packages/validate/tests/template-mask/template-mask.test.ts "does not cross a quote"
```

### [x] Fase 2: Escribir en la barra de URL conserva las filas que la URL no muestra

**Objetivo.** En Request, teclear en la URL cambia solo los pares escritos: las filas apagadas, las
vacías, las descripciones, el tipo y el contrato siguen. Borrar `a=1` y escribirlo otra vez
devuelve la fila que era.

**Cambios.** Fuente: `1eebeb0e` (solo su parte de URL y de `packages/schema`), `e2b5f90a`, y
`packages/schema/src/request/unchanged-edges.ts` de `abe462d8`.

- `packages/schema/src/request/matched-request-lines.ts` y `unchanged-edges.ts`, nuevos, en el
  barril. El renombrado suelta `schema` y `required` (Decisiones base), con su test.
- `apps/sync/src/renderer/features/requests/lib/url-query.ts`: `splitUrlOf(text, previous, gone = [])`
  devuelve `{ gone, query, url }`. Deja intacto lo igual por delante y por detrás
  (`unchangedEdges`, separador `&`) y empareja el tramo del medio. Una URL sin `?` quita las filas
  encendidas y deja las ocultas.
- `url-query-hidden.ts`, nuevo: qué filas no muestra la URL (apagadas, o encendidas sin clave ni
  valor) y su vuelta detrás de la encendida que las precedía. Esto cierra el hallazgo 6 de la rama
  (la fila vacía con descripción se perdía).
- `split-bar-url.ts`, nuevo: lleva al store lo que la barra recuerda (`gone` y el par que se está
  escribiendo, `typed-request-lines.ts`: a medio escribir, un par no es otro nombre).
- `requests.slice.ts` y `requests-store.ts`: `setBarMemory` por request, olvidado al cerrar el
  request.
- `RequestPanel.tsx`: la barra llama a `splitBarUrl`.
- `docs/specs/mandor.md`, tabla de diferencias, fila «Params y URL». Realtime: la URL y la tabla
  son dos dueños, y los params encendidos se suman al marcar (`effectiveUrlOf`). Request: la barra
  muestra la URL con las filas encendidas, y escribir en ella edita esas filas sin tocar las demás.
- Tests: los de la rama en esas rutas, más uno de la fila vacía con descripción y uno del
  renombrado que suelta el contrato. Propiedades: reescribir la URL con lo mismo no cambia nada; una
  edición cualquiera conserva toda fila oculta, su descripción y el orden de las que siguen.

**No hacer.** El texto masivo (fases 3 y 4). Nada de `pairs-json`, `PairNesting` ni la vista JSON.

**Cierre.** `npm run ci:test -- packages/schema/tests/request apps/sync/tests/unit-node/features/requests apps/sync/tests/unit-dom/features/requests`
y `ci:check` de las rutas tocadas. Con la app: un request con `a=1` encendido y `b=2` apagado con
descripción; escribir `&c=3` al final de la URL deja `b` apagado, con su descripción, entre `a` y
`c`.

```check
exports @mandor/schema typedRequestLines
exports @mandor/schema unchangedEdges
tested packages/schema/src/request/matched-request-lines.ts
tested packages/schema/src/request/typed-request-lines.ts
tested packages/schema/src/request/unchanged-edges.ts
tested apps/sync/src/renderer/features/requests/lib/url-query-hidden.ts
tested apps/sync/src/renderer/features/requests/lib/split-bar-url.ts
contains apps/sync/src/renderer/features/requests/requests-store.ts "setBarMemory"
contains docs/specs/mandor.md "| Params y URL"
```

### [x] Fase 3: El texto masivo conserva cada fila y escribe con cada tecla

**Objetivo.** En las dos apps, el texto masivo de cualquier tabla clave-valor no pierde
descripciones con claves repetidas; lo que se teclea ya está en las filas, así que enviar o cambiar
de sección no lo pierde; y un cambio de las filas hecho desde otro lado no se deshace con la
siguiente tecla.

**Cambios.** Fuente: `1eebeb0e` (solo su parte de `packages/env`) y `0917c456`.

- `packages/env/src/components/key-value/key-value-bulk-rows.ts`, nuevo: `bulkRowsOf` y
  `bulkLinesOf`, el puente entre las líneas de la tabla (`name`) y `matchedRequestLines` (`key`).
- `key-value-line.ts`: `linesOfBulk` empareja con `matchedRequestLines` y recibe y devuelve `gone`.
  El id de una fila recuperada nunca choca con otro de la tabla.
- `useKeyValueBulk.ts`, nuevo: el estado del texto. Recuerda las filas que dijo y su texto; si las
  filas cambian desde fuera, vuelve a decir el texto y olvida `gone`; si vuelven como el texto las
  escribió, conserva lo tecleado (líneas en blanco, una clave sin `:`).
- `useKeyValueTableState.ts`: usa `useKeyValueBulk`; cada tecla llama a `onLinesChange`;
  `onToggleBulk` ya no escribe.
- `key-value-request.ts`: la línea lleva `schema` y `required`, y `requestLinesOf` los escribe de
  ella. Antes los buscaba por posición, y una fila recuperada volvía sin contrato.
- `PlainKeyValueTable.tsx`: lo que pida lo anterior.
- Tests de la rama en `packages/env/tests/`: `key-value-bulk-rows`, `key-value-line`,
  `key-value-line-request`, `key-value-table-views`, `useKeyValueTableState`, `useKeyValueBulk`.

**No hacer.** El emparejamiento por tramos (fase 4). Nada de `KeyValueJson*` ni del estilo de
objetos.

**Cierre.** `npm run ci:test -- packages/env/tests` y `ci:check` de las rutas tocadas. Con la app,
en las dos: Headers con `X-A` dos veces y descripciones distintas; abrir el texto masivo, cambiar
un valor y enviar sin volver a la tabla: sale lo nuevo y las dos descripciones siguen.

```check
tested packages/env/src/components/key-value/key-value-bulk-rows.ts
tested packages/env/src/components/key-value/useKeyValueBulk.ts
contains packages/env/src/components/key-value/useKeyValueTableState.ts "useKeyValueBulk"
matches packages/env/src/components/key-value /typedRequestLines/
```

### [x] Fase 4: Una tecla en el texto masivo solo toca las líneas que cambió

**Objetivo.** Teclear en una línea del texto masivo deja intactas, con su fila, todas las líneas que
no cambiaron, aunque tengan la misma clave que la editada.

**Cambios.** Fuente: `abe462d8`, que quedó a medias; aquí se termina.

- `packages/env/src/components/key-value/key-value-line.ts`: `linesOfBulk` toma con
  `unchangedEdges` (separador `\n`) las líneas iguales por delante y por detrás, y solo empareja el
  tramo del medio.
- `packages/env/tests/key-value-bulk.property.test.ts`, nuevo. Propiedades: una edición en una
  línea al azar no cambia el id, la descripción ni el contrato de ninguna otra fila; reescribir el
  texto igual no cambia nada.
- `packages/schema/tests/request/unchanged-edges.test.ts`: casos con `\n` y con un valor que lleva
  el separador dentro.

**No hacer.** Cambiar las reglas del emparejamiento. Si la propiedad falla por una regla, la regla
se consulta antes de tocarla.

**Cierre.** `npm run ci:test -- packages/env/tests packages/schema/tests/request` y `ci:check` de
las rutas tocadas.

```check
file packages/env/tests/key-value-bulk.property.test.ts
matches packages/env/src/components/key-value /unchangedEdges/
```

### [x] Fase 5: El recorrido queda probado de la tecla al disco

**Objetivo.** Una prueba de punta a punta dice que lo editado en la URL y en el texto masivo de
Request llega al archivo sin perder filas.

**Cambios.**

- `apps/sync/tests/e2e/params-keep-rows.spec.ts`, nuevo: un request con `a=1` encendido y `b=2`
  apagado con descripción. Se escribe en la URL, luego en el texto masivo de Params; se guarda; se
  reabre la app. El YAML del request tiene `b` apagado con su descripción y `a` con lo último
  escrito. Espera por condición, nunca por reloj.

**No hacer.** Repetir en e2e lo que ya prueban los unitarios: claves repetidas, propiedades.

**Cierre.** `npm run ci:e2e -- params-keep-rows`. El `verify` completo lo corre el CI del PR.

```check
file apps/sync/tests/e2e/params-keep-rows.spec.ts
```

## Deudas

Ninguna.
