---
tipo: contexto
actualizado: 2026-12-21
---
# Entorno de demo

- **Org**: Developer Edition compartida con otras demos (`IsSandbox = false`). Alias `demo-dev` en CI y `demo-funcional` en local.
- **Es de esta demo**: la app *Calculadora Solar*, `Simulacion_Solar__c` y las oportunidades, cuentas y contactos que crea la calculadora, las pestañas *Tickets* y *Config Ticketing* y sus objetos (`Dev_Request__c`, `Ayentic_*`).
- **No es de esta demo**: la app *Demo*, la batería virtual, los CUPS y puntos de suministro, otros usuarios y el tema de la org. No se tocan.
- **Usuario**: el administrador de la demo; también es el usuario modelo de las pruebas con navegador (no hay licencia libre con acceso a oportunidades).
- **Datos de prueba**: con `PRUEBA-` en el nombre o los apellidos y email `@pruebas.example.com`; se borran al terminar.
- **Servicios externos reales**: Nominatim (direcciones), PVGIS (irradiación) y las teselas del mapa satélite.
