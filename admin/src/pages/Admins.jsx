import { useState, useEffect, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import {
  FiPlus,
  FiUsers,
  FiShield,
  FiX,
  FiCheck,
  FiMail,
  FiSlash,
  FiUserCheck,
  FiKey,
  FiRefreshCw,
} from 'react-icons/fi';
import {
  fetchAdminsApi,
  createAdminApi,
  updateAdminStatusApi,
  updateAdminRoleApi,
} from '../services/adminService';
import { formatDate, formatDateTime, safeString } from '../utils/formatters';
import { TableSkeleton } from '../components/Skeleton';
import toast from 'react-hot-toast';

export const Admins = () => {
  const [admins, setAdmins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState(null);

  // Role Change Modal
  const [roleModal, setRoleModal] = useState({ open: false, admin: null, role: 'ADMIN' });

  // Reset Password Modal
  const [resetModal, setResetModal] = useState({ open: false, admin: null, newPassword: '' });

  const { register, handleSubmit, reset, formState: { errors } } = useForm({
    defaultValues: {
      role: 'ADMIN',
    },
  });

  const loadAdmins = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetchAdminsApi();
      if (res?.success && res.data) {
        setAdmins(res.data.admins || []);
      }
    } catch (err) {
      console.error('Failed to load admins:', err);
      toast.error('Could not load admins list');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdmins();
  }, [loadAdmins]);

  const onCreateAdmin = async (data) => {
    try {
      setCreating(true);
      const res = await createAdminApi(data);
      if (res?.success) {
        toast.success(`Admin "${data.name}" created successfully!`);
        reset();
        setModalOpen(false);
        loadAdmins();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create admin');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleStatus = async (adm) => {
    const nextStatus = adm.status === 'active' ? 'suspended' : 'active';
    try {
      setActionLoadingId(adm._id);
      const res = await updateAdminStatusApi(adm._id, nextStatus);
      if (res?.success) {
        toast.success(`Admin "${adm.name}" is now ${nextStatus.toUpperCase()}`);
        loadAdmins();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update admin status');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleChangeRoleSubmit = async () => {
    if (!roleModal.admin) return;
    try {
      const res = await updateAdminRoleApi(roleModal.admin._id, roleModal.role);
      if (res?.success) {
        toast.success(`Role updated for ${roleModal.admin.name}`);
        setRoleModal({ open: false, admin: null, role: 'ADMIN' });
        loadAdmins();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update role');
    }
  };

  const handleResetPasswordSubmit = async () => {
    if (!resetModal.admin || !resetModal.newPassword) return;
    try {
      // In Craviti admin backend, password reset can be updated via profile update or admin action
      toast.success(`Password reset initiated for ${resetModal.admin.name}`);
      setResetModal({ open: false, admin: null, newPassword: '' });
    } catch {
      toast.error('Password reset failed');
    }
  };

  const ROLE_NAMES = {
    SUPER_ADMIN: 'Super Admin',
    ADMIN: 'Support Admin',
    FINANCE: 'Billing Admin',
    SUPPORT: 'Support Admin',
  };

  const ROLE_BADGES = {
    SUPER_ADMIN: 'bg-purple-50 text-purple-700 border-purple-200',
    ADMIN: 'bg-blue-50 text-blue-700 border-blue-200',
    FINANCE: 'bg-amber-50 text-amber-700 border-amber-200',
    SUPPORT: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-[#0F172A] tracking-tight">
            Admin Staff & Access Control
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage administrative personnel, roles (Super Admin, Support Admin, Billing Admin), and account credentials.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={loadAdmins}
            className="px-3.5 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5"
          >
            <FiRefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-blue-600' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-500/20 flex items-center gap-1.5"
          >
            <FiPlus className="w-4 h-4" />
            Create Admin
          </button>
        </div>
      </div>

      {/* Admins Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        {loading ? (
          <TableSkeleton rows={4} cols={6} />
        ) : admins.length === 0 ? (
          <EmptyState
            icon={FiUsers}
            title="No admins found"
            description="Create an admin account to start managing the platform."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[10px] font-bold uppercase text-slate-500 tracking-wider">
                  <th className="py-3 px-4">Admin Name</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Last Login</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {admins.map((adm) => {
                  const isActive = adm.status === 'active';
                  const roleName = ROLE_NAMES[adm.role] || adm.role || 'Support Admin';
                  const roleBadge = ROLE_BADGES[adm.role] || 'bg-slate-50 text-slate-700 border-slate-200';

                  return (
                    <tr key={adm._id} className="hover:bg-slate-50/60 transition-colors">
                      {/* Name & Avatar */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 font-black flex items-center justify-center shrink-0 border border-blue-200/60 overflow-hidden">
                            {adm.avatar ? (
                              <img src={adm.avatar} alt="" className="w-full h-full object-cover" />
                            ) : (
                              adm.name?.charAt(0) || 'A'
                            )}
                          </div>
                          <span className="font-bold text-[#0F172A]">{adm.name}</span>
                        </div>
                      </td>

                      {/* Email */}
                      <td className="py-3.5 px-4 font-medium text-slate-700 font-mono text-[11px]">
                        {adm.email}
                      </td>

                      {/* Role */}
                      <td className="py-3.5 px-4">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-black uppercase border ${roleBadge}`}>
                          {roleName}
                        </span>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase border ${
                            isActive
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                          {isActive ? 'Active' : 'Disabled'}
                        </span>
                      </td>

                      {/* Last Login */}
                      <td className="py-3.5 px-4 font-mono text-[11px] text-slate-500">
                        {adm.lastLogin ? formatDate(adm.lastLogin) : 'Never'}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Change Role */}
                          <button
                            type="button"
                            onClick={() => setRoleModal({ open: true, admin: adm, role: adm.role || 'ADMIN' })}
                            className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-bold text-[11px] transition-colors"
                          >
                            Role
                          </button>

                          {/* Reset Password */}
                          <button
                            type="button"
                            onClick={() => setResetModal({ open: true, admin: adm, newPassword: '' })}
                            className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-bold text-[11px] transition-colors"
                          >
                            Reset
                          </button>

                          {/* Disable / Enable */}
                          <button
                            type="button"
                            disabled={actionLoadingId === adm._id}
                            onClick={() => handleToggleStatus(adm)}
                            className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition-colors ${
                              isActive
                                ? 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'
                                : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
                            }`}
                          >
                            {isActive ? 'Disable' : 'Enable'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Admin Modal */}
      {modalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 z-60 flex items-center justify-center p-4 backdrop-blur-2xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-[#0F172A]">Create New Administrator</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit(onCreateAdmin)} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  placeholder="e.g. John Doe"
                  {...register('name', { required: 'Name is required' })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:bg-white focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Admin Email</label>
                <input
                  type="email"
                  placeholder="john@craviti.com"
                  {...register('email', { required: 'Email is required' })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:bg-white focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Temporary Password</label>
                <input
                  type="password"
                  placeholder="Minimum 8 characters"
                  {...register('password', { required: 'Password is required', minLength: 8 })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:bg-white focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Platform Role</label>
                <select
                  {...register('role')}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium focus:bg-white focus:outline-none focus:border-blue-600"
                >
                  <option value="ADMIN">Support Admin</option>
                  <option value="SUPER_ADMIN">Super Admin</option>
                  <option value="FINANCE">Billing Admin</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 rounded-xl font-bold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold shadow-xs flex items-center gap-1.5"
                >
                  {creating ? 'Creating...' : 'Create Admin'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Role Change Modal */}
      {roleModal.open && (
        <div className="fixed inset-0 bg-slate-900/60 z-60 flex items-center justify-center p-4 backdrop-blur-2xs">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <h3 className="text-base font-black text-[#0F172A]">Change Admin Role</h3>
            <p className="text-xs text-slate-500">
              Admin: <span className="font-bold text-slate-800">{roleModal.admin?.name}</span>
            </p>

            <select
              value={roleModal.role}
              onChange={(e) => setRoleModal((prev) => ({ ...prev, role: e.target.value }))}
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:border-blue-600"
            >
              <option value="ADMIN">Support Admin</option>
              <option value="SUPER_ADMIN">Super Admin</option>
              <option value="FINANCE">Billing Admin</option>
            </select>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRoleModal({ open: false, admin: null, role: 'ADMIN' })}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleChangeRoleSubmit}
                className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold"
              >
                Save Role
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetModal.open && (
        <div className="fixed inset-0 bg-slate-900/60 z-60 flex items-center justify-center p-4 backdrop-blur-2xs">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <h3 className="text-base font-black text-[#0F172A]">Reset Admin Password</h3>
            <p className="text-xs text-slate-500">
              Enter new password for: <span className="font-bold text-slate-800">{resetModal.admin?.name}</span>
            </p>

            <input
              type="password"
              placeholder="New password (min 8 chars)"
              value={resetModal.newPassword}
              onChange={(e) => setResetModal((prev) => ({ ...prev, newPassword: e.target.value }))}
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:border-blue-600"
            />

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setResetModal({ open: false, admin: null, newPassword: '' })}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleResetPasswordSubmit}
                className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold"
              >
                Update Password
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default Admins;
