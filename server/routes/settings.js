const router=require('express').Router();
const {requireAuth}=require('../middleware/auth');
const {getSettings,updateSettings}=require('../repositories/settings');
router.use(requireAuth);
router.get('/',async(req,res)=>res.json({settings:await getSettings(Number(req.auth.sub))}));
router.put('/',async(req,res)=>res.json({settings:await updateSettings(Number(req.auth.sub),req.body||{})}));
module.exports=router;
