# Gestión para ferretería (demo)

Aplicación web para administrar un comercio: **sueldos, ventas, compras a proveedores, gastos y resultado del mes** en un solo lugar.

Es la versión pública de un sistema que uso en producción en un negocio familiar. **Todos los datos son inventados** y no hace falta base de datos ni cuentas en ningún servicio: la demo guarda todo en el navegador.

![Análisis del mes](docs/capturas/analisis.png)

| Carga de facturas | Recibo de sueldo |
|---|---|
| ![Carga de facturas](docs/capturas/facturas.png) | ![Recibo](docs/capturas/recibo.png) |

## Probarla

```bash
npm install
npm run dev
```

Abrí http://localhost:5173 y entrá como administrador o como empleado. Para volver a los datos de ejemplo, borrá los datos del sitio en el navegador.

## Qué se puede hacer

- **Sueldos:** calcular el recibo con horas, extras, domingos, feriados y adelantos, y bajarlo en Excel. El valor hora cambia por mes y cada recibo usa el que estaba vigente.
- **Ventas:** cargarlas a mano, importarlas de Excel o traer las de tarjeta y QR desde Clover (simulado).
- **Compras:** cargar facturas y notas de crédito con el teclado, con aviso de duplicados y vencimiento según el plazo del proveedor. También se importan de Excel, corrigiendo las filas con error.
- **Pagos:** marcar varias facturas a la vez y exportar la planilla de transferencias para el banco.
- **Gastos fijos:** la lista se arma una vez y cada mes se completan los importes.
- **Análisis:** resultado del mes, en qué se va la plata, qué hay que pagar, IVA y proyección de cierre.
- **Comprobantes de ARCA:** emitidos y recibidos, con el IVA de cada lado (simulados).
- **Roles:** el administrador ve todo; el empleado, solo compras.
- **Copias de seguridad:** en la demo se descargan como JSON.

Para probar las importaciones hay planillas de ejemplo dentro de cada pantalla.

## Cómo está hecha

| Carpeta | Qué hay |
|---|---|
| `src/` | Frontend en React y Vite, con Tailwind |
| `src/demo/` | API local: responde las mismas rutas que el servidor y guarda en el navegador |
| `server/` | API real con Express y MySQL |
| `server/services/` | Integraciones y reglas de negocio; las que no dependen de la base las comparte la demo |
| `docs/workflows/` | GitHub Actions de producción: backup diario a S3 y sincronización de ventas |

Algunas decisiones:

- **Una sola fórmula para el total de una factura.** Formularios, listado, importación y análisis usan la misma función.
- **Sincronizar dos veces no duplica ventas:** cada total diario tiene una identidad propia y se actualiza.
- **Las fechas se resuelven en hora argentina:** una venta de las 21:30 no cae en el día siguiente.
- **El análisis avisa cuando estima.** Si faltan recibos o gastos del mes, usa los últimos cargados y lo dice.
- **Los permisos se controlan en el servidor**, no solo ocultando pantallas.
- **El backup se restaura a modo de prueba** antes de subirlo.

## Tests

```bash
npm install --prefix server
npm run test:run
```

## Usarla con servidor

Hace falta MySQL 8.

```bash
npm install --prefix server
cp .env.example .env            # completar la base y JWT_SECRET
npm run db:init --prefix server
npm run db:create-user --prefix server -- admin@ejemplo.com una-clave "Ana" admin
npm run dev:full
```

La base arranca vacía. Las ventas de Clover siguen simuladas (`CLOVER_DEMO=1`). El proceso que descarga los comprobantes de ARCA no está en este repo: acá está la API que los recibe y los muestra.

## Tecnologías

React, Vite, Tailwind, Node.js, Express, MySQL, AWS S3, GitHub Actions, Vitest.
