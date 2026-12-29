import demoNotebooks from './demoNotebooks.json';

export const SAMPLE_NOTEBOOK = demoNotebooks.en;
export const SAMPLE_NOTEBOOK_HINGLISH = demoNotebooks.hinglish;

export function getDemoNotebook(language = 'en') {
  return language === 'hinglish' ? SAMPLE_NOTEBOOK_HINGLISH : SAMPLE_NOTEBOOK;
}
