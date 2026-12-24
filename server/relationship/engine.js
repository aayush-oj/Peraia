function inferRelationshipSignals({ intent, emotion, message = '', responsePolicy = {} }) {
  const text = String(message).toLowerCase();
  const familiarity = text.length > 0 ? 1 : 0;
  const humorLevel = /\b(lol|haha|😂|😄|joke|funny)\b/i.test(message) ? 0.8 : 0.35;
  const warmth = ['sad','lonely','stressed','anxious','emotional_support','venting'].includes(emotion) || ['emotional_support','venting'].includes(intent) ? 0.95 : 0.82;
  const questionTolerance = responsePolicy.maxQuestions <= 1 ? 0.58 : 0.7;
  const verbosity = responsePolicy.verbosity === 'short' ? 0.35 : responsePolicy.verbosity === 'structured' ? 0.65 : 0.5;
  const preferredTone = responsePolicy.tone || (emotion === 'happy' ? 'bright' : 'warm');
  const supportStyle = ['sad','lonely','stressed','anxious'].includes(emotion) ? 'gentle' : 'balanced';
  return { familiarity, humorLevel, warmth, questionTolerance, verbosity, preferredTone, supportStyle };
}

async function learnRelationship(userId, args) {
  const { updateRelationship } = require('../repositories/relationship');
  return updateRelationship(userId, inferRelationshipSignals(args));
}

module.exports = { inferRelationshipSignals, learnRelationship };
