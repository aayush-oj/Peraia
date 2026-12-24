const router=require('express').Router();
const {requireAuth}=require('../middleware/auth');
const {getRelationship}=require('../repositories/relationship');
router.use(requireAuth);
router.get('/',async(req,res)=>res.json({relationship:await getRelationship(Number(req.auth.sub))}));
module.exports=router;
