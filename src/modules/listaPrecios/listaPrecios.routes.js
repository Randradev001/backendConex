const router = require('express').Router();
const multer = require('multer');
const authContext = require('../../middleware/authContext');
const { requirePermission } = require('../../middleware/securityAuthorization');
const service = require('./listaPrecios.service');
const consigneePrices = require('./preciosConsignatarios.service');
const excel = require('./preciosConsignatarios.excel');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 1, fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, done) => done(/\.xlsx$/i.test(file.originalname) ? null : consigneePrices.fail('Seleccione una planilla .xlsx.'), true)
}).single('file');

const run = (handler) => async (req, res, next) => {
  try {
    return await handler(req, res);
  } catch (error) {
    if (error instanceof service.ListaPreciosError) {
      return res.status(error.status).json({ code: error.code, message: error.message, rows: error.rows });
    }
    return next(error);
  }
};

router.use(authContext);
const requireProgram = requirePermission(service.permission);
router.get('/consignatarios', requireProgram, run(async (req, res) => res.json(await consigneePrices.listConsignees(req.context.empCod, req.query))));
router.get('/consignatarios/catalogos', requireProgram, run(async (req, res) => res.json(await consigneePrices.getCatalogs(req.context.empCod))));
router.get('/consignatarios/masivo', requireProgram, run(async (req, res) => res.json(await consigneePrices.massScope(req.context.empCod, req.query))));
router.post('/consignatarios/masivo', requireProgram, run(async (req, res) =>
  res.json(await consigneePrices.applyMassPrice(req.context.empCod, req.context.login, req.body))));
router.get('/consignatarios/formato', requireProgram, run(async (req, res) => {
  const workbook = await excel.template(req.context.empCod);
  res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.attachment('formato-precios-consignatarios.xlsx').send(Buffer.from(workbook));
}));
router.post('/consignatarios/precios', requireProgram, run(async (req, res) =>
  res.json(await consigneePrices.savePrices(req.context.empCod, req.context.login, req.body?.rows))));
router.post('/consignatarios/importar', requireProgram, (req, res, next) => {
  upload(req, res, (error) => {
    if (error instanceof multer.MulterError) {
      return res.status(error.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ message: 'Suba una sola planilla .xlsx de hasta 2 MB.' });
    }
    if (error instanceof service.ListaPreciosError) return res.status(error.status).json({ message: error.message });
    return next(error);
  });
}, run(async (req, res) => {
  if (!req.file) throw consigneePrices.fail('Seleccione la planilla de precios.');
  const rows = await excel.readWorkbook(req.file.buffer);
  return res.json(await consigneePrices.savePrices(req.context.empCod, req.context.login, rows));
}));
router.get('/consignatarios/:code', requireProgram, run(async (req, res) =>
  res.json(await consigneePrices.listPresentations(req.context.empCod, req.params.code, req.query))));
router.get('/', requirePermission(service.permission), run(async (req, res) => res.json(await service.listListaPrecios(req.context.empCod, req.query))));
router.get('/catalogs', requirePermission(service.permission), run(async (req, res) => res.json(await service.getListaPreciosCatalogs(req.context.empCod))));
router.post('/', requirePermission({ ...service.permission, accion: service.ACTIONS.create }), run(async (req, res) => res.status(201).json(await service.createListaPrecio(req.context.empCod, req.context.login, req.body))));
router.put('/', requirePermission({ ...service.permission, accion: service.ACTIONS.update }), run(async (req, res) => res.json(await service.updateListaPrecio(req.context.empCod, req.context.login, req.body))));
router.patch('/anular', requirePermission({ ...service.permission, accion: service.ACTIONS.annul }), run(async (req, res) => res.json(await service.annulListaPrecio(req.context.empCod, req.context.login, req.body))));

module.exports = router;
