# FinanControl

[![CI](https://github.com/blueface04/financontrol/actions/workflows/ci.yml/badge.svg)](https://github.com/blueface04/financontrol/actions/workflows/ci.yml)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20Auth-3FCF8E?logo=supabase&logoColor=white)
![Licencia](https://img.shields.io/badge/licencia-MIT-blue)
[![Demo](https://img.shields.io/badge/demo-en%20vivo-D9BC82?logo=vercel&logoColor=white)](https://financontrol-sable.vercel.app)

**Aplicación web de finanzas personales** para registrar ingresos y gastos en varias monedas, controlar presupuestos mensuales, ahorrar con metas y generar reportes. Incluye una **consola de administración** independiente para gestionar la plataforma sin acceder a los datos financieros de los usuarios.

**Demo en vivo:** https://financontrol-sable.vercel.app (crea una cuenta con tu teléfono para probarla).

---

## Funcionalidades

### Para clientes
- **Movimientos** de ingresos y gastos en **DOP, USD y EUR**, con categorías, búsqueda, filtros, orden y paginación.
- **Movimientos recurrentes** (mensuales o quincenales): la app recuerda los que faltan por registrar en el mes y permite registrarlos con un clic o dejar de recordarlos.
- **Presupuestos mensuales** por categoría, con alertas configurables (70–90 %) cuando se acerca o supera el límite.
- **Metas de ahorro** con barra de progreso y aportes que, si se quiere, se descuentan del balance.
- **Panel con indicadores**: balance total, ingresos y gastos del mes y su variación respecto al mes anterior.
- **Gráficos** de los últimos 6 meses: ingresos frente a gastos, gastos por categoría y evolución del balance acumulado.
- **Reportes por período** exportables a **Excel y PDF**.
- **Importación** desde Excel o CSV: tolera fechas reales de Excel, distintos formatos numéricos (`1,500.50`, `1.500,50`, `RD$ 2,000`) y sinónimos (Ingreso/Egreso/Gasto), e informa de cada fila omitida y por qué.
- **Modo claro/oscuro**, preferencias sincronizadas con la cuenta e interfaz accesible por teclado.

### Para administradores
Una aplicación aparte: una cuenta de administrador entra a su propia consola y nunca ve la vista de cliente.

- **Resumen de la plataforma**: usuarios registrados, activos e inactivos, uso de presupuestos y metas, y registros y movimientos por mes.
- **Gestión de usuarios**: búsqueda, filtros por estado, **suspender o reactivar** cuentas (al suspender se cierran sus sesiones) y **dar o quitar el rol de administrador**.
- **Registro de actividad**: cada acción administrativa queda registrada con autor, fecha y cuenta afectada.
- **Privacidad por diseño**: los administradores solo ven cifras agregadas, nunca movimientos ni importes de un usuario.

---

## Stack

| Capa | Tecnologías |
|---|---|
| Frontend | React 19, TypeScript, Vite, Recharts |
| Backend | Supabase: PostgreSQL, Auth y RLS; funciones PL/pgSQL expuestas como RPC |
| Exportación | SheetJS (Excel), jsPDF y jsPDF-AutoTable (PDF), cargados solo al usarse |
| Calidad | Vitest, Oxlint, TypeScript en modo estricto, GitHub Actions |

---

## Arquitectura

```mermaid
flowchart LR
    U[Usuario] --> A[App React]
    A -->|sesión| AUTH[Supabase Auth]
    A -->|¿es admin?| R{Tipo de cuenta}
    R -->|cliente| D[Panel financiero]
    R -->|admin| C[Consola de administración]
    D -->|consultas con RLS| DB[(PostgreSQL)]
    C -->|funciones RPC que verifican el rol| DB
```

```
src/
├── App.tsx              # Sesión y tipo de cuenta → login, panel de cliente o consola de administración
├── components/          # Dashboard, AdminConsole, secciones, modales y componentes base accesibles
├── hooks/               # useTable (CRUD genérico), useFinanceData, useProfile, useAccountRole…
├── lib/                 # Cliente de Supabase, lectura paginada y llamadas RPC de administración
└── utils/               # Lógica pura y probada: cálculos, importación, exportación, filtros
supabase/
└── migrations/          # Políticas RLS, índices, restricciones y funciones de administración
```

---

## Decisiones técnicas destacadas

**Seguridad en la base de datos, no en la interfaz**
- Todas las tablas tienen **Row Level Security**: cada usuario solo puede leer y modificar sus propias filas, aunque alguien use la clave pública directamente contra la API.
- El rol de administrador vive en una tabla **inaccesible desde la API**, así que nadie puede hacerse administrador a sí mismo.
- Las operaciones de administración son funciones `SECURITY DEFINER` que **verifican el rol en el servidor** antes de hacer nada. También impiden que un administrador se suspenda o se quite el rol, para que la plataforma nunca se quede sin administradores.
- Las políticas usan `(select auth.uid())` para que Postgres evalúe la identidad una vez por consulta y no una vez por fila.

**Datos correctos**
- Los importes se suman en **centavos enteros** para evitar errores de coma flotante (0.1 + 0.2 = 0.30).
- Los datos se leen **paginados en bloques**, porque Supabase devuelve como máximo 1000 filas por consulta.
- Los **aportes a metas** deshacen el movimiento creado si falla la actualización de la meta. Además, solo se aplican si el monto no cambió mientras tanto, así que dos aportes simultáneos no se pisan.
- El balance acumulado de los gráficos parte del **saldo real anterior** a la ventana de 6 meses, no de cero.

**Rendimiento y mantenimiento**
- Excel y PDF se cargan **bajo demanda**, lo que reduce a la mitad la descarga inicial.
- Toda la lógica de negocio son **funciones puras** con pruebas unitarias, separadas de los componentes.
- Las restricciones `CHECK` de Postgres validan monedas, importes y estados aunque la app falle.

---

## Puesta en marcha

**Requisitos:** Node.js 20 o superior y un proyecto de [Supabase](https://supabase.com).

```bash
git clone https://github.com/blueface04/financontrol.git
cd financontrol
npm install
cp .env.example .env.local   # y completa los valores
npm run dev
```

`.env.local`:

```
VITE_SUPABASE_URL=https://TU-PROYECTO.supabase.co
VITE_SUPABASE_ANON_KEY=tu-clave-anon
```

**Confirmación por SMS:** las cuentas se registran con número de teléfono y se confirman con un código de 6 dígitos que llega por SMS (también la recuperación y el cambio de contraseña). En Supabase → *Authentication → Sign In / Providers → Phone*:

1. Activa el proveedor **Phone** y la opción **Confirm phone**.
2. Elige un proveedor de SMS (Twilio, Twilio Verify, MessageBird, Vonage o Textlocal) y pega sus credenciales.
3. Opcional: en *Rate Limits* ajusta cuántos SMS por hora se permiten.

Las cuentas antiguas con correo pueden seguir entrando escribiendo su correo en el campo de inicio de sesión.

**Base de datos:** las tablas base (`transactions`, `budgets`, `goals`, `profiles`) se crearon desde el panel de Supabase. Las migraciones de [`supabase/migrations/`](supabase/migrations) aplican sobre ellas la seguridad, los índices, las restricciones y la administración.

**Primer administrador** (Supabase → SQL Editor):

```sql
insert into public.admins (user_id)
select id from auth.users where email = 'CORREO@EJEMPLO.COM';
```

Los siguientes administradores se pueden nombrar desde la propia consola.

### Scripts

| Comando | Descripción |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Comprobación de tipos y compilación de producción |
| `npm test` | Pruebas unitarias (Vitest) |
| `npm run lint` | Análisis estático (Oxlint) |

---

## Pruebas

Las pruebas cubren la lógica con más riesgo de errores silenciosos:

- totales, comparativa mensual (incluido el cambio de año) y balance acumulado;
- detección de movimientos recurrentes pendientes, incluidas las series detenidas y las quincenales;
- importación de montos, fechas y tipos en distintos formatos, con el motivo de cada fila omitida;
- filtros de la consola de administración y formato de fechas relativas.

La integración continua ejecuta el linter, las pruebas y la compilación en cada push.

---

## Próximos pasos

- [ ] Migración inicial con el esquema completo, para crear el proyecto desde cero con `supabase db push`.
- [ ] Pruebas de componentes y de extremo a extremo (Playwright).
- [ ] Conversión entre monedas con tipos de cambio.
- [ ] Exportación de la lista de usuarios desde la consola.

---

## Licencia

[MIT](LICENSE)
