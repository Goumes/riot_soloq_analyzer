# windows-rank-preview Specification

## Purpose

Consultar rango y LP sin conexión en una demostración Windows x64 aislada y distribuida desde un candidato verificable.

## Requirements

### Requirement: Demostración local de rango y LP

La vista de demostración SHALL cargar un perfil sintético reproducible desde el paquete de Windows x64, sin red ni credenciales y separado de cuentas, copias e historial reales. SHALL reutilizar los contratos de trayectoria para la subida, la bajada, el cero observado y la discontinuidad.

#### Scenario: Historial sintético con cobertura parcial

- **WHEN** se abre el ejecutable en Windows con WebView2 instalado y sin conexión
- **THEN** el perfil identificado como demostración muestra rango y LP
- **AND** los LP suben entre dos observaciones y bajan entre otras dos, incluido un 0 LP observado
- **AND** el gráfico separa ambos tramos, indica sus fechas y motivo por teclado y omite el cambio acumulado
- **AND** se pueden revisar las partidas sintéticas de cada tramo sin atribuirles cambios de LP individuales

### Requirement: Artefacto de prueba trazable

GitHub Actions SHALL adjuntar el ejecutable al run del commit probado como artefacto temporal de Windows x64 tras comprobar su arranque y mostrar el gráfico en el WebView nativo.

#### Scenario: Entrega verificable

- **WHEN** terminan con éxito las comprobaciones del candidato de Windows
- **THEN** el run ofrece un artefacto con ejecutable, SHA de Git y SHA-256 del binario sin crear una release
