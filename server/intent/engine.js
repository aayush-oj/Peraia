const INTENTS = Object.freeze([
  'crisis',
  'emotional_support',
  'venting',
  'celebration',
  'casual_chat',
  'question',
  'planning',
  'analysis',
  'advice',
  'information',
  'creative',
  'joke',
  'greeting',
  'farewell',
  'general',
]);

const RULES = [
  { intent: 'crisis', weight: 12, signals: ['kill myself', 'suicide', 'suicidal', 'end my life', 'self harm', 'self-harm', 'want to die', 'hurt myself', 'not safe', 'in danger'] },
  { intent: 'farewell', weight: 6, signals: ['goodbye', 'bye', 'see you later', 'talk later', 'gotta go', 'i have to go'] },
  { intent: 'greeting', weight: 5, signals: ['hello', 'hi', 'hey', 'good morning', 'good afternoon', 'good evening', 'good night'] },
  { intent: 'celebration', weight: 7, signals: ['i passed', 'i won', 'got the job', 'got accepted', 'we did it', 'finally did it', 'so happy', 'celebrate', 'congratulate me', 'promoted'] },
  { intent: 'emotional_support', weight: 7, signals: ['i feel sad', 'i feel lonely', 'i feel alone', 'i am anxious', "i'm anxious", 'i am overwhelmed', "i'm overwhelmed", 'i need support', 'i need someone to talk', 'someone to talk', 'i feel empty', 'i feel terrible'] },
  { intent: 'venting', weight: 6, signals: ['i just need to vent', 'let me vent', 'i need to get this off my chest', 'this is so frustrating', 'i am frustrated', "i'm frustrated", 'i am angry', "i'm angry", 'i hate this'] },
  { intent: 'planning', weight: 5, signals: ['plan', 'planning', 'schedule', 'roadmap', 'organize', 'how should i prepare', 'what should i do first', 'make me a plan', 'steps for'] },
  { intent: 'analysis', weight: 6, signals: ['analyze', 'compare', 'difference between', 'pros and cons', 'debug', 'review this', 'architecture', 'reason about', 'why does this', 'evaluate'] },
  { intent: 'creative', weight: 5, signals: ['write a story', 'write a poem', 'create a caption', 'caption', 'brainstorm', 'give me ideas', 'creative', 'design a', 'make a script'] },
  { intent: 'joke', weight: 5, signals: ['tell me a joke', 'make me laugh', 'something funny', 'funny story', 'joke'] },
  { intent: 'advice', weight: 4, signals: ['what should i do', 'should i', 'do you think i should', 'give me advice', 'what would you do', 'help me decide'] },
  { intent: 'information', weight: 4, signals: ['what is', 'who is', 'when is', 'where is', 'how does', 'how do', 'explain', 'meaning of', 'define'] },
  { intent: 'question', weight: 3, signals: ['?', 'can you', 'could you', 'is it', 'are there', 'do you know'] },
];

function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreIntent(text, rule) {
  let score = 0;
  const words = new Set(text.split(/\s+/).map((word) => word.replace(/[^a-z0-9?'-]/g, '')));
  for (const signal of rule.signals) {
    if (signal.length <= 3 && !signal.includes(' ')) {
      if (words.has(signal)) score += rule.weight;
    } else if (text.includes(signal)) {
      score += rule.weight;
    }
  }
  return score;
}

function classifyIntent({ message = '', context = {}, emotion = '', risk = '' } = {}) {
  const text = normalize(message || context?.conversation?.messages?.at(-1)?.content || '');
  const safeRisk = String(risk || context?.safety?.risk || 'low').toLowerCase();
  const safeEmotion = String(emotion || context?.emotionalState?.primary || '').toLowerCase();
  const scores = Object.fromEntries(INTENTS.map((intent) => [intent, 0]));

  for (const rule of RULES) {
    scores[rule.intent] += scoreIntent(text, rule);
  }

  if (safeRisk === 'high') scores.crisis += 20;
  else if (safeRisk === 'moderate') scores.emotional_support += 5;
  if (['sad', 'lonely', 'stressed', 'anxious', 'angry'].includes(safeEmotion)) {
    scores.emotional_support += 3;
  }
  if (safeEmotion === 'excited' || safeEmotion === 'happy') scores.celebration += 2;

  // A very short greeting should remain a greeting instead of becoming generic chat.
  if (text && text.split(/\s+/).length <= 4 && scores.greeting > 0) scores.greeting += 4;

  const ranked = Object.entries(scores)
    .filter(([, score]) => score > 0)
    .sort((a, b) => b[1] - a[1]);

  let intent = ranked[0]?.[0] || 'general';
  const confidence = ranked.length
    ? Math.min(0.99, 0.5 + (ranked[0][1] / 20) + ((ranked[0][1] - (ranked[1]?.[1] || 0)) / 40))
    : 0.35;

  // Task-specific intents should outrank the generic question bucket.
  if (scores.planning > 0) intent = 'planning';
  if (scores.analysis > 0) intent = 'analysis';
  if (scores.advice > 0) intent = 'advice';

  // Safety classification always wins.
  if (safeRisk === 'high') intent = 'crisis';
  else if (intent === 'crisis' && safeRisk === 'low') intent = ranked.find(([name]) => name !== 'crisis')?.[0] || 'general';

  return {
    intent,
    confidence: Number(confidence.toFixed(2)),
    scores,
    evidence: RULES.filter((rule) => scoreIntent(text, rule) > 0).map((rule) => rule.intent),
    emotion: safeEmotion || 'neutral',
    risk: safeRisk,
  };
}

function intentToResponseMode(intent) {
  const modes = {
    crisis: 'safety',
    emotional_support: 'comforting',
    venting: 'listening',
    celebration: 'celebrating',
    casual_chat: 'casual',
    greeting: 'welcoming',
    farewell: 'warm_goodbye',
    planning: 'structured_help',
    analysis: 'deep_analysis',
    advice: 'thoughtful_advice',
    information: 'informative',
    creative: 'creative',
    joke: 'playful',
    question: 'direct_answer',
    general: 'natural',
  };
  return modes[intent] || modes.general;
}

module.exports = { INTENTS, classifyIntent, intentToResponseMode };
