const { createVercelHandler } = require("../../server/vercelHandler");

const allowed = new Set(["account","export"]);

function routePath(req) {
  const raw = req.query?.action;
  const action = Array.isArray(raw) ? raw[0] : raw;
  return allowed.has(String(action || "")) ? "/privacy/" + action : "/__invalid_api_action__";
}

module.exports = createVercelHandler(routePath);
