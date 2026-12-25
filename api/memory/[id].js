const { createVercelHandler } = require("../../server/vercelHandler");

function memoryItemPath(req) {
  const raw = req.query?.id;
  const id = Array.isArray(raw) ? raw[0] : raw;
  if (!/^\d+$/.test(String(id || ""))) return "/__invalid_memory_id__";
  return "/memory/" + String(id);
}

module.exports = createVercelHandler(memoryItemPath);
