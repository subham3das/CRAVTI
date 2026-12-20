import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  FiHelpCircle,
  FiSearch,
  FiBookOpen,
  FiMessageSquare,
  FiPlusCircle,
  FiPaperclip,
  FiSend,
  FiRefreshCw,
  FiCheckCircle,
  FiAlertCircle,
  FiClock,
  FiX,
  FiArrowRight,
  FiChevronRight,
  FiRotateCcw,
  FiFileText,
  FiInfo,
  FiCheck,
  FiThumbsUp,
  FiThumbsDown,
  FiShield,
  FiUser,
  FiExternalLink,
} from 'react-icons/fi';
import { useAuth } from '../context/AuthContext';
import {
  fetchTicketsApi,
  createTicketApi,
  replyTicketApi,
  reopenTicketApi,
  uploadTicketAttachmentApi,
} from '../services/ticketService';
import { HELP_CATEGORIES, HELP_ARTICLES } from '../data/helpCenterArticles';
import { formatDate } from '../../../shared/utils/formatters';
import { io } from 'socket.io-client';
import env from '../../../config/env.js';
import toast from 'react-hot-toast';

export const Support = () => {
  const { user, restaurant } = useAuth();

  // Active Main Tab: 'help_center' | 'my_tickets' | 'raise_ticket'
  const [activeTab, setActiveTab] = useState('help_center');

  // ==========================================
  // TAB 1: HELP CENTER STATE
  // ==========================================
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedArticle, setSelectedArticle] = useState(null);
  const [articleFeedback, setArticleFeedback] = useState({}); // { [articleId]: 'yes' | 'no' }

  // ==========================================
  // TAB 2: MY SUPPORT TICKETS STATE
  // ==========================================
  const [tickets, setTickets] = useState([]);
  const [ticketsLoading, setTicketsLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [ticketSearch, setTicketSearch] = useState('');
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [ticketDetailModalOpen, setTicketDetailModalOpen] = useState(false);
  const [ticketReplyText, setTicketReplyText] = useState('');
  const [ticketReplyAttachments, setTicketReplyAttachments] = useState([]);
  const [sendingReply, setSendingReply] = useState(false);
  const [reopeningTicket, setReopeningTicket] = useState(false);

  // ==========================================
  // TAB 3: RAISE NEW TICKET FORM STATE
  // ==========================================
  const [formCategory, setFormCategory] = useState('general');
  const [formSubject, setFormSubject] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formPriority, setFormPriority] = useState('medium');
  const [formAttachments, setFormAttachments] = useState([]); // array of URLs
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [submittingTicket, setSubmittingTicket] = useState(false);

  // Auto-captured Client Metadata
  const clientMetadata = useMemo(() => {
    const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : 'Unknown';
    let browser = 'Desktop Browser';
    if (userAgent.includes('Chrome')) browser = 'Google Chrome';
    else if (userAgent.includes('Safari')) browser = 'Apple Safari';
    else if (userAgent.includes('Firefox')) browser = 'Mozilla Firefox';
    else if (userAgent.includes('Edge')) browser = 'Microsoft Edge';

    const isMobile = /Android|iPhone|iPad|iPod/i.test(userAgent);
    const device = isMobile ? 'Mobile Smartphone / Tablet' : 'Desktop / POS Terminal';

    return {
      restaurantId: restaurant?._id || 'N/A',
      restaurantName: restaurant?.restaurantName || user?.restaurantName || 'Craviti Restaurant',
      ownerName: restaurant?.ownerName || user?.name || 'Owner',
      phone: restaurant?.phone || user?.phone || 'N/A',
      email: restaurant?.email || user?.email || 'N/A',
      browser,
      device,
      subscriptionStatus: restaurant?.subscription?.status || 'Active (Craviti Pro)',
      currentUrl: typeof window !== 'undefined' ? window.location.href : '/support',
      timestamp: new Date().toLocaleString(),
    };
  }, [restaurant, user]);

  // Load Restaurant Support Tickets
  const loadTickets = useCallback(async () => {
    try {
      setTicketsLoading(true);
      const res = await fetchTicketsApi({
        status: statusFilter,
        search: ticketSearch,
      });
      if (res?.success && res.data) {
        setTickets(res.data.tickets || []);
        if (selectedTicket) {
          const updated = (res.data.tickets || []).find((t) => t._id === selectedTicket._id);
          if (updated) setSelectedTicket(updated);
        }
      }
    } catch (err) {
      console.warn('Could not fetch support tickets:', err.message);
    } finally {
      setTicketsLoading(false);
    }
  }, [statusFilter, ticketSearch, selectedTicket]);

  useEffect(() => {
    if (activeTab === 'my_tickets') {
      loadTickets();
    }
  }, [activeTab, statusFilter, ticketSearch]);

  // Real-time socket updates for replies & status
  useEffect(() => {
    if (!restaurant?._id) return;
    const socket = io(env.SOCKET_URL || env.API_BASE_URL || window.location.origin, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
    });

    socket.emit('join-restaurant', restaurant._id);

    socket.on('support.reply', (data) => {
      toast.success(`Support Reply Received: #${data.ticketNumber || 'Ticket'}`);
      loadTickets();
    });

    return () => {
      socket.disconnect();
    };
  }, [restaurant?._id, loadTickets]);

  // Filtered Help Articles
  const filteredArticles = useMemo(() => {
    return HELP_ARTICLES.filter((art) => {
      const matchesCategory = selectedCategory === 'all' || art.category === selectedCategory;
      const q = searchQuery.toLowerCase().trim();
      if (!q) return matchesCategory;

      const matchesQuery =
        art.title.toLowerCase().includes(q) ||
        art.problem.toLowerCase().includes(q) ||
        art.cause.toLowerCase().includes(q) ||
        (art.keywords && art.keywords.some((k) => k.toLowerCase().includes(q)));

      return matchesCategory && matchesQuery;
    });
  }, [selectedCategory, searchQuery]);

  // Handle Feedback NO: Automatically switch to Tab 3 with prefilled subject
  const handleFeedbackNo = (article) => {
    setArticleFeedback((prev) => ({ ...prev, [article.id]: 'no' }));
    toast.error("We're sorry this didn't solve your problem. Let's raise a ticket for our team!", {
      duration: 3500,
    });
    setFormCategory(article.category || 'general');
    setFormSubject(`Issue with: ${article.title}`);
    setFormDescription(
      `I followed the help article "${article.title}" but still encountered the following issue:\n\n[Please describe what happened]`
    );
    setSelectedArticle(null);
    setActiveTab('raise_ticket');
  };

  const handleFeedbackYes = (article) => {
    setArticleFeedback((prev) => ({ ...prev, [article.id]: 'yes' }));
    toast.success('Thank you for your feedback! Glad we could help.', { icon: '👍' });
  };

  // Upload Attachment Handler
  const handleFileUpload = async (e, target = 'form') => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast.error('File size must be under 5 MB');
      return;
    }

    try {
      setUploadingAttachment(true);
      const res = await uploadTicketAttachmentApi(file);
      if (res?.success && res.data?.url) {
        if (target === 'form') {
          setFormAttachments((prev) => [...prev, res.data.url]);
        } else {
          setTicketReplyAttachments((prev) => [...prev, res.data.url]);
        }
        toast.success('Screenshot attached successfully');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to upload attachment');
    } finally {
      setUploadingAttachment(false);
      e.target.value = '';
    }
  };

  // Submit New Ticket
  const handleSubmitTicket = async (e) => {
    e.preventDefault();
    if (!formSubject.trim()) {
      toast.error('Please enter a ticket subject');
      return;
    }
    if (!formDescription.trim()) {
      toast.error('Please describe your issue in detail');
      return;
    }

    try {
      setSubmittingTicket(true);
      const payload = {
        subject: formSubject.trim(),
        category: formCategory,
        priority: formPriority,
        description: formDescription.trim(),
        attachments: formAttachments,
        clientMetadata,
      };

      const res = await createTicketApi(payload);
      if (res?.success && res.data) {
        const ticketNum = res.data.ticketNumber || 'CRT-000000';
        toast.success(`Support Ticket #${ticketNum} created successfully! Our team is on it.`, {
          duration: 4000,
        });

        // Reset form
        setFormSubject('');
        setFormDescription('');
        setFormCategory('general');
        setFormPriority('medium');
        setFormAttachments([]);

        // Automatically move ticket into "My Support Tickets"
        setActiveTab('my_tickets');
        loadTickets();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit support ticket');
    } finally {
      setSubmittingTicket(false);
    }
  };

  // Submit Ticket Reply
  const handleSendTicketReply = async (e) => {
    e.preventDefault();
    if (!ticketReplyText.trim() || !selectedTicket) return;

    try {
      setSendingReply(true);
      const res = await replyTicketApi(selectedTicket._id, {
        message: ticketReplyText.trim(),
        attachments: ticketReplyAttachments,
      });

      if (res?.success && res.data) {
        toast.success('Reply submitted to support team');
        setTicketReplyText('');
        setTicketReplyAttachments([]);
        setSelectedTicket(res.data);
        loadTickets();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to send reply');
    } finally {
      setSendingReply(false);
    }
  };

  // Reopen Closed Ticket
  const handleReopenTicket = async () => {
    if (!selectedTicket) return;
    try {
      setReopeningTicket(true);
      const res = await reopenTicketApi(selectedTicket._id, 'Reopened by restaurant');
      if (res?.success && res.data) {
        toast.success(`Ticket #${res.data.ticketNumber} has been reopened`);
        setSelectedTicket(res.data);
        loadTickets();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to reopen ticket');
    } finally {
      setReopeningTicket(false);
    }
  };

  const PRIORITY_BADGES = {
    low: 'bg-slate-100 text-slate-700 border-slate-200',
    medium: 'bg-blue-50 text-blue-700 border-blue-200',
    high: 'bg-amber-50 text-amber-700 border-amber-200',
    critical: 'bg-rose-50 text-rose-700 border-rose-200',
  };

  const STATUS_BADGES = {
    open: 'px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border-amber-200',
    in_progress: 'px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border-blue-200',
    waiting_for_customer: 'px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 border-purple-200',
    resolved: 'px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border-emerald-200',
    closed: 'px-2.5 py-0.5 rounded-full bg-black text-white border-black',
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Banner Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-[#16A34A] shadow-xs">
              <FiHelpCircle className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                Help & Support
              </h1>
              <p className="text-xs text-slate-500">
                Self-service knowledgebase, quick diagnostics, and dedicated merchant support desk.
              </p>
            </div>
          </div>
        </div>

        {/* Global Navigation Tabs */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-100/90 rounded-xl border border-slate-200/60 self-start sm:self-auto overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setActiveTab('help_center')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'help_center'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
            }`}
          >
            <FiBookOpen className="w-4 h-4 text-emerald-600" />
            <span>📚 Help Center</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('my_tickets');
              loadTickets();
            }}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'my_tickets'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
            }`}
          >
            <FiMessageSquare className="w-4 h-4 text-blue-600" />
            <span>🎫 My Support Tickets</span>
            {tickets.length > 0 && (
              <span className="px-1.5 py-0.2 bg-blue-100 text-blue-800 rounded-full text-[10px] font-black">
                {tickets.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('raise_ticket')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'raise_ticket'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
            }`}
          >
            <FiPlusCircle className="w-4 h-4 text-amber-600" />
            <span>➕ Raise New Ticket</span>
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: 📚 HELP CENTER                                                    */}
      {/* ========================================================================= */}
      {activeTab === 'help_center' && (
        <div className="space-y-6">
          {/* Instant Search Bar & Hero */}
          <div
            style={{ background: 'linear-gradient(135deg, #064E3B 0%, #065F46 45%, #0F766E 100%)' }}
            className="bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-900 rounded-2xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden border border-emerald-700/40"
          >
            <div className="relative z-10 max-w-2xl space-y-3">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-emerald-100 text-xs font-black uppercase tracking-wider">
                Instant Solutions Knowledgebase
              </span>
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white drop-shadow-xs">
                How can we help your restaurant today?
              </h2>
              <p className="text-xs sm:text-sm text-emerald-100/90 leading-relaxed font-medium">
                Search step-by-step solutions for QR ordering, water bottle requests, POS billing, printer setup, and Razorpay settlements.
              </p>

              {/* Search Input */}
              <div className="relative pt-2">
                <FiSearch className="absolute left-4 top-5 w-5 h-5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search problems, error codes, printer, water bottle, menu, UPI..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-12 pr-10 py-3.5 bg-white text-slate-900 rounded-xl text-sm font-medium placeholder-slate-400 focus:outline-none focus:ring-4 focus:ring-emerald-400/30 shadow-md"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3.5 top-5 text-slate-400 hover:text-slate-600"
                  >
                    <FiX className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 15 Category Filters */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Browse By Category ({HELP_CATEGORIES.length - 1} operational areas)
              </span>
              {selectedCategory !== 'all' && (
                <button
                  type="button"
                  onClick={() => setSelectedCategory('all')}
                  className="text-xs text-emerald-600 hover:underline font-bold"
                >
                  Clear filter
                </button>
              )}
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
              {HELP_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer border ${
                    selectedCategory === cat.id
                      ? 'bg-[#16A34A] text-white border-[#16A34A] shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200/90 hover:bg-slate-50'
                  }`}
                >
                  <span>{cat.icon}</span>
                  <span>{cat.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Articles Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredArticles.length === 0 ? (
              <div className="col-span-full bg-white rounded-2xl p-8 border border-slate-200 text-center space-y-3">
                <FiHelpCircle className="w-10 h-10 text-slate-300 mx-auto" />
                <h3 className="text-base font-bold text-slate-800">No matching articles found</h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  We couldn't find an article matching &quot;{searchQuery}&quot;. Would you like to raise a direct ticket with our support engineering team?
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setFormSubject(searchQuery ? `Question regarding: ${searchQuery}` : '');
                    setActiveTab('raise_ticket');
                  }}
                  className="px-4 py-2 bg-[#16A34A] hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs inline-flex items-center gap-1.5"
                >
                  <FiPlusCircle className="w-3.5 h-3.5" />
                  Raise Support Ticket
                </button>
              </div>
            ) : (
              filteredArticles.map((article) => {
                const catObj = HELP_CATEGORIES.find((c) => c.id === article.category);
                return (
                  <div
                    key={article.id}
                    onClick={() => setSelectedArticle(article)}
                    className="bg-white rounded-2xl p-5 border border-slate-200/90 hover:border-emerald-500/80 hover:shadow-md transition-all cursor-pointer flex flex-col justify-between group"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-bold uppercase tracking-wider">
                          {catObj?.icon} {catObj?.label || article.category}
                        </span>
                        <span className="text-slate-400 font-mono flex items-center gap-1">
                          <FiClock className="w-3 h-3 text-slate-400" />
                          {article.readingTime}
                        </span>
                      </div>

                      <h3 className="text-sm font-black text-slate-900 group-hover:text-emerald-700 transition-colors leading-snug">
                        {article.title}
                      </h3>

                      <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                        <strong className="text-slate-700">Problem:</strong> {article.problem}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-slate-100 mt-4 flex items-center justify-between text-xs font-bold text-emerald-600 group-hover:translate-x-0.5 transition-transform">
                      <span>View Step-by-Step Solution</span>
                      <FiArrowRight className="w-3.5 h-3.5" />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ARTICLE READER MODAL (With "Was this helpful? YES / NO" flow)            */}
      {/* ========================================================================= */}
      {selectedArticle && (
        <div className="fixed inset-0 bg-slate-900/60 z-60 flex items-center justify-center p-4 backdrop-blur-2xs">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 flex flex-col max-h-[90vh] overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 font-bold text-[10px] uppercase border border-emerald-200">
                    {HELP_CATEGORIES.find((c) => c.id === selectedArticle.category)?.label || selectedArticle.category}
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono">
                    ⏱ {selectedArticle.readingTime}
                  </span>
                </div>
                <h2 className="text-base sm:text-lg font-black text-slate-900 leading-snug">
                  {selectedArticle.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedArticle(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto py-4 space-y-4 text-xs pr-1">
              {/* Problem Block */}
              <div className="p-3.5 bg-amber-50/70 border border-amber-200/80 rounded-xl space-y-1">
                <span className="text-[10px] font-black uppercase text-amber-800 tracking-wider flex items-center gap-1.5">
                  <FiAlertCircle className="w-3.5 h-3.5 text-amber-600" />
                  The Problem
                </span>
                <p className="text-amber-950 font-medium leading-relaxed">
                  {selectedArticle.problem}
                </p>
              </div>

              {/* Cause Block */}
              <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl space-y-1">
                <span className="text-[10px] font-black uppercase text-slate-500 tracking-wider flex items-center gap-1.5">
                  <FiInfo className="w-3.5 h-3.5 text-slate-500" />
                  Root Cause
                </span>
                <p className="text-slate-700 leading-relaxed">
                  {selectedArticle.cause}
                </p>
              </div>

              {/* Step-by-Step Solution */}
              <div className="space-y-2.5 pt-2">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
                  <FiCheckCircle className="w-4 h-4 text-emerald-600" />
                  Step-by-Step Solution
                </h4>
                <div className="space-y-2">
                  {selectedArticle.solution?.map((step, idx) => (
                    <div
                      key={idx}
                      className="p-3 bg-white border border-slate-200/80 rounded-xl flex items-start gap-3 shadow-2xs"
                    >
                      <div className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 font-black text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </div>
                      <p className="text-slate-700 leading-relaxed font-medium">
                        {step}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Related Articles */}
              {selectedArticle.relatedArticles?.length > 0 && (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    Related Topics
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {selectedArticle.relatedArticles.map((rel, i) => (
                      <span
                        key={i}
                        className="px-2.5 py-1 bg-slate-100 rounded-lg text-slate-700 text-[11px] font-semibold"
                      >
                        🔗 {rel}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer: Was this helpful? YES / NO */}
            <div className="border-t border-slate-100 pt-3 flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-50/60 -mx-6 -mb-6 p-4">
              <span className="text-xs font-bold text-slate-700">
                👍 Was this article helpful?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleFeedbackYes(selectedArticle)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border ${
                    articleFeedback[selectedArticle.id] === 'yes'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-emerald-700 border-emerald-300 hover:bg-emerald-50'
                  }`}
                >
                  <FiThumbsUp className="w-3.5 h-3.5" />
                  YES
                </button>

                <button
                  type="button"
                  onClick={() => handleFeedbackNo(selectedArticle)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border ${
                    articleFeedback[selectedArticle.id] === 'no'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-white text-rose-700 border-rose-300 hover:bg-rose-50'
                  }`}
                >
                  <FiThumbsDown className="w-3.5 h-3.5" />
                  NO (Raise Ticket)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: 🎫 MY SUPPORT TICKETS (Strict Tenant Isolation)                     */}
      {/* ========================================================================= */}
      {activeTab === 'my_tickets' && (
        <div className="space-y-4">
          {/* Controls Bar */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto text-xs">
              {['all', 'open', 'in_progress', 'resolved', 'closed'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap capitalize cursor-pointer ${
                    statusFilter === st
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {st.replace('_', ' ')}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <FiSearch className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search ticket # or subject..."
                  value={ticketSearch}
                  onChange={(e) => setTicketSearch(e.target.value)}
                  className="pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:border-blue-600"
                />
              </div>

              <button
                type="button"
                onClick={loadTickets}
                className="p-2 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-xl text-slate-600 transition-colors cursor-pointer"
                title="Refresh Tickets"
              >
                <FiRefreshCw className={`w-3.5 h-3.5 ${ticketsLoading ? 'animate-spin text-blue-600' : ''}`} />
              </button>
            </div>
          </div>

          {/* Tickets Table */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
            {ticketsLoading ? (
              <div className="p-12 text-center text-slate-400 text-xs font-semibold">
                Loading support tickets...
              </div>
            ) : tickets.length === 0 ? (
              <div className="p-12 text-center space-y-3">
                <FiMessageSquare className="w-12 h-12 text-slate-300 mx-auto" />
                <h3 className="text-base font-bold text-slate-800">No support tickets found</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  You haven&apos;t raised any support tickets yet or no tickets match the current filter.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('raise_ticket')}
                  className="px-4 py-2 bg-[#16A34A] hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FiPlusCircle className="w-3.5 h-3.5" />
                  Raise New Ticket
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[10px] font-bold uppercase text-slate-500 tracking-wider">
                      <th className="py-3 px-4">Ticket Number</th>
                      <th className="py-3 px-4">Subject</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">Priority</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Created Date</th>
                      <th className="py-3 px-4">Updated Date</th>
                      <th className="py-3 px-4">Assigned Admin</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {tickets.map((t) => {
                      const isClosed = t.status === 'closed';
                      return (
                      <tr
                        key={t._id}
                        onClick={() => {
                          setSelectedTicket(t);
                          setTicketDetailModalOpen(true);
                        }}
                        className={`transition-all cursor-pointer group ${
                          isClosed
                            ? 'grayscale opacity-50 hover:opacity-75 bg-slate-50/70'
                            : 'hover:bg-slate-50/70'
                        }`}
                      >
                        <td className="py-3.5 px-4 font-mono font-black text-slate-900">
                          #{t.ticketNumber || t._id?.slice(-6)?.toUpperCase()}
                        </td>

                        <td className="py-3.5 px-4">
                          <p className="font-bold text-slate-900 group-hover:text-blue-600 transition-colors line-clamp-1 max-w-xs">
                            {t.subject}
                          </p>
                        </td>

                        <td className="py-3.5 px-4 capitalize font-medium text-slate-600">
                          {t.category?.replace('_', ' ') || 'General'}
                        </td>

                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-black uppercase border ${
                              PRIORITY_BADGES[t.priority] || 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {t.priority}
                          </span>
                        </td>

                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center text-[10px] font-black uppercase border ${
                              STATUS_BADGES[t.status] || 'px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                          >
                            {(t.status || 'open').replace('_', ' ')}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 font-mono text-[11px] text-slate-500">
                          {formatDate(t.createdAt)}
                        </td>

                        <td className="py-3.5 px-4 font-mono text-[11px] text-slate-500">
                          {formatDate(t.updatedAt || t.createdAt)}
                        </td>

                        <td className="py-3.5 px-4 text-slate-600">
                          {t.assignedTo?.name || t.assignedAdminName || 'Craviti Support Desk'}
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedTicket(t);
                              setTicketDetailModalOpen(true);
                            }}
                            className="px-3 py-1 bg-slate-100 hover:bg-blue-600 hover:text-white rounded-lg text-slate-700 font-bold text-[11px] transition-all shadow-2xs cursor-pointer"
                          >
                            Open Details
                          </button>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TICKET DETAILS & CONVERSATION MODAL                                        */}
      {/* ========================================================================= */}
      {ticketDetailModalOpen && selectedTicket && (
        <div className="fixed inset-0 bg-slate-900/60 z-60 flex items-center justify-center p-4 backdrop-blur-2xs">
          <div className="bg-white rounded-2xl max-w-3xl w-full p-6 shadow-2xl border border-slate-200 flex flex-col max-h-[90vh] overflow-hidden">
            {/* Header */}
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-black text-blue-700 bg-blue-50 px-2 py-0.5 rounded text-xs border border-blue-200">
                    #{selectedTicket.ticketNumber || selectedTicket._id?.slice(-6)?.toUpperCase()}
                  </span>
                  <span
                    className={`inline-flex items-center text-[10px] font-black uppercase border ${
                      STATUS_BADGES[selectedTicket.status] || 'px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    {(selectedTicket.status || 'open').replace('_', ' ')}
                  </span>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-black uppercase border ${
                      PRIORITY_BADGES[selectedTicket.priority] || 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {selectedTicket.priority} Priority
                  </span>
                </div>
                <h3 className="text-base font-black text-slate-900 mt-1">
                  {selectedTicket.subject}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Assigned Support: <strong>{selectedTicket.assignedTo?.name || selectedTicket.assignedAdminName || 'Craviti Technical Support Team'}</strong>
                </p>
              </div>

              <div className="flex items-center gap-2">
                {(selectedTicket.status === 'closed' || selectedTicket.status === 'resolved') && (
                  <button
                    type="button"
                    onClick={handleReopenTicket}
                    disabled={reopeningTicket}
                    className="px-3 py-1.5 bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <FiRotateCcw className={`w-3.5 h-3.5 ${reopeningTicket ? 'animate-spin' : ''}`} />
                    Reopen Ticket
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setTicketDetailModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                >
                  <FiX className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Conversation Thread & Timeline */}
            <div className="flex-1 overflow-y-auto py-4 space-y-3.5 text-xs pr-1">
              {/* Status History Timeline Snippet */}
              {selectedTicket.statusHistory?.length > 0 && (
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1.5">
                  <span className="text-[10px] font-bold uppercase text-slate-400 tracking-wider flex items-center gap-1">
                    <FiClock className="w-3 h-3 text-slate-400" />
                    Lifecycle Timeline
                  </span>
                  <div className="flex flex-wrap gap-2 text-[11px]">
                    {selectedTicket.statusHistory.map((sh, idx) => (
                      <span
                        key={idx}
                        className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-600 font-mono"
                      >
                        {formatDate(sh.timestamp)}: <strong>{sh.status}</strong> by {sh.changedBy}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Message Thread */}
              {selectedTicket.messages?.map((msg, i) => {
                const isAdmin = msg.sender === 'admin';
                return (
                  <div
                    key={i}
                    className={`p-4 rounded-2xl border ${
                      isAdmin
                        ? 'bg-blue-50/70 border-blue-200 mr-8 text-slate-800 shadow-2xs'
                        : 'bg-white border-slate-200/90 ml-8 text-slate-800 shadow-2xs'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full ${isAdmin ? 'bg-blue-600' : 'bg-emerald-600'}`} />
                        <span className="font-bold text-slate-900 text-xs">
                          {isAdmin ? '🛡️ Craviti Support Engineering' : '🏪 ' + (msg.senderName || 'Restaurant')}
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {formatDate(msg.createdAt)}
                      </span>
                    </div>

                    <p className="whitespace-pre-wrap leading-relaxed text-xs text-slate-700">
                      {msg.message}
                    </p>

                    {/* Attachments inside message */}
                    {msg.attachments?.length > 0 && (
                      <div className="mt-2.5 pt-2 border-t border-slate-200/60 flex flex-wrap gap-2">
                        {msg.attachments.map((att, aIdx) => (
                          <a
                            key={aIdx}
                            href={att}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-[11px] font-semibold text-blue-600 hover:underline"
                          >
                            <FiPaperclip className="w-3 h-3" />
                            <span>Attachment #{aIdx + 1}</span>
                            <FiExternalLink className="w-3 h-3 text-slate-400" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Reply Form */}
            <form onSubmit={handleSendTicketReply} className="pt-3 border-t border-slate-100 space-y-2.5">
              <textarea
                rows={2}
                placeholder="Type your response to the support team..."
                value={ticketReplyText}
                onChange={(e) => setTicketReplyText(e.target.value)}
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-600"
              />

              {/* Uploaded attachments badge preview */}
              {ticketReplyAttachments.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {ticketReplyAttachments.map((url, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg text-[11px] font-semibold"
                    >
                      <FiPaperclip className="w-3 h-3" />
                      Attached File #{idx + 1}
                      <button
                        type="button"
                        onClick={() => setTicketReplyAttachments((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-blue-500 hover:text-blue-800"
                      >
                        ✕
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all cursor-pointer">
                  <FiPaperclip className="w-3.5 h-3.5" />
                  <span>{uploadingAttachment ? 'Uploading...' : 'Attach Screenshot'}</span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    className="hidden"
                    onChange={(e) => handleFileUpload(e, 'reply')}
                    disabled={uploadingAttachment}
                  />
                </label>

                <button
                  type="submit"
                  disabled={sendingReply || !ticketReplyText.trim()}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <FiSend className="w-3.5 h-3.5" />
                  {sendingReply ? 'Sending...' : 'Send Reply'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: ➕ RAISE NEW TICKET                                                */}
      {/* ========================================================================= */}
      {activeTab === 'raise_ticket' && (
        <div className="max-w-3xl mx-auto space-y-6">
          {/* Header Callout Message */}
          <div className="p-4 sm:p-5 bg-amber-50/80 border border-amber-200 rounded-2xl flex items-start gap-3.5 shadow-2xs">
            <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0 mt-0.5">
              <FiHelpCircle className="w-4 h-4" />
            </div>
            <div className="space-y-0.5">
              <h3 className="text-sm font-bold text-amber-950">
                Couldn&apos;t find your answer in the Help Center?
              </h3>
              <p className="text-xs text-amber-900/90 leading-relaxed">
                Raise a ticket and our platform engineering support team will assist you immediately.
              </p>
            </div>
          </div>

          {/* Ticket Form */}
          <form
            onSubmit={handleSubmitTicket}
            className="bg-white rounded-2xl border border-slate-200/90 p-6 sm:p-7 shadow-2xs space-y-5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Category Dropdown */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Category <span className="text-red-500">*</span>
                </label>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:bg-white focus:border-emerald-600"
                >
                  {HELP_CATEGORIES.filter((c) => c.id !== 'all').map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.icon} {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Priority Dropdown */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Priority <span className="text-red-500">*</span>
                </label>
                <select
                  value={formPriority}
                  onChange={(e) => setFormPriority(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:bg-white focus:border-emerald-600"
                >
                  <option value="low">🟢 Low (General inquiry / feedback)</option>
                  <option value="medium">🔵 Medium (Normal operational question)</option>
                  <option value="high">🟠 High (Impacting floor dining flow)</option>
                  <option value="critical">🔴 Critical (Complete outage / payments blocked)</option>
                </select>
              </div>
            </div>

            {/* Subject */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Subject <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                placeholder="Brief summary of your issue (e.g. Water bottle price not syncing with table #4)"
                value={formSubject}
                onChange={(e) => setFormSubject(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:bg-white focus:border-emerald-600"
              />
            </div>

            {/* Detailed Description */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Issue Description <span className="text-red-500">*</span>
              </label>
              <textarea
                rows={4}
                placeholder="Explain the steps you took, expected outcome, and error message observed..."
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:bg-white focus:border-emerald-600"
              />
            </div>

            {/* Attachments Upload */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Attachments & Screenshots (Optional)
              </label>
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-2 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all cursor-pointer">
                  <FiPaperclip className="w-4 h-4 text-slate-500" />
                  <span>{uploadingAttachment ? 'Uploading file...' : 'Choose File / Screenshot'}</span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    className="hidden"
                    onChange={(e) => handleFileUpload(e, 'form')}
                    disabled={uploadingAttachment}
                  />
                </label>
                <span className="text-[11px] text-slate-400">PNG, JPG, PDF up to 5 MB</span>
              </div>

              {/* Uploaded attachments preview */}
              {formAttachments.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {formAttachments.map((url, idx) => (
                    <div
                      key={idx}
                      className="inline-flex items-center gap-2 px-3 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-semibold"
                    >
                      <FiCheck className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Attachment {idx + 1}</span>
                      <button
                        type="button"
                        onClick={() => setFormAttachments((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-emerald-600 hover:text-emerald-900 ml-1"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Auto-Captured Read-Only Client Metadata */}
            <div className="p-4 bg-slate-50/80 rounded-2xl border border-slate-200/80 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase text-slate-500 tracking-wider flex items-center gap-1.5">
                  <FiShield className="w-3.5 h-3.5 text-emerald-600" />
                  Auto-Captured Diagnostics (Read-Only)
                </span>
                <span className="text-[10px] font-mono text-slate-400">
                  Transmitted with ticket for fast technical resolution
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-[11px]">
                <div className="p-2 bg-white rounded-lg border border-slate-200/60">
                  <span className="text-slate-400 block text-[9px] uppercase font-bold">Restaurant ID</span>
                  <span className="font-mono font-bold text-slate-800 truncate block">{clientMetadata.restaurantId}</span>
                </div>
                <div className="p-2 bg-white rounded-lg border border-slate-200/60">
                  <span className="text-slate-400 block text-[9px] uppercase font-bold">Restaurant Name</span>
                  <span className="font-bold text-slate-800 truncate block">{clientMetadata.restaurantName}</span>
                </div>
                <div className="p-2 bg-white rounded-lg border border-slate-200/60">
                  <span className="text-slate-400 block text-[9px] uppercase font-bold">Owner Contact</span>
                  <span className="font-bold text-slate-800 truncate block">{clientMetadata.phone}</span>
                </div>
                <div className="p-2 bg-white rounded-lg border border-slate-200/60">
                  <span className="text-slate-400 block text-[9px] uppercase font-bold">Device & OS</span>
                  <span className="font-medium text-slate-800 truncate block">{clientMetadata.device}</span>
                </div>
                <div className="p-2 bg-white rounded-lg border border-slate-200/60">
                  <span className="text-slate-400 block text-[9px] uppercase font-bold">Browser</span>
                  <span className="font-medium text-slate-800 truncate block">{clientMetadata.browser}</span>
                </div>
                <div className="p-2 bg-white rounded-lg border border-slate-200/60">
                  <span className="text-slate-400 block text-[9px] uppercase font-bold">Subscription</span>
                  <span className="font-bold text-emerald-700 truncate block">{clientMetadata.subscriptionStatus}</span>
                </div>
              </div>
            </div>

            {/* Action Buttons: Submit Ticket & Reset */}
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setFormSubject('');
                  setFormDescription('');
                  setFormCategory('general');
                  setFormPriority('medium');
                  setFormAttachments([]);
                }}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-bold transition-all cursor-pointer"
              >
                Reset Form
              </button>

              <button
                type="submit"
                disabled={submittingTicket || !formSubject.trim() || !formDescription.trim()}
                className="px-5 py-2.5 bg-[#16A34A] hover:bg-emerald-700 disabled:opacity-40 text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center gap-2 cursor-pointer"
              >
                <FiSend className="w-3.5 h-3.5" />
                {submittingTicket ? 'Submitting Ticket...' : 'Submit Support Ticket'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default Support;
