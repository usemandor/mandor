# H17 — Importar y exportar a escala

Hito abierto. Cinco planes. Medido con una carpeta real de 28 colecciones de Postman (2334
requests): importar tarda 34 s, los últimos 12 dentro de un solo commit que hace esperar a
cualquier guardado, y pierde 2 requests sin decirlo. Una carpeta con dos formatos, o con un archivo
roto, se rechaza entera. Los diálogos son anteriores al marco actual de la app.

Al cerrar el hito, soltar esa carpeta mete lo que se puede leer, dice qué no y por qué, no frena
nada y no pierde nada.

Antes de ejecutar un plan, comprobar sus rutas y líneas contra el árbol del día: son del corte en
que se escribió.

## Orden

| Plan                            | Entrega                                                                                 | Prerequisitos | Estado    |
| ------------------------------- | --------------------------------------------------------------------------------------- | ------------- | --------- |
| [01](01-documentos-enteros.md)  | Cada documento de lo elegido se lee, se planea y se escribe solo, y entra entero o nada | ninguno       | hecho     |
| [02](02-cola-de-importar.md)    | Main lleva la cola: lee en paralelo, escribe, avisa del avance y no retiene guardados   | 01            | hecho     |
| [03](03-exportar-sin-pisar.md)  | Un export termina completo o no deja rastro, no pisa nada y dice cuánto lleva           | ninguno       | hecho     |
| [04](04-dialogo-de-importar.md) | Importar es una lista de documentos y una cola que se puede dejar atrás                 | 02            | hecho     |
| [05](05-dialogo-de-exportar.md) | Exportar es elegir el formato y lo que sale, con las piezas de importar                 | 03, 04        | pendiente |

01 y 03 no comparten archivos y pueden ir a la vez. Los cinco salen en un solo PR, a petición del
usuario.

## Palabras

- **Documento**: lo que entra o no entra entero. Un archivo, o la carpeta que un formato reconoce
  por su archivo raíz (Bruno).
- **Tanda**: lo que se eligió o se soltó de una vez.
- **Fila**: lo que la ventana sabe de un documento. Nunca lleva su texto, su plan ni una ruta.
- **Armar**: escribir el documento aparte, en `.mandor/import/`, con la forma de un repo.
- **Aterrizar**: pasarlo a su sitio por renombrado, en el turno del repo.
- **Deber al historial**: estar en disco y en ningún commit todavía.

## Fuera del hito

| Propuesta                                         | Motivo                                                                                      |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Elegir endpoints al importar                      | Decidido por el usuario: la lista es de documentos. El árbol queda solo al exportar         |
| Informe al terminar                               | Decidido por el usuario: no hay informe. Un fallo se queda en la tarjeta con su motivo      |
| Importar desde una URL                            | Nadie lo pidió; abre red y credenciales                                                     |
| Que la CLI y el MCP usen la cola                  | Su contrato es un documento por llamada. Se llevan solo la escritura más rápida del plan 01 |
| Escribir los documentos en el worker              | Medido: el costo es el disco, no la CPU. Main cede el hilo entre archivo y archivo          |
| Subir los topes de 60 s, 1024 MB, 256 MiB y 1 GiB | Límites vigentes de `mandor.md`. Pasan a aplicarse por documento, salvo el total            |

## La vara

Obliga a quien escribe y a quien revisa.

- Nada se pierde en silencio. Lo que no entra tiene una fila con su motivo.
- Un documento entra entero o no deja rastro, también si la app muere a la mitad.
- Lo que una persona editó o creó dentro de una colección solo lo pisa «Reemplazar todo», y lo que
  creó no lo pisa nadie.
- Ningún valor secreto llega a la ventana, a un archivo del repo ni al armado.
- Ninguna ruta absoluta sale de main; en la interfaz, nombres.
- Fallos con nombre y código. Nada de `catch` mudo, expresiones regulares para leer JSON, JSON a
  mano, `as unknown as`, reglas de lint apagadas ni pruebas aflojadas.
- Nada retiene el turno del repo más de lo que dura escribir un documento.
- Memoria: al importar, main guarda como mucho 64 MiB de origen leído y los workers se apagan al vaciarse
  la cola; al exportar, una sola lectura, que suelta al terminar o al cerrar el diálogo.

## Quien ejecuta

- Seguir las skills `plan-execution`, `tdd`, `code-style`, `architecture` y `testing`; las visibles,
  además, `react-components` y `ui-design`.
- Volver a anclar cada fase antes de tocar código. Si el plan y el código chocan, parar y preguntar.
- Un commit por fase como mínimo, con sus pruebas en verde.
- Cada fase cierra con sus pruebas (`npm run ci:test -- <rutas>`), prettier, eslint y tsc de lo
  tocado, su marca puesta con `npm run plans` en verde, y lo que diga su **Cierre**. La última del
  plan añade `npm run unused`, `npm run depcruise` y `npm run duplicates`. Lo visible se mira con la
  app abierta, en claro y en oscuro, a 1280×800 y a 1024×640, la ventana más chica.
- Los nombres de archivo de los bloques `check` son contrato; los que el texto propone, no.

## Quien revisa

Orden: datos en disco (corte, choque, dos a la vez), secretos, lo editado por una persona,
fronteras de paquetes, pruebas que pueden fallar de verdad, código, interfaz, memoria. Correr la
carpeta real y comparar cuántos requests había y cuántos quedaron.
