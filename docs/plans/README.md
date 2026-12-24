# Planes

Aquí vive el hito abierto, en `docs/plans/hito-N/`, y el siguiente si sus planes se pidieron antes
de tiempo. Un plan cumplido es andamio: al cerrar el hito su carpeta se borra y lo construido pasa
a [`specs/mandor.md`](../specs/mandor.md). Lo que falta, sin plan todavía:
[`specs/pendiente.md`](../specs/pendiente.md).

| Hito                                                 | Estado  |
| ---------------------------------------------------- | ------- |
| H1 — Rebanada vertical Async                         | hecho   |
| H2 — Workbench                                       | hecho   |
| H3 — Catálogo, entornos y vars                       | hecho   |
| H4 — Async completo                                  | hecho   |
| H5 — Sync (H5 + H6)                                  | hecho   |
| H7 — Orígenes y conflictos                           | hecho   |
| H8 — Robustez                                        | hecho   |
| H9 — Colecciones completas                           | hecho   |
| H10 — Scripts                                        | hecho   |
| H11 — Nombre, marco y scripts                        | hecho   |
| H12 — CLI y MCP                                      | hecho   |
| H13 — GraphQL en las dos apps                        | hecho   |
| H14 — Docs en el export y vars                       | hecho   |
| H15 — Confianza profesional                          | hecho   |
| H16 — Edición, conexiones fiables, contratos y CI/CD | hecho   |
| H17 — Importar y exportar a escala                   | abierto |

- Un solo hito `abierto`. Sus planes se escriben al abrirlo, mirando el código que dejó el
  anterior. `docs/plans/hito-N/README.md` lleva una fila por plan con prerequisitos y estado.
- Planes pedidos antes de tiempo van a la carpeta de su hito, marcado `pendiente` en esta tabla.
  Al abrirlo se vuelven a anclar contra el código: lo escrito antes describe un árbol que ya
  cambió.
- Plan nuevo: copia de [`TEMPLATE.md`](TEMPLATE.md), nombre `NN-kebab.md`. Un plan = una rama.
- Se toma la primera fase sin marcar. Cada fase lleva su bloque ` ```check `, escrito antes del
  código; lo lee `npm run plans`, dentro de `verify`.
- Cerrar un hito: su fila pasa a `hecho` y su carpeta se borra, en el mismo cambio.
- Skills: `plan-writing` para escribirlo, `plan-execution` para ejecutarlo.
