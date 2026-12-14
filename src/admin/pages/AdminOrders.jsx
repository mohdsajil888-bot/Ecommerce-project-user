import { useEffect, useState } from "react";
import {
  CalendarDays,
  Eye,
  Mail,
  MapPin,
  Phone,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  getOrders,
  updateOrderStatus,
  updateOrderItems,
  deleteOrder,
} from "../../services/orderService";
import { adminNotify } from "../utils/adminNotifications";
import ConfirmModal from "../components/ConfirmModal";

const statuses = [
  "Order Placed",
  "Confirmed",
  "Processing",
  "Shipped",
  "Out for Delivery",
  "Delivered",
  "Cancelled",
];

const notifyOrdersChanged = () => {
  try {
    localStorage.setItem("lindt-orders-updated", String(Date.now()));
  } catch {
    // Ignore storage errors
  }
};

export default function AdminOrders() {
  const [orders, setOrders] = useState([]);
  const [query, setQuery] = useState("");
  const [updatingId, setUpdatingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [orderToDelete, setOrderToDelete] = useState(null);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [itemToRemove, setItemToRemove] = useState(null);
  const [removingItem, setRemovingItem] = useState(false);

  const load = async () => {
    try {
      const data = await getOrders();
      setOrders(Array.isArray(data) ? data : []);
    } catch (error) {
      adminNotify.error(error.message || "Could not load orders");
    }
  };

  useEffect(() => {
    let active = true;

    const loadInitialOrders = async () => {
      try {
        const data = await getOrders();
        if (active) setOrders(Array.isArray(data) ? data : []);
      } catch (error) {
        if (active) adminNotify.error(error.message || "Could not load orders");
      }
    };

    loadInitialOrders();

    return () => {
      active = false;
    };
  }, []);

  const update = async (id, status) => {
    setUpdatingId(id);

    try {
      await updateOrderStatus(id, status);
      await load();
      notifyOrdersChanged();
      adminNotify.success("Order status updated");
    } catch (error) {
      adminNotify.error(error.message || "Could not update order status");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDeleteOrder = async () => {
    if (!orderToDelete || deletingId !== null) return;

    const targetId = orderToDelete.id;
    setDeletingId(targetId);

    try {
      await deleteOrder(targetId);

      setOrders((previous) =>
        previous.filter((item) => String(item.id) !== String(targetId))
      );

      notifyOrdersChanged();
      adminNotify.success(`Order #${targetId} deleted successfully!`);
      setOrderToDelete(null);
    } catch (error) {
      adminNotify.error(error.message || "Could not delete order");
    } finally {
      setDeletingId(null);
    }
  };

  const handleRemoveOrderItem = async () => {
    if (!itemToRemove || removingItem) return;

    const { order, index } = itemToRemove;
    const orderItems = Array.isArray(order.items) ? order.items : [];
    if (index < 0 || index >= orderItems.length) {
      adminNotify.error("Could not find that product in the order.");
      setItemToRemove(null);
      return;
    }

    const items = orderItems.filter((_, itemIndex) => itemIndex !== index);
    const total = items.reduce(
      (sum, item) =>
        sum + Number(item.price || 0) * Number(item.quantity || 0),
      0
    );
    setRemovingItem(true);

    try {
      await updateOrderItems(order.id, items, total);

      const updatedOrder = { ...order, items, total };
      setOrders((previous) =>
        previous.map((item) =>
          String(item.id) === String(order.id) ? updatedOrder : item
        )
      );
      setSelectedOrder((previous) =>
        previous && String(previous.id) === String(order.id)
          ? updatedOrder
          : previous
      );

      notifyOrdersChanged();
      adminNotify.success("Product removed from order");
      setItemToRemove(null);
    } catch (error) {
      adminNotify.error(error.message || "Could not remove product from order");
    } finally {
      setRemovingItem(false);
    }
  };

  const filtered = orders.filter((order) =>
    `${order.id} ${order.customerName || ""} ${order.email || ""}`
      .toLowerCase()
      .includes(query.toLowerCase())
  );

  return (
    <div>
      <div className="mb-7">
        <p className="text-sm text-amber-400">FULFILMENT</p>
        <h1 className="mt-1 text-3xl font-bold">Orders</h1>
        <p className="mt-2 text-sm text-stone-400">
          Review orders and update their progress.
        </p>
      </div>

      <div className="mb-4 flex max-w-sm items-center gap-2 rounded-xl border border-white/10 bg-[#1b130e] px-3">
        <Search size={18} className="text-stone-500" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search order or customer"
          className="w-full bg-transparent py-3 outline-none"
        />
      </div>

      <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#1b130e]">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead className="text-stone-400">
            <tr>
              <th className="p-4">Order</th>
              <th className="p-4">Customer</th>
              <th className="p-4">Date</th>
              <th className="p-4">Total</th>
              <th className="p-4">Status</th>
              <th className="p-4">Actions</th>
            </tr>
          </thead>

          <tbody>
            {filtered.map((order) => (
              <tr key={order.id} className="border-t border-white/5">
                <td className="p-4 font-semibold">#{order.id}</td>
                <td className="p-4">
                  <p>{order.customerName || "Customer"}</p>
                  <p className="text-xs text-stone-500">{order.email}</p>
                </td>
                <td className="p-4 text-stone-400">
                  {order.createdAt
                    ? new Date(order.createdAt).toLocaleDateString()
                    : "—"}
                </td>
                <td className="p-4">
                  ₹{Number(order.total || 0).toLocaleString("en-IN")}
                </td>
                <td className="p-4">
                  <select
                    value={order.status || "Order Placed"}
                    onChange={(e) => update(order.id, e.target.value)}
                    disabled={
                      updatingId === order.id || deletingId === order.id
                    }
                    className="max-w-44 rounded-lg border border-white/10 bg-[#100b08] px-2 py-2 text-xs outline-none disabled:opacity-50"
                  >
                    {statuses.map((status) => (
                      <option key={status}>{status}</option>
                    ))}
                  </select>
                </td>
                <td className="p-4">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedOrder(order)}
                      disabled={deletingId === order.id || removingItem}
                      className="flex items-center gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-amber-300 transition hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Eye size={15} />
                      Details
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrderToDelete(order)}
                      disabled={
                        deletingId === order.id || updatingId === order.id
                      }
                      className="flex items-center gap-2 rounded-lg bg-red-500/10 px-3 py-2 text-red-300 transition hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Trash2 size={15} />
                      {deletingId === order.id ? "Deleting..." : "Delete"}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {!filtered.length && (
          <p className="p-6 text-sm text-stone-500">No orders found.</p>
        )}
      </div>

      {selectedOrder && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedOrder(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-details-title"
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-white/10 bg-[#1b130e] p-5 shadow-2xl sm:p-7"
          >
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <p className="text-sm text-amber-400">ORDER DETAILS</p>
                <h2 id="order-details-title" className="mt-1 text-2xl font-bold">
                  Order #{selectedOrder.id}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                aria-label="Close order details"
                className="rounded-lg p-2 text-stone-400 transition hover:bg-white/10 hover:text-white"
              >
                <X size={20} />
              </button>
            </div>

            <div className="mb-6 grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-white/10 bg-black/20 p-4">
                <h3 className="mb-3 font-semibold">Customer</h3>
                <p className="text-sm">{selectedOrder.customerName || "Customer"}</p>
                <p className="mt-2 flex items-center gap-2 text-sm text-stone-400">
                  <Mail size={15} />
                  {selectedOrder.email ? (
                    <a className="break-all hover:text-amber-400" href={`mailto:${selectedOrder.email}`}>
                      {selectedOrder.email}
                    </a>
                  ) : "—"}
                </p>
                <p className="mt-2 flex items-center gap-2 text-sm text-stone-400">
                  <Phone size={15} />
                  {selectedOrder.phone ? (
                    <a className="hover:text-amber-400" href={`tel:${selectedOrder.phone}`}>
                      {selectedOrder.phone}
                    </a>
                  ) : "—"}
                </p>
                <p className="mt-2 text-xs text-stone-500">
                  Customer ID: {selectedOrder.userId ?? "—"}
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-black/20 p-4">
                <h3 className="mb-3 font-semibold">Delivery & status</h3>
                <p className="flex items-start gap-2 whitespace-pre-wrap text-sm text-stone-300">
                  <MapPin size={16} className="mt-0.5 shrink-0 text-amber-400" />
                  {selectedOrder.address || "No delivery address provided"}
                </p>
                <p className="mt-3 flex items-center gap-2 text-sm text-stone-400">
                  <CalendarDays size={15} />
                  {selectedOrder.createdAt
                    ? new Date(selectedOrder.createdAt).toLocaleString("en-IN")
                    : "Date unavailable"}
                </p>
                <p className="mt-3 text-sm text-stone-400">
                  Status: <span className="font-medium text-amber-300">{selectedOrder.status || "Order Placed"}</span>
                </p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full min-w-[620px] text-left text-sm">
                <thead className="bg-black/20 text-stone-400">
                  <tr>
                    <th className="p-3">Product</th>
                    <th className="p-3 text-right">Price</th>
                    <th className="p-3 text-right">Quantity</th>
                    <th className="p-3 text-right">Subtotal</th>
                    <th className="p-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {(Array.isArray(selectedOrder.items) ? selectedOrder.items : []).map((item, index) => (
                    <tr key={`${item.id ?? item.name}-${index}`} className="border-t border-white/5">
                      <td className="p-3">
                        <div className="flex items-center gap-3">
                          <img
                            src={item.image || "/logo.png"}
                            alt=""
                            className="h-10 w-12 rounded-md bg-black object-cover"
                          />
                          <span>{item.name || "Product"}</span>
                        </div>
                      </td>
                      <td className="p-3 text-right">₹{Number(item.price || 0).toLocaleString("en-IN")}</td>
                      <td className="p-3 text-right">{Number(item.quantity || 0)}</td>
                      <td className="p-3 text-right">
                        ₹{(Number(item.price || 0) * Number(item.quantity || 0)).toLocaleString("en-IN")}
                      </td>
                      <td className="p-3 text-right">
                        <button
                          type="button"
                          onClick={() => setItemToRemove({ order: selectedOrder, index })}
                          disabled={removingItem || updatingId === selectedOrder.id || deletingId === selectedOrder.id}
                          aria-label={`Remove ${item.name || "product"} from order`}
                          className="inline-flex items-center gap-2 rounded-lg bg-red-500/10 px-3 py-2 text-red-300 transition hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Trash2 size={15} />
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                  {!Array.isArray(selectedOrder.items) || !selectedOrder.items.length ? (
                    <tr>
                      <td colSpan="5" className="p-5 text-center text-stone-500">
                        No items recorded for this order.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
                <tfoot>
                  <tr className="border-t border-white/10 font-semibold">
                    <td colSpan="4" className="p-3 text-right">Order total</td>
                    <td className="p-3 text-right text-amber-300">
                      ₹{Number(selectedOrder.total || 0).toLocaleString("en-IN")}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>
        </div>
      )}

      <ConfirmModal
        open={Boolean(itemToRemove)}
        title="Remove Product?"
        message={
          <>
            Remove{" "}
            <span className="font-semibold text-amber-400">
              &ldquo;{itemToRemove?.order.items?.[itemToRemove.index]?.name || "this product"}&rdquo;
            </span>{" "}
            from order #{itemToRemove?.order.id}? The order total will be recalculated.
          </>
        }
        confirmLabel="Remove Product"
        loadingLabel="Removing..."
        variant="danger"
        loading={removingItem}
        onCancel={() => setItemToRemove(null)}
        onConfirm={handleRemoveOrderItem}
      />

      {/* DELETE CONFIRMATION POPUP */}
      <ConfirmModal
        open={Boolean(orderToDelete)}
        title="Delete Order?"
        message={
          <>
            Are you sure you want to permanently delete order{" "}
            <span className="font-semibold text-amber-400">
              #{orderToDelete?.id}
            </span>
            {orderToDelete?.customerName
              ? ` for ${orderToDelete.customerName}`
              : ""}
            ? This action cannot be undone.
          </>
        }
        confirmLabel="Confirm Delete"
        loadingLabel="Deleting..."
        variant="danger"
        loading={deletingId !== null}
        onCancel={() => setOrderToDelete(null)}
        onConfirm={handleDeleteOrder}
      />
    </div>
  );
}
