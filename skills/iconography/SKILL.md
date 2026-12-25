---
name: iconography
description: Estándar para elegir, construir y revisar glifos outlined de 16×16 con la norma de Codicons — primero la biblioteca base, dibujo propio solo si ninguno sirve, margen, centrado, rejilla, trazo de 1 px y puntas redondas. Usar al añadir, sustituir, dibujar, adaptar o revisar un icono.
metadata:
    internal: true
---

# Iconography

Una familia outlined: interior abierto, poco detalle, puntas redondas y un único peso. Un solo
dibujo por icono, en lienzo 16×16, que se escala a los tamaños del producto. El objetivo es que
todos parezcan de la misma mano a tamaño real, no que cada uno luzca ampliado.

## Primero la biblioteca base

**La primera opción es siempre un icono que la biblioteca base del proyecto ya tiene.** Dibujar
es el último recurso, para lo que ninguno de ellos dice.

1. Buscar por la intención y por sus sinónimos, no solo por el nombre que se tenía en la cabeza.
   Recorrer la lista entera de la biblioteca si la búsqueda no da nada.
2. Si uno satisface, o se parece lo bastante para entenderse en su contexto, se usa ese, tal
   cual. Un gusto distinto, un detalle de más o una proporción que se habría hecho de otra forma
   no justifican un dibujo propio.
3. Si ninguno sirve, anotar junto a la procedencia qué se buscó y por qué se descartó cada
   candidato. Después, adaptar uno cercano antes que dibujar desde cero.
4. Al actualizar la biblioteca, revisar los propios: el que ya tenga equivalente se sustituye y
   su dibujo se borra.

Las marcas son el caso aparte: llevan su logotipo oficial, nunca una aproximación. Si no lo hay,
un símbolo genérico con el nombre escrito al lado.

## Pensar antes de añadir

- Identificar intención, contexto y texto que acompaña al icono. Un nombre parecido no demuestra
  el mismo significado, y un significado no lleva dos dibujos.
- Preferir formas familiares. Si necesita explicación, simplificar o acompañar con texto.
- Nombrar la intención con vocabulario estable, sin proveedor ni tamaño, en kebab-case. Las
  variantes comparten nombre base y calificadores previsibles.

## La norma

Es la que cumplen los Codicons de 16×16. Un dibujo propio tiene que poder pasar por uno de ellos.

| Qué     | Regla                                                                                 |
| ------- | ------------------------------------------------------------------------------------- |
| Lienzo  | 16×16, un solo color (`currentColor`)                                                 |
| Margen  | toda la tinta entre 1 y 15 en los dos ejes                                            |
| Centro  | centro de la caja de tinta a 0,5 o menos de (8, 8) en cada eje                        |
| Rejilla | todo borde recto horizontal o vertical en píxel entero                                |
| Grosor  | 1 px (mediana del trazo 1 ± 0,1)                                                      |
| Puntas  | redondas, radio 0,5; ningún trazo acaba en recto                                      |
| Marcos  | caja grande: esquina 2,5 por fuera y 1,5 por dentro; pequeña: 2/1 o 1,5/0,5           |
| Archivo | `<svg width="16" height="16" viewBox="0 0 16 16" xmlns=… fill="currentColor">` y solo |
|         | `<path>`, con `d` y, si hace falta, `fill-rule` y `clip-rule`                         |

Única excepción a la rejilla: un asta de 1 px centrada en el eje (bordes 7,5 y 8,5).

**Peso propio.** Una marca o un dibujo relleno a propósito no es un trazo: solo debe margen,
centro y archivo. Se declara dibujo a dibujo; nada más se exime.

Los iconos de la biblioteca base van tal cual y no se corrigen, aunque alguno salga del margen.

### Qué mide una comprobación y qué no

Margen, centro, rejilla, puntas, grosor y archivo se pueden medir leyendo el dibujo, y conviene
que una comprobación los rechace antes de que entre. Radios de marco, separación entre piezas,
metáfora y peso percibido se miran.

## Componer en el lienzo

- Elegir la caja según la silueta, sin intentar tocar los cuatro lados: marco o círculo hasta
  14×14; formas anchas como un libro, 14×12; formas altas como un archivo, 12×14.
- Un círculo necesita más extensión que un cuadrado para parecer igual de grande.
- Las cajas miden el borde exterior visible, no el eje del trazo. Para grosor `t` y radio de eje
  `r`: exterior `r+t/2`, interior `r−t/2`, nunca negativo.
- Un borde recto cae en píxel entero cuando el eje del trazo está en media unidad.
- Espacio negativo de 2 unidades a poder ser; 1 como mínimo, mirado al tamaño más pequeño.
- Curvas y diagonales admiten compensación óptica y pocos nodos; despejar los cruces para que no
  formen manchas.

## Contornos, huecos y composición

Outlined describe la apariencia, no un atributo SVG: el contorno se entrega expandido y relleno,
con el centro transparente. Sin `stroke` ni `fill="none"`. Pintar el centro del color del fondo
no crea un hueco. Puntos de elipsis y puntuación pueden ser sólidos; cuerpos grandes, no.

Dibujar con trazos editables y expandirlos solo en la copia de exportación. Unir superposiciones
y sustraer huecos: un contorno por pieza. Conservar `fill-rule` y dirección de los subpaths, que
`evenodd` y `nonzero` no son intercambiables sin revisar el resultado.

Una metáfora base y como máximo un modificador. Un badge nuevo parte de la caja x/y 10–15, con
1,5 de separación de la base; si deja de leerse al tamaño más pequeño, cambiar de metáfora o
usar texto.

Las familias conservan base, ocupación y posición del modificador. Comparar juntos los pares
activado/desactivado y conectado/desconectado. Un tachado abre el cruce con geometría
transparente. Flecha indica dirección; chevron, despliegue; triángulo, reproducción.

## Escalas

El dibujo es uno y su grosor escala con él. No se hacen variantes por tamaño. Si no se lee al
tamaño más pequeño del producto, se simplifica el dibujo; la norma no se baja.

## Exportar y revisar

Guardar la fuente y su procedencia. La copia exportada no lleva guías, fondo, texto, raster,
filtros, scripts, transformaciones ni recursos externos.

Mirar a tamaño real; ampliar solo para diagnosticar:

- Cada icono a todos los tamaños del producto, sobre claro, oscuro y un color ajeno al dibujo
  para revelar falsos huecos.
- Junto a tres o cuatro iconos de la biblioteca del mismo tema y a texto y controles reales:
  masa, altura y centro coherentes.
- A escalas 100 %, 125 % y 150 %.

Los propios y adaptados cumplen el mismo estándar; el origen no autoriza omitir la revisión.
Que la comprobación pase no dice que la metáfora se entienda.
