import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  FiDownload,
  FiFilter,
  FiRefreshCw,
  FiPackage,
  FiAlertCircle,
  FiCalendar,
  FiPrinter,
  FiCheckCircle,
  FiFileText,
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import { formatCurrency } from '../../../../shared/utils/formatters';
import {
  fetchGstReportsApi,
  downloadGstReportApi,
  downloadAccountantPackageApi,
} from '../../services/gstReportService';
import { ReportsGstCharts } from './ReportsGstCharts';
import { GstInvoicePreviewModal } from './GstInvoicePreviewModal';

const STORAGE_KEY = 'craviti_gst_report_filters';

const MANDATORY_DISCLAIMER =
  'Craviti provides GST sales reports and tax summaries based on sales recorded within the platform. These reports are intended to assist restaurant owners and their accountants in preparing GST returns. Final GST liability should be determined using complete accounting records and applicable tax laws.';

const DATE_PRESETS = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'last_7_days', label: 'Last 7 Days' },
  { id: 'this_month', label: 'This Month' },
  { id: 'last_month', label: 'Last Month' },
  { id: 'financial_year', label: 'Financial Year' },
  { id: 'custom', label: 'Custom Date Range' },
  { id: 'all_time', label: 'All Time' },
];

const BASE_REPORT_TABS = [
  { id: 'summary', label: 'GST Summary' },
  { id: 'tax_wise', label: 'Tax-wise Sales' },
  { id: 'item_wise', label: 'Item-wise GST' },
  { id: 'bill_wise', label: 'Bill-wise GST' },
  { id: 'sales_register', label: 'Sales Register' },
  { id: 'payment_wise', label: 'Payment-wise' },
  { id: 'daily', label: 'Daily Summary' },
  { id: 'monthly', label: 'Monthly Summary' },
];

const EXPORT_STEPS = [
  'Preparing Reports...',
  'Generating GST Summary...',
  'Generating Sales Register...',
  'Generating Excel Files...',
  'Generating PDFs...',
  'Creating ZIP Package...',
  'Almost Done...',
];

const DEFAULT_FILTERS = {
  period: 'this_month',
  startDate: '',
  endDate: '',
  orderType: 'all',
  paymentMethod: 'all',
  tableFilter: 'all',
  categoryFilter: 'all',
  gstRateFilter: 'all',
  activeReport: 'summary',
};

const readPersistedFilters = () => {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_FILTERS;
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_FILTERS, ...(parsed && typeof parsed === 'object' ? parsed : {}) };
  } catch {
    return DEFAULT_FILTERS;
  }
};

const PaginationBar = ({ pagination, onPageChange }) => {
  if (!pagination || pagination.pages <= 1) return null;
  return (
    <div className="px-4 py-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs print:hidden">
      <span className="text-slate-500">
        Page {pagination.page} of {pagination.pages} ({pagination.total} records)
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={pagination.page <= 1}
          onClick={() => onPageChange(pagination.page - 1)}
          className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 font-bold cursor-pointer"
        >
          Previous
        </button>
        <button
          type="button"
          disabled={pagination.page >= pagination.pages}
          onClick={() => onPageChange(pagination.page + 1)}
          className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 font-bold cursor-pointer"
        >
          Next
        </button>
      </div>
    </div>
  );
};

const EmptyGstState = ({ message = 'No GST data found for the selected period.', onChangeDate, onResetFilters }) => (
  <div className="p-12 text-center space-y-4">
    <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
      <FiFileText className="w-6 h-6" />
    </div>
    <div className="space-y-1">
      <h3 className="text-sm font-black text-slate-800">{message}</h3>
      <p className="text-xs text-slate-500 max-w-md mx-auto">
        Try choosing a wider date range or clearing active filters to inspect saved invoice snapshots.
      </p>
    </div>
    <div className="flex flex-wrap items-center justify-center gap-2 print:hidden">
      <button
        type="button"
        onClick={onChangeDate}
        className="px-4 py-2 rounded-xl bg-[#16A34A] hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer"
      >
        Change Date Range
      </button>
      <button
        type="button"
        onClick={onResetFilters}
        className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
      >
        Reset Filters
      </button>
    </div>
  </div>
);

export const ReportsGstTab = () => {
  const initialFiltersRef = useRef(null);
  if (!initialFiltersRef.current) {
    initialFiltersRef.current = readPersistedFilters();
  }
  const initF = initialFiltersRef.current;

  const [period, setPeriod] = useState(initF.period);
  const [startDate, setStartDate] = useState(initF.startDate);
  const [endDate, setEndDate] = useState(initF.endDate);
  const [orderType, setOrderType] = useState(initF.orderType);
  const [paymentMethod, setPaymentMethod] = useState(initF.paymentMethod);
  const [tableFilter, setTableFilter] = useState(initF.tableFilter);
  const [categoryFilter, setCategoryFilter] = useState(initF.categoryFilter);
  const [gstRateFilter, setGstRateFilter] = useState(initF.gstRateFilter);
  const [activeReport, setActiveReport] = useState(initF.activeReport);
  const [page, setPage] = useState(1);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exportingKey, setExportingKey] = useState('');
  const [zipProgress, setZipProgress] = useState({ active: false, stepIndex: 0, done: false });
  const [previewRow, setPreviewRow] = useState(null);

  const dateSectionRef = useRef(null);
  const progressTimerRef = useRef(null);

  // Persist filters across navigation & tab switches until reset
  useEffect(() => {
    try {
      sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          period,
          startDate,
          endDate,
          orderType,
          paymentMethod,
          tableFilter,
          categoryFilter,
          gstRateFilter,
          activeReport,
        })
      );
    } catch {
      /* ignore private-mode storage restrictions */
    }
  }, [period, startDate, endDate, orderType, paymentMethod, tableFilter, categoryFilter, gstRateFilter, activeReport]);

  useEffect(() => {
    return () => {
      if (progressTimerRef.current) clearInterval(progressTimerRef.current);
    };
  }, []);

  const queryParams = useMemo(
    () => ({
      period,
      startDate: period === 'custom' ? startDate : undefined,
      endDate: period === 'custom' ? endDate : undefined,
      orderType,
      paymentMethod,
      table: tableFilter,
      category: categoryFilter,
      gstRate: gstRateFilter,
      page,
      limit: 25,
    }),
    [period, startDate, endDate, orderType, paymentMethod, tableFilter, categoryFilter, gstRateFilter, page]
  );

  const loadReports = useCallback(async () => {
    if (period === 'custom' && (!startDate || !endDate)) return;
    try {
      setLoading(true);
      const res = await fetchGstReportsApi(queryParams);
      if (res?.success && res.data) {
        setData(res.data);
      }
    } catch (err) {
      console.error('Failed to load GST reports:', err);
      toast.error(err.response?.data?.message || 'Failed to load GST reports');
    } finally {
      setLoading(false);
    }
  }, [period, startDate, endDate, queryParams]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleResetFilters = useCallback(() => {
    setPeriod(DEFAULT_FILTERS.period);
    setStartDate(DEFAULT_FILTERS.startDate);
    setEndDate(DEFAULT_FILTERS.endDate);
    setOrderType(DEFAULT_FILTERS.orderType);
    setPaymentMethod(DEFAULT_FILTERS.paymentMethod);
    setTableFilter(DEFAULT_FILTERS.tableFilter);
    setCategoryFilter(DEFAULT_FILTERS.categoryFilter);
    setGstRateFilter(DEFAULT_FILTERS.gstRateFilter);
    setActiveReport(DEFAULT_FILTERS.activeReport);
    setPage(1);
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  const handleFocusDateRange = useCallback(() => {
    setPeriod('custom');
    dateSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, []);

  const handleExport = async (reportType, format) => {
    const key = `${reportType}_${format}`;
    try {
      setExportingKey(key);
      const filename = await downloadGstReportApi(reportType, format, queryParams);
      toast.success(`Downloaded ${filename}`);
    } catch (err) {
      toast.error(err.response?.data?.message || `Failed to export ${format.toUpperCase()}`);
    } finally {
      setExportingKey('');
    }
  };

  const handleExportAccountant = async () => {
    if (zipProgress.active) return;
    setZipProgress({ active: true, stepIndex: 0, done: false });

    if (progressTimerRef.current) clearInterval(progressTimerRef.current);
    progressTimerRef.current = setInterval(() => {
      setZipProgress((prev) => {
        if (!prev.active || prev.done) return prev;
        return {
          ...prev,
          stepIndex: Math.min(EXPORT_STEPS.length - 1, prev.stepIndex + 1),
        };
      });
    }, 320);

    try {
      const filename = await downloadAccountantPackageApi(queryParams);
      clearInterval(progressTimerRef.current);
      setZipProgress({ active: true, stepIndex: EXPORT_STEPS.length, done: true });
      toast.success(`Accountant package downloaded: ${filename}`);
      setTimeout(() => {
        setZipProgress({ active: false, stepIndex: 0, done: false });
      }, 1800);
    } catch (err) {
      clearInterval(progressTimerRef.current);
      setZipProgress({ active: false, stepIndex: 0, done: false });
      toast.error(err.response?.data?.message || 'Failed to generate Accountant ZIP');
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const reportTabs = useMemo(() => {
    if (data?.hasHsnData) {
      return [...BASE_REPORT_TABS, { id: 'hsn', label: 'HSN Summary' }];
    }
    return BASE_REPORT_TABS;
  }, [data?.hasHsnData]);

  const s = data?.summary || {
    grossSales: 0,
    taxableSales: 0,
    gstCollected: 0,
    cgstCollected: 0,
    sgstCollected: 0,
    igstCollected: 0,
    totalBills: 0,
    discounts: 0,
    refunds: 0,
    roundOff: 0,
    serviceChargesCollected: 0,
    averageBillValue: 0,
    netSales: 0,
  };

  const totals = data?.totals || {
    taxWise: { taxableSales: 0, gstAmount: 0, invoiceCount: 0, percentOfSales: 0 },
    itemWise: { quantitySold: 0, taxableValue: 0, gstAmount: 0, totalSales: 0 },
    paymentWise: { orders: 0, taxableSales: 0, gst: 0, revenue: 0 },
    hsn: { quantitySold: 0, taxableValue: 0, gstAmount: 0, totalSales: 0 },
    bills: {
      invoices: 0,
      grossSales: 0,
      taxableSales: 0,
      gstCollected: 0,
      cgstCollected: 0,
      sgstCollected: 0,
      igstCollected: 0,
      discounts: 0,
      serviceChargesCollected: 0,
      grandTotal: 0,
    },
  };

  const kpiCards = useMemo(
    () => [
      { label: 'Gross Sales', value: formatCurrency(s.grossSales), accent: 'text-slate-900' },
      { label: 'Taxable Sales', value: formatCurrency(s.taxableSales), accent: 'text-blue-700' },
      { label: 'GST Collected', value: formatCurrency(s.gstCollected), accent: 'text-emerald-700' },
      { label: 'CGST Collected', value: formatCurrency(s.cgstCollected), accent: 'text-emerald-700' },
      { label: 'SGST Collected', value: formatCurrency(s.sgstCollected), accent: 'text-emerald-700' },
      { label: 'IGST Collected', value: formatCurrency(s.igstCollected), accent: 'text-slate-700' },
      { label: 'Total Bills', value: Number(s.totalBills || 0).toLocaleString('en-IN'), accent: 'text-slate-900' },
      { label: 'Discounts', value: formatCurrency(s.discounts), accent: 'text-amber-700' },
      { label: 'Refunds', value: formatCurrency(s.refunds), accent: 'text-rose-700' },
      { label: 'Service Charges Collected', value: formatCurrency(s.serviceChargesCollected), accent: 'text-indigo-700' },
      { label: 'Average Bill Value', value: formatCurrency(s.averageBillValue), accent: 'text-slate-900' },
      { label: 'Net Sales', value: formatCurrency(s.netSales), accent: 'text-[#16A34A]' },
    ],
    [s]
  );

  const filterOpts = data?.filterOptions || { gstRates: [], tables: [], categories: [] };
  const hasActiveNarrowFilters =
    orderType !== 'all' ||
    paymentMethod !== 'all' ||
    tableFilter !== 'all' ||
    categoryFilter !== 'all' ||
    gstRateFilter !== 'all';

  const activeReportLabel = reportTabs.find((t) => t.id === activeReport)?.label || 'GST Summary';
  const hasAnyData = Number(s.totalBills || 0) > 0 || (data?.salesRegister?.length || 0) > 0;
  const progressPct = zipProgress.done
    ? 100
    : Math.min(92, Math.round(((zipProgress.stepIndex + 1) / EXPORT_STEPS.length) * 100));

  return (
    <div className="space-y-6 gst-print-root">
      {/* Print-only stylesheet: hides navigation, buttons, filters, and charts */}
      <style>{`
        @media print {
          aside, nav, header, .print\\:hidden { display: none !important; }
          body, main { background: #fff !important; padding: 0 !important; margin: 0 !important; }
          .gst-print-root { padding: 0 !important; margin: 0 !important; }
          .gst-print-card { border: 1px solid #cbd5e1 !important; box-shadow: none !important; }
        }
      `}</style>

      {/* Print-only Report Header Metadata */}
      <div className="hidden print:block border-b-2 border-slate-900 pb-3 mb-4 space-y-1 text-xs">
        <div className="flex justify-between items-start">
          <div>
            <h1 className="text-lg font-black text-slate-900">{activeReportLabel}</h1>
            <p className="font-semibold text-slate-700">
              {data?.restaurantName || 'Restaurant'}
              {data?.gstin ? `  |  GSTIN: ${data.gstin}` : ''}
            </p>
            {data?.meta?.restaurantAddress && (
              <p className="text-slate-600">{data.meta.restaurantAddress}</p>
            )}
          </div>
          <div className="text-right text-slate-600">
            <p className="font-bold text-slate-900">Period: {data?.dateRange?.label || 'This Month'}</p>
            <p>Generated: {new Date().toLocaleString('en-IN')}</p>
            <p>Craviti POS v{data?.meta?.cravitiVersion || '1.0.0'}</p>
          </div>
        </div>
      </div>

      {/* Header Action Strip */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-2xs p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:hidden">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
              GST &amp; Tax Reports
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-extrabold uppercase border border-blue-200">
              CA-Ready Reporting
            </span>
            {data?.gstin && (
              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-mono font-bold">
                GSTIN: {data.gstin}
              </span>
            )}
            {/* Future-ready multi-branch badge (hidden until branch feature is enabled) */}
            {data?.meta?.featureFlags?.multiBranchEnabled && data?.meta?.branchName && (
              <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                {data.meta.branchName}
                {data.meta.branchCode ? ` (${data.meta.branchCode})` : ''}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Snapshot-accurate sales &amp; GST summaries for period:{' '}
            <strong className="text-slate-800">{data?.dateRange?.label || 'This Month'}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePrint}
            disabled={loading}
            className="px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer"
          >
            <FiPrinter className="w-3.5 h-3.5" />
            <span>Print Report</span>
          </button>

          <button
            type="button"
            onClick={loadReports}
            disabled={loading}
            className="px-3.5 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer"
          >
            <FiRefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-emerald-600' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={handleExportAccountant}
            disabled={zipProgress.active || loading}
            className="px-4 py-2 bg-slate-900 hover:bg-black disabled:opacity-60 text-white rounded-xl text-xs font-extrabold flex items-center gap-2 shadow-sm transition cursor-pointer"
          >
            <FiPackage className={`w-3.5 h-3.5 ${zipProgress.active && !zipProgress.done ? 'animate-pulse' : ''}`} />
            <span>{zipProgress.active ? (zipProgress.done ? 'Download Ready' : 'Exporting...') : 'Export for Accountant'}</span>
          </button>
        </div>
      </div>

      {/* Non-blocking Export Progress Banner */}
      {zipProgress.active && (
        <div className="bg-slate-900 text-white rounded-2xl p-4 shadow-md space-y-2 print:hidden">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold flex items-center gap-2">
              {zipProgress.done ? (
                <FiCheckCircle className="w-4 h-4 text-emerald-400" />
              ) : (
                <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-emerald-400 rounded-full animate-spin" />
              )}
              {zipProgress.done
                ? 'Download Ready'
                : EXPORT_STEPS[zipProgress.stepIndex] || 'Preparing Reports...'}
            </span>
            <span className="font-mono text-emerald-400 font-bold">{progressPct}%</span>
          </div>
          <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-400 rounded-full transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}

      {/* Date Range Selector & Filters */}
      <div
        ref={dateSectionRef}
        className="bg-white rounded-2xl border border-slate-100 shadow-2xs p-4 space-y-4 print:hidden"
      >
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1">
          <FiCalendar className="w-4 h-4 text-slate-400 shrink-0 mr-1" />
          {DATE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setPeriod(preset.id);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                period === preset.id
                  ? 'bg-[#16A34A] text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        {period === 'custom' && (
          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
            <span className="font-bold text-slate-500">From:</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
            />
            <span className="font-bold text-slate-500">To:</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
            />
          </div>
        )}

        {/* Secondary Filters */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-2 border-t border-slate-100">
          <select
            value={orderType}
            onChange={(e) => {
              setOrderType(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by Order Type"
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700"
          >
            <option value="all">All Order Types</option>
            <option value="qr">QR Orders</option>
            <option value="manual">Manual Billing</option>
            <option value="dine_in">Dine-In</option>
            <option value="takeaway">Takeaway</option>
            <option value="walk_in">Walk-In</option>
          </select>

          <select
            value={paymentMethod}
            onChange={(e) => {
              setPaymentMethod(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by Payment Method"
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700"
          >
            <option value="all">All Payments</option>
            <option value="cash">Cash</option>
            <option value="upi">UPI</option>
            <option value="card">Card</option>
            <option value="split">Split</option>
            <option value="other">Other</option>
          </select>

          <select
            value={tableFilter}
            onChange={(e) => {
              setTableFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by Table"
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700"
          >
            <option value="all">All Tables</option>
            {filterOpts.tables.map((t) => (
              <option key={t} value={t}>
                Table {t}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by Category"
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700"
          >
            <option value="all">All Categories</option>
            {filterOpts.categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={gstRateFilter}
            onChange={(e) => {
              setGstRateFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by GST Rate"
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700"
          >
            <option value="all">All GST Rates</option>
            {filterOpts.gstRates.map((rate) => (
              <option key={rate} value={String(rate)}>
                {rate === 0 ? '0% (Exempt)' : `${rate}%`}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={!hasActiveNarrowFilters && period === 'this_month' && activeReport === 'summary'}
            onClick={handleResetFilters}
            className="px-3 py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 rounded-xl text-xs font-bold text-slate-700 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <FiFilter className="w-3.5 h-3.5" />
            <span>Reset Filters</span>
          </button>
        </div>
      </div>

      {/* 12 Dashboard KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3 print:hidden">
        {kpiCards.map((card) => (
          <div
            key={card.label}
            className="bg-white rounded-2xl border border-slate-100 shadow-2xs p-4 flex flex-col justify-between"
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {card.label}
            </span>
            <span className={`text-base sm:text-lg font-black font-mono mt-1.5 ${card.accent}`}>
              {loading ? '...' : card.value}
            </span>
          </div>
        ))}
      </div>

      {/* 5 Charts (hidden in print view for crisp tabular output) */}
      {!loading && data?.charts && hasAnyData && (
        <div className="print:hidden">
          <ReportsGstCharts charts={data.charts} />
        </div>
      )}

      {/* Report Sub-Tabs + Export Controls */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-2xs overflow-hidden gst-print-card">
        <div className="p-4 border-b border-slate-100 flex flex-col xl:flex-row xl:items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-1 overflow-x-auto scrollbar-none pb-1 xl:pb-0">
            {reportTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveReport(tab.id);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                  activeReport === tab.id
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {['pdf', 'xlsx', 'csv'].map((fmt) => {
              const busy = exportingKey === `${activeReport}_${fmt}`;
              return (
                <button
                  key={fmt}
                  type="button"
                  disabled={loading || busy}
                  onClick={() => handleExport(activeReport, fmt)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50 ${
                    fmt === 'pdf'
                      ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200'
                      : fmt === 'xlsx'
                      ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                  }`}
                >
                  <FiDownload className="w-3.5 h-3.5" />
                  <span>{busy ? '...' : fmt === 'xlsx' ? 'Excel (.xlsx)' : fmt.toUpperCase()}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Report Table */}
        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-12 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
              <FiRefreshCw className="w-5 h-5 animate-spin text-emerald-600" />
              <span>Loading GST report data from saved order snapshots...</span>
            </div>
          ) : !hasAnyData ? (
            <EmptyGstState
              onChangeDate={handleFocusDateRange}
              onResetFilters={handleResetFilters}
            />
          ) : (
            <>
              {activeReport === 'summary' && (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 tracking-wider border-b border-slate-100">
                    <tr>
                      <th className="py-3 px-4">Particulars</th>
                      <th className="py-3 px-4 text-right">Amount / Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[
                      ['Gross Sales', formatCurrency(s.grossSales)],
                      ['Discounts', formatCurrency(s.discounts)],
                      ['Service Charges Collected', formatCurrency(s.serviceChargesCollected)],
                      ['Taxable Sales', formatCurrency(s.taxableSales)],
                      ['GST Collected', formatCurrency(s.gstCollected)],
                      ['CGST Collected', formatCurrency(s.cgstCollected)],
                      ['SGST Collected', formatCurrency(s.sgstCollected)],
                      ['IGST Collected', formatCurrency(s.igstCollected)],
                      ['Refunds', formatCurrency(s.refunds)],
                      ['Round Off', formatCurrency(s.roundOff)],
                      ['Total Bills', Number(s.totalBills || 0).toLocaleString('en-IN')],
                      ['Average Bill Value', formatCurrency(s.averageBillValue)],
                    ].map(([label, val]) => (
                      <tr key={label} className="hover:bg-slate-50/60">
                        <td className="py-3 px-4 font-semibold text-slate-800">{label}</td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">{val}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-900 text-white font-black">
                      <td className="py-3 px-4">Net Sales</td>
                      <td className="py-3 px-4 text-right font-mono">{formatCurrency(s.netSales)}</td>
                    </tr>
                  </tfoot>
                </table>
              )}

              {activeReport === 'tax_wise' &&
                ((data?.taxWiseSales || []).length === 0 ? (
                  <EmptyGstState onChangeDate={handleFocusDateRange} onResetFilters={handleResetFilters} />
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 tracking-wider border-b border-slate-100">
                      <tr>
                        <th className="py-3 px-4">GST Rate</th>
                        <th className="py-3 px-4 text-right">Taxable Sales</th>
                        <th className="py-3 px-4 text-right">GST Amount</th>
                        <th className="py-3 px-4 text-right">Invoice Count</th>
                        <th className="py-3 px-4 text-right">% of Sales</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.taxWiseSales.map((r) => (
                        <tr key={r.gstRate} className="hover:bg-slate-50/60">
                          <td className="py-3 px-4 font-bold text-slate-900">{r.gstRateLabel}</td>
                          <td className="py-3 px-4 text-right font-mono">{formatCurrency(r.taxableSales)}</td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700">{formatCurrency(r.gstAmount)}</td>
                          <td className="py-3 px-4 text-right font-mono">{r.invoiceCount}</td>
                          <td className="py-3 px-4 text-right font-mono">{r.percentOfSales}%</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-100 border-t-2 border-slate-900 font-black text-slate-900">
                        <td className="py-3 px-4">TOTAL</td>
                        <td className="py-3 px-4 text-right font-mono">{formatCurrency(totals.taxWise.taxableSales)}</td>
                        <td className="py-3 px-4 text-right font-mono text-emerald-800">{formatCurrency(totals.taxWise.gstAmount)}</td>
                        <td className="py-3 px-4 text-right font-mono">{totals.taxWise.invoiceCount}</td>
                        <td className="py-3 px-4 text-right font-mono">{totals.taxWise.percentOfSales}%</td>
                      </tr>
                    </tfoot>
                  </table>
                ))}

              {activeReport === 'item_wise' &&
                ((data?.itemWiseReport || []).length === 0 ? (
                  <EmptyGstState onChangeDate={handleFocusDateRange} onResetFilters={handleResetFilters} />
                ) : (
                  <>
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 tracking-wider border-b border-slate-100">
                        <tr>
                          <th className="py-3 px-4">Item Name</th>
                          <th className="py-3 px-4">Category</th>
                          <th className="py-3 px-4 text-right">Qty Sold</th>
                          <th className="py-3 px-4 text-right">Taxable Value</th>
                          <th className="py-3 px-4 text-right">GST Rate</th>
                          <th className="py-3 px-4 text-right">GST Amount</th>
                          <th className="py-3 px-4 text-right">Total Sales</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.itemWiseReport.map((r, i) => (
                          <tr key={`${r.itemName}-${i}`} className="hover:bg-slate-50/60">
                            <td className="py-3 px-4 font-bold text-slate-900">{r.itemName}</td>
                            <td className="py-3 px-4 text-slate-600">{r.category}</td>
                            <td className="py-3 px-4 text-right font-mono">{r.quantitySold}</td>
                            <td className="py-3 px-4 text-right font-mono">{formatCurrency(r.taxableValue)}</td>
                            <td className="py-3 px-4 text-right font-mono">{r.gstRate}%</td>
                            <td className="py-3 px-4 text-right font-mono text-emerald-700 font-semibold">{formatCurrency(r.gstAmount)}</td>
                            <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">{formatCurrency(r.totalSales)}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-slate-100 border-t-2 border-slate-900 font-black text-slate-900">
                          <td className="py-3 px-4" colSpan={2}>TOTAL</td>
                          <td className="py-3 px-4 text-right font-mono">{totals.itemWise.quantitySold}</td>
                          <td className="py-3 px-4 text-right font-mono">{formatCurrency(totals.itemWise.taxableValue)}</td>
                          <td className="py-3 px-4 text-right">—</td>
                          <td className="py-3 px-4 text-right font-mono text-emerald-800">{formatCurrency(totals.itemWise.gstAmount)}</td>
                          <td className="py-3 px-4 text-right font-mono">{formatCurrency(totals.itemWise.totalSales)}</td>
                        </tr>
                      </tfoot>
                    </table>
                    <PaginationBar pagination={data?.itemWisePagination} onPageChange={setPage} />
                  </>
                ))}

              {activeReport === 'bill_wise' &&
                ((data?.billWiseReport || []).length === 0 ? (
                  <EmptyGstState onChangeDate={handleFocusDateRange} onResetFilters={handleResetFilters} />
                ) : (
                  <>
                    <table className="w-full text-left text-xs whitespace-nowrap">
                      <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 tracking-wider border-b border-slate-100">
                        <tr>
                          <th className="py-3 px-3">Invoice #</th>
                          <th className="py-3 px-3">Date</th>
                          <th className="py-3 px-3">Order ID</th>
                          <th className="py-3 px-3">Table</th>
                          <th className="py-3 px-3">Customer</th>
                          <th className="py-3 px-3">GSTIN</th>
                          <th className="py-3 px-3 text-right">Taxable</th>
                          <th className="py-3 px-3 text-right">CGST</th>
                          <th className="py-3 px-3 text-right">SGST</th>
                          <th className="py-3 px-3 text-right">IGST</th>
                          <th className="py-3 px-3 text-right">Srv. Chg</th>
                          <th className="py-3 px-3 text-right">Discount</th>
                          <th className="py-3 px-3 text-right">Grand Total</th>
                          <th className="py-3 px-3">Payment</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.billWiseReport.map((r, i) => (
                          <tr key={`${r.invoiceNumber}-${i}`} className="hover:bg-slate-50/60">
                            <td className="py-3 px-3 font-mono font-bold">
                              <button
                                type="button"
                                onClick={() => setPreviewRow(r)}
                                className="text-emerald-700 hover:underline cursor-pointer"
                              >
                                {r.invoiceNumber}
                              </button>
                            </td>
                            <td className="py-3 px-3 text-slate-600">{r.invoiceDateFormatted}</td>
                            <td className="py-3 px-3 font-mono text-slate-600">{r.orderId}</td>
                            <td className="py-3 px-3 text-slate-600">{r.table}</td>
                            <td className="py-3 px-3 text-slate-700">{r.customerName}</td>
                            <td className="py-3 px-3 font-mono text-slate-500">{r.gstin}</td>
                            <td className="py-3 px-3 text-right font-mono">{formatCurrency(r.taxableAmount)}</td>
                            <td className="py-3 px-3 text-right font-mono">{formatCurrency(r.cgst)}</td>
                            <td className="py-3 px-3 text-right font-mono">{formatCurrency(r.sgst)}</td>
                            <td className="py-3 px-3 text-right font-mono">{formatCurrency(r.igst)}</td>
                            <td className="py-3 px-3 text-right font-mono">{formatCurrency(r.serviceCharge)}</td>
                            <td className="py-3 px-3 text-right font-mono">{formatCurrency(r.discount)}</td>
                            <td className="py-3 px-3 text-right font-mono font-bold text-slate-900">{formatCurrency(r.grandTotal)}</td>
                            <td className="py-3 px-3 font-semibold text-slate-700">{r.paymentMethod}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-slate-100 border-t-2 border-slate-900 font-black text-slate-900">
                          <td className="py-3 px-3" colSpan={2}>TOTAL</td>
                          <td className="py-3 px-3 font-mono">{totals.bills.invoices} Bills</td>
                          <td colSpan={3} />
                          <td className="py-3 px-3 text-right font-mono">{formatCurrency(totals.bills.taxableSales)}</td>
                          <td className="py-3 px-3 text-right font-mono">{formatCurrency(totals.bills.cgstCollected)}</td>
                          <td className="py-3 px-3 text-right font-mono">{formatCurrency(totals.bills.sgstCollected)}</td>
                          <td className="py-3 px-3 text-right font-mono">{formatCurrency(totals.bills.igstCollected)}</td>
                          <td className="py-3 px-3 text-right font-mono">{formatCurrency(totals.bills.serviceChargesCollected)}</td>
                          <td className="py-3 px-3 text-right font-mono">{formatCurrency(totals.bills.discounts)}</td>
                          <td className="py-3 px-3 text-right font-mono text-emerald-800">{formatCurrency(totals.bills.grandTotal)}</td>
                          <td />
                        </tr>
                      </tfoot>
                    </table>
                    <PaginationBar pagination={data?.billWisePagination} onPageChange={setPage} />
                  </>
                ))}

              {activeReport === 'sales_register' &&
                ((data?.salesRegister || []).length === 0 ? (
                  <EmptyGstState onChangeDate={handleFocusDateRange} onResetFilters={handleResetFilters} />
                ) : (
                  <>
                    <table className="w-full text-left text-xs whitespace-nowrap">
                      <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 tracking-wider border-b border-slate-100">
                        <tr>
                          <th className="py-3 px-3">Invoice #</th>
                          <th className="py-3 px-3">Date</th>
                          <th className="py-3 px-3">Order Type</th>
                          <th className="py-3 px-3">Customer</th>
                          <th className="py-3 px-3">GSTIN</th>
                          <th className="py-3 px-3 text-right">Taxable Value</th>
                          <th className="py-3 px-3 text-right">CGST</th>
                          <th className="py-3 px-3 text-right">SGST</th>
                          <th className="py-3 px-3 text-right">IGST</th>
                          <th className="py-3 px-3 text-right">Discount</th>
                          <th className="py-3 px-3 text-right">Srv. Chg</th>
                          <th className="py-3 px-3 text-right">Grand Total</th>
                          <th className="py-3 px-3">Payment</th>
                          <th className="py-3 px-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.salesRegister.map((r, i) => (
                          <tr key={`${r.invoiceNumber}-${i}`} className="hover:bg-slate-50/60">
                            <td className="py-3 px-3 font-mono font-bold">
                              <button
                                type="button"
                                onClick={() => setPreviewRow(r)}
                                className="text-emerald-700 hover:underline cursor-pointer"
                              >
                                {r.invoiceNumber}
                              </button>
                            </td>
                            <td className="py-3 px-3 text-slate-600">{r.dateFormatted}</td>
                            <td className="py-3 px-3 text-slate-700">{r.orderType}</td>
                            <td className="py-3 px-3 text-slate-700">{r.customer}</td>
                            <td className="py-3 px-3 font-mono text-slate-500">{r.gstin}</td>
                            <td className="py-3 px-3 text-right font-mono">{formatCurrency(r.taxableValue)}</td>
                            <td className="py-3 px-3 text-right font-mono">{formatCurrency(r.cgst)}</td>
                            <td className="py-3 px-3 text-right font-mono">{formatCurrency(r.sgst)}</td>
                            <td className="py-3 px-3 text-right font-mono">{formatCurrency(r.igst)}</td>
                            <td className="py-3 px-3 text-right font-mono">{formatCurrency(r.discount)}</td>
                            <td className="py-3 px-3 text-right font-mono">{formatCurrency(r.serviceCharge)}</td>
                            <td className="py-3 px-3 text-right font-mono font-bold text-slate-900">{formatCurrency(r.grandTotal)}</td>
                            <td className="py-3 px-3 font-semibold text-slate-700">{r.paymentMethod}</td>
                            <td className="py-3 px-3">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                                  r.invoiceStatus === 'Refunded'
                                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                }`}
                              >
                                {r.invoiceStatus}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-slate-100 border-t-2 border-slate-900 font-black text-slate-900">
                          <td className="py-3 px-3" colSpan={3}>TOTAL (PAID)</td>
                          <td className="py-3 px-3 font-mono" colSpan={2}>{totals.bills.invoices} Bills</td>
                          <td className="py-3 px-3 text-right font-mono">{formatCurrency(totals.bills.taxableSales)}</td>
                          <td className="py-3 px-3 text-right font-mono">{formatCurrency(totals.bills.cgstCollected)}</td>
                          <td className="py-3 px-3 text-right font-mono">{formatCurrency(totals.bills.sgstCollected)}</td>
                          <td className="py-3 px-3 text-right font-mono">{formatCurrency(totals.bills.igstCollected)}</td>
                          <td className="py-3 px-3 text-right font-mono">{formatCurrency(totals.bills.discounts)}</td>
                          <td className="py-3 px-3 text-right font-mono">{formatCurrency(totals.bills.serviceChargesCollected)}</td>
                          <td className="py-3 px-3 text-right font-mono text-emerald-800">{formatCurrency(totals.bills.grandTotal)}</td>
                          <td colSpan={2} />
                        </tr>
                      </tfoot>
                    </table>
                    <PaginationBar pagination={data?.salesRegisterPagination} onPageChange={setPage} />
                  </>
                ))}

              {activeReport === 'payment_wise' && (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 tracking-wider border-b border-slate-100">
                    <tr>
                      <th className="py-3 px-4">Payment Method</th>
                      <th className="py-3 px-4 text-right">Orders</th>
                      <th className="py-3 px-4 text-right">Taxable Sales</th>
                      <th className="py-3 px-4 text-right">GST</th>
                      <th className="py-3 px-4 text-right">Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(data?.paymentWiseReport || []).map((r) => (
                      <tr key={r.method} className="hover:bg-slate-50/60">
                        <td className="py-3 px-4 font-bold text-slate-900">{r.method}</td>
                        <td className="py-3 px-4 text-right font-mono">{r.orders}</td>
                        <td className="py-3 px-4 text-right font-mono">{formatCurrency(r.taxableSales)}</td>
                        <td className="py-3 px-4 text-right font-mono text-emerald-700 font-semibold">{formatCurrency(r.gst)}</td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">{formatCurrency(r.revenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-100 border-t-2 border-slate-900 font-black text-slate-900">
                      <td className="py-3 px-4">TOTAL</td>
                      <td className="py-3 px-4 text-right font-mono">{totals.paymentWise.orders}</td>
                      <td className="py-3 px-4 text-right font-mono">{formatCurrency(totals.paymentWise.taxableSales)}</td>
                      <td className="py-3 px-4 text-right font-mono text-emerald-800">{formatCurrency(totals.paymentWise.gst)}</td>
                      <td className="py-3 px-4 text-right font-mono">{formatCurrency(totals.paymentWise.revenue)}</td>
                    </tr>
                  </tfoot>
                </table>
              )}

              {activeReport === 'daily' &&
                ((data?.dailySummary || []).length === 0 ? (
                  <EmptyGstState onChangeDate={handleFocusDateRange} onResetFilters={handleResetFilters} />
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 tracking-wider border-b border-slate-100">
                      <tr>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4 text-right">Sales</th>
                        <th className="py-3 px-4 text-right">Taxable Sales</th>
                        <th className="py-3 px-4 text-right">GST</th>
                        <th className="py-3 px-4 text-right">Bills</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.dailySummary.map((r) => (
                        <tr key={r.date} className="hover:bg-slate-50/60">
                          <td className="py-3 px-4 font-bold text-slate-900">{r.dateFormatted}</td>
                          <td className="py-3 px-4 text-right font-mono font-bold">{formatCurrency(r.sales)}</td>
                          <td className="py-3 px-4 text-right font-mono">{formatCurrency(r.taxableSales)}</td>
                          <td className="py-3 px-4 text-right font-mono text-emerald-700 font-semibold">{formatCurrency(r.gst)}</td>
                          <td className="py-3 px-4 text-right font-mono">{r.bills}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-100 border-t-2 border-slate-900 font-black text-slate-900">
                        <td className="py-3 px-4">TOTAL</td>
                        <td className="py-3 px-4 text-right font-mono">{formatCurrency(totals.bills.grandTotal)}</td>
                        <td className="py-3 px-4 text-right font-mono">{formatCurrency(totals.bills.taxableSales)}</td>
                        <td className="py-3 px-4 text-right font-mono text-emerald-800">{formatCurrency(totals.bills.gstCollected)}</td>
                        <td className="py-3 px-4 text-right font-mono">{totals.bills.invoices}</td>
                      </tr>
                    </tfoot>
                  </table>
                ))}

              {activeReport === 'monthly' &&
                ((data?.monthlySummary || []).length === 0 ? (
                  <EmptyGstState onChangeDate={handleFocusDateRange} onResetFilters={handleResetFilters} />
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 tracking-wider border-b border-slate-100">
                      <tr>
                        <th className="py-3 px-4">Month</th>
                        <th className="py-3 px-4 text-right">Gross Sales</th>
                        <th className="py-3 px-4 text-right">Taxable Sales</th>
                        <th className="py-3 px-4 text-right">GST</th>
                        <th className="py-3 px-4 text-right">Bills</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.monthlySummary.map((r) => (
                        <tr key={r.monthKey} className="hover:bg-slate-50/60">
                          <td className="py-3 px-4 font-bold text-slate-900">{r.month}</td>
                          <td className="py-3 px-4 text-right font-mono font-bold">{formatCurrency(r.grossSales)}</td>
                          <td className="py-3 px-4 text-right font-mono">{formatCurrency(r.taxableSales)}</td>
                          <td className="py-3 px-4 text-right font-mono text-emerald-700 font-semibold">{formatCurrency(r.gst)}</td>
                          <td className="py-3 px-4 text-right font-mono">{r.bills}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-100 border-t-2 border-slate-900 font-black text-slate-900">
                        <td className="py-3 px-4">TOTAL</td>
                        <td className="py-3 px-4 text-right font-mono">{formatCurrency(totals.bills.grossSales)}</td>
                        <td className="py-3 px-4 text-right font-mono">{formatCurrency(totals.bills.taxableSales)}</td>
                        <td className="py-3 px-4 text-right font-mono text-emerald-800">{formatCurrency(totals.bills.gstCollected)}</td>
                        <td className="py-3 px-4 text-right font-mono">{totals.bills.invoices}</td>
                      </tr>
                    </tfoot>
                  </table>
                ))}

              {activeReport === 'hsn' && (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 tracking-wider border-b border-slate-100">
                    <tr>
                      <th className="py-3 px-4">HSN / SAC</th>
                      <th className="py-3 px-4">Description</th>
                      <th className="py-3 px-4 text-right">GST Rate</th>
                      <th className="py-3 px-4 text-right">Qty Sold</th>
                      <th className="py-3 px-4 text-right">Taxable Value</th>
                      <th className="py-3 px-4 text-right">GST Amount</th>
                      <th className="py-3 px-4 text-right">Total Sales</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(data?.hsnSummary || []).map((r, i) => (
                      <tr key={`${r.hsnCode}-${i}`} className="hover:bg-slate-50/60">
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">{r.hsnCode}</td>
                        <td className="py-3 px-4 text-slate-600">{r.description}</td>
                        <td className="py-3 px-4 text-right font-mono">{r.gstRate}%</td>
                        <td className="py-3 px-4 text-right font-mono">{r.quantitySold}</td>
                        <td className="py-3 px-4 text-right font-mono">{formatCurrency(r.taxableValue)}</td>
                        <td className="py-3 px-4 text-right font-mono text-emerald-700 font-semibold">{formatCurrency(r.gstAmount)}</td>
                        <td className="py-3 px-4 text-right font-mono font-bold">{formatCurrency(r.totalSales)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-100 border-t-2 border-slate-900 font-black text-slate-900">
                      <td className="py-3 px-4" colSpan={3}>TOTAL</td>
                      <td className="py-3 px-4 text-right font-mono">{totals.hsn.quantitySold}</td>
                      <td className="py-3 px-4 text-right font-mono">{formatCurrency(totals.hsn.taxableValue)}</td>
                      <td className="py-3 px-4 text-right font-mono text-emerald-800">{formatCurrency(totals.hsn.gstAmount)}</td>
                      <td className="py-3 px-4 text-right font-mono">{formatCurrency(totals.hsn.totalSales)}</td>
                    </tr>
                  </tfoot>
                </table>
              )}
            </>
          )}
        </div>
      </div>

      {/* Mandatory Disclaimer Footer */}
      <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 flex items-start gap-3 text-xs text-slate-600 leading-relaxed">
        <FiAlertCircle className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
        <p>{data?.disclaimer || MANDATORY_DISCLAIMER}</p>
      </div>

      {/* Clickable Invoice Snapshot Preview Modal */}
      <GstInvoicePreviewModal
        row={previewRow}
        restaurantName={data?.restaurantName}
        restaurantGstin={data?.gstin}
        onClose={() => setPreviewRow(null)}
      />
    </div>
  );
};

export default ReportsGstTab;
