# Material Icons para controles de la interfaz

Diseños de Google [Material Design Icons](https://github.com/google/material-design-icons), bajo [Apache 2.0](./LICENSE). La aplicación incluye solo un subconjunto generado a partir de `package/iconfont/material-icons.woff2` del paquete `material-icons@1.13.14`. Las figuras no se modificaron; se quitaron las que no usa la aplicación.

Al agregar un ícono de interfaz nuevo, extrae el archivo fuente de `npm pack material-icons@1.13.14` y ejecuta `python scripts/subset-material-icons.py ruta/al/material-icons.woff2` desde el repo con `fonttools[woff]` instalado. Los íconos de recetas son un conjunto distinto, con sus propios créditos.
