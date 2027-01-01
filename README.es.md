<div align="center">

<img src="apps/sync/resources/icon.png" width="88" alt="Mandor Request" />&nbsp;&nbsp;&nbsp;<img src="apps/async/resources/icon.png" width="88" alt="Mandor Realtime" />

# Mandor

**El cliente de APIs que vive en tu disco.**

Envía HTTP, GraphQL, gRPC, WebSocket, Socket.IO, SSE, MQTT y STOMP desde dos apps de escritorio rápidas.<br />
Sin cuenta. Sin nube nuestra. Sin telemetría. Gratis y de código abierto.

[**Descargar**](https://usemandor.com/es/#download) · [Sitio web](https://usemandor.com/es/) · [Docs](https://docs.usemandor.com/es/) · [English](README.md) · [Patrocinar](#patrocina-mandor)

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="site/shots/request-es-dark-2560.webp" />
  <img src="site/shots/request-es-light-2560.webp" width="100%" alt="Mandor Request tras enviar POST {{baseUrl}}/v1/orders: el body JSON del pedido a la izquierda y la respuesta 201 Created en 16 ms a la derecha." />
</picture>

## Ábrelo y envía

Casi todos los clientes de APIs nacieron como herramientas y se volvieron plataformas: un inicio
de sesión antes de tu primer request, tus colecciones en la nube de otro, un plan de pago para la
función que usaste ayer.

Mandor va al revés. Lo abres, escribes una URL y envías. Todo lo que construyes es un archivo
simple en una carpeta tuya, y todo funciona sin conexión, hoy y dentro de diez años.

|                           | **Mandor**                                  | **Un cliente de APIs típico en la nube** |
| ------------------------- | ------------------------------------------- | ---------------------------------------- |
| Antes del primer envío    | nada                                        | una cuenta y un inicio de sesión         |
| Dónde vive tu trabajo     | archivos YAML y Markdown en tu disco        | los servidores del proveedor             |
| Sincronizar con tu equipo | un repositorio que ya tienes, sin licencias | un plan por usuario                      |
| Secretos                  | el almacén seguro de tu sistema operativo   | la nube del proveedor                    |
| Telemetría                | ninguna                                     | casi siempre                             |
| Precio                    | gratis y de código abierto                  | un plan gratis y luego una suscripción   |

## Dos apps, cada una hecha para su trabajo

Un request que responde una vez y un socket que sigue hablando son trabajos distintos, así que
cada uno tiene su propio banco de trabajo en vez de una sola ventana abarrotada. Instala una o las
dos: se ven y se usan igual, y cada una guarda sus propios workspaces.

### Mandor Request: para todo lo que responde una vez

- **HTTP con todos los métodos**, incluido el nuevo `QUERY`, y la URL enviada tal como la
  escribiste, codificada una sola vez.
- **GraphQL** con autocompletado desde el esquema del servidor y la documentación de cada tipo
  junto al editor.
- **gRPC** desde tus archivos `.proto` o desde lo que el servidor cuenta de sí mismo, unary y
  server streaming, con el status, los trailers y los detalles tal como llegaron.
- **Entornos y variables.** `{{baseUrl}}` pasa de Local a Staging con un clic. Una variable que no
  definiste queda como texto y nunca bloquea un envío.
- **OAuth 2.0** con PKCE o client credentials, configurado una vez en una colección o una carpeta
  y heredado por todo lo que tiene debajo.
- **Cookies** guardadas y devueltas como lo haría un navegador, y un **historial** de cada envío
  con su respuesta, privado y que nunca se sincroniza.
- **JSON Schema** revisa los bodies mientras escribes, y un error se subraya donde está. Genera un
  schema desde una respuesta con un clic.
- **Código** en curl, JavaScript, Node.js, Python, Go, Java, C#, PHP y PowerShell.
- **Trae tus colecciones.** Importa OpenAPI (incluido 3.2), Postman, Insomnia, Bruno, HAR y curl.
  Si importas el mismo documento más tarde, solo se actualiza lo que cambió.

### Mandor Realtime: para todo lo que sigue hablando

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="site/shots/realtime-es-dark-2560.webp" />
  <img src="site/shots/realtime-es-light-2560.webp" width="100%" alt="Mandor Realtime conectado a un servidor Socket.IO: el mensaje order:update en el compositor y la Actividad con cada evento enviado y su acknowledgement." />
</picture>

- **WebSocket, Socket.IO (v2 a v4), GraphQL sobre WebSocket, gRPC, Server-Sent Events, MQTT (3.1.1
  y 5) y STOMP**, cada conexión guardada con su URL, sus headers y su entorno.
- **Una actividad en vivo** con cada marco que entra y sale, su tiempo y el detalle completo de
  cada mensaje.
- **Socket.IO bien hecho.** El JSON sale como valor, los eventos llegan enteros y cada
  acknowledgement queda enlazado al mensaje que responde, aunque llegue tarde.
- **Reconexión que te dice por qué** cayó una conexión, y grabación de sesiones.
- **Un schema por mensaje** que revisa lo que envías y lo que llega.
- **AsyncAPI de ida y vuelta.** Importa un documento como conexiones y mensajes listos para usar,
  o exporta tu workspace como uno.

## Un request es también tu contrato

Guarda junto al request la respuesta que esperas, con su schema. Eso mismo se envía, se prueba en
CI, se lee como documentación y sale como OpenAPI.

- **Modelos por su nombre.** Escribe `{"$ref": "Customer"}` y el editor muestra ahí mismo lo que
  tiene `Customer`, en un tono más tenue. El archivo guarda solo el `$ref`.
- **Respuestas compartidas.** Un 401 se escribe una sola vez y lo usan los requests que quieras.
- **Comprobado contra el servidor.** Un ejemplo se compara con lo que llega, y
  `mandor run --strict` falla cuando difiere.
- **OpenAPI de ida y vuelta.** Modelos, respuestas, ejemplos y docs salen juntos, y volver a
  importar el documento conserva lo que editaste.

## Docs y requests, lado a lado

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="site/shots/docs-es-dark-2560.webp" />
  <img src="site/shots/docs-es-light-2560.webp" width="100%" alt="Mandor Request dividido en dos: el doc Orders API a la izquierda, con su tabla de estados y un diagrama de secuencia, y el request Create order con su respuesta 201 a la derecha." />
</picture>

**El conocimiento de tu equipo vive junto a las llamadas.** Getting started, autenticación, códigos
de error, webhooks, un changelog: escríbelos como páginas Markdown en el workspace, con tablas,
código y diagramas Mermaid dibujados ahí mismo. Se sincronizan con todo lo demás, así que quien
abra el workspace encuentra la guía al lado del request que explica, no en una wiki que nadie
actualiza.

**Todas las pestañas que necesites, en una sola ventana.** Abre requests, docs y conexiones lado a
lado: divide la vista, arrastra una pestaña de un grupo a otro y lee el doc mientras envías el
request que describe.

## Lo que comparten las dos apps

**Colecciones que llevan su contexto.** Las carpetas tienen sus propias variables, auth, headers y
docs, y todo lo que está debajo los hereda.

**Secretos que no se mueven.** Marca un valor como secreto y va al almacén seguro de tu sistema.
Nunca se escribe en tus archivos ni se sincroniza.

**Sincronización sin proveedor.** Apunta tu trabajo a un repositorio que ya tienes. Mandor lo
mantiene sincronizado en segundo plano con tus propias credenciales, sin comandos y sin jerga.
Cuando dos personas editan el mismo campo, ves las dos versiones lado a lado y eliges. Nunca
reescribe la historia del otro lado.

**Scripts en un sandbox.** JavaScript antes y después de un request, para firmar, encadenar o
probar. Los scripts corren aislados, sin sistema de archivos, sin módulos y sin acceso a la app, y
un script que vino de otra persona espera tu aprobación. Los detalles están en
[SCRIPTS.md](SCRIPTS.md).

**Entra y sal cuando quieras.** Exporta un workspace, una colección o una carpeta como OpenAPI,
AsyncAPI, Postman, Insomnia, Bruno o un archivo de Mandor. Nada te retiene aquí salvo la app misma.

**Documentación que acompaña a tu API.** Al exportar una colección a OpenAPI o AsyncAPI eliges los
requests, los servidores y los docs de tu workspace que van dentro. Tus primeros pasos y tu guía de
errores abren el documento como secciones de su descripción, así que cualquier visor los muestra
encima de los endpoints.

**Una herramienta de escritorio de verdad.** Paleta de comandos, navegación con teclado, temas
claro y oscuro, 24 temas de editor y la interfaz en diez idiomas.

## Tus datos, a la vista

```text
mandor.yaml
workspaces/
  q7m2x9c4k1ta/                 # Pagos
    workspace.yaml
    environments/
      h3v8n0r5w2pe.yaml         # Staging: sus variables, sin los secretos
    collections/
      b6d1s7y3f9qz/             # Pedidos
        collection.yaml         # sus variables, auth, headers y scripts
        u4k8e2m6t0jc.yaml       # Crear pedido: un archivo por request
    connections/                # sockets de Mandor Realtime
    docs/
      r1g5p9a3x7lw.md           # una página Markdown
.mandor/                        # privado de esta máquina: historial, nunca se sincroniza
```

Sin base de datos, sin binarios, sin encierro. Si Mandor desapareciera mañana, tu trabajo seguiría
abriéndose en cualquier editor de texto.

Un workspace entero también cabe en un archivo del
[formato abierto](https://docs.usemandor.com/es/reference/workspace-file.html), cuyo JSON Schema está
publicado, así que cualquier herramienta puede leerlo.

## El mismo trabajo, en tu terminal y en CI

`mandor`, la línea de comandos, corre tus colecciones con sus scripts y tests, y termina con un
código que tu pipeline entiende. Necesita Node 22.19 o posterior.

```sh
npm install -g @usemandor/cli
mandor ls                                          # todos los workspaces de esta máquina
mandor run "Pagos/Pedidos" --env Staging           # una colección, una carpeta o un request
mandor send https://api.example.com/health         # un request, sin guardar nada
mandor import openapi.yaml --workspace Pagos       # OpenAPI, Postman, Insomnia, Bruno, HAR, AsyncAPI
mandor export Pagos --format openapi --out openapi.yaml
```

En [CI](https://docs.usemandor.com/es/cli/ci.html) no necesita app, cuenta ni servidor: solo la carpeta
que tu trabajo sincroniza. `--out` escribe reportes JSON y JUnit, los secretos llegan por
`MANDOR_VAR_<NOMBRE>` y ningún reporte los imprime. `mandor export --check` falla cuando el OpenAPI de
tu repositorio ya no coincide con el workspace.

## Deja que tu agente de IA lo use

`mandor mcp` sirve tus workspaces a un agente de IA. Pídele una API y mira aparecer los requests en la
app: los diseña, le da a cada código un ejemplo con su schema, escribe los docs, corre las pruebas y
exporta el contrato. Nunca pisa lo que editaste desde que leyó, y puedes deshacer todo lo que hizo.

En Claude Code, el plugin trae el servidor y la skill que le enseña a trabajar con Mandor, y pregunta
qué puede hacer el agente:

```
/plugin install mandor --marketplace usemandor/mandor
```

En cualquier otro cliente, arranca el servidor con el permiso que elijas y agrega la skill:

```sh
npx -y @usemandor/cli mcp --permission test
npx skills add usemandor/mandor
```

| `--permission`        | El agente puede                                                      |
| --------------------- | -------------------------------------------------------------------- |
| `write` (por defecto) | leer y escribir tus archivos, sin enviar nada                        |
| `send`                | además enviar requests y correr colecciones                          |
| `test`                | además correr sus scripts y pruebas                                  |
| `test-secrets`        | además enviar secretos, leídos de `MANDOR_VAR_<NOMBRE>` del servidor |

Nunca lee el valor de un secreto. [Cómo construir una API con un
agente](https://docs.usemandor.com/es/mcp/build-api.html).

## Principios

- **Local primero.** Todo funciona sin conexión, siempre. Nada de lo que hoy funciona en local va
  a exigir un servidor.
- **Sin cuenta.** Ni ahora ni como venta adicional más adelante.
- **Sin telemetría.** Las apps no envían nada sobre ti ni sobre tu trabajo. Además del tráfico que
  tú envías, solo preguntan a GitHub si hay una versión nueva, y en modo **Manual** ni eso.
- **Tus secretos son tuyos.** Un valor que marcas como secreto nunca sale de tu máquina.
- **Nada corre a tus espaldas.** El código que no escribiste no corre hasta que lo digas.

## Instalar

Windows (instalador), macOS (dmg) y Linux (AppImage, deb). Mandor está en **beta**: descarga la
última versión de cada app desde el [sitio web](https://usemandor.com/es/#download) o desde
[Releases](https://github.com/usemandor/mandor/releases). En Windows y con el AppImage la app se
actualiza sola; en macOS y con el deb te avisa cuando hay una versión nueva.

> [!NOTE]
> **Instaladores sin firma.** Los instaladores todavía no llevan certificado de firma de código,
> así que el sistema pregunta una vez antes del primer arranque:
>
> - **Windows.** SmartScreen dice que protegió tu PC: elige **Más información → Ejecutar de todas
>   formas**. Con Smart App Control activo, Windows no ejecuta ninguna app sin firma.
> - **macOS.** El primer arranque se rechaza. Abre **Configuración del Sistema → Privacidad y
>   seguridad** y elige **Abrir igualmente** junto al nombre de la app.
> - **Linux.** Haz ejecutable el AppImage y córrelo, o instala el deb con
>   `sudo apt install ./<archivo>.deb`.

Cada release lleva `SHA256SUMS` y una atestación de procedencia: GitHub firma que cada archivo
salió del workflow de release de este repositorio, en ese tag. Con la
[CLI de GitHub](https://cli.github.com):

```sh
gh attestation verify <archivo> --repo usemandor/mandor
```

Para enterarte de cada release: **Watch → Custom → Releases**.

## Patrocina Mandor

Mandor es gratis y seguirá siéndolo. Lo construye y mantiene una sola persona. Si te ahorra tiempo
a ti o a tu equipo, [patrocinarlo en GitHub](https://github.com/sponsors/joalvm) lo mantiene en
marcha. El patrocinio paga:

- **Instaladores firmados**: una cuenta de Apple Developer y un certificado de firma para Windows,
  para que el sistema deje de avisarte antes del primer arranque.
- **Tiempo** para mantener dos apps y una línea de comandos en Windows, macOS y Linux.

Un patrocinio único ayuda tanto como uno mensual, y una empresa puede patrocinar desde su
organización de GitHub, con su logo en este README. ¿No puedes patrocinar? Una estrella, un reporte
de error o una recomendación a un colega también ayudan.

## Contribuir

Los pull requests son bienvenidos. [CONTRIBUTING.md](CONTRIBUTING.md) explica cómo está organizado
el código y qué gates debe pasar un cambio; tu primer pull request te pide firmar el
[CLA](CLA.md). Las vulnerabilidades se reportan en privado, como describe
[SECURITY.md](SECURITY.md). Los issues están abiertos: cuéntanos qué hace mal tu cliente actual.

## Licencia

Mandor es software libre bajo la [GNU Affero General Public License v3.0 only](LICENSE).
Copyright (C) 2026 Alejandro Vilchez. Los nombres y logos son marcas y no están cubiertos por la
licencia: ver [TRADEMARKS.md](TRADEMARKS.md).
