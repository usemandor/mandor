# `@mandor/exchange`

Lleva documentos de otros formatos al workspace y saca los propios. El paquete no conoce ningún formato ni dónde aterriza lo traído: cada app le dice qué formatos lee y qué hacer al pulsar una fila terminada.

## Uso

```tsx
<ImportDialogAction formats={['AsyncAPI']} scope="collection" />

<QueueCard onReveal={revealCollection} onWorkspaceLanded={openNewWorkspace} />
```

- `formats`: los nombres que el diálogo enseña. Sin ninguno no hay botón.
- `scope`: lo que se trae (una colección o un workspace), que decide también la puerta.
- Los hijos de `ImportDialogAction` son otra entrada de la app, encima de la zona de soltar; llegan al diálogo con `useImportDialog`.
- `QueueCard` se monta una vez, en la raíz de la app: es la cola que sigue cuando el diálogo se cierra.

## Estructura

```
src/import/   el diálogo: zona de soltar y lista de documentos que se marcan
src/queue/    la tarjeta de la cola y su aviso en la barra de estado
src/export/   el diálogo de exportar
```

Las filas las lleva main: la ventana las pide al abrir y sigue `onRowsChanged`. Lo que se escribe lo releen las vistas por `repo:changed`.
