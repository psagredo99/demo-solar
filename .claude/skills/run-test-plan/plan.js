#!/usr/bin/env node
// Lee los casos de un plan de pruebas en Excel y vuelca en él los resultados.
//   node plan.js leer   <plan.xlsx> [--casos CP-003,CP-007] [--ciclo C01] [--prioridad Alta]
//   node plan.js volcar <plan.xlsx> <resultados.json> <salida.xlsx>
// La hoja de casos es la que tiene una cabecera «ID Caso»; las columnas se buscan por su nombre.
// resultados.json: [{ id, estado: "OK|KO|Bloqueado|No aplica|Pendiente", obtenido, ejecutor, incidencia, observaciones }]
// Edita el XML del xlsx en sitio (jszip): conserva formato, dibujos y fórmulas, que Excel recalcula al abrir.
"use strict";
const fs = require("fs");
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
  for (const { fila, filaXml, caso } of casos(plan)) {
    const res = porId.get(caso.id.toUpperCase());
    if (!res) continue;
    const valores = { estado: res.estado, obtenido: res.obtenido, fecha: hoy, ejecutor: res.ejecutor,
      incidencia: res.incidencia, observaciones: res.observaciones };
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

const [orden, ...args] = process.argv.slice(2);
const ordenes = { leer: () => leer(args[0], args), volcar: () => volcar(args[0], args[1], args[2]) };
if (!ordenes[orden] || !args[0]) {
  console.error("Uso: plan.js leer <plan.xlsx> [--casos …] [--ciclo …] [--prioridad …] | volcar <plan.xlsx> <resultados.json> <salida.xlsx>");
  process.exit(2);
}
ordenes[orden]()
  .then((r) => console.log(JSON.stringify(r, null, 1)))
  .catch((e) => { console.error(e.message); process.exit(1); });
