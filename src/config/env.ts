export interface EnvVarRequirement {
  key: 'VITE_MAPY_COM_API_KEY' | 'VITE_GOOGLE_MAPS_API_KEY';
  label: string;
  description: string;
  docsUrl: string;
}

const readEnv = (value: string | undefined): string => (value ?? '').trim();

export const env = {
  mapyApiKey: readEnv(import.meta.env.VITE_MAPY_COM_API_KEY),
  googleMapsApiKey: readEnv(import.meta.env.VITE_GOOGLE_MAPS_API_KEY),
  firebase: {
    apiKey: readEnv(import.meta.env.VITE_FIREBASE_API_KEY),
    authDomain: readEnv(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN),
    projectId: readEnv(import.meta.env.VITE_FIREBASE_PROJECT_ID),
    storageBucket: readEnv(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET),
    messagingSenderId: readEnv(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID),
    appId: readEnv(import.meta.env.VITE_FIREBASE_APP_ID),
  },
} as const;

const REQUIRED_ENV_VARS: EnvVarRequirement[] = [
  {
    key: 'VITE_MAPY_COM_API_KEY',
    label: 'Mapy.com REST API klíč',
    description: 'Slouží k vykreslování 2D mapových podkladů (vrstva basic) v hádací mapě a vyhodnocení.',
    docsUrl: 'https://developer.mapy.com/',
  },
  {
    key: 'VITE_GOOGLE_MAPS_API_KEY',
    label: 'Google Maps Embed API klíč',
    description: 'Slouží k zobrazení 360° panoramat Google Street View na hlavní obrazovce.',
    docsUrl: 'https://console.cloud.google.com/apis/library/maps-embed-backend.googleapis.com',
  },
];

export function getMissingEnvVars(): EnvVarRequirement[] {
  return REQUIRED_ENV_VARS.filter((item) => {
    if (item.key === 'VITE_MAPY_COM_API_KEY') return !env.mapyApiKey;
    if (item.key === 'VITE_GOOGLE_MAPS_API_KEY') return !env.googleMapsApiKey;
    return false;
  });
}
