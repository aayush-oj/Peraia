const assert = require('node:assert/strict');
const http = require('node:http');
const { createProviderRegistry } = require('../providers/registry');

(async () => {
  const received = [];
  const server = http.createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    received.push({ url: req.url, body: JSON.parse(body) });
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ model: 'llama3.2:3b', message: { role: 'assistant', content: 'Hello from local Ollama.' }, prompt_eval_count: 12, eval_count: 7 }));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    const provider = createProviderRegistry({ OLLAMA_BASE_URL: `http://127.0.0.1:${address.port}`, OLLAMA_MODEL: 'llama3.2:3b', OLLAMA_TIMEOUT_MS: '2000' }).get('ollama');
    assert.equal(provider.isConfigured(), true);
    const result = await provider.generate({ systemPrompt: 'You are Peraia.', messages: [{ role: 'user', content: 'Hello' }] });
    assert.equal(result.content, 'Hello from local Ollama.');
    assert.equal(result.model, 'llama3.2:3b');
    assert.equal(received[0].url, '/api/chat');
    assert.equal(received[0].body.stream, false);
    assert.equal(received[0].body.messages[0].role, 'system');
    assert.equal(received[0].body.messages[1].content, 'Hello');
    console.log('OLLAMA PROVIDER CONTRACT TEST: PASS');
  } finally { await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); process.exit(1); });
