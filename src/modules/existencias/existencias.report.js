const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');

const definitions = {
  processed: { title: 'Cajas procesadas sin inspección', columns: [['processDate','Fecha'],['folio','Folio'],['speciesName','Especie'],['varietyName','Variedad'],['caliber','Calibre'],['boxes','Cajas'],['kilos','Kilos']] },
  inspected: { title: 'Cajas inspeccionadas sin despacho', columns: [['processDate','Fecha'],['requestNumber','Solicitud'],['folio','Folio'],['speciesName','Especie'],['destinationName','Destino'],['varietyName','Variedad'],['caliber','Calibre'],['boxes','Cajas'],['kilos','Kilos']] },
  pallets: { title: 'Existencia de pallets', columns: [['movementDate','Fecha'],['speciesName','Especie'],['movementType','Movimiento'],['documentNumber','Número'],['palletsIn','Pallets entrada'],['boxesIn','Cajas entrada'],['palletsOut','Pallets salida'],['boxesOut','Cajas salida'],['palletsBalance','Existencia pallets'],['boxesBalance','Existencia cajas']] }
};

const metadata = (result, filters) => `Temporada: ${result.tempCod} · Desde: ${filters.from || 'abierto'} · Hasta: ${filters.to || 'abierto'} · Registros: ${result.total}`;
const excel = async (kind, result, filters) => {
  const definition = definitions[kind];
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Consulta');
  sheet.addRow([definition.title]); sheet.mergeCells(1,1,1,definition.columns.length);
  sheet.addRow([metadata(result, filters)]); sheet.mergeCells(2,1,2,definition.columns.length);
  sheet.addRow(definition.columns.map(([,label]) => label));
  result.rows.forEach((row) => sheet.addRow(definition.columns.map(([key]) => row[key] ?? '')));
  sheet.getRow(1).font={bold:true,size:16,color:{argb:'FF17633D'}}; sheet.getRow(3).font={bold:true,color:{argb:'FFFFFFFF'}}; sheet.getRow(3).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF17633D'}};
  sheet.views=[{state:'frozen',ySplit:3}]; sheet.autoFilter={from:{row:3,column:1},to:{row:3,column:definition.columns.length}};
  definition.columns.forEach((_,index)=>{sheet.getColumn(index+1).width=18;});
  return workbook.xlsx.writeBuffer();
};
const pdf = (kind, result, filters) => new Promise((resolve,reject)=>{
  const definition=definitions[kind]; const doc=new PDFDocument({size:'A4',layout:'landscape',margin:28}); const chunks=[];
  doc.on('data',(chunk)=>chunks.push(chunk)); doc.on('error',reject); doc.on('end',()=>resolve(Buffer.concat(chunks)));
  doc.fontSize(17).fillColor('#17633d').text(definition.title); doc.moveDown(.3).fontSize(8).fillColor('#4d6255').text(metadata(result,filters)); doc.moveDown(.6);
  const widths=definition.columns.map(()=>Math.floor(770/definition.columns.length)); const draw=(values,header=false)=>{const y=doc.y; let x=28; const height=22; if(header) doc.rect(28,y,770,height).fill('#17633d'); values.forEach((value,index)=>{doc.fillColor(header?'white':'#1f2d25').fontSize(header?7:6.5).text(String(value??''),x+3,y+6,{width:widths[index]-6,height:12,ellipsis:true});x+=widths[index];});doc.y=y+height;if(!header){doc.moveTo(28,doc.y).lineTo(798,doc.y).strokeColor('#d8e4dc').stroke();}};
  draw(definition.columns.map(([,label])=>label),true);
  result.rows.forEach((row)=>{if(doc.y>545){doc.addPage();draw(definition.columns.map(([,label])=>label),true);}draw(definition.columns.map(([key])=>row[key]));});
  doc.end();
});
module.exports={definitions,excel,pdf};
