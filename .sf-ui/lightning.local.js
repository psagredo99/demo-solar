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

// ── Evidencia de un bug o de su arreglo: entrada + resultado, siempre con marcas ──
// Síntoma: la evidencia solo enseña la pantalla de resultados y no demuestra nada del defecto. Qué hacer, por criterio:
//   1) captura de la ENTRADA que provocaba el error, antes de enviar, con marca sobre ella (con presupuesto():
//      antesDeEnviar → marcar modal.getByText('Acepto recibir comunicaciones comerciales', { exact: true }) y el botón
//      «Enviar solicitud»);
//   2) captura del RESULTADO justo al enviar, con marca sobre `aviso` (mensaje de éxito o de error);
//   3) si el criterio habla de registros, captura de la ficha (oportunidad o contacto) con el dato que lo prueba.
// Una captura sin marcas, o que no enseña la condición del defecto, no vale como evidencia.

// ── Casillas del modal de presupuesto ──
// Síntoma: check() «did not change its state». Causa: lightning-input checkbox. Qué hacer: clic en el texto
// de su etiqueta («Acepto la política de privacidad») y expect(...).toBeChecked().

// ── Campos del modal de presupuesto ──
// Síntoma: getByLabel('Nombre', { exact: true }) no encuentra nada. Causa: el asterisco de obligatorio.
// Qué hacer: modal.getByRole('textbox', { name: 'Nombre', exact: true }).

// ── «Nueva simulación» pide confirmación ──
// Síntoma: tras pulsar «Nueva simulación» no aparece el paso 1 y la página parece bloqueada (no hay main ni
// region). Causa: modal «¿Quieres empezar una nueva simulación?». Qué hacer: pulsar «Aceptar» en el diálogo.

// ── Marca de captura sobre una casilla del modal ──
// Síntoma: captura falla con «la marca 1 está tapada por otro elemento». Causa: el input checkbox queda bajo su
// etiqueta. Qué hacer: marcar `modal.getByText('<etiqueta>', { exact: true })` y comprobar el estado con expect(checkbox).toBeChecked().

// ── Marca de captura en el paso de orientación ──
// Síntoma: captura falla con «la marca N está tapada» al marcar el deslizador o getByText('Sur', exact). Causa: el
// slider y su etiqueta se solapan. Qué hacer: marcar la tarjeta de inclinación y `calc.getByText("Sur (0º)")`
// (Tu selección). El paso ya viene por defecto en 30º / Sur (0º).

// ── Consentimiento comercial: no hay campo CS_ ──
// Síntoma: CS_Consentimiento_Comercial__c no existe. Causa: el consentimiento va en Opportunity.Description
// («Acepta comunicaciones comerciales: Sí/No») y en Contact.Description. Qué hacer: comprobar esos textos por API.

// ── Marca de captura en la Descripción de la oportunidad ──
// Síntoma: «la marca 1 está tapada» al marcar un texto de la pestaña Detalles. Causa: cabecera fija de la ficha.
// Qué hacer: scrollIntoView({ block: "center" }) sobre el texto y capturar sin marcas.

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
  },

  // ── Recorrido completo de la calculadora, ya conocido ──
  // Para no explorar la pantalla en cada ejecución (plan de pruebas y validación de tickets). Cada tramo deja la
  // pantalla lista para la captura del caso y devuelve lo observado; las capturas y los expect los hace quien llama.
  //   await ui.recorrido.inicio(page)                       → pestaña abierta en el paso 1 (vacío)
  //   await ui.recorrido.direccion(page, texto)             → { error } o { direccion } (tarjeta + Continuar)
  //   await ui.recorrido.tejado(page)                       → «Superficie: N m²» (paso 2, Continuar habilitado)
  //   await ui.recorrido.consumo(page, 4200)                → en el paso 4 con el consumo puesto (sin calcular)
  //   await ui.recorrido.calcular(page)                     → pantalla de resultado
  //   await ui.recorrido.presupuesto(page, datos)           → { ok, mensaje, aviso } (datos.antesDeEnviar: captura de la entrada)
  //   await ui.recorrido.nuevaSimulacion(page)              → vuelta al paso 1, confirmando el diálogo
  // datos = { nombre, apellidos, email, telefono, comerciales: true|false }
  recorrido: {
    async inicio(page) {
      await page.goto("/lightning/n/Calculadora_Solar");
      await page.getByRole("region", { name: "Calculadora solar" }).getByLabel("Dirección de tu vivienda")
        .waitFor({ timeout: 60_000 });
    },

    async direccion(page, texto) {
      const calc = page.getByRole("region", { name: "Calculadora solar" });
      await calc.getByLabel("Dirección de tu vivienda").fill(texto);
      await calc.getByRole("button", { name: "Buscar" }).click();
      const alerta = calc.locator("p.msg_error[role=alert]");
      const lista = calc.getByRole("list", { name: "Resultados de la búsqueda" });
      await alerta.or(lista).first().waitFor({ timeout: 30_000 });
      if (await alerta.isVisible()) return { error: await alerta.innerText() };
      await lista.getByRole("button").first().click();
      await calc.locator(".address-card").waitFor();
      await page.waitForTimeout(3000); // teselas del mapa satélite
      return { direccion: await calc.locator(".address-text").innerText() };
    },

    async tejado(page) {
      const calc = page.getByRole("region", { name: "Calculadora solar" });
      await calc.locator("button.nav-continue").click();
      await calc.getByRole("heading", { name: "Marca tu tejado" }).waitFor();
      await page.waitForTimeout(2000);
      return module.exports.marcarTejado(page);
    },

    async consumo(page, kwh) {
      const calc = page.getByRole("region", { name: "Calculadora solar" });
      const seguir = calc.locator("button.nav-continue");
      await seguir.click();
      await calc.getByRole("heading", { name: "¿Cómo es tu tejado?" }).waitFor();
      await seguir.click();
      await calc.getByRole("heading", { name: "¿Cuánta energía consumes?" }).waitFor();
      const campo = calc.getByLabel("Consumo anual (kWh)");
      await campo.fill(String(kwh));
      await campo.blur();
      await page.waitForTimeout(300);
    },

    async calcular(page) {
      const calc = page.getByRole("region", { name: "Calculadora solar" });
      await calc.locator("button.nav-continue").click();
      await calc.getByRole("heading", { name: "Tu instalación solar" }).waitFor({ timeout: 90_000 });
    },

    // antesDeEnviar(modal): se llama con el formulario ya relleno y las casillas marcadas, justo antes de «Enviar
    // solicitud». Úsalo para la captura de la entrada (p. ej. la casilla de comunicaciones comerciales marcada).
    // Devuelve también `aviso` (locator del mensaje de éxito o de error, ya visible) para marcarlo en la captura.
    async presupuesto(page, { nombre, apellidos, email, telefono, comerciales = false, antesDeEnviar } = {}) {
      const calc = page.getByRole("region", { name: "Calculadora solar" });
      await calc.getByRole("button", { name: "Solicitar presupuesto" }).click();
      const modal = page.getByRole("dialog", { name: "Solicitar presupuesto" });
      await modal.waitFor();
      const tb = (n) => modal.getByRole("textbox", { name: n, exact: true });
      await tb("Nombre").fill(nombre);
      await tb("Apellidos").fill(apellidos);
      await tb("Email").fill(email);
      await tb("Teléfono").fill(telefono);
      await modal.getByText("Acepto la política de privacidad", { exact: true }).click();
      if (comerciales) await modal.getByText("Acepto recibir comunicaciones comerciales", { exact: true }).click();
      if (antesDeEnviar) await antesDeEnviar(modal);
      await modal.getByRole("button", { name: "Enviar solicitud" }).click();
      const ok = calc.locator(".success");
      const error = modal.locator("[role=alert], .msg_error, .slds-text-color_error").filter({ hasText: /\S/ });
      await ok.or(error).first().waitFor({ timeout: 60_000 });
      const aviso = (await ok.isVisible()) ? ok : error.first();
      await aviso.scrollIntoViewIfNeeded();
      return { ok: aviso === ok, mensaje: await aviso.innerText(), aviso };
    },

    async nuevaSimulacion(page) {
      const calc = page.getByRole("region", { name: "Calculadora solar" });
      await calc.getByRole("button", { name: "Nueva simulación" }).click();
      await page.getByRole("button", { name: "Aceptar" }).click(); // LightningConfirm, sin role=dialog
      await calc.getByLabel("Dirección de tu vivienda").waitFor({ timeout: 30_000 });
    }
  }
};
