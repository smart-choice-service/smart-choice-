import { useEffect, useMemo, useRef, useState } from 'react';
import type { ManagedServiceItem } from '../../utils/adminServicesStore';
import { saveManagedService, useAdminPlatformData } from '../../utils/adminServicesStore';
import {
  ADMIN_ROLE_OPTIONS,
  ADMIN_SERVICE_ACCESS_ITEMS,
  ALL_ADMIN_SECTION_IDS,
  AdminMasterCountryOption,
  AdminRole,
  AdminStaffAccount,
  BANK_YES_NO_SERVICE_ITEMS,
  CORE_EIGHT_SERVICE_IDS,
  formatAdminRoleLabel,
  getAdminActiveCurrencyInfo,
  getAdminPortalHeaders,
  getDefaultAllowedSectionsForRole,
  isBankYesNoEnabledForService,
  isPayoutHeldForCountry,
  isServiceEnabledForCountry,
  saveActiveAdminStaffSession,
  setAdminCountryFilterMode,
  setAdminMasterCountryAndCurrency,
  setAllServicesVisibilityForScope,
  setBankYesNoForService,
  SubAdminPermissions,
  SuperAdminPanelState,
  updateSuperAdminState,
  upsertAdminStaffInStore,
} from '../../utils/adminPanelStore';
import { CountryItem, DEFAULT_COUNTRY, findCountryByQuery } from '../../data/countriesData';
import { formatDynamicCurrency } from '../../context/CurrencyContext';
import { CountryFlagBadge } from '../CountryFlagBadge';
import { CountrySelector } from '../CountrySelector';
import { AdminCompanyBankAccounts } from './AdminCompanyBankAccounts';

interface AdminSectionRolesProps {
  panel: SuperAdminPanelState;
  activeStaff: AdminStaffAccount;
  services: ManagedServiceItem[];
  onNotify: (msg: string) => void;
  onOpenManageServices?: () => void;
  onOpenManagersSection?: () => void;
}

const PERMISSION_LABELS: Array<{ key: keyof SubAdminPermissions; title: string; detail: string }> = [
  {
    key: 'canEditSubProfiles',
    title: 'Edit Sub/Staff Profiles',
    detail: 'Edit own & junior staff Name, Email, ID, Mobile, Password, Role',
  },
  {
    key: 'canManagePhotos',
    title: 'Photo Management',
    detail: 'Add / Edit / Delete photos for Provider, Salon, Restaurant, Driver, Seller, Product',
  },
  {
    key: 'canEditContacts',
    title: 'Contact Number Control',
    detail: 'View & edit contact numbers of Providers, Users, Drivers, Sellers',
  },
  {
    key: 'canManageAreaMap',
    title: 'Area Map & Zones',
    detail: 'Create/edit areas on map, toggle services per area, view live riders/drivers',
  },
  {
    key: 'canEditItemCommission',
    title: 'Per-Item Commission Edit',
    detail: 'Set individual commission % on every Facial, Massage, Burger, Ride, Product',
  },
  {
    key: 'canBlockUnblock',
    title: 'Block / Unblock Accounts',
    detail: 'Block or unblock Users, Drivers, Riders, Salons, Restaurants, Sellers, Techs',
  },
  {
    key: 'canVerifyDocuments',
    title: 'Document Verification',
    detail: 'Approve / Reject ID, Trade License, Driving License, Passport (with reason)',
  },
  {
    key: 'canEditPrices',
    title: 'Price & Fare Edit',
    detail: 'Edit price of any service item, ride category, or product',
  },
  {
    key: 'canEditOrderStatus',
    title: 'Order / Booking Status Edit',
    detail: 'Move orders between Pending, Confirmed, Completed, Cancelled',
  },
];

async function readAndResizeProfilePhoto(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  if (!dataUrl.startsWith('data:image/')) {
    throw new Error('Please choose a valid image file (PNG, JPG, WebP, or GIF).');
  }

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image.'));
      el.src = dataUrl;
    });
    const maxDim = 480;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const targetW = Math.max(1, Math.round((img.width || 1) * scale));
    const targetH = Math.max(1, Math.round((img.height || 1) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0, targetW, targetH);
      return canvas.toDataURL('image/jpeg', 0.85);
    }
  } catch {
    // Fall back to original data URL if canvas conversion fails
  }
  return dataUrl;
}

function getInitials(name: string): string {
  const parts = (name || 'A').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AdminSectionRoles({
  panel,
  activeStaff,
  services,
  onNotify,
  onOpenManageServices,
  onOpenManagersSection,
}: AdminSectionRolesProps) {
  const { taxiService, deliveryService } = useAdminPlatformData();
  const isSuperAdmin = activeStaff.role === 'super_admin';
  const canCreateStaff = isSuperAdmin;

  // Create Staff / Admin Account inline form state
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [idNumber, setIdNumber] = useState('');
  const [adminCountry, setAdminCountry] = useState<CountryItem>(DEFAULT_COUNTRY);
  const [mobileNumber, setMobileNumber] = useState('');
  const [password, setPassword] = useState('');
  const [pinCode, setPinCode] = useState('12345678');
  const [role, setRole] = useState<AdminRole>('manager');
  const [designation, setDesignation] = useState('');
  const [allowedSections, setAllowedSections] = useState<string[]>(() =>
    getDefaultAllowedSectionsForRole('manager')
  );
  const [creatingAdmin, setCreatingAdmin] = useState(false);

  // Edit Profile Popup Modal state (white background)
  const [editTarget, setEditTarget] = useState<AdminStaffAccount | null>(null);
  const [editName, setEditName] = useState('');
  const [editIdNumber, setEditIdNumber] = useState('');
  const [editMobile, setEditMobile] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPinCode, setEditPinCode] = useState('');
  const [showEditPin, setShowEditPin] = useState(false);
  const [editDesignation, setEditDesignation] = useState('');
  const [editRole, setEditRole] = useState<AdminRole>('sub_admin');
  const [editPhotoUrl, setEditPhotoUrl] = useState('');
  const [editOldPassword, setEditOldPassword] = useState('');
  const [editNewPassword, setEditNewPassword] = useState('');
  const [editConfirmPassword, setEditConfirmPassword] = useState('');
  const [showEditPasswords, setShowEditPasswords] = useState(false);
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Reset Password Popup Modal state (white background)
  const [resetTarget, setResetTarget] = useState<AdminStaffAccount | null>(null);
  const [resetPasswordInput, setResetPasswordInput] = useState('');
  const [resetConfirmPasswordInput, setResetConfirmPasswordInput] = useState('');
  const [showResetPasswords, setShowResetPasswords] = useState(false);
  const [resetError, setResetError] = useState('');
  const [savingReset, setSavingReset] = useState(false);

  // Country Selector (+ Add New Country) state
  const [isCountryDropdownOpen, setIsCountryDropdownOpen] = useState(false);
  const [countrySearchQuery, setCountrySearchQuery] = useState('');
  const countryDropdownRef = useRef<HTMLDivElement | null>(null);
  const countrySearchInputRef = useRef<HTMLInputElement | null>(null);
  const [isAddCountryOpen, setIsAddCountryOpen] = useState(false);
  const [newCountryName, setNewCountryName] = useState('');
  const [newCountryFlag, setNewCountryFlag] = useState('🏳️');
  const [newCountryCode, setNewCountryCode] = useState('');

  useEffect(() => {
    if (!isCountryDropdownOpen) return;
    setCountrySearchQuery('');
    const timer = setTimeout(() => countrySearchInputRef.current?.focus(), 40);
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        countryDropdownRef.current &&
        !countryDropdownRef.current.contains(event.target as Node)
      ) {
        setIsCountryDropdownOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsCountryDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleEscape);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [isCountryDropdownOpen]);

  const clearCreateForm = () => {
    setName('');
    setEmail('');
    setIdNumber('');
    setAdminCountry(DEFAULT_COUNTRY);
    setMobileNumber('');
    setPassword('');
    setPinCode('12345678');
    setRole('manager');
    setDesignation('');
    setAllowedSections(getDefaultAllowedSectionsForRole('manager'));
  };

  const handleOpenEditModal = (member: AdminStaffAccount) => {
    setEditTarget(member);
    setEditName(member.name || '');
    setEditIdNumber(member.idNumber || '');
    setEditMobile(member.mobileNumber || '');
    setEditEmail(member.email || '');
    setEditPinCode(member.pinCode || '12345678');
    setShowEditPin(false);
    setEditDesignation(member.designation || '');
    setEditRole(member.role);
    setEditPhotoUrl(member.photoUrl || '');
    setEditOldPassword('');
    setEditNewPassword('');
    setEditConfirmPassword('');
    setShowEditPasswords(false);
    setEditError('');
  };

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setEditError('');
    try {
      const processedUrl = await readAndResizeProfilePhoto(file);
      if (processedUrl.length > 2_000_000) {
        setEditError('Profile photo is too large. Please choose a smaller image.');
        return;
      }
      setEditPhotoUrl(processedUrl);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Could not load selected photo.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveEditProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget || savingEdit) return;
    setEditError('');

    const cleanName = editName.trim();
    const cleanIdNum = editIdNumber.trim();
    const cleanMobile = editMobile.trim();
    const cleanEmail = editEmail.trim().toLowerCase();
    const cleanPin = editPinCode.trim();

    if (!cleanName || !cleanIdNum || !cleanEmail) {
      setEditError('Name, ID Number, and Email are required.');
      return;
    }
    if (editTarget.role === 'super_admin' && !cleanMobile) {
      setEditError('Mobile Number is required for Super Admin.');
      return;
    }
    if (!/^\d{4,8}$/.test(cleanPin)) {
      setEditError('PIN Code must be 4 to 8 digits.');
      return;
    }

    const isSuperAdminEditingOther = isSuperAdmin && editTarget.id !== activeStaff.id;
    const wantsPasswordChange =
      editOldPassword.trim() !== '' ||
      editNewPassword.trim() !== '' ||
      editConfirmPassword.trim() !== '';

    if (wantsPasswordChange) {
      if (!isSuperAdminEditingOther && !editOldPassword.trim()) {
        setEditError('Please enter Old Password to change your password.');
        return;
      }
      if (editNewPassword.trim().length < 6) {
        setEditError('New Password must be at least 6 characters.');
        return;
      }
      if (editNewPassword.trim() !== editConfirmPassword.trim()) {
        setEditError('New Password and Confirm New Password do not match.');
        return;
      }
    }

    setSavingEdit(true);
    try {
      const resp = await fetch(`/api/admin-portal/staff/${encodeURIComponent(editTarget.id)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: getAdminPortalHeaders(true),
        body: JSON.stringify({
          name: cleanName,
          idNumber: cleanIdNum,
          mobileNumber: cleanMobile,
          email: cleanEmail,
          pinCode: cleanPin,
          photoUrl: editPhotoUrl,
          ...(isSuperAdmin ? { role: editRole, designation: editDesignation.trim() } : {}),
          ...(wantsPasswordChange
            ? {
                ...(isSuperAdminEditingOther
                  ? {}
                  : { requireOldPassword: true, oldPassword: editOldPassword.trim() }),
                newPassword: editNewPassword.trim(),
              }
            : {}),
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setEditError(data.error || 'Could not update Admin profile.');
        return;
      }

      if (data.staff) {
        const updatedStaff = data.staff as AdminStaffAccount;
        upsertAdminStaffInStore(updatedStaff);
        if (updatedStaff.id === activeStaff.id) {
          saveActiveAdminStaffSession(updatedStaff);
        }
      }
      setEditTarget(null);
      onNotify(data.message || 'Profile Updated Successfully');
    } catch {
      setEditError('Network error while saving profile. Please try again.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) {
      onNotify('Only Super Admin can create new admin accounts.');
      return;
    }
    if (!name.trim() || !email.trim() || !idNumber.trim() || !mobileNumber.trim()) {
      onNotify('Name, Email, ID Number, and Mobile Number are required.');
      return;
    }
    if (password.trim().length < 6) {
      onNotify('Password must be at least 6 characters.');
      return;
    }
    const cleanPin = pinCode.trim();
    if (!/^\d{4,8}$/.test(cleanPin)) {
      onNotify('PIN Code must be 4 to 8 digits.');
      return;
    }
    const finalAllowed =
      role === 'super_admin' ? [...ALL_ADMIN_SECTION_IDS] : [...allowedSections];

    const trimmedMobile = mobileNumber.trim();
    const formattedAdminMobile = trimmedMobile.startsWith('+')
      ? trimmedMobile
      : `${adminCountry.dialCode} ${trimmedMobile}`;

    setCreatingAdmin(true);
    try {
      const resp = await fetch('/api/admin-portal/register', {
        method: 'POST',
        credentials: 'include',
        headers: getAdminPortalHeaders(true),
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          idNumber: idNumber.trim(),
          mobileNumber: formattedAdminMobile,
          password: password.trim(),
          pinCode: cleanPin,
          role,
          designation: designation.trim(),
          allowedSections: finalAllowed,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        onNotify(data.error || 'Could not create Staff / Admin account.');
        return;
      }
      if (data.staff) {
        upsertAdminStaffInStore(data.staff as AdminStaffAccount);
        onNotify(
          `Created ${formatAdminRoleLabel(role, designation)} account: ${(data.staff as AdminStaffAccount).name} (${finalAllowed.length} services allowed)`
        );
      }
      clearCreateForm();
    } catch {
      onNotify('Network error creating Admin account.');
    } finally {
      setCreatingAdmin(false);
    }
  };

  const updateMemberAllowedSections = async (
    member: AdminStaffAccount,
    nextAllowed: string[],
    msg?: string
  ) => {
    if (!isSuperAdmin) {
      onNotify('Only Super Admin can change allowed services.');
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
        onNotify(data.error || 'Could not update allowed services.');
        return;
      }
      if (data.staff) {
        upsertAdminStaffInStore(data.staff as AdminStaffAccount);
      } else {
        updateSuperAdminState((prev) => ({
          ...prev,
          staff: prev.staff.map((s) =>
            s.id === member.id ? { ...s, allowedSections: nextAllowed } : s
          ),
        }));
      }
      onNotify(msg || `Updated allowed services for ${member.name} (${nextAllowed.length} selected).`);
    } catch {
      onNotify('Network error updating allowed services.');
    }
  };

  const toggleCreateSection = (sectionId: string) => {
    setAllowedSections((prev) =>
      prev.includes(sectionId) ? prev.filter((id) => id !== sectionId) : [...prev, sectionId]
    );
  };

  const toggleSubPermission = async (member: AdminStaffAccount, permKey: keyof SubAdminPermissions) => {
    if (!isSuperAdmin) {
      onNotify('Only Super Admin can modify Sub Admin permissions.');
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
        onNotify(data.error || 'Could not update Sub Admin permission.');
        return;
      }
      if (data.staff) {
        upsertAdminStaffInStore(data.staff as AdminStaffAccount);
      } else {
        updateSuperAdminState((prev) => ({
          ...prev,
          staff: prev.staff.map((s) =>
            s.id === member.id ? { ...s, permissions: nextPermissions } : s
          ),
        }));
      }
      onNotify('Sub Admin permission updated.');
    } catch {
      onNotify('Network error updating Sub Admin permission.');
    }
  };

  const handleOpenResetModal = (member: AdminStaffAccount) => {
    setResetTarget(member);
    setResetPasswordInput('');
    setResetConfirmPasswordInput('');
    setShowResetPasswords(false);
    setResetError('');
  };

  const handleConfirmResetCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget || savingReset) return;
    setResetError('');

    const cleanNew = resetPasswordInput.trim();
    const cleanConfirm = resetConfirmPasswordInput.trim();

    if (cleanNew.length < 6) {
      setResetError('New Password must be at least 6 characters.');
      return;
    }
    if (cleanNew !== cleanConfirm) {
      setResetError('New Password and Confirm Password do not match.');
      return;
    }

    setSavingReset(true);
    try {
      const resp = await fetch(`/api/admin-portal/staff/${encodeURIComponent(resetTarget.id)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: getAdminPortalHeaders(true),
        body: JSON.stringify({ newPassword: cleanNew }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setResetError(data.error || 'Could not reset password.');
        return;
      }
      if (data.staff) {
        upsertAdminStaffInStore(data.staff as AdminStaffAccount);
      }
      onNotify(`Password updated successfully for ${resetTarget.name}.`);
      setResetTarget(null);
      setResetPasswordInput('');
      setResetConfirmPasswordInput('');
    } catch {
      setResetError('Network error resetting password.');
    } finally {
      setSavingReset(false);
    }
  };

  const handleToggleStaffStatus = async (member: AdminStaffAccount) => {
    if (!isSuperAdmin) {
      onNotify('Only Super Admin can change Admin account status.');
      return;
    }
    if (member.id === activeStaff.id) {
      onNotify('Cannot deactivate your currently active Super Admin session.');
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
        onNotify(data.error || 'Could not update account status.');
        return;
      }
      if (data.staff) {
        upsertAdminStaffInStore(data.staff as AdminStaffAccount);
      } else {
        updateSuperAdminState((prev) => ({
          ...prev,
          staff: prev.staff.map((s) =>
            s.id === member.id ? { ...s, active: nextActive, status: nextStatus } : s
          ),
        }));
      }
      onNotify(`${member.name} is now ${nextStatus}.`);
    } catch {
      onNotify('Network error updating account status.');
    }
  };

  const handleDeleteStaff = async (member: AdminStaffAccount) => {
    try {
      const resp = await fetch(`/api/admin-portal/staff/${encodeURIComponent(member.id)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: getAdminPortalHeaders(false),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        onNotify(data.error || 'Could not delete Admin account.');
        return;
      }
      updateSuperAdminState((prev) => ({
        ...prev,
        staff: prev.staff.filter((s) => s.id !== member.id),
      }));
      onNotify(`Deleted ${member.name}.`);
    } catch {
      onNotify('Network error deleting Admin account.');
    }
  };

  const getServiceCardTheme = (serviceId: string, enabled: boolean) => {
    if (!enabled) {
      return 'bg-red-50 border-2 border-red-300 hover:bg-red-100/70 shadow-sm';
    }
    switch (serviceId) {
      case 'spa':
        return 'bg-emerald-50 border-2 border-emerald-400 hover:bg-emerald-100/70 shadow-sm';
      case 'drive':
        return 'bg-purple-50 border-2 border-purple-400 hover:bg-purple-100/70 shadow-sm';
      case 'homeservices':
        return 'bg-teal-50 border-2 border-teal-400 hover:bg-teal-100/70 shadow-sm';
      case 'eats':
        return 'bg-orange-50 border-2 border-orange-300 hover:bg-orange-100/70 shadow-sm';
      case 'marketplace':
        return 'bg-sky-50 border-2 border-sky-300 hover:bg-sky-100/70 shadow-sm';
      case 'mart':
        return 'bg-amber-50 border-2 border-amber-300 hover:bg-amber-100/70 shadow-sm';
      case 'taxi':
        return 'bg-yellow-50 border-2 border-yellow-400 hover:bg-yellow-100/70 shadow-sm';
      case 'delivery':
        return 'bg-sky-50 border-2 border-sky-400 hover:bg-sky-100/70 shadow-sm';
      default:
        return 'bg-white border-2 border-slate-300 hover:bg-slate-50 shadow-sm';
    }
  };

  const selectedCountryKey = panel.selectedMasterCountry || 'ALL';
  const activeCurrencyInfo = getAdminActiveCurrencyInfo(panel);
  const activeCountryOption: AdminMasterCountryOption =
    selectedCountryKey === 'ALL'
      ? {
          code: 'ALL',
          name: 'ALL COUNTRIES (Sab Country)',
          flag: '🌐',
          currency: activeCurrencyInfo.currencyCode,
        }
      : panel.masterCountries.find(
          (c) => c.code.toUpperCase() === selectedCountryKey.toUpperCase()
        ) ?? {
          code: activeCurrencyInfo.countryCode,
          name: activeCurrencyInfo.countryName,
          flag: activeCurrencyInfo.countryFlag,
          currency: activeCurrencyInfo.currencyCode,
          dialCode: activeCurrencyInfo.dialCode,
        };

  const filteredMasterCountries = useMemo(() => {
    const q = countrySearchQuery.trim().toLowerCase();
    if (!q) return panel.masterCountries;
    return panel.masterCountries.filter((c) => {
      const isoMatch = findCountryByQuery(c.name);
      return (
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        (c.currency && c.currency.toLowerCase().includes(q)) ||
        (c.dialCode && c.dialCode.toLowerCase().includes(q)) ||
        (isoMatch?.aliases && isoMatch.aliases.toLowerCase().includes(q))
      );
    });
  }, [countrySearchQuery, panel.masterCountries]);

  const showAllCountriesOption =
    !countrySearchQuery.trim() ||
    'all countries sab country global'.includes(countrySearchQuery.trim().toLowerCase());

  const activePayoutHold =
    selectedCountryKey === 'ALL'
      ? panel.globalPayoutHold
      : isPayoutHeldForCountry(selectedCountryKey, panel);

  const handleSelectMasterCountry = (nextCode: string, displayLabel: string) => {
    const updated = setAdminMasterCountryAndCurrency(nextCode);
    const nextCurrency = getAdminActiveCurrencyInfo(updated);
    setIsCountryDropdownOpen(false);
    onNotify(
      `Country switched to ${displayLabel} — Admin Currency auto-updated to ${nextCurrency.currencyCode} (${nextCurrency.currencySymbol}).`
    );
  };

  const handleAddCustomCountry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) {
      onNotify('Only Super Admin can add new countries.');
      return;
    }
    const cleanName = newCountryName.trim();
    if (!cleanName) {
      onNotify('Enter a country name first.');
      return;
    }
    const matched = findCountryByQuery(cleanName);
    const derivedCode = (
      newCountryCode.trim() ||
      matched?.code ||
      cleanName.replace(/[^A-Za-z]/g, '').slice(0, 3) ||
      `C${Date.now().toString().slice(-3)}`
    ).toUpperCase();
    const derivedFlag =
      newCountryFlag && newCountryFlag !== '🏳️'
        ? newCountryFlag.trim()
        : matched?.flag || '🏳️';
    const derivedCurrency = matched?.currency || activeCurrencyInfo.currencyCode || 'USD';

    if (
      panel.masterCountries.some(
        (c) =>
          c.code.toUpperCase() === derivedCode ||
          c.name.toLowerCase() === cleanName.toLowerCase()
      )
    ) {
      const updated = setAdminMasterCountryAndCurrency(derivedCode);
      const nextCur = getAdminActiveCurrencyInfo(updated);
      setIsAddCountryOpen(false);
      setNewCountryName('');
      setNewCountryCode('');
      setNewCountryFlag('🏳️');
      onNotify(
        `${cleanName} is already listed and selected — Currency set to ${nextCur.currencyCode}.`
      );
      return;
    }

    const nextCountry: AdminMasterCountryOption = {
      code: derivedCode,
      name: cleanName,
      flag: derivedFlag,
      currency: derivedCurrency,
      dialCode: matched?.dialCode || '',
    };
    updateSuperAdminState((prev) => ({
      ...prev,
      masterCountries: [...prev.masterCountries, nextCountry],
      selectedMasterCountry: nextCountry.code,
      settings: {
        ...prev.settings,
        defaultCurrency: derivedCurrency,
      },
    }));
    setIsAddCountryOpen(false);
    setNewCountryName('');
    setNewCountryCode('');
    setNewCountryFlag('🏳️');
    onNotify(
      `Added & selected country: ${nextCountry.flag} ${nextCountry.name} (${derivedCurrency})`
    );
  };

  return (
    <div className="space-y-6">
      {/* Super Admin Exclusive Controls: Country Selector + Auto Currency Box + Country-Wise Service ON/OFF */}
      <section className="rounded-xl bg-blue-50 border-2 border-blue-400 shadow-sm p-4 sm:p-5 space-y-4">
        {/* TOP BAR: FULL-WIDTH WHITE/BLACK SEARCHABLE COUNTRY DROPDOWN + + ADD NEW COUNTRY */}
        <div className="rounded-xl bg-white border-2 border-blue-300 shadow-xs p-3.5 sm:p-4 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="space-y-1">
              <div className="text-xs font-extrabold uppercase tracking-wider text-black flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[20px] text-blue-600">public</span>
                <span>SELECT COUNTRY ({panel.masterCountries.length} Countries)</span>
              </div>
              <div className="text-xs sm:text-sm text-black flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-700">You are controlling:</span>
                <span className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-blue-50 border border-blue-300 text-black font-extrabold">
                  <CountryFlagBadge
                    code={activeCountryOption.code}
                    flag={activeCountryOption.flag}
                    name={activeCountryOption.name}
                    size={32}
                  />
                  <span className="whitespace-normal break-words">{activeCountryOption.name}</span>
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div
                className="inline-flex items-center rounded-xl bg-slate-100 border border-slate-300 p-1 gap-1"
                role="group"
                aria-label="Admin Country Filter Mode"
              >
                <button
                  type="button"
                  onClick={() => {
                    setAdminCountryFilterMode('automatic');
                    onNotify(
                      selectedCountryKey === 'ALL'
                        ? 'Automatic Mode ON — Following ALL Countries.'
                        : `Automatic Mode ON — Showing ${activeCountryOption.name} only.`
                    );
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
                    panel.adminCountryFilterMode !== 'manual'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  Automatic
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdminCountryFilterMode('manual');
                    onNotify('Manual Mode ON — Switch filters manually anytime.');
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
                    panel.adminCountryFilterMode === 'manual'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  Manual
                </button>
              </div>

              <button
                type="button"
                disabled={!isSuperAdmin}
                onClick={() => setIsAddCountryOpen((v) => !v)}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0 shadow-xs"
              >
                <span className="material-symbols-outlined text-[17px]">
                  {isAddCountryOpen ? 'close' : 'add_location_alt'}
                </span>
                <span>+ ADD NEW COUNTRY</span>
              </button>
            </div>
          </div>

          {/* FULL WIDTH WHITE DROPDOWN WITH BLACK TEXT & 32PX FLAGS */}
          <div ref={countryDropdownRef} className="relative w-full">
            <button
              type="button"
              aria-label="Select Country for Master Controls"
              aria-expanded={isCountryDropdownOpen}
              disabled={!isSuperAdmin}
              onClick={() => setIsCountryDropdownOpen((prev) => !prev)}
              className="w-full bg-white text-black border-2 border-slate-400 hover:border-blue-600 focus:border-blue-600 rounded-xl px-3.5 py-3 flex items-center justify-between gap-3 text-left shadow-xs cursor-pointer disabled:opacity-60"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <CountryFlagBadge
                  code={activeCountryOption.code}
                  flag={activeCountryOption.flag}
                  name={activeCountryOption.name}
                  size={32}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm sm:text-base font-extrabold text-black whitespace-normal break-words leading-snug">
                    {activeCountryOption.name}
                  </div>
                  <div className="text-[11px] font-bold text-slate-700 whitespace-normal break-words">
                    {selectedCountryKey === 'ALL'
                      ? `Global Mode · Active Currency: ${activeCurrencyInfo.currencyCode} (${activeCurrencyInfo.currencySymbol})`
                      : `ISO: ${activeCountryOption.code}${activeCurrencyInfo.dialCode ? ` · ${activeCurrencyInfo.dialCode}` : ''} · Currency: ${activeCurrencyInfo.currencyCode} (${activeCurrencyInfo.currencySymbol})`}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2.5 py-1 rounded-lg bg-emerald-100 border border-emerald-400 text-black text-xs font-extrabold">
                  {activeCurrencyInfo.currencyCode}
                </span>
                <span className="material-symbols-outlined text-[24px] text-black">
                  {isCountryDropdownOpen ? 'expand_less' : 'expand_more'}
                </span>
              </div>
            </button>

            {isCountryDropdownOpen && (
              <div className="mt-2 w-full bg-white text-black border-2 border-slate-400 rounded-xl shadow-2xl overflow-hidden z-40">
                {/* Search Header inside White Dropdown */}
                <div className="p-3 bg-white border-b border-slate-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-black uppercase tracking-wide">
                      Select Country ({panel.masterCountries.length} Countries A–Z)
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsCountryDropdownOpen(false)}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-black text-xs font-bold cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                  <div className="relative">
                    <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[19px] text-black">
                      search
                    </span>
                    <input
                      ref={countrySearchInputRef}
                      type="text"
                      value={countrySearchQuery}
                      onChange={(e) => setCountrySearchQuery(e.target.value)}
                      placeholder="Search any of 195 countries, currency (PKR, INR, AED, USD) or code..."
                      className="w-full bg-white text-black placeholder-slate-500 border-2 border-slate-300 focus:border-blue-600 rounded-xl pl-10 pr-3 py-2.5 text-sm font-semibold focus:outline-none"
                    />
                  </div>
                </div>

                {/* Options List - Full Width, White Background, Black Text, Text Wrap ON */}
                <div className="max-h-80 overflow-y-auto bg-white divide-y divide-slate-100">
                  {showAllCountriesOption && (
                    <button
                      type="button"
                      onClick={() =>
                        handleSelectMasterCountry('ALL', 'ALL COUNTRIES (Sab Country)')
                      }
                      className={`w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors ${
                        selectedCountryKey === 'ALL'
                          ? 'bg-blue-50 text-black'
                          : 'bg-white hover:bg-slate-100 text-black'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <CountryFlagBadge
                          code="ALL"
                          flag="🌐"
                          name="ALL COUNTRIES (Sab Country)"
                          size={32}
                        />
                        <span className="text-sm sm:text-base font-extrabold text-black whitespace-normal break-words leading-snug">
                          ALL COUNTRIES (Sab Country)
                        </span>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-300 text-black text-xs font-extrabold shrink-0">
                        GLOBAL
                      </span>
                    </button>
                  )}

                  {filteredMasterCountries.length === 0 ? (
                    <div className="py-8 px-4 text-center text-sm font-bold text-black bg-white">
                      No country found for &ldquo;{countrySearchQuery}&rdquo;
                    </div>
                  ) : (
                    filteredMasterCountries.map((c) => {
                      const isSelected =
                        selectedCountryKey.toUpperCase() === c.code.toUpperCase();
                      const fallbackIso = findCountryByQuery(c.name);
                      const rowCurrency = c.currency || fallbackIso?.currency || 'USD';
                      const rowDial = c.dialCode || fallbackIso?.dialCode || '';
                      return (
                        <button
                          key={c.code}
                          type="button"
                          onClick={() => handleSelectMasterCountry(c.code, c.name)}
                          className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-blue-50 text-black'
                              : 'bg-white hover:bg-slate-100 text-black'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <CountryFlagBadge
                              code={c.code}
                              flag={c.flag}
                              name={c.name}
                              size={32}
                            />
                            <span className="text-sm font-bold text-black whitespace-normal break-words leading-snug">
                              {c.name}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {rowDial && (
                              <span className="hidden sm:inline text-xs font-semibold text-slate-700">
                                {rowDial}
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-300 text-black text-xs font-extrabold min-w-[44px] text-center">
                              {rowCurrency}
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {isAddCountryOpen && (
            <form
              onSubmit={handleAddCustomCountry}
              className="rounded-xl bg-[#F5F7FA] border border-emerald-300 p-3 grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end text-xs"
            >
              <label className="space-y-1 sm:col-span-2">
                <span className="font-bold text-slate-900 block">New Country Name *</span>
                <input
                  type="text"
                  required
                  value={newCountryName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNewCountryName(val);
                    const matched = findCountryByQuery(val);
                    if (matched) {
                      setNewCountryFlag(matched.flag);
                      setNewCountryCode(matched.code);
                    }
                  }}
                  placeholder="e.g. Turkey, United Kingdom, Malaysia"
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder-slate-400"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-900 block">Flag + Code</span>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newCountryFlag}
                    onChange={(e) => setNewCountryFlag(e.target.value)}
                    placeholder="🇹🇷"
                    className="w-14 text-center bg-white border border-slate-300 rounded-lg px-2 py-2 text-slate-900"
                  />
                  <input
                    type="text"
                    value={newCountryCode}
                    onChange={(e) => setNewCountryCode(e.target.value.toUpperCase())}
                    placeholder="TR"
                    maxLength={4}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900 font-mono uppercase"
                  />
                </div>
              </label>
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
                >
                  Save Country
                </button>
                <button
                  type="button"
                  onClick={() => setIsAddCountryOpen(false)}
                  className="py-2 px-3 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>

        {/* FIX 3: NEW CURRENCY BOX DIRECTLY BELOW SELECT COUNTRY (AUTO-CHANGES WITH COUNTRY) */}
        <div className="rounded-xl bg-white border-2 border-emerald-500 shadow-xs p-3.5 sm:p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-emerald-700">
                currency_exchange
              </span>
              <span className="text-xs font-extrabold uppercase tracking-wider text-black">
                ADMIN ACCOUNT CURRENCY (Auto-Changes With Country)
              </span>
            </div>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold border ${
                activeCurrencyInfo.isGlobal
                  ? 'bg-amber-50 border-amber-400 text-black'
                  : 'bg-emerald-50 border-emerald-400 text-emerald-900'
              }`}
            >
              <span className="material-symbols-outlined text-[14px]">
                {activeCurrencyInfo.isGlobal ? 'public' : 'sync'}
              </span>
              <span>
                {activeCurrencyInfo.isGlobal
                  ? 'Global Default Currency'
                  : `Auto-Synced: ${activeCurrencyInfo.countryName}`}
              </span>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-stretch">
            {/* Active Currency Primary Display */}
            <div className="sm:col-span-2 rounded-xl bg-emerald-50 border border-emerald-300 p-3 flex items-center gap-3">
              <CountryFlagBadge
                code={activeCurrencyInfo.countryCode}
                flag={activeCurrencyInfo.countryFlag}
                name={activeCurrencyInfo.countryName}
                size={32}
              />
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wide whitespace-normal break-words">
                  {activeCurrencyInfo.countryName}
                </div>
                <div className="flex flex-wrap items-baseline gap-2 mt-0.5">
                  <span className="text-lg sm:text-xl font-black text-black">
                    {activeCurrencyInfo.currencyCode}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-white border border-emerald-400 text-sm font-extrabold text-emerald-900">
                    {activeCurrencyInfo.currencySymbol}
                  </span>
                  <span className="text-xs sm:text-sm font-bold text-slate-900 whitespace-normal break-words">
                    {activeCurrencyInfo.currencyName}
                  </span>
                </div>
              </div>
            </div>

            {/* Live Rate & Sample Price Preview */}
            <div className="rounded-xl bg-slate-50 border border-slate-300 p-3 flex flex-col justify-center">
              <div className="text-[11px] font-bold text-slate-600 uppercase">
                Live Admin Price Display
              </div>
              <div className="text-base font-black text-black mt-0.5">
                {formatDynamicCurrency(100, activeCurrencyInfo.currencyCode)}
              </div>
              <div className="text-[11px] font-semibold text-slate-700 mt-0.5">
                1 USD = {activeCurrencyInfo.ratePerUsd} {activeCurrencyInfo.currencyCode}
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-blue-200 pb-3">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-slate-950 flex flex-wrap items-center gap-2">
              <span>Super Admin Master Controls —</span>
              <CountryFlagBadge
                code={activeCountryOption.code}
                flag={activeCountryOption.flag}
                name={activeCountryOption.name}
                size={32}
              />
              <span className="whitespace-normal break-words">{activeCountryOption.name}</span>
            </h3>
            <p className="text-xs font-medium text-slate-700 mt-1">
              {selectedCountryKey === 'ALL'
                ? 'Controlling ALL COUNTRIES globally · Select a country above to turn services ON/OFF per country'
                : `Controlling ONLY ${activeCountryOption.name} (${activeCurrencyInfo.currencyCode}) — changes here will NOT turn off services in other countries`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenManageServices && (
              <button
                type="button"
                onClick={onOpenManageServices}
                className="px-4 py-2 rounded-lg text-xs font-extrabold bg-emerald-600 hover:bg-emerald-700 text-white border-2 border-emerald-700 transition-colors cursor-pointer shadow-xs inline-flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">add_business</span>
                <span>+ Add / Edit Services</span>
              </button>
            )}
            <button
              type="button"
              disabled={activeStaff.role === 'support_admin'}
              onClick={() => {
                const list = [...services, taxiService, deliveryService];
                setAllServicesVisibilityForScope(
                  list.map((s) => s.id),
                  selectedCountryKey,
                  true
                );
                onNotify(
                  `All ${list.length} services SHOWN for ${selectedCountryKey === 'ALL' ? 'ALL COUNTRIES' : activeCountryOption.name}.`
                );
              }}
              className="px-3 py-2 rounded-lg text-xs font-extrabold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-2 border-emerald-400 cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[15px]">visibility</span>
              <span>Show All</span>
            </button>
            <button
              type="button"
              disabled={activeStaff.role === 'support_admin'}
              onClick={() => {
                const list = [...services, taxiService, deliveryService];
                setAllServicesVisibilityForScope(
                  list.map((s) => s.id),
                  selectedCountryKey,
                  false
                );
                onNotify(
                  `All ${list.length} services HIDDEN for ${selectedCountryKey === 'ALL' ? 'ALL COUNTRIES' : activeCountryOption.name}.`
                );
              }}
              className="px-3 py-2 rounded-lg text-xs font-extrabold bg-rose-50 hover:bg-rose-100 text-rose-800 border-2 border-rose-400 cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[15px]">visibility_off</span>
              <span>Hide All</span>
            </button>
            <button
              type="button"
              disabled={!isSuperAdmin}
              onClick={() => {
                if (selectedCountryKey === 'ALL') {
                  updateSuperAdminState((prev) => ({
                    ...prev,
                    globalPayoutHold: !prev.globalPayoutHold,
                  }));
                  onNotify(
                    !panel.globalPayoutHold
                      ? 'All payouts are now ON HOLD globally by Super Admin.'
                      : 'Global payout hold released.'
                  );
                } else {
                  const nextHold = !activePayoutHold;
                  updateSuperAdminState((prev) => ({
                    ...prev,
                    countryPayoutHold: {
                      ...prev.countryPayoutHold,
                      [selectedCountryKey]: nextHold,
                    },
                  }));
                  onNotify(
                    nextHold
                      ? `Payouts held for ${activeCountryOption.name} only.`
                      : `Payout hold released for ${activeCountryOption.name}.`
                  );
                }
              }}
              className={`px-4 py-2 rounded-lg text-xs font-bold border-2 transition-colors cursor-pointer disabled:opacity-50 shadow-xs ${
                activePayoutHold
                  ? 'bg-red-600 border-red-700 text-white'
                  : 'bg-red-50 border-red-400 text-red-700 hover:bg-red-100'
              }`}
            >
              {activePayoutHold
                ? `Release Payout Hold (${activeCountryOption.code === 'ALL' ? 'Global' : activeCountryOption.name})`
                : `Hold All Funds / Payouts (${activeCountryOption.code === 'ALL' ? 'Global' : activeCountryOption.name})`}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
          {[...services, taxiService, deliveryService].map((svc) => {
            const isCountryMode = selectedCountryKey !== 'ALL';
            const hasExplicitOverride =
              isCountryMode &&
              typeof panel.countryServiceOverrides?.[selectedCountryKey]?.[svc.id] === 'boolean';
            const effectiveEnabled = isCountryMode
              ? isServiceEnabledForCountry(svc, selectedCountryKey, panel)
              : svc.enabled;

            return (
              <button
                key={svc.id}
                type="button"
                disabled={activeStaff.role === 'support_admin'}
                onClick={() => {
                  const nextEnabled = !effectiveEnabled;
                  if (selectedCountryKey === 'ALL') {
                    saveManagedService(svc.id, { enabled: nextEnabled });
                    updateSuperAdminState((prev) => {
                      const nextOverrides: Record<string, Record<string, boolean>> = {};
                      Object.entries(prev.countryServiceOverrides || {}).forEach(([cKey, map]) => {
                        const rest = { ...map };
                        delete rest[svc.id];
                        if (Object.keys(rest).length > 0) nextOverrides[cKey] = rest;
                      });
                      return { ...prev, countryServiceOverrides: nextOverrides };
                    });
                    onNotify(`${svc.title} ${nextEnabled ? 'SHOWN (ON)' : 'HIDDEN (OFF)'} for ALL COUNTRIES.`);
                  } else {
                    updateSuperAdminState((prev) => ({
                      ...prev,
                      countryServiceOverrides: {
                        ...prev.countryServiceOverrides,
                        [selectedCountryKey]: {
                          ...(prev.countryServiceOverrides?.[selectedCountryKey] ?? {}),
                          [svc.id]: nextEnabled,
                        },
                      },
                    }));
                    onNotify(
                      `${svc.title} ${nextEnabled ? 'SHOWN (ON)' : 'HIDDEN (OFF)'} for ${activeCountryOption.name} only.`
                    );
                  }
                }}
                className={`rounded-xl p-3 text-left transition-colors cursor-pointer disabled:opacity-50 ${getServiceCardTheme(
                  svc.id,
                  effectiveEnabled
                )}`}
              >
                <div className="flex items-start justify-between gap-1">
                  <div className="text-xs font-bold text-slate-950">{svc.title}</div>
                  {isCountryMode && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold shrink-0 ${
                        hasExplicitOverride
                          ? 'bg-blue-600 text-white'
                          : 'bg-white/80 border border-slate-300 text-slate-700'
                      }`}
                    >
                      {activeCountryOption.code}
                    </span>
                  )}
                </div>
                <div
                  className={`text-[11px] font-extrabold mt-1 flex items-center gap-1 ${
                    effectiveEnabled ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  <span className="material-symbols-outlined text-[14px]">
                    {effectiveEnabled ? 'visibility' : 'visibility_off'}
                  </span>
                  <span>
                    {effectiveEnabled ? 'SHOWN · Click to Hide' : 'HIDDEN · Click to Show'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Partner Bank Account YES / NO Control (Service-Wise) */}
        <div className="rounded-xl bg-white border-2 border-amber-300 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-extrabold text-slate-950 flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[17px] text-amber-700">
                  account_balance
                </span>
                <span>Partner Bank Account YES / NO Button Control (Service-Wise)</span>
              </div>
              <p className="text-[11px] font-medium text-slate-600">
                Toggle &ldquo;Kya Aapke Paas Bank Account Hai? (YES / NO)&rdquo; per Partner service (Admin &amp; Sub-Admin control).
              </p>
            </div>
            <span className="px-2 py-0.5 rounded bg-amber-100 border border-amber-300 text-[10px] font-extrabold text-amber-900">
              {BANK_YES_NO_SERVICE_ITEMS.filter((s) => isBankYesNoEnabledForService(panel, s.id)).length} / {BANK_YES_NO_SERVICE_ITEMS.length} ON
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
            {BANK_YES_NO_SERVICE_ITEMS.map((item) => {
              const enabledNow = isBankYesNoEnabledForService(panel, item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={activeStaff.role === 'support_admin'}
                  onClick={() => {
                    const next = !enabledNow;
                    setBankYesNoForService(item.id, next);
                    onNotify(
                      `Bank Account YES/NO Option ${next ? 'ON' : 'OFF'} for ${item.label}.`
                    );
                  }}
                  className={`rounded-lg border-2 p-2 text-left transition-all cursor-pointer disabled:opacity-50 ${
                    enabledNow
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                      : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-white'
                  }`}
                >
                  <div className="text-[11px] font-extrabold truncate">{item.label}</div>
                  <div
                    className={`mt-1 inline-block px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                      enabledNow
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {enabledNow ? 'YES/NO ON' : 'YES/NO OFF'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* COMPANY ACCOUNTS / BANK ACCOUNTS - ADMIN ONLY (Country-Wise Isolation) */}
      <AdminCompanyBankAccounts
        panel={panel}
        isSuperAdmin={isSuperAdmin}
        onNotify={onNotify}
      />

      {/* Create New Staff / Admin Account (Manager, Clerk, Supervisor, Sub-Admin) */}
      {canCreateStaff && (
        <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 sm:p-5 space-y-4">
          {onOpenManagersSection && (
            <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-indigo-950">
                  Dedicated Company Managers Section Available
                </div>
                <div className="text-[11px] text-indigo-800">
                  Want to quickly add a Company Manager with just Email &amp; Password? Use the separate 01a. Company Managers section.
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenManagersSection}
                className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer shrink-0 inline-flex items-center gap-1.5 shadow-xs"
              >
                <span className="material-symbols-outlined text-[16px]">manage_accounts</span>
                <span>Open Company Managers →</span>
              </button>
            </div>
          )}

          <div className="border-b border-slate-200 pb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-950">
                Add Staff / Admin Account (Manager, Clerk, Sub-Admin)
              </h3>
              <p className="text-[11px] font-medium text-slate-600">
                Select Role (Manager, Clerk, Supervisor, Sub-Admin) · Enter Full Details · Tick ONLY Allowed Services
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800">
              {role === 'super_admin' ? ALL_ADMIN_SECTION_IDS.length : allowedSections.length} Services Selected
            </span>
          </div>

          <form onSubmit={handleCreateAdmin} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-900">Full Name *</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter Full Name"
                  className="w-full bg-white border border-slate-300 focus:border-blue-500 focus:outline-none rounded-lg px-3 py-2 text-xs text-slate-900 placeholder-slate-400"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-900">Gmail / Email Address *</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter Manager Gmail Address"
                  className="w-full bg-white border border-slate-300 focus:border-blue-500 focus:outline-none rounded-lg px-3 py-2 text-xs text-slate-900 placeholder-slate-400"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-900">ID Number *</label>
                <input
                  type="text"
                  value={idNumber}
                  onChange={(e) => setIdNumber(e.target.value)}
                  placeholder="Enter ID / CNIC Number"
                  className="w-full bg-white border border-slate-300 focus:border-blue-500 focus:outline-none rounded-lg px-3 py-2 text-xs text-slate-900 placeholder-slate-400"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-900">Mobile Number *</label>
                <div className="flex items-stretch gap-1.5">
                  <CountrySelector
                    selectedCountry={adminCountry}
                    onSelect={(c) => {
                      setAdminCountry(c);
                      setMobileNumber('');
                    }}
                    variant="customer"
                    theme="light"
                    renderTrigger={({ open, country }) => (
                      <button
                        type="button"
                        onClick={open}
                        aria-label="Select Account Country Code"
                        className="inline-flex items-center gap-1 px-2.5 bg-white border border-slate-300 hover:border-blue-500 rounded-lg text-xs font-bold text-slate-900 shrink-0 cursor-pointer"
                      >
                        <span>{country.flag}</span>
                        <span>{country.dialCode}</span>
                        <span className="material-symbols-outlined text-[14px] text-slate-600">
                          expand_more
                        </span>
                      </button>
                    )}
                  />
                  <input
                    type="tel"
                    value={mobileNumber}
                    onChange={(e) => setMobileNumber(e.target.value)}
                    placeholder="Enter Mobile Number"
                    className="flex-1 min-w-0 bg-white border border-slate-300 focus:border-blue-500 focus:outline-none rounded-lg px-3 py-2 text-xs text-slate-900 placeholder-[#9CA3AF]"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-900">Password (min 6 chars) *</label>
                <input
                  type="text"
                  name="sc-admin-role-create-secret"
                  autoComplete="off"
                  aria-autocomplete="none"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-bwignore="true"
                  data-form-type="other"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter Password"
                  className="w-full bg-white border border-slate-300 focus:border-blue-500 focus:outline-none rounded-lg px-3 py-2 text-xs text-slate-900 placeholder-slate-400 sc-secret-mask"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-900">PIN Code (4–8 Digits) *</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={8}
                  value={pinCode}
                  onChange={(e) => setPinCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                  placeholder="e.g. 12345678"
                  className="w-full bg-white border border-slate-300 focus:border-blue-500 focus:outline-none rounded-lg px-3 py-2 text-xs font-mono text-slate-900 placeholder-slate-400"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-900">Staff Role *</label>
                <select
                  value={role}
                  onChange={(e) => {
                    const nextRole = e.target.value as AdminRole;
                    setRole(nextRole);
                    setAllowedSections(getDefaultAllowedSectionsForRole(nextRole));
                  }}
                  className="w-full bg-white border border-slate-300 focus:border-blue-500 focus:outline-none rounded-lg px-3 py-2 text-xs font-bold text-slate-900"
                >
                  {ADMIN_ROLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-900">Custom Title / Designation (Optional)</label>
                <input
                  type="text"
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  placeholder="e.g. Night Manager / Store Clerk"
                  className="w-full bg-white border border-slate-300 focus:border-blue-500 focus:outline-none rounded-lg px-3 py-2 text-xs text-slate-900 placeholder-slate-400"
                />
              </div>
            </div>

            {role !== 'super_admin' && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold text-slate-950">
                      Select Allowed Services &amp; Sections (Tick = Completely Handle · Unticked = Not Allowed)
                    </div>
                    <div className="text-[11px] text-slate-600">
                      Only ticked services/sections will open for this Manager/Staff account. Unticked services stay completely locked.
                    </div>
                    {role === 'manager' && allowedSections.length === 0 && (
                      <div className="mt-1 text-[11px] font-bold text-amber-700">
                        Tick the services below (e.g. Delivery Boy, Taxi Service) that you want this Manager to handle.
                      </div>
                    )}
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
                      className="px-2.5 py-1 rounded-md bg-orange-500 hover:bg-orange-600 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Tick All Services
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setAllowedSections([
                          ...ALL_ADMIN_SECTION_IDS,
                          ...services.filter((s) => s.isCustom).map((s) => s.id),
                        ])
                      }
                      className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Tick All
                    </button>
                    <button
                      type="button"
                      onClick={() => setAllowedSections([])}
                      className="px-2.5 py-1 rounded-md bg-slate-200 hover:bg-slate-300 text-slate-800 text-[11px] font-bold cursor-pointer"
                    >
                      Clear All
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-orange-700">
                    Main Services
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      ...ADMIN_SERVICE_ACCESS_ITEMS.filter((i) => i.group === '8 Services'),
                      ...services
                        .filter((s) => s.isCustom)
                        .map((s) => ({ id: s.id, label: s.title, group: '8 Services' as const })),
                    ].map((item) => {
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
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-blue-700">
                    Admin Operations &amp; Management Sections
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                    {ADMIN_SERVICE_ACCESS_ITEMS.filter((i) => i.group === 'Core & Operations').map((item) => {
                      const checked = allowedSections.includes(item.id);
                      return (
                        <label
                          key={item.id}
                          className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                            checked
                              ? 'bg-blue-50 border-blue-400 text-blue-950'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleCreateSection(item.id)}
                            className="accent-blue-600 shrink-0"
                          />
                          <span className="truncate">{item.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={creatingAdmin}
                className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-5 py-2.5 cursor-pointer shrink-0 disabled:opacity-60 shadow-sm"
              >
                {creatingAdmin ? 'Creating Account...' : '+ Add Staff / Give Service Access'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Admin Accounts & Service Access Checkboxes */}
      <section className="space-y-4">
        {panel.staff.map((member) => {
          const canEditThisMember =
            isSuperAdmin ||
            member.id === activeStaff.id ||
            (activeStaff.role === 'sub_admin' &&
              activeStaff.permissions.canEditSubProfiles &&
              member.role !== 'super_admin');
          const memberAllowed =
            member.role === 'super_admin'
              ? ALL_ADMIN_SECTION_IDS
              : Array.isArray(member.allowedSections)
                ? member.allowedSections
                : getDefaultAllowedSectionsForRole(member.role);

          return (
            <div
              key={member.id}
              className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3"
            >
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3 pb-3 border-b border-slate-200">
                <div className="flex items-start gap-3 min-w-0">
                  {member.photoUrl ? (
                    <img
                      src={member.photoUrl}
                      alt={member.name}
                      loading="lazy"
                      decoding="async"
                      className="w-12 h-12 rounded-full object-cover border-2 border-orange-300 shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-orange-100 border border-orange-300 flex items-center justify-center text-xs font-extrabold text-orange-800 shrink-0">
                      {getInitials(member.name)}
                    </div>
                  )}

                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-slate-950">
                      <span>{member.name}</span>
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded bg-blue-100 text-blue-800 border border-blue-200">
                        {formatAdminRoleLabel(member.role, member.designation).toUpperCase()}
                      </span>
                      <span
                        className={`text-[10px] font-extrabold px-2 py-0.5 rounded ${
                          member.active
                            ? 'bg-emerald-100 border border-emerald-300 text-emerald-800'
                            : 'bg-red-100 border border-red-300 text-red-800'
                        }`}
                      >
                        {member.active ? 'ACTIVE' : 'INACTIVE'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-1 text-xs text-slate-700">
                      <div>
                        <span className="text-slate-500 font-medium">ID Number:</span>{' '}
                        <span className="text-slate-900 font-bold break-all">{member.idNumber}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 font-medium">Mobile Number:</span>{' '}
                        <span className="text-slate-900 font-bold break-all">{member.mobileNumber}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 font-medium">Email:</span>{' '}
                        <span className="text-slate-900 font-semibold break-all">{member.email}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 font-medium">Password &amp; PIN:</span>{' '}
                        <span className="text-emerald-700 font-mono font-bold">•••••••• (Active)</span>
                      </div>
                      <div>
                        <span className="text-slate-500 font-medium">Last Login Time:</span>{' '}
                        <span className="text-blue-700 font-bold">
                          {member.lastLoginAt || `Created ${member.createdAt}`}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {isSuperAdmin && member.id !== activeStaff.id && (
                    <button
                      type="button"
                      onClick={() => void handleToggleStaffStatus(member)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                        member.active
                          ? 'bg-amber-100 border-amber-300 text-amber-900 hover:bg-amber-200'
                          : 'bg-emerald-600 border-emerald-700 text-white hover:bg-emerald-700'
                      }`}
                    >
                      {member.active ? 'Set Inactive' : 'Set Active'}
                    </button>
                  )}
                  {canEditThisMember && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleOpenEditModal(member)}
                        className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs font-bold text-white cursor-pointer shadow-xs"
                      >
                        Edit Profile
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenResetModal(member)}
                        className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-bold text-white cursor-pointer shadow-xs"
                      >
                        Reset Password
                      </button>
                    </>
                  )}
                  {isSuperAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        saveActiveAdminStaffSession({
                          ...member,
                          lastLoginAt: new Date().toLocaleString(),
                        });
                        onNotify(`Switched active Admin session to ${member.name} (${formatAdminRoleLabel(member.role)}).`);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-bold cursor-pointer shadow-xs"
                    >
                      Test As Role
                    </button>
                  )}
                  {isSuperAdmin && member.id !== activeStaff.id && member.role !== 'super_admin' && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteStaff(member)}
                      className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-bold text-white cursor-pointer shadow-xs"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>

              {member.role !== 'super_admin' && (
                <div className="space-y-2.5 rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-extrabold text-slate-900">
                      Allowed Services &amp; Sections ({memberAllowed.length} Allowed · Unticked Not Allowed)
                    </div>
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
                                ...ALL_ADMIN_SECTION_IDS,
                                ...services.filter((s) => s.isCustom).map((s) => s.id),
                              ],
                              `Enabled all services & sections for ${member.name}`
                            )
                          }
                          className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer"
                        >
                          Tick All
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void updateMemberAllowedSections(
                              member,
                              [],
                              `Cleared all service access for ${member.name}`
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
                    {[
                      ...ADMIN_SERVICE_ACCESS_ITEMS.filter((i) => i.group === '8 Services'),
                      ...services
                        .filter((s) => s.isCustom)
                        .map((s) => ({ id: s.id, label: s.title, group: '8 Services' as const })),
                    ].map((item) => {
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
                    {ADMIN_SERVICE_ACCESS_ITEMS.filter((i) => i.group === 'Core & Operations').map((item) => {
                      const checked = memberAllowed.includes(item.id);
                      return (
                        <label
                          key={item.id}
                          className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                            checked
                              ? 'bg-blue-50 border-blue-400 text-blue-950'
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
                            className="accent-blue-600 shrink-0"
                          />
                          <span className="truncate">{item.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {(member.role === 'sub_admin' || member.role === 'manager') && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-900">
                    Action Permissions (Tick ON/OFF)
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                    {PERMISSION_LABELS.map((perm) => {
                      const checked = member.permissions[perm.key];
                      return (
                        <label
                          key={perm.key}
                          className={`flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                            checked
                              ? 'bg-emerald-50 border-emerald-300'
                              : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={!isSuperAdmin}
                            onChange={() => void toggleSubPermission(member, perm.key)}
                            className="mt-0.5 accent-emerald-600"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-950">{perm.title}</div>
                            <div className="text-[11px] text-slate-600 leading-snug">
                              {perm.detail}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </section>

      {/* White-Background Edit Profile Popup Modal */}
      {editTarget && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[70] flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingEdit) setEditTarget(null);
          }}
        >
          <div className="bg-white text-slate-900 border border-slate-200 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-slate-200 sticky top-0 bg-white z-10">
              <div className="min-w-0">
                <h4 className="text-base font-bold text-slate-900">Edit Profile</h4>
                <p className="text-xs text-slate-600 truncate">
                  {editTarget.name} · {formatAdminRoleLabel(editTarget.role)} · ID: {editTarget.idNumber}
                </p>
              </div>
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditTarget(null)}
                aria-label="Close Edit Profile modal"
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <form onSubmit={handleSaveEditProfile} className="p-6 space-y-5">
              {/* Profile Photo Upload */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
                {editPhotoUrl ? (
                  <img
                    src={editPhotoUrl}
                    alt={editName || editTarget.name}
                    loading="lazy"
                    decoding="async"
                    className="w-16 h-16 rounded-full object-cover border-2 border-amber-400 shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-full bg-slate-200 border border-slate-300 flex items-center justify-center text-base font-bold text-slate-700 shrink-0">
                    {getInitials(editName || editTarget.name)}
                  </div>
                )}
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="text-xs font-bold text-slate-800">Profile Photo</div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer shadow-sm">
                      <span className="material-symbols-outlined text-[16px]">photo_camera</span>
                      Upload New Photo
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handlePhotoFileChange(e)}
                        className="hidden"
                      />
                    </label>
                    {editPhotoUrl && (
                      <button
                        type="button"
                        onClick={() => setEditPhotoUrl('')}
                        className="px-3 py-2 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-semibold cursor-pointer"
                      >
                        Remove Photo
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    JPG, PNG, or WebP. Automatically optimized before saving.
                  </p>
                </div>
              </div>

              {/* Basic Info Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700">Name *</label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="Enter Full Name"
                    className="w-full bg-white border border-slate-300 focus:border-amber-500 focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-slate-900"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700">ID Number *</label>
                  <input
                    type="text"
                    value={editIdNumber}
                    onChange={(e) => setEditIdNumber(e.target.value)}
                    placeholder="Enter ID Number"
                    className="w-full bg-white border border-slate-300 focus:border-amber-500 focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-slate-900"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700">Mobile Number *</label>
                  <input
                    type="tel"
                    value={editMobile}
                    onChange={(e) => setEditMobile(e.target.value)}
                    placeholder="Enter Mobile Number"
                    className="w-full bg-white border border-slate-300 focus:border-amber-500 focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-slate-900"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700">Email *</label>
                  <input
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    placeholder="Enter Email Address"
                    className="w-full bg-white border border-slate-300 focus:border-amber-500 focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-slate-900"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700">PIN Code (4–8 Digits) *</label>
                  <div className="relative">
                    <input
                      type="text"
                      name="sc-admin-edit-pin"
                      autoComplete="off"
                      aria-autocomplete="none"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      data-bwignore="true"
                      data-form-type="other"
                      inputMode="numeric"
                      maxLength={8}
                      value={editPinCode}
                      onChange={(e) => setEditPinCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                      placeholder="Enter 4-8 Digit PIN"
                      className={`w-full bg-white border border-slate-300 focus:border-amber-500 focus:outline-none rounded-xl px-3.5 py-2.5 pr-12 text-sm font-mono text-slate-900 ${!showEditPin ? 'sc-secret-mask' : ''}`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowEditPin((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-amber-700 hover:text-amber-800 cursor-pointer"
                    >
                      {showEditPin ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-bold text-slate-700">Role</label>
                    {!isSuperAdmin && (
                      <span className="text-[11px] font-medium text-slate-500">
                        Only Super Admin can change Role
                      </span>
                    )}
                  </div>
                  <select
                    value={editRole}
                    disabled={!isSuperAdmin}
                    onChange={(e) => setEditRole(e.target.value as AdminRole)}
                    className="w-full bg-white border border-slate-300 focus:border-amber-500 focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-500"
                  >
                    {ADMIN_ROLE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700">
                    Custom Title / Designation (Optional)
                  </label>
                  <input
                    type="text"
                    value={editDesignation}
                    disabled={!isSuperAdmin}
                    onChange={(e) => setEditDesignation(e.target.value)}
                    placeholder="e.g. Store Manager / Billing Clerk"
                    className="w-full bg-white border border-slate-300 focus:border-amber-500 focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-500"
                  />
                </div>
              </div>

              {/* Separate Change Password Section */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h5 className="text-xs font-bold text-slate-900">Change Password (Optional)</h5>
                    <p className="text-[11px] text-slate-500">
                      Leave blank to keep current password. Minimum 6 characters.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowEditPasswords((v) => !v)}
                    className="text-xs font-semibold text-amber-700 hover:text-amber-800 cursor-pointer shrink-0"
                  >
                    {showEditPasswords ? 'Hide' : 'Show'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {!(isSuperAdmin && editTarget.id !== activeStaff.id) && (
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-700">Old Password</label>
                      <input
                        type="text"
                        name="sc-admin-edit-old-secret"
                        value={editOldPassword}
                        onChange={(e) => setEditOldPassword(e.target.value)}
                        placeholder="Current password"
                        autoComplete="off"
                        aria-autocomplete="none"
                        data-lpignore="true"
                        data-1p-ignore="true"
                        data-bwignore="true"
                        data-form-type="other"
                        className={`w-full bg-white border border-slate-300 focus:border-amber-500 focus:outline-none rounded-xl px-3 py-2 text-xs text-slate-900 ${!showEditPasswords ? 'sc-secret-mask' : ''}`}
                      />
                    </div>
                  )}
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700">New Password</label>
                    <input
                      type="text"
                      name="sc-admin-edit-new-secret"
                      value={editNewPassword}
                      onChange={(e) => setEditNewPassword(e.target.value)}
                      placeholder="Min 6 characters"
                      autoComplete="off"
                      aria-autocomplete="none"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      data-bwignore="true"
                      data-form-type="other"
                      className={`w-full bg-white border border-slate-300 focus:border-amber-500 focus:outline-none rounded-xl px-3 py-2 text-xs text-slate-900 ${!showEditPasswords ? 'sc-secret-mask' : ''}`}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700">Confirm New Password</label>
                    <input
                      type="text"
                      name="sc-admin-edit-confirm-secret"
                      value={editConfirmPassword}
                      onChange={(e) => setEditConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      autoComplete="off"
                      aria-autocomplete="none"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      data-bwignore="true"
                      data-form-type="other"
                      className={`w-full bg-white border border-slate-300 focus:border-amber-500 focus:outline-none rounded-xl px-3 py-2 text-xs text-slate-900 ${!showEditPasswords ? 'sc-secret-mask' : ''}`}
                    />
                  </div>
                </div>
              </div>

              {editError && (
                <div className="rounded-xl bg-rose-50 border border-rose-300 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                  {editError}
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => setEditTarget(null)}
                  className="px-5 py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-6 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {savingEdit ? 'SAVING...' : 'SAVE CHANGES'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* White-Background Reset Password Popup Modal */}
      {resetTarget && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[70] flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingReset) setResetTarget(null);
          }}
        >
          <div className="bg-white text-slate-900 border border-slate-200 rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200">
              <div className="min-w-0">
                <h4 className="text-base font-bold text-slate-900">Reset Password</h4>
                <p className="text-xs text-slate-600 truncate">
                  {resetTarget.name} · {formatAdminRoleLabel(resetTarget.role)} · ID: {resetTarget.idNumber}
                </p>
              </div>
              <button
                type="button"
                disabled={savingReset}
                onClick={() => setResetTarget(null)}
                aria-label="Close Reset Password modal"
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <form onSubmit={handleConfirmResetCredentials} autoComplete="off" className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-600">Minimum 6 characters required.</span>
                <button
                  type="button"
                  onClick={() => setShowResetPasswords((v) => !v)}
                  className="text-xs font-semibold text-amber-700 hover:text-amber-800 cursor-pointer"
                >
                  {showResetPasswords ? 'Hide' : 'Show'}
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">New Password *</label>
                <input
                  type="text"
                  name="sc-admin-reset-new-secret"
                  value={resetPasswordInput}
                  onChange={(e) => setResetPasswordInput(e.target.value)}
                  placeholder="Enter New Password (min 6 chars)"
                  autoComplete="off"
                  aria-autocomplete="none"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-bwignore="true"
                  data-form-type="other"
                  className={`w-full bg-white border border-slate-300 focus:border-amber-500 focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-slate-900 ${!showResetPasswords ? 'sc-secret-mask' : ''}`}
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">Confirm Password *</label>
                <input
                  type="text"
                  name="sc-admin-reset-confirm-secret"
                  value={resetConfirmPasswordInput}
                  onChange={(e) => setResetConfirmPasswordInput(e.target.value)}
                  placeholder="Confirm New Password"
                  autoComplete="off"
                  aria-autocomplete="none"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-bwignore="true"
                  data-form-type="other"
                  className={`w-full bg-white border border-slate-300 focus:border-amber-500 focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-slate-900 ${!showResetPasswords ? 'sc-secret-mask' : ''}`}
                />
              </div>

              {resetError && (
                <div className="rounded-xl bg-rose-50 border border-rose-300 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                  {resetError}
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  disabled={savingReset}
                  onClick={() => setResetTarget(null)}
                  className="px-5 py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  disabled={savingReset}
                  className="px-6 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {savingReset ? 'SAVING...' : 'SAVE CHANGES'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
