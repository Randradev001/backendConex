const ExcelJS = require('exceljs');

const clean = (value) => String(value ?? '').trim();
const date = (value) => {
  const iso = value instanceof Date ? value.toISOString().slice(0, 10) : clean(value).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').reverse().join('/') : iso || '-';
};
const rut = (body, dv) => (body ? `${new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 }).format(Number(body))}-${clean(dv)}` : '-');
const compare = (a, b) => clean(a).localeCompare(clean(b), 'es', { numeric: true });

async function renderPackingDetailExcel(data) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = clean(data.header.companyName) || 'CONEX';
  workbook.created = new Date();
  const sheet = workbook.addWorksheet('Packing01', { views: [{ state: 'frozen', ySplit: 14 }] });
  const green = 'FF176047';
  const lightGreen = 'FFE7F0E9';
  const h = data.header;

  sheet.columns = [
    { key: 'folio', width: 16 }, { key: 'processDate', width: 14 }, { key: 'boxes', width: 12 },
    { key: 'speciesName', width: 20 }, { key: 'varietyName', width: 22 }, { key: 'containerName', width: 24 },
    { key: 'categoryName', width: 20 }, { key: 'caliber', width: 14 }, { key: 'producerName', width: 30 }
  ];
  sheet.mergeCells('A1:F1');
  sheet.getCell('A1').value = clean(h.companyName) || 'CONEX';
  sheet.mergeCells('G1:I1');
  sheet.getCell('G1').value = 'Packing List';
  sheet.getCell('G1').alignment = { horizontal: 'right' };
  sheet.getRow(1).font = { bold: true, size: 16, color: { argb: green } };
  sheet.mergeCells('A2:I2');
  sheet.getCell('A2').value = `${clean(h.companyActivity) || '-'} · ${clean(h.companyAddress) || '-'} · RUT: ${rut(h.companyRut, h.companyDv)}`;
  sheet.mergeCells('A3:I3');
  sheet.getCell('A3').value = `Packing N° ${h.PackNumI} · Temporada ${data.tempCod} · Planilla N° ${h.PackNumG}`;
  sheet.getCell('A3').font = { bold: true, color: { argb: green } };

  const fields = [
    [['N° Planilla S.A.G.', h.PackNumG], ['Motonave', h.PackNave], ['Chofer', h.PackChofer]],
    [['N° Guía', h.PackGuia], ['País destino', h.destinationName], ['RUT chofer', h.PackRutChofer]],
    [['Fecha packing', date(h.PackFecha)], ['Puerto destino', h.destinationPortName], ['Camión', h.PackTipCamion]],
    [['Hora salida', h.PackHora], ['Agente', h.agentName], ['Patente', h.PackPatente]],
    [['Despachador', h.dispatcherName], ['RUT agente', rut(h.agentRut, h.agentDv)], ['N° Contenedor', h.PAckNContenedor]],
    [['Fecha embarque', date(h.PackFecZar)], ['N° Termógrafo', h.PackNTermografo], ['N° Pallets', h.PackNumPalTer1]],
    [['Puerto embarque', h.originPortName], ['N° Termógrafo 2', h.Packntermograf2], ['N° Pallets 2', h.PackNumPalTer2]],
    [['Exportador', h.exporterName], ['RUT exportador', rut(h.exporterRut, h.exporterDv)], ['Consignatario', h.consigneeName]]
  ];
  fields.forEach((row, index) => {
    const excelRow = index + 5;
    row.forEach(([label, value], column) => {
      const start = column * 3 + 1;
      sheet.mergeCells(excelRow, start, excelRow, start + 2);
      const cell = sheet.getCell(excelRow, start);
      cell.value = `${label}: ${clean(value) || '-'}`;
      cell.alignment = { vertical: 'top', wrapText: true };
    });
  });

  const headerRow = 14;
  const headers = ['Folio', 'Fec. proc.', 'Cajas', 'Especie', 'Variedad', 'Envase', 'Categoría', 'Calibre', 'Productor'];
  sheet.getRow(headerRow).values = headers;
  sheet.getRow(headerRow).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  sheet.getRow(headerRow).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: green } };
  sheet.getRow(headerRow).alignment = { vertical: 'middle' };
  sheet.getRow(headerRow).height = 22;
  sheet.autoFilter = { from: { row: headerRow, column: 1 }, to: { row: headerRow, column: headers.length } };

  // En la operación cada folio identifica un pallet. El Excel prioriza esa
  // lectura física y mantiene juntas todas sus cajas, incluso si hay más de
  // una especie o calibre dentro del mismo folio.
  const pallets = new Map();
  data.groups.flatMap((species) => species.rows).forEach((row) => {
    const folio = clean(row.folio);
    if (!pallets.has(folio)) pallets.set(folio, { folio, rows: [], boxes: 0 });
    const pallet = pallets.get(folio);
    pallet.rows.push(row);
    pallet.boxes += Number(row.boxes || 0);
  });
  const orderedPallets = [...pallets.values()].sort((a, b) => compare(a.folio, b.folio));
  orderedPallets.forEach((pallet) => pallet.rows.sort((a, b) => compare(a.speciesCode, b.speciesCode) || compare(a.varietyCode, b.varietyCode) || compare(a.caliber, b.caliber) || Number(a.correlation || 0) - Number(b.correlation || 0)));

  for (const pallet of orderedPallets) {
    for (const row of pallet.rows) {
      const excelRow = sheet.addRow([row.folio, date(row.processDate), Number(row.boxes || 0), row.speciesName, row.varietyName, row.containerName, row.categoryName, row.caliber, row.producerName]);
      excelRow.alignment = { vertical: 'top', wrapText: true };
      excelRow.getCell(3).numFmt = '#,##0';
    }
    const totalRow = sheet.addRow([`Total pallet · Folio ${pallet.folio}`, '', pallet.boxes, '', '', '', '', '', '1 pallet']);
    sheet.mergeCells(totalRow.number, 1, totalRow.number, 2);
    totalRow.font = { bold: true, color: { argb: green } };
    totalRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: lightGreen } };
    totalRow.getCell(3).numFmt = '#,##0';
  }
  const grand = sheet.addRow(['Total general', '', Number(data.totals.boxes || 0), '', '', '', '', '', `${data.totals.pallets} pallets`]);
  sheet.mergeCells(grand.number, 1, grand.number, 2);
  grand.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  grand.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: green } };
  grand.getCell(3).numFmt = '#,##0';
  sheet.eachRow((row) => { row.eachCell((cell) => { cell.border = { bottom: { style: 'thin', color: { argb: 'FFD9E4DD' } } }; }); });
  sheet.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 1 };
  sheet.headerFooter.oddFooter = `Packing01 · Packing N° ${h.PackNumI} · &P de &N`;
  return workbook.xlsx.writeBuffer();
}

module.exports = { renderPackingDetailExcel };
