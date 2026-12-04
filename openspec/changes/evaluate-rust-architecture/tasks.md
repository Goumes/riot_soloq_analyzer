## 1. Implementación y verificación

- [ ] 1.1 Construir un prototipo pequeño y efímero detrás del mismo fixture de contrato.
- [ ] 1.2 Comparar los resultados con la línea base y registrar la decisión, condiciones de reversión y límites.

El entorno actual no expone `rustc` ni `cargo` en la CLI ni en los directorios habituales de herramientas. Para retomar 1.1 se necesita un entorno de desarrollo autorizado con Rust y, para probar el Worker, su objetivo WebAssembly. La línea base reutilizable está en `docs/audit/analytics-benchmark.md`.
