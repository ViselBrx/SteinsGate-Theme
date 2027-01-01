import * as vscode from 'vscode';

type Language = 'auto' | 'en' | 'pt-br' | 'es';
type Bundle = Record<string, string>;

const bundles: Record<Exclude<Language, 'auto'>, Bundle> = {
  en: require('../l10n/bundle.l10n.json') as Bundle,
  'pt-br': require('../l10n/bundle.l10n.pt-br.json') as Bundle,
  es: require('../l10n/bundle.l10n.es.json') as Bundle
};

function activeLanguage(): Exclude<Language, 'auto'> {
  const selected = vscode.workspace.getConfiguration('steinsGate').get<Language>('language', 'auto');
  if (selected === 'en' || selected === 'pt-br' || selected === 'es') return selected;
  const systemLanguage = vscode.env.language.toLowerCase();
  if (systemLanguage.startsWith('pt')) return 'pt-br';
  if (systemLanguage.startsWith('es')) return 'es';
  return 'en';
}

export function currentLanguageTag(): string {
  const selected = vscode.workspace.getConfiguration('steinsGate').get<Language>('language', 'auto');
  if (selected !== 'auto') return selected;
  return activeLanguage();
}

export function t(message: string, ...args: Array<string | number>): string {
  const translated = bundles[activeLanguage()][message] ?? message;
  return translated.replace(/\{(\d+)\}/g, (placeholder, index: string) => {
    const value = args[Number(index)];
    return value === undefined ? placeholder : String(value);
  });
}
