// Trampas de Lightning de este proyecto: lo que ha hecho fallar un locator
// razonable en esta org y cómo salvarlo. Lo leen y lo mantienen los agentes de
// sf-ui-skills (ver referencias/lightning.md del plugin). Se versiona.
//
// Cada trampa lleva una cabecera, que es de donde sale el índice
// (`grep -n '// ──' .sf-ui/lightning.local.js`), y 3-4 líneas:
//   // ── Título ──
//   // Síntoma: … Causa: … Qué hacer: …
// Si hace falta código, una función en el objeto de abajo, citada en la trampa
// como `ui.<nombre>`. El bloque de la sesión la recibe en `ui`.
"use strict";

// ── Alias de admin borrado tras abrir sesión ──
// Síntoma: «No authorization information found for demo-funcional». Causa: el login JWT del usuario modelo
// reescribe la autorización y se lleva el alias. Qué hacer: pasar el username del admin como alias en
// `sesion.js abrir` y, al acabar, `sf alias set demo-funcional=<username>`.

// ── «Buscar» duplicado ──
// Síntoma: strict mode violation en getByRole('button', { name: 'Buscar' }). Causa: la cabecera de Lightning
// tiene otro «Buscar». Qué hacer: acotar todo a `ui.calc(page)` (la región «Calculadora solar»).

// ── Marcar el tejado ──
// Síntoma: los clics no suman puntos. Causa: el primer `path` del mapa es el polígono vacío (0×0) y no el
// marcador de la dirección. Qué hacer: `ui.marcarTejado(page)`, que hace clic alrededor del marcador real.
// El marcador no es interactivo: como marca de captura da «tapada»; no lo marques, se ve igual.

// ── Casillas del modal de presupuesto ──
// Síntoma: check() «did not change its state». Causa: lightning-input checkbox. Qué hacer: clic en el texto
// de su etiqueta («Acepto la política de privacidad») y expect(...).toBeChecked().

// ── Campos del modal de presupuesto ──
// Síntoma: getByLabel('Nombre', { exact: true }) no encuentra nada. Causa: el asterisco de obligatorio.
// Qué hacer: modal.getByRole('textbox', { name: 'Nombre', exact: true }).

module.exports = {
  calc: (page) => page.getByRole("region", { name: "Calculadora solar" }),

  // Cuatro esquinas alrededor del marcador de la dirección; devuelve el texto de la superficie.
  async marcarTejado(page, { ancho = 56, alto = 44 } = {}) {
    const cajas = await page.locator(".leaflet-overlay-pane path").evaluateAll((ps) => ps.map((p) => p.getBoundingClientRect().toJSON()));
    const m = cajas.find((r) => r.width > 5 && r.width < 40);
    if (!m) throw new Error("No encuentro el marcador de la dirección en el mapa.");
    const cx = m.x + m.width / 2, cy = m.y + m.height / 2, dx = ancho / 2, dy = alto / 2;
    for (const [x, y] of [[-dx, -dy], [dx, -dy], [dx, dy], [-dx, dy]]) {
      await page.mouse.click(cx + x, cy + y);
      await page.waitForTimeout(400);
    }
    return page.getByRole("region", { name: "Calculadora solar" }).locator(".area-box").innerText();
  }
};
