# Gestión para ferretería (demo)

Aplicación web para llevar las **cuentas corrientes** de un comercio (presupuestos, facturas, cobros y vencimientos) y las **ventas con tarjeta y QR** que llegan desde Clover.

Es una versión recortada de un sistema que uso en producción en un negocio familiar. **Todos los datos son inventados** y no hace falta base de datos ni cuentas en ningún servicio: la demo guarda todo en el navegador.

![Cuentas corrientes](docs/capturas/cuentas.png)

| Detalle de cobros | Ventas de Clover (simuladas) |
|---|---|
| ![Detalle](docs/capturas/cobros.png) | ![Clover](docs/capturas/clover.png) |

## Probarla

```bash
npm install
npm run dev
```

Abrí http://localhost:5173 y entrá como administrador o como empleado. Para volver a los datos de ejemplo, borrá los datos del sitio en el navegador.

## Qué se puede hacer

- **Presupuestos:** cargarlos con su PDF y aprobarlos.
- **Facturas:** el vencimiento sale del plazo de cada cliente.
- **Pagos:** parciales o totales, con descuento por pago en efectivo.
- **Estados automáticos:** al día, por vencer, vencida o pagada.
- **Ventas de Clover:** sincronizar un rango de fechas y ver totales por día y medio de pago.
- **Roles:** el administrador ve todo; el empleado, solo las cuentas corrientes.
- **Copias de seguridad:** en la demo se descargan como JSON.

## Cómo está hecha

| Carpeta | Qué hay |
|---|---|
| `src/` | Frontend en React y Vite, con Tailwind |
| `src/demo/` | API local: responde las mismas rutas que el servidor y guarda en el navegador |
| `server/` | API real con Express y MySQL |
| `server/services/` | Reglas de negocio, compartidas entre la demo y el servidor |
| `docs/workflows/` | GitHub Actions de producción: backup diario a S3 y sincronización de ventas |

Algunas decisiones:

- **La plata se calcula en centavos enteros**, para que los saldos cierren siempre.
- **Sincronizar dos veces no duplica ventas:** cada total diario tiene una identidad propia y se actualiza.
- **Las fechas se resuelven en hora argentina:** una venta de las 21:30 no cae en el día siguiente.
- **Los pagos bloquean la operación** en la base, así dos personas no cobran el mismo saldo a la vez.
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

Las ventas de Clover siguen simuladas (`CLOVER_DEMO=1`). Subir PDFs en este modo necesita un bucket de S3.

## Tecnologías

React, Vite, Tailwind, Node.js, Express, MySQL, AWS S3, GitHub Actions, Vitest.
