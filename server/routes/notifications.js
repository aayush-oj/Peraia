const router=require('express').Router();
const {requireAuth}=require('../middleware/auth');
const {getDb}=require('../services/db');
router.use(requireAuth);
router.put('/device',async(req,res)=>{const token=String(req.body?.expoPushToken||'').trim();if(!/^ExponentPushToken\[.+\]$/.test(token)&&!/^ExpoPushToken\[.+\]$/.test(token))return res.status(400).json({error:'Invalid Expo push token.'});const db=getDb(),userId=Number(req.auth.sub),now=new Date().toISOString();await db.run(`INSERT INTO device_tokens(user_id,expo_push_token,enabled,platform,created_at,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(expo_push_token) DO UPDATE SET user_id=excluded.user_id,enabled=1,platform=excluded.platform,updated_at=excluded.updated_at`,userId,token,1,String(req.body?.platform||''),now,now);res.json({ok:true})});
router.delete('/device',async(req,res)=>{await getDb().run('DELETE FROM device_tokens WHERE user_id=? AND expo_push_token=?',Number(req.auth.sub),String(req.body?.expoPushToken||''));res.json({ok:true})});
router.get('/pending',async(req,res)=>{const rows=await getDb().all(`SELECT id,job_type,payload_json,scheduled_for,status FROM notification_jobs WHERE user_id=? AND status='scheduled' ORDER BY scheduled_for ASC LIMIT 20`,Number(req.auth.sub));res.json({jobs:rows})});
module.exports=router;
