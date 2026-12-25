const { createVercelHandler } = require("../../server/vercelHandler");

const allowed = new Set(["prepare","complete"]);

function routePath(req) {
  const raw = req.query?.action;
  const action = Array.isArray(raw) ? raw[0] : raw;
  return allowed.has(String(action || "")) ? "/puter-chat/" + action : "/__invalid_api_action__";
}

module.exports = createVercelHandler(routePath);
