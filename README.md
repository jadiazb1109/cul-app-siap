# Aplicación web SIAP

Frontend separado construido con HTML, JavaScript y DevExtreme. Se entrega
mediante nginx dentro de Docker y se comunica con la API NestJS.

## Ejecutar

1. Inicie primero la API:

```powershell
cd C:\xampp\htdocs\cul\siap_v3\cul-api-siap-local
docker compose up --build
```

2. Construya e inicie la aplicación:

```powershell
cd C:\xampp\htdocs\cul\siap_v3\cul-app-siap-local
docker compose up --build -d
```

3. Abra `http://localhost:8081`.

El navegador debe revalidar los archivos de la aplicación con el servidor.
Si conserva una versión anterior a esta configuración, actualice una vez con
Ctrl+F5 después de reconstruir el contenedor.

Al iniciar sesión, la aplicación abre la página Inicio.

Desde «¿Olvidaste tu contraseña?» (`/siap/recuperar-clave`) se puede solicitar un código al correo
registrado y, con él, establecer una nueva contraseña. El código vence en
15 minutos; mientras esté vigente no se envía otro.

## Configuración del entorno

El `.env` de la aplicación permite identificar el ambiente y la API configurada
en el encabezado. El encabezado se oculta cuando `APP_ENV` es `PROD`.

```dotenv
APP_PORT=8081
APP_ENV=LOCAL
API_DISPLAY_URL=http://localhost:3000/api
API_PORT=3000
```

Configure obligatoriamente `API_PORT` con el puerto de la API publicado en el host para ese
ambiente. `API_DISPLAY_URL` solo identifica la API en el encabezado; no
configura la conexión del proxy. Por ejemplo, si la API publica el puerto 3101,
establezca `API_PORT=3101` en el `.env` de la aplicación.

Cambie las variables según el ambiente y reconstruya:

```powershell
docker compose up --build -d
```

Las redirecciones conservan el host y puerto públicos utilizados por el
navegador; nginx escucha internamente en el puerto 8081.

## Conectar desde XAMPP

La aplicación puede conservarse dentro de XAMPP y ejecutarse a través del
contenedor. Una opción es habilitar en `C:\xampp\apache\conf\httpd.conf`:

```apache
LoadModule proxy_module modules/mod_proxy.so
LoadModule proxy_http_module modules/mod_proxy_http.so
```

Luego agregue dentro de la configuración de Apache o del VirtualHost:

```apache
ProxyPreserveHost On
ProxyPass /siap/ http://localhost:8081/
ProxyPassReverse /siap/ http://localhost:8081/
```

Reinicie Apache y abra `http://localhost/siap/`.

El contenedor también puede reconstruirse sin reiniciar la API:

```powershell
docker compose up --build -d
```

## Despliegue automático

GitHub Actions despliega la aplicación al actualizar `develop` o `main`, o
manualmente desde Actions seleccionando una de esas ramas. Usa respectivamente
`/opt/proyectos/dev/cul/cul-app-siap-dev` y
`/opt/proyectos/prod/cul/cul-app-siap-prod` en el VPS.

Configure en el repositorio los secretos `VPS_HOST`, `VPS_USER`,
`VPS_SSH_KEY` y, si la clave tiene frase de acceso, `VPS_SSH_PASSPHRASE`.
En cada directorio debe existir el repositorio en su rama correspondiente,
con acceso a `origin`, Docker Compose y su archivo `.env` configurado. El
usuario SSH debe tener permisos para actualizar el repositorio y usar Docker.
El despliegue comprueba la sintaxis JavaScript, exige un árbol sin cambios
locales en archivos versionados y actualiza la rama solo con fast-forward hasta
el commit ejecutado. Si la rama no coincide, el historial diverge o el servidor
está más adelantado, falla sin descartar cambios ni retroceder.

Solo se reconstruye y reinicia `cul-siap-app`; la API y su base de datos no se
recrean. Configure un `APP_PORT` diferente por entorno si ambos comparten VPS.
Configure `API_PORT` para que apunte al puerto publicado por la API del ambiente
correcto antes de desplegar.

La aplicación consume `/api`, y nginx redirige esas solicitudes a la API del
host en `http://host.docker.internal:<API_PORT>/api`. No hay un puerto
predeterminado: `API_PORT` debe configurarse en el `.env` de cada ambiente.

## Estilos

Personalización > Estilos ofrece los temas normales Generic, Material y Fluent
de DevExtreme 23.2.6. El estilo elegido se guarda en la cuenta mediante la API y
se aplica al iniciar sesión; si no hay uno guardado se utiliza Soft Blue. El
login conserva en este navegador el último estilo aplicado, incluso al cerrar
sesión; no se conservan las credenciales. Al cambiar de familia se recarga la
página actual, como requiere DevExtreme. Las
variantes Compact no están incluidas.
Las notificaciones conservan los colores predeterminados de DevExtreme,
independientemente del estilo seleccionado.

## Auditoría

La página permite actualizar, consultar y exportar los registros de auditoría.
El listado y la exportación muestran el usuario, pero no incluyen el agente de
usuario ni los cuerpos de solicitud, respuesta y error; para ver el detalle,
seleccione un registro y pulse Consultar. La API comprueba los permisos
`auditoria:ver` y `auditoria:consultar`.

El menú y las acciones usan la unión de permisos activos de los roles activos
del usuario. Las páginas sin permisos configurados quedan visibles; si hay
permisos configurados, cada acción requiere su código. Actualizar no tiene un
permiso independiente. Los cambios se reflejan en la interfaz al recargar,
aunque la API los aplica en cada solicitud. La exportación se realiza en el
navegador y sus datos ya están visibles en la tabla.

## Períodos

El panel de Períodos permite actualizar, adicionar, modificar, consultar y
exportar a Excel. Para modificar o consultar, seleccione primero una fila.
La exportación requiere las bibliotecas ExcelJS y FileSaver cargadas desde CDN.
El nombre del archivo incluye la fecha y hora de descarga en UTC−5.
La tabla permite agrupar por columnas y cambiar el tamaño de página.
Los períodos nuevos se crean activos; su estado puede modificarse después.
Las fechas de períodos se muestran y envían en formato `YYYY-MM-DD`. Para crear
un período no actual debe existir previamente uno marcado como actual.

La configuración compartida de las tablas y la función `exportDataGridToExcel`
se encuentran en `app/js/devextreme-config.js` para reutilizarlas en otras páginas.
El filtro de encabezado está visible por defecto; cada tabla puede sobrescribirlo.

## Tipos de identificación

El panel permite actualizar, adicionar, modificar, consultar y exportar a Excel.
Los tipos nuevos se crean activos; al modificarlos puede cambiarse su estado.

Roles, Tipos de solicitud, Tipos de remisión, Programas, Departamentos y Poblaciones ofrecen las mismas
acciones y configuración de tabla. En Poblaciones, la categoría puede ser
Programa o Departamento.

Los campos de los formularios en modales usan etiquetas y tamaño consistentes
con los del inicio de sesión.
Los botones principales de los modales usan el color del tema seleccionado y
los secundarios se muestran con borde. El fondo incorpora el mismo matiz del
tema que utiliza la página.

Los formularios y consultas de estos catálogos y de Períodos se cierran con
Cancelar, no al pulsar fuera del modal ni con la tecla Escape. Guardar mantiene
el modal abierto: al adicionar limpia el formulario y al modificar conserva los
datos guardados. Si la API devuelve un error, los datos quedan disponibles para
corregirlos. Tras guardar correctamente, la tabla se actualiza sin cerrar el
modal.

Usuarios ofrece las mismas acciones y configuración de tabla. Al crear una
cuenta, el API genera la contraseña y envía los datos de acceso por correo. Si
falla el envío, la cuenta se conserva y se muestra una advertencia; será necesario
restablecer la contraseña para que el usuario pueda ingresar. Durante la creación,
Guardar muestra un indicador hasta recibir la respuesta; el formulario se limpia
solo si se creó la cuenta. La acción
Restablecer contraseña requiere seleccionar un usuario y confirmar la operación;
no está disponible para el usuario de la sesión actual. El botón muestra un
indicador hasta recibir la respuesta y luego se cierra la
confirmación. Si el correo falla, se conserva la contraseña anterior. El estilo se administra
desde Personalización > Estilos.

En Personalización > Cambiar contraseña, el usuario verifica su contraseña actual
y establece una nueva de al menos 8 caracteres, con mayúscula, minúscula y número,
sin símbolos y con un máximo de 72 bytes UTF-8. Al cambiarla se cierran todas sus
sesiones y debe iniciar sesión nuevamente.

Asignar roles muestra los roles activos y marca los que ya tiene asignados el
usuario. Guardar reemplaza todas las asignaciones, incluidas las de roles
inactivos, por los roles seleccionados; el modal permanece abierto hasta pulsar
Cancelar.
Cada fila de Usuarios permite desplegar u ocultar sus roles asignados, incluidos
los inactivos, identificados como tales. El detalle se actualiza al guardar las
asignaciones.

En Roles, la acción Asignar permisos lista la página, el código y la descripción
de los permisos activos y marca los asignados al rol. Guardar envía la selección a la API, que reemplaza las
asignaciones anteriores; el modal permanece abierto hasta pulsar Cancelar.
Cada fila de Roles permite desplegar u ocultar sus permisos asignados, incluidos
los inactivos, identificados como tales.
