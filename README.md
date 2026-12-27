# Keryx

Aplicación de escritorio offline para estudio bíblico, gestión de bosquejos, reproducción de alabanzas (audio y PPTX) y proyección en vivo en múltiples pantallas.

## Novedades clave
- **Motor dual-display nativo** con Tauri 2 + Rust (sincronización de escenario, congelar salida, apuntador láser óptico e identificación de pantallas).
- **19 Biblias incluidas offline** (`src-tauri/resources/bibles/`) + **importador de paquetes `.ZIP`** y múltiples `.JSON`.
- **Sistema de actualizaciones híbrido**:
  - **En línea:** `tauri-plugin-updater` + GitHub Releases con firma Ed25519 (verificación manual en *Configuración → Acerca de*, y opción desactivada por defecto para comprobar al iniciar si hay internet).
  - **Sin internet (USB):** botón **Instalar desde archivo (.exe)** para ejecutar un nuevo instalador conservando Biblias, bosquejos y ajustes.

## Configuración de GitHub Releases (actualizaciones automáticas)
1. En [tauri.conf.json](src-tauri/tauri.conf.json), reemplaza `TU_USUARIO/keryx` en `plugins.updater.endpoints` por tu repositorio real de GitHub.
2. Haz una copia de seguridad de tu **clave privada** generada fuera del repositorio en `C:\Users\ixcam\.tauri\keryx.key` (no la subas nunca a Git).
3. En GitHub → *Settings → Secrets and variables → Actions*, agrega:
   - `TAURI_SIGNING_PRIVATE_KEY`: contenido completo de `keryx.key`.
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: vacío si no definiste contraseña.
4. Sube un tag (`git tag v1.0.1 && git push --tags`) y [.github/workflows/release.yml](.github/workflows/release.yml) compilará, firmará y publicará el instalador junto con `latest.json`.

## Comandos
- `npm run dev` — servidor web local (`http://localhost:5174/`)
- `npm test` — pruebas unitarias con Vitest
- `cargo test --manifest-path src-tauri/Cargo.toml` — pruebas unitarias en Rust
- `npm run tauri:build` — genera el binario release y el instalador NSIS firmado
