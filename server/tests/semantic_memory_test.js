const assert = require('assert');
const {
  buildEmbedding,
  cosineSimilarity,
  semanticSimilarity,
  normalizeText,
  tokenize,
} = require('../memory/semantic');

const examples = [
  {
    memory: 'I love watching football every weekend',
    query: 'I really enjoy soccer on weekends',
  },
  {
    memory: 'I have a job interview next week',
    query: 'My recruitment interview is coming up soon',
  },
  {
    memory: 'I like listening to music when I study',
    query: 'Songs help me concentrate while learning',
  },
];

for (const example of examples) {
  const similarity = semanticSimilarity(example.query, example.memory);
  assert.ok(similarity > 0.25, `expected paraphrase similarity > 0.25, got ${similarity}`);
}

const unrelated = semanticSimilarity(
  'I want to plan a trip to the mountains',
  'I enjoy watching football every weekend',
);
assert.ok(unrelated < 0.65, `unrelated similarity too high: ${unrelated}`);

const vector = buildEmbedding('I love football');
assert.strictEqual(vector.length, 192);
assert.ok(Math.abs(cosineSimilarity(vector, vector) - 1) < 0.000001);
assert.strictEqual(normalizeText('  Football!!! '), 'football');
assert.ok(tokenize('I love soccer').includes('football'));

console.log('PHASE 14 SEMANTIC MEMORY TEST: PASS');
console.log('local embedding dimensions: 192');
console.log('paraphrase retrieval: PASS');
console.log('concept normalization: PASS');
console.log('unrelated-memory separation: PASS');
console.log('cosine similarity: PASS');
