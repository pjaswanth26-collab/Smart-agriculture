export const LANGUAGES = [
  { code: 'en', label: 'English', speech: 'en-IN' },
  { code: 'kn', label: 'ಕನ್ನಡ (Kannada)', speech: 'kn-IN' },
  { code: 'te', label: 'తెలుగు (Telugu)', speech: 'te-IN' },
  { code: 'hi', label: 'हिन्दी (Hindi)', speech: 'hi-IN' },
  { code: 'ta', label: 'தமிழ் (Tamil)', speech: 'ta-IN' },
  { code: 'mr', label: 'मराठी (Marathi)', speech: 'mr-IN' },
  { code: 'as', label: 'অসমীয়া (Assamese)', speech: 'as-IN' },
  { code: 'bn', label: 'বাংলা (Bengali)', speech: 'bn-IN' },
  { code: 'brx', label: 'बर’ (Bodo)', speech: 'brx-IN' },
  { code: 'doi', label: 'डोगरी (Dogri)', speech: 'doi-IN' },
  { code: 'gu', label: 'ગુજરાતી (Gujarati)', speech: 'gu-IN' },
  { code: 'ks', label: 'کٲشُر (Kashmiri)', speech: 'ks-IN' },
  { code: 'kok', label: 'कोंकणी (Konkani)', speech: 'kok-IN' },
  { code: 'mai', label: 'मैथिली (Maithili)', speech: 'mai-IN' },
  { code: 'ml', label: 'മലയാളം (Malayalam)', speech: 'ml-IN' },
  { code: 'mni', label: 'ꯃꯤꯇꯩ ꯂꯣꯟ (Manipuri)', speech: 'mni-IN' },
  { code: 'ne', label: 'नेपाली (Nepali)', speech: 'ne-IN' },
  { code: 'or', label: 'ଓଡ଼ିଆ (Odia)', speech: 'or-IN' },
  { code: 'pa', label: 'ਪੰਜਾਬੀ (Punjabi)', speech: 'pa-IN' },
  { code: 'sa', label: 'संस्कृतम् (Sanskrit)', speech: 'sa-IN' },
  { code: 'sat', label: 'ᱥᱟᱱᱛᱟᱲᱤ (Santali)', speech: 'sat-IN' },
  { code: 'sd', label: 'سنڌي (Sindhi)', speech: 'sd-IN' },
  { code: 'ur', label: 'اردو (Urdu)', speech: 'ur-IN' },
]

const defaultPreference = { language: 'en', microphoneLanguage: 'en' }

export function getAssistantLanguage(code) {
  return LANGUAGES.find(item => item.code === code || item.speech === code)
}

function preferenceKey(storage) {
  const user = JSON.parse(storage.getItem('user') || 'null')
  return `agronexa:assistant-language:${user?.id ?? 'device'}`
}

export function readLanguagePreference(storage) {
  try {
    storage ??= globalThis.localStorage
    const saved = JSON.parse(storage.getItem(preferenceKey(storage)) || 'null')
    const language = getAssistantLanguage(saved?.language)?.code
    const microphoneLanguage = getAssistantLanguage(saved?.microphoneLanguage)?.code
    if (saved?.language === 'auto') return { language: 'auto', microphoneLanguage: microphoneLanguage || 'en' }
    if (language) return { language, microphoneLanguage: language }
  } catch { /* The assistant works when storage is blocked or invalid. */ }
  return defaultPreference
}

export function saveLanguagePreference(preference, storage) {
  try {
    storage ??= globalThis.localStorage
    storage.setItem(preferenceKey(storage), JSON.stringify(preference))
  } catch { /* Continue using the selected language for this visit. */ }
}

