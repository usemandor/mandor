# Plan 01 — Cada documento se lee, se planea y se escribe solo, y entra entero o nada

## Contexto

La unidad de hoy es la selección entera, y de ahí salen todos los fallos:

- **Un formato para todo.** `packages/host/src/import/format-of-files.ts:12` pregunta a cada formato
  por todos los archivos juntos. Con dos formatos en una carpeta nadie los reconoce a todos y no
  entra nada. `readPostman` (`packages/interop-formats/src/postman/import/read-files.ts:34`) lee
  todos los archivos o ninguno: uno roto tumba a los demás.
- **Se lee todo antes de saber qué es.** `packages/store-fs/src/import/read-picked.ts:51` lee cada
  archivo de la carpeta, también los que ningún formato importa.
- **Un documento se compara con el workspace entero.** `existingResourcesOf`
  (`packages/store-fs/src/import/import-existing.ts:33`) lee cada item de cada colección. Con 28
  documentos sería leer todo 28 veces.
- **El plan es cuadrático.** `importPlan` (`packages/interop-core/src/plan/import-plan.ts:77`) busca
  con `find` y `filter` cada recurso contra cada existente.
- **Tres escrituras por request, una detrás de otra.** `writeItemOf`
  (`packages/store-fs/src/import/write-entry.ts:41`) crea el item vacío, reescribe el orden del padre
  y vuelve a escribir el item. Medido: 22 s de 34.
- **Se escribe en el sitio definitivo.** Un corte a la mitad deja media colección.
- **Nombres que no caben.** `slugify` (`packages/schema/src/id/slugify.ts:46`) deja 255 bytes, sin
  sitio para `.yaml`; y `atomicWrite` (`packages/store-fs/src/disk/atomic-write.ts:31`) añade 41
  caracteres al nombre para su temporal. Un nombre largo da `ENAMETOOLONG` y el request se pierde.
- **«El único que queda» se cuenta sobre todas las fuentes.** `renamedHome`
  (`packages/interop-core/src/plan/place-collection.ts:113`) exige una sola colección sin sitio en
  total. Con varios documentos, una colección que la persona renombró entra duplicada.

Este plan no toca main ni la ventana: deja en los paquetes puros lo que el plan 02 pone en marcha.

## Decisiones base

- **Se lista antes de leer.** Recorrer la carpeta da nombres y tamaños; los documentos salen de ahí.
  Lo que ningún formato importa ni se abre, y un tope se comprueba sin gastar memoria.
- **Un formato dice cómo se reconoce su carpeta.** `InteropFormat` gana `roots`: los nombres de
  archivo que hacen de una carpeta un solo documento. Solo Bruno lo declara. Quien lista no nombra
  ningún formato.
- **Un formato dice qué lleva siempre dentro.** `marks`: textos que un documento suyo trae cerca del
  principio (`"_postman_id"`, `"openapi"`). Solo sirven para saber si un archivo **roto** dentro de una
  carpeta merece una fila; nunca para leerlo.
- **Un documento que es un workspace lo dice.** `ownWorkspace: true`, solo Mandor. Al importar
  workspaces, cada uno de esos hace el suyo; los demás de la tanda comparten uno nuevo.
- **Los sitios se reparten entre todos y después cada uno ve solo lo suyo.** Qué colección ya
  estaba se decide con la tanda completa; el plan de cada documento se calcula contra esa colección y
  nada más.
- **Tres maneras de entrar.** `update` (la de hoy: lo editado se conserva y nada se borra), `replace`
  (todo lo del documento manda, también sobre lo editado y con sus bajas; lo que una persona creó
  dentro se queda) y `copy` (otra colección, con fuente y nombre propios).
- **Un sitio ocupado por otro no pierde el recurso.** Toma la siguiente ruta libre (`x-2`, `x-3`…). Al
  reimportar vuelve a la suya, porque la ruta que ya es de su misma fuente cuenta como libre.
- **Se arma aparte y se aterriza por renombrado.** `.mandor/import/<id>/` está en el mismo disco y
  fuera del historial. Medido en Windows: 28 colecciones de 84 archivos, 1,5 s con `fsync`, renombrar
  0,3 s y ningún reintento. Un diario permite deshacer un aterrizaje que un corte dejó a medias.
- **Los escritores de hoy no se duplican.** Reciben un `root`; el armado es otro `root` con la misma
  forma. Un segundo camino de escritura acabaría diciendo otra cosa.

## No entra aquí

- Workers, cola, canales y commits: plan 02.
- Quitar `readPicked`, `formatOfFiles` y los canales viejos: plan 04, cuando nadie los use. La CLI
  sigue usando `readPicked`, `buildImportPlan` y `applyImportPlan` con el contrato de hoy.
- Textos para la persona: aquí todo es código y valores.

## Librerías antes que código

| Pieza                          | Candidata                       | Decisión                                                                                                              |
| ------------------------------ | ------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Línea donde se rompe un JSON   | `jsonc-parser`                  | Sí: 3.3.1, MIT, publicada 2026-07-16, la que ya usan `ui`, `graphql` y `validate`. Da el desplazamiento de cada error |
| Línea donde se rompe un YAML   | `yaml`                          | Ya está. `parseDocument` da `errors[].linePos`                                                                        |
| Limitar escrituras en paralelo | `p-limit`                       | No: `open-file-slot.ts` ya reparte los 32 archivos abiertos de la app                                                 |
| Copiar una colección           | `fs.cp`                         | Sí, de Node                                                                                                           |
| Transacción de archivos        | `write-file-atomic` y similares | No: cubren un archivo, no un conjunto de carpetas                                                                     |

## Las dos apps

| Pieza                             | Dónde vive        | Quién la usa                    |
| --------------------------------- | ----------------- | ------------------------------- |
| Listar, motivos, sitios, maneras  | `interop-core`    | main de las dos, por el plan 02 |
| `roots`, `marks`, `ownWorkspace`  | `interop-formats` | cada formato, en las dos        |
| Listar el disco, armar, aterrizar | `store-fs`        | main de las dos, por el plan 02 |
| Escritura en paralelo de un plan  | `store-fs`        | main de las dos y la CLI        |

## Criterios de entrada

Nada nuevo sube a `packages/` sin las dos apps detrás. Todo lo que nace aquí lo usa `host`, que es de
las dos.

### [x] Fase 1: Un nombre largo cabe en disco

**Objetivo.** Un request con el nombre más largo posible se guarda y se vuelve a leer.

```check
contains packages/schema/src/id/segment.ts "MAX_NEW_SEGMENT_LENGTH"
contains packages/schema/src/id/slugify.ts "MAX_NEW_SEGMENT_LENGTH"
absent packages/store-fs/src/disk/atomic-write.ts "${path}.${randomUUID()}"
```

**Cambios.**

- `segment.ts`: `MAX_NEW_SEGMENT_LENGTH`, los 255 menos lo que ocupa `.yaml`. `MAX_SEGMENT_LENGTH`
  no cambia: es lo que se acepta leer. `slugify` acuña con el nuevo, también al poner sufijo.
- `atomic-write.ts`: el temporal es `.<uuid>.tmp` al lado del archivo, sin repetir su nombre.
  `isWriteTemporary` ya lo reconoce, y sigue reconociendo la forma vieja.

**No hacer.** Acortar ids que ya existen: por debajo de 250 bytes el resultado de `slugify` es
idéntico al de hoy, y una prueba lo fija.

**Cierre.** Pruebas en disco real: nombres de 249, 250, 251 y 400 bytes, con acentos y con letras de
tres bytes, dos con el mismo principio; se escriben, se leen y son dos.

### [x] Fase 2: De una lista de archivos salen documentos, y lo roto dice dónde

**Objetivo.** Dada una carpeta mezclada, saber qué documentos trae sin abrir ninguno, y de uno roto
decir la línea.

```check
file packages/interop-core/src/document/list-documents.ts
tested packages/interop-core/src/document/list-documents.ts
file packages/interop-core/src/document/text-fault.ts
tested packages/interop-core/src/document/text-fault.ts
contains packages/interop-core/src/format/interop-format.ts "roots?:"
contains packages/interop-core/src/format/interop-format.ts "marks:"
contains packages/interop-formats/src/bruno/bruno-format.ts "roots:"
contains packages/interop-formats/src/mandor/mandor-format.ts "ownWorkspace: true"
file packages/store-fs/src/import/list-picked.ts
tested packages/store-fs/src/import/list-picked.ts
```

**Contratos.**

```ts
/** Un archivo de lo elegido, sin abrir. `path` es relativo a lo elegido, con `/`. */
type ListedFile = { path: string; bytes: number };
/** `chosen`: se eligió ese archivo, no la carpeta que lo tiene. Siempre recibe respuesta. */
type ListedDocument = { name: string; files: readonly ListedFile[]; chosen: boolean };

function listDocuments(
    files: readonly (ListedFile & { chosen: boolean })[],
    formats: readonly Pick<InteropFormat, 'reads' | 'roots'>[],
): ListedDocument[];

type TextFault = { syntax: 'json' | 'yaml'; cut: boolean; line: number };
/** Dónde deja de leerse un texto, o nada si se lee. */
function textFault(text: string): TextFault | undefined;

/** Del disco: lo que hay, con su ruta absoluta, que no sale de main. */
type PickedFile = ListedFile & { chosen: boolean; absolute: string };
function listPicked(paths: readonly string[], signal: AbortSignal): Promise<PickedFile[]>;
```

**Reglas.**

- Una carpeta con un archivo de `roots` es un documento con todo lo que cuelga de ella, lea o no su
  extensión algún formato. Una raíz dentro de otra es su propio documento y sus archivos no son de la
  de fuera: la regla de `filesOfRoot` de Bruno.
- Fuera de ellas, un documento por archivo cuya extensión lea algún formato. Dentro de una carpeta,
  los demás se callan; elegido a mano, el archivo es documento aunque nadie lea su extensión.
- `name` es el nombre del archivo o de la carpeta raíz, nunca una ruta. Si la raíz es lo que se
  eligió, el nombre de esa carpeta.
- Mismo orden en cualquier sistema: por ruta, comparando sin idioma.
- `listPicked` hereda de `readPicked` lo que salta (`.git`, `node_modules`) y que no sigue enlaces.
  Una carpeta interior que no se puede abrir no tumba el recorrido: devuelve lo demás y esa carpeta
  como archivo sin leer, para que tenga fila.
- `textFault`: si el primer carácter visible es `{` o `[`, es JSON; si no, YAML. `cut` cuando el
  error está al final del texto. La línea se cuenta desde 1. Un texto que se lee por cualquiera de
  los dos caminos de `documentRootOf` no tiene falta.
- `marks` de cada formato: los que su propia salida y los archivos de `tests/` traen siempre en los
  primeros 4 KiB. Una prueba recorre los ejemplos de cada formato y lo comprueba.

**No hacer.** Leer contenido al listar. Reconocer un formato por la extensión.

**Cierre.** Prueba con una carpeta mezclada en disco: dos Postman, un OpenAPI en YAML, un Bruno con
otro Bruno dentro, un `package.json`, un PNG y un JSON cortado.

### [x] Fase 3: Cada documento se compara con lo suyo, en la manera elegida

**Objetivo.** El plan de un documento sale de leer su colección y no el workspace, y ningún recurso se
queda fuera por un sitio ocupado.

```check
file packages/interop-core/src/plan/collection-homes.ts
tested packages/interop-core/src/plan/collection-homes.ts
file packages/interop-core/src/plan/import-way.ts
tested packages/interop-core/src/plan/import-way.ts
file packages/interop-core/src/plan/with-free-routes.ts
tested packages/interop-core/src/plan/with-free-routes.ts
absent packages/interop-core/src/plan/import-plan.ts "existing.find("
file packages/store-fs/src/import/standing-collections.ts
tested packages/store-fs/src/import/standing-collections.ts
```

**Contratos.**

```ts
type ArrivingCollection = { document: string; route: string; name: string; origin: ItemOrigin };
type StandingCollection = { route: string; name: string; origin?: ItemOrigin };
/** Por documento, las colecciones del workspace que son suyas. La que no aparece es nueva. */
function collectionHomes(
    arriving: readonly ArrivingCollection[],
    standing: readonly StandingCollection[],
): ReadonlyMap<string, readonly string[]>;

const IMPORT_WAYS = ['update', 'replace', 'copy'] as const;

/** Los recursos con otra fuente y otro nombre, para que nada de lo que había los reconozca. */
function asCopy(
    resources: readonly ImportResource[],
    named: { name: (name: string) => string; mint: () => string },
): ImportResource[];
/** El plan con todo dentro: también lo editado y las bajas. */
function replacing(plan: ImportPlan): ImportPlan;
/** Lo que chocaría con algo ajeno, en la primera ruta que está libre o ya es suya. */
function withFreeRoutes(
    resources: readonly ImportResource[],
    existing: readonly ExistingResource[],
): readonly ImportResource[];

/** Las colecciones de un workspace con su origen, sin abrir ningún item. */
function standingCollections(root: string, workspaceId: string): Promise<StandingCollection[]>;
```

**Reglas.**

- `collectionHomes` reparte por fuente (`kind` y `sourceId`): primero mismo nombre, uno a uno; después,
  si de esa fuente queda una sin sitio y una sin dueño, son la misma. `placeCollection` usa la misma
  regla: se escribe una vez.
- Dos documentos nuevos de la misma fuente y el mismo nombre (el archivo y su copia) son dos
  colecciones; la segunda lleva `(2)`, como hoy `namedApart`. Pasar esa regla de Postman a la tanda y
  quitarla del formato solo si la CLI sigue dando lo mismo; si no, dejar las dos.
- `buildImportPlan` y `existingResourcesOf` aceptan las colecciones que miran; sin decirlo, todas,
  que es lo que pide la CLI. Entornos, conexiones, docs y esquemas se listan siempre: son pocos.
- Un documento que solo trae entornos o globales se planea con alcance `workspace` aunque la puerta
  sea la de colecciones: hoy ese alcance lo deja vacío y el archivo no hace nada.
- `importPlan` busca por mapas: `lugar + ruta` para el existente y `fuente + clave` para el item. El
  resultado es idéntico al de hoy, orden incluido.
- `withFreeRoutes` corre antes de `importPlan` y solo lo llama la ventana: la CLI sigue contando los
  conflictos. No mueve carpetas (una carpeta en la ruta es una actualización). Un doc de igual texto
  no se mueve ni se reescribe; con otro texto toma la siguiente. Lo que cuelga de una ruta movida se
  mueve con ella.
- `replacing` sobre una carpeta o colección con ajustes puestos a mano los escribe: `applyImportPlan`
  recibe `overEdits` y con él `writeFolderEntry` y `writeCollectionEntry` no se detienen.

**No hacer.** Cambiar las huellas ni `origin`: son el contrato de cada reimportación.

**Cierre.** Pruebas: reimportar el mismo documento en las tres maneras con un item editado, uno creado
a mano, uno renombrado y uno que el documento ya no trae. Diez mil items contra diez mil.

### [x] Fase 4: Un documento se arma aparte y aterriza entero

**Objetivo.** Lo que hay en el repo es siempre lo de antes o lo de después, y escribir 84 requests
cuesta 84 escrituras y no 252.

```check
file packages/store-fs/src/import/import-stage.ts
tested packages/store-fs/src/import/import-stage.ts
file packages/store-fs/src/import/land-stage.ts
tested packages/store-fs/src/import/land-stage.ts
file packages/store-fs/src/import/recover-stages.ts
tested packages/store-fs/src/import/recover-stages.ts
file packages/store-fs/src/import/stage-import-plan.ts
tested packages/store-fs/src/import/stage-import-plan.ts
absent packages/store-fs/src/import/write-entry.ts "createCollectionItem("
```

**Contratos.**

```ts
/** `new` tiene la forma de un repo; `before`, lo que había en cada sitio que se cambia. */
type ImportStage = { new: string; before: string };
function openStage(root: string): Promise<ImportStage>;
function dropStage(stage: ImportStage): Promise<void>;

type StagedImport = {
    /** Escribe lo que depende de lo que ya está y contesta los sitios que cambian. En el turno del repo. */
    settle: () => Promise<{ places: string[]; applied: AppliedResource[] }>;
};
/** Escribe en el armado todo lo que cuelga de una colección nueva. Fuera del turno. */
function stageImportPlan(stage: ImportStage, ask: StageAsk): Promise<StagedImport>;

/** Pasa cada sitio a su lugar, o los deja todos como estaban y lanza. En el turno del repo. */
function landStage(root: string, stage: ImportStage, places: readonly string[]): Promise<void>;
/** Deshace los aterrizajes que un corte dejó a medias y borra los armados. Al abrir el origen. */
function recoverStages(root: string): Promise<void>;
```

**Reglas.**

- `applyImportPlan` escribe cada item una sola vez, con su contenido final, y el orden de cada padre
  una vez al terminar sus hijos. Items en paralelo dentro de los huecos de `open-file-slot`;
  colecciones y carpetas antes que lo que cuelga de ellas; bajas al final. Un orden que ya existía
  conserva su arreglo y suma lo nuevo detrás. La respuesta sigue siendo una por entrada, en el orden
  de hoy. Vale igual para la CLI.
- Lo que cuelga de una colección que el plan añade no lo conoce nadie: se escribe fuera del turno. Lo
  demás (colección que ya estaba, `collections.yaml`, `globals.yaml`, `workspace.yaml`, entornos) se
  copia al armado y se cambia ahí, dentro del turno: entre la copia y el aterrizaje no puede entrar un
  guardado.
- Un documento falla entero si alguna entrada falla por algo que no sea `excluded`, `unchanged` o
  `folder-taken`. Se tira el armado y no se toca nada.
- `landStage` escribe antes un diario (`landing.json`: cada sitio y si había algo) con `fsync`; por
  cada sitio aparta lo que había a `before` y pone lo nuevo; al fallar deshace en orden inverso; al
  terminar borra el diario, y ese borrado es lo que da el aterrizaje por hecho.
- `recoverStages`: con diario, deshace; sin él, borra el armado. Correrlo dos veces da lo mismo.
- Renombrar una carpeta espera más que un archivo: hasta 3 s en total ante `EPERM`, `EBUSY` o
  `EACCES`. Pasado, el error sale con su código.
- Un workspace borrado a mitad de camino es un fallo con nombre, no una carpeta huérfana.

**No hacer.** Un escritor nuevo de items, carpetas o entornos. Escribir valores secretos en el armado:
el plan llega ya sin ellos.

**Cierre.** Pruebas en disco real, comparando el árbol archivo a archivo: aterrizar; fallar en el
renombrado 1, 2 y último; cortar en cada paso y recuperar; reemplazar una colección mientras otra
cambia; dos documentos seguidos en el mismo workspace. Una prueba con el vigilante de `watchRepo`
encendido, que en Windows es quien podría tener la carpeta abierta.

## Deudas

Ninguna todavía.
