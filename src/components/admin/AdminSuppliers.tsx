import { Edit2, Info, Plus, Trash2, X } from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { formatINR } from '../../data/seed';
import { Product, Supplier } from '../../types';
import { ConfirmModal } from '../ui/ConfirmModal';

const FUTURE_INTEGRATIONS = [
  {
    title: 'Supplier API Connector',
    note: 'Planned server-side webhook & REST adapter to exchange catalog payloads with verified suppliers.',
  },
  {
    title: 'Automatic Order Forwarding',
    note: 'Queue confirmed orders for automated dispatch payloads once backend fulfillment is connected.',
  },
  {
    title: 'Tracking ID Updates',
    note: 'Sync courier AWB numbers from Shiprocket / supplier webhooks into customer Order History.',
  },
  {
    title: 'Stock Synchronization',
    note: 'Scheduled background job to reconcile supplier warehouse counts and avoid overselling.',
  },
  {
    title: 'Return & Refund Management',
    note: 'Structured RMA workflow tied to payment gateway refunds and supplier credit notes.',
  },
];

export function AdminSuppliers({
  suppliers,
  products,
  onUpsert,
  onDelete,
  onNotify,
}: {
  suppliers: Supplier[];
  products: Product[];
  onUpsert: (supplier: Supplier) => void;
  onDelete: (id: string) => void;
  onNotify: (msg: string) => void;
}) {
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Supplier | null>(null);

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p.name])), [products]);

  const openNew = () => {
    const firstProd = products[0];
    setEditing({
      id: `sup-${Date.now()}`,
      name: '',
      contact: '',
      supplierProductId: '',
      linkedProductId: firstProd?.id ?? '',
      supplierCost: 800,
      sellingPrice: firstProd?.price ?? 1499,
      deliveryTime: '4–6 business days',
      inventoryStatus: 'In Stock',
      forwardingStatus: 'Manual',
      trackingId: '',
      status: 'Pending Review',
    });
  };

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.name.trim()) return;
    onUpsert({
      ...editing,
      name: editing.name.trim(),
      supplierCost: Math.max(0, Number(editing.supplierCost)),
      sellingPrice: Math.max(0, Number(editing.sellingPrice)),
    });
    setEditing(null);
    onNotify('Supplier record saved locally.');
  };

  return (
    <div className="space-y-6 animate-vyraan-in">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#101828] dark:text-zinc-100">
            Suppliers & Dropshipping
          </h1>
          <p className="mt-1 text-sm text-[#667085] dark:text-zinc-400">
            Manage supplier records, lead times, and sourcing details saved in PostgreSQL.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-2 rounded-lg bg-[#101828] dark:bg-[#2563FF] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1E293B] dark:hover:bg-[#1D4ED8] self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" /> Add Supplier
        </button>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-[#E6D5B3] dark:border-[#2563FF]/30 bg-[#F6F1E6] dark:bg-[#2563FF]/10 p-4 text-xs leading-relaxed text-[#5B451B] dark:text-[#E8CFA0]">
        <Info className="h-4 w-4 shrink-0 mt-0.5" />
        <p>
          Supplier records persist in PostgreSQL. Automated external supplier order forwarding requires partner API credentials.
        </p>
      </div>

      {/* Suppliers Table */}
      <div className="overflow-hidden rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E6ECF5] dark:border-zinc-800 dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 text-[#667085] dark:text-zinc-400">
              <tr>
                <th className="px-4 py-3 font-medium">Supplier</th>
                <th className="px-4 py-3 font-medium">Supplier SKU</th>
                <th className="px-4 py-3 font-medium">Linked Product</th>
                <th className="px-4 py-3 text-right font-medium">Cost</th>
                <th className="px-4 py-3 text-right font-medium">Selling</th>
                <th className="px-4 py-3 text-right font-medium">Margin</th>
                <th className="px-4 py-3 font-medium">Stock</th>
                <th className="px-4 py-3 font-medium">Forwarding</th>
                <th className="px-4 py-3 font-medium">Tracking ID</th>
                <th className="px-4 py-3 font-medium">Est. Delivery</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6ECF5] dark:divide-zinc-800">
              {suppliers.map((sup) => {
                const margin = sup.sellingPrice - sup.supplierCost;
                const marginPct =
                  sup.sellingPrice > 0 ? Math.round((margin / sup.sellingPrice) * 100) : 0;
                return (
                  <tr key={sup.id} className="hover:bg-[#F5F8FC] dark:hover:bg-zinc-800/40">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#101828] dark:text-zinc-100">{sup.name}</p>
                      <p className="text-[11px] text-[#667085] dark:text-zinc-400">{sup.contact}</p>
                    </td>
                    <td className="px-4 py-3 font-mono-tabular text-[#667085] dark:text-zinc-400">
                      {sup.supplierProductId}
                    </td>
                    <td className="px-4 py-3 text-[#101828] dark:text-zinc-100 max-w-[180px] truncate">
                      {productMap.get(sup.linkedProductId) ?? 'Unlinked'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular">
                      {formatINR(sup.supplierCost)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular font-medium text-[#101828] dark:text-zinc-100">
                      {formatINR(sup.sellingPrice)}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono-tabular font-medium ${
                        margin >= 0 ? 'text-[#15803D]' : 'text-[#B42318]'
                      }`}
                    >
                      {formatINR(margin)} ({marginPct}%)
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          sup.inventoryStatus === 'In Stock'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400'
                            : sup.inventoryStatus === 'Low Stock'
                              ? 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-400'
                              : 'bg-[#EFF6FF] text-rose-700 dark:bg-[#EFF6FF]0/15 dark:text-rose-400'
                        }`}
                      >
                        {sup.inventoryStatus}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[#667085] dark:text-zinc-400 whitespace-nowrap">
                      {sup.forwardingStatus}
                    </td>
                    <td className="px-4 py-3 font-mono-tabular text-[#667085] dark:text-zinc-400 whitespace-nowrap">
                      {sup.trackingId || '—'}
                    </td>
                    <td className="px-4 py-3 text-[#667085] dark:text-zinc-400 whitespace-nowrap">
                      {sup.deliveryTime}
                    </td>
                    <td className="px-4 py-3 text-[#667085] dark:text-zinc-400 whitespace-nowrap">{sup.status}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1">
                        <button
                          type="button"
                          onClick={() => setEditing({ ...sup })}
                          aria-label={`Edit ${sup.name}`}
                          className="rounded-md p-1.5 text-[#667085] dark:text-zinc-400 hover:bg-[#EEF3FA] dark:hover:bg-zinc-800"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(sup)}
                          aria-label={`Delete ${sup.name}`}
                          className="rounded-md p-1.5 text-[#667085] dark:text-zinc-400 hover:bg-[#FEF3F2] hover:text-[#B42318]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Future Integration Structure */}
      <div>
        <h2 className="text-sm font-semibold text-[#101828] dark:text-zinc-100">
          Future Backend Integration Roadmap
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {FUTURE_INTEGRATIONS.map((item) => (
            <div
              key={item.title}
              className="rounded-xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#101828] dark:text-zinc-100">{item.title}</h3>
                <span className="text-[11px] text-[#2563FF] whitespace-nowrap shrink-0">
                  Not connected
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#667085] dark:text-zinc-400">{item.note}</p>
            </div>
          ))}
        </div>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-lg rounded-2xl border border-[#E6ECF5] dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4 shadow-2xl animate-modal-pop text-xs"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#101828] dark:text-zinc-100">Supplier Details</h2>
              <button type="button" onClick={() => setEditing(null)}>
                <X className="h-4 w-4 text-[#667085] dark:text-zinc-400" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block font-medium text-[#667085] dark:text-zinc-400">Supplier Name *</label>
                <input
                  required
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium text-[#667085] dark:text-zinc-400">Contact Email / Phone</label>
                <input
                  value={editing.contact}
                  onChange={(e) => setEditing({ ...editing, contact: e.target.value })}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3"
                />
              </div>
              <div>
                <label className="block font-medium text-[#667085] dark:text-zinc-400">Supplier Product ID</label>
                <input
                  value={editing.supplierProductId}
                  onChange={(e) => setEditing({ ...editing, supplierProductId: e.target.value })}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3 font-mono-tabular"
                />
              </div>
              <div>
                <label className="block font-medium text-[#667085] dark:text-zinc-400">Linked Store Product</label>
                <select
                  value={editing.linkedProductId}
                  onChange={(e) => {
                    const p = products.find((x) => x.id === e.target.value);
                    setEditing({
                      ...editing,
                      linkedProductId: e.target.value,
                      sellingPrice: p?.price ?? editing.sellingPrice,
                    });
                  }}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} — {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-[#667085] dark:text-zinc-400">Supplier Cost (INR)</label>
                <input
                  type="number"
                  min={0}
                  value={editing.supplierCost}
                  onChange={(e) => setEditing({ ...editing, supplierCost: Number(e.target.value) })}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3 font-mono-tabular"
                />
              </div>
              <div>
                <label className="block font-medium text-[#667085] dark:text-zinc-400">Selling Price (INR)</label>
                <input
                  type="number"
                  min={0}
                  value={editing.sellingPrice}
                  onChange={(e) => setEditing({ ...editing, sellingPrice: Number(e.target.value) })}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3 font-mono-tabular"
                />
              </div>
              <div>
                <label className="block font-medium text-[#667085] dark:text-zinc-400">Est. Delivery Time</label>
                <input
                  value={editing.deliveryTime}
                  onChange={(e) => setEditing({ ...editing, deliveryTime: e.target.value })}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3"
                />
              </div>
              <div>
                <label className="block font-medium text-[#667085] dark:text-zinc-400">Inventory Status</label>
                <select
                  value={editing.inventoryStatus}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      inventoryStatus: e.target.value as Supplier['inventoryStatus'],
                    })
                  }
                  className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3"
                >
                  <option value="In Stock">In Stock</option>
                  <option value="Low Stock">Low Stock</option>
                  <option value="Out of Stock">Out of Stock</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-[#667085] dark:text-zinc-400">Order Forwarding</label>
                <select
                  value={editing.forwardingStatus}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      forwardingStatus: e.target.value as Supplier['forwardingStatus'],
                    })
                  }
                  className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3"
                >
                  <option value="Manual">Manual</option>
                  <option value="Ready">Ready</option>
                  <option value="Forwarded">Forwarded</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-[#667085] dark:text-zinc-400">Tracking / Notes</label>
                <input
                  value={editing.trackingId}
                  onChange={(e) => setEditing({ ...editing, trackingId: e.target.value })}
                  placeholder="e.g. SUP-AWB-90412"
                  className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3 font-mono-tabular"
                />
              </div>
              <div>
                <label className="block font-medium text-[#667085] dark:text-zinc-400">Status</label>
                <select
                  value={editing.status}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      status: e.target.value as Supplier['status'],
                    })
                  }
                  className="mt-1 h-9 w-full rounded-lg border border-[#E6ECF5] dark:border-zinc-700 bg-[#F5F8FC] dark:bg-zinc-800 text-[#101828] dark:text-zinc-100 px-3"
                >
                  <option value="Active">Active</option>
                  <option value="Pending Review">Pending Review</option>
                  <option value="Paused">Paused</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-[#E6ECF5] px-4 py-2 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#101828] dark:bg-[#2563FF] dark:text-white px-5 py-2 font-semibold text-white"
              >
                Save Supplier
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete supplier record?"
        message={`Remove "${deleteTarget?.name}" from your supplier directory?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDelete(deleteTarget.id);
            onNotify('Supplier record removed.');
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
