# Plan 02 — Main lleva la cola: lee en paralelo, escribe, avisa del avance y no retiene guardados

## Contexto

Con el [plan 01](01-documentos-enteros.md) un documento se lista, se planea, se arma y aterriza solo.
Falta quien los lleve, y lo de hoy no sirve:

- **Todo cruza a la ventana y vuelve.** `import.pick` contesta los textos, `import.plan` los recibe y
  contesta el plan, `import.apply` lo recibe entero (`packages/ipc/src/import/`). 28 colecciones son
  decenas de megas tres veces, y la ventana guarda lo que no sabe leer.
- **Los fallos se callan.** `applyAll` (`packages/host/src/import/import.handlers.ts:190`) cuenta las
  entradas con `ok` y tira el motivo de las demás. Así se perdieron 2 requests.
- **Un worker por lectura.** `readerInWorker` (`packages/host/src/import/read-in-worker.ts:33`) lo
  arranca y lo apaga cada vez, y el formato se reconoce en main, que se queda sin contestar mientras
  lee un archivo grande (`plan-builder.ts:42`).
- **Un solo commit para todo, dentro del turno.** `reshapeRepo` (`packages/host/src/repo/reshape-repo.ts:52`)
  no suelta el repo hasta commitear: 12 s con 2334 requests, y cualquier guardado espera.
- **Un corte sale carísimo al abrir.** `commitLeftovers` (`packages/host/src/repo/leftovers.ts:58`) hace
  un commit por archivo: miles si lo que quedó a medias fue una importación.

## Decisiones base

- **Main guarda los documentos; la ventana, filas.** Una fila lleva nombre, estado y motivo. Ni texto,
  ni plan, ni ruta, ni valores secretos.
- **La puerta se dice al añadir.** Colecciones del workspace abierto o workspace nuevo: main la
  recuerda con cada documento y la ventana no la repite.
- **Una sola lista.** Añadir otra tanda suma filas; lo que ya corre sigue. Cada documento sabe en qué
  origen arrancó: cambiar de origen a la mitad no lo desvía.
- **Tres lectores que se reutilizan.** Leen ellos el disco, reconocen el formato y lo leen. El tope de
  60 s y 1024 MB es por documento: el que se cuelga cae solo, con su worker, y entra otro.
- **Lo leído se recuerda hasta 64 MiB de origen.** Pasado, se olvida lo más viejo y se vuelve a leer al
  escribir. Guardarlo en disco sería dejar secretos en claro.
- **Tres documentos a la vez al escribir.** El que es nuevo se arma fuera del turno y solo aterriza
  dentro. El que ya tiene sitio se compara, se arma y aterriza en un mismo turno: así ningún guardado
  cae entre el plan y la escritura.
- **Un commit por documento, cuando la cola termina.** Los archivos de un documento grande se le dan a git
  por partes, cada una en su turno: un guardado espera una parte, no el documento. Medido con 28 documentos y
  2334 requests: lo peor que esperó un guardado son 1,9 s (2,9 s antes de partirlo). Quedan debidos, no en la
  espera de la calma: un cambio de estructura solo salda antes lo que toca.
- **La ventana se entera como de cualquier cambio.** Aterrizar empuja `repo:changed` con las entidades
  que cambiaron, y las vistas ya saben releer. Los aterrizajes seguidos van juntos, cada 250 ms.

## No entra aquí

- El diálogo, la tarjeta y los textos: plan 04. Ahí mueren `import:plan`, `import:apply`, `import:pick`,
  `import:cancel` e `import:progress` con lo que solo ellos usan. Mientras, conviven.
- La CLI y el MCP.

## Librerías antes que código

| Pieza                 | Candidata             | Decisión                                                                                                                                                                        |
| --------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Grupo de workers      | `piscina`, `tinypool` | No: tres workers, un trabajo a la vez cada uno y reemplazo al vencer el tope. Lo que aportan (hilos dinámicos, colas con peso) no se usa, y su límite de tiempo no mata el hilo |
| Cola con concurrencia | `p-queue`             | No: reintentar, detener y olvidar cambian filas, no promesas                                                                                                                    |

Sin dependencias nuevas.

## Las dos apps

Todo vive en `ipc` y `host` y lo registran las dos. Cada app pasa lo que ya pasa: `formats`, `stores`,
`folderSettings`, `kind`, `importWorker`.

## Criterios de entrada

Nada nuevo en `packages/` con una sola app detrás.

### [x] Fase 1: El contrato de filas cruza el puente

**Objetivo.** La ventana puede añadir, empezar, detener, reintentar y olvidar, y oír cómo va cada fila.

```check
file packages/ipc/src/import/import-row.ts
tested packages/ipc/src/import/import-row.ts
file packages/ipc/src/import/import-problem.ts
tested packages/ipc/src/import/import-problem.ts
contains packages/ipc/src/channel/channels.ts "'import:rows-changed'"
contains packages/host/src/preload/bridges/import-bridge.ts "onRowsChanged"
```

**Contratos.**

```ts
type ImportRow = {
    id: string;
    /** El archivo o la carpeta, por su nombre. */
    file: string;
    /** Como se llama el documento; el del archivo mientras no se lee. */
    name: string;
    state: 'reading' | 'ready' | 'unreadable' | 'waiting' | 'running' | 'done' | 'failed';
    format: string | null;
    holds: 'collection' | 'environment' | 'globals' | 'workspace' | null;
    /** El workspace ya lo tiene: se ofrece cómo entra. */
    here: boolean;
    /** Lo que el formato no pudo traer entero, cada cosa una vez. */
    notes: Degradation[];
    written: { done: number; total: number } | null;
    problem: ImportProblem | null;
    landed: { workspaceId: string; collection: string | null } | null;
};

/** Por `code`: */
type ImportProblem =
    | { code: 'cut' | 'broken'; syntax: 'json' | 'yaml'; line: number }
    | {
          code:
              | 'unknown'
              | 'too-slow'
              | 'too-much-memory'
              | 'locked'
              | 'missing'
              | 'no-room'
              | 'too-big'
              | 'workspace-gone';
      }
    | { code: 'refused'; format: string; detail: string }
    | { code: 'newer'; format: string }
    | { code: 'other-app'; app: WorkspaceKind }
    | { code: 'failed'; detail: string };
```

| Canal                 | Pide                                                                    | Contesta                                                   |
| --------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------- |
| `import:add`          | `{ door, from }`                                                        | `{ added }`: cuántas filas, o `null` si se cerró o se dejó |
| `import:start`        | `{ documents: { id, way }[] }`                                          | `{}`                                                       |
| `import:stop`         | —                                                                       | `{}`                                                       |
| `import:retry`        | `{ id }`                                                                | `{}`                                                       |
| `import:forget`       | `{ ids }`: los que se nombran, o `'unstarted'`                          | `{}`                                                       |
| `import:rows`         | —                                                                       | `{ rows }`: todas, para una ventana que se recarga         |
| `import:rows-changed` | main empuja `{ rows, gone }`: las que cambiaron y los ids que se fueron |                                                            |

`door` es `{ scope: 'collection', workspaceId }` o `{ scope: 'workspace' }`. `from` es `'files'`,
`'folder'` o lo soltado.

**Reglas.**

- En el puente, `add` recibe los `File` que se soltaron. El preload saca la ruta de cada uno con
  `webUtils.getPathForFile`; el que no la tiene (viene de otro programa) manda nombre y texto, si no
  pasa de 256 MiB. La ventana no ve ninguna ruta y no puede nombrar una.
- Zod en los dos bordes. `detail` es el primer problema del formato, sin rutas.

**No hacer.** Quitar o cambiar los canales de hoy: la ventana los usa hasta el plan 04.

**Cierre.** Prueba de que un `File` hecho por JavaScript no produce ruta y sí texto.

### [x] Fase 2: Tres lectores leen el disco y se reutilizan

**Objetivo.** Leer 28 documentos arranca como mucho tres workers y uno malo no afecta a los demás.

```check
file packages/host/src/import/document-readers.ts
tested packages/host/src/import/document-readers.ts
file packages/host/src/import/serve-document-reads.ts
tested packages/host/src/import/serve-document-reads.ts
contains apps/sync/src/main/import-worker.ts "serveDocumentReads"
contains apps/async/src/main/import-worker.ts "serveDocumentReads"
```

**Contratos.**

```ts
type DocumentSource = { files: readonly PickedFile[] } | { name: string; text: string };
type DocumentRead =
    | { kind: 'read'; format: string; read: InteropRead }
    /** Bien escrito y de nadie: dentro de una carpeta no se dice nada. */
    | { kind: 'unknown' }
    | { kind: 'unreadable'; problem: ImportProblem };

type DocumentReaders = {
    read: (
        source: DocumentSource,
        scope: InteropScope,
        signal: AbortSignal,
    ) => Promise<DocumentRead>;
    close: () => Promise<void>;
};
```

**Reglas.**

- El worker abre los archivos con los topes de `PICK_LIMITS`, pregunta a los formatos en el orden de la
  app y lee con el primero que lo reconoce. Al soltar un documento no queda nada de él en el hilo.
- El reloj empieza cuando un worker toma el documento, no mientras espera turno.
- Vencido el tope, sin memoria o caído el hilo: ese documento recibe su motivo y otro worker toma el
  sitio. Los que esperaban no lo notan. Si el hilo ya había leído otros, la culpa puede ser de ellos: se
  lee una vez más en uno nuevo antes de darlo por malo.
- Un archivo roto dentro de una carpeta tiene fila si algún `marks` está en sus primeros 4 KiB; si no,
  es `unknown`. Elegido a mano, siempre dice qué le pasa.
- Los workers se apagan cuando no queda nada por leer.

**No hacer.** Tocar `readerInWorker` ni `serve-import-reads.ts`: los usa el camino viejo. Un `worker_threads`
por formato.

**Cierre.** Prueba con un documento que cuelga su lector en medio de otros diez.

### [x] Fase 3: La lista de documentos se llena mientras se lee

**Objetivo.** Soltar una carpeta contesta al momento con sus filas, y cada una se completa cuando le toca.

```check
file packages/host/src/import/import-tray.ts
tested packages/host/src/import/import-tray.ts
file packages/host/src/import/read-memory.ts
tested packages/host/src/import/read-memory.ts
file packages/host/src/import/import-tray.handlers.ts
tested packages/host/src/import/import-tray.handlers.ts
contains packages/host/src/runtime/register-handlers.ts "registerImportTrayHandlers"
```

**Reglas.**

- `add` lista, crea las filas en `reading` y contesta; la lectura sigue sola. Una tanda que pasa de
  1 GiB en total se rechaza entera antes de leer, con `too-big`; un archivo de más de 256 MiB solo
  tumba su documento.
- Los documentos `unknown` de una carpeta desaparecen (`gone`). Si de una tanda no queda ninguno, `add`
  ya contestó y la ventana lo ve: cero filas.
- `here` se calcula al leer contra el workspace de la puerta, y otra vez al empezar.
- Las filas se empujan juntas, como mucho cada 50 ms, y solo las que cambiaron.
- `forget` corta la lectura de las que estaban leyendo y suelta su memoria. `'unstarted'` quita las que
  nadie mandó escribir y corta también lo que todavía se lista: cerrar el diálogo no deja filas que
  aparecen después. Cerrar la ventana olvida todo lo que no está corriendo.
- Terminado un documento se suelta su texto y lo leído: la fila queda, su memoria no.
- `read-memory.ts` mide por bytes de origen y olvida lo usado hace más tiempo.

**No hacer.** Empujar por cada archivo leído. Mandar a la ventana una ruta, un plan o un texto.

**Cierre.** Prueba con mil archivos: una respuesta inmediata y menos de cincuenta empujes.

### [x] Fase 4: La cola escribe, se detiene y reintenta

**Objetivo.** Empezar con 28 documentos los mete todos, tres a la vez, y lo que falla dice por qué.

```check
file packages/host/src/import/land-document.ts
tested packages/host/src/import/land-document.ts
file packages/host/src/import/import-queue.ts
tested packages/host/src/import/import-queue.ts
file packages/host/src/import/problem-of.ts
tested packages/host/src/import/problem-of.ts
```

**Reglas.**

- Al empezar se reparten los sitios con todos los documentos de la tanda (`collectionHomes`); los que van
  como copia no reparten. Después cada uno sigue por su cuenta. Una tanda detrás de otra espera a lo que
  la primera está escribiendo antes de mirar: la misma carpeta dos veces actualiza, no duplica.
- Orden de un documento: leído (de memoria o del disco), secretos aparte, plan, armado, turno
  (`settle`, valores al almacén del sistema, `landStage`, `rememberDisk`, deber al historial), aviso.
  El armado se borra siempre.
- Un workspace nuevo se hace dentro del armado del primer documento que aterriza: si ninguno entra, no
  queda un workspace vacío. Se llama como la carpeta elegida o, sin carpeta, como el primer documento;
  `freeWorkspaceName` lo aparta de los que hay. Un formato con `ownWorkspace` hace el suyo, entre por la
  puerta que entre. Lo que solo trae globals no hace ninguno. Detener y seguir mete el resto en el mismo,
  y lo vuelve a hacer si lo borraron.
- El turno de un aterrizaje va detrás de lo que pida la persona: un guardado espera como mucho a uno.
- «(copia)» y «(copia 2)» salen de `i18n` en main, en el idioma de la ventana.
- `stop` quita las que esperan y deja terminar las que corren. `retry` vuelve a leer el origen: si el
  archivo ya no está, lo dice.
- `problem-of.ts` traduce el error a su código por tabla: `EBUSY`, `EPERM`, `EACCES` → `locked`; `ENOENT`
  → `missing`; `ENOSPC` → `no-room`. Lo que no está en la tabla es `failed` y va al log con su pila.
- La parte que toca el repo va en `trackWrite`: salir de la app la espera.

**No hacer.** `reshapeRepo`: vacía la espera de toda la app y commitea dentro del turno.

**Cierre.** Prueba en un repo real: 28 documentos, uno roto, uno que falla al aterrizar y se reintenta,
un guardado de la persona en medio que no se pierde ni espera a la cola. El número de items en disco es
el de los documentos.

### [x] Fase 5: El historial recibe un commit por documento, sin frenar a nadie

**Objetivo.** Terminada la cola el árbol queda limpio, y un corte a mitad se arregla al abrir con un
commit por colección.

```check
contains packages/host/src/repo/leftovers.ts "oweCommit"
contains packages/host/src/origin/origin-runtime.ts "recoverStages"
matches packages/host/tests/repo /oweCommit/
```

**Reglas.**

- `leftovers.ts` pasa de rutas sueltas a grupos `{ paths, change }`, cada uno con su commit y su turno.
  `oweCommit(root, group)` añade uno. `commitOwed` salda los que tocan un sitio, enteros.
- Lo que aterriza se debe con `{ kind: 'import-document', name }` y `collections.yaml` dentro del grupo.
- Al abrir, las rutas sin commit de una colección cuyo `collection.yaml` tampoco lo tiene son un grupo.
  Si esa colección trae origen de importación, el commit dice `import document`; si no, lo de hoy.
- `takeOutSecretValues` sigue mirando cada ruta del grupo antes de su commit.
- `recoverStages` corre al abrir, antes de mirar lo que quedó.
- Salir no espera a los commits debidos: la próxima apertura los encuentra.

**No hacer.** Pasar lo importado por `scheduleCommit`: un cambio de estructura esperaría a los 28.

**Cierre.** Pruebas en git real: editar un item recién importado antes de su commit; renombrar una
colección mientras quedan 27 por saldar, sin esperarlas; cerrar a mitad y abrir.

## Deudas

Ninguna todavía.
