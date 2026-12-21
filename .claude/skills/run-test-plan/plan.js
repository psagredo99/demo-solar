#!/usr/bin/env node
// Lee los casos de un plan de pruebas en Excel y vuelca en él los resultados.
//   node plan.js leer   <plan.xlsx> [--casos CP-003,CP-007] [--ciclo C01] [--prioridad Alta]
//   node plan.js volcar <plan.xlsx> <resultados.json> <salida.xlsx>
// La hoja de casos es la que tiene una cabecera «ID Caso»; las columnas se buscan por su nombre.
// resultados.json: [{ id, estado: "OK|KO|Bloqueado|No aplica|Pendiente", obtenido, ejecutor, incidencia, observaciones }]
// Edita el XML del xlsx en sitio (jszip): conserva formato, dibujos y fórmulas, que Excel recalcula al abrir.
"use strict";
const fs = require("fs");
const path = require("path");
const JSZip = require("jszip");

const COLS = {
  id: "ID Caso", ciclo: "ID Ciclo", nombreCiclo: "Ciclo", titulo: "Caso de prueba", requisitos: "Requisitos DF",
  tipo: "Tipo de prueba", prioridad: "Prioridad", perfil: "Perfil", precondiciones: "Precondiciones",
  datos: "Datos de prueba", pasos: "Pasos", esperado: "Resultado esperado", estado: "Estado",
  obtenido: "Resultado obtenido", fecha: "Fecha ejecución", ejecutor: "Ejecutor",
  incidencia: "Incidencia / Defecto", observaciones: "Observaciones"
};

const dec = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const colNum = (letras) => [...letras].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
const textos = (xml) => [...xml.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => dec(t[1])).join("");

// Celdas de una fila: [{ col, letras, xml, valor }]
function celdas(filaXml, compartidas) {
  return [...filaXml.matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)].map((m) => {
    const [xml, letras, attrs, cuerpo = ""] = m;
    const v = (cuerpo.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
    const valor = /t="s"/.test(attrs) ? compartidas[+v] ?? "" : /t="inlineStr"/.test(attrs) ? textos(cuerpo) : v ? dec(v) : "";
    return { col: colNum(letras), letras, xml, attrs, valor };
  });
}

async function abrir(ruta) {
  const zip = await JSZip.loadAsync(fs.readFileSync(ruta));
  const ss = zip.file("xl/sharedStrings.xml");
  const compartidas = ss ? [...(await ss.async("string")).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textos(m[1])) : [];
  const hojas = Object.keys(zip.files).filter((f) => /^xl\/worksheets\/sheet\d+\.xml$/.test(f));
  for (const hoja of hojas) {
    const xml = await zip.file(hoja).async("string");
    const filas = [...xml.matchAll(/<row [^>]*?r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)];
    for (const f of filas.slice(0, 10)) {
      const porNombre = Object.fromEntries(celdas(f[2], compartidas).map((c) => [c.valor.trim(), c]));
      if (!porNombre[COLS.id]) continue;
      const idx = Object.fromEntries(Object.entries(COLS).map(([k, n]) => [k, porNombre[n]?.letras]));
      return { zip, hoja, xml, compartidas, cabecera: +f[1], idx };
    }
  }
  throw new Error(`No hay ninguna hoja con la columna «${COLS.id}».`);
}

function* casos({ xml, compartidas, cabecera, idx }) {
  for (const m of xml.matchAll(/<row [^>]*?r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
    if (+m[1] <= cabecera) continue;
    const porLetra = Object.fromEntries(celdas(m[2], compartidas).map((c) => [c.letras, c.valor.trim()]));
    const caso = Object.fromEntries(Object.entries(idx).filter(([, l]) => l).map(([k, l]) => [k, porLetra[l] ?? ""]));
    if (/^CP-\d+/i.test(caso.id)) yield { fila: +m[1], filaXml: m[0], caso };
  }
}

const opcion = (args, n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };

async function leer(ruta, args) {
  const plan = await abrir(ruta);
  const ids = opcion(args, "--casos")?.split(",").map((s) => s.trim().toUpperCase());
  const ciclo = opcion(args, "--ciclo")?.toUpperCase();
  const prioridad = opcion(args, "--prioridad")?.toLowerCase();
  const out = [...casos(plan)].map((x) => x.caso).filter((c) =>
    (!ids || ids.includes(c.id.toUpperCase())) && (!ciclo || c.ciclo.toUpperCase() === ciclo) &&
    (!prioridad || c.prioridad.toLowerCase() === prioridad));
  const faltan = ids?.filter((id) => !out.some((c) => c.id.toUpperCase() === id));
  return { total: out.length, faltan: faltan?.length ? faltan : undefined, casos: out };
}

async function volcar(ruta, ficheroResultados, salida) {
  const resultados = JSON.parse(fs.readFileSync(ficheroResultados, "utf8"));
  const porId = new Map(resultados.map((x) => [String(x.id).toUpperCase(), x]));
  const plan = await abrir(ruta);
  const hoy = new Date().toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric" });
  let xml = plan.xml;
  const hechos = [];
  const dirRes = path.dirname(path.resolve(ficheroResultados));
  const evidencias = [];
  for (const { fila, filaXml, caso } of casos(plan)) {
    const res = porId.get(caso.id.toUpperCase());
    if (!res) continue;
    // Capturas del caso: las de `capturas` o los .png citados en observaciones, si existen junto a resultados.json
    const capturas = [...new Set(res.capturas || String(res.observaciones || "").match(/[\w.-]+\.png/g) || [])]
      .map((n) => path.join(dirRes, n)).filter((p) => fs.existsSync(p));
    if (capturas.length) evidencias.push({ id: caso.id, titulo: caso.titulo, estado: res.estado, fila, capturas });
    const obs = capturas.length
      ? `🔗 Ver ${capturas.length === 1 ? "captura" : `${capturas.length} capturas`} · ${res.observaciones || ""}`
      : res.observaciones;
    const valores = { estado: res.estado, obtenido: res.obtenido, fecha: hoy, ejecutor: res.ejecutor,
      incidencia: res.incidencia, observaciones: obs };
    const lista = celdas(filaXml, plan.compartidas);
    for (const [k, v] of Object.entries(valores)) {
      const letras = plan.idx[k];
      if (!letras || v === undefined || v === "") continue;
      const previa = lista.find((c) => c.letras === letras);
      const estilo = previa?.attrs.match(/ s="\d+"/)?.[0] ?? "";
      const nueva = { col: colNum(letras), letras,
        xml: `<c r="${letras}${fila}"${estilo} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>` };
      if (previa) Object.assign(previa, nueva); else lista.push(nueva);
    }
    lista.sort((a, b) => a.col - b.col);
    const apertura = filaXml.match(/^<row [^>]*>/)[0];
    xml = xml.replace(filaXml, `${apertura}${lista.map((c) => c.xml).join("")}</row>`);
    hechos.push(caso.id);
  }
  if (evidencias.length) xml = await anadirEvidencias(plan, xml, evidencias);
  plan.zip.file(plan.hoja, xml);
  // Los contadores de Portada y Ciclos son fórmulas: que Excel las recalcule al abrir.
  const wbXml = await plan.zip.file("xl/workbook.xml").async("string");
  plan.zip.file("xl/workbook.xml", /<calcPr\b/.test(wbXml)
    ? wbXml.replace(/<calcPr\b([^>]*?)\/>/, (_, a) => `<calcPr${a.replace(/\s*fullCalcOnLoad="[^"]*"/, "")} fullCalcOnLoad="1"/>`)
    : wbXml.replace("</workbook>", '<calcPr fullCalcOnLoad="1"/></workbook>'));
  fs.writeFileSync(salida, await plan.zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
  const noEncontrados = resultados.map((x) => x.id).filter((id) => !hechos.includes(id));
  return { salida, actualizados: hechos, noEncontrados: noEncontrados.length ? noEncontrados : undefined };
}

// Pestaña «Evidencias» con las capturas incrustadas (no rutas) y enlaces internos en los dos sentidos:
// Observaciones del caso → su bloque de capturas, y cada bloque → la fila del caso.
async function anadirEvidencias(plan, xmlCasos, evidencias) {
  const { zip } = plan;
  const NS_R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const EMU = 9525, ANCHO_MAX = 900, FILA_PX = 20;
  const nombreHoja = "Evidencias";
  const wbXml = await zip.file("xl/workbook.xml").async("string");
  const relsXml = await zip.file("xl/_rels/workbook.xml.rels").async("string");
  const objetivo = plan.hoja.replace(/^xl\//, "");
  const ridCasos = [...relsXml.matchAll(/<Relationship\b[^>]*>/g)].map((m) => m[0])
    .find((r) => r.includes(`Target="${objetivo}"`) || r.includes(`Target="/xl/${objetivo}"`))?.match(/Id="([^"]+)"/)[1];
  const hojaCasos = [...wbXml.matchAll(/<sheet\b[^>]*>/g)].map((m) => m[0])
    .find((s) => s.includes(`"${ridCasos}"`))?.match(/name="([^"]+)"/)[1] ?? "Casos de Prueba";
  const ref = (hoja, celda) => `'${hoja.replace(/'/g, "''")}'!${celda}`;

  const libre = (patron, base) => { let n = 1; while (zip.file(patron(n))) n++; return n; };
  const nHoja = libre((n) => `xl/worksheets/sheet${n}.xml`);
  const nDib = libre((n) => `xl/drawings/drawing${n}.xml`);

  // Maquetación: por caso, una fila de título y una de «volver»; después cada captura, una debajo de otra
  const filas = [], anclas = [], enlaces = [], imagenes = [];
  let r = 1, img = 0;
  const celdaTexto = (fila, texto, negrita) => filas.push(
    `<row r="${fila}"${negrita ? ' ht="24" customHeight="1"' : ""}><c r="A${fila}" t="inlineStr"><is>` +
    (negrita ? `<r><rPr><b/><sz val="14"/></rPr><t xml:space="preserve">${esc(texto)}</t></r>` : `<t xml:space="preserve">${esc(texto)}</t>`) +
    `</is></c></row>`);
  filas.push(`<row r="${r}" ht="26" customHeight="1"><c r="A${r}" t="inlineStr"><is><r><rPr><b/><sz val="16"/></rPr><t>Evidencias de la ejecución</t></r></is></c></row>`);
  r += 2;
  for (const ev of evidencias) {
    const icono = /^ok$/i.test(ev.estado) ? "✅" : /^ko$/i.test(ev.estado) ? "❌" : "⚠️";
    ev.celda = `A${r}`;
    celdaTexto(r, `${icono} ${ev.id} · ${ev.titulo} · ${ev.estado}`, true);
    r++;
    celdaTexto(r, "← Volver al caso");
    enlaces.push(`<hyperlink ref="A${r}" location="${esc(ref(hojaCasos, `A${ev.fila}`))}" display="Volver al caso"/>`);
    r++;
    for (const p of ev.capturas) {
      const png = fs.readFileSync(p);
      const w = png.readUInt32BE(16), h = png.readUInt32BE(20);
      const escala = Math.min(1, ANCHO_MAX / w), cx = Math.round(w * escala), cy = Math.round(h * escala);
      img++;
      const media = `xl/media/evidencia_${nDib}_${img}.png`;
      zip.file(media, png);
      imagenes.push({ rid: `rIdImg${img}`, destino: `../media/${path.basename(media)}` });
      anclas.push(`<xdr:oneCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${r - 1}</xdr:row>` +
        `<xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="${cx * EMU}" cy="${cy * EMU}"/><xdr:pic><xdr:nvPicPr>` +
        `<xdr:cNvPr id="${img + 1}" name="${esc(path.basename(p))}" descr="${esc(`${ev.id} · ${path.basename(p)}`)}"/>` +
        `<xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill>` +
        `<a:blip r:embed="rIdImg${img}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm>` +
        `<a:off x="0" y="0"/><a:ext cx="${cx * EMU}" cy="${cy * EMU}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/>` +
        `</a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`);
      r += Math.ceil(cy / FILA_PX) + 1;
    }
    r += 1;
  }

  zip.file(`xl/worksheets/sheet${nHoja}.xml`,
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${NS_R}">` +
    `<sheetViews><sheetView workbookViewId="0" showGridLines="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/>` +
    `<cols><col min="1" max="1" width="120" customWidth="1"/></cols><sheetData>${filas.join("")}</sheetData>` +
    `<hyperlinks>${enlaces.join("")}</hyperlinks><pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>` +
    `<drawing r:id="rIdDib"/></worksheet>`);
  zip.file(`xl/worksheets/_rels/sheet${nHoja}.xml.rels`,
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rIdDib" Type="${NS_R}/drawing" Target="../drawings/drawing${nDib}.xml"/></Relationships>`);
  zip.file(`xl/drawings/drawing${nDib}.xml`,
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" ` +
    `xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${NS_R}">${anclas.join("")}</xdr:wsDr>`);
  zip.file(`xl/drawings/_rels/drawing${nDib}.xml.rels`,
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    imagenes.map((i) => `<Relationship Id="${i.rid}" Type="${NS_R}/image" Target="${i.destino}"/>`).join("") + `</Relationships>`);

  // Libro: hoja nueva al final, su relación y los tipos de contenido
  let rid = "rIdEvid"; while (relsXml.includes(`Id="${rid}"`)) rid += "x";
  const ids = [...wbXml.matchAll(/sheetId="(\d+)"/g)].map((m) => +m[1]);
  zip.file("xl/workbook.xml", wbXml.replace("</sheets>",
    `<sheet name="${nombreHoja}" sheetId="${Math.max(...ids) + 1}" r:id="${rid}" xmlns:r="${NS_R}"/></sheets>`));
  zip.file("xl/_rels/workbook.xml.rels", relsXml.replace("</Relationships>",
    `<Relationship Id="${rid}" Type="${NS_R}/worksheet" Target="worksheets/sheet${nHoja}.xml"/></Relationships>`));
  let ct = await zip.file("[Content_Types].xml").async("string");
  if (!/Extension="png"/i.test(ct)) ct = ct.replace("</Types>", '<Default Extension="png" ContentType="image/png"/></Types>');
  ct = ct.replace("</Types>",
    `<Override PartName="/xl/worksheets/sheet${nHoja}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
    `<Override PartName="/xl/drawings/drawing${nDib}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/></Types>`);
  zip.file("[Content_Types].xml", ct);

  // Hoja de casos: Observaciones → bloque de capturas del caso
  const col = plan.idx.observaciones;
  if (!col) return xmlCasos;
  const links = evidencias.map((ev) =>
    `<hyperlink ref="${col}${ev.fila}" location="${esc(ref(nombreHoja, ev.celda))}" display="Ver capturas"/>`).join("");
  if (/<hyperlinks>/.test(xmlCasos)) return xmlCasos.replace("</hyperlinks>", `${links}</hyperlinks>`);
  // <hyperlinks> va justo después de estos elementos (orden del esquema de la hoja)
  const despues = ["printOptions", "pageMargins", "pageSetup", "headerFooter", "rowBreaks", "colBreaks", "customProperties",
    "cellWatches", "ignoredErrors", "smartTags", "drawing", "legacyDrawing", "legacyDrawingHF", "picture", "oleObjects",
    "controls", "webPublishItems", "tableParts", "extLst"];
  const pos = despues.map((e) => xmlCasos.indexOf(`<${e}`)).filter((i) => i >= 0).sort((a, b) => a - b)[0]
    ?? xmlCasos.indexOf("</worksheet>");
  return `${xmlCasos.slice(0, pos)}<hyperlinks>${links}</hyperlinks>${xmlCasos.slice(pos)}`;
}

const [orden, ...args] = process.argv.slice(2);
const ordenes = { leer: () => leer(args[0], args), volcar: () => volcar(args[0], args[1], args[2]) };
if (!ordenes[orden] || !args[0]) {
  console.error("Uso: plan.js leer <plan.xlsx> [--casos …] [--ciclo …] [--prioridad …] | volcar <plan.xlsx> <resultados.json> <salida.xlsx>");
  process.exit(2);
}
ordenes[orden]()
  .then((r) => console.log(JSON.stringify(r, null, 1)))
  .catch((e) => { console.error(e.message); process.exit(1); });
