PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;

CREATE TABLE IF NOT EXISTS schema_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);


CREATE TABLE IF NOT EXISTS auth_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  token_id TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  last_seen_at TEXT,
  ip_address TEXT,
  user_agent TEXT,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS user_profiles (
  user_id INTEGER PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL DEFAULT 'English',
  interests_json TEXT NOT NULL DEFAULT '[]',
  communication_style TEXT NOT NULL DEFAULT 'warm and natural',
  companionship_goals TEXT NOT NULL DEFAULT '',
  personalization_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS user_preferences (
  user_id INTEGER PRIMARY KEY,
  notifications INTEGER NOT NULL DEFAULT 1,
  proactive_check_ins INTEGER NOT NULL DEFAULT 1,
  quiet_mode INTEGER NOT NULL DEFAULT 0,
  meeting_mode INTEGER NOT NULL DEFAULT 0,
  study_mode INTEGER NOT NULL DEFAULT 0,
  sleep_mode INTEGER NOT NULL DEFAULT 0,
  quiet_hours TEXT NOT NULL DEFAULT '22:00-07:00',
  timezone TEXT NOT NULL DEFAULT 'UTC',
  memory_enabled INTEGER NOT NULL DEFAULT 1,
  personalized_responses INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS user_onboarding (
  user_id INTEGER PRIMARY KEY,
  completed INTEGER NOT NULL DEFAULT 0,
  answers_json TEXT NOT NULL DEFAULT '{}',
  completed_at TEXT,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS conversations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  topic TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  conversation_id INTEGER NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('user','assistant','system','tool')),
  text TEXT NOT NULL,
  emotion TEXT NOT NULL DEFAULT 'neutral',
  intent TEXT,
  risk_level TEXT NOT NULL DEFAULT 'low',
  provider TEXT,
  client_message_id TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY(conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS memories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  type TEXT NOT NULL,
  text TEXT NOT NULL,
  keywords_json TEXT NOT NULL DEFAULT '[]',
  confidence REAL NOT NULL DEFAULT 0.5,
  importance REAL NOT NULL DEFAULT 0.5,
  source TEXT NOT NULL DEFAULT 'conversation',
  expires_at TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_referenced_at TEXT,
  embedding_json TEXT NOT NULL DEFAULT '[]',
  embedding_version INTEGER NOT NULL DEFAULT 1,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS memory_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  memory_id INTEGER,
  user_id INTEGER NOT NULL,
  event_type TEXT NOT NULL,
  payload_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  FOREIGN KEY(memory_id) REFERENCES memories(id) ON DELETE SET NULL,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS emotional_states (
  user_id INTEGER PRIMARY KEY,
  primary_emotion TEXT NOT NULL DEFAULT 'neutral',
  intensity REAL NOT NULL DEFAULT 0,
  confidence REAL NOT NULL DEFAULT 0,
  energy TEXT NOT NULL DEFAULT 'neutral',
  dimensions_json TEXT NOT NULL DEFAULT '{}',
  history_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS risk_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  conversation_id INTEGER,
  message_id INTEGER,
  level TEXT NOT NULL,
  confidence REAL NOT NULL DEFAULT 0,
  reason TEXT,
  action TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY(conversation_id) REFERENCES conversations(id) ON DELETE SET NULL,
  FOREIGN KEY(message_id) REFERENCES messages(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS relationship_state (
  user_id INTEGER PRIMARY KEY,
  familiarity REAL NOT NULL DEFAULT 0,
  humor_level REAL NOT NULL DEFAULT 0.4,
  warmth REAL NOT NULL DEFAULT 0.9,
  preferred_tone TEXT NOT NULL DEFAULT 'gentle',
  support_style TEXT NOT NULL DEFAULT 'gentle',
  question_tolerance REAL NOT NULL DEFAULT 0.5,
  verbosity_preference REAL NOT NULL DEFAULT 0.45,
  interaction_count INTEGER NOT NULL DEFAULT 0,
  last_interaction_at TEXT,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS notification_preferences (
  user_id INTEGER PRIMARY KEY,
  enabled INTEGER NOT NULL DEFAULT 1,
  mood_checkins INTEGER NOT NULL DEFAULT 1,
  morning_messages INTEGER NOT NULL DEFAULT 0,
  evening_messages INTEGER NOT NULL DEFAULT 0,
  maximum_daily INTEGER NOT NULL DEFAULT 2,
  quiet_start TEXT NOT NULL DEFAULT '22:00',
  quiet_end TEXT NOT NULL DEFAULT '07:00',
  updated_at TEXT NOT NULL,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS notification_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  job_type TEXT NOT NULL,
  payload_json TEXT NOT NULL DEFAULT '{}',
  scheduled_for TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled',
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS checkins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  message TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'agent',
  created_at TEXT NOT NULL,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS agent_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  conversation_id INTEGER,
  event_type TEXT NOT NULL,
  tool_name TEXT,
  input_json TEXT NOT NULL DEFAULT '{}',
  output_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'completed',
  created_at TEXT NOT NULL,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY(conversation_id) REFERENCES conversations(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS safety_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  conversation_id INTEGER,
  message_id INTEGER,
  stage TEXT NOT NULL,
  result TEXT NOT NULL,
  policy TEXT,
  payload_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY(conversation_id) REFERENCES conversations(id) ON DELETE SET NULL,
  FOREIGN KEY(message_id) REFERENCES messages(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS provider_usage (
  provider TEXT PRIMARY KEY,
  success_count INTEGER NOT NULL DEFAULT 0,
  failure_count INTEGER NOT NULL DEFAULT 0,
  last_success_at TEXT,
  last_failure_at TEXT,
  last_error TEXT
);

CREATE TABLE IF NOT EXISTS provider_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider TEXT NOT NULL,
  event_type TEXT NOT NULL,
  model TEXT,
  status_code INTEGER,
  latency_ms INTEGER,
  message TEXT,
  detail_json TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_conversations_user_updated ON conversations(user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_conversation_created ON messages(conversation_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_messages_user_created ON messages(user_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_messages_client_id ON messages(user_id, client_message_id) WHERE client_message_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_memories_user_active_created ON memories(user_id, is_active, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_memory_events_user_created ON memory_events(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_risk_events_user_created ON risk_events(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_due ON notification_jobs(status, scheduled_for);
CREATE INDEX IF NOT EXISTS idx_agent_events_user_created ON agent_events(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_safety_events_user_created ON safety_events(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_provider_events_provider_created ON provider_events(provider, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_token_id ON auth_sessions(token_id);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_user_created ON auth_sessions(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS device_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  expo_push_token TEXT NOT NULL UNIQUE,
  enabled INTEGER NOT NULL DEFAULT 1,
  platform TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_device_tokens_user ON device_tokens(user_id, enabled);


/* Peraia Companion Brain v31+ */

CREATE TABLE IF NOT EXISTS companion_entities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  entity_type TEXT NOT NULL,
  canonical_name TEXT NOT NULL,
  aliases_json TEXT NOT NULL DEFAULT '[]',
  attributes_json TEXT NOT NULL DEFAULT '{}',
  confidence REAL NOT NULL DEFAULT 0.5,
  importance REAL NOT NULL DEFAULT 0.5,
  valid_from TEXT,
  valid_until TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS companion_relations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  subject_entity_id INTEGER NOT NULL,
  predicate TEXT NOT NULL,
  object_entity_id INTEGER,
  value_text TEXT,
  confidence REAL NOT NULL DEFAULT 0.5,
  valid_from TEXT,
  valid_until TEXT,
  source_message_id INTEGER,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY(subject_entity_id) REFERENCES companion_entities(id) ON DELETE CASCADE,
  FOREIGN KEY(object_entity_id) REFERENCES companion_entities(id) ON DELETE SET NULL,
  FOREIGN KEY(source_message_id) REFERENCES messages(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS companion_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  event_key TEXT NOT NULL,
  event_type TEXT NOT NULL,
  title TEXT NOT NULL,
  subject_entity_id INTEGER,
  starts_at TEXT,
  ends_at TEXT,
  timezone TEXT,
  status TEXT NOT NULL DEFAULT 'mentioned',
  confidence REAL NOT NULL DEFAULT 0.5,
  importance REAL NOT NULL DEFAULT 0.5,
  source_message_ids_json TEXT NOT NULL DEFAULT '[]',
  metadata_json TEXT NOT NULL DEFAULT '{}',
  related_goal_id INTEGER,
  completed_at TEXT,
  superseded_by INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY(subject_entity_id) REFERENCES companion_entities(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS companion_goals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  priority REAL NOT NULL DEFAULT 0.5,
  target_at TEXT,
  confidence REAL NOT NULL DEFAULT 0.5,
  source_message_ids_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  completed_at TEXT,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS companion_intentions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  description TEXT NOT NULL,
  trigger_type TEXT NOT NULL DEFAULT 'condition',
  trigger_at TEXT,
  trigger_event_id INTEGER,
  condition_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending',
  confidence REAL NOT NULL DEFAULT 0.5,
  source_message_id INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  completed_at TEXT,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY(trigger_event_id) REFERENCES companion_events(id) ON DELETE SET NULL,
  FOREIGN KEY(source_message_id) REFERENCES messages(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS companion_problems (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  problem_key TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  severity REAL NOT NULL DEFAULT 0.5,
  confidence REAL NOT NULL DEFAULT 0.5,
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  resolved_at TEXT,
  resolution_text TEXT,
  source_message_ids_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS companion_threads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  thread_key TEXT NOT NULL,
  topic TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  current_entity_id INTEGER,
  current_event_id INTEGER,
  current_goal_id INTEGER,
  last_user_at TEXT,
  last_assistant_at TEXT,
  followup_due_at TEXT,
  summary_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY(current_entity_id) REFERENCES companion_entities(id) ON DELETE SET NULL,
  FOREIGN KEY(current_event_id) REFERENCES companion_events(id) ON DELETE SET NULL,
  FOREIGN KEY(current_goal_id) REFERENCES companion_goals(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS companion_beliefs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  domain TEXT NOT NULL,
  subject TEXT NOT NULL,
  predicate TEXT NOT NULL,
  object_text TEXT NOT NULL,
  normalized_key TEXT NOT NULL,
  epistemic_status TEXT NOT NULL DEFAULT 'USER_STATED',
  confidence REAL NOT NULL DEFAULT 0.5,
  valid_from TEXT,
  valid_until TEXT,
  source_message_ids_json TEXT NOT NULL DEFAULT '[]',
  supersedes_id INTEGER,
  superseded_by_id INTEGER,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY(supersedes_id) REFERENCES companion_beliefs(id) ON DELETE SET NULL,
  FOREIGN KEY(superseded_by_id) REFERENCES companion_beliefs(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS companion_routines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  activity TEXT NOT NULL,
  recurrence_json TEXT NOT NULL DEFAULT '{}',
  window_start TEXT,
  window_end TEXT,
  confidence REAL NOT NULL DEFAULT 0.5,
  sample_count INTEGER NOT NULL DEFAULT 0,
  last_observed_at TEXT,
  next_expected_at TEXT,
  exceptions_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'candidate',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS companion_world_state (
  user_id INTEGER PRIMARY KEY,
  version INTEGER NOT NULL DEFAULT 1,
  snapshot_json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS assistant_commitments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  description TEXT NOT NULL,
  trigger_type TEXT NOT NULL DEFAULT 'next_turn',
  trigger_at TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  source_message_id INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  completed_at TEXT,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_companion_entities_user_active ON companion_entities(user_id,is_active,updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_companion_relations_subject ON companion_relations(subject_entity_id,is_active,updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_companion_events_user_time ON companion_events(user_id,status,starts_at);
CREATE INDEX IF NOT EXISTS idx_companion_events_user_updated ON companion_events(user_id,updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_companion_goals_user_status ON companion_goals(user_id,status,updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_companion_intentions_user_status ON companion_intentions(user_id,status,trigger_at);
CREATE INDEX IF NOT EXISTS idx_companion_problems_user_status ON companion_problems(user_id,status,updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_companion_threads_user_status ON companion_threads(user_id,status,updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_companion_beliefs_user_active ON companion_beliefs(user_id,is_active,updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_companion_routines_user_status ON companion_routines(user_id,status,updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_assistant_commitments_user_status ON assistant_commitments(user_id,status,trigger_at);


-- Hash-only association prevents one Puter identity from being shared across Peraia accounts.
CREATE TABLE IF NOT EXISTS puter_user_links (
  user_id INTEGER PRIMARY KEY,
  puter_user_hash TEXT NOT NULL UNIQUE,
  display_name TEXT,
  linked_at TEXT NOT NULL,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);


-- Canonical conversation mapping and training candidates are constrained to owner-scoped rows.
CREATE UNIQUE INDEX IF NOT EXISTS idx_conversations_user_id_pair ON conversations(user_id,id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_messages_user_conversation_id_pair ON messages(user_id,conversation_id,id);

CREATE TABLE IF NOT EXISTS user_lifetime_conversations (
  user_id INTEGER PRIMARY KEY,
  conversation_id INTEGER NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY(user_id,conversation_id) REFERENCES conversations(user_id,id) ON DELETE CASCADE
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
