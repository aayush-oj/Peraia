const fs = require('fs');
const path = require('path');
const { open } = require('sqlite');
const sqlite3 = require('sqlite3');

let db;

const SCHEMA_VERSION = 33;
const schemaPath = path.join(__dirname, '..', 'database', 'schema.sql');

async function seedCompatibilityData() {
  const legacyUsers = await db.all(`
    SELECT id, profile_json, onboarding_json
    FROM users
    WHERE EXISTS (SELECT 1 FROM pragma_table_info('users') WHERE name='profile_json')
  `).catch(() => []);

  for (const user of legacyUsers) {
    const now = new Date().toISOString();
    let profile = {};
    let onboarding = {};
    try { profile = JSON.parse(user.profile_json || '{}'); } catch {}
    try { onboarding = JSON.parse(user.onboarding_json || '{}'); } catch {}

    await db.run(
      `INSERT INTO user_profiles(user_id,name,language,interests_json,communication_style,companionship_goals,personalization_json,created_at,updated_at)
       VALUES(?,?,?,?,?,?,?,?,?)
       ON CONFLICT(user_id) DO UPDATE SET name=excluded.name,language=excluded.language,interests_json=excluded.interests_json,
       communication_style=excluded.communication_style,companionship_goals=excluded.companionship_goals,personalization_json=excluded.personalization_json,updated_at=excluded.updated_at`,
      user.id,
      profile.name || '',
      profile.language || 'English',
      JSON.stringify(Array.isArray(profile.interests) ? profile.interests : []),
      profile.communicationStyle || 'warm and natural',
      profile.companionshipGoals || '',
      JSON.stringify(profile.personalization || {}),
      now,
      now,
    );

    await db.run(
      `INSERT INTO user_preferences(user_id,notifications,proactive_check_ins,quiet_mode,meeting_mode,study_mode,sleep_mode,quiet_hours,updated_at)
       VALUES(?,?,?,?,?,?,?,?,?)
       ON CONFLICT(user_id) DO UPDATE SET notifications=excluded.notifications,proactive_check_ins=excluded.proactive_check_ins,
       quiet_mode=excluded.quiet_mode,meeting_mode=excluded.meeting_mode,study_mode=excluded.study_mode,sleep_mode=excluded.sleep_mode,
       quiet_hours=excluded.quiet_hours,updated_at=excluded.updated_at`,
      user.id,
      profile.notifications === false ? 0 : 1,
      profile.proactiveCheckIns === false ? 0 : 1,
      profile.quietMode ? 1 : 0,
      profile.meetingMode ? 1 : 0,
      profile.studyMode ? 1 : 0,
      profile.sleepMode ? 1 : 0,
      profile.quietHours || '22:00-07:00',
      now,
    );

    await db.run(
      `INSERT INTO user_onboarding(user_id,completed,answers_json,completed_at)
       VALUES(?,?,?,?)
       ON CONFLICT(user_id) DO UPDATE SET completed=excluded.completed,answers_json=excluded.answers_json,completed_at=excluded.completed_at`,
      user.id,
      onboarding.completed ? 1 : 0,
      JSON.stringify(onboarding.answers || {}),
      onboarding.completedAt || null,
    );

    await db.run(
      `INSERT INTO relationship_state(user_id,updated_at)
       VALUES(?,?) ON CONFLICT(user_id) DO NOTHING`,
      user.id, now,
    );

    await db.run(
      `INSERT INTO notification_preferences(user_id,updated_at)
       VALUES(?,?) ON CONFLICT(user_id) DO NOTHING`,
      user.id, now,
    );
  }
}

async function migrateSemanticMemory() {
  const columns = await db.all(`PRAGMA table_info(memories)`);
  const names = new Set(columns.map((column) => column.name));
  if (!names.has('embedding_json')) await db.exec(`ALTER TABLE memories ADD COLUMN embedding_json TEXT NOT NULL DEFAULT '[]'`);
  if (!names.has('embedding_version')) await db.exec(`ALTER TABLE memories ADD COLUMN embedding_version INTEGER NOT NULL DEFAULT 1`);
}

async function migrateLegacyColumns() {
  const columns = await db.all(`PRAGMA table_info(users)`);
  const names = new Set(columns.map((column) => column.name));
  // Keep these columns for compatibility with Phase 1 databases. New code uses normalized tables.
  if (!names.has('profile_json')) await db.exec(`ALTER TABLE users ADD COLUMN profile_json TEXT NOT NULL DEFAULT '{}'`);
  if (!names.has('onboarding_json')) await db.exec(`ALTER TABLE users ADD COLUMN onboarding_json TEXT NOT NULL DEFAULT '{"completed":false}'`);
  const profileColumns = await db.all(`PRAGMA table_info(user_profiles)`);
  const profileNames = new Set(profileColumns.map((column) => column.name));
  if (!profileNames.has('personalization_json')) await db.exec(`ALTER TABLE user_profiles ADD COLUMN personalization_json TEXT NOT NULL DEFAULT '{}'`);
}


async function migratePhase15to30() {
  const messageColumns = await db.all(`PRAGMA table_info(messages)`);
  const messageNames = new Set(messageColumns.map((c) => c.name));
  if (!messageNames.has('client_message_id')) await db.exec(`ALTER TABLE messages ADD COLUMN client_message_id TEXT`);
  const prefColumns = await db.all(`PRAGMA table_info(user_preferences)`);
  const prefNames = new Set(prefColumns.map((c) => c.name));
  if (!prefNames.has('memory_enabled')) await db.exec(`ALTER TABLE user_preferences ADD COLUMN memory_enabled INTEGER NOT NULL DEFAULT 1`);
  if (!prefNames.has('personalized_responses')) await db.exec(`ALTER TABLE user_preferences ADD COLUMN personalized_responses INTEGER NOT NULL DEFAULT 1`);
  if (!prefNames.has('timezone')) await db.exec(`ALTER TABLE user_preferences ADD COLUMN timezone TEXT NOT NULL DEFAULT 'UTC'`);
  const providerColumns = await db.all(`PRAGMA table_info(provider_events)`);
  const providerNames = new Set(providerColumns.map((c) => c.name));
  if (!providerNames.has('detail_json')) await db.exec(`ALTER TABLE provider_events ADD COLUMN detail_json TEXT`);
  await db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_messages_client_id ON messages(user_id, client_message_id) WHERE client_message_id IS NOT NULL`);
  await db.exec(`CREATE TABLE IF NOT EXISTS device_tokens (id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL,expo_push_token TEXT NOT NULL UNIQUE,enabled INTEGER NOT NULL DEFAULT 1,platform TEXT,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE)`);
  await db.exec(`CREATE INDEX IF NOT EXISTS idx_device_tokens_user ON device_tokens(user_id, enabled)`);
}

async function migrateWebFirst() {
  const prefColumns = await db.all('PRAGMA table_info(user_preferences)');
  const prefNames = new Set(prefColumns.map(column => column.name));
  if (!prefNames.has('training_consent')) {
    await db.exec('ALTER TABLE user_preferences ADD COLUMN training_consent INTEGER NOT NULL DEFAULT 0');
  }

  await db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_conversations_user_id_pair ON conversations(user_id,id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_messages_user_conversation_id_pair ON messages(user_id,conversation_id,id);
    CREATE TABLE IF NOT EXISTS user_lifetime_conversations (
      user_id INTEGER PRIMARY KEY,
      conversation_id INTEGER NOT NULL UNIQUE,
      created_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY(user_id,conversation_id) REFERENCES conversations(user_id,id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS puter_user_links (
      user_id INTEGER PRIMARY KEY,
      puter_user_hash TEXT NOT NULL UNIQUE,
      display_name TEXT,
      linked_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS training_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      conversation_id INTEGER NOT NULL,
      user_message_id INTEGER NOT NULL,
      assistant_message_id INTEGER NOT NULL UNIQUE,
      user_text TEXT NOT NULL,
      assistant_text TEXT NOT NULL,
      model TEXT NOT NULL,
      prompt_version TEXT NOT NULL,
      consent_version TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY(user_id,conversation_id) REFERENCES conversations(user_id,id) ON DELETE CASCADE,
      FOREIGN KEY(user_id,conversation_id,user_message_id) REFERENCES messages(user_id,conversation_id,id) ON DELETE CASCADE,
      FOREIGN KEY(user_id,conversation_id,assistant_message_id) REFERENCES messages(user_id,conversation_id,id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_training_records_user_created ON training_records(user_id,created_at);
  `);

  await db.exec(`

-- Defense in depth: each conversation-linked row must belong to the same user.
CREATE TRIGGER IF NOT EXISTS trg_messages_owner_insert
BEFORE INSERT ON messages
FOR EACH ROW
WHEN NOT EXISTS (SELECT 1 FROM conversations WHERE id=NEW.conversation_id AND user_id=NEW.user_id)
BEGIN
  SELECT RAISE(ABORT, 'message user must own conversation');
END;

CREATE TRIGGER IF NOT EXISTS trg_messages_owner_update
BEFORE UPDATE OF user_id,conversation_id ON messages
FOR EACH ROW
WHEN NOT EXISTS (SELECT 1 FROM conversations WHERE id=NEW.conversation_id AND user_id=NEW.user_id)
BEGIN
  SELECT RAISE(ABORT, 'message user must own conversation');
END;

CREATE TRIGGER IF NOT EXISTS trg_risk_events_owner_insert
BEFORE INSERT ON risk_events
FOR EACH ROW
WHEN NEW.conversation_id IS NOT NULL
 AND NOT EXISTS (SELECT 1 FROM conversations WHERE id=NEW.conversation_id AND user_id=NEW.user_id)
BEGIN
  SELECT RAISE(ABORT, 'risk event user must own conversation');
END;

CREATE TRIGGER IF NOT EXISTS trg_risk_events_owner_update
BEFORE UPDATE OF user_id,conversation_id ON risk_events
FOR EACH ROW
WHEN NEW.conversation_id IS NOT NULL
 AND NOT EXISTS (SELECT 1 FROM conversations WHERE id=NEW.conversation_id AND user_id=NEW.user_id)
BEGIN
  SELECT RAISE(ABORT, 'risk event user must own conversation');
END;

CREATE TRIGGER IF NOT EXISTS trg_agent_events_owner_insert
BEFORE INSERT ON agent_events
FOR EACH ROW
WHEN NEW.conversation_id IS NOT NULL
 AND NOT EXISTS (SELECT 1 FROM conversations WHERE id=NEW.conversation_id AND user_id=NEW.user_id)
BEGIN
  SELECT RAISE(ABORT, 'agent event user must own conversation');
END;

CREATE TRIGGER IF NOT EXISTS trg_agent_events_owner_update
BEFORE UPDATE OF user_id,conversation_id ON agent_events
FOR EACH ROW
WHEN NEW.conversation_id IS NOT NULL
 AND NOT EXISTS (SELECT 1 FROM conversations WHERE id=NEW.conversation_id AND user_id=NEW.user_id)
BEGIN
  SELECT RAISE(ABORT, 'agent event user must own conversation');
END;

CREATE TRIGGER IF NOT EXISTS trg_safety_events_owner_insert
BEFORE INSERT ON safety_events
FOR EACH ROW
WHEN NEW.conversation_id IS NOT NULL
 AND NOT EXISTS (SELECT 1 FROM conversations WHERE id=NEW.conversation_id AND user_id=NEW.user_id)
BEGIN
  SELECT RAISE(ABORT, 'safety event user must own conversation');
END;

CREATE TRIGGER IF NOT EXISTS trg_safety_events_owner_update
BEFORE UPDATE OF user_id,conversation_id ON safety_events
FOR EACH ROW
WHEN NEW.conversation_id IS NOT NULL
 AND NOT EXISTS (SELECT 1 FROM conversations WHERE id=NEW.conversation_id AND user_id=NEW.user_id)
BEGIN
  SELECT RAISE(ABORT, 'safety event user must own conversation');
END;

  `);

  const ownershipViolations = await db.get(`
    SELECT
      (SELECT COUNT(*) FROM messages m JOIN conversations c ON c.id=m.conversation_id WHERE c.user_id<>m.user_id) +
      (SELECT COUNT(*) FROM risk_events e JOIN conversations c ON c.id=e.conversation_id WHERE e.conversation_id IS NOT NULL AND c.user_id<>e.user_id) +
      (SELECT COUNT(*) FROM agent_events e JOIN conversations c ON c.id=e.conversation_id WHERE e.conversation_id IS NOT NULL AND c.user_id<>e.user_id) +
      (SELECT COUNT(*) FROM safety_events e JOIN conversations c ON c.id=e.conversation_id WHERE e.conversation_id IS NOT NULL AND c.user_id<>e.user_id)
      AS count
  `);
  if (Number(ownershipViolations?.count || 0) > 0) {
    throw new Error('Conversation ownership validation failed; existing cross-user references require manual review.');
  }

  // Upgrade the first web preview's single-column relationships to ownership-safe composite FKs.
  const existingFks = await db.all('PRAGMA foreign_key_list(training_records)');
  const conversationFkGroups = new Map();
  for (const fk of existingFks.filter(item => item.table === 'conversations')) {
    if (!conversationFkGroups.has(fk.id)) conversationFkGroups.set(fk.id, new Set());
    conversationFkGroups.get(fk.id).add(fk.from);
  }
  const hasCompositeConversationFk = [...conversationFkGroups.values()].some(columns =>
    columns.has('user_id') && columns.has('conversation_id')
  );
  if (!hasCompositeConversationFk && existingFks.length) {
    await db.exec('BEGIN IMMEDIATE');
    try {
      await db.exec(`
        CREATE TABLE training_records_v33 (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL,
          conversation_id INTEGER NOT NULL,
          user_message_id INTEGER NOT NULL,
          assistant_message_id INTEGER NOT NULL UNIQUE,
          user_text TEXT NOT NULL,
          assistant_text TEXT NOT NULL,
          model TEXT NOT NULL,
          prompt_version TEXT NOT NULL,
          consent_version TEXT NOT NULL,
          created_at TEXT NOT NULL,
          FOREIGN KEY(user_id,conversation_id) REFERENCES conversations(user_id,id) ON DELETE CASCADE,
          FOREIGN KEY(user_id,conversation_id,user_message_id) REFERENCES messages(user_id,conversation_id,id) ON DELETE CASCADE,
          FOREIGN KEY(user_id,conversation_id,assistant_message_id) REFERENCES messages(user_id,conversation_id,id) ON DELETE CASCADE
        );
        INSERT INTO training_records_v33(id,user_id,conversation_id,user_message_id,assistant_message_id,user_text,assistant_text,model,prompt_version,consent_version,created_at)
        SELECT id,user_id,conversation_id,user_message_id,assistant_message_id,user_text,assistant_text,model,prompt_version,consent_version,created_at
        FROM training_records;
        DROP TABLE training_records;
        ALTER TABLE training_records_v33 RENAME TO training_records;
        CREATE INDEX IF NOT EXISTS idx_training_records_user_created ON training_records(user_id,created_at);
      `);
      await db.exec('COMMIT');
    } catch (error) {
      await db.exec('ROLLBACK');
      throw error;
    }
  }
  const violations = await db.all('PRAGMA foreign_key_check(training_records)');
  if (violations.length) throw new Error('Training dataset contains cross-owner or orphaned references; migration stopped.');
}

async function connectDb(dbPath) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  db = await open({ filename: dbPath, driver: sqlite3.Database });
  await db.exec(fs.readFileSync(schemaPath, 'utf8'));
  await migrateLegacyColumns();
  await migrateSemanticMemory();
  await migratePhase15to30();
  await migrateWebFirst();
  await seedCompatibilityData();
  const now = new Date().toISOString();
  await db.run(
    `INSERT INTO schema_meta(key,value,updated_at) VALUES('schema_version',?,?)
     ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at`,
    String(SCHEMA_VERSION), now,
  );
  return db;
}

function getDb() {
  if (!db) throw new Error('SQLite database is not connected');
  return db;
}

async function closeDb() {
  if (db) await db.close();
  db = undefined;
}

module.exports = { connectDb, getDb, closeDb, SCHEMA_VERSION, schemaPath };
