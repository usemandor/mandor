# Plan 02 — Lo que un script fija sale en ese envío, se queda en esta máquina y se ve

## Contexto

Un script fija un valor con `mandor.variables.set`. Hay dos destinos y ninguno está bien:

- **Si el entorno declara ese nombre, el script escribe en el entorno.** `intoEnvironment`
  (`packages/runner/src/script/run-chain.ts`) se lo da a `createScriptEnvironment`
  (`packages/host/src/script/script-environment.ts`), que reescribe el archivo. De ahí salen tres
  fallos:
    - El envío que lo fijó sale con el valor viejo. El entorno se leyó antes de los scripts, y el
      valor ya no está entre los de script (`release`). Pasa en `onBeforeRequest`
      (`packages/runner/src/request/request-scripts.ts`) y en `onBeforeConnect`
      (`apps/async/src/main/ws/before-connect.ts`). La CLI, que no tiene ese destino, manda el nuevo.
    - Un `baseUrl` que fijó un script pasa por escrito por la persona. El siguiente envío le manda
      los secretos a ese host, contra lo que promete `SECURITY.md`.
    - Un token de login entra al archivo del origen, se commitea y llega a los demás.
- **Si no lo declara, vive en memoria** y se pierde al cerrar. Realtime no lo usa en mensajes ni en
  operaciones (`resolve-ws-send.ts`, `resolve-ws-operation.ts`), y en ninguna app lo usan el esquema
  GraphQL ni el código generado.

Además, sin entorno elegido un envío resuelve con el entorno por defecto del workspace
(`effectiveEnvironment`), pero lo que fija su script se archiva bajo «ninguno».

`SCRIPTS.md` y `mandor.md` dicen lo contrario del código: que nunca se escribe en el entorno.

## Decisiones base

- **Un script no escribe en el entorno.** Lo que fija vive aparte, en esta máquina, por origen,
  workspace y entorno. Motivo: un script corre en cada envío; escribir el archivo en cada envío
  manda tokens a los demás y abre conflictos.
- **Está por encima de todo lo escrito, y gana lo último que se hizo.** Editar a mano esa variable
  en el entorno borra lo que puso el script.
- **Un nombre marcado secreto sigue secreto cuando lo fija un script.** Se tapa en consola, ventana,
  historial y log; otro script no lo lee; no viaja a un destino que movió un script. Cuenta el
  nombre marcado en el entorno o en los globales, encendido o no, tenga valor aquí o no.
- **Un host que eligió un script no recibe secretos**, tampoco al volver a abrir Mandor.
- **Sobrevive al cierre, cifrado.** Un archivo propio en `userData`, cifrado por `safeStorage`, con
  los topes de hoy. Sin llavero, memoria. No va en `secrets.json`: `keptSecretValues` tapa sus
  valores en lo que se exporta, y un `production` que fijó un script no es un secreto.
- **Se borra con lo suyo.** Entorno, workspace u origen borrados se llevan sus valores; olvidar lo
  que fijaron los scripts y olvidar las aprobaciones, todos.
- **La CLI y el MCP siguen con valores por corrida.** Su almacén es de memoria.

## No entra aquí

- Objetos por ámbito (`mandor.environment`, `mandor.collection`…): descartados. Añaden otra forma de
  decir lo mismo y ningún caso real la pide.
- `mandor.variables.unset`: paridad con Postman, en `pendiente.md` §6.
- Marcar como secreto un nombre que nadie marcó: es de la persona.

## Librerías antes que código

| Pieza            | Candidata                 | Decisión                                              |
| ---------------- | ------------------------- | ----------------------------------------------------- |
| Cifrar en disco  | `safeStorage` de Electron | El que ya guarda los secretos                         |
| Escribir archivo | `atomicWrite` de store-fs | Se usa tal cual, con `inTurn` y `trackWrite` del host |

El plan no añade dependencias.

## Las dos apps

| Pieza                             | Dónde vive       | Quién la usa                                     |
| --------------------------------- | ---------------- | ------------------------------------------------ |
| Nivel script con marca de secreto | `vars`, `runner` | las dos y la CLI                                 |
| Valores guardados y su limpieza   | `host`           | las dos                                          |
| Marca y botón en la fila          | `env`            | las dos                                          |
| Mensajes, operaciones y esquema   | `apps/async`     | Realtime: son de la conexión                     |
| Código generado y esquema HTTP    | `apps/sync`      | Request: Realtime no genera código (`mandor.md`) |

### [x] Fase 1: Lo que fija un script sale en ese envío y no toca el entorno

**Objetivo.** Un valor de `onBeforeRequest` u `onBeforeConnect` sale en ese mismo envío, ningún
archivo del origen cambia y un nombre secreto sigue secreto.

```check
no-file packages/host/src/script/script-environment.ts
no-match packages/runner/src /ChainEnvironment/
contains packages/vars/src/resolution/compose-scope.ts "scriptSecret"
contains packages/runner/src/environment/environment-scope.ts "secretNames"
file packages/runner/src/script/script-place.ts
tested packages/runner/src/script/script-place.ts
```

**Cambios.**

- `runner`: fuera `ChainEnvironment` e `intoEnvironment`; `EnvironmentScope` dice los nombres
  marcados secretos; `variableScopeOf` marca los que fijó un script y la sesión aprende su valor.
- `vars`: el nivel `script` lleva sus nombres secretos (`scriptSecret`).
- `scriptPlaceOf` pasa a `script-place.ts`, una para las dos apps y la CLI: el lugar de los valores es
  el entorno que resuelve, también cuando es el de por defecto. La ventana busca en el mismo.
- `host`: se borra `script-environment.ts` con su prueba.

**No hacer.** Guardar en disco: fase 3.

**Cierre.** `npm run ci:test -- packages/vars/tests packages/runner/tests packages/host/tests/script apps/async/tests/unit-node apps/cli/tests/unit-node`.

### [x] Fase 2: Mensajes, operaciones, esquema y código generado usan lo que fijó un script

**Objetivo.** Lo que se ve al pasar el ratón es lo que sale, en cualquier superficie.

```check
file apps/async/src/main/ws/socket-scope.ts
tested apps/async/src/main/ws/socket-scope.ts
file packages/runner/src/request/question-guard.ts
tested packages/runner/src/request/question-guard.ts
contains apps/sync/src/main/codegen/codegen.handlers.ts "questionGuard"
contains apps/sync/src/main/graphql/graphql.handlers.ts "questionGuard"
```

**Cambios.**

- Realtime: `socketScope` compone los niveles de un socket abierto con los de script; lo usan el
  mensaje, la operación y la clave del esquema. Un socket que vive sin secretos sigue sin ellos.
- Request: `questionGuard` da a una pregunta de la app (esquema, código) la misma regla de destino
  que a un envío, sin correr ningún script.
- OAuth sigue sin ver lo que fijó un script.

**No hacer.** Correr scripts en una pregunta de la app.

**Cierre.** `npm run ci:test -- apps/async/tests/unit-node apps/sync/tests/unit-node packages/runner/tests/request`.

### [x] Fase 3: Lo que fijó un script sobrevive al cierre, cifrado, y se borra con lo suyo

**Objetivo.** Cerrar y abrir Mandor conserva los valores; en el disco no hay ninguno en claro.

```check
file packages/host/src/script/kept-script-variables.ts
tested packages/host/src/script/kept-script-variables.ts
contains packages/host/src/origin/origin-manage.ts "scriptVariables"
contains packages/host/src/workspace/workspace.handlers.ts "scriptVariables"
contains packages/host/src/environment/environment.handlers.ts "scriptVariables"
file packages/runner/src/script/script-place-key.ts
tested packages/runner/src/script/script-place-key.ts
file packages/host/src/environment/edited-names.ts
tested packages/host/src/environment/edited-names.ts
```

**Cambios.**

- `runner`, `script-variables.ts`: `clear` acepta origen, workspace o entorno; `drop` suelta nombres.
- `host`, `kept-script-variables.ts`: abre y guarda el archivo cifrado; un lugar que el llavero no
  puede abrir se queda como está hasta que algo lo cambie.
- Borrar un entorno, un workspace o un origen limpia lo suyo. Editar una variable a mano suelta lo
  que un script puso en ese nombre.

**No hacer.** Nada en la ventana: fase 4.

**Cierre.** `npm run ci:test -- packages/host/tests packages/runner/tests/script`.

### [x] Fase 4: La fila del entorno dice que un script puso otro valor, y deja volver

**Objetivo.** Al abrir Mandor la ventana ya sabe lo que fijaron los scripts. La variable lo dice en
el editor de entornos y en su globo, con un botón que vuelve al valor del entorno.

```check
contains packages/ipc/src/channel/channels.ts "scripts:read-variables"
contains packages/ipc/src/channel/channels.ts "scripts:drop-variable"
file packages/env/src/components/key-value/KeyValueOverride.tsx
tested packages/env/src/components/key-value/KeyValueOverride.tsx
absent SCRIPTS.md "they are gone when Mandor closes"
absent docs/specs/pendiente.md "variables de script persistidas"
```

**Cambios.**

- `ipc`, `host`: leer lo que fijaron los scripts de un workspace, ya tapado, y soltar un nombre.
- `env`: se lee al cargar y tras cada escritura; marca y botón en la fila y en el globo.
- `SCRIPTS.md`, `SECURITY.md`, `mandor.md` y `pendiente.md` dicen lo que hace el código.

**No hacer.** Editar el valor de un script desde la fila: escribir en ella ya lo reemplaza.

**Cierre.** `npm run ci:test -- packages/env/tests packages/host/tests packages/ipc/tests`; e2e en las
dos apps: un script fija una variable del entorno, sale en ese envío, el archivo del origen no
cambia, se cierra y se abre, sigue, y el botón vuelve al valor del entorno. Mirar la fila y el globo
en claro y oscuro.

## Deudas

Ninguna todavía.
