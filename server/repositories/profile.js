const { getDb } = require('../services/db');
const { normalizeProfile } = require('../services/praya');
const { parseJson } = require('../lib/json');
const { findUserById, toUser } = require('../lib/users');

async function updateProfile(userId, input) {
  const profile = normalizeProfile(input || {});
  const now = new Date().toISOString();
  const answers = {
    name: profile.name,
    language: profile.language,
    interests: profile.interests,
    communicationStyle: profile.communicationStyle,
    companionshipGoals: profile.companionshipGoals,
    personalization: profile.personalization,
  };
  const id = Number(userId);

  await getDb().run('BEGIN');
  try {
    await getDb().run(
      `UPDATE users SET profile_json=?,onboarding_json=?,updated_at=? WHERE id=?`,
      JSON.stringify(profile),
      JSON.stringify({ completed: true, answers, completedAt: now }),
      now,
      id,
    );

    await getDb().run(
      `INSERT INTO user_profiles(user_id,name,language,interests_json,communication_style,companionship_goals,personalization_json,created_at,updated_at)
       VALUES(?,?,?,?,?,?,?,?,?)
       ON CONFLICT(user_id) DO UPDATE SET name=excluded.name,language=excluded.language,interests_json=excluded.interests_json,
       communication_style=excluded.communication_style,companionship_goals=excluded.companionship_goals,personalization_json=excluded.personalization_json,updated_at=excluded.updated_at`,
      id, profile.name, profile.language, JSON.stringify(profile.interests), profile.communicationStyle, profile.companionshipGoals, JSON.stringify(profile.personalization || {}), now, now,
    );

    await getDb().run(
      `INSERT INTO user_preferences(user_id,notifications,proactive_check_ins,quiet_mode,meeting_mode,study_mode,sleep_mode,quiet_hours,updated_at)
       VALUES(?,?,?,?,?,?,?,?,?)
       ON CONFLICT(user_id) DO UPDATE SET notifications=excluded.notifications,proactive_check_ins=excluded.proactive_check_ins,
       quiet_mode=excluded.quiet_mode,meeting_mode=excluded.meeting_mode,study_mode=excluded.study_mode,sleep_mode=excluded.sleep_mode,
       quiet_hours=excluded.quiet_hours,updated_at=excluded.updated_at`,
      id,
      profile.notifications ? 1 : 0,
      profile.proactiveCheckIns ? 1 : 0,
      profile.quietMode ? 1 : 0,
      profile.meetingMode ? 1 : 0,
      profile.studyMode ? 1 : 0,
      profile.sleepMode ? 1 : 0,
      profile.quietHours,
      now,
    );

    await getDb().run(
      `INSERT INTO user_onboarding(user_id,completed,answers_json,completed_at)
       VALUES(?,?,?,?)
       ON CONFLICT(user_id) DO UPDATE SET completed=excluded.completed,answers_json=excluded.answers_json,completed_at=excluded.completed_at`,
      id, 1, JSON.stringify(answers), now,
    );

    await getDb().run('COMMIT');
  } catch (error) {
    await getDb().run('ROLLBACK');
    throw error;
  }

  return toUser(await findUserById(id));
}

function profileFromUser(row) {
  if (row?.profile_name !== undefined) {
    return {
      name: row.profile_name || '',
      language: row.profile_language || 'English',
      interests: parseJson(row.interests_json, []),
      communicationStyle: row.communication_style || 'warm and natural',
      companionshipGoals: row.companionship_goals || '',
      notifications: Boolean(row.notifications ?? 1),
      proactiveCheckIns: Boolean(row.proactive_check_ins ?? 1),
      quietMode: Boolean(row.quiet_mode ?? 0),
      meetingMode: Boolean(row.meeting_mode ?? 0),
      studyMode: Boolean(row.study_mode ?? 0),
      sleepMode: Boolean(row.sleep_mode ?? 0),
      quietHours: row.quiet_hours || '22:00-07:00',
    };
  }
  return parseJson(row?.profile_json, {});
}


async function updateOnboardingDraft(userId, draft, step) {
  const id = Number(userId);
  const now = new Date().toISOString();
  const row = await findUserById(id);
  if (!row) throw new Error('User not found');
  const existing = parseJson(row.onboarding_json, { completed: false, answers: {} });
  const answers = { ...(existing.answers || {}), ...(draft || {}), step };
  await getDb().run(
    `INSERT INTO user_onboarding(user_id,completed,answers_json,completed_at) VALUES(?,?,?,NULL)
     ON CONFLICT(user_id) DO UPDATE SET answers_json=excluded.answers_json`,
    id, existing.completed ? 1 : 0, JSON.stringify(answers),
  );
  return { step, answers, savedAt: now };
}

module.exports = { updateProfile, updateOnboardingDraft, profileFromUser };
