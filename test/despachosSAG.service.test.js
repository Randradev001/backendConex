const test = require("node:test");
const assert = require("node:assert/strict");
const {
  DespachosSAGError,
  addFolioToDespacho,
  anularDespacho,
  createDespacho,
  generateArchivoDes,
  buildMultipuertoFile,
  generateArchivoMultipuerto,
  generateDespachoPdf,
  finalizarDespacho,
  getDespachoDetail,
  listAvailableDespachoFolios,
  listDespachos,
  listFilters,
  despachoTypeLabel,
  normalizeDespachoPayload,
  normalizeMultipuertoPayload,
  previewPlanillaSAG,
  removeFolioFromDespacho,
  statusLabel,
  updateDespacho,
} = require("../src/modules/despachosSAG/despachosSAG.service");
const { addFolioTotals, paginateDetailRows, renderDespachoPdf } = require("../src/modules/despachosSAG/despachosSAG.pdf");

const poolFrom = (result, capture = () => {}) => ({
  request() {
    return {
      input() {
        return this;
      },
      async query(statement) {
        capture(statement);
        return result;
      },
    };
  },
});

test("lista todos los folios disponibles sin limitar el resultado a 500", async () => {
  const statements = [];
  const pool = {
    request() {
      return {
        input() {
          return this;
        },
        async query(statement) {
          statements.push(statement);
          if (/FROM TEMP01/.test(statement)) return { recordset: [{ tempCod: "2017-2018" }] };
          return { recordset: [] };
        },
      };
    },
  };

  await listAvailableDespachoFolios(1, 0, 1, {}, { poolProvider: async () => pool });
  await listAvailableDespachoFolios(1, 44, 2, {
    search: "123",
    speciesCode: 7,
    destinationCode: 44,
    approvedDestinations: "OTROS",
  }, { poolProvider: async () => pool });

  const listStatements = statements.filter((statement) => /ORDER BY (s\.Sol2Folio|p\.PUS1Folio)/.test(statement));
  assert.equal(listStatements.length, 2);
  listStatements.forEach((statement) => assert.doesNotMatch(statement, /TOP\s+500/i));
  const originStatement = listStatements.find((statement) => /ORDER BY s\.Sol2Folio/.test(statement));
  const usdaStatement = listStatements.find((statement) => /ORDER BY p\.PUS1Folio/.test(statement));
  assert.match(originStatement, /s\.Sol2CajasDes\s*>\s*0/);
  assert.match(originStatement, /s\.Sol2Dispo\s*=\s*0/);
  assert.match(originStatement, /i\.SolEstado\s*=\s*1/);
  assert.doesNotMatch(originStatement, /NOT EXISTS/i);
  assert.match(usdaStatement, /p\.PUS1CajDes\s*>\s*0/);
  assert.match(usdaStatement, /p\.PUS1Dispo\s*=\s*1/);
  assert.match(usdaStatement, /p\.PUS1Espe\s*=\s*@Species/);
  assert.match(usdaStatement, /h\.PUSEstado\s*=\s*1/);
  assert.doesNotMatch(usdaStatement, /@Species\s+IS\s+NULL/i);
  assert.doesNotMatch(usdaStatement, /@Search|DestinationCode|ApprovedDestinations/i);
  assert.doesNotMatch(usdaStatement, /NOT EXISTS/i);
});

test("conserva los filtros GX y sus estados de Despachos SAG", () => {
  const filters = listFilters({
    from: "02/10/2026",
    to: "06/10/2026",
    status: "9",
    planilla: "18",
    guide: "27",
    search: "Valparaíso",
  });
  assert.deepEqual(filters, {
    from: "2026-10-02",
    to: "2026-10-06",
    status: 9,
    planilla: 18,
    guide: 27,
    search: "Valparaíso",
    page: 1,
    pageSize: 25,
  });
  assert.equal(statusLabel(0), "En Proceso");
  assert.equal(statusLabel(1), "Finalizado");
  assert.equal(statusLabel(5), "Nula");
});

test("permite rangos de fecha abiertos al limpiar desde o hasta", () => {
  assert.equal(listFilters({ from: "", to: "2026-10-06" }).from, null);
  assert.equal(listFilters({ from: "2026-10-02", to: "" }).to, null);
});

test("rechaza fechas invertidas y estados que no existen en el WorkPanel", () => {
  assert.throws(
    () => listFilters({ from: "2026-10-02", to: "2026-10-01" }),
    DespachosSAGError,
  );
  assert.throws(
    () => listFilters({ from: "2026-10-01", to: "2026-10-02", status: 3 }),
    DespachosSAGError,
  );
});

test("normaliza la cabecera de DesOrigen sin aceptar la empresa desde la pantalla", () => {
  const payload = normalizeDespachoPayload({
    EmpCod: 999,
    dorTipPlani: 2,
    dorFecha: "06/10/2026",
    dorPuertoE: 10,
    dorPuertoD: 20,
    destCod: 701,
    dorObs1: "Despacho de prueba",
    dorNumf: 999,
  });
  assert.equal(payload.dorTipPlani, 2);
  assert.equal(payload.dorFecha, "2026-10-06");
  assert.equal(payload.dorObs1, "Despacho de prueba");
  assert.equal("EmpCod" in payload, false);
  assert.equal("dorNumf" in payload, false);
  assert.equal(despachoTypeLabel(1), "Origen");
  assert.equal(despachoTypeLabel(2), "Fumigación");
  assert.equal(despachoTypeLabel(3), "Muestreo");
});

test("la planilla SAG se asigna al finalizar y puede corregirse al modificar un finalizado", async () => {
  const writes = [];
  const correlatives = [];
  let currentStatus = 1;
  let planillaInUse = false;
  const transaction = { async begin() {}, async commit() {}, async rollback() {} };
  const detailPool = {
    request: () => ({
      input() { return this; },
      async query(statement) {
        if (/FROM TEMP01/.test(statement)) return { recordset: [{ tempCod: "2017-2018" }] };
        return { recordsets: [[{ DORNum: 44, DorTipPlani: 1, DorEstado: 1, DORNumf: 18 }], [], [], []] };
      },
    }),
  };
  const requestFactory = () => ({
    params: {},
    input(name, _type, value) { this.params[name] = value; return this; },
    async query(statement) {
      if (/FROM TEMP01 WITH/.test(statement)) return { recordset: [{ tempCod: "2017-2018" }] };
      if (/FROM PUERTOS WHERE PuCod=@Embark/.test(statement)) return { recordsets: [[{ isNational: 1 }], [], [], [], [], [], []] };
      if (/SELECT TOP 1 DorEstado,DORNumf FROM DESORIGEN/.test(statement)) return { recordset: [{ DorEstado: currentStatus, DORNumf: 18 }] };
      if (/DORNumf=@Planilla AND DORNum<>@DORNum/.test(statement)) return { recordset: planillaInUse ? [{ DORNum: 45 }] : [] };
      writes.push({ statement, params: { ...this.params } });
      return { rowsAffected: [1] };
    },
  });
  const options = { poolProvider: async () => detailPool, transactionFactory: () => transaction, requestFactory, nextNumber: async ({ code }) => { correlatives.push(code); return 44; } };
  const payload = { dorTipPlani: 1, dorFecha: "2026-10-07", dorPuertoE: 1, dorObs1: "Observación", dorNumf: 999 };
  await createDespacho(1, "USER", payload, options);
  currentStatus = 0;
  await updateDespacho(1, "USER", 44, payload, options);
  currentStatus = 1;
  await updateDespacho(1, "USER", 44, payload, options);
  const insert = writes.find((call) => /INSERT INTO DESORIGEN/.test(call.statement));
  const updates = writes.filter((call) => /UPDATE DESORIGEN SET DorFecha/.test(call.statement));
  assert.match(insert.statement, /@DORNum,NULL,@DorFecha/);
  assert.doesNotMatch(updates[0].statement, /DORNumf/);
  assert.match(updates[1].statement, /DORNumf=@Planilla/);
  assert.equal("DORNumf" in insert.params, false);
  assert.equal(updates[1].params.Planilla, 999);
  assert.deepEqual(correlatives, ["DESORINT"]);
  assert.equal(writes.some((call) => /GenCor|DESPAORI/.test(call.statement)), false);
  planillaInUse = true;
  await assert.rejects(() => updateDespacho(1, "USER", 44, payload, options), (error) => error.code === "PLANILLA_SAG_IN_USE");
  await assert.rejects(() => updateDespacho(1, "USER", 44, { ...payload, dorNumf: 0 }, options), (error) => error.code === "VALIDATION_ERROR");
  currentStatus = 5;
  await assert.rejects(() => updateDespacho(1, "USER", 44, payload, options), (error) => error.code === "DESPACHO_VOID");
  currentStatus = 1;
  await assert.rejects(() => updateDespacho(1, "USER", 44, { ...payload, dorTipPlani: 2 }, options), (error) => error.code === "DESPACHO_LOCKED");
});

test("lista solo despachos SAG de la temporada y devuelve totales paginados", async () => {
  let statement = "";
  const result = await listDespachos(
    1,
    { from: "2026-10-01", to: "2026-10-06", status: 9 },
    {
      poolProvider: async () =>
        poolFrom(
          {
            recordsets: [
              [{ id: 44, status: 1, planillaNumber: 18 }],
              [{ total: 1, totalBoxes: 12, totalKilos: 60, totalFolios: 2 }],
              [{ tempCod: "2017-2018" }],
            ],
          },
          (sqlText) => {
            statement = sqlText;
          },
        ),
    },
  );
  assert.equal(result.rows[0].statusLabel, "Finalizado");
  assert.deepEqual(result.totals, { boxes: 12, kilos: 60, folios: 2 });
  assert.equal(result.tempCod, "2017-2018");
  assert.match(statement, /h\.DorTipPlani=1/);
  assert.match(statement, /ORDER BY internalNumber DESC/i);
  assert.match(statement, /h\.EmpCod=@EmpCod/);
  assert.match(statement, /@Status=9/);
});

test("incluye otros destinos aprobados en el detalle de folios del despacho", async () => {
  const statements = [];
  const pool = {
    request() {
      return {
        input() {
          return this;
        },
        async query(statement) {
          statements.push(statement);
          if (/SELECT TOP 1 RTRIM\(TempCod\) tempCod\s+FROM TEMP01/.test(statement)) return { recordset: [{ tempCod: "2017-2018" }] };
          return {
            recordsets: [
              [{ DORNum: 44, DorTipPlani: 1, DorEstado: 0 }],
              [{ folio: "0000000073", requestNumber: 12, approvedDestinations: "USA, CANADÁ" }],
              [],
              [],
            ],
          };
        },
      };
    },
  };

  const result = await getDespachoDetail(1, 44, 1, { poolProvider: async () => pool });

  assert.equal(result.folios[0].approvedDestinations, "USA, CANADÁ");
  assert.match(statements.at(-1), /RTRIM\(i\.SolDestinos\).*approvedDestinations/i);
  assert.match(statements.at(-1), /INNER JOIN SOLICITUDES1 i/i);
  assert.match(statements.at(-1), /s\.Sol2Folio=d\.dor1Folio/i);
  assert.match(statements.at(-1), /i\.SolnumI=d\.Dor1Nsol OR s\.SolNum=d\.Dor1Nsol/i);
});

test("genera el archivo DES con la secuencia histórica de ArchiDES", async () => {
  const file = await generateArchivoDes(1, 44, {
    poolProvider: async () =>
      poolFrom({
        recordsets: [
          [
            {
              DORNum: 44,
              DORNumf: 18,
              DestCod: 701,
              fileDate: "20261002",
              DorTotFol: 2,
              DorEstado: 1,
              codePl: "13",
            },
          ],
          [
            { folio: "0000000073", boxes: 12, speciesSag: "18" },
            { folio: "0000000074", boxes: 8, speciesSag: "21" },
          ],
        ],
      }),
  });
  assert.equal(file.filename, "1318.des");
  assert.equal(
    file.content.toString("utf8"),
    "13700202610022\r\n00000000731218\r\n0000000074821\r\n&&\r\n",
  );
});

test("genera el archivo MultiPuerto con la secuencia y separadores del XPZ", () => {
  const values = normalizeMultipuertoPayload({
    traCod: "3",
    traNom: "Fumigación",
    inacCod: "9",
    inacNom: "Activo",
    fecTra: "01/10/2026",
    conTra: "2%",
    duraTra: "24 h",
    ttmpCod: "7",
    sello1: "S1",
    ubi1: "2",
    sello2: "S2",
    ubi2: "4",
  });
  const file = buildMultipuertoFile({
    header: {
      plantCode: 13,
      planillaNumber: 18,
      destinationMpCode: 701,
      exporterMpCode: 4,
      agentMpCode: 5,
      patent: "ABC-123",
      guide: 27,
      shipmentDate: "2026-10-02",
      destinationPort: 70,
      container: "CONT-1",
      dispatcherName: "Despachador",
      totalFolios: 2,
    },
    data: values,
    groups: [{ speciesCode: 1, containerCode: 2, speciesMpCode: 18, containerMpCode: 21, boxes: 12, kilos: 60.5 }],
    communes: [
      { speciesCode: 1, containerCode: 2, producerCode: "P1", communeName: "Rengo" },
      { speciesCode: 1, containerCode: 2, producerCode: "P2", communeName: "Codegua" },
      { speciesCode: 1, containerCode: 2, producerCode: "P1", communeName: "Rengo" },
    ],
  });
  assert.equal(file.filename, "MP1318.txt");
  assert.equal(
    file.content.toString("utf8"),
    "13;18;701;4;5;18;ABC-123;27;02-10-2026;12;60.50;21;4;70;CONT-1;2;Rengo-Codegua;3;9;20261001;2%;24 h;Despachador;2;7;S1,2-S2,4\r\n",
  );
});

test("aplica los límites del layout XPZ en los campos MultiPuerto", () => {
  const values = normalizeMultipuertoPayload({
    traCod: "9999",
    traNom: "a".repeat(30),
    inacCod: "9999",
    inacNom: "b".repeat(50),
    fecTra: "31/12/2026",
    conTra: "c".repeat(50),
    duraTra: "d".repeat(50),
    ttmpCod: "9999",
    ttmpNom: "e".repeat(30),
    sello1: "f".repeat(30),
    ubi1: "6",
  });

  assert.equal(values.traCod, 9999);
  assert.equal(values.traNom.length, 30);
  assert.equal(values.inacCod, 9999);
  assert.equal(values.inacNom.length, 50);
  assert.equal(values.fecTra, "2026-12-31");
  assert.equal(values.conTra.length, 50);
  assert.equal(values.duraTra.length, 50);
  assert.equal(values.ttmpCod, 9999);
  assert.equal(values.ttmpNom.length, 30);
  assert.equal(values.sello1.length, 30);
  assert.equal(values.ubi1, 6);

  assert.throws(() => normalizeMultipuertoPayload({ traCod: "10000" }), /rango permitido/);
  assert.throws(() => normalizeMultipuertoPayload({ inacCod: "10000" }), /rango permitido/);
  assert.throws(() => normalizeMultipuertoPayload({ ttmpCod: "10000" }), /rango permitido/);
  assert.throws(() => normalizeMultipuertoPayload({ ubi1: "7" }), /rango permitido/);
  assert.throws(() => normalizeMultipuertoPayload({ traNom: "a".repeat(31) }), /hasta 30 caracteres/);
  assert.throws(() => normalizeMultipuertoPayload({ inacNom: "a".repeat(51) }), /hasta 50 caracteres/);
  assert.throws(() => normalizeMultipuertoPayload({ fecTra: "31/12/2026x" }), /hasta 10 caracteres/);
  assert.throws(() => normalizeMultipuertoPayload({ sello1: "a".repeat(31) }), /hasta 30 caracteres/);
});

test("mantiene la disponibilidad de ArchiMP sin filtrar DorEstado", async () => {
  let statement = "";
  await generateArchivoMultipuerto(1, 44, {
    poolProvider: async () =>
      poolFrom(
        {
          recordsets: [[{ planillaNumber: 18, plantCode: 13 }], [{}], [], []],
        },
        (sqlText) => {
          statement = sqlText;
        },
      ),
  });
  assert.match(statement, /h\.DorTipPlani=1/);
  assert.doesNotMatch(statement, /DorEstado/);
});

test("impide generar archivo DES para un despacho no finalizado", async () => {
  await assert.rejects(
    () =>
      generateArchivoDes(1, 44, {
        poolProvider: async () =>
          poolFrom({ recordsets: [[{ DorEstado: 0 }], []] }),
      }),
    (error) => error.code === "DESPACHO_NOT_FINALIZED",
  );
});

test("al agregar un folio guarda SolnumI y la descripción de la comuna, conservando SolNum para la fuente", async () => {
  const calls = [];
  const transaction = { async begin() {}, async commit() {}, async rollback() {} };
  const requestFactory = () => ({
    params: {},
    input(name, _type, value) { this.params[name] = value; return this; },
    async query(statement) {
      calls.push({ statement, params: this.params });
      if (/FROM TEMP01 WITH/.test(statement)) return { recordset: [{ tempCod: "2017-2018" }] };
      if (/SELECT TOP 1 DorEstado FROM DESORIGEN/.test(statement)) return { recordset: [{ DorEstado: 1 }] };
      if (/SELECT TOP 1 s\.SolNum,i\.SolnumI/.test(statement)) return { recordset: [{ SolNum: 5, SolnumI: 123, Sol2Espe: 1, Sol2CajasDes: 10, Sol2KilosDes: 100 }] };
      if (/SELECT TOP 1 dor1Folio FROM DESORIGEN1/.test(statement)) return { recordset: [] };
      if (/SELECT TOP 1 RTRIM\(EspeNom\)/.test(statement)) return { recordset: [{ name: "Cerezas" }] };
      if (/FROM SOLICITUDES3 d/.test(statement)) return { recordset: [{ Sol3Corr: 1, Sol3espe: 1, Sol3CajasDes: 10, Sol3KilosDes: 100, commune: "50" }] };
      return { recordset: [] };
    },
  });
  const pool = {
    request() {
      return {
        input() { return this; },
        async query(statement) {
          if (/FROM TEMP01/.test(statement)) return { recordset: [{ tempCod: "2017-2018" }] };
          return { recordsets: [[{ DORNum: 44, DorTipPlani: 1, DorEstado: 0 }], [], [], []] };
        },
      };
    },
  };
  await addFolioToDespacho(1, "USER", 44, { folio: "0120260168", requestNumber: 5 }, {
    poolProvider: async () => pool,
    transactionFactory: () => transaction,
    requestFactory,
  });
  assert.equal(calls.find((call) => /INSERT DESORIGEN1/.test(call.statement)).params.RequestNumber, 123);
  assert.equal(calls.find((call) => /INSERT DESORIGEN2/.test(call.statement)).params.Commune, "CODEGUA");
  assert.equal(calls.find((call) => /UPDATE SOLICITUDES2 SET Sol2Dispo=1/.test(call.statement)).params.SolNum, 5);
});

test("al quitar un folio resuelve el SolNum interno desde el número impreso", async () => {
  const calls = [];
  const transaction = { async begin() {}, async commit() {}, async rollback() {} };
  const requestFactory = () => ({
    params: {},
    input(name, _type, value) { this.params[name] = value; return this; },
    async query(statement) {
      calls.push({ statement, params: this.params });
      if (/FROM TEMP01 WITH/.test(statement)) return { recordset: [{ tempCod: "2017-2018" }] };
      if (/SELECT TOP 1 DorEstado FROM DESORIGEN/.test(statement)) return { recordset: [{ DorEstado: 1 }] };
      if (/SELECT TOP 1 dor1Nsol FROM DESORIGEN1/.test(statement)) return { recordset: [{ dor1Nsol: 123 }] };
      if (/SELECT s\.SolNum\s+FROM SOLICITUDES2 s WITH/.test(statement)) return { recordset: [{ SolNum: 5 }] };
      return { recordset: [] };
    },
  });
  const pool = {
    request() {
      return {
        input() { return this; },
        async query(statement) {
          if (/FROM TEMP01/.test(statement)) return { recordset: [{ tempCod: "2017-2018" }] };
          return { recordsets: [[{ DORNum: 44, DorTipPlani: 1, DorEstado: 0 }], [], [], []] };
        },
      };
    },
  };
  await removeFolioFromDespacho(1, 44, "0120260168", {}, {
    poolProvider: async () => pool,
    transactionFactory: () => transaction,
    requestFactory,
  });
  assert.equal(calls.find((call) => /SELECT s\.SolNum\s+FROM SOLICITUDES2 s WITH/.test(call.statement)).params.StoredNumber, 123);
  assert.equal(calls.find((call) => /UPDATE SOLICITUDES2 SET Sol2Dispo=0/.test(call.statement)).params.SolNum, 5);
});

test("al anular un despacho libera sus folios por SolNum aunque Dor1Nsol guarde SolnumI", async () => {
  const calls = [];
  const transaction = { async begin() {}, async commit() {}, async rollback() {} };
  const requestFactory = () => ({
    params: {},
    input(name, _type, value) { this.params[name] = value; return this; },
    async query(statement) {
      calls.push({ statement, params: this.params });
      if (/FROM TEMP01 WITH/.test(statement)) return { recordset: [{ tempCod: "2017-2018" }] };
      if (/SELECT TOP 1 DorEstado FROM DESORIGEN/.test(statement)) return { recordset: [{ DorEstado: 0 }] };
      if (/SELECT RTRIM\(dor1Folio\) folio,dor1Nsol requestNumber/.test(statement)) return { recordset: [{ folio: "0120260168", requestNumber: 123 }] };
      if (/SELECT s\.SolNum\s+FROM SOLICITUDES2 s WITH/.test(statement)) return { recordset: [{ SolNum: 5 }] };
      return { recordset: [] };
    },
  });
  const pool = {
    request() {
      return {
        input() { return this; },
        async query(statement) {
          if (/FROM TEMP01/.test(statement)) return { recordset: [{ tempCod: "2017-2018" }] };
          return { recordsets: [[{ DORNum: 44, DorTipPlani: 1, DorEstado: 5 }], [], [], []] };
        },
      };
    },
  };
  await anularDespacho(1, "USER", 44, 1, {
    poolProvider: async () => pool,
    transactionFactory: () => transaction,
    requestFactory,
  });
  assert.equal(calls.find((call) => /UPDATE SOLICITUDES2 SET Sol2Dispo=0/.test(call.statement)).params.SolNum, 5);
  assert.ok(calls.some((call) => /UPDATE DESORIGEN SET DorEstado=5/.test(call.statement)));
});

test("genera el PDF del despacho combinando cabecera y detalles", async () => {
  let statement;
  const file = await generateDespachoPdf(1, 44, {
    poolProvider: async () =>
      poolFrom({
        recordsets: [
          [{ planillaNumber: 18, internalNumber: 44, status: 1 }],
          [{ folio: "0000000073" }],
          [{ folio: "0000000073", boxes: 12, commune: "50" }],
          [{ companyName: "Empresa de prueba" }],
          [{ tempCod: "2017-2018" }],
        ],
      }, (query) => { statement = query; }),
    pdfRenderer: async (data) => {
      assert.equal(data.header.planillaNumber, 18);
      assert.equal(data.folios.length, 1);
      assert.equal(data.details[0].boxes, 12);
      assert.equal(data.details[0].commune, "CODEGUA");
      return Buffer.from("%PDF-despacho");
    },
  });
  assert.equal(file.filename, "Planilla_Despacho_18.pdf");
  assert.equal(file.content.toString(), "%PDF-despacho");
  assert.match(statement, /COALESCE\(inspection\.printedNumber,d\.Dor1Nsol\) inspectionNumber/i);
});

test("agrega totales solo para folios repetidos en el detalle del despacho", () => {
  const rows = addFolioTotals([
    { folio: "100", boxes: 8, kilos: 40 },
    { folio: "200", boxes: 4, kilos: 20 },
    { folio: "100", boxes: 10, kilos: 60 },
  ]);

  assert.equal(rows.length, 4);
  assert.equal(rows.filter((row) => row.__folioTotals).length, 1);
  assert.deepEqual(rows[3], { __totals: true, __folioTotals: true, folio: "100", boxes: 18, kilos: 100 });
});

test("aprovecha las filas disponibles y reserva espacio solo para la última página", () => {
  const rows = Array.from({ length: 57 }, (_, index) => ({ folio: String(index + 1) }));
  const pages = paginateDetailRows(rows, { normalCapacity: 30, finalCapacity: 26 });

  assert.deepEqual(pages.map((page) => page.length), [30, 27, 0]);
});

test("mantiene todas las páginas del PDF en carta vertical", async () => {
  const content = await renderDespachoPdf({
    header: { planillaNumber: 18, companyName: "Empresa de prueba", tempCod: "2017-2018" },
    folios: [],
    details: Array.from({ length: 25 }, (_, index) => ({
      folio: String(index + 1),
      speciesName: "Cerezas",
      varietyName: "Santina",
      province: "O'Higgins",
      commune: "Rengo",
      boxes: 10,
      originCsg: "88510",
      inspectionNumber: 1,
      processDate: "2026-10-01",
      producerName: "Productor",
    })),
  });
  const source = content.toString("latin1");
  assert.ok((source.match(/\/MediaBox \[0 0 612 792\]/g) || []).length >= 2);
  assert.equal((source.match(/\/MediaBox \[0 0 792 612\]/g) || []).length, 0);
});

test("finaliza un despacho en proceso cuando cumple las validaciones", async () => {
  const statements = [];
  const values = [];
  const correlatives = [];
  const transaction = {
    async begin() {},
    async commit() {
      this.committed = true;
    },
    async rollback() {
      this.rolledBack = true;
    },
  };
  const requestFactory = () => ({
    input(name, _type, value) {
      if (name === "Planilla") values.push(value);
      return this;
    },
    async query(statement) {
      statements.push(statement);
      if (/FROM TEMP01 WITH/.test(statement)) return { recordset: [{ tempCod: "2017-2018" }] };
      if (/SELECT TOP 1 DorEstado,DorFecha/.test(statement)) {
        return {
          recordsets: [
            [{ DorEstado: 0, DorFecha: "2026-10-07", DorPuertoE: 1, DorPuertoD: 2, DestCod: 3, DorObs1: "Observación" }],
            [{ folioCount: 1 }],
          ],
        };
      }
      return { rowsAffected: [1] };
    },
  });
  const result = await finalizarDespacho(1, 44, 1, {
    poolProvider: async () => ({}),
    transactionFactory: () => transaction,
    requestFactory,
    expectedPlanillaNumber: 27,
    nextNumber: async (options) => { correlatives.push(options); return 27; },
  });
  assert.deepEqual(result, { dorNum: 44, planillaNumber: 27, status: 1, statusLabel: "Finalizado" });
  assert.equal(transaction.committed, true);
  assert.deepEqual(values, [27]);
  assert.deepEqual(correlatives, [{ transaction, empCod: 1, code: "DESPAORI", digits: 10 }]);
  assert.ok(statements.some((statement) => /UPDATE DESORIGEN SET DorEstado=1,DORNumf=@Planilla/.test(statement)));
});

test("consulta el mismo folio SAG al abrir repetidamente sin incrementar GenCor", async () => {
  const calls = [];
  const pool = {
    request: () => ({
      params: {},
      input(name, _type, value) { this.params[name] = value; return this; },
      async query(statement) {
        calls.push({ statement, params: { ...this.params } });
        if (/FROM TEMP01/.test(statement)) return { recordset: [{ tempCod: "2017-2018" }] };
        return { recordsets: [[{ DorEstado: 0 }], [{ planillaNumber: 27 }]] };
      },
    }),
  };
  const options = { poolProvider: async () => pool };
  assert.deepEqual(await previewPlanillaSAG(1, 44, options), { dorNum: 44, planillaNumber: 27 });
  assert.deepEqual(await previewPlanillaSAG(1, 44, options), { dorNum: 44, planillaNumber: 27 });
  assert.ok(calls.some((call) => /SELECT COALESCE\(\(SELECT GenCor10 FROM GenCor/.test(call.statement)));
  assert.equal(calls.some((call) => /UPDATE|INSERT INTO GenCor/.test(call.statement)), false);
  assert.ok(calls.some((call) => call.params.EmpCod === 1 && call.params.DORNum === 44));
});

test("no finaliza si el folio SAG consultado cambió antes de confirmar", async () => {
  let updated = false;
  const transaction = { async begin() {}, async commit() { this.committed = true; }, async rollback() { this.rolledBack = true; } };
  const requestFactory = () => ({
    input() { return this; },
    async query(statement) {
      if (/FROM TEMP01 WITH/.test(statement)) return { recordset: [{ tempCod: "2017-2018" }] };
      if (/SELECT TOP 1 DorEstado,DorFecha/.test(statement)) return { recordsets: [[{ DorEstado: 0, DorFecha: "2026-10-07", DorPuertoE: 1, DorPuertoD: 2, DestCod: 3, DorObs1: "Observación" }], [{ folioCount: 1 }]] };
      if (/UPDATE DESORIGEN SET DorEstado=1/.test(statement)) updated = true;
      return { rowsAffected: [1] };
    },
  });
  await assert.rejects(
    () => finalizarDespacho(1, 44, 1, { poolProvider: async () => ({}), transactionFactory: () => transaction, requestFactory, expectedPlanillaNumber: 27, nextNumber: async () => 28 }),
    (error) => error.code === "PLANILLA_SAG_CHANGED" && error.status === 409,
  );
  assert.equal(updated, false);
  assert.equal(transaction.committed, undefined);
  assert.equal(transaction.rolledBack, true);
});

test("no incrementa el folio SAG al intentar finalizar sin folios", async () => {
  let allocated = false;
  const transaction = {
    async begin() {},
    async commit() {
      this.committed = true;
    },
    async rollback() {
      this.rolledBack = true;
    },
  };
  const requestFactory = () => ({
    input() {
      return this;
    },
    async query(statement) {
      if (/FROM TEMP01 WITH/.test(statement)) return { recordset: [{ tempCod: "2017-2018" }] };
      if (/SELECT TOP 1 DorEstado,DorFecha/.test(statement)) {
        return {
          recordsets: [
            [{ DorEstado: 0, DorFecha: "2026-10-07", DorPuertoE: 1, DorPuertoD: 2, DestCod: 3, DorObs1: "Observación" }],
            [{ folioCount: 0 }],
          ],
        };
      }
      return { rowsAffected: [1] };
    },
  });
  await assert.rejects(
    () => finalizarDespacho(1, 44, 1, { poolProvider: async () => ({}), transactionFactory: () => transaction, requestFactory, expectedPlanillaNumber: 27, nextNumber: async () => { allocated = true; return 27; } }),
    (error) => error.code === "DESPACHO_WITHOUT_FOLIOS" && error.status === 409,
  );
  assert.equal(transaction.committed, undefined);
  assert.equal(transaction.rolledBack, true);
  assert.equal(allocated, false);
});
