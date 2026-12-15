import { getSavedLanguage, getTranslation } from '../../i18n/translations.js';

export default function StatusBadge({ status }) {
  const key = status.toLowerCase().replaceAll(' ', '-');
  return <span className={`status-badge status-${key}`}><i />{getTranslation(getSavedLanguage(), status)}</span>;
}
