import { useState, useEffect, useCallback } from 'react';
import {
  FiBell,
  FiPlus,
  FiSend,
  FiCalendar,
  FiUsers,
  FiFilter,
  FiCheckCircle,
  FiAlertTriangle,
  FiTrash2,
  FiRefreshCw,
  FiX,
} from 'react-icons/fi';
import {
  fetchAnnouncementsApi,
  createAnnouncementApi,
  updateAnnouncementStatusApi,
} from '../services/adminService';
import { formatDate, safeString } from '../utils/formatters';
import { TableSkeleton } from '../components/Skeleton';
import { EmptyState } from '../components/EmptyState';
import toast from 'react-hot-toast';

export const Announcements = () => {
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);

  // Form State
  const [form, setForm] = useState({
    title: '',
    message: '',
    targetAudience: 'everyone', // 'everyone' | 'verified_only' | 'trial_only' | 'subscribed_only'
    publishDate: new Date().toISOString().split('T')[0],
    expiryDate: '',
  });

  const loadAnnouncements = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetchAnnouncementsApi();
      if (res?.success && res.data) {
        setAnnouncements(res.data.announcements || []);
      }
    } catch (err) {
      console.error('Failed to load announcements:', err);
      toast.error('Could not load announcements');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnnouncements();
  }, [loadAnnouncements]);

  const handleCreateAnnouncement = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.message.trim()) {
      toast.error('Title and description are required');
      return;
    }

    try {
      setCreating(true);
      const res = await createAnnouncementApi({
        title: form.title,
        message: form.message,
        type: 'platform_broadcast',
        targetAudience: form.targetAudience,
        publishDate: form.publishDate,
        expiryDate: form.expiryDate,
      });

      if (res?.success) {
        toast.success('Announcement broadcasted successfully to restaurants');
        setShowCreateModal(false);
        setForm({
          title: '',
          message: '',
          targetAudience: 'everyone',
          publishDate: new Date().toISOString().split('T')[0],
          expiryDate: '',
        });
        loadAnnouncements();
      }
    } catch {
      toast.error('Failed to broadcast announcement');
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteAnnouncement = async (id) => {
    if (!window.confirm('Are you sure you want to delete this announcement?')) return;
    try {
      await updateAnnouncementStatusApi(id, 'archived');
      toast.success('Announcement deleted');
      loadAnnouncements();
    } catch {
      toast.error('Could not delete announcement');
    }
  };

  const AUDIENCE_LABELS = {
    everyone: 'All Restaurants',
    verified_only: 'Verified Only',
    trial_only: 'Trial Users Only',
    subscribed_only: 'Subscribed Restaurants Only',
    all: 'All Restaurants',
    verified: 'Verified Only',
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-[#0F172A] tracking-tight">
            Announcements & Broadcasts
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Broadcast platform updates, scheduled maintenance notices, or policy notices directly to restaurants.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={loadAnnouncements}
            className="px-3.5 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5"
          >
            <FiRefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-blue-600' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-500/20 flex items-center gap-1.5"
          >
            <FiPlus className="w-4 h-4" />
            Create Announcement
          </button>
        </div>
      </div>

      {/* Announcements Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        {loading ? (
          <TableSkeleton rows={5} cols={5} />
        ) : announcements.length === 0 ? (
          <EmptyState
            icon={FiBell}
            title="No announcements broadcasted"
            description="Create your first platform broadcast message using the button above."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[10px] font-bold uppercase text-slate-500 tracking-wider">
                  <th className="py-3 px-4">Title & Preview</th>
                  <th className="py-3 px-4">Target Audience</th>
                  <th className="py-3 px-4">Created Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {announcements.map((a) => {
                  const isExpired = a.status === 'archived' || (a.expiryDate && new Date(a.expiryDate) < new Date());
                  return (
                    <tr key={a._id} className="hover:bg-slate-50/60 transition-colors">
                      {/* Title & Preview */}
                      <td className="py-3.5 px-4 max-w-sm">
                        <p className="font-bold text-[#0F172A] truncate text-xs">{a.title}</p>
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">{a.message}</p>
                      </td>

                      {/* Target Audience */}
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                          <FiUsers className="w-3 h-3" />
                          {AUDIENCE_LABELS[a.targetAudience] || a.targetAudience || 'All Restaurants'}
                        </span>
                      </td>

                      {/* Created Date */}
                      <td className="py-3.5 px-4 font-mono text-[11px] text-slate-500">
                        {formatDate(a.createdAt)}
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-black uppercase border ${
                            !isExpired
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {!isExpired ? 'Active' : 'Expired'}
                        </span>
                      </td>

                      {/* Action: Delete */}
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteAnnouncement(a._id)}
                          title="Delete Announcement"
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                        >
                          <FiTrash2 className="w-4 h-4" />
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

      {/* Create Announcement Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-slate-900/60 z-60 flex items-center justify-center p-4 backdrop-blur-2xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-[#0F172A]">Broadcast Announcement</h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateAnnouncement} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Announcement Title</label>
                <input
                  type="text"
                  placeholder="e.g. Scheduled Platform Upgrade / Route Maintenance"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:bg-white focus:outline-none focus:border-blue-600"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Target Audience</label>
                <select
                  value={form.targetAudience}
                  onChange={(e) => setForm({ ...form, targetAudience: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:bg-white focus:outline-none focus:border-blue-600"
                >
                  <option value="everyone">All Restaurants</option>
                  <option value="verified_only">Verified Only</option>
                  <option value="trial_only">Trial Users Only</option>
                  <option value="subscribed_only">Subscribed Restaurants Only</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Publish Date</label>
                  <input
                    type="date"
                    value={form.publishDate}
                    onChange={(e) => setForm({ ...form, publishDate: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:bg-white focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Expiry Date (Optional)</label>
                  <input
                    type="date"
                    value={form.expiryDate}
                    onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:bg-white focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Description / Content</label>
                <textarea
                  rows={4}
                  placeholder="Enter full announcement details for restaurant owners..."
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:bg-white focus:outline-none focus:border-blue-600"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 rounded-xl font-bold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold shadow-xs flex items-center gap-1.5"
                >
                  <FiSend className="w-3.5 h-3.5" />
                  {creating ? 'Broadcasting...' : 'Broadcast Announcement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
export default Announcements;
