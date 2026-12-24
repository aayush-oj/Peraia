const { getDb } = require('../services/db');
const { parseJson } = require('../lib/json');
const { analyzeEmotion, mergeEmotionHistory } = require('../emotion/engine');

async function upsertEmotion(userId, analysisOrEmotion) {
  const now = new Date().toISOString();
  const current = await getDb().get(
    'SELECT primary_emotion,intensity,confidence,energy,dimensions_json,history_json FROM emotional_states WHERE user_id=?',
    userId,
  );
  const previous = current
    ? {
        primary: current.primary_emotion,
        intensity: current.intensity,
        confidence: current.confidence,
        energy: current.energy,
        dimensions: parseJson(current.dimensions_json, {}),
      }
    : null;

  const analysis = typeof analysisOrEmotion === 'string'
    ? analyzeEmotion({ text: analysisOrEmotion })
    : analysisOrEmotion;
  const smoothed = mergeEmotionHistory(previous, analysis);
  const history = parseJson(current?.history_json, []);
  history.push({
    emotion: smoothed.primary,
    secondary: smoothed.secondary,
    intensity: smoothed.intensity,
    confidence: smoothed.confidence,
    energy: smoothed.energy,
    dimensions: smoothed.dimensions,
    at: now,
  });

  await getDb().run(
    `INSERT INTO emotional_states(user_id,primary_emotion,intensity,confidence,energy,dimensions_json,history_json,updated_at)
     VALUES(?,?,?,?,?,?,?,?)
     ON CONFLICT(user_id) DO UPDATE SET
       primary_emotion=excluded.primary_emotion,
       intensity=excluded.intensity,
       confidence=excluded.confidence,
       energy=excluded.energy,
       dimensions_json=excluded.dimensions_json,
       history_json=excluded.history_json,
       updated_at=excluded.updated_at`,
    userId,
    smoothed.primary,
    smoothed.intensity,
    smoothed.confidence,
    smoothed.energy,
    JSON.stringify(smoothed.dimensions),
    JSON.stringify(history.slice(-40)),
    now,
  );

  return smoothed;
}

async function getEmotion(userId) {
  const row = await getDb().get(
    'SELECT primary_emotion,intensity,confidence,energy,dimensions_json,history_json,updated_at FROM emotional_states WHERE user_id=?',
    userId,
  );
  return {
    current: row?.primary_emotion || 'neutral',
    primary: row?.primary_emotion || 'neutral',
    intensity: Number(row?.intensity || 0),
    confidence: Number(row?.confidence || 0),
    energy: row?.energy || 'neutral',
    dimensions: parseJson(row?.dimensions_json, {}),
    history: parseJson(row?.history_json, []),
    updatedAt: row?.updated_at || null,
  };
}

module.exports = { upsertEmotion, getEmotion };
