import { useState } from 'react';
import { X, Save, LogOut, Loader2, Mail } from 'lucide-react';
import type { ArtisanProfile, BuyerInquiry } from '../types';
import { useLanguage } from '../i18n/translations';

interface AccountModalProps {
  profile: ArtisanProfile;
  email?: string;
  emailVerified?: boolean;
  onResendVerification?: () => Promise<void>;
  onRefreshVerification?: () => Promise<boolean>;
  inquiries: BuyerInquiry[];
  onSaveProfile: (next: Omit<ArtisanProfile, 'uid'>) => Promise<void>;
  onSignOut?: () => Promise<void>;
  onClose: () => void;
}

export function AccountModal({
  profile,
  email,
  emailVerified = true,
  onResendVerification,
  onRefreshVerification,
  inquiries,
  onSaveProfile,
  onSignOut,
  onClose,
}: AccountModalProps) {
  const { t, language } = useLanguage();
  const [form, setForm] = useState<Omit<ArtisanProfile, 'uid'>>({
    displayName: profile.displayName,
    shopName: profile.shopName,
    originState: profile.originState,
    originDistrict: profile.originDistrict,
    craftSpecialty: profile.craftSpecialty,
    preferredLanguage: profile.preferredLanguage || language,
    whatsappNumber: profile.whatsappNumber,
  });
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [saveErr, setSaveErr] = useState<string | null>(null);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    setSaveErr(null);
    try {
      await onSaveProfile(form);
      setSavedMsg('Profile saved.');
    } catch (err) {
      setSaveErr(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Artisan account settings"
    >
      <div className="bg-white border border-[#DCE2EA] rounded-2xl max-w-lg w-full max-h-[88vh] overflow-y-auto p-6 space-y-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-[#111827]">{t('btn_account')}</h2>
            <p className="text-xs text-[#64748B]">{email || 'Saved locally in this browser'}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-[#EEF1F5] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {email && !emailVerified && (
          <div className="p-3.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E] space-y-2">
            <p className="font-medium leading-relaxed">
              Your email address is not verified yet. Please click the verification link sent to{' '}
              <span className="font-semibold">{email}</span> to enable cloud saves and live publishing.
            </p>
            <div className="flex flex-wrap gap-2">
              {onRefreshVerification && (
                <button
                  type="button"
                  disabled={verifyBusy}
                  onClick={() => {
                    setVerifyBusy(true);
                    setVerifyMsg(null);
                    void onRefreshVerification()
                      .then((ok) =>
                        setVerifyMsg(
                          ok
                            ? 'Email verified! Cloud saves are now active.'
                            : 'Not verified yet. Open the link in your email inbox first.'
                        )
                      )
                      .catch((err) =>
                        setVerifyMsg(err instanceof Error ? err.message : 'Unable to check status.')
                      )
                      .finally(() => setVerifyBusy(false));
                  }}
                  className="px-3 py-1.5 font-semibold bg-[#92400E] text-white rounded-lg hover:bg-[#78350F] disabled:opacity-50 cursor-pointer"
                >
                  I have verified
                </button>
              )}
              {onResendVerification && (
                <button
                  type="button"
                  disabled={verifyBusy}
                  onClick={() => {
                    setVerifyBusy(true);
                    setVerifyMsg(null);
                    void onResendVerification()
                      .then(() => setVerifyMsg('Verification email sent. Check your inbox and spam folder.'))
                      .catch((err) =>
                        setVerifyMsg(err instanceof Error ? err.message : 'Unable to send email.')
                      )
                      .finally(() => setVerifyBusy(false));
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold bg-white border border-[#FCD34D] text-[#92400E] rounded-lg hover:bg-[#FEF3C7] disabled:opacity-50 cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                  Resend email
                </button>
              )}
            </div>
            {verifyMsg && <p className="text-[11px] font-medium">{verifyMsg}</p>}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1 text-xs font-medium text-[#374151]">
              Artisan Name
              <input
                type="text"
                required
                value={form.displayName}
                onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE2EA] rounded-lg"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-[#374151]">
              Workshop / Collective
              <input
                type="text"
                value={form.shopName}
                onChange={(e) => setForm({ ...form, shopName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE2EA] rounded-lg"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-[#374151]">
              State
              <input
                type="text"
                value={form.originState}
                onChange={(e) => setForm({ ...form, originState: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE2EA] rounded-lg"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-[#374151]">
              District / Cluster
              <input
                type="text"
                value={form.originDistrict}
                onChange={(e) => setForm({ ...form, originDistrict: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#DCE2EA] rounded-lg"
              />
            </label>
            <label className="block sm:col-span-2 space-y-1 text-xs font-medium text-[#374151]">
              Private WhatsApp Number (never shown publicly)
              <input
                type="tel"
                value={form.whatsappNumber}
                onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
                placeholder="+91 98..."
                className="w-full px-3 py-2 text-sm border border-[#DCE2EA] rounded-lg font-mono"
              />
            </label>
          </div>
          {saveErr && <p className="text-xs font-medium text-[#B91C1C]">{saveErr}</p>}
          {savedMsg && <p className="text-xs font-medium text-[#15803D]">{savedMsg}</p>}
          <div className="flex items-center justify-between pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold bg-[#1E3A5F] text-white rounded-lg hover:bg-[#162C49] disabled:opacity-50 cursor-pointer"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Save Profile
            </button>
            {onSignOut && (
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#B91C1C] hover:underline cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                {t('btn_sign_out')}
              </button>
            )}
          </div>
        </form>

        <div className="pt-4 border-t border-[#DCE2EA] space-y-2.5">
          <h3 className="text-sm font-semibold text-[#111827]">
            Received B2B Buyer Inquiries ({inquiries.length})
          </h3>
          {inquiries.length === 0 ? (
            <p className="text-xs text-[#64748B]">
              No buyer inquiries yet. Publish a product to the shared storefront to receive wholesale leads.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-48 overflow-y-auto">
              {inquiries.map((inq) => (
                <div key={inq.id} className="p-3 rounded-lg bg-[#F8F9FA] border border-[#DCE2EA] text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="font-semibold text-[#111827]">
                      {inq.buyerName}
                      {inq.buyerCompany ? ` · ${inq.buyerCompany}` : ''}
                    </span>
                    <span className="font-mono text-[#1E3A5F]">Qty {inq.quantity}</span>
                  </div>
                  <p className="text-[#374151]">{inq.message}</p>
                  <p className="text-[#64748B]">Contact: {inq.buyerContact}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
