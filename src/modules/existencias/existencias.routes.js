const router = require('express').Router();
const authContext = require('../../middleware/authContext');
const { requirePermission, requireAnyPermission } = require('../../middleware/securityAuthorization');
const service = require('./existencias.service');
const report = require('./existencias.report');

const run = (handler) => (req,res,next) => Promise.resolve(handler(req,res,next)).catch(next);
const handlers = { processed: service.listProcessed, inspected: service.listInspected, pallets: service.listPallets };
router.use(authContext);
router.get('/catalogs', requireAnyPermission(Object.values(service.permissions)), run(async(req,res)=>res.json(await service.getCatalogs(req.context.empCod))));
for (const [kind,handler] of Object.entries(handlers)) {
  const permission=requirePermission(service.permissions[kind]);
  router.get(`/${kind}`,permission,run(async(req,res)=>res.json(await handler(req.context.empCod,req.query))));
  router.get(`/${kind}/export.xlsx`,permission,run(async(req,res)=>{const result=await handler(req.context.empCod,req.query,{all:true});const buffer=await report.excel(kind,result,service.parseFilters(req.query,{all:true}));res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');res.setHeader('Content-Disposition',`attachment; filename="${kind}.xlsx"`);res.send(buffer);}));
  router.get(`/${kind}/export.pdf`,permission,run(async(req,res)=>{const result=await handler(req.context.empCod,req.query,{all:true});const buffer=await report.pdf(kind,result,service.parseFilters(req.query,{all:true}));res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition',`inline; filename="${kind}.pdf"`);res.send(buffer);}));
}
module.exports=router;
