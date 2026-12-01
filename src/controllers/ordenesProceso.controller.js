const service = require('../services/ordenesProceso.service');
const authContext = require('../middleware/authContext');
const PDFDocument = require('pdfkit');
const context = (req) => ({ empCod: Number(req.context?.empCod), login: String(req.context?.login || '') });
const run = (fn) => async (req, res, next) => { try { return await fn(req, res); } catch (e) { if (e instanceof service.OrdenesProcesoError) return res.status(e.status).json({ code: e.code, message: e.message }); return next(e); } };

const clean = (value) => String(value ?? '').trim();
const formatNumber = (value, decimals = 2) => new Intl.NumberFormat('es-CL', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(Number(value || 0));
const formatDate = (value) => {
  const raw = value instanceof Date ? value.toISOString() : clean(value);
  const [year, month, day] = raw.slice(0, 10).split('-');
  return year && month && day ? `${day}/${month}/${year}` : '-';
};
const formatTime = (value) => {
  if (!value) return '-';
  if (value instanceof Date) return value.toTimeString().slice(0, 5);
  const raw = clean(value);
  const match = raw.match(/(?:T|\s)(\d{2}:\d{2})/) || raw.match(/^(\d{2}:\d{2})/);
  return match?.[1] || raw.slice(0, 5) || '-';
};
const formatDateTime = (value, fallbackDate) => {
  if (!value) return '-';
  const date = formatDate(value);
  return `${date === '-' ? formatDate(fallbackDate) : date} ${formatTime(value)}`;
};

const pdf = run(async (req, res) => {
  const data = await service.getOrder(context(req).empCod, req.params.tempCod, req.params.ordpnum);
  const { header, details, company } = data;
  const filename = `orden-proceso-${clean(header.TempCod)}-${header.Ordpnum}.pdf`.replace(/[^a-zA-Z0-9._-]/g, '-');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  const doc = new PDFDocument({ size: 'A4', margin: 38, bufferPages: true, info: { Title: `Orden de proceso ${header.Ordpnum}` } });
  doc.pipe(res);
  const green = '#176B3A'; const pale = '#EAF5EE'; const ink = '#172033'; const muted = '#607080';
  const left = doc.page.margins.left; const width = doc.page.width - left - doc.page.margins.right;
  const field = (label, value, x, y, fieldWidth) => {
    doc.font('Helvetica-Bold').fontSize(7).fillColor(muted).text(label.toUpperCase(), x, y, { width: fieldWidth });
    doc.font('Helvetica').fontSize(10).fillColor(ink).text(clean(value) || '-', x, y + 11, { width: fieldWidth, ellipsis: true });
  };
  doc.roundedRect(left, 38, width, 104, 7).fill(green);
  doc.font('Helvetica-Bold').fontSize(16).fillColor('#FFFFFF').text('ORDEN DE PROCESO CREADA', left + 22, 56);
  doc.font('Helvetica').fontSize(9).text(clean(company?.EmpNom) || `Empresa ${context(req).empCod}`, left + 22, 81);
  doc.font('Helvetica-Bold').fontSize(8).fillColor('#D8F0E0').text('NÚMERO DE ORDEN', left + width - 208, 52, { width: 180, align: 'center' });
  doc.fontSize(40).fillColor('#FFFFFF').text(formatNumber(header.Ordpnum, 0), left + width - 208, 68, { width: 180, align: 'center' });
  let y = 165;
  doc.font('Helvetica-Bold').fontSize(11).fillColor(green).text('Información registrada', left, y);
  y += 18;
  doc.roundedRect(left, y, width, 120, 5).fill(pale);
  const col = width / 2;
  field('Temporada', header.TempCod, left + 16, y + 14, col - 28);
  field('Fecha', formatDate(header.OrdpFecha), left + col, y + 14, col - 16);
  field('Productor', `${clean(header.ProdCod)} - ${clean(header.ProdNom)}`, left + 16, y + 50, col - 28);
  field('Especie / variedad', `${clean(header.EspeNom)} / ${clean(header.VarNom)}`, left + col, y + 50, col - 16);
  field('Exportadora', `${header.ExpCod ?? ''} - ${clean(header.ExpNom)}`, left + 16, y + 86, col - 28);
  field('Etiqueta', header.OrdpCodEti, left + col, y + 86, col - 16);
  y += 140;
  doc.roundedRect(left, y, width, 62, 5).fill(green);
  doc.font('Helvetica-Bold').fontSize(8).fillColor('#D8F0E0').text('RESUMEN DE LA ORDEN', left + 18, y + 10);
  doc.fontSize(17).fillColor('#FFFFFF').text(`${details.length} lote${details.length === 1 ? '' : 's'}`, left + 18, y + 28, { width: 130 });
  doc.text(`${formatNumber(header.OrdpTotEnv, 0)} envases`, left + 185, y + 28, { width: 145 });
  doc.text(`${formatNumber(header.OrdpTotKilos)} kg`, left + 355, y + 28, { width: 145 });
  y += 86;
  doc.font('Helvetica-Bold').fontSize(11).fillColor(green).text('Lotes seleccionados', left, y);
  y += 20;
  const columns = [
    { label: 'Lote', width: 85, value: (row) => formatNumber(row.Ordp1Nlote, 0) },
    { label: 'Productor', width: 210, value: (row) => clean(row.ProdNom) || clean(header.ProdNom) },
    { label: 'Calidad', width: 75, value: (row) => row.qualityPercentage == null ? '-' : `${formatNumber(row.qualityPercentage)}%` },
    { label: 'Envases', width: 75, value: (row) => formatNumber(row.Ordp1Env, 0) },
    { label: 'Kilos', width: width - 445, value: (row) => formatNumber(row.Ordp1Kilos) }
  ];
  const drawHeader = () => {
    let x = left;
    columns.forEach((column) => { doc.rect(x, y, column.width, 22).fill(green); doc.font('Helvetica-Bold').fontSize(8).fillColor('#FFFFFF').text(column.label, x + 6, y + 7, { width: column.width - 12 }); x += column.width; });
    y += 22;
  };
  drawHeader();
  details.forEach((row, index) => {
    if (y + 25 > doc.page.height - 48) { doc.addPage(); y = doc.page.margins.top; drawHeader(); }
    if (index % 2 === 0) doc.rect(left, y, width, 24).fill('#F4F8F5');
    let x = left;
    columns.forEach((column) => { doc.font('Helvetica').fontSize(8.5).fillColor(ink).text(column.value(row), x + 6, y + 7, { width: column.width - 12, ellipsis: true }); x += column.width; });
    y += 24;
  });
  const pages = doc.bufferedPageRange();
  for (let page = 0; page < pages.count; page += 1) {
    doc.switchToPage(page); doc.page.margins.bottom = 0;
    doc.font('Helvetica').fontSize(7).fillColor(muted).text(`${clean(company?.EmpNom) || 'CONEX-CO'} · Orden ${header.Ordpnum} · Página ${page + 1} de ${pages.count}`, left, doc.page.height - 25, { width, align: 'center', lineBreak: false });
  }
  doc.end();
});

const quadraturePdf = run(async (req, res) => {
  const data = await service.getQuadrature(context(req).empCod, req.params.tempCod, req.params.ordpnum);
  const filename = `cuadratura-${clean(data.order.tempCod)}-${data.order.ordpnum}.pdf`.replace(/[^a-zA-Z0-9._-]/g, '-');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  const doc = new PDFDocument({ size: 'A4', margin: 38, info: { Title: `Cuadratura orden ${data.order.ordpnum}` } });
  doc.pipe(res);
  const green = '#176B3A'; const ink = '#172033'; const muted = '#607080';
  const left = doc.page.margins.left; const width = doc.page.width - left - doc.page.margins.right;
  doc.roundedRect(left, 38, width, 92, 7).fill(green);
  doc.font('Helvetica-Bold').fontSize(18).fillColor('#FFFFFF').text('CUADRATURA DE PROCESO', left + 20, 55);
  doc.font('Helvetica').fontSize(9).text(`Temporada ${clean(data.order.tempCod)} · ${clean(data.order.speciesName)} / ${clean(data.order.varietyName)}`, left + 20, 84);
  doc.font('Helvetica-Bold').fontSize(34).text(formatNumber(data.order.ordpnum, 0), left + width - 170, 59, { width: 145, align: 'center' });
  let y = 154;
  const metrics = [
    ['Kilos procesados', data.totals.processedKilos], ['Kilos leídos', data.totals.readKilos],
    ['Kilos comerciales', data.totals.commercialKilos], ['Desecho', data.totals.projectedWasteKilos],
    ['Merma', data.totals.shrinkageKilos]
  ];
  metrics.forEach(([label, value], index) => {
    const boxWidth = width / metrics.length;
    const x = left + index * boxWidth;
    doc.rect(x, y, boxWidth - 5, 58).fill(index === 4 ? '#B45309' : '#EAF5EE');
    doc.font('Helvetica-Bold').fontSize(7).fillColor(index === 4 ? '#FFFFFF' : muted).text(label.toUpperCase(), x + 9, y + 10, { width: boxWidth - 23 });
    doc.font('Helvetica-Bold').fontSize(12).fillColor(index === 4 ? '#FFFFFF' : ink).text(`${formatNumber(value)} kg`, x + 9, y + 29, { width: boxWidth - 23 });
  });
  y += 82;
  const drawTable = (title, rows, columns) => {
    if (y + 62 > doc.page.height - 58) { doc.addPage(); y = 38; }
    doc.font('Helvetica-Bold').fontSize(11).fillColor(green).text(title, left, y); y += 18;
    const drawColumns = () => {
      let headerX = left;
      columns.forEach((column) => { doc.rect(headerX, y, column.width, 21).fill(green); doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#FFFFFF').text(column.label, headerX + 5, y + 7, { width: column.width - 10 }); headerX += column.width; });
      y += 21;
    };
    drawColumns();
    if (!rows.length) { doc.font('Helvetica').fontSize(8.5).fillColor(muted).text('Sin registros', left + 6, y + 7); y += 24; return; }
    rows.forEach((row, index) => {
      if (y + 23 > doc.page.height - 58) { doc.addPage(); y = 38; drawColumns(); }
      if (index % 2 === 0) doc.rect(left, y, width, 23).fill('#F5F8F6');
      let x = left;
      columns.forEach((column) => { doc.font('Helvetica').fontSize(8).fillColor(ink).text(column.value(row), x + 5, y + 7, { width: column.width - 10, ellipsis: true }); x += column.width; });
      y += 23;
    });
    y += 18;
  };
  const tableWidths = [150, 150, 85, width - 385];
  drawTable('Lecturas por especie y variedad', data.species, [
    { label: 'Especie', width: tableWidths[0], value: (row) => row.speciesName || row.speciesCode },
    { label: 'Variedad', width: tableWidths[1], value: (row) => row.varietyName || row.varietyCode },
    { label: 'Cajas', width: tableWidths[2], value: (row) => formatNumber(row.readContainers, 0) },
    { label: 'Kilos', width: tableWidths[3], value: (row) => formatNumber(row.readKilos) }
  ]);
  const classificationWidths = [90, 120, 120, 75, width - 405];
  drawTable('Clasificación de la diferencia', data.classifications || data.commercial, [
    { label: 'Clasificación', width: classificationWidths[0], value: (row) => row.classification === 'waste' ? 'Desecho' : 'Comercial' },
    { label: 'Especie', width: classificationWidths[1], value: (row) => row.speciesName || row.speciesCode },
    { label: 'Variedad', width: classificationWidths[2], value: (row) => row.varietyName || row.varietyCode || '-' },
    { label: 'Envases', width: classificationWidths[3], value: (row) => formatNumber(row.containers, 0) },
    { label: 'Kilos', width: classificationWidths[4], value: (row) => formatNumber(row.kilos) }
  ]);
  doc.font('Helvetica').fontSize(8).fillColor(muted).text(`Estado: ${data.order.state === 5 ? 'Cuadrada' : 'Pendiente'} · Productor: ${clean(data.order.producerName) || clean(data.order.producerCode) || '-'}`, left, doc.page.height - 42, { width });
  doc.end();
});

const writeProcessReportPdf = (doc, data) => {
  const { order, lots, detail, company, yieldPercentage } = data;
  const green = '#176B3A'; const pale = '#EAF5EE'; const ink = '#172033'; const muted = '#607080';
  const left = doc.page.margins.left; const width = doc.page.width - left - doc.page.margins.right;
  const totalBoxes = detail.reduce((total, row) => total + Number(row.Cajas || 0), 0);
  const categorySummary = Array.from(detail.reduce((summary, row) => {
    const code = clean(row.Catcod);
    const name = clean(row.CatNom) || code || '-';
    const key = `${code}:${name}`;
    const current = summary.get(key) || { category: name, boxes: 0 };
    current.boxes += Number(row.Cajas || 0);
    summary.set(key, current);
    return summary;
  }, new Map()).values());
  const caliberSummary = Array.from(detail.reduce((summary, row) => {
    const caliber = clean(row.Calibre) || '-';
    const current = summary.get(caliber) || { caliber, boxes: 0, kilos: 0 };
    current.boxes += Number(row.Cajas || 0);
    current.kilos += Number(row.Kilos || 0);
    summary.set(caliber, current);
    return summary;
  }, new Map()).values());
  let y = 38;
  const ensureSpace = (height, repeatHeader) => {
    if (y + height <= doc.page.height - 48) return;
    doc.addPage(); y = 38;
    if (repeatHeader) repeatHeader();
  };
  const field = (label, value, x, top, fieldWidth) => {
    doc.font('Helvetica-Bold').fontSize(7).fillColor(muted).text(label.toUpperCase(), x, top, { width: fieldWidth });
    doc.font('Helvetica').fontSize(9.5).fillColor(ink).text(clean(value) || '-', x, top + 11, { width: fieldWidth, ellipsis: true });
  };

  doc.roundedRect(left, y, width, 94, 7).fill(green);
  doc.font('Helvetica-Bold').fontSize(18).fillColor('#FFFFFF').text('INFORME DE PROCESO', left + 20, y + 18);
  doc.font('Helvetica').fontSize(9).text(clean(company?.EmpNom) || `Empresa ${order.EmpCod}`, left + 20, y + 47, { width: width - 220 });
  doc.fontSize(8).fillColor('#D8F0E0').text(`${clean(company?.EmpGiro)} · ${clean(company?.EmpDir)}`, left + 20, y + 65, { width: width - 220, ellipsis: true });
  doc.font('Helvetica-Bold').fontSize(8).text('NÚMERO DE PROCESO', left + width - 190, y + 14, { width: 166, align: 'center' });
  doc.fontSize(34).fillColor('#FFFFFF').text(formatNumber(order.Ordpnum, 0), left + width - 190, y + 32, { width: 166, align: 'center' });
  doc.font('Helvetica').fontSize(8).fillColor('#D8F0E0').text(`RUT ${formatNumber(company?.EmpRut, 0)}-${clean(company?.EmpDV)}`, left + width - 190, y + 72, { width: 166, align: 'center' });
  y += 112;

  doc.font('Helvetica-Bold').fontSize(11).fillColor(green).text('Datos del proceso', left, y); y += 18;
  doc.roundedRect(left, y, width, 112, 5).fill(pale);
  const col = width / 3;
  field('Fecha del proceso', formatDate(order.OrdpFecha), left + 14, y + 13, col - 20);
  field('Inicio', formatDateTime(order.OrdpHHIniP, order.OrdpFecha), left + col + 7, y + 13, col - 20);
  field('Fin', formatDateTime(order.OrdpHHFinP, order.OrdpFecha), left + col * 2 + 7, y + 13, col - 20);
  field('Especie', order.EspeNom, left + 14, y + 45, col - 20);
  field('Variedad', order.VarNom, left + col + 7, y + 45, col - 20);
  field('Productor', `${clean(order.ProdCod)} - ${clean(order.ProdNom)}`, left + col * 2 + 7, y + 45, col - 20);
  field('Provincia', order.ProdProvincia, left + 14, y + 77, col - 20);
  field('Comuna', order.ProdComuna, left + col + 7, y + 77, col - 20);
  field('Temporada', order.TempCod, left + col * 2 + 7, y + 77, col - 20);
  y += 130;
  const lotText = lots.length ? lots.map((row) => formatNumber(row.Ordp1Nlote, 0)).join(', ') : 'Sin lotes asociados';
  doc.font('Helvetica-Bold').fontSize(8).fillColor(muted).text('LOTES', left, y);
  doc.font('Helvetica').fontSize(9).fillColor(ink).text(lotText, left, y + 12, { width });
  y += Math.max(34, doc.heightOfString(lotText, { width }) + 20);

  doc.font('Helvetica-Bold').fontSize(11).fillColor(green).text('Detalle de cajas capturadas', left, y); y += 18;
  const columns = [
    { label: 'Envase', width: 135, value: (row) => clean(row.EnvNom) || clean(row.EnvCod) },
    { label: 'Categoría', width: 115, value: (row) => clean(row.CatNom) || clean(row.Catcod) },
    { label: 'Calibre', width: 70, value: (row) => clean(row.Calibre) || '-' },
    { label: 'Cajas', width: 55, value: (row) => formatNumber(row.Cajas, 0), align: 'right' },
    { label: '% Cajas', width: 70, value: (row) => `${formatNumber(totalBoxes > 0 ? (Number(row.Cajas || 0) / totalBoxes) * 100 : 0)}%`, align: 'right' },
    { label: 'Kilos', width: width - 445, value: (row) => formatNumber(row.Kilos), align: 'right' }
  ];
  const drawHeader = () => {
    let x = left;
    columns.forEach((column) => {
      doc.rect(x, y, column.width, 22).fill(green);
      doc.font('Helvetica-Bold').fontSize(8).fillColor('#FFFFFF').text(column.label, x + 6, y + 7, { width: column.width - 12, align: column.align || 'left' });
      x += column.width;
    });
    y += 22;
  };
  drawHeader();
  if (!detail.length) {
    doc.font('Helvetica').fontSize(9).fillColor(muted).text('No existen cajas capturadas para este proceso.', left + 7, y + 8);
    y += 28;
  } else {
    detail.forEach((row, index) => {
      ensureSpace(25, drawHeader);
      if (index % 2 === 0) doc.rect(left, y, width, 24).fill('#F4F8F5');
      let x = left;
      columns.forEach((column) => {
        doc.font('Helvetica').fontSize(8.5).fillColor(ink).text(column.value(row), x + 6, y + 7, { width: column.width - 12, align: column.align || 'left', ellipsis: true });
        x += column.width;
      });
      y += 24;
    });
    doc.rect(left, y, width, 25).fill(pale);
    doc.font('Helvetica-Bold').fontSize(9).fillColor(ink)
      .text(formatNumber(totalBoxes, 0), left + 320, y + 8, { width: 55, align: 'right' })
      .text(formatNumber(detail.reduce((total, row) => total + Number(row.Kilos || 0), 0)), left + 445, y + 8, { width: width - 445, align: 'right' });
    y += 25;
  }
  y += 18;
  ensureSpace(128);
  doc.font('Helvetica-Bold').fontSize(11).fillColor(green).text('Resumen del proceso', left, y); y += 18;
  const wasteKilos = Number(order.OrdpDesecho || 0);
  const shrinkageKilos = Number(order.OrdpTotKilos || 0) - Number(order.OrdpKilosExp || 0) - Number(order.OrdpKilosCom || 0) - wasteKilos;
  const summary = [
    ['Ingresados', `${formatNumber(order.OrdpTotKilos)} kg`],
    ['Exportación', `${formatNumber(order.OrdpKilosExp)} kg`],
    ['Comercial', `${formatNumber(order.OrdpKilosCom)} kg`],
    ['Desecho', `${formatNumber(wasteKilos)} kg`],
    ['Merma', `${formatNumber(shrinkageKilos)} kg`],
    ['% Rendimiento', `${formatNumber(yieldPercentage, 3)}%`]
  ];
  const boxWidth = width / summary.length;
  summary.forEach(([label, value], index) => {
    const x = left + index * boxWidth;
    doc.rect(x, y, boxWidth - 4, 56).fill(index === 5 ? green : pale);
    doc.font('Helvetica-Bold').fontSize(6.8).fillColor(index === 5 ? '#D8F0E0' : muted).text(label.toUpperCase(), x + 7, y + 9, { width: boxWidth - 18, align: 'center' });
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor(index === 5 ? '#FFFFFF' : ink).text(value, x + 5, y + 29, { width: boxWidth - 14, align: 'center' });
  });
  y += 76;

  ensureSpace(65 + categorySummary.length * 23);
  doc.font('Helvetica-Bold').fontSize(11).fillColor(green).text('Resumen por categoría', left, y); y += 18;
  const categoryColumns = [
    { label: 'Categoría', width: width - 200 },
    { label: 'Cajas', width: 100 },
    { label: '% Cajas', width: 100 }
  ];
  let categoryX = left;
  categoryColumns.forEach((column) => {
    doc.rect(categoryX, y, column.width, 22).fill(green);
    doc.font('Helvetica-Bold').fontSize(8).fillColor('#FFFFFF').text(column.label, categoryX + 6, y + 7, { width: column.width - 12, align: column.label === 'Categoría' ? 'left' : 'right' });
    categoryX += column.width;
  });
  y += 22;
  categorySummary.forEach((row, index) => {
    if (index % 2 === 0) doc.rect(left, y, width, 23).fill('#F4F8F5');
    doc.font('Helvetica').fontSize(8.5).fillColor(ink).text(row.category, left + 6, y + 7, { width: width - 212 });
    doc.text(formatNumber(row.boxes, 0), left + width - 200, y + 7, { width: 88, align: 'right' });
    doc.text(`${formatNumber(totalBoxes > 0 ? (row.boxes / totalBoxes) * 100 : 0)}%`, left + width - 100, y + 7, { width: 88, align: 'right' });
    y += 23;
  });
  doc.rect(left, y, width, 24).fill(pale);
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor(ink).text('Total cajas', left + 6, y + 7, { width: width - 212, align: 'right' });
  doc.text(formatNumber(totalBoxes, 0), left + width - 200, y + 7, { width: 88, align: 'right' });

  const drawAnalysisHeader = (title, subtitle) => {
    doc.roundedRect(left, 38, width, 72, 7).fill(green);
    doc.font('Helvetica-Bold').fontSize(18).fillColor('#FFFFFF').text(title, left + 20, 61, { width: width - 190, lineBreak: false });
    doc.font('Helvetica').fontSize(9).fillColor('#D8F0E0').text(subtitle, left + 20, 88, { width: width - 180 });
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#FFFFFF').text(`PROCESO ${formatNumber(order.Ordpnum, 0)}`, left + width - 155, 68, { width: 130, align: 'right', lineBreak: false });
  };
  const drawNoData = (top) => {
    doc.roundedRect(left, top, width, 65, 6).fill(pale);
    doc.font('Helvetica').fontSize(10).fillColor(muted).text('No existen cajas capturadas para construir este gráfico.', left + 18, top + 25, { width: width - 36, align: 'center' });
  };

  doc.addPage();
  drawAnalysisHeader('ANÁLISIS POR CALIBRE', 'Distribución automática de kilos y cajas capturadas');
  doc.font('Helvetica-Bold').fontSize(13).fillColor(green).text('Kilos procesados por calibre', left, 142);
  if (!caliberSummary.length) {
    drawNoData(172);
  } else {
    const chartX = left + 32; const chartY = 182; const chartWidth = width - 46; const chartHeight = 220;
    const maxKilos = Math.max(...caliberSummary.map((row) => row.kilos), 1);
    const gap = 12; const barWidth = Math.min(48, (chartWidth - gap * (caliberSummary.length - 1)) / caliberSummary.length);
    const usedWidth = caliberSummary.length * barWidth + (caliberSummary.length - 1) * gap;
    const startX = chartX + Math.max(0, (chartWidth - usedWidth) / 2);
    [0, 0.25, 0.5, 0.75, 1].forEach((part) => {
      const lineY = chartY + chartHeight - chartHeight * part;
      doc.moveTo(chartX, lineY).lineTo(chartX + chartWidth, lineY).lineWidth(0.5).stroke('#DCE5E0');
      doc.font('Helvetica').fontSize(6.5).fillColor(muted).text(formatNumber(maxKilos * part, 0), left, lineY - 3, { width: 28, align: 'right' });
    });
    caliberSummary.forEach((row, index) => {
      const x = startX + index * (barWidth + gap);
      const height = (row.kilos / maxKilos) * (chartHeight - 35);
      const top = chartY + chartHeight - height;
      doc.rect(x, top, barWidth, height).fill('#2F8A56');
      const percentage = totalBoxes > 0 ? (row.boxes / totalBoxes) * 100 : 0;
      doc.font('Helvetica-Bold').fontSize(6.4).fillColor(ink).text(`${formatNumber(row.kilos, 1)} kg\n${formatNumber(percentage)}% cajas`, x - 7, Math.max(chartY - 2, top - 26), { width: barWidth + 14, align: 'center' });
      doc.font('Helvetica').fontSize(7).fillColor(ink).text(row.caliber, x - 5, chartY + chartHeight + 8, { width: barWidth + 10, align: 'center', ellipsis: true });
    });
  }

  doc.roundedRect(left, 460, width, 260, 7).fill(pale);
  doc.font('Helvetica-Bold').fontSize(13).fillColor(green).text('Participación de cajas por calibre', left + 18, 480);
  if (!caliberSummary.length) {
    doc.font('Helvetica').fontSize(9).fillColor(muted).text('Sin datos para representar.', left + 18, 520);
  } else {
    const centerX = left + 150; const centerY = 600; const radius = 88;
    const colors = ['#D8EFD9', '#B6DDB7', '#8DCD91', '#65BA70', '#42A85C', '#2F8A56', '#176B3A', '#0E542D', '#A7D9B0', '#5FAA75'];
    let angle = -Math.PI / 2;
    caliberSummary.forEach((row, index) => {
      const slice = totalBoxes > 0 ? (row.boxes / totalBoxes) * Math.PI * 2 : 0;
      const points = Math.max(4, Math.ceil(slice / (Math.PI / 24)));
      doc.moveTo(centerX, centerY);
      for (let point = 0; point <= points; point += 1) {
        const current = angle + (slice * point) / points;
        doc.lineTo(centerX + Math.cos(current) * radius, centerY + Math.sin(current) * radius);
      }
      doc.closePath().fill(colors[index % colors.length]);
      angle += slice;
    });
    doc.circle(centerX, centerY, 42).fill('#FFFFFF');
    doc.font('Helvetica-Bold').fontSize(16).fillColor(ink).text(formatNumber(totalBoxes, 0), centerX - 40, centerY - 10, { width: 80, align: 'center' });
    doc.font('Helvetica').fontSize(7).fillColor(muted).text('cajas totales', centerX - 40, centerY + 10, { width: 80, align: 'center' });
    caliberSummary.forEach((row, index) => {
      const legendX = left + 285; const legendY = 515 + index * 21;
      const percentage = totalBoxes > 0 ? (row.boxes / totalBoxes) * 100 : 0;
      doc.rect(legendX, legendY + 2, 9, 9).fill(colors[index % colors.length]);
      doc.font('Helvetica-Bold').fontSize(7.5).fillColor(ink).text(row.caliber, legendX + 15, legendY, { width: 55 });
      doc.font('Helvetica').fontSize(7.2).fillColor(muted).text(`${formatNumber(row.boxes, 0)} cajas (${formatNumber(percentage)}%)`, legendX + 70, legendY, { width: 165 });
    });
  }

  doc.addPage();
  drawAnalysisHeader('BALANCE DEL PROCESO', 'Destino de kilos, rendimiento y conclusiones principales');
  doc.font('Helvetica-Bold').fontSize(13).fillColor(green).text('Resumen del proceso: kilos ingresados y destinos', left, 142);
  const wasteKilosChart = Number(order.OrdpDesecho || 0);
  const shrinkageKilosChart = Number(order.OrdpTotKilos || 0) - Number(order.OrdpKilosExp || 0) - Number(order.OrdpKilosCom || 0) - wasteKilosChart;
  const processSeries = [
    ['Ingresados', Number(order.OrdpTotKilos || 0)],
    ['Exportación', Number(order.OrdpKilosExp || 0)],
    ['Comercial', Number(order.OrdpKilosCom || 0)],
    ['Desecho', wasteKilosChart],
    ['Merma', shrinkageKilosChart]
  ];
  const plotX = left + 52; const plotY = 182; const plotWidth = width - 78; const plotHeight = 205;
  const maxProcess = Math.max(...processSeries.map((entry) => entry[1]), 1);
  [0, 0.25, 0.5, 0.75, 1].forEach((part) => {
    const lineY = plotY + plotHeight - plotHeight * part;
    doc.moveTo(plotX, lineY).lineTo(plotX + plotWidth, lineY).lineWidth(0.5).stroke('#DCE5E0');
    doc.font('Helvetica').fontSize(6.5).fillColor(muted).text(formatNumber(maxProcess * part, 0), left, lineY - 3, { width: 45, align: 'right' });
  });
  const points = processSeries.map((entry, index) => ({
    x: plotX + (plotWidth * index) / (processSeries.length - 1),
    y: plotY + plotHeight - (entry[1] / maxProcess) * (plotHeight - 18),
    label: entry[0], value: entry[1]
  }));
  points.forEach((point, index) => {
    if (index === 0) doc.moveTo(point.x, point.y); else doc.lineTo(point.x, point.y);
  });
  doc.lineWidth(2.5).stroke(green);
  points.forEach((point, index) => {
    doc.circle(point.x, point.y, 4.5).fill(green);
    const valueY = index === 0 ? point.y + 8 : point.y - 18;
    doc.font('Helvetica-Bold').fontSize(7.2).fillColor(ink).text(`${formatNumber(point.value)} kg`, point.x - 45, valueY, { width: 90, align: 'center' });
    doc.font('Helvetica').fontSize(7.5).fillColor(ink).text(point.label, point.x - 45, plotY + plotHeight + 9, { width: 90, align: 'center' });
  });

  doc.roundedRect(left, 430, width, 58, 7).fill(green);
  doc.font('Helvetica-Bold').fontSize(9).fillColor('#D8F0E0').text('RENDIMIENTO DE EXPORTACIÓN', left + 16, 446);
  doc.font('Helvetica').fontSize(7.5).fillColor('#FFFFFF').text(`${formatNumber(order.OrdpKilosExp)} kg exportados de ${formatNumber(order.OrdpTotKilos)} kg ingresados`, left + 16, 463, { width: width - 180 });
  doc.font('Helvetica-Bold').fontSize(21).fillColor('#FFFFFF').text(`${formatNumber(yieldPercentage, 2)}%`, left + width - 145, 447, { width: 125, align: 'right' });

  const totalInput = Number(order.OrdpTotKilos || 0);
  const topCalibers = [...caliberSummary].sort((a, b) => b.boxes - a.boxes).slice(0, 2);
  const topBoxes = topCalibers.reduce((total, row) => total + row.boxes, 0);
  const topKilos = topCalibers.reduce((total, row) => total + row.kilos, 0);
  const commercialUse = Number(order.OrdpKilosExp || 0) + Number(order.OrdpKilosCom || 0);
  const losses = wasteKilosChart + shrinkageKilosChart;
  const conclusions = [
    ['Calibres líderes', topCalibers.length ? `${topCalibers.map((row) => row.caliber).join(' y ')} concentran ${formatNumber(totalBoxes > 0 ? (topBoxes / totalBoxes) * 100 : 0)}% de las cajas y ${formatNumber(topKilos)} kg.` : 'No hay calibres registrados para este proceso.'],
    ['Aprovechamiento comercial', `Exportación + comercial alcanzan ${formatNumber(totalInput > 0 ? (commercialUse / totalInput) * 100 : 0)}% del peso ingresado.`],
    ['Pérdidas del proceso', `Desecho y merma suman ${formatNumber(losses)} kg, equivalentes al ${formatNumber(totalInput > 0 ? (losses / totalInput) * 100 : 0)}% del ingreso.`]
  ];
  conclusions.forEach(([title, body], index) => {
    const cardY = 520 + index * 72;
    doc.roundedRect(left, cardY, width, 60, 7).fill(pale);
    doc.circle(left + 28, cardY + 30, 14).fill(green);
    doc.font('Helvetica-Bold').fontSize(11).fillColor('#FFFFFF').text(String(index + 1), left + 20, cardY + 24, { width: 16, align: 'center' });
    doc.font('Helvetica-Bold').fontSize(10).fillColor(ink).text(title, left + 54, cardY + 13, { width: width - 72 });
    doc.font('Helvetica').fontSize(8.2).fillColor(muted).text(body, left + 54, cardY + 33, { width: width - 72, ellipsis: true });
  });

  const pages = doc.bufferedPageRange();
  for (let page = 0; page < pages.count; page += 1) {
    doc.switchToPage(page); doc.page.margins.bottom = 0;
    doc.font('Helvetica').fontSize(7).fillColor(muted).text(`${clean(company?.EmpNom) || 'CONEX-CO'} · Informe de proceso ${order.Ordpnum} · Página ${page + 1} de ${pages.count}`, left, doc.page.height - 25, { width, align: 'center', lineBreak: false });
  }
  doc.end();
};

const processReportPdf = run(async (req, res) => {
  const data = await service.getProcessReport(context(req).empCod, req.params.tempCod, req.params.ordpnum);
  const filename = `informe-proceso-${clean(data.order.TempCod)}-${data.order.Ordpnum}.pdf`.replace(/[^a-zA-Z0-9._-]/g, '-');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  const doc = new PDFDocument({ size: 'Letter', margin: 38, bufferPages: true, info: { Title: `Informe de proceso ${data.order.Ordpnum}` } });
  doc.pipe(res);
  writeProcessReportPdf(doc, data);
});

module.exports = {
  createLink: run(async (req, res) => res.json(await service.createSecureLink(
    authContext.getSessionToken(req),
    context(req).empCod,
    context(req).login,
    req.body
  ))),
  resolveLink: run(async (req, res) => res.json(await service.resolveSecureLink(
    authContext.getSessionToken(req),
    context(req).empCod,
    context(req).login,
    req.body
  ))),
  lots: run(async (req, res) => res.json(await service.listLots(context(req).empCod, req.query))),
  create: run(async (req, res) => res.status(201).json(await service.create(context(req).empCod, context(req).login, req.body))),
  update: run(async (req, res) => res.json(await service.update(context(req).empCod, context(req).login, req.params.tempCod, req.params.ordpnum, req.body))),
  setActive: run(async (req, res) => res.json(await service.setProcessActive(context(req).empCod, context(req).login, req.params.tempCod, req.params.ordpnum, req.body?.active))),
  quadrature: run(async (req, res) => res.json(await service.getQuadrature(context(req).empCod, req.params.tempCod, req.params.ordpnum))),
  finalizeQuadrature: run(async (req, res) => res.json(await service.finalizeQuadrature(
    context(req).empCod,
    context(req).login,
    req.params.tempCod,
    req.params.ordpnum,
    req.body
  ))),
  reopenQuadrature: run(async (req, res) => res.json(await service.reopenQuadrature(
    context(req).empCod,
    context(req).login,
    req.params.tempCod,
    req.params.ordpnum,
    req.body
  ))),
  detail: run(async (req, res) => res.json(await service.getOrder(context(req).empCod, req.params.tempCod, req.params.ordpnum))),
  pdf,
  quadraturePdf,
  processReportPdf,
  writeProcessReportPdf
};
