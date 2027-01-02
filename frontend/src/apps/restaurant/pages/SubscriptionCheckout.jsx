import { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  FiArrowLeft,
  FiArrowRight,
  FiCheck,
  FiCheckCircle,
  FiClock,
  FiCreditCard,
  FiDownload,
  FiFileText,
  FiLock,
  FiShield,
  FiTag,
  FiZap,
} from 'react-icons/fi';
import {
  SUBSCRIPTION_PLAN_CATALOG,
  BILLING_CYCLES as DEFAULT_BILLING_CYCLES,
  PAYMENT_METHODS as DEFAULT_PAYMENT_METHODS,
  calculateCheckoutPreview,
} from '../constants/subscriptionPlans';
import {
  fetchCheckoutOptionsApi,
  submitSubscriptionCheckoutApi,
  createSubscriptionRazorpayOrderApi,
  verifySubscriptionRazorpayPaymentApi,
  fetchSubscriptionInvoiceByIdApi,
} from '../services/subscriptionService';
import { loadRazorpayCheckout } from '../utils/loadRazorpayCheckout';
import { downloadSubscriptionInvoicePdf } from '../../../shared/utils/subscriptionInvoicePdf';
import { restaurantPath } from '../../../shared/utils/appPaths';
import { formatCurrency } from '../../../shared/utils/formatters';
import { useAuth } from '../context/AuthContext';
import toast from '../utils/toast';

const formatShortDate = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

export const SubscriptionCheckout = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const mode = searchParams.get('mode') || 'renew';
  const payInvoiceId = searchParams.get('invoiceId') || '';
  const { restaurant, refreshUser } = useAuth();

  const [options, setOptions] = useState(null);
  const [targetInvoice, setTargetInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedPlanId, setSelectedPlanId] = useState('pro');
  const [selectedCycleKey, setSelectedCycleKey] = useState(
    searchParams.get('cycle') || 'yearly'
  );
  const [selectedPaymentId, setSelectedPaymentId] = useState('razorpay_online');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [completedResult, setCompletedResult] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      fetchCheckoutOptionsApi().catch(() => null),
      payInvoiceId ? fetchSubscriptionInvoiceByIdApi(payInvoiceId).catch(() => null) : Promise.resolve(null),
    ])
      .then(([optRes, invRes]) => {
        if (!active) return;
        if (optRes?.success && optRes.data) {
          setOptions(optRes.data);
          if (!searchParams.get('cycle') && optRes.data.defaultCycleKey) {
            setSelectedCycleKey(optRes.data.defaultCycleKey);
          }
          if (optRes.data.razorpayConfigured === false) {
            setSelectedPaymentId('manual_upi');
          }
        }
        if (invRes?.success && invRes.data?.invoice) {
          setTargetInvoice(invRes.data.invoice);
          if (invRes.data.invoice.billingCycle) {
            setSelectedCycleKey(invRes.data.invoice.billingCycle);
          }
          setSelectedPaymentId('razorpay_online');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [searchParams, payInvoiceId]);

  const plans = options?.plans?.length
    ? options.plans
    : Object.values(SUBSCRIPTION_PLAN_CATALOG);
  const activePlan =
    plans.find((p) => p.id === selectedPlanId) || plans[0] || SUBSCRIPTION_PLAN_CATALOG.pro;
  const billingCycles = options?.billingCycles?.length
    ? options.billingCycles
    : DEFAULT_BILLING_CYCLES;
  const paymentMethods = options?.paymentMethods?.length
    ? options.paymentMethods
    : DEFAULT_PAYMENT_METHODS;
  const gstConfig = options?.gstConfig || { applicable: false, rate: 0 };
  const startDate = options?.currentPeriod?.nextStartDate
    ? new Date(options.currentPeriod.nextStartDate)
    : new Date();
  const isExtension = Boolean(options?.currentPeriod?.isExtension);

  const preview = useMemo(
    () =>
      calculateCheckoutPreview({
        cycleKey: selectedCycleKey,
        gstApplicable: gstConfig.applicable,
        gstRate: gstConfig.rate,
        startDate,
      }),
    [selectedCycleKey, gstConfig.applicable, gstConfig.rate, startDate]
  );

  const selectedMethod =
    paymentMethods.find((m) => m.id === selectedPaymentId) || paymentMethods[0];

  const handleSubmitCheckout = async () => {
    if (submitting || verifying) return;
    if (!selectedMethod?.enabled) {
      toast.error('Please choose an available payment method');
      return;
    }

    // 1. Online Payment via Razorpay (Subscriptions ONLY)
    if (selectedMethod.provider === 'razorpay') {
      try {
        setSubmitting(true);
        const [orderRes, RazorpayCtor] = await Promise.all([
          createSubscriptionRazorpayOrderApi({
            planId: activePlan.id,
            billingCycle: selectedCycleKey,
            mode: targetInvoice ? 'invoice_payment' : mode,
            invoiceId: targetInvoice?._id || undefined,
          }),
          loadRazorpayCheckout(),
        ]);

        if (!orderRes?.success || !orderRes.data?.orderId || !orderRes.data?.keyId) {
          throw new Error(orderRes?.message || 'Could not initialize payment order');
        }

        const orderData = orderRes.data;
        const rzp = new RazorpayCtor({
          key: orderData.keyId,
          amount: orderData.amount,
          currency: orderData.currency || 'INR',
          name: 'Craviti',
          description: targetInvoice
            ? `Subscription Invoice ${targetInvoice.invoiceNumber}`
            : `${orderData.planName} — ${orderData.cycleLabel}`,
          order_id: orderData.orderId,
          prefill: orderData.prefill || {},
          notes: {
            purpose: 'craviti_subscription',
            plan: orderData.planName,
            billingCycle: orderData.billingCycle,
          },
          theme: {
            color: '#16A34A',
          },
          modal: {
            ondismiss: () => {
              setSubmitting(false);
              toast('Payment cancelled. Your subscription was not changed.');
            },
          },
          handler: async (response) => {
            try {
              setVerifying(true);
              const verifyRes = await verifySubscriptionRazorpayPaymentApi({
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
                planId: orderData.planId,
                billingCycle: orderData.billingCycle,
                mode: orderData.mode,
                invoiceId: orderData.invoiceId || undefined,
              });

              if (!verifyRes?.success || !verifyRes.data?.invoice) {
                throw new Error(verifyRes?.message || 'Payment verification failed');
              }

              setCompletedResult(verifyRes.data);
              toast.success('Payment verified! Subscription activated.');
              refreshUser?.();
            } catch (vErr) {
              toast.error(
                vErr.response?.data?.message ||
                  vErr.message ||
                  'Payment verification failed. Contact support with your payment ID.'
              );
            } finally {
              setVerifying(false);
              setSubmitting(false);
            }
          },
        });

        rzp.on('payment.failed', (failure) => {
          setSubmitting(false);
          toast.error(
            failure?.error?.description || 'Payment failed. Please try again.'
          );
        });

        rzp.open();
      } catch (err) {
        setSubmitting(false);
        toast.error(
          err.response?.data?.message || err.message || 'Unable to start online payment'
        );
      }
      return;
    }

    // 2. Manual Transfer Fallback (Admin Approval)
    try {
      setSubmitting(true);
      const res = await submitSubscriptionCheckoutApi({
        planId: activePlan.id,
        billingCycle: selectedCycleKey,
        mode,
        paymentMethod: selectedMethod.label,
        referenceNumber: referenceNumber.trim(),
        notes: notes.trim(),
      });

      if (res?.success && res.data?.invoice) {
        setCompletedResult(res.data);
        toast.success(
          res.data.activated
            ? 'Subscription activated!'
            : 'Payment request submitted! Invoice generated.'
        );
        refreshUser?.();
      } else {
        throw new Error(res?.message || 'Unable to submit payment request');
      }
    } catch (err) {
      toast.error(
        err.response?.data?.message || err.message || 'Checkout submission failed'
      );
    } finally {
      setSubmitting(false);
    }
  };

  // =============================================
  // SUCCESS / CONFIRMATION SCREEN
  // =============================================
  if (completedResult?.invoice) {
    const inv = completedResult.invoice;
    const isActivated = Boolean(completedResult.activated);

    return (
      <div className="max-w-2xl mx-auto py-8 px-2 sm:px-4">
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="bg-white rounded-3xl border border-slate-200/80 shadow-xl overflow-hidden"
        >
          <div className="h-2 bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600" />

          <div className="p-6 sm:p-10 text-center space-y-6">
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 320, damping: 20, delay: 0.08 }}
              className="w-20 h-20 rounded-full bg-emerald-50 border-2 border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto shadow-inner"
            >
              <FiCheckCircle className="w-10 h-10" />
            </motion.div>

            <div className="space-y-1.5">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider border ${
                  isActivated
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {isActivated ? <FiCheck className="w-3.5 h-3.5" /> : <FiClock className="w-3.5 h-3.5" />}
                {isActivated ? 'Active' : 'Pending Admin Verification'}
              </span>
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                {isActivated ? 'Subscription Activated' : 'Payment Request Submitted'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
                {isActivated
                  ? 'Your Craviti Pro plan is now active. Your official GST-ready tax invoice is ready to download.'
                  : 'Your checkout order and invoice have been generated. Your subscription will activate automatically as soon as your payment is approved by admin.'}
              </p>
            </div>

            <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-5 text-left space-y-3 text-xs sm:text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Plan Name</span>
                <span className="font-bold text-slate-900">{inv.planName || activePlan.name}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Validity</span>
                <span className="font-bold text-slate-900 text-right">
                  {formatShortDate(inv.billingPeriod?.start)} – {formatShortDate(inv.billingPeriod?.end)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Invoice Number</span>
                <span className="font-mono font-bold text-emerald-700">{inv.invoiceNumber}</span>
              </div>
              {(inv.razorpayPaymentId || inv.transactionId) && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Payment ID</span>
                  <span className="font-mono font-bold text-slate-800 truncate">
                    {inv.razorpayPaymentId || inv.transactionId}
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-2 pt-3 border-t border-slate-200/80">
                <span className="font-bold text-slate-700">
                  {isActivated ? 'Amount Paid' : 'Amount Due'}
                </span>
                <span className="text-lg font-black font-mono text-slate-900">
                  {formatCurrency(inv.totalAmount)}
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  downloadSubscriptionInvoicePdf(inv);
                  toast.success(`Downloaded ${inv.invoiceNumber}.pdf`);
                }}
                className="px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
              >
                <FiDownload className="w-4 h-4" />
                <span>Download Invoice</span>
              </button>

              <Link
                to={restaurantPath('/subscription/invoices')}
                className="px-5 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition"
              >
                <FiFileText className="w-4 h-4" />
                <span>View Billing History</span>
              </Link>

              <Link
                to={restaurantPath('/subscription')}
                className="px-5 py-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition"
              >
                <span>Back to Subscription</span>
              </Link>
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  // =============================================
  // TWO-COLUMN SAAS CHECKOUT EXPERIENCE
  // =============================================
  return (
    <div className="w-full max-w-6xl mx-auto py-3 space-y-6">
      {/* Top Header + Step Progress */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={() => navigate(restaurantPath('/subscription'))}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-emerald-700 mb-1.5 cursor-pointer"
          >
            <FiArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Subscription</span>
          </button>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            {targetInvoice
              ? `Pay Invoice ${targetInvoice.invoiceNumber}`
              : mode === 'upgrade'
              ? 'Upgrade Your Plan'
              : 'Renew Your Subscription'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Choose your billing cycle, review your order summary, and complete payment.
          </p>
        </div>

        {/* Minimal SaaS Stepper */}
        <div className="flex items-center gap-2 text-[11px] font-bold bg-white border border-slate-200/80 px-3.5 py-2 rounded-full shadow-2xs self-start sm:self-auto">
          <span className="flex items-center gap-1.5 text-emerald-700">
            <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[10px]">
              1
            </span>
            <span>Duration</span>
          </span>
          <span className="text-slate-300">→</span>
          <span className="flex items-center gap-1.5 text-slate-700">
            <span className="w-5 h-5 rounded-full bg-slate-900 text-white flex items-center justify-center text-[10px]">
              2
            </span>
            <span>Review</span>
          </span>
          <span className="text-slate-300">→</span>
          <span className="flex items-center gap-1.5 text-slate-400">
            <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center text-[10px]">
              3
            </span>
            <span>Invoice</span>
          </span>
        </div>
      </div>

      {/* Existing Pending Request Notice */}
      {options?.pendingRequest && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-2.5 text-amber-900">
            <FiClock className="w-4 h-4 mt-0.5 text-amber-600 shrink-0" />
            <div>
              <p className="font-bold">
                You have a pending payment request ({options.pendingRequest.invoiceNumber})
              </p>
              <p className="text-amber-800/80 mt-0.5">
                {formatCurrency(options.pendingRequest.totalAmount)} for {options.pendingRequest.planName} — awaiting admin confirmation.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => downloadSubscriptionInvoicePdf(options.pendingRequest)}
            className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 font-bold hover:bg-amber-100/60 flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
          >
            <FiDownload className="w-3.5 h-3.5" />
            <span>Download Invoice</span>
          </button>
        </div>
      )}

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-6">
          {/* 1. Plan Information Card */}
          <div className="relative overflow-hidden bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 text-white rounded-3xl p-6 shadow-lg border border-slate-800">
            <div className="absolute -top-16 -right-16 w-48 h-48 rounded-full bg-emerald-500/15 blur-3xl pointer-events-none" />
            <div className="relative z-10 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[10px] font-extrabold uppercase tracking-wider">
                  <FiZap className="w-3 h-3" />
                  Selected Plan
                </span>
                <h2 className="text-2xl font-black tracking-tight">{activePlan.name}</h2>
                <p className="text-xs sm:text-sm text-slate-300 max-w-md">{activePlan.tagline}</p>
              </div>
              <div className="sm:text-right shrink-0">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">
                  Base Rate
                </span>
                <span className="text-2xl font-black font-mono text-white">
                  {formatCurrency(activePlan.baseMonthlyPrice || 799)}
                </span>
                <span className="text-xs text-slate-400"> / mo</span>
              </div>
            </div>

            <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-x-4 gap-y-2.5 mt-5 pt-5 border-t border-white/10">
              {(activePlan.features || []).map((feature) => (
                <div key={feature} className="flex items-center gap-2 text-xs text-slate-100 font-medium">
                  <span className="w-4 h-4 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                    <FiCheck className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                  <span>{feature}</span>
                </div>
              ))}
            </div>
          </div>

          {/* 2. Billing Cycle Selection Cards (hidden when paying an existing locked invoice) */}
          {!targetInvoice && (
            <div className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-black text-slate-900">Choose Billing Cycle</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Lock in savings with longer durations. Pricing updates instantly.
                </p>
              </div>
              {isExtension && (
                <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                  Extends after {formatShortDate(startDate)}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {billingCycles.map((cycle) => {
                const isSelected = selectedCycleKey === cycle.key;
                const isPopular = cycle.highlight === 'popular';
                const isBestValue = cycle.highlight === 'best_value';

                return (
                  <motion.button
                    key={cycle.key}
                    type="button"
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.985 }}
                    onClick={() => setSelectedCycleKey(cycle.key)}
                    aria-pressed={isSelected}
                    className={`relative text-left p-4 rounded-2xl border-2 transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                      isSelected
                        ? 'border-emerald-600 bg-emerald-50/55 shadow-md ring-2 ring-emerald-500/15'
                        : isPopular
                        ? 'border-indigo-200 bg-white hover:border-indigo-400 shadow-2xs'
                        : isBestValue
                        ? 'border-amber-200 bg-white hover:border-amber-400 shadow-2xs'
                        : 'border-slate-200 bg-white hover:border-slate-300 shadow-2xs'
                    }`}
                  >
                    {cycle.badge && (
                      <span
                        className={`absolute -top-2.5 left-3 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider shadow-xs ${
                          isBestValue
                            ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white'
                            : 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white'
                        }`}
                      >
                        {isBestValue ? '🔥 ' : '⭐ '}
                        {cycle.badge}
                      </span>
                    )}

                    <div className="flex items-start justify-between gap-2 pt-1">
                      <div>
                        <p className="text-sm font-black text-slate-900">{cycle.label}</p>
                        <p
                          className={`text-[11px] font-bold mt-0.5 ${
                            cycle.discount > 0 ? 'text-emerald-700' : 'text-slate-400'
                          }`}
                        >
                          {cycle.subtitle}
                        </p>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition ${
                          isSelected
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {isSelected && <FiCheck className="w-3 h-3 stroke-[3]" />}
                      </span>
                    </div>

                    <div className="pt-2 border-t border-slate-100">
                      <div className="flex items-baseline gap-2">
                        <span className="text-xl font-black font-mono text-slate-900">
                          {formatCurrency(cycle.payableAmount)}
                        </span>
                        {cycle.discount > 0 && (
                          <span className="text-xs text-slate-400 line-through font-mono">
                            {formatCurrency(cycle.basePrice)}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {formatCurrency(Math.round(cycle.payableAmount / cycle.months))} / month
                      </p>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </div>
          )}

          {/* 3. Payment Method Section (Subscription-only online payment + manual fallback) */}
          <div className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 shadow-xs space-y-4">
            <div>
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <FiCreditCard className="text-emerald-600" />
                <span>Payment Method</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Choose how you would like to settle your subscription renewal.
              </p>
            </div>

            <div className="space-y-2.5">
              {paymentMethods.map((method) => {
                const isSelected = selectedPaymentId === method.id;
                return (
                  <button
                    key={method.id}
                    type="button"
                    disabled={!method.enabled}
                    onClick={() => method.enabled && setSelectedPaymentId(method.id)}
                    className={`w-full text-left p-4 rounded-2xl border-2 transition flex items-start justify-between gap-3 ${
                      !method.enabled
                        ? 'border-slate-100 bg-slate-50/70 opacity-60 cursor-not-allowed'
                        : isSelected
                        ? 'border-emerald-600 bg-emerald-50/40 cursor-pointer'
                        : 'border-slate-200 hover:border-slate-300 bg-white cursor-pointer'
                    }`}
                  >
                    <div>
                      <p className="text-xs sm:text-sm font-bold text-slate-900">{method.label}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">{method.description}</p>
                    </div>
                    <span
                      className={`mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        isSelected && method.enabled
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {isSelected && method.enabled && <FiCheck className="w-3 h-3 stroke-[3]" />}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Optional payment reference & note (Manual Transfer only) */}
            {selectedMethod?.provider === 'manual' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Transaction / UTR Reference <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={referenceNumber}
                    onChange={(e) => setReferenceNumber(e.target.value)}
                    placeholder="Enter payment reference if already paid"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:bg-white focus:outline-none focus:border-emerald-600 transition"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Billing Note <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. Paid via business UPI"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:border-emerald-600 transition"
                  />
                </div>
              </div>
            )}

            {/* Future-ready Coupon / Promo slot */}
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500">
              <span className="flex items-center gap-2 font-medium">
                <FiTag className="w-3.5 h-3.5 text-slate-400" />
                <span>Promo code & referral discounts</span>
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Coming Soon
              </span>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (STICKY ORDER SUMMARY) */}
        <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-6">
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-lg overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white">
              <h3 className="text-sm font-black tracking-tight">Order Summary</h3>
              <p className="text-[11px] text-slate-400">
                {restaurant?.restaurantName || 'Your Restaurant'}
              </p>
            </div>

            <div className="p-6 space-y-5">
              {/* Plan & Validity */}
              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Plan</span>
                  <span className="font-bold text-slate-900">
                    {targetInvoice ? targetInvoice.planName : activePlan.name}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Billing Cycle</span>
                  <span className="font-bold text-slate-900 capitalize">
                    {targetInvoice ? targetInvoice.billingCycle : preview.cycle.label}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Subscription Starts</span>
                  <span className="font-semibold text-slate-800">
                    {formatShortDate(targetInvoice ? targetInvoice.billingPeriod?.start : preview.periodStart)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Subscription Ends</span>
                  <span className="font-bold text-emerald-700">
                    {formatShortDate(targetInvoice ? targetInvoice.billingPeriod?.end : preview.periodEnd)}
                  </span>
                </div>
                {!targetInvoice && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Effective Rate</span>
                    <span className="font-semibold text-slate-700 font-mono">
                      {formatCurrency(preview.perMonthEffective)} / mo
                    </span>
                  </div>
                )}
              </div>

              {/* Price Breakdown */}
              <div className="pt-4 border-t border-slate-100 space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Subtotal</span>
                  <span className="font-mono font-semibold text-slate-800">
                    {formatCurrency(targetInvoice ? targetInvoice.amount : preview.subtotal)}
                  </span>
                </div>

                {(targetInvoice ? (targetInvoice.discountAmount || 0) : preview.discount) > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>Duration Discount</span>
                    <span className="font-mono">
                      - {formatCurrency(targetInvoice ? targetInvoice.discountAmount : preview.discount)}
                    </span>
                  </div>
                )}

                <div className="flex justify-between">
                  <span className="text-slate-500">
                    {targetInvoice
                      ? targetInvoice.taxAmount > 0
                        ? `GST (${targetInvoice.pricing?.gstRate || 0}%)`
                        : 'GST (Not Applicable)'
                      : preview.gstApplicable
                      ? `GST (${preview.gstRate}%)`
                      : 'GST (Not Applicable)'}
                  </span>
                  <span className="font-mono font-semibold text-slate-700">
                    {formatCurrency(targetInvoice ? (targetInvoice.taxAmount || 0) : preview.gstAmount)}
                  </span>
                </div>

                <div className="flex justify-between items-center pt-3 border-t border-slate-200">
                  <div>
                    <span className="text-sm font-black text-slate-900 block">Grand Total</span>
                    <span className="text-[10px] text-slate-400">Currency: INR</span>
                  </div>
                  <motion.span
                    key={targetInvoice ? targetInvoice.totalAmount : preview.grandTotal}
                    initial={{ scale: 0.94, opacity: 0.6 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ duration: 0.18 }}
                    className="text-2xl font-black font-mono text-slate-900"
                  >
                    {formatCurrency(targetInvoice ? targetInvoice.totalAmount : preview.grandTotal)}
                  </motion.span>
                </div>
              </div>

              {/* Primary CTA */}
              <button
                type="button"
                onClick={handleSubmitCheckout}
                disabled={submitting || verifying || loading}
                className="w-full py-3.5 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-extrabold text-sm shadow-lg shadow-emerald-600/20 flex items-center justify-center gap-2 transition active:scale-[0.985] cursor-pointer"
              >
                {verifying ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                    <span>Verifying Payment...</span>
                  </>
                ) : submitting ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                    <span>Opening Checkout...</span>
                  </>
                ) : (
                  <>
                    <span>
                      {selectedMethod?.provider === 'razorpay'
                        ? `Pay ${formatCurrency(targetInvoice ? targetInvoice.totalAmount : preview.grandTotal)} Now`
                        : 'Submit Payment Request'}
                    </span>
                    <FiArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <p className="text-[11px] text-center text-slate-400 leading-relaxed">
                {selectedMethod?.provider === 'razorpay'
                  ? 'Subscription activates instantly after payment signature verification.'
                  : 'Subscription activates only after admin verifies your manual transfer.'}
              </p>

              {/* Trust Strip */}
              <div className="pt-3 border-t border-slate-100 grid grid-cols-1 gap-2 text-[11px] text-slate-500">
                <div className="flex items-center gap-2">
                  <FiShield className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Unique sequential invoice (CRV-YYYY-XXXXXX)</span>
                </div>
                <div className="flex items-center gap-2">
                  <FiLock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>No auto-debit — pay only for what you choose</span>
                </div>
                <div className="flex items-center gap-2">
                  <FiCheckCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Existing active days are always preserved</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SubscriptionCheckout;
