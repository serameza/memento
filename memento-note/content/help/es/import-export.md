# Importar, exportar y otras aplicaciones

Trae tus notas antiguas y llévatelo todo cuando quieras.

<p>
  <img src="../../../public/help/settings-data.webp" width="720" alt="La configuración de Datos" title="Configuración → Datos.">
</p>

## Importar

En **Configuración → Datos**, haz clic en **Elegir archivos**:

| Desde    | Archivo                                        |
| -------- | ---------------------------------------------- |
| Evernote | `.enex`                                        |
| Notion   | La exportación `.zip`, en formato Markdown     |
| Otros    | Archivos `.md` (Obsidian, Bear y muchos otros) |

Los cuadernos, las etiquetas, las fechas y las imágenes se conservan. Las notas se añaden a las que ya tienes.

Para importar una hoja de cálculo, abre un cuaderno y luego **… → Importar CSV**.

## Guardar una página web desde tu navegador

**Memento Web Clipper** es una extensión para Chrome. Guarda un artículo, o un pasaje que has seleccionado, en el cuaderno que elijas.

Para instalarla:

1. Toma la carpeta `memento-note/extension` del código del proyecto.
2. En Chrome, abre `chrome://extensions` y activa **Modo Desarrollador**.
3. Haz clic en **Cargar descomprimida** y elige la carpeta.

Para guardar una página:

1. Inicia sesión en Memento en el mismo navegador.
2. Abre la página y haz clic en el icono de Memento. Se abre un panel lateral.
3. La primera vez, haz clic en el engranaje e indica la dirección de tu Memento.
4. Elige un cuaderno y luego **Clipar esta página**, **Clipar selección** o **Guardar enlace solamente**.
5. Lee el título y el texto y luego haz clic en **Guardar en Memento**.

La nota conserva un enlace a la página original.

## Exportar

- **Exportar todo:** un archivo zip con tus notas en Markdown, sus archivos adjuntos y tus lluvias de ideas.
- **Exportar en JSON:** una copia técnica que Memento puede volver a leer con **Importar una copia JSON**.
- **Una nota:** menú **…** de la nota y luego **Exportar como Markdown** o **Exportar como PDF**.
- **Un cuaderno en forma de tabla:** menú **…** del cuaderno y luego **Exportar CSV**.

## Mantenimiento

- **Recalcular el índice:** cuando la búsqueda por el sentido no encuentra algunas notas.
- **Limpiar los enlaces rotos:** quita las etiquetas y los enlaces que apuntan a notas eliminadas.
- **Eliminar todas las notas:** lo borra todo para siempre. Exporta antes.

## Google Calendar y Readwise

En **Configuración → Integraciones**.

<p>
  <img src="../../../public/help/settings-integrations.webp" width="720" alt="La configuración de Integraciones">
</p>

- **Google Calendar:** muestra los eventos del día; **+ Nota** prepara una nota de reunión para cada uno. El administrador debe dar primero a Memento un acceso de Google: consulta [Administración](./administration.md).
- **Readwise:** pega tu token de acceso. Cada libro se convierte en una nota con sus pasajes destacados, en un cuaderno _Readwise_. **Sincronizar ahora** trae los nuevos.
