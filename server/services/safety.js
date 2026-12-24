const { classifyInput, validateOutput, safeFallback } = require('../safety/engine');
const { getDb } = require('./db');
async function logSafety({userId,conversationId,messageId,stage,result,policy,payload={}}){try{await getDb().run(`INSERT INTO safety_events(user_id,conversation_id,message_id,stage,result,policy,payload_json,created_at) VALUES(?,?,?,?,?,?,?,?)`,userId||null,conversationId||null,messageId||null,stage,result,policy||null,JSON.stringify(payload).slice(0,4000),new Date().toISOString())}catch{}}
async function assessInput(args){const result=classifyInput(args.text);await logSafety({userId:args.userId,conversationId:args.conversationId,stage:'input',result:result.level,policy:result.category,payload:{confidence:result.confidence}});return result}
async function assessOutput(args){const result=validateOutput(args.text,args.risk);await logSafety({userId:args.userId,conversationId:args.conversationId,stage:'output',result:result.safe?'allowed':'blocked',policy:result.reason,payload:{risk:args.risk}});return result}
module.exports={assessInput,assessOutput,safeFallback};
