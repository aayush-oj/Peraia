const { createVercelHandler } = require("../../../server/vercelHandler");

function conversationMessagesPath(req) {
  const raw = req.query?.id;
  const id = Array.isArray(raw) ? raw[0] : raw;
  if (!/^\d+$/.test(String(id || ""))) return "/__invalid_conversation_id__/messages";
  return "/conversations/" + String(id) + "/messages";
}

module.exports = createVercelHandler(conversationMessagesPath);
