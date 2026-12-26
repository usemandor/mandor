<div align="center">

<img src="apps/sync/resources/icon.png" width="88" alt="Mandor Request" />&nbsp;&nbsp;&nbsp;<img src="apps/async/resources/icon.png" width="88" alt="Mandor Realtime" />

# Mandor

**El cliente de APIs que vive en tu disco.**

Envía HTTP, GraphQL, WebSocket y Socket.IO desde dos apps de escritorio rápidas.<br />
Sin cuenta. Sin nube nuestra. Sin telemetría. Gratis y de código abierto.

[**Descargar**](https://usemandor.com/es/#download) · [Sitio web](https://usemandor.com/es/) · [English](README.md) · [Patrocinar](#patrocina-mandor)

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="site/shots/request-dark-2560.webp" />
  <img src="site/shots/request-light-2560.webp" width="100%" alt="Mandor Request tras enviar POST {{baseUrl}}/v1/orders: el body JSON del pedido a la izquierda y la respuesta 201 Created en 16 ms a la derecha." />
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
dos: comparten colecciones, entornos, docs y sincronización.

### Mandor Request: para todo lo que responde una vez

- **HTTP con todos los métodos**, incluido el nuevo `QUERY`, y la URL enviada tal como la
  escribiste, codificada una sola vez.
- **GraphQL** con autocompletado desde el esquema del servidor y la documentación de cada tipo
  junto al editor.
- **Entornos y variables.** `{{baseUrl}}` pasa de Local a Staging con un clic. Una variable que no
  definiste queda como texto y nunca bloquea un envío.
- **OAuth 2.0** con PKCE o client credentials, configurado una vez en una colección o una carpeta
  y heredado por todo lo que tiene debajo.
- **Cookies** guardadas y devueltas como lo haría un navegador, y un **historial** de cada envío
  con su respuesta, privado y que nunca se sincroniza.
- **Validación con JSON Schema** del body, marcada mientras escribes; genera un esquema desde una
  respuesta con un clic.
- **Snippets de código** en curl, PowerShell, fetch, axios, PHP, Python, Go, Java y C#.
- **Trae tus colecciones.** Importa OpenAPI (incluido 3.2), Postman, Insomnia, Bruno, HAR y curl.
  Si importas el mismo documento más tarde, solo se actualiza lo que cambió.

### Mandor Realtime: para todo lo que sigue hablando

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="site/shots/realtime-dark-2560.webp" />
  <img src="site/shots/realtime-light-2560.webp" width="100%" alt="Mandor Realtime conectado a un servidor Socket.IO: el mensaje order:update en el compositor y la Actividad con cada evento enviado y su acknowledgement." />
</picture>

- **WebSocket, Socket.IO (v2 a v4) y GraphQL sobre WebSocket**, cada conexión guardada con su URL,
  sus headers y su entorno.
- **Una actividad en vivo** con cada marco que entra y sale, su tiempo y el detalle completo de
  cada mensaje.
- **Socket.IO bien hecho.** El JSON sale como valor, los eventos llegan enteros y cada
  acknowledgement queda enlazado al mensaje que responde, aunque llegue tarde.
- **Reconexión que te dice por qué** cayó una conexión, y grabación de sesiones.
- **Esquemas por mensaje** que revisan lo que envías.
- **AsyncAPI de ida y vuelta.** Importa un documento como conexiones y mensajes listos para usar,
  o exporta tu workspace como uno.

## Docs y requests, lado a lado

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="site/shots/docs-dark-2560.webp" />
  <img src="site/shots/docs-light-2560.webp" width="100%" alt="Mandor Request dividido en dos: el doc Orders API a la izquierda, con su tabla de estados y un diagrama de secuencia, y el request Create order con su respuesta 201 a la derecha." />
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
claro y oscuro, en inglés y en español.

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

Un workspace entero también cabe en un archivo del [formato abierto](https://usemandor.com/es/open-format.html),
cuyo JSON Schema está publicado, así que tu editor lo completa y lo revisa:

```yaml
# yaml-language-server: $schema=https://usemandor.com/schemas/workspace/1.1.1/workspace.schema.json
```

## El mismo trabajo, en tu terminal y en CI

`mandor`, la línea de comandos, corre tus colecciones con sus scripts y tests, y termina con un
código que tu pipeline entiende. Necesita Node 22.19 o posterior.

```sh
npm install -g @usemandor/cli
mandor ls                                          # todos los workspaces de esta máquina
mandor run "Pagos/Pedidos" --env Staging           # una colección, una carpeta o un request
mandor import openapi.yaml --workspace Pagos       # OpenAPI, Postman, Insomnia, Bruno, HAR, AsyncAPI
mandor export Pagos --format openapi --out openapi.yaml
mandor validate pagos.mandor.yaml                  # revisa un archivo contra el formato abierto
```

En una terminal el reporte se dibuja en vivo y a color; `--json` imprime un solo documento JSON
para otro programa. Los secretos solo llegan por `--var` o por variables llamadas
`MANDOR_VAR_<NOMBRE>`, y ningún reporte los imprime. En GitHub Actions:

```yaml
- uses: actions/checkout@v7
  with:
      repository: acme/api-collections # donde se sincroniza tu trabajo de Mandor
      path: collections
      token: ${{ secrets.COLLECTIONS_TOKEN }}
- uses: actions/setup-node@v7
  with:
      node-version: 22
- run: npx @usemandor/cli run "Pagos/Pedidos" --repo collections --env Staging --out reports
  env:
      MANDOR_VAR_API_TOKEN: ${{ secrets.API_TOKEN }}
- uses: actions/upload-artifact@v7
  if: always()
  with:
      name: mandor-reports
      path: reports # mandor-results.json y mandor-junit.xml
```

Mantén al día tu OpenAPI publicado: `mandor export --check` no escribe nada y falla cuando el
archivo de tu repositorio ya no coincide con la colección de la que sale.

Dale a un cliente una sola página con lo que necesita: los requests, el servidor y los docs que
elijas, dibujados por cualquier visor de OpenAPI. Con Redocly es un archivo HTML que puedes enviar
o alojar donde quieras, y `--inlineBundle` deja sus scripts dentro:

```sh
mandor export "Pagos/Público" --format openapi --env Producción \
  --doc "Primeros pasos" --doc Errores --out pagos.yaml
npx @redocly/cli build-docs pagos.yaml --inlineBundle --output pagos.html
```

## Deja que tu agente de IA lo use

`mandor mcp` sirve tus workspaces a un agente de IA por MCP. El agente los lee, crea y actualiza
colecciones, requests, mensajes y conexiones, e importa documentos de APIs. Cada edición comprueba
que nada cambió desde que el agente leyó, y queda en la historia que Mandor sincroniza.

```sh
claude mcp add mandor -- npx -y @usemandor/cli mcp
```

Nada sale a la red salvo que lo permitas:

| Opción                | Deja al agente                                                     |
| --------------------- | ------------------------------------------------------------------ |
| `--allow-execute`     | enviar requests y correr colecciones, a la URL escrita en cada uno |
| `--allow-secrets-env` | enviar secretos, leídos de `MANDOR_VAR_<NOMBRE>` del servidor      |
| `--allow-scripts`     | correr los scripts y tests de lo que envía                         |

O dilo todo en un solo valor: `--permission write`, `send`, `test` o `test-secrets`. El valor de
un secreto nunca llega al agente.

En Claude Code, el plugin `mandor` instala el servidor y la skill que enseña al agente a trabajar
con Mandor, y pregunta qué puede hacer el agente:

```
/plugin install mandor --marketplace usemandor/mandor
```

Cualquier otro agente: instala la skill desde [skills.sh](https://skills.sh), con `-g` para todos
tus proyectos:

```sh
npx skills add usemandor/mandor
```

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
