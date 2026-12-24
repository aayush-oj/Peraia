const EMOTIONS = Object.freeze([
  'neutral',
  'sad',
  'lonely',
  'stressed',
  'anxious',
  'angry',
  'happy',
  'excited',
  'calm',
  'supportive',
]);

const DIMENSIONS = Object.freeze([
  'sadness',
  'loneliness',
  'stress',
  'anxiety',
  'anger',
  'happiness',
  'excitement',
  'calmness',
]);

const LEXICON = Object.freeze({
  sadness: {
    weight: 1,
    words: ['sad', 'unhappy', 'depressed', 'down', 'terrible', 'awful', 'broken', 'hurt', 'crying', 'cried', 'upset', 'empty', 'heartbroken', 'miserable', 'tears', 'hopeless'],
  },
  loneliness: {
    weight: 1.1,
    words: ['lonely', 'alone', 'nobody', 'no one', 'isolated', 'ignored', 'left out', 'by myself', 'friendless', 'unwanted'],
  },
  stress: {
    weight: 1,
    words: ['stress', 'stressed', 'overwhelmed', 'deadline', 'exhausted', 'burned out', 'burnt out', 'pressure', 'swamped', 'too much', 'cannot cope', "can't cope"],
  },
  anxiety: {
    weight: 1,
    words: ['anxious', 'anxiety', 'worried', 'worry', 'nervous', 'panic', 'panicking', 'scared', 'afraid', 'uneasy', 'restless', 'what if'],
  },
  anger: {
    weight: 1,
    words: ['angry', 'mad', 'furious', 'annoyed', 'frustrated', 'frustrating', 'rage', 'hated', 'hate', 'pissed', 'irritated'],
  },
  happiness: {
    weight: 0.95,
    words: ['happy', 'great', 'wonderful', 'glad', 'good day', 'feeling good', 'love this', 'lovely', 'content', 'grateful', 'thankful'],
  },
  excitement: {
    weight: 1.05,
    words: ['excited', 'amazing', 'awesome', 'won', 'yay', 'celebrate', 'proud', 'finally', 'lets go', "let's go", 'thrilled', 'hyped'],
  },
  calmness: {
    weight: 0.9,
    words: ['calm', 'peaceful', 'relaxed', 'relaxing', 'okay', 'fine', 'safe', 'settled', 'comfortable', 'at ease'],
  },
});

const EMOTION_TO_DIMENSION = Object.freeze({
  sad: 'sadness',
  lonely: 'loneliness',
  stressed: 'stress',
  anxious: 'anxiety',
  angry: 'anger',
  happy: 'happiness',
  excited: 'excitement',
  calm: 'calmness',
});

const POSITIVE_EMOTIONS = new Set(['happy', 'excited', 'calm']);
const LOW_ENERGY_EMOTIONS = new Set(['sad', 'lonely', 'stressed', 'anxious']);

function normalizeText(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function clamp(value, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

function countOccurrences(text, phrase) {
  if (!phrase || !text) return 0;
  let count = 0;
  let index = 0;
  while ((index = text.indexOf(phrase, index)) !== -1) {
    count += 1;
    index += phrase.length;
  }
  return count;
}

function scoreDimensions(text) {
  const scores = Object.fromEntries(DIMENSIONS.map((dimension) => [dimension, 0]));
  const evidence = Object.fromEntries(DIMENSIONS.map((dimension) => [dimension, []]));

  for (const dimension of DIMENSIONS) {
    const definition = LEXICON[dimension];
    if (!definition) continue;
    for (const phrase of definition.words) {
      const occurrences = countOccurrences(text, phrase);
      if (occurrences > 0) {
        scores[dimension] += occurrences * definition.weight;
        evidence[dimension].push(phrase);
      }
    }
  }

  const exclamations = (text.match(/!/g) || []).length;
  const questionMarks = (text.match(/\?/g) || []).length;
  const emojiSignals = (text.match(/[😀-🙏🫶❤️💛💔😔😢😭😡😠😮‍💨😰😱🥳🎉✨😂🤣]/gu) || []).length;

  if (exclamations >= 2) scores.excitement += 0.8;
  if (questionMarks >= 2) scores.anxiety += 0.15;
  if (emojiSignals >= 2) scores.happiness += 0.2;
  if (/\b(lol|haha|hahaha|lmao)\b/i.test(text)) scores.happiness += 0.35;
  if (/\b(ugh|sigh|ffs)\b/i.test(text)) scores.stress += 0.3;

  return { scores, evidence };
}

function normalizeScores(scores) {
  const normalized = {};
  for (const dimension of DIMENSIONS) {
    normalized[dimension] = Number(clamp(scores[dimension] / 3.5).toFixed(2));
  }
  return normalized;
}

function rankDimensions(dimensions) {
  return Object.entries(dimensions)
    .sort((a, b) => b[1] - a[1])
    .filter(([, value]) => value > 0)
    .map(([dimension, value]) => ({ dimension, score: value }));
}

function primaryFromDimensions(dimensions) {
  const ranked = rankDimensions(dimensions);
  if (!ranked.length || ranked[0].score < 0.12) return 'neutral';

  const top = ranked[0].dimension;
  const second = ranked[1];
  if (second && second.score >= 0.58 * ranked[0].score && Math.abs(ranked[0].score - second.score) < 0.18) {
    if ((top === 'sadness' && second.dimension === 'loneliness') || (top === 'loneliness' && second.dimension === 'sadness')) return 'lonely';
    if ((top === 'stress' && second.dimension === 'anxiety') || (top === 'anxiety' && second.dimension === 'stress')) return 'anxious';
    if ((top === 'happiness' && second.dimension === 'excitement') || (top === 'excitement' && second.dimension === 'happiness')) return 'excited';
  }

  return Object.entries(EMOTION_TO_DIMENSION).find(([, dimension]) => dimension === top)?.[0] || 'neutral';
}

function inferEnergy(dimensions, primary) {
  const positive = Math.max(dimensions.happiness, dimensions.excitement);
  const low = Math.max(dimensions.sadness, dimensions.loneliness, dimensions.stress, dimensions.anxiety);

  if (positive >= 0.58 && dimensions.excitement >= 0.42) return 'high';
  if (low >= 0.28) return 'low';
  if (primary === 'angry' && dimensions.anger >= 0.5) return 'high';
  if (dimensions.calmness >= 0.55 && low < 0.45) return 'low';
  return 'neutral';
}

function inferIntensity(dimensions) {
  const ranked = rankDimensions(dimensions);
  if (!ranked.length) return 0;
  const top = ranked[0].score;
  const second = ranked[1]?.score || 0;
  const intensity = top * 0.78 + second * 0.22;
  return Number(clamp(intensity).toFixed(2));
}

function inferConfidence(text, dimensions) {
  const ranked = rankDimensions(dimensions);
  if (!ranked.length) return 0.35;
  const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
  const evidenceStrength = Math.min(1, ranked[0].score / 0.75);
  const margin = Math.min(1, (ranked[0].score - (ranked[1]?.score || 0)) / 0.4);
  const lengthFactor = Math.min(1, words / 12);
  return Number(clamp(0.42 + evidenceStrength * 0.32 + margin * 0.18 + lengthFactor * 0.08).toFixed(2));
}

function analyzeEmotion(input = {}) {
  const text = normalizeText(typeof input === 'string' ? input : input.text);
  const { scores, evidence } = scoreDimensions(text);
  const dimensions = normalizeScores(scores);
  const primary = primaryFromDimensions(dimensions);
  const intensity = inferIntensity(dimensions);
  const confidence = inferConfidence(text, dimensions);
  const energy = inferEnergy(dimensions, primary);
  const ranked = rankDimensions(dimensions);
  const secondary = ranked[1]
    ? Object.entries(EMOTION_TO_DIMENSION).find(([, dimension]) => dimension === ranked[1].dimension)?.[0] || null
    : null;

  const positive = Number(((dimensions.happiness + dimensions.excitement + dimensions.calmness) / 3).toFixed(2));
  const distress = Number(((dimensions.sadness + dimensions.loneliness + dimensions.stress + dimensions.anxiety + dimensions.anger) / 5).toFixed(2));

  return {
    primary,
    secondary,
    intensity,
    confidence,
    energy,
    dimensions,
    valence: Number((positive - distress).toFixed(2)),
    distress,
    evidence,
    signals: ranked.slice(0, 4),
  };
}

function mergeEmotionHistory(previous, current, smoothing = 0.65) {
  const safePrevious = previous && typeof previous === 'object' ? previous : null;
  if (!safePrevious?.dimensions) return current;

  const dimensions = {};
  for (const dimension of DIMENSIONS) {
    const oldValue = Number(safePrevious.dimensions[dimension] || 0);
    const newValue = Number(current.dimensions[dimension] || 0);
    dimensions[dimension] = Number((oldValue * (1 - smoothing) + newValue * smoothing).toFixed(2));
  }

  const primary = primaryFromDimensions(dimensions);
  return {
    ...current,
    primary,
    secondary: current.secondary,
    dimensions,
    intensity: inferIntensity(dimensions),
    confidence: Number(((safePrevious.confidence || 0) * 0.25 + current.confidence * 0.75).toFixed(2)),
    energy: inferEnergy(dimensions, primary),
    distress: Number(((dimensions.sadness + dimensions.loneliness + dimensions.stress + dimensions.anxiety + dimensions.anger) / 5).toFixed(2)),
    valence: Number(((dimensions.happiness + dimensions.excitement + dimensions.calmness - dimensions.sadness - dimensions.loneliness - dimensions.stress - dimensions.anxiety - dimensions.anger) / 5).toFixed(2)),
  };
}

function legacyEmotion(analysis) {
  return analysis?.primary || 'neutral';
}

module.exports = {
  EMOTIONS,
  DIMENSIONS,
  analyzeEmotion,
  mergeEmotionHistory,
  legacyEmotion,
};
