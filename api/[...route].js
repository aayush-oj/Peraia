const { createApp } = require("../server/server");
const { connectDb } = require("../server/services/db");

let appPromise;

async function getApp() {
  if (!appPromise) {
    appPromise = connectDb()
      .then(() => createApp())
      .catch((error) => {
        appPromise = undefined;
        throw error;
      });
  }
  return appPromise;
}

module.exports = async function peraiaApi(req, res) {
  try {
    const originalUrl = req.url || "/";
    const queryAt = originalUrl.indexOf("?");
    const pathname = queryAt >= 0 ? originalUrl.slice(0, queryAt) : originalUrl;
    const query = queryAt >= 0 ? originalUrl.slice(queryAt) : "";
    if (pathname === "/api" || pathname.startsWith("/api/")) {
      req.url = (pathname.slice(4) || "/") + query;
    }
    const app = await getApp();
    return app(req, res);
  } catch (error) {
    console.error("Peraia API initialization failed", error?.name || "Error", error?.message || "");
    if (!res.headersSent) {
      res.statusCode = 503;
      res.setHeader("content-type", "application/json; charset=utf-8");
      res.setHeader("cache-control", "no-store");
    }
    return res.end(JSON.stringify({ error: "Peraia API is temporarily unavailable. Please retry." }));
  }
};
