const { executeTool, logAgentEvent } = require('./tools');

async function runToolRequest({ userId, conversationId, request, risk='low', consent=false }) {
  if (!request || !request.name) return null;
  try {
    const result = await executeTool(request.name, request.arguments || {}, { userId, risk, consent });
    await logAgentEvent({ userId, conversationId, toolName: request.name, args: request.arguments || {}, resultSummary:'completed' });
    return { name: request.name, result };
  } catch (error) {
    await logAgentEvent({ userId, conversationId, toolName: request.name, args: request.arguments || {}, status:'blocked', resultSummary:error.message });
    return { name: request.name, error: error.code || 'TOOL_ERROR', message: error.message };
  }
}
module.exports = { runToolRequest };
