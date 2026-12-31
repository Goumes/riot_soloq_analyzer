## MODIFIED Requirements

### Requirement: Vídeo de revisión asociado a la partida

La opción secundaria de grabación dentro de Revisión SHALL permitir guardar un enlace HTTP o HTTPS y un desfase en segundos en el perfil activo. La interfaz SHALL abrir los enlaces de plataforma fuera de la aplicación y reproducir los archivos locales compatibles mediante el navegador.

#### Scenario: Recuperar un VOD guardado

- **WHEN** el jugador guarda un enlace válido con su desfase y vuelve a abrir la partida de ese perfil
- **THEN** el formulario recupera ambos valores y presenta la acción de reproducción correspondiente al enlace.

#### Scenario: Abrir un archivo local compatible

- **WHEN** el jugador selecciona un archivo local compatible con su navegador
- **THEN** el reproductor usa una dirección local del navegador y el archivo permanece en el dispositivo.

## ADDED Requirements

### Requirement: Notas rápidas de partida

La ficha SHALL ofrecer Resumen y Revisión. El jugador SHALL poder guardar una nota con solo texto. La revisión SHALL conservar el texto y su contexto en el perfil activo y permitir corregirlo.

#### Scenario: Anotar una decisión sin rellenar un formulario

- **WHEN** el jugador escribe «Quería rotar. Podría haber esperado.» en una jugada
- **THEN** se guarda el texto íntegro con el instante, la referencia y el objetivo disponibles y se separan las dos frases como intención y alternativa
- **AND** la nota puede reabrirse para revisarla sin enviar mensajes automáticamente

#### Scenario: Duda general

- **WHEN** el jugador guarda una pregunta sin instante ni ejercicio
- **THEN** se conserva como pregunta general de esa partida, sin asignar el segundo cero ni declarar práctica

#### Scenario: Borrar una nota desde la ficha

- **WHEN** el jugador elige eliminar una nota editable
- **THEN** puede cancelar o confirmar dentro de esa nota sin depender de un diálogo del navegador
- **AND** al confirmar se elimina solo esa nota y su borrador de edición, conservando las demás notas y conversaciones
