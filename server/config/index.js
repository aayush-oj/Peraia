const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.join(__dirname, '..', '..', '.env') });
dotenv.config({ path: path.join(__dirname, '..', '.env'), override: true });

const configuredSqlitePath = process.env.SQLITE_PATH;
const sqlitePath = configuredSqlitePath
  ? path.isAbsolute(configuredSqlitePath)
    ? configuredSqlitePath
    : path.resolve(__dirname, '..', '..', configuredSqlitePath)
  : path.join(__dirname, '..', 'data', 'peraia.sqlite');

const isProduction = process.env.NODE_ENV === 'production';
const authSecret = String(process.env.AUTH_SECRET || '');
if (isProduction && authSecret.length < 32) {
  throw new Error('AUTH_SECRET must be set to at least 32 random characters in production.');
}

module.exports = {
  port: Number(process.env.PORT || 8091),
  authSecret: authSecret || 'change-this-development-secret',
  maxHistory: Number(process.env.MAX_HISTORY_MESSAGES || 24),
  sqlitePath,
  providerOrder: String(process.env.AI_PROVIDER_ORDER || 'openai,groq,mistral,gemini')
    .split(',').map((value) => value.trim().toLowerCase()).filter(Boolean),
};
