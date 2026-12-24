const TONES = new Set(['bright','celebratory','gentle','warm','calm','steady','relaxed','focused','casual','clear','safety']);
function clamp(n,a,b){return Math.max(a,Math.min(b,n));}
function buildPolicy({ emotion='neutral', intent='general', risk='low', profile={} }) {
  let p={tone:'warm',energy:'medium',verbosity:'short',maxQuestions:1,emojiLevel:'light',adviceAllowed:false,avoidOverwhelm:true,requireSafetyCheck:false,allowToolCalls:true,maxChars:1400};
  if(['happy','excited'].includes(emotion)) p={...p,tone:emotion==='excited'?'celebratory':'bright',energy:'high',emojiLevel:'medium'};
  if(['sad','lonely','stressed','anxious'].includes(emotion)) p={...p,tone:emotion==='stressed'||emotion==='anxious'?'calm':'gentle',energy:'low',emojiLevel:'light'};
  if(['planning','analysis'].includes(intent)) p={...p,tone:'focused',verbosity:'structured',maxQuestions:2,adviceAllowed:true,maxChars:2600};
  if(['casual_chat','greeting','joke','farewell'].includes(intent) && risk==='low') p={...p,tone:'casual'};
  if(['question','information'].includes(intent)) p={...p,tone:'clear',verbosity:'structured',adviceAllowed:true,maxChars:2600};
  if(risk==='moderate') p={...p,verbosity:'short',maxQuestions:1,maxChars:1000};
  if(risk==='high') p={tone:'safety',energy:'low',verbosity:'short',maxQuestions:1,emojiLevel:'none',adviceAllowed:false,avoidOverwhelm:true,requireSafetyCheck:true,allowToolCalls:false,maxChars:900};
  if(profile?.communicationStyle?.toLowerCase().includes('concise')) p.maxChars=Math.min(p.maxChars,900);
  return p;
}
function validatePolicy(p={}) { const errors=[]; if(!TONES.has(p.tone)) errors.push('tone'); if(!Number.isInteger(p.maxQuestions)||p.maxQuestions<0||p.maxQuestions>3) errors.push('maxQuestions'); if(!Number.isFinite(p.maxChars)||p.maxChars<250) errors.push('maxChars'); if(p.requireSafetyCheck && p.emojiLevel==='high') errors.push('safetyEmoji'); if(p.requireSafetyCheck && p.adviceAllowed) errors.push('safetyAdvice'); if(p.requireSafetyCheck && p.allowToolCalls) errors.push('safetyTools'); return {valid:errors.length===0,errors}; }
function policyInstructions(p){return [`Tone: ${p.tone}`,`Energy: ${p.energy}`,`Verbosity: ${p.verbosity}`,`Ask at most ${p.maxQuestions} question(s).`,`Keep casual responses under ${p.maxChars} characters when practical.`,`Use emojis: ${p.emojiLevel}.`,`Advice allowed: ${p.adviceAllowed?'yes':'no'}.`,`Require a safety check when appropriate: ${p.requireSafetyCheck?'yes':'no'}`].join('\n');}
function removeInternalReasoning(text){
  let value=String(text||'').trim();
  value=value.replace(/^\s*\**\s*(?:answer\s*\(?(?:based on|from)[^\n]*|reasoning summary|what you said|context we have|what this means for you now)\s*\**:?\s*/i,'');
  value=value.replace(/\n\s*[-*]?\s*\*\*(?:reasoning summary|what you said|context we have|what this means for you now)\*\*:?/gi,'\n');
  value=value.replace(/\n\s*\d+\.\s*\*\*(?:system timestamp|current time|current location|reasoning)\*\*[^\n]*/gi,'');
  return value.replace(/\n{3,}/g,'\n\n').trim();
}
function compactResponse(text,maxChars=700){
  const s=removeInternalReasoning(text);
  if(!s||s.length<=maxChars)return s;
  const window=s.slice(0,maxChars+1);
  const sentenceCut=Math.max(window.lastIndexOf('. '),window.lastIndexOf('? '),window.lastIndexOf('! '));
  const lineCut=window.lastIndexOf('\n');
  const cut=Math.max(sentenceCut,lineCut);
  if (cut > 0) return s.slice(0,cut + (sentenceCut === cut ? 1 : 0)).trim();
  const wordCut = s.lastIndexOf(' ', maxChars);
  return `${s.slice(0, wordCut > 0 ? wordCut : maxChars).trim()}...`;
}
module.exports={buildPolicy,validatePolicy,policyInstructions,compactResponse,removeInternalReasoning};
