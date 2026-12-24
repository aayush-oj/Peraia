const { getDb } = require('../services/db');

function clamp(v, min = 0, max = 1) { return Math.max(min, Math.min(max, Number(v) || 0)); }

async function getRelationship(userId) {
  const db = getDb();
  await db.run(`INSERT INTO relationship_state(user_id,updated_at) VALUES(?,?) ON CONFLICT(user_id) DO NOTHING`, userId, new Date().toISOString());
  return db.get('SELECT * FROM relationship_state WHERE user_id=?', userId);
}

async function updateRelationship(userId, signals = {}) {
  const current = await getRelationship(userId);
  const weight = 0.15;
  const next = {
    familiarity: current.familiarity * 0.85 + clamp(signals.familiarity ?? current.familiarity) * weight,
    humor_level: current.humor_level * 0.85 + clamp(signals.humorLevel ?? current.humor_level) * weight,
    warmth: current.warmth * 0.85 + clamp(signals.warmth ?? current.warmth) * weight,
    question_tolerance: current.question_tolerance * 0.85 + clamp(signals.questionTolerance ?? current.question_tolerance) * weight,
    verbosity_preference: current.verbosity_preference * 0.85 + clamp(signals.verbosity ?? current.verbosity_preference) * weight,
    preferred_tone: signals.preferredTone || current.preferred_tone,
    support_style: signals.supportStyle || current.support_style,
    interaction_count: Number(current.interaction_count || 0) + 1,
  };
  const now = new Date().toISOString();
  await getDb().run(`UPDATE relationship_state SET familiarity=?,humor_level=?,warmth=?,preferred_tone=?,support_style=?,question_tolerance=?,verbosity_preference=?,interaction_count=?,last_interaction_at=?,updated_at=? WHERE user_id=?`,
    next.familiarity, next.humor_level, next.warmth, next.preferred_tone, next.support_style, next.question_tolerance, next.verbosity_preference, next.interaction_count, now, now, userId);
  return getRelationship(userId);
}

module.exports = { getRelationship, updateRelationship, clamp };
