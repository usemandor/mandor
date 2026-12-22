# Plan 01 — Al exportar se elige qué documentos y qué servidores van dentro

> Reescrito el 2026-12-22. El plan anterior (lector propio, enlace en fragmento, publicación
> guardada) se descartó tras comparar Postman, Bruno, Redoc, Scalar y Apidog: un OpenAPI o un
> AsyncAPI con las guías dentro ya lo pinta cualquier visor, sin construir ni mantener uno.

## Contexto

Quien comparte su API saca un OpenAPI (Request) o un AsyncAPI (Realtime) desde el menú de una
colección o con `mandor export`. Hoy ese archivo no sirve para dárselo a un cliente:

- Los documentos del workspace no van. `workspaceDataInScope` los tira al exportar una colección
  (`packages/interop-core/src/workspace/workspace-data-in-scope.ts:24`) y `workspaceToIr` no los
  escribe ni al exportar el workspace: se pierden sin decirlo.
- Los entornos salen todos. El `baseUrl` de cada uno es un servidor del documento, `localhost` y
  staging incluidos (`workspace-data-in-scope.ts:22`), y el diálogo no los enseña. La CLI sí deja
  elegir (`--env`).
- Un entorno sin `baseUrl` no da servidor y nada lo dice (`servers-of-environments.ts:21`).
- En Realtime, exportar una colección no lleva ninguna dirección, y una conexión con `{{var}}` en su
  URL sale rota: `{{sala}}` acaba como `%7B%7Bsala%7D%7D`
  (`packages/interop-formats/src/asyncapi/export/document-servers.ts:39`).

## Decisiones base

- **Las guías van en `info.description`.** Es CommonMark, lo leen todos los visores y no pide una
  extensión propia. Cada documento es una sección con su título (`#`), en el orden de la lista, tras
  la descripción de la colección.
- **Un documento viaja como se lee, no como se guarda.** Sin su front matter; sus encabezados bajan
  un nivel si alguno compite con el título de la sección; un enlace `mandor://` se queda en su
  texto, porque la dirección lleva el nombre del origen y de cosas que no van; un enlace por
  referencia se escribe en línea, para que dos documentos no se pisen las referencias.
- **El formato dice qué más toma del workspace.** `beside` en `InteropFormat`: OpenAPI, entornos y
  documentos; AsyncAPI, conexiones y documentos. Los demás formatos no cambian.
- **Lo que no es de la colección empieza sin marcar, salvo los servidores que ya salían.** Marcar un
  documento es una decisión de quien exporta; los entornos ya iban y ahora se ven y se quitan.
- **La receta se guarda en la línea de comando.** `mandor export` con sus opciones, en un script o
  en CI, es la entrega repetible. Un recurso nuevo en el workspace no hace falta.
- **La página la pinta un visor**, por ejemplo `npx @redocly/cli build-docs api.yaml`. Se documenta;
  no se empaqueta.

## No entra aquí

- Lector propio, enlace para compartir, entrega guardada: descartados. No hay plan que los haga.
- Imágenes dentro de los documentos, `deprecated`, historial de cambios: sin pedido.
- Ordenar los documentos a mano en el diálogo: salen por título; la CLI respeta el orden de `--doc`.

## Librerías antes que código

| Pieza                               | Candidata                                          | Decisión                                                                                                                                           |
| ----------------------------------- | -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Leer el Markdown con sus posiciones | `mdast-util-from-markdown` 2.1.0 (MIT, 2026-10-03) | Entra en `interop-core`. Ya está en el árbol por `react-markdown`. Un `#` dentro de un bloque de código no es un encabezado, y a mano se falla ahí |
| Escribir el Markdown cambiado       | `mdast-util-to-markdown`                           | No entra: reescribe el texto entero con su estilo. Se cambian solo los trozos leídos, por su posición                                              |
| Página para el cliente              | `@redocly/cli` 2.98.0 (MIT)                        | No entra: la usa quien quiera la página, fuera de Mandor                                                                                           |

## Las dos apps

| Pieza                                   | Dónde vive                        | Quién la usa                     |
| --------------------------------------- | --------------------------------- | -------------------------------- |
| Sección de un documento y `beside`      | `interop-core`                    | OpenAPI y AsyncAPI; apps y CLI   |
| Servidores y documentos en el diálogo   | `exchange`                        | Las dos apps, mismo PR           |
| Dirección de una conexión con variables | `interop-core`, `interop-formats` | Realtime y la CLI: solo AsyncAPI |
| `--doc` y `--connection`                | `apps/cli`                        | CLI                              |

## Criterios de entrada

Ningún paquete nuevo.

### [x] Fase 1: Los documentos salen en la descripción del OpenAPI y del AsyncAPI

**Objetivo.** De un workspace con documentos sale un archivo que los lleva, cada uno como una sección
que un visor pinta.

```check
file packages/interop-core/src/workspace/doc-section.ts
tested packages/interop-core/src/workspace/doc-section.ts
file packages/interop-core/src/workspace/document-description.ts
tested packages/interop-core/src/workspace/document-description.ts
contains packages/interop-core/package.json "mdast-util-from-markdown"
contains packages/interop-core/src/workspace/workspace-to-interop.ts "documentDescriptionOf"
contains packages/interop-core/src/workspace/outline-kind.ts "docInDescription"
```

**Cambios.**

- `doc-section.ts`: `docSectionOf(doc)`, el documento como sección.
- `document-description.ts`: la descripción del documento más sus secciones.
- `WorkspaceDoc` gana `body`, el texto sin front matter, que `workspaceDataOf` ya sabe separar
  (`packages/store-fs/src/doc/doc-parts.ts`).
- OpenAPI y AsyncAPI declaran la nota `docInDescription`, con su fila en el libro de pérdidas.

**No hacer.** El diálogo: todavía no los ofrece.

**Cierre.** `npm run ci:test -- packages/interop-core/tests packages/interop-formats/tests packages/store-fs/tests`.

### [ ] Fase 2: Al exportar una colección se eligen los servidores y los documentos

**Objetivo.** El diálogo de las dos apps enseña los servidores y los documentos que el archivo puede
llevar, y el archivo lleva solo lo marcado.

```check
contains packages/interop-core/src/format/interop-format.ts "beside"
contains packages/interop-formats/src/openapi/openapi-format.ts "beside"
contains packages/interop-formats/src/asyncapi/asyncapi-format.ts "beside"
contains packages/interop-core/src/workspace/outline-kind.ts "noServerAddress"
file packages/exchange/src/export/lib/beside-branches.ts
tested packages/exchange/src/export/lib/beside-branches.ts
file packages/exchange/src/export/lib/marked-at-first.ts
tested packages/exchange/src/export/lib/marked-at-first.ts
```

**Cambios.**

- `workspaceDataInScope` y `selectWorkspaceData` reciben `beside`; el árbol ofrece los entornos que
  son servidores, y uno sin `baseUrl` dice por qué no da ninguno.
- `exchange`: ramas «Servidores» y «Documentos» sobre la colección; documentos y conexiones
  empiezan sin marcar.
- Textos en inglés y español.

**No hacer.** Tocar `ChoiceTree`: ya pinta ramas, notas y motivos.

**Cierre.** `npm run ci:test -- packages/exchange/tests packages/host/tests/export` y mirar el diálogo
en las dos apps, en claro y oscuro.

### [ ] Fase 3: Una conexión sale con su dirección legible

**Objetivo.** El servidor de un AsyncAPI dice la dirección de la conexión con sus variables, el valor
que tienen en su entorno y su descripción.

```check
file packages/interop-core/src/workspace/templated-url.ts
tested packages/interop-core/src/workspace/templated-url.ts
contains packages/interop-formats/src/asyncapi/export/document-servers.ts "variables"
contains packages/interop-core/src/workspace/servers-of-connections.ts "description"
```

**Cambios.**

- `templated-url.ts`: `{{var}}` → `{var}` y el valor de cada una, nunca el de una secreta. Lo usan
  los servidores de los entornos y los de las conexiones.
- `servers-of-connections.ts`: el entorno de la conexión, y su descripción.
- `document-servers.ts`: `host` y `pathname` con llaves, y `variables`.

**No hacer.** Headers, params y auth de la conexión: AsyncAPI los pone en bindings y ningún visor
común los pinta.

**Cierre.** `npm run ci:test -- packages/interop-core/tests packages/interop-formats/tests`.

### [ ] Fase 4: La CLI elige documentos y conexiones, y la guía explica cómo sacar la página

**Objetivo.** `mandor export` hace la misma entrega que el diálogo, repetible en CI.

```check
contains apps/cli/src/export/export-options.ts "connection:"
contains apps/cli/src/export/export-usage.ts "--doc <name>"
contains apps/cli/README.md "--doc <name>"
contains README.md "build-docs"
contains docs/specs/mandor.md "docInDescription"
```

**Cambios.**

- `--doc` y `--connection`, repetibles. En una colección añaden; en un workspace dejan solo esos.
  `--doc` ordena las secciones. Un nombre que no existe, o un formato sin sitio, sale 2.
- README, README de la CLI y `mandor.md` §Intercambio.

**No hacer.** Un comando que genere la página.

**Cierre.** `npm run ci:test -- apps/cli/tests`; una corrida real de la CLI y el archivo pintado con
Redoc.

## Deudas

Ninguna todavía.
