import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import {
  FiSave,
  FiSliders,
  FiShield,
  FiAlertTriangle,
  FiMail,
  FiPhone,
  FiGlobe,
  FiCreditCard,
  FiClock,
  FiLink,
  FiCheckCircle,
} from 'react-icons/fi';
import { fetchSystemSettingsApi, updateSystemSettingsApi } from '../services/adminService';
import { Skeleton } from '../components/Skeleton';
import toast from 'react-hot-toast';

export const Settings = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const { register, handleSubmit, reset, watch, setValue } = useForm({
    defaultValues: {
      platformName: 'CRAVITI',
      supportEmail: 'support@craviti.com',
      supportPhone: '+91 98765 43210',
      platformWebsite: 'https://craviti.com',
      subscriptionPriceYearly: 699,
      trialPeriodDays: 14,
      maintenanceMode: false,
      termsOfServiceLink: 'https://craviti.com/terms',
      privacyPolicyLink: 'https://craviti.com/privacy',
      refundPolicyLink: 'https://craviti.com/refund',
    },
  });

  const maintenanceMode = watch('maintenanceMode');

  useEffect(() => {
    let isMounted = true;
    const loadSettings = async () => {
      try {
        setLoading(true);
        const res = await fetchSystemSettingsApi();
        if (isMounted && res?.success && res.data?.settings) {
          const s = res.data.settings;
          reset({
            platformName: s.platformName || 'CRAVITI',
            supportEmail: s.supportEmail || 'support@craviti.com',
            supportPhone: s.supportPhone || '+91 98765 43210',
            platformWebsite: s.platformWebsite || 'https://craviti.com',
            subscriptionPriceYearly: s.subscriptionPriceYearly || 699,
            trialPeriodDays: s.trialPeriodDays || 14,
            maintenanceMode: Boolean(s.maintenanceMode),
            termsOfServiceLink: s.termsOfServiceLink || 'https://craviti.com/terms',
            privacyPolicyLink: s.privacyPolicyLink || 'https://craviti.com/privacy',
            refundPolicyLink: s.refundPolicyLink || 'https://craviti.com/refund',
          });
        }
      } catch (err) {
        console.error('Failed to load system settings:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadSettings();
    return () => {
      isMounted = false;
    };
  }, [reset]);

  const onSubmit = async (formData) => {
    try {
      setSaving(true);
      const res = await updateSystemSettingsApi({
        ...formData,
        subscriptionPriceYearly: Number(formData.subscriptionPriceYearly) || 699,
        trialPeriodDays: Number(formData.trialPeriodDays) || 14,
      });

      if (res?.success) {
        toast.success('Platform configuration saved successfully!');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update platform settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Title */}
      <div>
        <h1 className="text-xl sm:text-2xl font-black text-[#0F172A] tracking-tight">
          Platform Settings & Configuration
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Configure global platform parameters, contact information, subscription pricing, and policy references.
        </p>
      </div>

      {loading ? (
        <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
          {/* General Platform Configuration */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-6 space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-sm font-black text-[#0F172A] uppercase tracking-wider">
                Platform Identity & Support Contact
              </h2>
              <p className="text-[11px] text-slate-400">Public metadata and official communication channels</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Platform Name</label>
                <input
                  type="text"
                  {...register('platformName', { required: true })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:bg-white focus:outline-none focus:border-blue-600 transition-all"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Platform Website URL</label>
                <div className="relative">
                  <FiGlobe className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
                  <input
                    type="url"
                    {...register('platformWebsite')}
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:bg-white focus:outline-none focus:border-blue-600 transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Platform Support Email</label>
                <div className="relative">
                  <FiMail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
                  <input
                    type="email"
                    {...register('supportEmail', { required: true })}
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:bg-white focus:outline-none focus:border-blue-600 transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Support Phone</label>
                <div className="relative">
                  <FiPhone className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
                  <input
                    type="text"
                    {...register('supportPhone')}
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:bg-white focus:outline-none focus:border-blue-600 transition-all"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* SaaS Business Model & Pricing */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-6 space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-sm font-black text-[#0F172A] uppercase tracking-wider">
                SaaS Subscription & Free Trial Policy
              </h2>
              <p className="text-[11px] text-slate-400">Yearly software license charge and initial onboarding trial duration</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Subscription Price (₹ / Year)</label>
                <div className="relative">
                  <FiCreditCard className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
                  <input
                    type="number"
                    {...register('subscriptionPriceYearly', { required: true })}
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-black font-mono focus:bg-white focus:outline-none focus:border-blue-600 transition-all"
                  />
                </div>
                <span className="text-[10px] text-slate-400 mt-1 block">Default: ₹699 / Year. Zero commission on customer transactions.</span>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Trial Period Duration (Days)</label>
                <div className="relative">
                  <FiClock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
                  <input
                    type="number"
                    {...register('trialPeriodDays', { required: true })}
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-black font-mono focus:bg-white focus:outline-none focus:border-blue-600 transition-all"
                  />
                </div>
                <span className="text-[10px] text-slate-400 mt-1 block">Default: 14 Days free trial upon restaurant signup.</span>
              </div>
            </div>
          </div>

          {/* Maintenance Mode Toggle */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-6 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-black text-[#0F172A] uppercase tracking-wider">
                  Platform Maintenance Mode
                </h2>
                <p className="text-[11px] text-slate-400">
                  When enabled, non-admin users will see a scheduled maintenance notice.
                </p>
              </div>

              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  {...register('maintenanceMode')}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-rose-600"></div>
              </label>
            </div>

            {maintenanceMode && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2.5 text-xs text-rose-800">
                <FiAlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>
                  <strong>Warning:</strong> Maintenance mode is currently active. Only administrators can access the system.
                </span>
              </div>
            )}
          </div>

          {/* Legal Links */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-6 space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-sm font-black text-[#0F172A] uppercase tracking-wider">
                Legal Policies & Compliance Links
              </h2>
              <p className="text-[11px] text-slate-400">Public policy URLs displayed to restaurant owners and diners</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Terms of Service Link</label>
                <div className="relative">
                  <FiLink className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
                  <input
                    type="url"
                    {...register('termsOfServiceLink')}
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:bg-white focus:outline-none focus:border-blue-600 transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Privacy Policy Link</label>
                <div className="relative">
                  <FiLink className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
                  <input
                    type="url"
                    {...register('privacyPolicyLink')}
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:bg-white focus:outline-none focus:border-blue-600 transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Refund Policy Link</label>
                <div className="relative">
                  <FiLink className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
                  <input
                    type="url"
                    {...register('refundPolicyLink')}
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:bg-white focus:outline-none focus:border-blue-600 transition-all"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Submit Button */}
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-500/20 flex items-center gap-2"
            >
              <FiSave className="w-4 h-4" />
              {saving ? 'Saving Changes...' : 'Save Changes'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
export default Settings;
