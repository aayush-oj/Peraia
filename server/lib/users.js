const { getDb } = require('../services/db');
const { normalizeProfile } = require('../services/praya');
const { parseJson } = require('./json');

function toUser(row) {
  if (!row) return null;
  const interests = parseJson(row.interests_json, parseJson(row.profile_json, {})?.interests || []);
  const onboarding = parseJson(row.onboarding_json, { completed: false });
  const personalization = parseJson(row.personalization_json, parseJson(row.profile_json, {})?.personalization || {});

  return {
    id: String(row.id),
    email: row.email,
    profile: normalizeProfile({
      name: row.profile_name ?? parseJson(row.profile_json, {})?.name,
      language: row.profile_language ?? parseJson(row.profile_json, {})?.language,
      interests: Array.isArray(interests) ? interests : [],
      communicationStyle: row.communication_style ?? parseJson(row.profile_json, {})?.communicationStyle,
      companionshipGoals: row.companionship_goals ?? parseJson(row.profile_json, {})?.companionshipGoals,
      notifications: row.notifications === undefined ? parseJson(row.profile_json, {})?.notifications : Boolean(row.notifications),
      proactiveCheckIns: row.proactive_check_ins === undefined ? parseJson(row.profile_json, {})?.proactiveCheckIns : Boolean(row.proactive_check_ins),
      quietMode: row.quiet_mode === undefined ? parseJson(row.profile_json, {})?.quietMode : Boolean(row.quiet_mode),
      meetingMode: row.meeting_mode === undefined ? parseJson(row.profile_json, {})?.meetingMode : Boolean(row.meeting_mode),
      studyMode: row.study_mode === undefined ? parseJson(row.profile_json, {})?.studyMode : Boolean(row.study_mode),
      sleepMode: row.sleep_mode === undefined ? parseJson(row.profile_json, {})?.sleepMode : Boolean(row.sleep_mode),
      quietHours: row.quiet_hours ?? parseJson(row.profile_json, {})?.quietHours,
      personalization,
    }),
    onboarding,
    createdAt: row.created_at,
  };
}

const USER_SELECT = `
  SELECT u.*,
         p.name AS profile_name,
         p.language AS profile_language,
         p.interests_json,
         p.communication_style,
         p.companionship_goals,
         p.personalization_json,
         pref.notifications,
         pref.proactive_check_ins,
         pref.quiet_mode,
         pref.meeting_mode,
         pref.study_mode,
         pref.sleep_mode,
         pref.quiet_hours
  FROM users u
  LEFT JOIN user_profiles p ON p.user_id = u.id
  LEFT JOIN user_preferences pref ON pref.user_id = u.id
`;

async function findUserById(id) {
  return getDb().get(`${USER_SELECT} WHERE u.id=?`, Number(id));
}

async function findUserByEmail(email) {
  return getDb().get(`${USER_SELECT} WHERE u.email=?`, email);
}

module.exports = { toUser, findUserById, findUserByEmail };
