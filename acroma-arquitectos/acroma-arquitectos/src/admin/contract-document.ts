type ContractRow = Record<string, any>;

const esc = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[char] as string));

const fmtMoney = (value: unknown) => new Intl.NumberFormat('es-PE', {
  style:'currency', currency:'PEN', minimumFractionDigits:2
}).format(Number(value || 0));

const fmtDateTime = (value: unknown) => { if (!value) return 'No disponible'; const d = new Date(String(value)); return Number.isNaN(d.getTime()) ? String(value) : new Intl.DateTimeFormat('es-PE',{timeZone:'America/Lima',day:'2-digit',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:true,timeZoneName:'short'}).format(d); };

const fmtDate = (value: unknown) => {
  if (!value) return 'Por definir';
  const date = new Date(String(value) + (String(value).length === 10 ? 'T12:00:00' : ''));
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString('es-PE',{day:'2-digit',month:'long',year:'numeric'});
};

const typeNames: Record<string,string> = {
  architecture_design:'Diseño arquitectónico',
  interior_design:'Diseño de interiores',
  technical_file:'Elaboración de expediente técnico',
  architectural_visualization:'Visualización arquitectónica y renderizado',
  supervision:'Supervisión y dirección de obra',
  construction:'Construcción y ejecución',
  consulting:'Consultoría y servicios profesionales',
  custom:'Prestación de servicios profesionales'
};

export function openContractDocument(contract: ContractRow, client: ContractRow, project?: ContractRow) {
  const doc = window.open('', '_blank');
  if (!doc) throw new Error('El navegador bloqueó la ventana del contrato. Permite ventanas emergentes e inténtalo nuevamente.');

  const type = typeNames[contract.contract_type] || 'Prestación de servicios profesionales';
  const clientName = client?.full_name || 'Cliente por identificar';
  const clientDoc = client?.document_number ? esc(client.document_number) : '________________';
  const clientAddress = [client?.address,client?.city].filter(Boolean).join(', ') || '________________';
  const projectName = project?.title || contract.title || 'Servicio profesional';
  const projectAddress = project?.location || 'Por definir';
  const scope = contract.scope || 'El alcance específico será el descrito en la propuesta aceptada y sus anexos.';
  const deliverables = contract.deliverables || 'Los entregables se definirán según el alcance aprobado por ambas partes.';
  const studioDuties = contract.studio_obligations || 'Prestar los servicios con diligencia profesional, comunicar avances y entregar los productos comprendidos en el alcance acordado.';
  const clientDuties = contract.client_obligations || 'Entregar información veraz y oportuna, facilitar coordinaciones y efectuar los pagos en las fechas pactadas.';
  const payments = contract.payment_terms || 'La forma y el calendario de pago serán los consignados en la propuesta económica aceptada por ambas partes.';
  const extra = contract.additional_terms || 'Toda modificación del alcance deberá ser acordada por escrito. Los servicios no incluidos serán materia de una cotización adicional.';
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(contract.contract_number)} · ACROMA ARQUITECTOS</title>
  <style>
  :root{--navy:#14243d;--gold:#b99b5b;--ink:#263244;--muted:#667085;--line:#d9dee7}
  *{box-sizing:border-box}body{margin:0;background:#edf0f4;color:var(--ink);font:13px/1.58 Arial,Helvetica,sans-serif}
  .toolbar{position:sticky;top:0;z-index:5;display:flex;justify-content:center;gap:10px;padding:12px;background:#101c32}
  .toolbar button{border:0;border-radius:8px;padding:11px 18px;background:#d5b56e;color:#17243a;font-weight:700;font-size:13px}
  .toolbar .secondary{background:#243650;color:#fff}
  .sheet{width:210mm;min-height:297mm;margin:24px auto;padding:18mm 19mm;background:#fff;box-shadow:0 8px 30px #14243d18}
  .head{display:flex;align-items:center;justify-content:space-between;gap:18px;padding-bottom:18px;border-bottom:2px solid var(--gold)}
  .brand{display:flex;align-items:center;gap:12px}.brand img{width:76px;height:64px;object-fit:contain}.brand strong{display:block;color:var(--navy);font-size:18px;line-height:1.1;letter-spacing:1px}.brand span{display:block;font-size:11px;color:var(--muted);margin-top:4px}
  .doc-title{text-align:right}.doc-title h1{margin:0;color:var(--navy);font-size:21px;letter-spacing:.5px}.doc-title small{color:var(--gold);font-weight:700}
  h2{font-size:13px;color:var(--navy);margin:20px 0 7px;text-transform:uppercase;letter-spacing:.7px}
  p{margin:6px 0;text-align:justify}.meta{display:grid;grid-template-columns:1fr 1fr;gap:20px;padding:16px 0;border-bottom:1px solid var(--line)}
  .meta label{display:block;color:var(--gold);font-size:9px;font-weight:700;letter-spacing:1.2px;margin-bottom:4px}
  .meta strong{font-size:13px}.amount{margin:17px 0;background:var(--navy);color:#fff;padding:13px 16px;display:flex;justify-content:space-between;align-items:center}.amount b{color:#e5cb8d;font-size:18px}
  .clause{break-inside:avoid}.acceptance{margin-top:26px;padding:16px 18px;border:1px solid var(--line);border-left:4px solid var(--gold);border-radius:8px;background:#fbfcfe;break-inside:avoid}.acceptance h3{margin:0 0 9px;color:var(--navy);font-size:13px;letter-spacing:.5px}.acceptance .status{display:inline-block;margin:4px 0 10px;padding:6px 10px;border-radius:5px;background:#edf1f5;color:#536174;font-weight:700;font-size:10px}.acceptance p{font-size:11px;margin:5px 0}.acceptance .hash{overflow-wrap:anywhere;font-size:9px}.acceptance .evidence-title{margin-top:12px;padding-top:9px;border-top:1px solid var(--line);font-weight:700;color:var(--navy)}.acceptance .evidence-note{font-size:9px;color:var(--muted)}.seal{display:flex;justify-content:flex-end;margin-top:18px}.seal img{width:100px;height:100px;object-fit:contain}
  footer{display:flex;justify-content:space-between;border-top:1px solid var(--gold);margin-top:35px;padding-top:8px;font-size:9px;color:#7b8491}
  .note{margin-top:14px;color:var(--muted);font-size:10px}
  @page{size:A4;margin:0}@media print{body{background:#fff}.toolbar{display:none}.sheet{margin:0;box-shadow:none;width:210mm;min-height:297mm;page-break-after:always}}
  @media(max-width:800px){.sheet{width:100%;min-height:0;margin:0;padding:22px}.head{gap:8px}.brand img{width:54px}.brand strong{font-size:14px}.doc-title h1{font-size:17px}.meta{gap:10px}.signatures{gap:18px}}
  </style></head><body>
  <div class="toolbar"><button onclick="window.print()">Descargar / Guardar PDF</button><button class="secondary" onclick="window.close()">Cerrar</button></div>
  <main class="sheet">
    <header class="head"><div class="brand"><img src="/assets/acroma-logo.png" alt="Logotipo ACROMA"><div><strong>ACROMA<br>ARQUITECTOS</strong><span>Arquitectura pensada para vivir mejor</span></div></div><div class="doc-title"><h1>CONTRATO</h1><small>${esc(contract.contract_number)}</small></div></header>
    <div class="meta"><div><label>TIPO DE SERVICIO</label><strong>${esc(type)}</strong><p>${esc(projectName)}</p></div><div><label>FECHA Y VIGENCIA</label><strong>Inicio:</strong> ${esc(fmtDate(contract.starts_on))}<br><strong>Fin:</strong> ${esc(fmtDate(contract.ends_on))}</div></div>
    <h2>Contrato de prestación de servicios profesionales</h2>
    <p>Conste por el presente documento el contrato que celebran, de una parte, <strong>${esc(clientName)}</strong>, identificado(a) con DNI/RUC N.° <strong>${clientDoc}</strong>, con domicilio en ${esc(clientAddress)}, a quien en adelante se denominará <strong>EL CLIENTE</strong>; y, de otra parte, <strong>ACROMA ARQUITECTOS</strong>, cuyos datos de identificación y representación deberán consignarse antes de la suscripción, a quien en adelante se denominará <strong>EL PRESTADOR</strong>; bajo los términos siguientes:</p>
    <section class="clause"><h2>PRIMERA. OBJETO DEL CONTRATO</h2><p>EL PRESTADOR se compromete a desarrollar ${esc(type.toLowerCase())} para el encargo denominado <strong>${esc(projectName)}</strong>, ubicado en ${esc(projectAddress)}, conforme al alcance y condiciones establecidos en este documento y sus anexos.</p></section>
    <section class="clause"><h2>SEGUNDA. ALCANCE DEL SERVICIO</h2><p>${esc(scope).replace(/\n/g,'<br>')}</p></section>
    <section class="clause"><h2>TERCERA. ENTREGABLES</h2><p>${esc(deliverables).replace(/\n/g,'<br>')}</p></section>
    <section class="clause"><h2>CUARTA. PLAZO DE EJECUCIÓN</h2><p>El servicio se desarrollará dentro del periodo comprendido entre el ${esc(fmtDate(contract.starts_on))} y el ${esc(fmtDate(contract.ends_on))}. El cómputo del plazo y sus eventuales ampliaciones deberán considerar la entrega oportuna de información, aprobaciones y coordinaciones a cargo de EL CLIENTE.</p></section>
    <section class="clause"><h2>QUINTA. HONORARIOS Y FORMA DE PAGO</h2><div class="amount"><span>HONORARIOS ACORDADOS</span><b>${esc(fmtMoney(contract.amount))}</b></div><p>${esc(payments).replace(/\n/g,'<br>')}</p></section>
    <section class="clause"><h2>SEXTA. OBLIGACIONES DEL PRESTADOR</h2><p>${esc(studioDuties).replace(/\n/g,'<br>')}</p></section>
    <section class="clause"><h2>SÉPTIMA. OBLIGACIONES DEL CLIENTE</h2><p>${esc(clientDuties).replace(/\n/g,'<br>')}</p></section>
    <section class="clause"><h2>OCTAVA. MODIFICACIONES Y SERVICIOS ADICIONALES</h2><p>${esc(extra).replace(/\n/g,'<br>')}</p></section>
    <section class="clause"><h2>NOVENA. TERMINACIÓN Y SOLUCIÓN DE CONTROVERSIAS</h2><p>Las partes podrán dar por terminado el contrato por mutuo acuerdo o por incumplimiento de las obligaciones pactadas, siguiendo el procedimiento y las consecuencias que acuerden por escrito. Cualquier controversia procurará resolverse mediante trato directo, sin perjuicio de los mecanismos legales que correspondan.</p></section>
    <section class="clause"><h2>DÉCIMA. ACEPTACIÓN ELECTRÓNICA</h2><p>Las partes manifiestan su conformidad con el presente contrato. EL CLIENTE declara haber revisado su contenido y acepta sus términos mediante el procedimiento de aceptación electrónica habilitado por ACROMA Arquitectos. La constancia de aceptación queda vinculada a la versión del documento identificada mediante su huella de integridad.</p></section>
    <section class="acceptance"><h3>CONSTANCIA DE ACEPTACIÓN DEL CLIENTE</h3><span class="status">${contract.status === "signed" ? "ACEPTADO ELECTRÓNICAMENTE" : "PENDIENTE DE ACEPTACIÓN"}</span>
    <p><strong>Cliente:</strong> ${esc(clientName)}</p><p><strong>DNI / RUC:</strong> ${clientDoc}</p><p><strong>Contrato:</strong> ${esc(contract.contract_number)}</p>
    ${contract.status === "signed" ? `<p><strong>Fecha y hora de aceptación:</strong> ${esc(fmtDateTime(contract.accepted_at))}</p><p><strong>Zona horaria:</strong> America/Lima (UTC−05:00)</p><p><strong>Modalidad:</strong> Aceptación electrónica mediante confirmación expresa.</p><p class="evidence-title">EVIDENCIA DEL REGISTRO</p><p class="hash"><strong>Huella SHA-256 del contrato:</strong> ${esc(contract.document_sha256 || "No disponible")}</p><p class="hash"><strong>Huella SHA-256 de aceptación:</strong> ${esc(contract.acceptance_hash || "No disponible")}</p><p><strong>Declaración registrada:</strong> ${esc(contract.consent_text || "El cliente declaró haber leído y aceptado íntegramente las condiciones del contrato mostrado.")}</p><p class="evidence-note">Registro electrónico asociado al contrato. La huella permite comprobar la integridad del documento y de la aceptación registrada. No constituye por sí misma una firma digital certificada.</p>` : `<p>La aceptación se realizará mediante el enlace electrónico privado de ACROMA. Una vez confirmada, el sistema incorporará la fecha, hora y huellas de integridad del documento y de la aceptación.</p><p><strong>Modalidad:</strong> Aceptación electrónica mediante confirmación expresa.</p>`}</section>
    <div class="seal"><img src="/assets/sello-acroma.png" alt="Sello ACROMA"></div>
    <p class="note">Documento generado por ACROMA Architects Workspace. La aceptación electrónica se acredita mediante la constancia y el registro de integridad vinculados a este contrato. Revisar los datos legales y cláusulas antes de compartirlo.</p>
    <footer><span>ACROMA ARQUITECTOS · PROPUESTA PROFESIONAL</span><span>${esc(contract.contract_number)}</span></footer>
  </main></body></html>`;
  doc.document.open();
  doc.document.write(html);
  doc.document.close();
}
