/**
 * One place for the privacy wording, so the UI cannot drift into claiming "no external requests".
 * Accurate scope: the ledger stays local. The app can still make a few optional external requests.
 */
export const PRIVACY_LEDGER = 'Your financial ledger (transactions, budgets, categories) stays in this browser. It is never sent to a server. There are no accounts.';
export const PRIVACY_MODEL = 'Optional hand recognition: the MediaPipe runtime is served from this app, but the hand model file (about 8 MB) is downloaded from storage.googleapis.com (Google Cloud Storage) the first time you use the camera. That request carries no ledger data.';
export const PRIVACY_SPEECH = 'Optional voice input uses your browser\'s speech recognition. Depending on the browser, your voice may be processed by the browser vendor\'s speech service. Debt Goblin does not record or store audio.';
export const PRIVACY_PERMISSIONS = 'The camera and microphone work only after you tick a consent box, press a button and allow the browser permission prompt. Video is analyzed live and never recorded or stored. Typed and button alternatives always work.';
export const PRIVACY_FILES = 'CSV files are read in this browser. The file is not uploaded.';
export const PRIVACY_LOCATION = 'Locations are optional text you type or import. There is no GPS and no tracking. Location text stays in this browser with your ledger, and the Haunted Atlas draws its globe and looks up places from map data bundled with the app (Natural Earth). No merchant, location or money data is sent to any map or geocoding service.';
