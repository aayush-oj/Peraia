const router=require('express').Router();
const {requireAuth}=require('../middleware/auth');
const {exportUserData}=require('../repositories/settings');
const {deleteUserData}=require('../repositories/settings');
router.use(requireAuth);
router.get('/export',async(req,res)=>{res.setHeader('Content-Disposition','attachment; filename="praya-data.json"');res.json(await exportUserData(Number(req.auth.sub)))});
router.delete('/account',async(req,res)=>{await deleteUserData(Number(req.auth.sub));res.json({deleted:true})});
module.exports=router;
