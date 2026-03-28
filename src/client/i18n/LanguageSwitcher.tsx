import { LOCALES, type Locale } from "./messages";
import { useI18n } from "./context";

export function LanguageSwitcher({
  className = "",
  compact = false,
}: {
  className?: string;
  /** Dock mode: select only, label via aria. */
  compact?: boolean;
}) {
  const { locale, setLocale, t } = useI18n();
  const select = (
    <select
      className="langSwitcherSelect"
      value={locale}
      aria-label={t("lang.label")}
      onChange={(e) => setLocale(e.target.value as Locale)}
    >
      {LOCALES.map((loc) => (
        <option key={loc} value={loc}>
          {t(loc === "en" ? "lang.en" : "lang.fr")}
        </option>
      ))}
    </select>
  );
  if (compact) {
    return <div className={`langSwitcher ${className}`.trim()}>{select}</div>;
  }
  return (
    <label className={`langSwitcher ${className}`.trim()}>
      <span className="langSwitcherLabel">{t("lang.label")}</span>
      {select}
    </label>
  );
}
