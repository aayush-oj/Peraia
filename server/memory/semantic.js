const DIMENSIONS = 192;
const TOKEN_WEIGHT = 1;
const NGRAM_WEIGHT = 0.35;

const CONCEPT_GROUPS = [
  ['football', 'soccer', 'futbol'],
  ['interview', 'job interview', 'recruitment', 'hiring'],
  ['exam', 'test', 'assessment'],
  ['study', 'studying', 'learning', 'revision', 'prepare'],
  ['music', 'song', 'songs', 'singing'],
  ['movie', 'movies', 'film', 'films'],
  ['travel', 'trip', 'journey', 'vacation'],
  ['alone', 'lonely', 'loneliness', 'isolated'],
  ['stressed', 'stress', 'overwhelmed', 'pressure'],
  ['sad', 'unhappy', 'down', 'upset'],
  ['happy', 'glad', 'joyful', 'excited', 'celebrate'],
  ['friend', 'friends', 'friendship'],
  ['work', 'job', 'career', 'office'],
  ['goal', 'goals', 'plan', 'planning'],
];

const conceptLookup = new Map();
for (const group of CONCEPT_GROUPS) {
  const canonical = group[0];
  for (const term of group) conceptLookup.set(term, canonical);
}

function normalizeText(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(text) {
  return normalizeText(text)
    .split(/\s+/)
    .filter((token) => token.length >= 2)
    .map((token) => conceptLookup.get(token) || token);
}

function hashString(value) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function addFeature(vector, feature, weight) {
  const index = hashString(feature) % DIMENSIONS;
  vector[index] += weight;
}

function buildEmbedding(text) {
  const normalized = normalizeText(text);
  const vector = new Array(DIMENSIONS).fill(0);
  if (!normalized) return vector;

  const tokens = tokenize(normalized);
  for (const token of tokens) addFeature(vector, `tok:${token}`, TOKEN_WEIGHT);

  const compact = normalized.replace(/\s+/g, '_');
  for (let i = 0; i < compact.length - 2; i += 1) {
    addFeature(vector, `tri:${compact.slice(i, i + 3)}`, NGRAM_WEIGHT);
  }

  const unique = [...new Set(tokens)];
  for (const token of unique) addFeature(vector, `concept:${conceptLookup.get(token) || token}`, 1.4);

  return normalizeVector(vector);
}

function normalizeVector(vector) {
  const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
  if (!norm) return vector.map(() => 0);
  return vector.map((value) => Number((value / norm).toFixed(8)));
}

function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return 0;
  let dot = 0;
  let aNorm = 0;
  let bNorm = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    aNorm += a[i] * a[i];
    bNorm += b[i] * b[i];
  }
  if (!aNorm || !bNorm) return 0;
  return Math.max(-1, Math.min(1, dot / Math.sqrt(aNorm * bNorm)));
}

function parseEmbedding(value) {
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function semanticSimilarity(query, memoryText, memoryEmbedding = null) {
  const queryEmbedding = buildEmbedding(query);
  const candidate = memoryEmbedding?.length ? memoryEmbedding : buildEmbedding(memoryText);
  return cosineSimilarity(queryEmbedding, candidate);
}

function semanticScore(query, memory) {
  return semanticSimilarity(query, memory.text, parseEmbedding(memory.embedding_json));
}

module.exports = {
  DIMENSIONS,
  normalizeText,
  tokenize,
  buildEmbedding,
  cosineSimilarity,
  parseEmbedding,
  semanticSimilarity,
  semanticScore,
};
