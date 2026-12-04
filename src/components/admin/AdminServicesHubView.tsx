import type { SuperAdminPanelState } from '../../utils/adminPanelStore';
import type { ManagedServiceItem } from '../../utils/adminServicesStore';
import { AdminEightServicesControlCenter } from './AdminEightServicesControlCenter';
import type { ServiceSubTab } from './AdminSectionServices';
import type { TaxiAdminSubTab } from './AdminSectionTaxi';
import type { AdminPanelTab, NavEntry } from './adminModalNav';

export function AdminServicesHubView({
  services,
  taxiService,
  deliveryService,
  visibleNavItems,
  panel,
  pendingPartnersCount,
  deliveryDispatchCount,
  allowedSectionIdsForView,
  onSelectService,
  onSelectDeliverySubTab,
  onSelectTaxiSubTab,
  onSelectStandardSubTab,
  onJumpToSection,
  onNotify,
}: {
  services: ManagedServiceItem[];
  taxiService: ManagedServiceItem;
  deliveryService: ManagedServiceItem;
  visibleNavItems: NavEntry[];
  panel: SuperAdminPanelState;
  pendingPartnersCount: number;
  deliveryDispatchCount: number;
  allowedSectionIdsForView: string[] | undefined;
  onSelectService: (tabId: AdminPanelTab) => void;
  onSelectDeliverySubTab: (tabId: AdminPanelTab) => void;
  onSelectTaxiSubTab: (svcId: AdminPanelTab, subTab: TaxiAdminSubTab) => void;
  onSelectStandardSubTab: (svcId: AdminPanelTab, subTab: ServiceSubTab) => void;
  onJumpToSection: (tab: AdminPanelTab) => void;
  onNotify: (msg: string) => void;
}) {
  return (
    <section className="space-y-5">
      <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base sm:text-lg font-extrabold text-slate-950">
            All 8 Services &amp; Sub-Services (Separate Controls Directory)
          </h3>
          <p className="text-xs text-slate-600">
            All 8 services displayed separately below with Commission, Approval Documents, Kilometer Range &amp; Payment Auto/Manual controls.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white border border-slate-900">
            Total Services: {services.length + 2}
          </span>
          {pendingPartnersCount > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 border border-amber-300">
              Pending Partners: {pendingPartnersCount}
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {[...services, taxiService, deliveryService]
          .filter((svc) =>
            visibleNavItems.some(
              (n) => n.id === (svc.id === 'delivery' ? 'delivery-boys' : svc.id)
            )
          )
          .map((svc) => {
            const isTaxiSvc = svc.id === 'taxi';
            const isDeliverySvc = svc.id === 'delivery';
            const svcPartners = panel.providers.filter((p) =>
              isTaxiSvc
                ? p.originalServiceId === 'taxi' || Boolean(p.registrationProfile?.taxiDetails)
                : isDeliverySvc
                  ? p.serviceId === 'delivery' ||
                    p.originalServiceId === 'delivery' ||
                    Boolean(p.registrationProfile?.deliveryDetails)
                  : p.serviceId === svc.id &&
                    !(
                      p.originalServiceId === 'taxi' ||
                      p.originalServiceId === 'delivery' ||
                      Boolean(p.registrationProfile?.taxiDetails) ||
                      Boolean(p.registrationProfile?.deliveryDetails)
                    )
            );
            const svcPending = svcPartners.filter(
              (p) => p.status === 'pending' || p.status === 'more_docs_requested'
            ).length;
            const svcSubSections: Array<{ label: string; subTabKey: string; icon: string }> = isTaxiSvc
              ? [
                  { label: 'Taxi Bookings', subTabKey: 'rides', icon: 'directions_car' },
                  { label: `Captains & Approvals (${svcPartners.length})`, subTabKey: 'partners', icon: 'badge' },
                  { label: 'Fleet, KM Rates & Pay', subTabKey: 'rates', icon: 'tune' },
                  { label: 'Top Banner', subTabKey: 'banner', icon: 'ad_units' },
                  { label: 'Referral Codes', subTabKey: 'referrals', icon: 'redeem' },
                ]
              : isDeliverySvc
                ? [
                    { label: `Riders & Fleet (${svcPartners.length})`, subTabKey: 'delivery-boys', icon: 'two_wheeler' },
                    { label: 'Cash Ledger', subTabKey: 'delivery-cash', icon: 'payments' },
                    { label: 'SOS Emergency', subTabKey: 'delivery-emergency', icon: 'emergency' },
                    { label: 'Accident Reports', subTabKey: 'delivery-accidents', icon: 'personal_injury' },
                  ]
                : [
                    {
                      label: svc.id === 'drive' ? 'Vehicle Categories' : 'Items & Pricing',
                      subTabKey: 'catalog-pricing',
                      icon: 'inventory_2',
                    },
                    {
                      label: `Partners & Approvals (${svcPartners.length})`,
                      subTabKey: 'partners-approvals',
                      icon: 'verified_user',
                    },
                    {
                      label:
                        svc.id === 'spa'
                          ? 'Salons, Staff & Slots'
                          : svc.id === 'drive'
                            ? 'Drivers & Incentives'
                            : svc.id === 'eats'
                              ? 'Restaurants & Riders'
                              : svc.id === 'marketplace'
                                ? 'Shops & Returns'
                                : svc.id === 'homeservices'
                                  ? 'Technicians & Emergency'
                                  : 'Stores & Area Fees',
                      subTabKey: 'operations',
                      icon: 'settings',
                    },
                    { label: 'Commission & Payout', subTabKey: 'commission-payout', icon: 'payments' },
                    { label: 'Orders & Bookings', subTabKey: 'orders-bookings', icon: 'receipt_long' },
                    { label: 'Banner (Photo/Video)', subTabKey: 'service-banner', icon: 'ad_units' },
                  ];

            return (
              <div
                key={`hub-${svc.id}`}
                className="rounded-2xl bg-white border border-slate-200 hover:border-orange-400 shadow-sm p-4 flex flex-col gap-3 transition-all"
              >
                <button
                  type="button"
                  onClick={() => onSelectService(isDeliverySvc ? 'delivery-boys' : svc.id)}
                  className="flex items-start gap-3 text-left cursor-pointer group"
                >
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 text-white flex items-center justify-center shrink-0 shadow-sm group-hover:scale-105 transition-transform">
                    <span className="material-symbols-outlined text-[24px]">
                      {svc.id === 'mart' ? 'shopping_cart' : svc.iconName || 'category'}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-extrabold text-slate-950 truncate group-hover:text-orange-600">
                        {svc.title}
                      </h4>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-black uppercase shrink-0 ${
                          svc.enabled
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {svc.enabled ? 'ON' : 'OFF'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 line-clamp-1">{svc.subtitle}</p>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {isDeliverySvc ? `${deliveryDispatchCount} Dispatch` : `${svc.catalog.length} Items`}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-800">
                        {svcPartners.length} Partners
                      </span>
                      {svcPending > 0 && (
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-950">
                          {svcPending} Pending
                        </span>
                      )}
                    </div>
                  </div>
                </button>

                <div className="pt-2 border-t border-slate-100 space-y-1.5">
                  <div className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500">
                    Sub-Services (Select to Open Inside):
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {svcSubSections.map((sub) => (
                      <button
                        key={`${svc.id}-${sub.subTabKey}`}
                        type="button"
                        onClick={() => {
                          if (isDeliverySvc) {
                            onSelectDeliverySubTab(sub.subTabKey as AdminPanelTab);
                          } else if (isTaxiSvc) {
                            onSelectTaxiSubTab(svc.id, sub.subTabKey as TaxiAdminSubTab);
                          } else {
                            onSelectStandardSubTab(svc.id, sub.subTabKey as ServiceSubTab);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-50 hover:bg-orange-50 border border-slate-200 hover:border-orange-300 text-[10px] font-bold text-slate-800 hover:text-orange-900 cursor-pointer transition-colors"
                      >
                        <span className="material-symbols-outlined text-[13px] text-orange-600">
                          {sub.icon}
                        </span>
                        <span>{sub.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
      </div>

      <AdminEightServicesControlCenter
        panel={panel}
        allowedSectionIds={allowedSectionIdsForView}
        onNotify={onNotify}
        onJumpToSection={(t) => onJumpToSection(t === 'map-zones' ? 'city-settings' : t)}
      />
    </section>
  );
}
