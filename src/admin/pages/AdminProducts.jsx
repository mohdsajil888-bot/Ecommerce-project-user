

import { useEffect, useState } from "react";
import { apiRequest } from "../../services/api";
import { fetchProducts } from "../../features/products/productsSlice";
import { useDispatch, useSelector } from "react-redux";
import { adminNotify } from "../utils/adminNotifications";
import ConfirmModal from "../components/ConfirmModal";
import DeletedProducts from "./DeletedProducts";

import {
  Plus,
  Pencil,
  Trash2,
  X,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Search,
} from "lucide-react";

const empty = {
  name: "",
  price: "",
  category: "",
  stock: "",
  image: "",
  description: "",
  bestSeller: false,
};

const PRODUCTS_PER_PAGE = 7;

export default function AdminProducts() {
  const dispatch = useDispatch();
  const products = useSelector((s) => s.products.items);

  const [form, setForm] = useState(empty);
  const [categories, setCategories] = useState([]);
  const [section, setSection] = useState("active");
  const [editing, setEditing] = useState(null);
  const [show, setShow] = useState(false);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const [categorySearch, setCategorySearch] = useState("");
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [stockFilter, setStockFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [busyId, setBusyId] = useState(null);
  const [productToDelete, setProductToDelete] = useState(null);

  useEffect(() => {
    dispatch(fetchProducts());
  }, [dispatch]);

  useEffect(() => {
    let active = true;

    apiRequest("/categories")
      .then((data) => {
        if (active) {
          setCategories(Array.isArray(data) ? data : []);
        }
      })
      .catch((error) => {
        if (active) {
          adminNotify.error(
            error.message || "Unable to load categories."
          );
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const matchingCategories = categories.filter((category) =>
    category.name.toLowerCase().includes(categorySearch.trim().toLowerCase())
  );

  const visibleCategories = showAllCategories
    ? matchingCategories
    : matchingCategories.slice(0, 5);

  const filtered = products.filter((product) => {
    const stock = Number(product.stock);

    const matchesQuery = `${product.name} ${product.category}`
      .toLowerCase()
      .includes(query.toLowerCase());

    const matchesCategory =
      categoryFilter === "all" || product.category === categoryFilter;

    const matchesStock =
      stockFilter === "all" ||
      (stockFilter === "in-stock" && stock > 5) ||
      (stockFilter === "low-stock" && stock > 0 && stock <= 5) ||
      (stockFilter === "out-of-stock" &&
        (!Number.isFinite(stock) || stock <= 0));

    return matchesQuery && matchesCategory && matchesStock;
  });

  const totalPages = Math.ceil(filtered.length / PRODUCTS_PER_PAGE);
  const startIndex = (currentPage - 1) * PRODUCTS_PER_PAGE;

  const visibleProducts = filtered.slice(
    startIndex,
    startIndex + PRODUCTS_PER_PAGE
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [query, categoryFilter, stockFilter]);

  useEffect(() => {
    if (currentPage > totalPages && totalPages > 0) {
      setCurrentPage(totalPages);
    } else if (totalPages === 0 && currentPage !== 1) {
      setCurrentPage(1);
    }
  }, [currentPage, totalPages]);

  const openNew = () => {
    setEditing(null);
    setForm(empty);
    setShow(true);
  };

  const openEdit = (p) => {
    setEditing(p.id);

    setForm({
      ...p,
      price: String(p.price ?? ""),
      stock: String(p.stock ?? ""),
    });

    setShow(true);
  };

  // SAVE PRODUCT
  const save = async (e) => {
    e.preventDefault();

    const payload = {
      ...form,
      price: Number(form.price),
      stock: Number(form.stock),
    };

    try {
      if (editing !== null) {
        await apiRequest(`/products/${editing}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest("/products", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }

      setShow(false);
      setForm(empty);
      setEditing(null);
      setCurrentPage(1);

      adminNotify.success(
        editing !== null
          ? "Product updated successfully!"
          : "Product added successfully!"
      );

      dispatch(fetchProducts());
    } catch (err) {
      adminNotify.error(
        err.message || "Unable to save product. Please try again."
      );
    }
  };

  // REQUEST DELETE
  const requestDelete = (id) => {
    const product = products.find(
      (item) => String(item.id) === String(id)
    );

    if (!product) {
      adminNotify.error("Product not found. Please refresh the page.");
      return;
    }

    setProductToDelete(product);
  };

  // CONFIRM DELETE AND ARCHIVE PRODUCT
  const confirmDelete = async () => {
    const product = productToDelete;

    if (!product || busyId !== null) return;

    const id = product.id;

    setBusyId(id);

    const archivedProduct = {
      ...product,
      originalProductId: product.id,
      deletedAt: new Date().toISOString(),
    };

    delete archivedProduct.id;

    let archiveId = null;

    try {
      // STEP 1: Archive product
      const archived = await apiRequest("/deletedProducts", {
        method: "POST",
        body: JSON.stringify(archivedProduct),
      });

      archiveId = archived?.id;

      // STEP 2: Delete from active products
      await apiRequest(`/products/${id}`, {
        method: "DELETE",
      });

      // STEP 3: Refresh product list
      try {
        await dispatch(fetchProducts()).unwrap();
      } catch (refreshError) {
        console.error("Product refresh failed:", refreshError);
      }

      // STEP 4: Close confirmation modal
      setProductToDelete(null);

      // STEP 5: Success notification
      adminNotify.success(
        `"${product.name}" moved to Deleted Products successfully!`
      );
    } catch (error) {
      console.error("Product deletion error:", error);

      // STEP 6: Verify actual server state
      try {
        const [activeProducts, archivedProducts] = await Promise.all([
          apiRequest("/products"),
          apiRequest("/deletedProducts"),
        ]);

        const productIsActive = activeProducts.some(
          (item) => String(item.id) === String(id)
        );

        const archivedCopy = archivedProducts.find(
          (item) =>
            String(item.originalProductId) === String(id) &&
            item.deletedAt === archivedProduct.deletedAt
        );

        const productIsArchived = Boolean(archivedCopy);

        // Product successfully moved even if a request returned an error
        if (!productIsActive && productIsArchived) {
          setProductToDelete(null);

          try {
            await dispatch(fetchProducts()).unwrap();
          } catch (refreshError) {
            console.error("Refresh failed:", refreshError);
          }

          adminNotify.success(
            `"${product.name}" moved to Deleted Products successfully!`
          );

          return;
        }

        // Product is still active and archive copy exists
        if (productIsActive && productIsArchived) {
          try {
            await apiRequest(
              `/deletedProducts/${encodeURIComponent(archivedCopy.id)}`,
              { method: "DELETE" }
            );
          } catch (rollbackError) {
            console.error("Archive rollback failed:", rollbackError);

            adminNotify.error(
              "The product is still active, but its archived copy could not be removed. Please check both lists."
            );

            return;
          }
        }

        if (productIsActive) {
          adminNotify.error(
            "Could not move the product. It is still in your active products."
          );
        } else {
          adminNotify.error(
            "The product status could not be confirmed. Please refresh both product lists."
          );
        }
      } catch (verificationError) {
        console.error("Deletion verification failed:", verificationError);

        adminNotify.error(
          "Unable to verify the deletion. Please refresh Products and Deleted Products."
        );
      }

      try {
        await dispatch(fetchProducts()).unwrap();
      } catch (refreshError) {
        console.error("Product refresh failed:", refreshError);
      }
    } finally {
      setBusyId(null);
    }
  };

  // CHANGE PAGE
  const changePage = (page) => {
    if (page < 1 || page > totalPages) return;

    setCurrentPage(page);

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  return (
    <div>
      {/* HEADER */}
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-amber-400">CATALOGUE</p>

          <h1 className="mt-1 text-3xl font-bold">Products</h1>

          <p className="mt-2 text-sm text-stone-400">
            Add and maintain your store products.
          </p>
        </div>

        {section === "active" && (
          <button
            onClick={openNew}
            className="flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-3 font-semibold text-black"
          >
            <Plus size={18} />
            Add product
          </button>
        )}
      </div>

      {/* TABS */}
      <div className="mb-6 flex gap-2 border-b border-white/10">
        {[
          ["active", "Products"],
          ["deleted", "Deleted products"],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setSection(value)}
            aria-pressed={section === value}
            className={`border-b-2 px-4 py-3 text-sm font-medium transition ${
              section === value
                ? "border-amber-500 text-amber-400"
                : "border-transparent text-stone-400 hover:text-white"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {section === "deleted" ? (
        <DeletedProducts />
      ) : (
        <>
          {/* PRODUCT FILTERS */}
          <div className="mb-3 rounded-xl border border-white/10 bg-[#1b130e]">
            <div className="grid grid-cols-1 divide-y divide-white/10 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
              <div className="min-w-0 px-4 py-3">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <span className="text-xs font-medium uppercase tracking-wide text-stone-500">
                    Category
                  </span>

                  {categoryFilter !== "all" && (
                    <button
                      type="button"
                      onClick={() => {
                        setCategoryFilter("all");
                        setCategoryMenuOpen(false);
                        setCategorySearch("");
                      }}
                      className="text-xs font-medium text-amber-300 transition hover:text-amber-200"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setCategoryMenuOpen((open) => !open)}
                  aria-haspopup="listbox"
                  aria-expanded={categoryMenuOpen}
                  className="flex w-full items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2.5 text-left text-sm text-stone-200 transition hover:border-amber-400/40 hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                >
                  <span className="truncate">
                    {categoryFilter === "all"
                      ? "All categories"
                      : categoryFilter}
                  </span>

                  <ChevronDown
                    aria-hidden="true"
                    className={`h-4 w-4 shrink-0 text-stone-500 transition-transform ${
                      categoryMenuOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {categoryMenuOpen && (
                  <div className="mt-2 rounded-lg border border-white/10 bg-[#15100c] p-2">
                    <div className="relative">
                      <Search
                        aria-hidden="true"
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-500"
                      />

                      <input
                        value={categorySearch}
                        onChange={(event) => {
                          setCategorySearch(event.target.value);
                          setShowAllCategories(false);
                        }}
                        onKeyDown={(event) => {
                          if (event.key === "Escape") {
                            setCategoryMenuOpen(false);
                          }
                        }}
                        placeholder="Find a category..."
                        aria-label="Search categories"
                        className="w-full rounded-md border border-white/10 bg-black/20 py-2 pl-9 pr-3 text-sm text-stone-200 outline-none placeholder:text-stone-500 focus:border-amber-400/60"
                      />
                    </div>

                    <div
                      role="listbox"
                      aria-label="Product categories"
                      className="mt-2 max-h-44 space-y-1 overflow-y-auto"
                    >
                      <button
                        type="button"
                        role="option"
                        aria-selected={categoryFilter === "all"}
                        onClick={() => {
                          setCategoryFilter("all");
                          setCategoryMenuOpen(false);
                          setCategorySearch("");
                        }}
                        className={`w-full rounded-md px-3 py-2 text-left text-sm transition hover:bg-white/5 ${
                          categoryFilter === "all"
                            ? "bg-amber-400/10 text-amber-300"
                            : "text-stone-300"
                        }`}
                      >
                        All categories
                      </button>

                      {visibleCategories.map((category) => (
                        <button
                          key={category.id}
                          type="button"
                          role="option"
                          aria-selected={categoryFilter === category.name}
                          onClick={() => {
                            setCategoryFilter(category.name);
                            setCategoryMenuOpen(false);
                            setCategorySearch("");
                            setShowAllCategories(false);
                          }}
                          className={`w-full rounded-md px-3 py-2 text-left text-sm transition hover:bg-white/5 ${
                            categoryFilter === category.name
                              ? "bg-amber-400/10 text-amber-300"
                              : "text-stone-300"
                          }`}
                        >
                          {category.name}
                        </button>
                      ))}

                      {visibleCategories.length === 0 && (
                        <p className="px-3 py-2 text-sm text-stone-500">
                          No categories found.
                        </p>
                      )}
                    </div>

                    {matchingCategories.length > 5 && (
                      <button
                        type="button"
                        aria-expanded={showAllCategories}
                        onClick={() =>
                          setShowAllCategories((showAll) => !showAll)
                        }
                        className="mt-2 w-full border-t border-white/10 px-3 pt-2 text-left text-xs font-medium text-amber-300 transition hover:text-amber-200"
                      >
                        {showAllCategories
                          ? "Show fewer"
                          : `Show all ${matchingCategories.length} categories`}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* STOCK FILTER */}
              <div className="min-w-0 px-4 py-3">
                <span className="mb-2 block text-xs font-medium uppercase tracking-wide text-stone-500">
                  Stock
                </span>

                <div className="grid grid-cols-2 gap-2">
                  {[
                    { value: "all", label: "All stock" },
                    { value: "in-stock", label: "In stock" },
                    { value: "low-stock", label: "Low stock (1–5)" },
                    { value: "out-of-stock", label: "Out of stock" },
                  ].map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={stockFilter === option.value}
                      onClick={() => setStockFilter(option.value)}
                      className={`rounded-lg border px-3 py-2 text-left text-xs font-medium transition ${
                        stockFilter === option.value
                          ? "border-amber-400/60 bg-amber-400/10 text-amber-300"
                          : "border-white/10 bg-white/[0.03] text-stone-400 hover:border-white/20 hover:text-stone-200"
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* PRODUCT SEARCH */}
          <div className="relative mb-4">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-500"
            />

            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search products..."
              aria-label="Search products"
              className="w-full rounded-xl border border-white/10 bg-[#1b130e] py-3 pl-11 pr-4 text-sm text-stone-200 outline-none transition focus:border-amber-500 placeholder:text-stone-500"
            />
          </div>

          {/* PRODUCT TABLE */}
          <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#1b130e]">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="text-stone-400">
                <tr>
                  <th className="p-4">Product</th>
                  <th className="p-4">Category</th>
                  <th className="p-4">Price</th>
                  <th className="p-4">Stock</th>
                  <th className="p-4">Actions</th>
                </tr>
              </thead>

              <tbody>
                {visibleProducts.map((p) => (
                  <tr key={p.id} className="border-t border-white/5">
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={p.image || "/logo.png"}
                          alt={p.name}
                          className="h-11 w-14 rounded-lg bg-black object-cover"
                        />

                        <span className="max-w-xs">{p.name}</span>
                      </div>
                    </td>

                    <td className="p-4 text-stone-400">{p.category}</td>

                    <td className="p-4">
                      ₹{Number(p.price).toLocaleString("en-IN")}
                    </td>

                    <td className="p-4">{p.stock}</td>

                    <td className="p-4">
                      <div className="flex gap-2">
                        <button
                          onClick={() => openEdit(p)}
                          className="rounded-lg bg-white/10 p-2 hover:bg-white/20"
                          title="Edit"
                        >
                          <Pencil size={16} />
                        </button>

                        <button
                          onClick={() => requestDelete(p.id)}
                          disabled={busyId === p.id}
                          className="rounded-lg bg-red-500/10 p-2 text-red-300 hover:bg-red-500/20 disabled:opacity-50"
                          title="Move to deleted products"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {!filtered.length && (
              <p className="p-6 text-sm text-stone-500">
                No products found.
              </p>
            )}
          </div>

          {/* PAGINATION */}
          {totalPages > 1 && (
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
              <button
                onClick={() => changePage(currentPage - 1)}
                disabled={currentPage === 1}
                className="flex items-center gap-1 rounded-lg border border-white/10 px-3 py-2 text-sm text-stone-300 transition hover:bg-amber-500 hover:text-black disabled:cursor-not-allowed disabled:opacity-30"
              >
                <ChevronLeft size={17} />
                Previous
              </button>

              {Array.from(
                { length: totalPages },
                (_, index) => index + 1
              ).map((page) => (
                <button
                  key={page}
                  onClick={() => changePage(page)}
                  className={`h-10 min-w-10 rounded-lg px-3 text-sm font-semibold transition ${
                    currentPage === page
                      ? "bg-amber-500 text-black"
                      : "border border-white/10 text-stone-300 hover:bg-white/10"
                  }`}
                >
                  {page}
                </button>
              ))}

              <button
                onClick={() => changePage(currentPage + 1)}
                disabled={currentPage === totalPages}
                className="flex items-center gap-1 rounded-lg border border-white/10 px-3 py-2 text-sm text-stone-300 transition hover:bg-amber-500 hover:text-black disabled:cursor-not-allowed disabled:opacity-30"
              >
                Next
                <ChevronRight size={17} />
              </button>
            </div>
          )}

          {/* PRODUCT COUNT */}
          {filtered.length > 0 && (
            <p className="mt-4 text-center text-xs text-stone-500">
              Showing {startIndex + 1}–
              {Math.min(startIndex + PRODUCTS_PER_PAGE, filtered.length)}
              {" "}of {filtered.length} products
            </p>
          )}

          {/* ADD / EDIT MODAL */}
          {show && (
            <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4">
              <form
                onSubmit={save}
                className="my-8 w-full max-w-xl space-y-4 rounded-2xl border border-amber-900/40 bg-[#1b130e] p-6"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-bold">
                    {editing !== null ? "Edit product" : "Add product"}
                  </h2>

                  <button
                    type="button"
                    onClick={() => setShow(false)}
                  >
                    <X />
                  </button>
                </div>

                {[
                  ["name", "Product name"],
                  ["price", "Price"],
                  ["stock", "Stock quantity"],
                  ["image", "Image path or URL"],
                  ["description", "Description"],
                ].map(([key, label]) => (
                  <label
                    key={key}
                    className="block text-sm text-stone-300"
                  >
                    {label}

                    <input
                      required={key !== "description"}
                      type={
                        key === "price" || key === "stock"
                          ? "number"
                          : "text"
                      }
                      min={
                        key === "price" || key === "stock"
                          ? "0"
                          : undefined
                      }
                      value={form[key] || ""}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          [key]: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2.5 outline-none focus:border-amber-500"
                    />
                  </label>
                ))}

                <label className="block text-sm text-stone-300">
                  Category

                  <select
                    required
                    value={form.category || ""}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        category: e.target.value,
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-white/10 bg-[#100b08] px-3 py-2.5 outline-none focus:border-amber-500"
                  >
                    <option value="" disabled>
                      Select a category
                    </option>

                    {categories.map((category) => (
                      <option key={category.id} value={category.name}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={!!form.bestSeller}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        bestSeller: e.target.checked,
                      })
                    }
                  />
                  Best seller
                </label>

                <button
                  type="submit"
                  className="w-full rounded-xl bg-amber-500 py-3 font-bold text-black"
                >
                  Save product
                </button>
              </form>
            </div>
          )}

          {/* DELETE CONFIRMATION */}
          <ConfirmModal
            open={Boolean(productToDelete)}
            title="Delete Product?"
            message={
              <>
                Are you sure you want to move{" "}
                <span className="font-semibold text-amber-400">
                  &ldquo;{productToDelete?.name}&rdquo;
                </span>{" "}
                to Deleted Products? You can restore it later.
              </>
            }
            confirmLabel="Confirm Delete"
            loadingLabel="Deleting..."
            variant="danger"
            loading={busyId !== null}
            onCancel={() => {
              if (busyId === null) {
                setProductToDelete(null);
              }
            }}
            onConfirm={confirmDelete}
          />
        </>
      )}
    </div>
  );
}
