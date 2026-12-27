<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/keryx-icon-dark.png" />
    <img src="public/keryx-icon-light.png" alt="Keryx" width="96" height="96" />
  </picture>
  <h1>Keryx</h1>
  <p>Aplicación de escritorio <strong>offline</strong> para estudio bíblico, gestión de bosquejos, reproducción de alabanzas (audio y PowerPoint) y proyección en vivo en múltiples pantallas.</p>
  <p>Diseñada para funcionar sin conexión a internet y con bajo consumo en laptops y resoluciones menores o iguales a 1080p.</p>
</div>

## Funcionalidades principales
### Biblia, interlineal y lectura comparada
- **Proyección con un clic:** proyecta cualquier versículo directamente en la vista previa y en la pantalla externa.
- **Comparación paralela:** lee y proyecta hasta **3 versiones simultáneamente** lado a lado.
- **Modo Interlineal (AT y NT):**
  - Alternable directamente dentro de la pestaña **Leer** para ver cada versículo con su texto original (hebreo **BHS** o griego koiné **SBLGNT**), número de Strong, morfología, transliteración opcional y glosa en español o inglés.
  - **Proyección acoplada al toggle:** al activar la proyección con flujo interlineal desde *Configuración → Interlineal*, la navegación con **Anterior/Siguiente**, flechas del teclado, historial, **Buscar**, **Guardados** y **Estudio** conserva el flujo interlineal en vivo.
  - **Tipografías offline personalizables:** 5 fuentes hebreas distintas (*Frank Ruhl Libre*, *David Libre*, *Cardo*, *Miriam Libre* y *Heebo*) y 4 griegas (*Gentium Plus*, *Cardo*, *EB Garamond* y *Noto Serif*), escalas independientes, separación, colores opcionales y vista previa en vivo.
  - **Dirección del hebreo (AT):** configurable entre **Derecha → Izquierda (original)** e **Izquierda → Derecha (orden de lectura)**, respetando los controles de alineación/justificación de **Proyección**.
- **Diccionario Strong bilingüe:**
  - Lista paginada hebrea y griega con búsqueda sin acentos, definiciones completas sin truncar y listado de apariciones por libro con botón para regresar al versículo de origen.
  - Información emergente al pasar el cursor sobre Strong, palabra original y morfología (adaptada al idioma ES/EN de la interfaz).
- **Navegación rápida:** selectores de **Libro**, **Capítulo** y **Versículo** con filtro integrado, más historial de citas proyectadas.
- **Selección múltiple (`Varios`):** selecciona varios versículos (o rangos con `Shift + clic`) para proyectarlos juntos o enviarlos al Estudio.
- **Búsqueda inteligente:** búsqueda instantánea por cita (ej. `Juan 3:16`) o por palabra clave con filtro por libro.
- **Guardados:** marca versículos favoritos para acceso rápido durante la reunión.
- **Importación flexible:**
  - Carga uno o varios archivos `.JSON` de versiones bíblicas (incluye descarga de plantilla).
  - Importa **paquetes `.ZIP`** con múltiples Biblias y un `manifest.json` opcional (con validación de rutas y detección de duplicados).
  - Los archivos de Biblias no se distribuyen en este repositorio por derechos de autor; cada usuario carga sus propias versiones localmente.

### Estudio, bosquejos e historial
- **Lista de diapositivas (`Slides`):** combina versículos, comparaciones, diapositivas de alabanza y diapositivas personalizadas de título o punto; reordena, edita en vivo o duplica elementos.
- **Bosquejo:** redacta notas del sermón e inserta automáticamente la cita que está en vivo.
- **Exportación e importación:** guarda o recupera el sermón completo (notas, slides y guardados) en `.JSON`.
- **Historial automático:** registra cada versículo proyectado con hora; al hacer clic en una entrada viaja directamente a la pestaña **Leer** para continuar la lectura.

### Proyección en vivo y diseño de escenario
- **Soporte multipantalla nativo:** detección automática de monitores, identificación visual de cada pantalla, configuración manual de posición/resolución y ventana independiente de proyector en pantalla completa.
- **Vista previa fija:** el monitor en vivo permanece visible mientras ajustas el inspector en pestañas (**Tipografía**, **Fondo** y **Salvapantallas**).
- **Controles de salida inmediata:** **Anterior / Siguiente**, **Pantalla negra**, **Solo fondo**, **Congelar salida** y **Apuntador láser** sincronizado entre vista previa y proyector.
- **Personalización completa:**
  - Tipografías locales empaquetadas (sin depender de internet), tamaño, interlineado, interletrado, alineación, sombra y opción de forzar tamaño máximo por versículo.
  - Fondos sólidos, degradados configurables o imágenes locales con control de oscurecimiento y desenfoque.
  - Relación de aspecto adaptable (`Auto`, `16:9`, `4:3`, `16:10`, `21:9`, `9:16`, `1:1`).
  - Editor visual de **4 esquinas** (encabezado, pie de página, versión bíblica y mini cronómetro).
  - **Perfiles de proyección** guardables y reutilizables (solo visual o configuración completa).
- **Salvapantallas bíblico:** rotación automática secuencial o aleatoria de versículos por libro o biblioteca completa.

### Alabanzas (Audio y PowerPoint)
- **Biblioteca de audio local:** carga pistas individuales o carpetas completas, organiza en colecciones, controla volumen, fundido, reproducción aleatoria y repetición.
- **Presentaciones `.PPTX`:** importa archivos o carpetas completas y proyecta en modo **diseño/perfil de Keryx** o conservando el **fondo e imagen original**.

### Cronómetro integrado
- Temporizador de cuenta regresiva con nombre de sección editable, control de minutos/segundos y proyección en pantalla completa o en una esquina del escenario.

### Espacio de trabajo adaptable
- **4 paneles colapsables, redimensionables y reordenables** (**Estudio**, **Biblia**, **Proyección** y **Alabanzas**), sincronizados con los accesos rápidos de la barra superior.
- **Tema Claro, Oscuro y Sistema** con cambio instantáneo.
- **Interfaz bilingüe:** Español e Inglés intercambiables en vivo desde *Configuración → General* o el asistente inicial.
- **Guía interactiva** de primeros pasos y asistente de configuración inicial.
- **Persistencia y migración local:** ajustes, bosquejos, Biblias importadas, perfiles y colecciones se guardan en el equipo (`localStorage` e `IndexedDB`). Incluye **Exportar / Importar configuración (`.JSON`)** en *Configuración → General*, compatible también con respaldos de **Daystar**.
- **Actualizaciones:** integración con *Tauri Updater* (GitHub Releases) e instalación manual desde archivo local.
## Atajos de teclado

| Atajo | Acción |
| --- | --- |
| `→` / `↓` / `AvPág` | Siguiente diapositiva o versículo (según el panel enfocado) |
| `←` / `↑` / `RePág` | Diapositiva o versículo anterior |
| `F` | Presentar en pantalla seleccionada / salir de pantalla completa local |
| `C` | Congelar o reanudar la salida en el proyector externo |
| `T` | Proyectar u ocultar el cronómetro |
| `Esc` | Cerrar modales, menús o pantalla completa local |

## Requisitos y desarrollo

- **Usuario final:** Windows 10/11 (x64) con WebView2 (incluido en Windows).
- **Desarrollo:** Node.js 20+, Rust estable y las dependencias de compilación de Tauri para Windows.

```bash
# Instalar dependencias
npm install

# Ejecutar en modo web local (http://localhost:5174)
npm run dev

# Ejecutar pruebas unitarias (frontend y Rust)
npm test
cargo test --manifest-path src-tauri/Cargo.toml

# Compilar aplicación de escritorio e instalador NSIS
npm run tauri:build
```

## Desarrollador

**Dante Medellín** — Iglesia de Cristo en Miguel Alemán, MTY, México.
