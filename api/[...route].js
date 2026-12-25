const { createVercelHandler } = require("../server/vercelHandler");

// This fallback handles single-segment paths such as /api/health and /api/me.
// Deeper API paths have explicit files under api/ to match Vercel's file router.
module.exports = createVercelHandler();
