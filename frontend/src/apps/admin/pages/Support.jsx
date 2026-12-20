import { useState, useEffect, useCallback } from 'react';
import {
  FiHelpCircle,
  FiMail,
  FiPhone,
  FiMessageCircle,
  FiCheckCircle,
  FiSend,
  FiUser,
  FiClock,
  FiAlertTriangle,
  FiFilter,
  FiX,
  FiRefreshCw,
  FiSearch,
  FiPaperclip,
  FiShield,
  FiExternalLink,
  FiCheck,
  FiLayers,
} from 'react-icons/fi';
import {
  fetchSupportTicketsApi,
  replySupportTicketApi,
  updateSupportTicketStatusApi,
  fetchAdminsApi,
  uploadSupportAttachmentApi,
} from '../services/adminService';
import { formatDate, formatDateTime, safeString } from '../utils/formatters';
import env from '../config/env.js';
import { TableSkeleton } from '../components/Skeleton';
import { EmptyState } from '../components/EmptyState';
import { io } from 'socket.io-client';
import toast from 'react-hot-toast';

export const Support = () => {
  const [tickets, setTickets] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [replyAttachments, setReplyAttachments] = useState([]);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);

  const loadTickets = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetchSupportTicketsApi({
        status: statusFilter,
        priority: priorityFilter,
        category: categoryFilter,
        search: searchQuery,
      });
      if (res?.success && res.data) {
        setTickets(res.data.tickets || []);
        if (selectedTicket) {
          const updated = res.data.tickets.find((t) => t._id === selectedTicket._id);
          if (updated) setSelectedTicket(updated);
        }
      }
    } catch (err) {
      console.error('Failed to load support tickets:', err);
      toast.error('Could not load support tickets');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, priorityFilter, categoryFilter, searchQuery, selectedTicket]);

  useEffect(() => {
    loadTickets();
  }, [statusFilter, priorityFilter, categoryFilter]);

  // Real-time socket listener for incoming restaurant tickets & replies
  useEffect(() => {
    const socket = io(env.SOCKET_URL || window.location.origin, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
    });

    socket.emit('join-admin');

    socket.on('support.created', (newTicket) => {
      toast.success(`New Ticket: #${newTicket.ticketNumber || 'CRT-TKT'}`, { icon: '🎫' });
      loadTickets();
    });

    socket.on('support.reply', (replyData) => {
      toast.success(`Ticket #${replyData.ticketNumber || ''} reply received from ${replyData.senderName || 'Merchant'}`);
      loadTickets();
    });

    return () => {
      socket.disconnect();
    };
  }, [loadTickets]);

  // Load admins list for assignment
  useEffect(() => {
    const loadAdmins = async () => {
      try {
        const res = await fetchAdminsApi();
        if (res?.success && res.data) {
          setAdmins(res.data.admins || []);
        }
      } catch (_) {}
    };
    loadAdmins();
  }, []);

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast.error('File size must be under 5 MB');
      return;
    }

    try {
      setUploadingAttachment(true);
      const res = await uploadSupportAttachmentApi(file);
      if (res?.success && res.data?.url) {
        setReplyAttachments((prev) => [...prev, res.data.url]);
        toast.success('Screenshot attached successfully');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to upload attachment');
    } finally {
      setUploadingAttachment(false);
      e.target.value = '';
    }
  };

  const handleSendReply = async (e) => {
    e.preventDefault();
    if (!replyText.trim() || !selectedTicket) return;

    try {
      setSendingReply(true);
      const res = await replySupportTicketApi(selectedTicket._id, {
        message: replyText.trim(),
        attachments: replyAttachments,
      });
      if (res?.success) {
        toast.success('Reply submitted to restaurant');
        setReplyText('');
        setReplyAttachments([]);
        loadTickets();
      }
    } catch (err) {
      toast.error('Failed to send reply');
    } finally {
      setSendingReply(false);
    }
  };

  const handleUpdateStatus = async (status) => {
    if (!selectedTicket) return;
    try {
      const res = await updateSupportTicketStatusApi(selectedTicket._id, { status });
      if (res?.success) {
        toast.success(`Ticket status updated to ${status}`);
        loadTickets();
      }
    } catch {
      toast.error('Failed to update ticket status');
    }
  };

  const handleUpdatePriority = async (priority) => {
    if (!selectedTicket) return;
    try {
      const res = await updateSupportTicketStatusApi(selectedTicket._id, { priority });
      if (res?.success) {
        toast.success(`Priority updated to ${priority}`);
        loadTickets();
      }
    } catch {
      toast.error('Failed to update priority');
    }
  };

  const handleAssignAdmin = async (adminId) => {
    if (!selectedTicket || !adminId) return;
    try {
      const res = await updateSupportTicketStatusApi(selectedTicket._id, { assignedTo: adminId });
      if (res?.success) {
        toast.success('Admin assigned to ticket');
        loadTickets();
      }
    } catch {
      toast.error('Failed to assign admin');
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

  const CATEGORIES = [
    'all',
    'getting_started',
    'menu',
    'orders',
    'qr_codes',
    'tables',
    'payments',
    'subscription',
    'manual_billing',
    'receipts',
    'analytics',
    'notifications',
    'profile',
    'settings',
    'technical',
    'general',
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-[#0F172A] tracking-tight">
            Support Desk & Tickets
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Resolve restaurant merchant queries, billing questions, and gateway troubleshooting.
          </p>
        </div>

        <button
          type="button"
          onClick={loadTickets}
          className="px-3.5 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
        >
          <FiRefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-blue-600' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Filter Tabs & Search Controls */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none text-xs">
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

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {/* Category Filter */}
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:outline-none focus:border-blue-600 capitalize cursor-pointer"
          >
            <option value="all">All Categories</option>
            {CATEGORIES.filter((c) => c !== 'all').map((cat) => (
              <option key={cat} value={cat}>
                {cat.replace('_', ' ')}
              </option>
            ))}
          </select>

          {/* Priority Filter */}
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:outline-none focus:border-blue-600 cursor-pointer"
          >
            <option value="all">All Priorities</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </select>

          {/* Search Input */}
          <div className="relative">
            <FiSearch className="absolute left-2.5 top-2.5 w-3.5 h-3.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search CRT # or subject..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadTickets()}
              className="pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:border-blue-600"
            />
          </div>
        </div>
      </div>

      {/* Tickets Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        {loading ? (
          <TableSkeleton rows={6} cols={8} />
        ) : tickets.length === 0 ? (
          <EmptyState
            icon={FiHelpCircle}
            title="No support tickets found"
            description="All restaurant tickets are resolved or no tickets match the current filter."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[10px] font-bold uppercase text-slate-500 tracking-wider">
                  <th className="py-3 px-4">Ticket Number</th>
                  <th className="py-3 px-4">Restaurant</th>
                  <th className="py-3 px-4">Subject</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Created At</th>
                  <th className="py-3 px-4">Last Updated</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tickets.map((t) => {
                  const rest = t.restaurantId || {};
                  const isClosed = t.status === 'closed';
                  return (
                    <tr
                      key={t._id}
                      onClick={() => setSelectedTicket(t)}
                      className={`transition-all cursor-pointer group ${
                        isClosed
                          ? 'grayscale opacity-50 hover:opacity-75 bg-slate-50/70'
                          : 'hover:bg-slate-50/70'
                      }`}
                    >
                      {/* Ticket Number */}
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">
                        #{t.ticketNumber || t._id?.slice(-6)?.toUpperCase()}
                      </td>

                      {/* Restaurant */}
                      <td className="py-3 px-4">
                        <div className="min-w-0">
                          <p className="font-bold text-[#0F172A] truncate">
                            {rest.restaurantName || t.clientMetadata?.restaurantName || 'Restaurant'}
                          </p>
                          <p className="text-[10px] text-slate-400 truncate">
                            {rest.ownerName || t.clientMetadata?.ownerName || 'Merchant'}
                          </p>
                        </div>
                      </td>

                      {/* Subject */}
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-800 line-clamp-1 max-w-xs group-hover:text-blue-600 transition-colors">
                          {t.subject || 'Support Ticket'}
                        </p>
                      </td>

                      {/* Category */}
                      <td className="py-3 px-4 font-medium text-slate-600 capitalize">
                        {t.category?.replace('_', ' ') || 'General'}
                      </td>

                      {/* Priority */}
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-black uppercase border ${
                            PRIORITY_BADGES[t.priority] || 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {t.priority || 'medium'}
                        </span>
                      </td>

                      {/* Status */}
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center text-[10px] font-black uppercase border ${
                            STATUS_BADGES[t.status] || 'px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {(t.status || 'open').replace('_', ' ')}
                        </span>
                      </td>

                      {/* Created At */}
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-500">
                        {formatDate(t.createdAt)}
                      </td>

                      {/* Last Updated */}
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-500">
                        {formatDate(t.updatedAt || t.createdAt)}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedTicket(t);
                          }}
                          className="px-3 py-1.5 bg-slate-100 hover:bg-blue-600 hover:text-white rounded-xl text-slate-700 font-bold text-[11px] transition-all shadow-2xs cursor-pointer"
                        >
                          View Details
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

      {/* Ticket Details & Conversation Modal */}
      {selectedTicket && (
        <div className="fixed inset-0 bg-slate-900/60 z-60 flex items-center justify-center p-4 backdrop-blur-2xs">
          <div className="bg-white rounded-2xl max-w-3xl w-full p-6 shadow-2xl border border-slate-200 flex flex-col max-h-[90vh]">
            {/* Modal Header */}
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
                <h3 className="text-base font-black text-[#0F172A] mt-1">
                  {selectedTicket.subject}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {selectedTicket.restaurantId?.restaurantName || selectedTicket.clientMetadata?.restaurantName || 'Restaurant'} • Category: {selectedTicket.category?.replace('_', ' ') || 'General'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTicket(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>

            {/* Ticket Management Controls (Status, Priority, Assigned Admin) */}
            <div className="py-3 border-b border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                  Change Status
                </label>
                <select
                  value={selectedTicket.status || 'open'}
                  onChange={(e) => handleUpdateStatus(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:outline-none focus:border-blue-600 cursor-pointer"
                >
                  <option value="open">Open</option>
                  <option value="in_progress">In Progress</option>
                  <option value="resolved">Resolved</option>
                  <option value="closed">Closed</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                  Change Priority
                </label>
                <select
                  value={selectedTicket.priority || 'medium'}
                  onChange={(e) => handleUpdatePriority(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:outline-none focus:border-blue-600 cursor-pointer"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                  Assign Admin
                </label>
                <select
                  value={selectedTicket.assignedTo?._id || selectedTicket.assignedTo || ''}
                  onChange={(e) => handleAssignAdmin(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold focus:outline-none focus:border-blue-600 cursor-pointer"
                >
                  <option value="">Unassigned</option>
                  {admins.map((adm) => (
                    <option key={adm._id} value={adm._id}>
                      {adm.name} ({adm.role})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Conversation Messages & Metadata */}
            <div className="flex-1 overflow-y-auto py-4 space-y-3.5 text-xs pr-1">
              {/* Auto-Captured Client Metadata Card */}
              {selectedTicket.clientMetadata && (
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 space-y-2">
                  <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider flex items-center gap-1.5">
                    <FiShield className="w-3.5 h-3.5 text-blue-600" />
                    Auto-Captured Merchant Environment & Metadata
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                    <div>
                      <span className="text-slate-400 block text-[9px] uppercase font-bold">Restaurant</span>
                      <span className="font-bold text-slate-800 truncate block">
                        {selectedTicket.clientMetadata.restaurantName || 'N/A'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[9px] uppercase font-bold">Phone / Email</span>
                      <span className="font-medium text-slate-800 truncate block">
                        {selectedTicket.clientMetadata.phone || selectedTicket.clientMetadata.email || 'N/A'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[9px] uppercase font-bold">Device / Browser</span>
                      <span className="font-medium text-slate-800 truncate block">
                        {selectedTicket.clientMetadata.browser} ({selectedTicket.clientMetadata.device})
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[9px] uppercase font-bold">Plan</span>
                      <span className="font-bold text-emerald-700 truncate block">
                        {selectedTicket.clientMetadata.subscriptionStatus || 'Active (Pro)'}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Thread messages */}
              {selectedTicket.messages?.map((msg, i) => {
                const isAdmin = msg.sender === 'admin';
                return (
                  <div
                    key={i}
                    className={`p-3.5 rounded-2xl border ${
                      isAdmin
                        ? 'bg-blue-50/70 border-blue-200 ml-8 text-slate-800 shadow-2xs'
                        : 'bg-white border-slate-200 mr-8 text-slate-800 shadow-2xs'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-bold text-[#0F172A] text-xs">
                        {isAdmin ? '🛡️ Admin Support' : '🏪 ' + (msg.senderName || selectedTicket.restaurantId?.restaurantName || 'Merchant')}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {formatDate(msg.createdAt)}
                      </span>
                    </div>

                    <p className="text-slate-700 whitespace-pre-wrap leading-relaxed text-xs">
                      {msg.message}
                    </p>

                    {/* Attachments preview */}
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

            {/* Admin Reply Form */}
            <form onSubmit={handleSendReply} className="pt-3 border-t border-slate-100 space-y-2.5">
              <textarea
                rows={2}
                placeholder="Type resolution / reply to restaurant owner..."
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-600"
              />

              {/* Uploaded attachments preview */}
              {replyAttachments.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {replyAttachments.map((url, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg text-[10px] font-semibold"
                    >
                      <FiPaperclip className="w-3 h-3" />
                      Attachment #{idx + 1}
                      <button
                        type="button"
                        onClick={() => setReplyAttachments((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-blue-500 hover:text-blue-800 ml-1"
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
                  <span>{uploadingAttachment ? 'Uploading...' : 'Attach File'}</span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    className="hidden"
                    onChange={handleFileUpload}
                    disabled={uploadingAttachment}
                  />
                </label>

                <button
                  type="submit"
                  disabled={sendingReply || !replyText.trim()}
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
    </div>
  );
};

export default Support;
