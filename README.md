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
$env:SIAP_GIT_BRANCH = git branch --show-current
docker compose up --build -d
```

3. Abra `http://localhost:8081`.

El navegador debe revalidar los archivos de la aplicación con el servidor.
Si conserva una versión anterior a esta configuración, actualice una vez con
Ctrl+F5 después de reconstruir el contenedor.

La carga inicial de cada página muestra la animación principal. Las consultas
posteriores, la preparación de modales y las operaciones con la API muestran
un indicador de carga normal hasta recibir la respuesta.

Al iniciar sesión, la aplicación abre la página Inicio.
El submenú que contiene la página seleccionada se abre al cargar la página.
Todos los menús pueden cerrarse manualmente aunque contengan la página seleccionada.
El encabezado de cada página muestra su ruta dentro del menú.
Al seleccionar una página del menú, se vuelven a consultar sus datos y opciones
disponibles, conservando los filtros actuales.
En Expedientes, tanto en Asesoría como en Profesional, el botón Test permite
administrar aplicaciones independientes de las solicitudes según los permisos
del usuario. La vista Profesional solo accede a expedientes asignados.
Las páginas del submenú Profesional se muestran sin permiso de vista; sus
listados corresponden al profesional activo y las acciones conservan sus
permisos. Sesiones CSP vincula cada registro a un expediente, mantiene el
historial de estados y permite administrar sus sesiones según los permisos.
Los estados CSP se configuran en Administración.
El menú Dashboard requiere `dashboard:ver` y presenta indicadores, períodos y
profesionales ficticios para demostración; no consulta ni representa datos reales.
Los filtros actualizan el consolidado y el análisis de motivos.
En Configuración, Notificaciones permite consultar, exportar, modificar la
plantilla HTML y el estado, y asignar correos de copia según los permisos.
Los modales de modificación y consulta permiten alternar entre el código HTML y
una vista previa aislada; la consulta es de solo lectura y ambas vistas
muestran las variables sin sustituir.
Las variables de solicitud dependen de su tipo y no incluyen las respuestas de
pruebas psicológicas. Solo se envían los datos cuyas variables se incluyan en
la plantilla.
Al guardar se confirma y reemplaza la lista completa de destinatarios. Las
notificaciones iniciales controlan los correos de solicitudes por remisión y
voluntarias, test pendientes, creación de usuario y restablecimiento de
contraseña. Las copias del test reciben su enlace personal completo y las de
usuario reciben la contraseña temporal. El detalle de la tabla requiere permiso
de consultar o asignar.
En el menú se muestra el nombre del usuario y, si tiene un profesional activo
asociado, el cargo correspondiente. Se actualiza al recargar la aplicación o al
cerrar sesión y volver a ingresar.

Desde «¿Necesitas asesoría?» se accede al formulario público de solicitud.
Los selectores consultan los catálogos activos de la API.
Los datos de remisión se solicitan únicamente para solicitudes por remisión.
Al cambiar el tipo de solicitud se limpian los datos del remitente.
Según la categoría de la población, se solicita un departamento o programa.
La identificación y el teléfono son obligatorios en solicitudes voluntarias.
El correo del solicitante es obligatorio cuando no es una remisión; en las
remisiones se usa el correo de quien remite. Para las solicitudes voluntarias
también se solicita la aceptación del acuerdo de
consentimiento. Las observaciones y la aceptación del tratamiento de datos son
obligatorias en todos los tipos de solicitud.
Al pulsar Enviar solicitud se marcan los campos obligatorios y se notifica el
primer error. También se valida el formato de los correos ingresados. Al enviar
se registra la solicitud con el período actual activo y se envía una
confirmación por correo. Si falla el registro se conservan los campos; si solo
falla el correo se muestra el número de la solicitud y se advierte que no debe
enviarse nuevamente.
La barra lateral permite ajustar y restablecer el tamaño del formulario y
compartir el estilo seleccionado con el inicio de sesión, sin modificar el
estilo guardado en la cuenta.
También permite activar o desactivar el alto contraste en el formulario.
Restablecer devuelve el tamaño y el contraste a sus valores iniciales.
Al cambiar de familia de estilo, la página se recarga y recupera los datos
escritos desde un borrador temporal de la pestaña.

Desde «¿Olvidaste tu contraseña?» (`/siap/recuperar-clave`) se puede solicitar un código al correo
registrado y, con él, establecer una nueva contraseña. El código vence en
15 minutos; mientras esté vigente no se envía otro.

## Configuración del entorno

El `.env` de la aplicación permite identificar el ambiente y la API configurada
en el encabezado. También se muestra la rama de la aplicación utilizada al
construir la imagen. El encabezado se oculta cuando `APP_ENV` es `PROD`.
Antes de cada construcción, actualice `SIAP_GIT_BRANCH` desde el repositorio,
como en los comandos siguientes; la construcción falla si no se proporciona.
En GitHub Actions se establece automáticamente.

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
$env:SIAP_GIT_BRANCH = git branch --show-current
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
$env:SIAP_GIT_BRANCH = git branch --show-current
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
del usuario. Las páginas sin permisos configurados quedan visibles, salvo
Profesionales, Estados de solicitud y los catálogos de Gestiones, que requieren configurar permisos; si hay
permisos configurados, cada acción requiere su código. Actualizar no tiene un
permiso independiente. Los cambios se reflejan en la interfaz al recargar,
aunque la API los aplica en cada solicitud. La exportación se realiza en el
navegador y sus datos ya están visibles en la tabla.
Después de agregar o modificar datos, al cerrar el modal se ejecuta la misma
acción de Actualizar de la grid principal.

## Solicitudes de asesoría

En Asesoría, después de Expedientes, se encuentran Sesiones CSP y Remisiones Externas.
Sesiones CSP está pendiente de integración. Remisiones Externas permite consultar,
adicionar, modificar y exportar remisiones; al adicionar se busca un expediente
por identificación o nombre y se copian sus datos al formulario. La notificación
a la EPS utiliza la plantilla configurada y conserva un historial.
Después de adicionar una remisión, si no se cuenta con permiso para notificar,
el formulario se cierra. Con el permiso, conserva los datos en solo lectura
hasta notificarla o cerrarlo; Limpiar permite registrar una nueva remisión.
Al notificarse correctamente, se cierran los dos formularios.
El modal Consultar muestra las notificaciones enviadas en una tabla.
En Configuración > EPS se administran las EPS utilizadas en remisiones.
La página tiene permisos independientes `eps:ver`, `:adicionar`, `:consultar`,
`:modificar` y `:exportar`.
EPS, contacto, teléfono y correo son obligatorios y se guardan en mayúsculas.
Las EPS nuevas se crean activas; el estado puede cambiarse al modificarlas.
En Remisiones Externas, Documentos permite consultar, cargar y eliminar
documentos de la remisión seleccionada según los permisos correspondientes.
La acción está deshabilitada para remisiones inactivas; los documentos
eliminados se conservan en el historial.
El catálogo de Motivos se comparte entre solicitudes y remisiones externas.
En Consultar expediente, la pestaña Remisiones muestra las remisiones activas
relacionadas y, al seleccionar una, sus datos y notificaciones enviadas.
Esta pestaña requiere el permiso `remisiones_externas:ver`.
La tabla de Expedientes muestra el usuario que creó cada expediente.
En Administración > Parentescos se administra el catálogo de relaciones del
acudiente. En el expediente se pueden registrar su nombre, teléfono y
parentesco; estos datos también se copian al crear una remisión desde él. El
parentesco se selecciona del catálogo y conserva la opción inactiva previamente
asignada al expediente o a la remisión.
En Asesoría > Solicitudes se puede actualizar, modificar, consultar y exportar.
Las observaciones y el motivo con su descripción se muestran al desplegar la fila; las aceptaciones se
consultan en el detalle de la solicitud. Las columnas se ajustan a su contenido.
Las columnas desde ID hasta Prioridad permanecen fijas a la izquierda.
Las solicitudes se agrupan inicialmente por profesional y muestran su cantidad
en cada grupo, incluyendo las que aún no tienen profesional asignado.
La modificación permite cambiar la asignación de período, prioridad, estado y
motivo, la descripción del motivo, el profesional y los datos personales del solicitante.
Al guardar se validan los campos obligatorios según el tipo de solicitud; en
las voluntarias se requieren tipo y número de identificación, teléfono y correo.
El primer error se muestra en una notificación sobre el modal.
El selector de estado ofrece estados activos y conserva el valor histórico si
se desactiva posteriormente. El modal de modificación muestra una línea de
tiempo de cambios de estado con fecha y usuario. La consulta muestra el
contenido en las pestañas Solicitud, Documentos, Gestiones y Citas.
En Asesoría > Profesional, Agenda y Solicitudes muestran únicamente los
registros activos asignados al profesional de la sesión; Expedientes muestra
los expedientes asignados. El acceso a Agenda y Solicitudes no requiere
permisos adicionales; Expedientes requiere `expedientes:ver` y sus acciones
conservan los permisos habituales.
Si el usuario no tiene un profesional activo asociado, se informa el motivo.
Sesiones CSP está pendiente de integración.
Profesional > Remisiones Externas muestra las remisiones creadas por el usuario
autenticado, incluidas las inactivas; las históricas sin usuario no aparecen.
Requiere un profesional activo y los mismos permisos de remisiones y documentos
que la página general. Al adicionar se puede buscar cualquier expediente.
La página general conserva su alcance administrativo sin filtro por creador.
Agenda permite alternar entre la grid y un calendario de citas con vistas de
día, semana, semana laboral y mes. Inicialmente se muestra el calendario semanal.
Asesoría > Agenda ofrece estas mismas vistas para las citas del período y
profesional seleccionados. El período actual se selecciona inicialmente y es
necesario escoger un profesional y pulsar Aplicar filtros; los cambios en los
selectores no se aplican hasta pulsar el botón. El acceso requiere
`solicitudes_citas:ver` y las acciones conservan sus permisos de citas.
El calendario de esta agenda se posiciona en la hora actual en las vistas con
horario. Al aplicar los filtros vuelve a la fecha y hora actuales.
Las citas comparten color según su prioridad;
ambas vistas se actualizan con el botón Actualizar.
La grid incluye el tipo y número de identificación del solicitante.
Al pulsar el tooltip de una cita se abre un modal con sus datos en solo lectura
y la línea de tiempo de sus cambios de estado y horario.
Con `solicitudes_citas:consultar`, el botón Consultar abre ese mismo modal para
la cita seleccionada en la grid o el calendario. Con `solicitudes_citas:exportar`,
el botón Exportar descarga en Excel los datos de la grid de la agenda.
Con `solicitudes_citas:gestion`, al seleccionar una cita en la grid o el
calendario se pueden modificar sus datos y adicionar una gestión en una sola
operación. Las fechas solo se editan al marcar «Reprogramar»; al cambiar el inicio,
el fin se propone 30 minutos después y puede modificarse. Las observaciones
son de solo lectura. La gestión registra el período actual, tipo, contacto,
resultado, medio y detalle; queda vinculada a la cita y visible en la solicitud.
El historial conserva los seguimientos anteriores. Este permiso es independiente
de los permisos de gestiones de la solicitud.
La grid Gestiones muestra la gestión original y las vinculadas a la cita,
incluidas las desactivadas y los seguimientos anteriores. Al seleccionar una
fila se consultan sus datos y el botón Limpiar restablece el formulario.
Solicitud incluye el historial de estados. Documentos permite visualizar o
descargar los archivos. Al seleccionar una gestión o cita se muestran sus datos
en solo lectura debajo de la grid; el detalle de gestión muestra el texto antes
de «Agendó cita» e incluye la cita asociada cuando se agendó. También se
conserva el detalle desplegable. Al seleccionar una cita se muestra su historial
de estados y horarios, con fecha y usuario de cada actualización.
Las tres últimas muestran únicamente registros activos; Documentos requiere
`solicitudes_documentos:ver` y Gestiones y Citas requieren
`solicitudes_gestiones:ver`. Los catálogos conservan las opciones inactivas para
visualizar relaciones históricas. La página 11 usa `solicitudes_asesoria:ver`,
`solicitudes_asesoria:modificar`, `solicitudes_asesoria:consultar` y `solicitudes_asesoria:exportar`; los
permisos deben configurarse y asignarse a los roles en la base de datos.
La fecha mostrada conserva la hora local registrada en PostgreSQL.

El botón Gestiones abre el historial de la solicitud seleccionada. Con permiso
para adicionar, permite registrar tipo, tipo de contacto, resultado, medio,
agendó cita y gestión. El formulario muestra la fecha en solo lectura: al
adicionar muestra la hora del equipo y, al consultar, la fecha guardada. La base
de datos asigna automáticamente `fecha` y `created_at` al guardar; la fecha se
muestra también en la grid. El usuario se toma de
la sesión. Al marcar «Agendó cita» se completan prioridad, horario,
profesional, estado y observaciones en el acordeón de la cita. Se informa y se
impide el cruce con otra cita activa de la misma solicitud, mostrando su horario; un profesional
puede tener citas simultáneas de distintas solicitudes y su disponibilidad se
muestra de forma informativa, sin bloquear el registro. Si hay cruces, se
muestran solicitud, estado, inicio y fin de cada cita.
La cita nueva propone como inicio la fecha y hora actuales, y como fin
30 minutos después; al cambiar el inicio, el fin vuelve a ajustarse a
30 minutos después. Ambos valores se pueden modificar. Al volver a marcar
«Agendó cita», el formulario de una cita nueva se limpia y se despliega.
Las gestiones antiguas sin cita vinculada se conservan sin cambios.
Se requieren `solicitudes_gestiones:ver` y, para adicionar,
`solicitudes_gestiones:adicionar`; para desactivar una gestión se requiere
`solicitudes_gestiones:eliminar`. La selección muestra sus datos en modo de
consulta, y el detalle de la fila muestra la gestión completa. Las gestiones
desactivadas permanecen visibles. La migración no asigna permisos a roles.
Al eliminar una gestión con cita activa se confirma que también se desactivará.
El catálogo de estados de cita está en Administración.
El acordeón del modal muestra en solo lectura el tipo de solicitud y los datos
del remitente y del solicitante en solo lectura. En el formulario de
modificación se pueden cambiar la población y su programa o departamento,
según la categoría de la población. Al cambiar de población se debe volver a
seleccionar el programa o departamento.
El formulario muestra el período actual en solo lectura y la grid muestra el
período guardado. La API asigna el período vigente al guardar; las gestiones
anteriores no tienen un período registrado.

## Motivos

En Administración > Motivos se puede actualizar, adicionar,
modificar, consultar y exportar. El motivo se asigna desde la modificación de
una solicitud; las solicitudes previas pueden permanecer sin motivo.
El modal de modificación recarga los motivos para mostrar los cambios recientes
del catálogo.
El selector de profesional muestra el cargo seguido del nombre.

## Estados de solicitud

En Administración > Estados de solicitud se puede actualizar, adicionar,
modificar, consultar y exportar el catálogo. La página 18 requiere el permiso
`estados_solicitud:ver` y, para cada acción, su permiso correspondiente:
`estados_solicitud:adicionar`, `estados_solicitud:modificar`,
`estados_solicitud:consultar` o `estados_solicitud:exportar`. La migración no
asigna permisos a roles. El catálogo no cambia los estados de las solicitudes.

## Catálogos de gestiones

En Administración > Gestiones están Tipos de gestión, Tipos de contacto y
Resultados de gestión. Cada catálogo permite actualizar, adicionar, modificar,
consultar y exportar según los permisos de las páginas 19, 20 y 21. Resultados
de gestión incluye el campo booleano Gestión, activo por defecto. Los permisos
no se asignan automáticamente a roles.

## Profesionales

En Configuración > Profesionales se puede actualizar, adicionar, modificar,
consultar y exportar. Cada usuario puede tener un único profesional asociado a
un cargo. La tabla muestra el nombre y correo del usuario asociado. El selector
de usuario muestra usuario, nombre y correo; al modificar solo pueden cambiarse
el cargo y el estado. Los selectores permiten elegir únicamente usuarios y
cargos activos; los registros existentes conservan sus relaciones.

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

Roles, Tipos de solicitud, Tipos de remisión, Tipos de documentos, Programas, Departamentos, Prioridades, Cargos y Poblaciones ofrecen las mismas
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
