const { createProviderRegistry } = require('../providers/registry');

(async () => {
  const registry = createProviderRegistry(process.env);
  const configured = [...registry.entries()].filter(([, provider]) => provider.isConfigured());

  if (!configured.length) {
    console.log('LIVE AI TEST: NOT RUN');
    console.log('No GROQ_API_KEY, MISTRAL_API_KEY, or GEMINI_API_KEY is configured in this environment.');
    process.exit(0);
  }

  const [name, provider] = configured[0];
  const prompt = 'Reply in exactly one short sentence: say hello and confirm that you are responding through the Peraia provider test.';
  try {
    const result = await provider.generate({
      systemPrompt: 'You are a provider connectivity test. Do not add extra commentary.',
      messages: [{ role: 'user', content: prompt }],
    });
    console.log(`LIVE AI TEST: PASS (${name})`);
    console.log(`model: ${result.model}`);
    console.log(`response: ${result.content}`);
  } catch (error) {
    console.error(`LIVE AI TEST: FAIL (${name})`);
    console.error(error.message);
    process.exit(1);
  }
})();
