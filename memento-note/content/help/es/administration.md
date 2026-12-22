# Administración

Para la persona que instaló Memento: cuentas, IA, correo.

La primera cuenta creada es la del administrador. Haz clic en tu inicial, en la parte inferior de la barra lateral, y luego en **Panel de administración**.

<p>
  <img src="../../../public/help/admin.webp" width="720" alt="El panel de administración">
</p>

## Cuentas

**Usuarios** muestra las cuentas. **Agregar usuario** crea una.

<p>
  <img src="../../../public/help/admin-users.webp" width="720" alt="La página Usuarios">
</p>

En cada fila, tres botones: dar una contraseña nueva, convertir a la persona en administrador, eliminar la cuenta. Al eliminar una cuenta, también se eliminan sus notas.

## Cerrar el registro

En **Configuración**, desactiva **Permitir registro público**. A partir de entonces, solo un administrador puede añadir personas.

<p>
  <img src="../../../public/help/admin-settings.webp" width="720" alt="La configuración de la administración">
</p>

## Elegir la IA

En **Configuración → Configuración de IA**, elige un proveedor, una clave y un modelo para cada uso:

- **Etiquetas:** etiquetas, títulos y tareas pequeñas.
- **Embeddings:** búsqueda por el sentido y Memory Echo.
- **Chat:** el asistente y los agentes.
- **Diapositivas:** presentaciones.

Para que todo se quede en tu propia máquina, elige _Ollama_ o _LM Studio_. Los pasos están en el README del proyecto, en _Add AI_.

Si más adelante cambias el modelo de Embeddings, cada persona debe hacer clic en **Recalcular el índice** en **Configuración → Datos**. Cuando el nuevo modelo tiene un tamaño distinto, Memento te muestra primero **Migrar y reindexar**: haz clic ahí.

- **Proveedor de respaldo (opcional):** un segundo proveedor, que se usa automáticamente cuando el primero falla.
- **Abrir panel de pruebas de IA:** envía una pequeña petición a cada proveedor y muestra su respuesta.

**Gestión de IA** activa o desactiva funciones para todos.

## Búsqueda web

En **Configuración → Herramientas del Agente**, elige lo que usan los agentes y el asistente para buscar en la web: tu propio servidor SearXNG, Brave Search o ambos. Una clave de Jina es opcional: aumenta el número de páginas que los agentes pueden leer.

## Inicio de sesión con Google y Google Calendar

1. En la consola de Google Cloud, crea un cliente de OAuth del tipo «Aplicación web». Para el calendario, activa también la API de Google Calendar.
2. Dale estas direcciones de redirección, precedidas de la dirección de tu Memento: `/api/auth/callback/google` y `/api/integrations/calendar/callback`.
3. Escribe su identificador y su secreto en el archivo `.env`, en `AUTH_GOOGLE_ID` y `AUTH_GOOGLE_SECRET`, y luego reinicia Memento.

**Continuar con Google** aparece entonces en la página de inicio de sesión, y las personas pueden conectar Google Calendar desde **Configuración → Integraciones**.

## Seguir el gasto

**Gasto IA** cuenta cada llamada a un modelo y su precio, mes a mes. El texto de las notas nunca se registra ahí. Cuando no se conoce el precio de un modelo, escríbelo en la tabla.

<p>
  <img src="../../../public/help/admin-ai-spend.webp" width="720" alt="La página Gasto IA">
</p>

## Correo

**Configuración → Configuración de correo electrónico** acepta Resend o un servidor SMTP. Sin esto, Memento funciona, pero no puede enviar por correo los resultados de un agente ni un enlace para restablecer una contraseña. Si alguien pierde su contraseña, dale una nueva desde **Usuarios**.

## Páginas publicadas

**Páginas publicadas** muestra lo que las personas han hecho público en tu servidor y te permite retirar una página de la web. Las páginas que los lectores han denunciado están marcadas ahí.

## Actualizar, hacer copias de seguridad, restaurar

Esto se hace desde la línea de comandos. Consulta el README del proyecto.
