const { createVercelHandler } = require("../../server/vercelHandler");

const allowed = new Set(["register","login","logout","logout-all"]);

function routePath(req) {
  const raw = req.query?.action;
  const action = Array.isArray(raw) ? raw[0] : raw;
  return allowed.has(String(action || "")) ? "/auth/" + action : "/__invalid_api_action__";
}

module.exports = createVercelHandler(routePath);
