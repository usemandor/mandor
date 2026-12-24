# Plan 03 — Un export termina completo o no deja rastro, no pisa nada y dice cuánto lleva

## Contexto

- **Se escribe a medias y encima de lo que hubiera.** `writeAll`
  (`packages/host/src/export/export.handlers.ts:190`) escribe archivo a archivo con `writeFile`. Un corte
  deja media colección, y varios archivos caen sueltos en la carpeta elegida, sobre los que tengan su
  nombre.
- **Nadie sabe si va.** `documentBuilder` (`export.handlers.ts:97`) lee el workspace, construye todo en
  memoria y solo entonces pregunta dónde. Medido con 2334 requests: 3,3 s de lectura antes de que salga
  el diálogo del sistema. No se puede parar.
- **Se lee dos veces lo mismo.** `outlineHandler` (`export.handlers.ts:68`) lee el workspace para
  enseñarlo y `write` lo vuelve a leer.
- **OpenAPI inválido.** `responsesOf` (`packages/interop-formats/src/openapi/export/document-responses.ts:28`)
  usa el estado como clave; una respuesta guardada sin código escribe la clave `''`. Cuatro de 28
  colecciones reales salieron inválidas por eso.
- **Nombres que no caben.** `claimStem` (`packages/interop-core/src/export/claim-stem.ts:7`) reparte el
  nombre sin contar lo que el formato le pega detrás (`.postman_collection.json` son 24).

## Decisiones base

- **Un archivo se escribe por renombrado; varios, en una carpeta propia.** La carpeta lleva el nombre del
  workspace o de la colección, se arma al lado con nombre temporal y se renombra al final. Si ya hay una
  con ese nombre, la nueva lleva número: exportar nunca mezcla con lo que había.
- **Lo que se enseña y lo que se escribe salen de la misma lectura.** Cada marca nombra un lugar de esa
  lectura: en otra, el mismo lugar puede ser de otro request. Al enseñarla se vuelve a leer si algo
  cambió; al escribir, nunca. Un guardado que estaba en camino no se queda fuera.
- **El avance va por documento, no por archivo.** Bruno escribe miles de archivos; a la persona le
  importan sus colecciones. Cada `FormatFile` dice de quién es (`of`).
- **Main cede el hilo entre archivo y archivo.** Construir y redactar es CPU; sin ceder, la app se queda
  quieta con un workspace grande.
- **La CLI no cambia.** Escribe en la ruta que le dicen, que es lo que un pipeline necesita.

## No entra aquí

- El diálogo y la tarjeta: plan 05.
- Exportar en un worker: medido, 3115 archivos de Bruno son 1,7 s y cediendo no se nota.
- HAR de salida: `pendiente.md` §5.

## Librerías antes que código

Sin dependencias nuevas. Escritura atómica: `atomicWrite` de `store-fs`. Validar lo que sale:
`@readme/openapi-parser`, que ya está.

## Las dos apps

Todo vive en `interop-core`, `interop-formats`, `store-fs`, `ipc` y `host`, y lo usan las dos.

## Criterios de entrada

Nada nuevo en `packages/` con una sola app detrás.

### [x] Fase 1: Lo que sale es válido y su nombre cabe

**Objetivo.** Cualquier colección produce un OpenAPI que su propio lector acepta, y ningún nombre de
archivo pasa de lo que admite el disco.

```check
contains packages/interop-formats/src/openapi/export/document-responses.ts "'default'"
contains packages/interop-core/src/export/claim-stem.ts "extension"
matches packages/interop-formats/tests/openapi/export /without a status/
```

**Reglas.**

- Una respuesta sin código sale como `default`. Si hay varias, comparten esa clave como ya hacen las de
  un mismo código. Al importar vuelven sin código. Un estado que no es un código HTTP (`2xx`, texto) sigue
  la regla de OpenAPI: `2XX` vale; lo demás es `default` y su texto queda en el nombre del ejemplo.
- `claimStem` recibe la extensión y el nombre entero, sufijo incluido, cabe en 255 bytes. Los nombres de
  dos archivos nunca coinciden sin mirar mayúsculas, ni son un nombre reservado de Windows.
- Donde el libro de pérdidas de un formato cambie, se actualiza con su nota.

**No hacer.** Inventar un código para la respuesta que no lo tiene.

**Cierre.** Una prueba exporta cada muestra de `tests/` a OpenAPI y la valida con el lector.

### [x] Fase 2: Un export aterriza completo o no deja nada

**Objetivo.** Cortar un export a la mitad no deja archivos, y repetirlo no pisa el anterior.

```check
file packages/store-fs/src/export/land-export.ts
tested packages/store-fs/src/export/land-export.ts
absent packages/host/src/export/export.handlers.ts "writeFile"
```

**Contrato.**

```ts
type ExportPlace =
    | { kind: 'file'; path: string }
    /** `folder` la eligió la persona; `name` es la carpeta propia que nace dentro. */
    | { kind: 'folder'; folder: string; name: string };

/** Escribe los archivos según llegan y contesta dónde quedaron. Cortado, no deja nada. */
function landExport(
    place: ExportPlace,
    files: AsyncIterable<{ path: string; text: string }>,
    signal: AbortSignal,
): Promise<string>;
```

**Reglas.**

- `name` conserva como se lee el nombre: mayúsculas, espacios y acentos. Lo que Windows no admite deja un
  espacio (`Pagos/Cobros` → `Pagos Cobros`) y se van los puntos y espacios del final; vacío, el nombre del
  formato.
- Si todos los archivos cuelgan ya de una única carpeta, esa no se repite dentro de la propia.
- Ocupado el nombre: `Pagos 2`, `Pagos 3`. Se mira al renombrar, no al empezar.
- El armado está al lado del destino, en el mismo disco, y se borra ante cualquier fallo o corte.
- Ninguna ruta de un documento sale de su carpeta: `..` o una ruta absoluta es un error.
- Un destino sin permiso o sin sitio contesta su código, no `fs-write` para todo.

**No hacer.** Vaciar o reutilizar una carpeta que ya estaba. Cambiar lo que escribe la CLI.

**Cierre.** Pruebas en disco real: cortar en el archivo 1, en medio y antes de renombrar; repetir tres
veces; una carpeta ajena con el mismo nombre queda intacta.

### [x] Fase 3: El export avanza por documentos y se puede detener

**Objetivo.** Se pregunta dónde guardar enseguida, se ve cuánto lleva y se puede parar.

```check
contains packages/ipc/src/channel/channels.ts "'export:progress'"
contains packages/ipc/src/channel/channels.ts "'export:stop'"
contains packages/host/src/preload/bridges/export-bridge.ts "onProgress"
contains packages/interop-core/src/format/interop-format.ts "of: string"
file packages/host/src/export/export-reads.ts
tested packages/host/src/export/export-reads.ts
```

**Contrato.**

```ts
/** Main empuja esto mientras escribe. `documents`: en orden, por su nombre. */
type ExportProgress = {
    documents: { name: string; state: 'waiting' | 'running' | 'done' }[];
};
```

`export:write` contesta como hoy cuando termina; detenido contesta `{ path: null }`, igual que cerrar el
diálogo del sistema. Un solo export a la vez: otro mientras corre se rechaza con nombre.

**Reglas.**

- `of` es el nombre de la colección, el entorno o los globales que lleva el archivo. Los archivos de una
  misma colección comparten el suyo; dos colecciones homónimas son dos documentos.
- El primer empuje sale antes de escribir nada y trae la lista completa. Después, como mucho cada 100 ms.
- `export-reads.ts` guarda la última lectura con su origen, su workspace y su colección, y la suelta al
  terminar de escribir, al detener, al leer otra cosa o al cerrar la ventana. Enseñarla la reutiliza
  mientras nadie haya tomado el turno de ese repo desde que se hizo: `inTurn` pasa a contar los turnos de
  cada llave. Escribirla la reutiliza siempre. La que un guardado cruzó se repite con el turno tomado.
- Lo que se redacta y contra qué no cambia: cada documento, mientras es dato, contra todos los secretos de
  la máquina.
- Salir de la app corta el export y borra el armado.

**No hacer.** Interfaz. Mover la escritura a un worker.

**Cierre.** Prueba con un workspace de mil requests: la app contesta otro canal mientras exporta. Los e2e
que esperan archivos sueltos en la carpeta elegida pasan a mirar la carpeta propia; se corren una vez.

## Deudas

Ninguna todavía.
