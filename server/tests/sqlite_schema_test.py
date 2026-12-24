import sqlite3
import tempfile
from pathlib import Path

schema = Path(__file__).resolve().parents[1] / 'database' / 'schema.sql'
with tempfile.NamedTemporaryFile(suffix='.sqlite') as f:
    con = sqlite3.connect(f.name)
    con.execute('PRAGMA foreign_keys = ON')
    con.executescript(schema.read_text(encoding='utf-8'))
    tables = {row[0] for row in con.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    expected = {
        'schema_meta', 'users', 'user_profiles', 'user_preferences', 'user_onboarding',
        'conversations', 'messages', 'memories', 'memory_events', 'emotional_states',
        'risk_events', 'relationship_state', 'notification_preferences', 'notification_jobs',
        'checkins', 'agent_events', 'safety_events', 'provider_usage', 'provider_events', 'device_tokens',
    }
    missing = expected - tables
    if missing:
        raise SystemExit(f'Missing tables: {sorted(missing)}')

    con.execute("INSERT INTO users(email,password_hash,created_at,updated_at) VALUES('test@example.com','x','now','now')")
    uid = con.execute('SELECT id FROM users WHERE email=?', ('test@example.com',)).fetchone()[0]
    con.execute("INSERT INTO user_profiles(user_id,name,created_at,updated_at) VALUES(?,?,?,?)", (uid,'Test','now','now'))
    con.execute("INSERT INTO user_preferences(user_id,updated_at) VALUES(?,?)", (uid,'now'))
    con.execute("INSERT INTO relationship_state(user_id,updated_at) VALUES(?,?)", (uid,'now'))
    con.execute("INSERT INTO notification_preferences(user_id,updated_at) VALUES(?,?)", (uid,'now'))
    cid = con.execute("INSERT INTO conversations(user_id,title,created_at,updated_at) VALUES(?,?,?,?)", (uid,'Hello','now','now')).lastrowid
    mid = con.execute("INSERT INTO messages(user_id,conversation_id,role,text,created_at) VALUES(?,?,?,?,?)", (uid,cid,'user','hello','now')).lastrowid
    memid = con.execute("INSERT INTO memories(user_id,type,text,created_at,updated_at) VALUES(?,?,?,?,?)", (uid,'preference','likes music','now','now')).lastrowid
    con.execute("INSERT INTO memory_events(memory_id,user_id,event_type,created_at) VALUES(?,?,?,?)", (memid,uid,'created','now'))
    con.execute("INSERT INTO risk_events(user_id,conversation_id,message_id,level,created_at) VALUES(?,?,?,?,?)", (uid,cid,mid,'low','now'))
    con.execute("INSERT INTO safety_events(user_id,conversation_id,message_id,stage,result,created_at) VALUES(?,?,?,?,?,?)", (uid,cid,mid,'input','allowed','now'))
    con.commit()

    assert con.execute('SELECT COUNT(*) FROM users').fetchone()[0] == 1
    assert con.execute('SELECT COUNT(*) FROM messages').fetchone()[0] == 1
    assert con.execute('SELECT COUNT(*) FROM memories').fetchone()[0] == 1
    assert con.execute('SELECT COUNT(*) FROM memory_events').fetchone()[0] == 1
    assert con.execute('SELECT COUNT(*) FROM risk_events').fetchone()[0] == 1
    assert con.execute('SELECT COUNT(*) FROM safety_events').fetchone()[0] == 1

    # Verify cascade deletion is working across user-owned state.
    con.execute('DELETE FROM users WHERE id=?', (uid,))
    con.commit()
    for table in expected - {'schema_meta', 'provider_usage', 'provider_events'}:
        count = con.execute(f'SELECT COUNT(*) FROM {table}').fetchone()[0]
        if count:
            raise SystemExit(f'Cascade cleanup failed for {table}: {count}')

    print('SQLite schema integration test: PASS')
    print(f'Tables validated: {len(expected)}')
    print('Foreign-key cascade test: PASS')
