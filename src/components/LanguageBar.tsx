import { useState } from 'react';
import { Globe, Loader2 } from 'lucide-react';
import { LANGUAGE_PRESETS, useLanguage } from '../i18n/translations';

export function LanguageBar() {
  const { language, isTranslating, translateError, setLanguage, t } = useLanguage();
  const [customLang, setCustomLang] = useState('');
  const [showCustom, setShowCustom] = useState(false);

  const handleCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customLang.trim()) return;
    await setLanguage(customLang.trim());
    setShowCustom(false);
    setCustomLang('');
  };

  const quickPresets = LANGUAGE_PRESETS.slice(0, 6);
  const morePresets = LANGUAGE_PRESETS.slice(6);

  return (
    <div className="no-print bg-[#EEF1F5] border-b border-[#DCE2EA]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="inline-flex items-center gap-1.5 text-[#4B5563] font-medium me-1 whitespace-nowrap shrink-0">
            <Globe className="w-3.5 h-3.5 text-[#1E3A5F]" aria-hidden="true" />
            {t('lang_label')}:
          </span>
          {quickPresets.map((preset) => {
            const active = language.toLowerCase() === preset.code.toLowerCase();
            return (
              <button
                key={preset.code}
                type="button"
                disabled={isTranslating}
                onClick={() => void setLanguage(preset.code)}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#1E3A5F] text-white'
                    : 'text-[#374151] hover:bg-white hover:text-[#111827]'
                }`}
              >
                {preset.nativeLabel}
              </button>
            );
          })}
          <select
            aria-label="More languages"
            value={
              morePresets.some((p) => p.code.toLowerCase() === language.toLowerCase())
                ? language
                : ''
            }
            disabled={isTranslating}
            onChange={(e) => {
              if (e.target.value) void setLanguage(e.target.value);
            }}
            className="px-2 py-1 rounded-md bg-white border border-[#DCE2EA] text-[#1F2937] text-xs font-medium cursor-pointer"
          >
            <option value="">More...</option>
            {morePresets.map((p) => (
              <option key={p.code} value={p.code}>
                {p.nativeLabel} ({p.label})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setShowCustom((v) => !v)}
            className="px-2.5 py-1 text-[#1E3A5F] font-medium hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            + Any Language
          </button>
        </div>

        <div className="flex items-center gap-2">
          {isTranslating && (
            <span className="inline-flex items-center gap-1.5 text-[#1E3A5F] font-medium whitespace-nowrap">
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              {t('lang_translating')}
            </span>
          )}
          {translateError && (
            <span className="text-[#B91C1C] font-medium">{translateError}</span>
          )}
          {!isTranslating &&
            !LANGUAGE_PRESETS.some((p) => p.code.toLowerCase() === language.toLowerCase()) && (
              <span className="text-[#1E3A5F] font-medium whitespace-nowrap">{language}</span>
            )}
        </div>
      </div>

      {showCustom && (
        <form
          onSubmit={handleCustomSubmit}
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-2.5 flex items-center gap-2"
        >
          <input
            type="text"
            value={customLang}
            onChange={(e) => setCustomLang(e.target.value)}
            placeholder={t('lang_custom_placeholder')}
            className="flex-1 max-w-md px-3 py-1.5 text-xs bg-white border border-[#DCE2EA] rounded-md text-[#111827]"
            autoFocus
          />
          <button
            type="submit"
            disabled={isTranslating || !customLang.trim()}
            className="px-3 py-1.5 text-xs font-medium bg-[#1E3A5F] text-white rounded-md hover:bg-[#162C49] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t('lang_apply')}
          </button>
        </form>
      )}
    </div>
  );
}
