const { createApp } = require('./server');
const { connectDb } = require('./services/db');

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

function createVercelHandler(routePath) {
  return async function peraiaVercelHandler(req, res) {
    try {
      const originalUrl = req.url || '/';
      const queryAt = originalUrl.indexOf('?');
      const incomingPath = queryAt >= 0 ? originalUrl.slice(0, queryAt) : originalUrl;
      const query = queryAt >= 0 ? originalUrl.slice(queryAt) : '';

      let expressPath;
      if (typeof routePath === 'function') {
        expressPath = routePath(req);
      } else if (typeof routePath === 'string') {
        expressPath = routePath;
      } else {
        expressPath = incomingPath;
        if (expressPath === '/api' || expressPath.startsWith('/api/')) {
          expressPath = expressPath.slice(4) || '/';
        }
      }

      if (typeof expressPath !== 'string' || !expressPath.startsWith('/')) {
        res.statusCode = 404;
        res.setHeader('content-type', 'application/json; charset=utf-8');
        return res.end(JSON.stringify({ error: 'API route not found.' }));
      }

      // Static and parameterized Vercel files map to explicit Express paths.
      // Do not rely on a filesystem catch-all for multi-segment API routes.
      req.url = expressPath + query;
      const app = await getApp();
      return app(req, res);
    } catch (error) {
      console.error('Peraia API initialization failed', error?.name || 'Error', error?.message || '');
      if (!res.headersSent) {
        res.statusCode = 503;
        res.setHeader('content-type', 'application/json; charset=utf-8');
        res.setHeader('cache-control', 'no-store');
      }
      return res.end(JSON.stringify({ error: 'Peraia API is temporarily unavailable. Please retry.' }));
    }
  };
}

module.exports = { createVercelHandler };
