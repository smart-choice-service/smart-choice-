import { ChangeEvent, FormEvent, useMemo, useRef, useState } from 'react';
import {
  addNewManagedHomeService,
  deleteManagedHomeService,
  type HomeServiceCommissionItem,
  reorderManagedHomeServices,
  restoreManagedHomeService,
  saveFullHomeServiceEdit,
  toggleHideHomeService,
  useHomeServiceConfig,
} from '../../utils/homeServiceConfigStore';
import { ResilientImage } from '../ResilientImage';
import { AdminImageCropModal } from './AdminImageCropModal';

interface AdminManageHomeServicesPageProps {
  isAdmin: boolean;
  onNotify?: (msg: string) => void;
}

const DEFAULT_CATEGORIES = [
  'AC Service',
  'Plumbing',
  'Electrical',
  'Cleaning',
  'Painting',
  'Plaster',
  'Handyman',
  'Repair',
  'Furniture',
  'Appliance Repair',
  'CCTV Camera',
  'Moving & Loading',
  'Loading / Unloading',
  'Mobile Car Detailing',
  'Salon at Home - Ladies',
  'Salon at Home - Gents',
  'Healthcare at Home',
  'Laundry & Dry Cleaning',
  'Pest Control',
  'Pet Grooming + Nanny',
  'By The Hour',
];

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

export function AdminManageHomeServicesPage({
  isAdmin,
  onNotify,
}: AdminManageHomeServicesPageProps) {
  const config = useHomeServiceConfig();
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'active' | 'hidden' | 'deleted' | 'all'>('active');
  const [bannerMsg, setBannerMsg] = useState<{ text: string; tone: 'success' | 'warn' | 'error' } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Add / Edit Modal state
  const [modalMode, setModalMode] = useState<'closed' | 'edit' | 'add'>('closed');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formPrice, setFormPrice] = useState('99');
  const [formCategory, setFormCategory] = useState('AC Service');
  const [formDescription, setFormDescription] = useState('');
  const [formUnitLabel, setFormUnitLabel] = useState('');
  const [formCommission, setFormCommission] = useState('10');
  const [formPhotoUrl, setFormPhotoUrl] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Cropper state
  const [cropSource, setCropSource] = useState<string | null>(null);

  const showBanner = (text: string, tone: 'success' | 'warn' | 'error' = 'success') => {
    setBannerMsg({ text, tone });
    onNotify?.(text);
    window.setTimeout(() => {
      setBannerMsg((prev) => (prev?.text === text ? null : prev));
    }, 4000);
  };

  const counts = useMemo(() => {
    const active = config.services.filter((s) => !s.isDeleted && !s.isHidden).length;
    const hidden = config.services.filter((s) => !s.isDeleted && s.isHidden).length;
    const deleted = config.services.filter((s) => s.isDeleted).length;
    return { active, hidden, deleted, total: config.services.length };
  }, [config.services]);

  const categories = useMemo(() => {
    const set = new Set(DEFAULT_CATEGORIES);
    config.services.forEach((s) => {
      if (s.serviceCategory) set.add(s.serviceCategory);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [config.services]);

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...config.services]
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .filter((s) => {
        if (filterMode === 'active' && (s.isHidden || s.isDeleted)) return false;
        if (filterMode === 'hidden' && (!s.isHidden || s.isDeleted)) return false;
        if (filterMode === 'deleted' && !s.isDeleted) return false;
        if (filterMode === 'all' && s.isDeleted) return false;
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.serviceCategory.toLowerCase().includes(q) ||
          s.details.toLowerCase().includes(q)
        );
      });
  }, [config.services, filterMode, searchQuery]);

  if (!isAdmin) {
    return (
      <div className="rounded-2xl bg-white border border-rose-200 p-8 text-center space-y-2 shadow-sm">
        <span className="material-symbols-outlined text-rose-600 text-4xl">lock</span>
        <h3 className="text-base font-extrabold text-slate-900">Admin Access Only</h3>
        <p className="text-xs font-medium text-slate-600">
          Only an authorized Admin can open and edit Manage Home Services.
        </p>
      </div>
    );
  }

  const openAddModal = () => {
    setModalMode('add');
    setEditingId(null);
    setFormName('');
    setFormPrice('99');
    setFormCategory('AC Service');
    setFormDescription('');
    setFormUnitLabel('');
    setFormCommission('10');
    setFormPhotoUrl('');
    setUrlInput('');
    setFormError(null);
  };

  const openEditModal = (srv: HomeServiceCommissionItem) => {
    setModalMode('edit');
    setEditingId(srv.id);
    setFormName(srv.name);
    setFormPrice(String(srv.priceAed));
    setFormCategory(srv.serviceCategory);
    setFormDescription(srv.details || '');
    setFormUnitLabel(srv.priceUnitLabel || '');
    setFormCommission(String(srv.commissionPct ?? 10));
    setFormPhotoUrl(srv.imageUrl || '');
    setUrlInput(srv.imageUrl && !srv.imageUrl.startsWith('data:') ? srv.imageUrl : '');
    setFormError(null);
  };

  const closeModal = () => {
    setModalMode('closed');
    setEditingId(null);
    setFormError(null);
    setCropSource(null);
  };

  const handlePhotoFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      if (!dataUrl) {
        setFormError('Could not read the selected image.');
        return;
      }
      setFormPhotoUrl(dataUrl);
      setUrlInput('');
      setFormError(null);
      // Open crop modal right away so Admin can frame the photo cleanly
      setCropSource(dataUrl);
    } catch {
      setFormError('Could not read the selected image.');
    }
  };

  const handleApplyImageUrl = () => {
    const clean = urlInput.trim();
    if (!clean) {
      setFormError('Paste a valid image URL first.');
      return;
    }
    if (!/^https?:\/\//i.test(clean) && !clean.startsWith('/') && !clean.startsWith('data:image/')) {
      setFormError('URL must start with https://, http://, or /');
      return;
    }
    setFormPhotoUrl(clean);
    setFormError(null);
  };

  const handleSaveForm = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = formName.trim();
    const priceNum = Number(formPrice);
    const commNum = formCommission.trim() === '' ? 10 : Number(formCommission);

    if (!cleanName) {
      setFormError('Service Name is required.');
      return;
    }
    if (formPrice.trim() === '' || !Number.isFinite(priceNum) || priceNum < 0) {
      setFormError('Enter a valid Price in AED.');
      return;
    }
    if (!formCategory.trim()) {
      setFormError('Category is required.');
      return;
    }
    if (!Number.isFinite(commNum) || commNum < 0 || commNum > 100) {
      setFormError('Commission % must be between 0 and 100.');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      if (modalMode === 'add') {
        const res = await addNewManagedHomeService({
          name: cleanName,
          priceAed: priceNum,
          serviceCategory: formCategory.trim(),
          details: formDescription.trim(),
          photoUrl: formPhotoUrl.trim(),
          priceUnitLabel: formUnitLabel.trim() || undefined,
          commissionPct: commNum,
        });
        closeModal();
        showBanner(
          res.sync.savedToCloud
            ? 'Updated Successfully'
            : 'Updated Successfully (saved locally — sign in with Admin Google account to sync live to all users)',
          res.sync.savedToCloud ? 'success' : 'warn',
        );
      } else if (modalMode === 'edit' && editingId) {
        const res = await saveFullHomeServiceEdit(editingId, {
          name: cleanName,
          priceAed: priceNum,
          serviceCategory: formCategory.trim(),
          details: formDescription.trim(),
          imageUrl: formPhotoUrl.trim(),
          priceUnitLabel: formUnitLabel.trim() || undefined,
          commissionPct: commNum,
        });
        closeModal();
        showBanner(
          res.sync.savedToCloud
            ? 'Updated Successfully'
            : 'Updated Successfully (saved locally — sign in with Admin Google account to sync live to all users)',
          res.sync.savedToCloud ? 'success' : 'warn',
        );
      }
    } catch {
      setFormError('Failed to save service changes. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleHide = async (srv: HomeServiceCommissionItem) => {
    setBusyId(srv.id);
    try {
      const res = await toggleHideHomeService(srv.id);
      showBanner(
        res.sync.savedToCloud
          ? 'Updated Successfully'
          : `Updated Successfully (${res.isHidden ? 'hidden' : 'shown'} locally)`,
        res.sync.savedToCloud ? 'success' : 'warn',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (serviceId: string) => {
    setBusyId(serviceId);
    setConfirmDeleteId(null);
    try {
      const res = await deleteManagedHomeService(serviceId);
      showBanner(
        res.sync.savedToCloud
          ? 'Updated Successfully'
          : 'Updated Successfully (deleted locally)',
        res.sync.savedToCloud ? 'success' : 'warn',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleRestore = async (serviceId: string) => {
    setBusyId(serviceId);
    try {
      const res = await restoreManagedHomeService(serviceId);
      showBanner(
        res.sync.savedToCloud
          ? 'Updated Successfully'
          : 'Updated Successfully (restored locally)',
        res.sync.savedToCloud ? 'success' : 'warn',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleMoveOrder = async (serviceId: string, direction: 'up' | 'down') => {
    const fullSorted = [...config.services].sort((a, b) => a.orderIndex - b.orderIndex);
    const visIdx = filteredServices.findIndex((s) => s.id === serviceId);
    const swapIdx = direction === 'up' ? visIdx - 1 : visIdx + 1;
    if (visIdx < 0 || swapIdx < 0 || swapIdx >= filteredServices.length) return;

    const targetId = filteredServices[swapIdx].id;
    const posA = fullSorted.findIndex((s) => s.id === serviceId);
    const posB = fullSorted.findIndex((s) => s.id === targetId);
    if (posA < 0 || posB < 0) return;

    const swapped = [...fullSorted];
    const tmp = swapped[posA];
    swapped[posA] = swapped[posB];
    swapped[posB] = tmp;

    setBusyId(serviceId);
    try {
      const res = await reorderManagedHomeServices(swapped.map((s) => s.id));
      showBanner(
        res.sync.savedToCloud
          ? 'Updated Successfully'
          : 'Updated Successfully (reordered locally)',
        res.sync.savedToCloud ? 'success' : 'warn',
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <span className="material-symbols-outlined text-[#00A651]">home_repair_service</span>
            <span>Manage Home Services</span>
          </h2>
          <p className="text-xs font-medium text-slate-600 mt-0.5">
            Edit names, AED prices, descriptions, cropped photos, hide/delete, reorder, or add new services live.
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="px-4 py-2.5 rounded-xl bg-[#00A651] hover:bg-[#008f45] active:scale-95 text-white text-xs font-extrabold shadow-sm cursor-pointer flex items-center justify-center gap-1.5 shrink-0 transition-all"
        >
          <span className="material-symbols-outlined text-[18px]">add</span>
          <span>Add New Service</span>
        </button>
      </div>

      {/* Confirmation Banner */}
      {bannerMsg && (
        <div
          className={`rounded-xl px-4 py-2.5 border text-xs font-extrabold flex items-center justify-between gap-2 shadow-xs ${
            bannerMsg.tone === 'success'
              ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
              : bannerMsg.tone === 'warn'
                ? 'bg-amber-50 border-amber-400 text-amber-900'
                : 'bg-rose-50 border-rose-400 text-rose-900'
          }`}
        >
          <span className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px]">
              {bannerMsg.tone === 'success'
                ? 'check_circle'
                : bannerMsg.tone === 'warn'
                  ? 'info'
                  : 'error'}
            </span>
            <span>{bannerMsg.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setBannerMsg(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss message"
          >
            <span className="material-symbols-outlined text-[16px]">close</span>
          </button>
        </div>
      )}

      {/* Search & Filter Row */}
      <div className="rounded-2xl bg-white border border-slate-200 p-3 flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
          <span className="material-symbols-outlined text-[18px] text-slate-400 absolute left-3 top-1/2 -translate-y-1/2">
            search
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search service name, category, or description..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              { id: 'active', label: `Live (${counts.active})` },
              { id: 'hidden', label: `Hidden (${counts.hidden})` },
              { id: 'all', label: `All (${counts.active + counts.hidden})` },
              ...(counts.deleted > 0 ? [{ id: 'deleted', label: `Deleted (${counts.deleted})` }] : []),
            ] as Array<{ id: 'active' | 'hidden' | 'deleted' | 'all'; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold border cursor-pointer transition-colors ${
                filterMode === tab.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Services Grid / Cards */}
      {filteredServices.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center">
          <p className="text-xs font-bold text-slate-600">No Home Services found in this view.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredServices.map((srv, idx) => {
            const isBusy = busyId === srv.id;
            const isConfirmingDelete = confirmDeleteId === srv.id;

            return (
              <div
                key={srv.id}
                className={`rounded-2xl bg-white border overflow-hidden shadow-xs flex flex-col transition-all ${
                  srv.isDeleted
                    ? 'border-rose-300 opacity-75'
                    : srv.isHidden
                      ? 'border-amber-300 bg-amber-50/30'
                      : 'border-slate-200 hover:border-emerald-400'
                }`}
              >
                {/* Photo Header with Edit Pencil & Order Badge */}
                <div className="relative aspect-[4/3] w-full bg-slate-100 overflow-hidden">
                  <ResilientImage
                    src={srv.imageUrl}
                    alt={srv.name}
                    className="w-full h-full object-cover object-center block"
                    fallbackIcon="home_repair_service"
                    fallbackGradient="from-slate-100 to-slate-200"
                  />

                  {/* Order Number */}
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-lg bg-slate-900/80 text-white text-[11px] font-extrabold tabular-nums">
                    #{srv.orderIndex}
                  </span>

                  {/* Status Label */}
                  {(srv.isHidden || srv.isDeleted) && (
                    <span
                      className={`absolute bottom-2 left-2 px-2 py-0.5 rounded-lg text-[10px] font-extrabold uppercase tracking-wide ${
                        srv.isDeleted ? 'bg-rose-600 text-white' : 'bg-amber-500 text-white'
                      }`}
                    >
                      {srv.isDeleted ? 'Deleted' : 'Hidden'}
                    </span>
                  )}

                  {/* Edit Pencil Icon Button */}
                  {!srv.isDeleted && (
                    <button
                      type="button"
                      onClick={() => openEditModal(srv)}
                      disabled={isBusy}
                      title={`Edit ${srv.name}`}
                      aria-label={`Edit ${srv.name}`}
                      className="absolute top-2 right-2 w-9 h-9 rounded-full bg-white hover:bg-emerald-600 text-slate-900 hover:text-white border border-slate-200 shadow-md flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <span className="material-symbols-outlined text-[18px]">edit</span>
                    </button>
                  )}
                </div>

                {/* Details */}
                <div className="p-3 flex-1 flex flex-col gap-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-slate-900 leading-snug line-clamp-1">
                      {srv.name}
                    </h3>
                    <span className="text-xs font-extrabold text-[#00A651] shrink-0 tabular-nums">
                      AED {srv.priceAed}
                    </span>
                  </div>
                  <div className="text-[11px] font-bold text-slate-500 line-clamp-1">
                    {srv.serviceCategory}
                    {srv.priceUnitLabel ? ` · ${srv.priceUnitLabel}` : ''}
                  </div>
                  <p className="text-xs text-slate-600 line-clamp-2 min-h-[2.25em]">
                    {srv.details || 'No description added.'}
                  </p>
                </div>

                {/* Action Footer */}
                <div className="px-3 py-2.5 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-1.5">
                  {srv.isDeleted ? (
                    <button
                      type="button"
                      onClick={() => handleRestore(srv.id)}
                      disabled={isBusy}
                      className="w-full py-1.5 px-3 rounded-lg bg-[#00A651] hover:bg-[#008f45] text-white text-xs font-extrabold cursor-pointer flex items-center justify-center gap-1"
                    >
                      <span className="material-symbols-outlined text-[16px]">restore</span>
                      <span>Restore Service</span>
                    </button>
                  ) : isConfirmingDelete ? (
                    <div className="w-full flex items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold text-rose-700">Delete?</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 text-[11px] font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(srv.id)}
                          disabled={isBusy}
                          className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-extrabold cursor-pointer"
                        >
                          Confirm
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Reorder Up / Down */}
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleMoveOrder(srv.id, 'up')}
                          disabled={isBusy || idx === 0}
                          title="Move Up"
                          aria-label={`Move ${srv.name} up`}
                          className="w-8 h-8 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-35 text-slate-700 flex items-center justify-center cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[16px]">arrow_upward</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveOrder(srv.id, 'down')}
                          disabled={isBusy || idx === filteredServices.length - 1}
                          title="Move Down"
                          aria-label={`Move ${srv.name} down`}
                          className="w-8 h-8 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-35 text-slate-700 flex items-center justify-center cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[16px]">arrow_downward</span>
                        </button>
                      </div>

                      {/* Edit / Hide / Delete */}
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(srv)}
                          disabled={isBusy}
                          title="Edit Service"
                          className="px-2.5 h-8 rounded-lg bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white border border-blue-200 text-[11px] font-extrabold flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <span className="material-symbols-outlined text-[15px]">edit</span>
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleHide(srv)}
                          disabled={isBusy}
                          title={srv.isHidden ? 'Show Service' : 'Hide Service'}
                          aria-label={srv.isHidden ? `Show ${srv.name}` : `Hide ${srv.name}`}
                          className={`w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                            srv.isHidden
                              ? 'bg-amber-500 text-white border-amber-600 hover:bg-amber-600'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-amber-50 hover:text-amber-700'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[16px]">
                            {srv.isHidden ? 'visibility' : 'visibility_off'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(srv.id)}
                          disabled={isBusy}
                          title="Delete Service"
                          aria-label={`Delete ${srv.name}`}
                          className="w-8 h-8 rounded-lg bg-white border border-slate-200 hover:bg-rose-600 text-rose-600 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                        >
                          <span className="material-symbols-outlined text-[16px]">delete</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Hidden File Inputs for Gallery & Camera */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handlePhotoFileSelected}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handlePhotoFileSelected}
      />

      {/* Edit / Add Service Modal */}
      {modalMode !== 'closed' && (
        <div
          className="fixed inset-0 z-[220] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
          onClick={closeModal}
        >
          <form
            onSubmit={handleSaveForm}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
          >
            {/* Modal Header */}
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">
                {modalMode === 'add' ? 'Add New Home Service' : 'Edit Home Service'}
              </h3>
              <button
                type="button"
                onClick={closeModal}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
                aria-label="Close"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 space-y-4 overflow-y-auto">
              {/* Photo Upload + URL + Crop */}
              <div className="space-y-2.5">
                <label className="text-xs font-extrabold text-slate-900 block">
                  Service Photo (Upload / Camera / Paste URL + Crop)
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                  <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-slate-100 border border-slate-300">
                    {formPhotoUrl ? (
                      <ResilientImage
                        src={formPhotoUrl}
                        alt="Service preview"
                        className="w-full h-full object-cover object-center block"
                        fallbackIcon="image"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 gap-1 p-3 text-center">
                        <span className="material-symbols-outlined text-3xl">add_photo_alternate</span>
                        <span className="text-[11px] font-bold">No photo selected</span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => galleryInputRef.current?.click()}
                        className="py-2 px-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-extrabold cursor-pointer flex items-center justify-center gap-1"
                      >
                        <span className="material-symbols-outlined text-[16px]">photo_library</span>
                        <span>Gallery</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => cameraInputRef.current?.click()}
                        className="py-2 px-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-extrabold cursor-pointer flex items-center justify-center gap-1"
                      >
                        <span className="material-symbols-outlined text-[16px]">photo_camera</span>
                        <span>Camera</span>
                      </button>
                    </div>

                    {formPhotoUrl && (
                      <button
                        type="button"
                        onClick={() => setCropSource(formPhotoUrl)}
                        className="w-full py-2 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-extrabold cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <span className="material-symbols-outlined text-[16px]">crop</span>
                        <span>Crop Photo</span>
                      </button>
                    )}

                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={urlInput}
                        onChange={(e) => setUrlInput(e.target.value)}
                        placeholder="Paste image URL (https://...)"
                        className="flex-1 min-w-0 px-2.5 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                      <button
                        type="button"
                        onClick={handleApplyImageUrl}
                        className="px-2.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-xs font-extrabold text-slate-800 cursor-pointer shrink-0"
                      >
                        Use URL
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Service Name */}
              <div className="space-y-1">
                <label className="text-xs font-extrabold text-slate-900 block">
                  Service Name *
                </label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g., AC Repair & Servicing"
                  maxLength={120}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              {/* Price AED & Category */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-extrabold text-slate-900 block">
                    Price (AED) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={formPrice}
                    onChange={(e) => setFormPrice(e.target.value)}
                    placeholder="99"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-extrabold text-slate-900 block">
                    Category *
                  </label>
                  <input
                    type="text"
                    list="sc-hs-category-list"
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    placeholder="e.g., Plumbing"
                    maxLength={120}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <datalist id="sc-hs-category-list">
                    {categories.map((cat) => (
                      <option key={cat} value={cat} />
                    ))}
                  </datalist>
                </div>
              </div>

              {/* Description */}
              <div className="space-y-1">
                <label className="text-xs font-extrabold text-slate-900 block">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Describe what is included in this service..."
                  maxLength={1000}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              {/* Optional Price Unit & Commission % */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-extrabold text-slate-700 block">
                    Price Unit (Optional)
                  </label>
                  <input
                    type="text"
                    value={formUnitLabel}
                    onChange={(e) => setFormUnitLabel(e.target.value)}
                    placeholder="e.g., Per Visit / Per Sq Ft"
                    maxLength={80}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-extrabold text-slate-700 block">
                    Commission %
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="any"
                    value={formCommission}
                    onChange={(e) => setFormCommission(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {formError && (
                <div className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 text-xs font-bold">
                  {formError}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeModal}
                className="px-4 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-[#00A651] hover:bg-[#008f45] disabled:opacity-50 text-white text-xs font-extrabold shadow-sm cursor-pointer flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">save</span>
                <span>{saving ? 'Saving...' : 'Save'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Interactive Crop Modal */}
      <AdminImageCropModal
        imageSrc={cropSource}
        onCancel={() => setCropSource(null)}
        onApply={(croppedUrl) => {
          setFormPhotoUrl(croppedUrl);
          setUrlInput('');
          setCropSource(null);
        }}
      />
    </div>
  );
}
