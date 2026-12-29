// Textos da interface. O Windows informa o idioma em cada mensagem; as traduções ficam em i18n/strings.txt.
import S, { LANGS } from './strings.js';
const LOCALE = { en: 'en-US', pt: 'pt-BR', es: 'es-ES', it: 'it-IT', de: 'de-DE', zh: 'zh-CN', ja: 'ja-JP', ko: 'ko-KR', ru: 'ru-RU' };
const DATE = { en: 'm/d/yyyy', de: 'dd.mm.yyyy', ru: 'dd.mm.yyyy', zh: 'yyyy/m/d', ja: 'yyyy/mm/dd', ko: 'yyyy-mm-dd' };
export const NAMES = { en: 'English', pt: 'Português', es: 'Español', it: 'Italiano', de: 'Deutsch', zh: '简体中文', ja: '日本語', ko: '한국어', ru: 'Русский' };
export let lang = 'en', locale = 'en-US', dateFormat = DATE.en; let at = 0;
export function setLang(l) {
  if (!LANGS.includes(l)) l = 'en'; if (l === lang && document.documentElement.lang === locale) return false;
  lang = l; at = LANGS.indexOf(l); locale = LOCALE[l]; dateFormat = DATE[l] || 'dd/mm/yyyy'; document.documentElement.lang = locale; return true;
}
export const num = (n, max = 0) => n.toLocaleString(locale, { maximumFractionDigits: max });
export function t(k, v = {}) {
  const row = S[k]; if (!row) return k; const p = row[at].split(' | '), s = p.length > 1 && v.n !== 1 ? p[1] : p[0];
  return s.replace(/\{(\w+)\}/g, (_, x) => typeof v[x] === 'number' ? num(v[x]) : v[x] ?? '');
}
export const pick = v => v && typeof v === 'object' ? String(v[lang] ?? v.en ?? Object.values(v)[0] ?? '') : String(v ?? '');   // texto simples ou { en: '…', pt: '…' }
