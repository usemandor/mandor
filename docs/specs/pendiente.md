# Mandor — lo que falta

Fecha: 2026-11-13. Lo hecho: [mandor.md](mandor.md). Cada fila se comprobó contra el código ese día;
antes de planear una, se vuelve a comprobar. Al cerrarse, la fila se borra de aquí y lo construido
pasa a `mandor.md`.

## 1. Publicación

Objetivo: que instalarlo no dé miedo. La beta sale por tag, sin certificado: Windows sin firmar y
macOS firmado ad hoc. Lo que se puede comprobar es la procedencia (`gh attestation verify`).

| Falta                         | Nota                                                                                                                                                                           |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Firma de Windows              | SignPath Foundation, gratis para código abierto: la solicitud la hace el dueño del repo. Alternativas: Microsoft Store (firma la tienda, pide el target `appx`), Azure de pago |
| Firma y notarización de macOS | Puerta externa: cuenta de desarrollador de pago. Hasta entonces macOS avisa de la versión nueva y no la instala (`manual-only`)                                                |
| Checklist de release          | Incluye e2e completo en las tres plataformas: un cambio de flags de V8 en main tumbó la app y solo el e2e completo lo vio                                                      |
| Comprobar a mano una vez      | El primer tag de cada app de punta a punta: release, feed y actualización desde él; worker de import dentro del asar de un instalador real; vigía del repo en Windows y macOS  |

Terminado: instaladores de Windows firmados y de macOS notarizados, `verify` y e2e verdes en CI,
una actualización beta → estable sobre instalación real.

## 2. Tests que fallan a veces solo en Windows

El repo ya es público y sus minutos de Actions son gratis: se pueden perseguir. Mientras tanto,
un fallo de esta lista se relanza con `gh run rerun <run> --failed`.

| Test                                                       | Síntoma                | Hipótesis                                             |
| ---------------------------------------------------------- | ---------------------- | ----------------------------------------------------- |
| `packages/host/tests/repo/commit-scheduler.test.ts`        | llega un commit de dos | `git` lento en el runner                              |
| `packages/host/tests/sync/merge-divergence.test.ts`        | timeout de 30 s        | varios `git` por paso                                 |
| `packages/host/tests/origin/clone-origin.handlers.test.ts` | `EBUSY` al borrar      | un handle abierto (vigía o `git` hijo) en el teardown |

Orden: (1) el workflow `flakes` (`gh workflow run flakes -f spec=<ruta> -f repeat=<n>`, o una rama
`flakes/**` para un archivo que aún no está en `main`) repite el test en `windows-latest` sin
reintento y guarda la traza al fallar, hasta ver rojo; (2) arreglar la causa que el rojo señale, con su test de
regresión; (3) quitar los `maxRetries` de `origin-handlers-fixture.ts` y `local-repo-layout.test.ts`:
tapan una fuga, no la arreglan. Nunca subir reintentos ni timeouts para que pase. El techo de
`expect.poll` (10 s) ya está en `vitest.config.ts`.

## 3. Residuales conocidos

Acotados, ninguno crece sin tope. Los **decidir** se preguntan antes de tocar.

| Residual                                                                                                                                                                                                    | Peso  |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| **Decidir**: los secretos de sesión (`rememberSessionSecrets`) crecen con cada renovación OAuth; sube el costo de redactar cada push. Topar arriesga no redactar un token viejo que un socket largo aún usa | medio |
| **Decidir**: los secretos de un entorno borrado siguen cifrados en `userData`                                                                                                                               | bajo  |
| Body huérfano en disco si `recordHistory` falla tras renombrar                                                                                                                                              | bajo  |
| El diálogo de cookies pinta hasta 3300 chips sin ventana                                                                                                                                                    | bajo  |
| Los jars de cookies no se sueltan al dejar el origen (acotados por `trimJar`)                                                                                                                               | bajo  |
| `folded` / `examplesClosed` no se podan al borrar una carpeta                                                                                                                                               | bajo  |
| El visor de body decodifica todo por cada ventana pedida al hacer scroll (O(n)); pide decodificar en streaming                                                                                              | bajo  |
| dockview retiene el árbol de una pestaña cerrada hasta 500 ms ([dockview#1755](https://github.com/dockview/dockview/issues/1755)); subir cuando salga el arreglo                                            | bajo  |
| Realtime: el valor de una variable cambia con la misma plantilla en la URL: la barra no lo detecta, solo compara plantillas                                                                                 | bajo  |
| TypeScript 7 retenido en `dependabot.yml` hasta que typescript-eslint lo acepte                                                                                                                             | bajo  |
| Interfaz, Realtime: en Actividad, un payload de varias líneas muestra solo la primera                                                                                                                       | medio |
| **Comprobar**: el README promete el detalle de cada mensaje en la Actividad de Realtime; en una prueba automática, abrir una fila no lo mostró                                                              | medio |
| **Comprobar**, Realtime: en el compositor, seleccionar todo y pegar con la API de Playwright dejó un `"}` sobrante y el payload salió como texto; puede ser solo de la prueba                               | medio |
| Interfaz: la pestaña inactiva de un grupo sin foco casi no se lee                                                                                                                                           | bajo  |
| Interfaz: la última pestaña queda pegada al botón `+`                                                                                                                                                       | bajo  |

## 4. Documentación pública atrasada

- Registrar el schema del formato en SchemaStore cuando la URL del sitio sea definitiva.
- `packages/README.md`: nombra `collection` (es `collections`) y le faltan `codegen`, `exchange`,
  `graphql`, `transport-sync`, `updates`. Sus tablas de dependencias se escribieron a mano: o se
  generan de los manifiestos o se quitan.

## 5. Huecos de producto

Sin plan todavía. Comprobado contra Postman, Bruno, Yaak, Hoppscotch, Insomnia, Apidog y Mockoon
el 2026-11-13; se vuelve a comprobar antes de planear uno. El hueco está en Realtime: ningún
cliente de escritorio trata los sockets como algo que se prueba, solo como algo que se mira.

### Lo que nadie cubre

Ordenado por valor sobre costo.

| Hueco                                                                  | App      | Quién se acerca                                                                  | Por qué ayuda                                                                                                                                                                     |
| ---------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Versiones y restaurar de un origen                                     | las dos  | Postman lo tiene en su nube; Bruno y Yaak enseñan git crudo (rama, commit, push) | Debajo hay git y el usuario no ve qué cambió una sincronización ni puede volver atrás. Es la ventaja ya pagada que no se enseña. Sin vocabulario de git: «versiones», «restaurar» |
| Varias conexiones como distintos usuarios en una sola línea de tiempo  | Realtime | Nadie; `wsdirector` lo hace por CLI y sin Socket.IO                              | Salas, presencia y chat se prueban viendo «A envía, B recibe». Hoy son pestañas sueltas                                                                                           |
| Escenario: enviar A, esperar un mensaje que cumple X en N ms, enviar C | Realtime | Postman no corre scripts en WebSocket; Apidog lo anuncia y su FAQ lo niega       | Es la prueba natural de un socket. Los scripts de hoy son de conexión, no de mensaje. Abre runner y CI                                                                            |
| Importar los marcos WebSocket de un HAR                                | Realtime | Nadie. Chrome y Firefox ya los exportan en `_webSocketMessages`                  | Una sesión real del navegador pasa a colección. Barato: el importador de HAR existe                                                                                               |
| Mismo request contra dos entornos, con diff de las respuestas          | Request  | Nadie en los clientes grandes; Yaak guarda historial sin comparar                | «¿Qué cambió entre staging y producción?» se resuelve hoy pegando JSON en otra herramienta                                                                                        |
| Grabar una sesión y servirla como servidor falso local                 | Realtime | Mockoon simula WebSocket sin Socket.IO ni AsyncAPI; Microcks pide contenedores   | El frontend trabaja sin backend, desde lo que el socket ya dijo                                                                                                                   |
| Decodificar marcos binarios (protobuf, msgpack) con su esquema         | Realtime | Apidog decodifica msgpack en bodies HTTP; en marcos, solo crudo                  | Hoy se lee hex y se adivina                                                                                                                                                       |
| Marcar en vivo el marco que viola el AsyncAPI                          | Realtime | Sin comprobar                                                                    | Deriva de contrato a la vista, sin escribir un test                                                                                                                               |
| Reimportar un AsyncAPI sin perder lo editado                           | Realtime | En OpenAPI ya lo hacen Bruno y Apidog; en AsyncAPI, sin comprobar                | `merge` ya une tres versiones; falta enseñar qué quedó viejo                                                                                                                      |

### Lo que otros ya tienen

Paridad, no diferencia. Entra cuando un usuario lo pida.

| Hueco                                       | App      | Nota                                                                                                                                                                       |
| ------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Runner de colección en la ventana           | Request  | `@mandor/runner` ya corre colecciones para la CLI; falta la superficie en la app                                                                                           |
| SSE                                         | Realtime | Yaak y Hoppscotch lo tienen. `undici` ya está                                                                                                                              |
| Snippets de conexión                        | Realtime | Request genera código; Realtime no (wscat, cliente JS, Python)                                                                                                             |
| `mandor import --check`                     | CLI      | `export --check` falla en CI si el contrato quedó atrás; falta el inverso: que `import --dry-run` salga 1 si traería algo                                                  |
| Exportar HAR                                | Request  | HAR entra y no sale; el historial ya tiene los datos                                                                                                                       |
| Reimportar un OpenAPI sin perder lo editado | Request  | Bruno lo tiene con cupo por plan                                                                                                                                           |
| Accesibilidad automática                    | las dos  | `npm run design` comprueba marcado; nada corre axe ni prueba contraste por tema                                                                                            |
| Comparar dos versiones de un schema GraphQL | las dos  | Qué cambió entre el schema guardado y el que llega, y qué operaciones guardadas dejan de validar contra él. Hoy el schema nuevo reemplaza al anterior sin decir qué cambió |
| Más idiomas                                 | las dos  | Solo `en` y `es`. `npm run i18n` ya admite más                                                                                                                             |

## 6. Horizonte

Cada uno entra solo cuando cumple su criterio.

| Idea                 | Entra cuando                                                                         |
| -------------------- | ------------------------------------------------------------------------------------ |
| Temas de interfaz    | Uso diario de las dos apps. Uno por PR sobre los tokens de `packages/ui/src/styles/` |
| gRPC                 | El puerto de transporte aguantó dos añadidos. Entra en Realtime                      |
| MQTT, STOMP          | Igual. Uno por PR                                                                    |
| Plugins de terceros  | Existe una segunda implementación real de un transporte                              |
| Colaboración en vivo | Nunca mientras el trinquete siga en pie                                              |

**Scripts, fuera de v1**: `setNextRequest`, datasets, visualizador, módulos, `unset`, scripts de
workspace, scripts por mensaje en Realtime.
