import React from 'react';
import { useTranslation } from '../lib/i18n';
import { disclaimerService } from '../lib/disclaimer';
import { LogoMark } from './icons';

interface DisclaimerModalProps {
  onAccept: () => void;
}

/**
 * Disclaimer Modal Component (PRD §4.1, Chunk 0)
 * - Version-stamped acceptance
 * - Shows on first run and version bumps
 * - Both locales/themes support
 * - About reopen capability
 */
export function DisclaimerModal({ onAccept }: DisclaimerModalProps) {
  const { t } = useTranslation();
  const version = disclaimerService.getVersion();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-lg animate-rise p-4">
        <div className="rounded-xl border border-pine-700 bg-pine-900 shadow-2xl">
          {/* Header */}
          <div className="flex items-center gap-3 border-b border-pine-700 px-6 py-4">
            <LogoMark size={32} />
            <div>
              <h2 className="text-lg font-bold text-paper">{t('disclaimer.title')}</h2>
              <p className="text-xs font-mono text-pine-400">
                {t('disclaimer.version')} {version}
              </p>
            </div>
          </div>

          {/* Content */}
          <div className="px-6 py-5">
            <div className="prose prose-invert max-w-none">
              <p className="text-sm leading-relaxed text-pine-200">
                {t('disclaimer.content')}
              </p>
              
              <div className="mt-4 rounded-lg border border-pine-700 bg-pine-950/50 p-4">
                <h3 className="mb-2 text-sm font-semibold text-gold-400">
                  {t('disclaimer.about')}
                </h3>
                <ul className="space-y-1 text-xs text-pine-300">
                  <li>• TAPAK Recruitment Tracker</li>
                  <li>• Authorized users only</li>
                  <li>• Data protection compliant</li>
                  <li>• Secure storage</li>
                </ul>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex justify-end gap-3 border-t border-pine-700 px-6 py-4">
            <button
              onClick={onAccept}
              className="rounded-lg bg-gold-500 px-5 py-2.5 font-semibold text-pine-950 transition-all hover:bg-gold-400 active:scale-[0.98]"
            >
              {t('disclaimer.accept')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Disclaimer Modal Wrapper with service integration
 */
export function DisclaimerModalWrapper() {
  const { t } = useTranslation();
  const [show, setShow] = React.useState(false);

  React.useEffect(() => {
    if (disclaimerService.shouldShow()) {
      setShow(true);
    }
  }, []);

  const handleAccept = () => {
    disclaimerService.accept();
    setShow(false);
  };

  if (!show) return null;

  return <DisclaimerModal onAccept={handleAccept} />;
}
