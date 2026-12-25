# Plan 05 — Exportar es elegir el formato y lo que sale, con las piezas de importar

## Contexto

- **El diálogo no se parece a ninguno.** `ExportDialog` (`packages/exchange/src/export/components/dialog/ExportDialog.tsx`)
  usa el árbol dentro de una caja con otro radio y otro relleno, un botón «Cancelar» junto al primario y una
  altura que depende de lo que lleve dentro.
- **La ventana espera mirando.** `save` (`packages/exchange/src/export/hooks/useExportFlow.ts:115`) deja el
  diálogo abierto hasta que main termina. Un workspace grande no dice cuánto lleva ni se puede parar, aunque
  main ya lo sabe desde el [plan 03](03-exportar-sin-pisar.md).

## Decisiones base

- **Aquí el árbol se queda.** Elegir qué sale es la razón de este diálogo.
- **La misma hoja que importar.** 640×524, la misma barra, la misma lista. Se comparten las piezas, no se
  copian: lo que hoy vive en `import/` y sirve a las dos sube dentro de `exchange`.
- **Un workspace se exporta en la tarjeta.** El diálogo se cierra al elegir dónde y la tarjeta cuenta los
  documentos. Una colección tarda menos que un parpadeo: solo avisa al terminar.
- **Un aviso simple al terminar**, «Documento exportado», sin decir dónde ni cuántos.

## No entra aquí

- Más formatos, y HAR de salida.
- Recordar la última selección: cada export empieza con todo marcado.

## Librerías antes que código

Sin dependencias nuevas.

## Las dos apps

| Pieza             | Dónde vive | Quién la usa                            |
| ----------------- | ---------- | --------------------------------------- |
| Diálogo y tarjeta | `exchange` | las dos                                 |
| Formatos          | cada app   | la suya: los de la tabla de diferencias |

## Criterios de entrada

Nada nuevo en `packages/` con una sola app detrás.

### [x] Fase 1: El diálogo usa la hoja de importar

**Objetivo.** Los dos diálogos se leen como uno: misma medida, misma barra, misma lista.

```check
no-file packages/exchange/src/export/components/dialog/ExportFooter.tsx
absent packages/exchange/src/choice/components/tree/ChoiceTree.tsx "bg-surface-raised p-2"
absent packages/exchange/src/export/components/dialog/ExportDialog.tsx "messages('cancel')"
no-match packages/i18n/src/lang/es/export.json /"cancel"/
```

**Forma.** Barra: selector de formato de 148 a la izquierda, filtro, «Plegar todo». La lista ocupa lo que queda y
no cambia de alto al plegar ni al filtrar. Chevron en cada rama; pulsar una rama la pliega, Espacio la marca,
pulsar una hoja la marca. La línea de arriba es el nombre de lo que se exporta y marca todo. Sin conteos ni
descripciones. Lo que un formato no lleva se ve apagado y su nota dice por qué, como hoy. Pie: «Exportar».

**Reglas.** Cambiar de formato conserva el filtro, lo plegado y lo desmarcado que siga existiendo, por su
camino de nombres: un id es una posición de una lectura y la siguiente puede moverlas. Antes de pedir el
árbol se guarda lo que esperaba su pausa (`settlePendingWrites`), como hoy. Cerrar sin exportar llama a
`export:stop`, que suelta lo leído. Mientras se lee, la lista espera con el anillo y sin moverse nada. Con un
solo formato no hay selector. Mismo teclado que importar.

**No hacer.** Copiar piezas de `import/`: la que sirva a los dos diálogos sube dentro de `exchange`.

**Cierre.** App abierta: los dos diálogos en la misma foto, con un formato, con cuatro, leyendo y filtrado.

### [x] Fase 2: Un workspace se exporta en la tarjeta

**Objetivo.** Se elige dónde, el diálogo se cierra y la tarjeta dice por qué documento va; se puede parar.

```check
file packages/exchange/src/export/export-run-store.ts
tested packages/exchange/src/export/export-run-store.ts
matches packages/i18n/src/lang/es/export.json /Exportando/
```

**Reglas.**

- La tarjeta es la del plan 04 con otro título: «Exportando 3 de 12». «Detener» no deja nada en el disco y lo
  dice la tarjeta al irse, no un aviso.
- Importar y exportar a la vez: dos tarjetas apiladas, la última abajo.
- Al terminar, el aviso «Documento exportado» y la tarjeta se va.
- Si falla, la tarjeta se queda con el motivo y «Reintentar», que vuelve a escribir lo mismo en el mismo
  sitio sin preguntar: canal `export:retry`. Main guarda lo armado y el sitio del último export que falló, y
  los suelta al salir bien, al descartar la tarjeta o al empezar otro.
- `of` llega con el nombre que le pone el formato: `Globals` se enseña en el idioma de la app.

**No hacer.** Una tarjeta nueva. Decir en el aviso la ruta o cuántos archivos salieron.

**Cierre.** App abierta: exportar y detener un workspace grande mientras corre una importación.

### [x] Fase 3: Un workspace grande sale, se detiene y vuelve a entrar

**Objetivo.** Lo exportado en cada formato se importa de vuelta y trae los mismos requests.

```check
file apps/sync/tests/e2e/export-workspace.spec.ts
contains docs/specs/mandor.md "Exportando"
```

**Casos.** Exportar un workspace de varias colecciones en los cuatro formatos y volver a importar cada uno;
detener a mitad; repetir sobre la misma carpeta. Al cerrar, `mandor.md` §Intercambio describe lo construido,
`pendiente.md` pierde lo que ya está y el hito se cierra.

**No hacer.** Comparar byte a byte: cada formato tiene pérdidas declaradas, y se comparan requests, cuerpos y
variables.

**Cierre.** `npm run ci:e2e -- <los specs que exportan>` en las dos apps.

## Deudas

Ninguna todavía.
