// Messages personnalisables du portail client (français / anglais).
export const DEFAULT_CLIENT_MESSAGES = {
  fr: {
    welcome: 'Bienvenue dans la présentation de votre projet. Explorez la maquette, commentez et validez les étapes.',
    consent: 'Je confirme avoir pris connaissance de la maquette et j’autorise sa validation.',
    offline: 'Vous consultez la dernière version enregistrée, hors ligne.'
  },
  en: {
    welcome: 'Welcome to the presentation of your project. Explore the model, comment and approve each step.',
    consent: 'I confirm I have reviewed the model and I authorise its validation.',
    offline: 'You are viewing the last saved version, offline.'
  }
} as const;

export type ClientLang = 'fr' | 'en';
export type ClientMessageOverrides = { fr?: { welcome?: string }; en?: { welcome?: string } } | null | undefined;

export function portalMessages(
  lang: string,
  overrides?: ClientMessageOverrides
): { welcome: string; consent: string; offline: string } {
  const l: ClientLang = lang === 'en' ? 'en' : 'fr';
  const base = DEFAULT_CLIENT_MESSAGES[l];
  const custom = l === 'fr' ? overrides?.fr?.welcome : overrides?.en?.welcome;
  return {
    welcome: (custom && custom.trim()) || base.welcome,
    consent: base.consent,
    offline: base.offline
  };
}
