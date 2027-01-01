# `@mandor/icons`

Registro de iconos SVG decorativos para React. Cada intención del registro es un componente
público por nombre (`AddIcon`, `SearchIcon`…); el dibujo se pinta con el color del texto. El
paquete no conoce pantallas ni productos concretos.

## Arquitectura

La fuente de verdad es [`icon-sources.json`](icon-sources.json): una entrada por intención con su
fuente (de `@vscode/codicons` 0.0.46-24, de simple-icons, propia o derivada), su hash y su
estado. Las fuentes propias viven en [`authoring/`](authoring/).
[`tools/build-icons.mjs`](tools/build-icons.mjs) lee el manifiesto con
[`tools/read-icon-sources.mjs`](tools/read-icon-sources.mjs), normaliza cada SVG con
[`tools/normalize-icon-svg.mjs`](tools/normalize-icon-svg.mjs) y genera los componentes
`src/<name>.tsx`, `icon-name.ts`, `icon-registry.ts`, `resolve-icon.ts`, el barril y su test.

```mermaid
flowchart TB
    Manifest[icon-sources.json] --> Read[read-icon-sources.mjs]
    Read --> Normalize[normalize-icon-svg.mjs]
    Normalize --> Build[build-icons.mjs]
    Build --> Components[Componentes por nombre]
    Build --> Names[icon-name.ts]
    Build --> Registry[icon-registry.ts]
    Build --> Resolve[resolve-icon.ts]
```

Cada componente anida sus `<path>` en `IconFrame`: un `<svg>` de `viewBox="0 0 16 16"` con
`fill="currentColor"`, `data-part="icon"`, `aria-hidden="true"` y `focusable="false"`. Los
tamaños son `xs` (12 px, solo dentro de una marca teñida), `sm` (14 px), `md` (16 px, por
defecto), `lg` (24 px) y `xl` (32 px, junto al título de una página). El color explícito va por
el atributo de presentación `color` del frame; sin él, hereda `currentColor`.

El proveedor está encapsulado: solo `packages/icons` lee `@vscode/codicons`, solo en generación.
Lo comprueban la regla `mandor/no-foreign-icon-source`, la frontera `codicons-only-in-icons` de
depcruise y [`tools/tests/icon-provider-boundary.test.mjs`](../../tools/tests/icon-provider-boundary.test.mjs).

## Perfil de dibujo

Iconos **outlined**, ligeros, de interiores abiertos y terminales redondeados; lienzo base
16×16; escalas 14, 16 y 24 px (`sm`/`md`/`lg`) que heredan el peso del grid 16. `outlined`
describe el aspecto: un `path` con `fill="currentColor"` puede representar un aro con centro
transparente. Sin `stroke` ni `fill="none"` en producción: los propios se suben con los
contornos ya expandidos; un stroke editable vale solo en la mesa de dibujo.

Todo dibujo que no es un Codicon cumple la norma de Codicons, se haya hecho aquí o venga de la
web:

| Qué     | Regla                                                                         |
| ------- | ----------------------------------------------------------------------------- |
| Margen  | toda la tinta entre 1 y 15                                                    |
| Centro  | caja de tinta centrada a 0,5 o menos de (8, 8)                                |
| Rejilla | bordes rectos en píxel entero; salvo un asta de 1 px sobre el eje (7,5 y 8,5) |
| Trazo   | 1 ± 0,1 px y puntas redondas de radio 0,5                                     |
| Archivo | `width`, `height` y `viewBox` de 16, `fill="currentColor"` y solo `<path>`    |

Las marcas de proveedor y de transporte llevan su trazo oficial, también relleno, escalado hasta
14 y centrado; nunca una aproximación dibujada aquí. Declaran `"ownWeight": true` y solo deben
margen, centro y archivo. gRPC, SSE, MQTT y STOMP ya tienen la suya: el transporte que llegue
solo añade su fila en la tabla de `TransportLogo`. La bota de STOMP va en línea de 1 px,
sin peso propio: rellena pesaba más que las demás.

Cada fuente que no es de Codicons declara además `considered`, los Codicons que se miraron, y
`reason`, por qué ninguno sirve; ese motivo es el de [`NOTICE.md`](NOTICE.md). `npm run icons`
comprueba las dos cosas y la tabla, y falla nombrando el icono. Lo que no puede medir (metáfora,
peso percibido, radios, lectura a 14 y a 24, claro y oscuro) se mira.

Unas llaves solas dicen **variable**: `braces` es una y `environment`, con un igual dentro, el
entorno que les da valor. Ninguna otra intención se dibuja con ellas: JSON lleva su nombre.

## Uso

### Icono conocido en tiempo de escritura

Importa el componente concreto. Nada de nombres por prop:

```tsx
import { AddIcon } from '@mandor/icons';

function Nuevo() {
    return (
        <span>
            <AddIcon size="sm" />
            Nuevo
        </span>
    );
}
```

Props de apariencia: `size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'`, `color?: CSSProperties['color']` y
`className`. Sin `weight`, sin handlers, sin children: el icono es decorativo y sale oculto del
árbol accesible; el control que lo contiene aporta su nombre.

### Icono que llega en datos

`<Icon name={dato} />` es la última opción: vale solo cuando el nombre llega dinámicamente, con
el registro entero como universo posible (una prop `icon` de un control genérico, un dato de
store). Con un literal, importa el componente concreto; la regla
`mandor/no-foreign-icon-source` rechaza el literal:

```tsx
import { Icon, type IconName } from '@mandor/icons';

function Fila({ icon }: { icon: IconName }) {
    return <Icon name={icon} size="sm" />;
}
```

Cuando la vista elige entre opciones conocidas, importa los concretos y elige entre ellos — una
función de vista devuelve el componente, no un nombre:

```tsx
import { type IconComponent, FileIcon, FolderIcon } from '@mandor/icons';

function iconOf(node: Node): IconComponent {
    return node.kind === 'folder' ? FolderIcon : FileIcon;
}
```

`ICON_NAMES` sigue público como dato para validar nombres y mostrar selectores.

### Añadir o cambiar una intención

**Codicons primero, siempre.** `npm run icons -- --find <palabras>` lista los que un nombre, un
alias, una etiqueta o una descripción acercan a la intención y sus sinónimos. Si alguno satisface
o se parece lo bastante para entenderse, se usa ese. Un dibujo propio existe solo para lo que
Codicons no dice, con `considered` y `reason`; cuando una versión nueva lo traiga, se sustituye y
el propio se borra. Las reglas completas están en la skill `iconography`.

Edita [`icon-sources.json`](icon-sources.json): cita el Codicon o, si no lo hay, añade la fuente a
[`authoring/`](authoring/) (canvas 16, solo `<path>`, relleno `currentColor`), con hash y
procedencia; el propio, además, con `considered` y `reason`. Ejecuta `npm run icons` y revisa lo
generado; `npm run icons -- --check` falla si las salidas quedaron atrás, faltan o sobran. El
registro activo exige toda intención `approved`: el generador se niega a salir con entradas
`candidate`.
