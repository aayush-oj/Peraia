const router=require('express').Router();
const {requireAuth}=require('../middleware/auth');
const {registry}=require('../agent/tools');
const {runToolRequest}=require('../agent/controller');
router.use(requireAuth);
router.get('/tools',(req,res)=>res.json({tools:Object.entries(registry()).map(([name,policy])=>({name,...policy}))}));
router.post('/tools/:name',async(req,res)=>{const out=await runToolRequest({userId:Number(req.auth.sub),conversationId:req.body?.conversationId,request:{name:req.params.name,arguments:req.body?.arguments||{}},risk:req.body?.risk||'low',consent:Boolean(req.body?.consent)});res.json(out)});
module.exports=router;
