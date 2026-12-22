import { useMemo, useState } from 'react';
import { CountryItem, DEFAULT_COUNTRY } from '../../data/countriesData';
import type { ManagedServiceItem } from '../../utils/adminServicesStore';
import {
  ADMIN_SERVICE_ACCESS_ITEMS,
  ALL_ADMIN_SECTION_IDS,
  AdminStaffAccount,
  CORE_EIGHT_SERVICE_IDS,
  formatAdminRoleLabel,
  getAdminPortalHeaders,
  getDefaultAllowedSectionsForRole,
  saveActiveAdminStaffSession,
  SubAdminPermissions,
  SuperAdminPanelState,
  updateSuperAdminState,
  upsertAdminStaffInStore,
} from '../../utils/adminPanelStore';
import { CountrySelector } from '../CountrySelector';

interface AdminSectionManagersProps {
  panel: SuperAdminPanelState;
  activeStaff: AdminStaffAccount;
  services: ManagedServiceItem[];
  onNotify: (msg: string) => void;
}

const MANAGER_PERMISSION_LABELS: Array<{
  key: keyof SubAdminPermissions;
  title: string;
  detail: string;
}> = [
  {
    key: 'canEditOrderStatus',
    title: 'Manage Orders',
    detail: 'Accept, update, or cancel live orders',
  },
  {
    key: 'canEditPrices',
    title: 'Edit Prices',
    detail: 'Adjust fares & item prices',
  },
  {
    key: 'canVerifyDocuments',
    title: 'Verify Docs',
    detail: 'Approve/reject partner & driver KYC',
  },
  {
    key: 'canBlockUnblock',
    title: 'Block / Unblock',
    detail: 'Suspend or activate customers/partners',
  },
  {
    key: 'canManageAreaMap',
    title: 'Area Map & Zones',
    detail: 'Manage map zones & live tracking',
  },
  {
    key: 'canEditContacts',
    title: 'Edit Contacts',
    detail: 'View & edit customer/partner phones',
  },
  {
    key: 'canManagePhotos',
    title: 'Manage Photos',
    detail: 'Update store, salon & driver photos',
  },
  {
    key: 'canEditItemCommission',
    title: 'Commission %',
    detail: 'Edit per-item commission settings',
  },
  {
    key: 'canEditSubProfiles',
    title: 'Edit Staff',
    detail: 'Edit junior staff details',
  },
];

function getInitials(name: string): string {
  const parts = (name || 'M').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'MG';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function generateStrongPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let out = 'Mgr@';
  for (let i = 0; i < 6; i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

export function AdminSectionManagers({
  panel,
  activeStaff,
  services,
  onNotify,
}: AdminSectionManagersProps) {
  const isSuperAdmin = activeStaff.role === 'super_admin';

  // Form state for adding a new Company Manager
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showCreatePassword, setShowCreatePassword] = useState(true);
  const [designation, setDesignation] = useState('');
  const [idNumber, setIdNumber] = useState('');
  const [country, setCountry] = useState<CountryItem>(DEFAULT_COUNTRY);
  const [mobileNumber, setMobileNumber] = useState('');
  const [allowedSections, setAllowedSections] = useState<string[]>(() =>
    getDefaultAllowedSectionsForRole('manager')
  );
  const [formError, setFormError] = useState('');
  const [creating, setCreating] = useState(false);

  // Immediately visible handoff banner for newly created/updated manager credentials
  const [latestIssuedCreds, setLatestIssuedCreds] = useState<{
    name: string;
    email: string;
    password: string;
  } | null>(null);

  // Filter/search managers list
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Edit / Change Email & Password modal state
  const [editTarget, setEditTarget] = useState<AdminStaffAccount | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editDesignation, setEditDesignation] = useState('');
  const [editMobile, setEditMobile] = useState('');
  const [editIdNumber, setEditIdNumber] = useState('');
  const [editNewPassword, setEditNewPassword] = useState('');
  const [showEditPassword, setShowEditPassword] = useState(true);
  const [editStatus, setEditStatus] = useState<'ACTIVE' | 'INACTIVE'>('ACTIVE');
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const managers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return panel.staff
      .filter((m) => m.role === 'manager')
      .filter((m) => {
        if (!q) return true;
        return (
          m.name.toLowerCase().includes(q) ||
          m.email.toLowerCase().includes(q) ||
          (m.designation || '').toLowerCase().includes(q) ||
          (m.mobileNumber || '').toLowerCase().includes(q) ||
          (m.idNumber || '').toLowerCase().includes(q)
        );
      });
  }, [panel.staff, searchQuery]);

  const activeManagersCount = useMemo(
    () => panel.staff.filter((m) => m.role === 'manager' && m.active).length,
    [panel.staff]
  );
  const totalManagersCount = useMemo(
    () => panel.staff.filter((m) => m.role === 'manager').length,
    [panel.staff]
  );

  const copyText = (text: string, label: string, key: string) => {
    try {
      void navigator.clipboard?.writeText(text);
    } catch {
      // ignore clipboard errors
    }
    setCopiedId(key);
    onNotify(`${label} copied.`);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  const toggleCreateSection = (sectionId: string) => {
    setAllowedSections((prev) =>
      prev.includes(sectionId) ? prev.filter((id) => id !== sectionId) : [...prev, sectionId]
    );
  };

  const clearCreateForm = () => {
    setName('');
    setEmail('');
    setPassword('');
    setDesignation('');
    setIdNumber('');
    setCountry(DEFAULT_COUNTRY);
    setMobileNumber('');
    setAllowedSections(getDefaultAllowedSectionsForRole('manager'));
    setFormError('');
  };

  const handleCreateManager = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!isSuperAdmin) {
      setFormError('Only Super Admin can create Company Manager accounts.');
      return;
    }

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPass = password.trim();
    const trimmedMobile = mobileNumber.trim();
    const formattedMobile = trimmedMobile
      ? trimmedMobile.startsWith('+')
        ? trimmedMobile
        : `${country.dialCode} ${trimmedMobile}`
      : '';

    if (!cleanName) {
      setFormError('Please enter the Manager Full Name.');
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFormError('Please enter a valid Manager Email address.');
      return;
    }
    if (cleanPass.length < 6) {
      setFormError('Manager Password must be at least 6 characters.');
      return;
    }
    if (trimmedMobile && trimmedMobile.replace(/\D/g, '').length < 7) {
      setFormError('Enter a valid Mobile Number (or leave Mobile blank if optional).');
      return;
    }

    setCreating(true);
    try {
      const resp = await fetch('/api/admin-portal/register', {
        method: 'POST',
        credentials: 'include',
        headers: getAdminPortalHeaders(true),
        body: JSON.stringify({
          name: cleanName,
          email: cleanEmail,
          password: cleanPass,
          role: 'manager',
          designation: designation.trim() || 'Company Manager',
          idNumber: idNumber.trim() || undefined,
          mobileNumber: formattedMobile,
          pinCode: '12345678',
          allowedSections,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok || !data.staff) {
        setFormError(data.error || 'Could not create Company Manager account.');
        return;
      }

      const created = data.staff as AdminStaffAccount;
      upsertAdminStaffInStore(created);
      setLatestIssuedCreds({
        name: created.name,
        email: created.email,
        password: cleanPass,
      });
      onNotify(`Company Manager "${created.name}" created! They can now sign in with Email & Password.`);
      clearCreateForm();
    } catch {
      setFormError('Network error creating Company Manager account. Please try again.');
    } finally {
      setCreating(false);
    }
  };

  const handleOpenEdit = (member: AdminStaffAccount) => {
    setEditTarget(member);
    setEditName(member.name || '');
    setEditEmail(member.email || '');
    setEditDesignation(member.designation || '');
    setEditMobile(member.mobileNumber || '');
    setEditIdNumber(member.idNumber || '');
    setEditNewPassword('');
    setShowEditPassword(true);
    setEditStatus(member.active ? 'ACTIVE' : 'INACTIVE');
    setEditError('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget || savingEdit) return;
    setEditError('');

    const cleanName = editName.trim();
    const cleanEmail = editEmail.trim().toLowerCase();
    const cleanMobile = editMobile.trim();
    const cleanNewPass = editNewPassword.trim();

    if (!cleanName) {
      setEditError('Manager Name is required.');
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setEditError('Please enter a valid Email address.');
      return;
    }
    if (cleanMobile && cleanMobile.replace(/\D/g, '').length < 7) {
      setEditError('Mobile Number must have at least 7 digits (or leave empty).');
      return;
    }
    if (cleanNewPass !== '' && cleanNewPass.length < 6) {
      setEditError('New Password must be at least 6 characters.');
      return;
    }

    setSavingEdit(true);
    try {
      const resp = await fetch(`/api/admin-portal/staff/${encodeURIComponent(editTarget.id)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: getAdminPortalHeaders(true),
        body: JSON.stringify({
          name: cleanName,
          email: cleanEmail,
          designation: editDesignation.trim(),
          mobileNumber: cleanMobile,
          idNumber: editIdNumber.trim() || editTarget.idNumber,
          status: editStatus,
          ...(cleanNewPass !== '' ? { newPassword: cleanNewPass } : {}),
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok || !data.staff) {
        setEditError(data.error || 'Could not update Manager account.');
        return;
      }

      const updated = data.staff as AdminStaffAccount;
      upsertAdminStaffInStore(updated);
      if (cleanNewPass !== '') {
        setLatestIssuedCreds({
          name: updated.name,
          email: updated.email,
          password: cleanNewPass,
        });
      }
      setEditTarget(null);
      onNotify(
        cleanNewPass
          ? `Updated ${updated.name}'s login credentials.`
          : `Updated Manager "${updated.name}".`
      );
    } catch {
      setEditError('Network error saving Manager changes.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleStatus = async (member: AdminStaffAccount) => {
    if (!isSuperAdmin) {
      onNotify('Only Super Admin can change Manager status.');
      return;
    }
    const nextActive = !member.active;
    const nextStatus = nextActive ? 'ACTIVE' : 'INACTIVE';
    try {
      const resp = await fetch(`/api/admin-portal/staff/${encodeURIComponent(member.id)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: getAdminPortalHeaders(true),
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        onNotify(data.error || 'Could not update Manager status.');
        return;
      }
      if (data.staff) {
        upsertAdminStaffInStore(data.staff as AdminStaffAccount);
      }
      onNotify(`${member.name} is now ${nextStatus}.`);
    } catch {
      onNotify('Network error updating Manager status.');
    }
  };

  const updateMemberAllowedSections = async (
    member: AdminStaffAccount,
    nextAllowed: string[],
    msg?: string
  ) => {
    if (!isSuperAdmin) {
      onNotify('Only Super Admin can change allowed sections.');
      return;
    }
    try {
      const resp = await fetch(`/api/admin-portal/staff/${encodeURIComponent(member.id)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: getAdminPortalHeaders(true),
        body: JSON.stringify({ allowedSections: nextAllowed }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        onNotify(data.error || 'Could not update allowed sections.');
        return;
      }
      if (data.staff) {
        upsertAdminStaffInStore(data.staff as AdminStaffAccount);
      }
      onNotify(msg || `Updated allowed sections for ${member.name}.`);
    } catch {
      onNotify('Network error updating allowed sections.');
    }
  };

  const toggleManagerPermission = async (
    member: AdminStaffAccount,
    permKey: keyof SubAdminPermissions
  ) => {
    if (!isSuperAdmin) {
      onNotify('Only Super Admin can modify Manager permissions.');
      return;
    }
    const nextPermissions: SubAdminPermissions = {
      ...member.permissions,
      [permKey]: !member.permissions[permKey],
    };
    try {
      const resp = await fetch(`/api/admin-portal/staff/${encodeURIComponent(member.id)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: getAdminPortalHeaders(true),
        body: JSON.stringify({ permissions: nextPermissions }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        onNotify(data.error || 'Could not update Manager permission.');
        return;
      }
      if (data.staff) {
        upsertAdminStaffInStore(data.staff as AdminStaffAccount);
      }
      onNotify(`Updated permission for ${member.name}.`);
    } catch {
      onNotify('Network error updating Manager permission.');
    }
  };

  const handleDeleteManager = async (member: AdminStaffAccount) => {
    if (!isSuperAdmin) return;
    try {
      const resp = await fetch(`/api/admin-portal/staff/${encodeURIComponent(member.id)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: getAdminPortalHeaders(false),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        onNotify(data.error || 'Could not delete Manager account.');
        return;
      }
      updateSuperAdminState((prev) => ({
        ...prev,
        staff: prev.staff.filter((s) => s.id !== member.id),
      }));
      setConfirmDeleteId(null);
      onNotify(`Deleted Manager "${member.name}".`);
    } catch {
      onNotify('Network error deleting Manager account.');
    }
  };

  const serviceAccessItems = [
    ...ADMIN_SERVICE_ACCESS_ITEMS.filter((i) => i.group === '8 Services'),
    ...services
      .filter((s) => s.isCustom)
      .map((s) => ({ id: s.id, label: s.title, group: '8 Services' as const })),
  ];

  const opsAccessItems = ADMIN_SERVICE_ACCESS_ITEMS.filter(
    (i) => i.group === 'Core & Operations' && i.id !== 'roles' && i.id !== 'managers'
  );

  return (
    <div className="space-y-5 text-slate-900">
      {/* Top Overview Banner */}
      <section className="rounded-2xl bg-gradient-to-r from-indigo-700 via-indigo-600 to-blue-600 text-white p-4 sm:p-5 shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-[11px] font-bold">
              <span className="material-symbols-outlined text-[14px]">manage_accounts</span>
              <span>Company Manager Accounts</span>
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight">
              Add &amp; Manage Company Managers
            </h2>
            <p className="text-xs text-indigo-100 max-w-2xl leading-relaxed">
              Create Manager accounts with an <strong>Email &amp; Password</strong>. Any Manager you add here can sign in directly through the <strong>Manager Login</strong> portal using that exact Email and Password (no PIN required), and will only see the sections you enable below.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2.5 shrink-0">
            <div className="rounded-xl bg-white/15 border border-white/20 px-4 py-2.5 text-center">
              <div className="text-xl font-black tabular-nums">{totalManagersCount}</div>
              <div className="text-[10px] font-bold uppercase tracking-wide text-indigo-100">
                Total Managers
              </div>
            </div>
            <div className="rounded-xl bg-emerald-500/25 border border-emerald-300/40 px-4 py-2.5 text-center">
              <div className="text-xl font-black tabular-nums">{activeManagersCount}</div>
              <div className="text-[10px] font-bold uppercase tracking-wide text-emerald-100">
                Active Now
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Latest Issued Credentials Banner (Immediate Handoff) */}
      {latestIssuedCreds && (
        <section className="rounded-xl bg-emerald-50 border-2 border-emerald-400 p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-900">
              <span className="material-symbols-outlined text-[18px] text-emerald-600">
                check_circle
              </span>
              <span>Manager Ready to Sign In — {latestIssuedCreds.name}</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-emerald-950 font-mono">
              <span>
                Email: <strong>{latestIssuedCreds.email}</strong>
              </span>
              <span>
                Password: <strong>{latestIssuedCreds.password}</strong>
              </span>
            </div>
            <p className="text-[11px] text-emerald-800">
              Manager opens Menu → <strong>Company Manager Portal</strong> (or taps the Manager icon) and enters this Email + Password.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                copyText(
                  `Manager Login Details\nEmail: ${latestIssuedCreds.email}\nPassword: ${latestIssuedCreds.password}`,
                  'Login Email & Password',
                  'latest-creds'
                )
              }
              className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 shadow-xs"
            >
              <span className="material-symbols-outlined text-[15px]">content_copy</span>
              <span>{copiedId === 'latest-creds' ? 'Copied!' : 'Copy Credentials'}</span>
            </button>
            <button
              type="button"
              onClick={() => setLatestIssuedCreds(null)}
              className="px-2.5 py-2 rounded-lg bg-white border border-emerald-300 text-emerald-900 text-xs font-bold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </section>
      )}

      {/* Add New Company Manager Card */}
      {isSuperAdmin ? (
        <section className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 sm:p-5 space-y-4">
          <div className="border-b border-slate-200 pb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-slate-950">
                + Add New Company Manager
              </h3>
              <p className="text-[11px] text-slate-600">
                Enter Name, Email, and Password below. Mobile &amp; ID Number are optional.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-[11px] font-bold text-indigo-800">
              {allowedSections.length} Sections Allowed
            </span>
          </div>

          <form onSubmit={handleCreateManager} autoComplete="off" className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-900">
                  Manager Full Name *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Imran Khan"
                  className="w-full bg-white border border-slate-300 focus:border-indigo-500 focus:outline-none rounded-xl px-3.5 py-2.5 text-xs text-slate-900 placeholder-slate-400"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-900">
                  Manager Email *
                </label>
                <input
                  type="email"
                  name="sc-new-manager-email"
                  autoComplete="off"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="manager@company.com"
                  className="w-full bg-white border border-slate-300 focus:border-indigo-500 focus:outline-none rounded-xl px-3.5 py-2.5 text-xs text-slate-900 placeholder-slate-400"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-bold text-slate-900">
                    Manager Password (min 6) *
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setPassword(generateStrongPassword());
                      setShowCreatePassword(true);
                    }}
                    className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                  >
                    Auto-Generate
                  </button>
                </div>
                <div className="relative">
                  <input
                    type="text"
                    name="sc-new-manager-password"
                    autoComplete="off"
                    aria-autocomplete="none"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    data-bwignore="true"
                    data-form-type="other"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter login password"
                    className={`w-full bg-white border border-slate-300 focus:border-indigo-500 focus:outline-none rounded-xl px-3.5 py-2.5 pr-12 text-xs text-slate-900 placeholder-slate-400 ${!showCreatePassword ? 'sc-secret-mask' : ''}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowCreatePassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                  >
                    {showCreatePassword ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-900">
                  Title / Designation (Optional)
                </label>
                <input
                  type="text"
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  placeholder="e.g. Operations Manager / Dubai Branch"
                  className="w-full bg-white border border-slate-300 focus:border-indigo-500 focus:outline-none rounded-xl px-3.5 py-2.5 text-xs text-slate-900 placeholder-slate-400"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-900">
                  Mobile Number (Optional)
                </label>
                <div className="flex items-stretch gap-1.5">
                  <CountrySelector
                    selectedCountry={country}
                    onSelect={(c) => {
                      setCountry(c);
                      setMobileNumber('');
                    }}
                    variant="customer"
                    theme="light"
                    renderTrigger={({ open, country: c }) => (
                      <button
                        type="button"
                        onClick={open}
                        aria-label="Select Manager Country Code"
                        className="inline-flex items-center gap-1 px-2.5 bg-white border border-slate-300 hover:border-indigo-500 rounded-xl text-xs font-bold text-slate-900 shrink-0 cursor-pointer"
                      >
                        <span>{c.flag}</span>
                        <span>{c.dialCode}</span>
                      </button>
                    )}
                  />
                  <input
                    type="tel"
                    value={mobileNumber}
                    onChange={(e) => setMobileNumber(e.target.value)}
                    placeholder="Optional phone number"
                    className="flex-1 min-w-0 bg-white border border-slate-300 focus:border-indigo-500 focus:outline-none rounded-xl px-3 py-2.5 text-xs text-slate-900 placeholder-slate-400"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-900">
                  Manager ID (Optional — Auto if blank)
                </label>
                <input
                  type="text"
                  value={idNumber}
                  onChange={(e) => setIdNumber(e.target.value)}
                  placeholder="Auto-generated if empty"
                  className="w-full bg-white border border-slate-300 focus:border-indigo-500 focus:outline-none rounded-xl px-3.5 py-2.5 text-xs text-slate-900 placeholder-slate-400"
                />
              </div>
            </div>

            {/* Allowed Sections Picker */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-extrabold text-slate-950">
                    Sections &amp; Services This Manager Can Open
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Only ticked items appear inside this Manager&apos;s dashboard after login.
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setAllowedSections((prev) =>
                        Array.from(
                          new Set([
                            ...prev,
                            ...CORE_EIGHT_SERVICE_IDS,
                            ...services.filter((s) => s.isCustom).map((s) => s.id),
                          ])
                        )
                      )
                    }
                    className="px-2.5 py-1 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-[11px] font-bold cursor-pointer"
                  >
                    + All 8 Services
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setAllowedSections([
                        ...ALL_ADMIN_SECTION_IDS.filter((id) => id !== 'roles' && id !== 'managers'),
                        ...services.filter((s) => s.isCustom).map((s) => s.id),
                      ])
                    }
                    className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer"
                  >
                    Select All Operations
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllowedSections([])}
                    className="px-2.5 py-1 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-[11px] font-bold cursor-pointer"
                  >
                    Clear All
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-orange-700">
                  Services
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {serviceAccessItems.map((item) => {
                    const checked = allowedSections.includes(item.id);
                    return (
                      <label
                        key={item.id}
                        className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                          checked
                            ? 'bg-emerald-50 border-emerald-400 text-emerald-950'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCreateSection(item.id)}
                          className="accent-emerald-600 shrink-0"
                        />
                        <span className="truncate">{item.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-700">
                  Admin Dashboard &amp; Operations
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                  {opsAccessItems.map((item) => {
                    const checked = allowedSections.includes(item.id);
                    return (
                      <label
                        key={item.id}
                        className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                          checked
                            ? 'bg-indigo-50 border-indigo-400 text-indigo-950'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCreateSection(item.id)}
                          className="accent-indigo-600 shrink-0"
                        />
                        <span className="truncate">{item.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            {formError && (
              <div className="rounded-xl bg-rose-50 border border-rose-300 px-3.5 py-2.5 text-xs font-bold text-rose-700">
                {formError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-slate-500">
                Created Manager is immediately <strong>ACTIVE</strong> and ready to log in with Email &amp; Password.
              </span>
              <button
                type="submit"
                disabled={creating}
                className="rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-extrabold px-5 py-2.5 cursor-pointer shadow-sm inline-flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">person_add</span>
                <span>{creating ? 'Creating Manager...' : '+ Add Company Manager'}</span>
              </button>
            </div>
          </form>
        </section>
      ) : (
        <div className="rounded-xl bg-amber-50 border border-amber-300 p-4 text-xs font-bold text-amber-900">
          Only Super Admin can create or remove Company Managers.
        </div>
      )}

      {/* Company Managers List */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-950">
              Company Managers ({managers.length})
            </h3>
            <p className="text-[11px] text-slate-600">
              Edit Email or Password anytime, pause access, or adjust allowed dashboard tabs.
            </p>
          </div>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search manager by name, email, or phone..."
            className="w-full sm:w-64 bg-white border border-slate-300 focus:border-indigo-500 focus:outline-none rounded-xl px-3.5 py-2 text-xs text-slate-900 placeholder-slate-400"
          />
        </div>

        {managers.length === 0 ? (
          <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center space-y-2 shadow-sm">
            <span className="material-symbols-outlined text-3xl text-indigo-400">
              manage_accounts
            </span>
            <div className="text-sm font-extrabold text-slate-900">
              {searchQuery.trim()
                ? 'No Company Managers match your search'
                : 'No Company Managers Added Yet'}
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Use the form above to add a Company Manager with an Email and Password. They will immediately be able to log into the Manager Portal.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {managers.map((member) => {
              const memberAllowed = Array.isArray(member.allowedSections)
                ? member.allowedSections
                : getDefaultAllowedSectionsForRole('manager');
              const isConfirmingDelete = confirmDeleteId === member.id;

              return (
                <div
                  key={member.id}
                  className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 space-y-3.5"
                >
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3 pb-3 border-b border-slate-200">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-full bg-indigo-100 border border-indigo-300 flex items-center justify-center text-xs font-black text-indigo-800 shrink-0">
                        {getInitials(member.name)}
                      </div>
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-slate-950">
                            {member.name}
                          </span>
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200">
                            {formatAdminRoleLabel(member.role, member.designation).toUpperCase()}
                          </span>
                          <span
                            className={`text-[10px] font-black px-2 py-0.5 rounded-md ${
                              member.active
                                ? 'bg-emerald-100 border border-emerald-300 text-emerald-800'
                                : 'bg-rose-100 border border-rose-300 text-rose-800'
                            }`}
                          >
                            {member.active ? 'ACTIVE' : 'INACTIVE'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-700">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="text-slate-500">Login Email:</span>
                            <strong className="text-slate-950 font-semibold break-all">
                              {member.email}
                            </strong>
                            <button
                              type="button"
                              onClick={() =>
                                copyText(member.email, 'Manager Email', `email-${member.id}`)
                              }
                              className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-[10px] font-bold text-slate-700 cursor-pointer"
                            >
                              {copiedId === `email-${member.id}` ? 'Copied' : 'Copy'}
                            </button>
                          </span>
                          <span>
                            <span className="text-slate-500">ID:</span>{' '}
                            <strong className="text-slate-900">{member.idNumber}</strong>
                          </span>
                          {member.mobileNumber && (
                            <span>
                              <span className="text-slate-500">Mobile:</span>{' '}
                              <strong className="text-slate-900">{member.mobileNumber}</strong>
                            </span>
                          )}
                          <span>
                            <span className="text-slate-500">Last Login:</span>{' '}
                            <strong className="text-indigo-700">
                              {member.lastLoginAt || `Created ${member.createdAt}`}
                            </strong>
                          </span>
                        </div>
                      </div>
                    </div>

                    {isSuperAdmin && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(member)}
                          className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer shadow-xs"
                        >
                          Edit Email / Password
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleStatus(member)}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                            member.active
                              ? 'bg-amber-100 border-amber-300 text-amber-900 hover:bg-amber-200'
                              : 'bg-emerald-600 border-emerald-700 text-white hover:bg-emerald-700'
                          }`}
                        >
                          {member.active ? 'Set Inactive' : 'Set Active'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            saveActiveAdminStaffSession({
                              ...member,
                              lastLoginAt: new Date().toLocaleString(),
                            });
                            onNotify(`Previewing Manager Dashboard as ${member.name}.`);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-bold cursor-pointer shadow-xs"
                        >
                          Open As Manager
                        </button>
                        {member.id !== activeStaff.id &&
                          (isConfirmingDelete ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleDeleteManager(member)}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                              >
                                Confirm Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2.5 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(member.id)}
                              className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-700 text-xs font-bold cursor-pointer"
                            >
                              Delete
                            </button>
                          ))}
                      </div>
                    )}
                  </div>

                  {/* Allowed Sections Toggle Grid */}
                  <div className="space-y-2 rounded-xl bg-slate-50 border border-slate-200 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-900">
                        Allowed Sections ({memberAllowed.length} Enabled)
                      </span>
                      {isSuperAdmin && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              void updateMemberAllowedSections(
                                member,
                                Array.from(
                                  new Set([
                                    ...memberAllowed,
                                    ...CORE_EIGHT_SERVICE_IDS,
                                    ...services.filter((s) => s.isCustom).map((s) => s.id),
                                  ])
                                ),
                                `Enabled all services for ${member.name}`
                              )
                            }
                            className="px-2 py-1 rounded bg-orange-500 hover:bg-orange-600 text-white text-[10px] font-bold cursor-pointer"
                          >
                            All Services
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void updateMemberAllowedSections(
                                member,
                                [
                                  ...ALL_ADMIN_SECTION_IDS.filter(
                                    (id) => id !== 'roles' && id !== 'managers'
                                  ),
                                  ...services.filter((s) => s.isCustom).map((s) => s.id),
                                ],
                                `Enabled all operations & services for ${member.name}`
                              )
                            }
                            className="px-2 py-1 rounded bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold cursor-pointer"
                          >
                            Select All
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void updateMemberAllowedSections(
                                member,
                                [],
                                `Cleared sections for ${member.name}`
                              )
                            }
                            className="px-2 py-1 rounded bg-slate-200 hover:bg-slate-300 text-slate-800 text-[10px] font-bold cursor-pointer"
                          >
                            Clear All
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {serviceAccessItems.map((item) => {
                        const checked = memberAllowed.includes(item.id);
                        return (
                          <label
                            key={item.id}
                            className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                              checked
                                ? 'bg-emerald-50 border-emerald-400 text-emerald-950'
                                : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-100'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!isSuperAdmin}
                              onChange={() => {
                                const nextAllowed = checked
                                  ? memberAllowed.filter((id) => id !== item.id)
                                  : [...memberAllowed, item.id];
                                void updateMemberAllowedSections(member, nextAllowed);
                              }}
                              className="accent-emerald-600 shrink-0"
                            />
                            <span className="truncate">{item.label}</span>
                          </label>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-1.5">
                      {opsAccessItems.map((item) => {
                        const checked = memberAllowed.includes(item.id);
                        return (
                          <label
                            key={item.id}
                            className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                              checked
                                ? 'bg-indigo-50 border-indigo-400 text-indigo-950'
                                : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-100'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!isSuperAdmin}
                              onChange={() => {
                                const nextAllowed = checked
                                  ? memberAllowed.filter((id) => id !== item.id)
                                  : [...memberAllowed, item.id];
                                void updateMemberAllowedSections(member, nextAllowed);
                              }}
                              className="accent-indigo-600 shrink-0"
                            />
                            <span className="truncate">{item.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Manager Action Permissions */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold text-slate-800">
                      Action Permissions
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5">
                      {MANAGER_PERMISSION_LABELS.map((perm) => {
                        const checked = member.permissions[perm.key];
                        return (
                          <label
                            key={perm.key}
                            title={perm.detail}
                            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                              checked
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                                : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!isSuperAdmin}
                              onChange={() => void toggleManagerPermission(member, perm.key)}
                              className="accent-emerald-600 shrink-0"
                            />
                            <span className="truncate">{perm.title}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Edit Manager Email / Password Modal */}
      {editTarget && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[70] flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingEdit) setEditTarget(null);
          }}
        >
          <div className="bg-white text-slate-900 border border-slate-200 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 sticky top-0 bg-white z-10">
              <div className="min-w-0">
                <h4 className="text-base font-extrabold text-slate-900">
                  Edit Manager &amp; Login Credentials
                </h4>
                <p className="text-xs text-slate-500 truncate">
                  {editTarget.name} · {editTarget.email}
                </p>
              </div>
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditTarget(null)}
                aria-label="Close Edit Manager modal"
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <form onSubmit={handleSaveEdit} autoComplete="off" className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">Name *</label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full bg-white border border-slate-300 focus:border-indigo-500 focus:outline-none rounded-xl px-3 py-2 text-xs text-slate-900"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Designation / Title
                  </label>
                  <input
                    type="text"
                    value={editDesignation}
                    onChange={(e) => setEditDesignation(e.target.value)}
                    placeholder="Company Manager"
                    className="w-full bg-white border border-slate-300 focus:border-indigo-500 focus:outline-none rounded-xl px-3 py-2 text-xs text-slate-900"
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700">
                    Login Email Address *
                  </label>
                  <input
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="w-full bg-white border border-slate-300 focus:border-indigo-500 focus:outline-none rounded-xl px-3 py-2 text-xs text-slate-900"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Mobile Number (Optional)
                  </label>
                  <input
                    type="tel"
                    value={editMobile}
                    onChange={(e) => setEditMobile(e.target.value)}
                    placeholder="Optional"
                    className="w-full bg-white border border-slate-300 focus:border-indigo-500 focus:outline-none rounded-xl px-3 py-2 text-xs text-slate-900"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">Account Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as 'ACTIVE' | 'INACTIVE')}
                    className="w-full bg-white border border-slate-300 focus:border-indigo-500 focus:outline-none rounded-xl px-3 py-2 text-xs font-bold text-slate-900"
                  >
                    <option value="ACTIVE">ACTIVE (Can Log In)</option>
                    <option value="INACTIVE">INACTIVE (Blocked)</option>
                  </select>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-extrabold text-indigo-950">
                    Set New Login Password (Optional)
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditNewPassword(generateStrongPassword());
                        setShowEditPassword(true);
                      }}
                      className="text-[11px] font-bold text-indigo-700 hover:text-indigo-900 cursor-pointer"
                    >
                      Generate
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowEditPassword((v) => !v)}
                      className="text-[11px] font-bold text-indigo-700 hover:text-indigo-900 cursor-pointer"
                    >
                      {showEditPassword ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  name="sc-edit-manager-new-password"
                  autoComplete="off"
                  aria-autocomplete="none"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-bwignore="true"
                  data-form-type="other"
                  value={editNewPassword}
                  onChange={(e) => setEditNewPassword(e.target.value)}
                  placeholder="Leave blank to keep existing password (min 6 chars)"
                  className={`w-full bg-white border border-indigo-300 focus:border-indigo-500 focus:outline-none rounded-xl px-3 py-2 text-xs text-slate-900 ${!showEditPassword ? 'sc-secret-mask' : ''}`}
                />
              </div>

              {editError && (
                <div className="rounded-xl bg-rose-50 border border-rose-300 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                  {editError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => setEditTarget(null)}
                  className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
