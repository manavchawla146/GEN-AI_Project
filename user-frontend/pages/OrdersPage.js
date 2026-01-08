const OrdersPage = {
  setup() {
    const { inject, onMounted, ref, computed } = Vue;
    const router = VueRouter.useRouter();

    const isLoggedIn = inject("isLoggedIn");
    const setIsLoggedIn = inject("setIsLoggedIn");

    // Cart panel
    const showCart = ref(false);
    const openCart = () => (showCart.value = true);
    const closeCart = () => (showCart.value = false);

    // Orders + state
    const orders = ref([]);
    const loading = ref(true);
    const error = ref("");
    const unauthorized = ref(false);

    // Tabs
    const activeTab = ref("current");

    // Modal
    const modalVisible = ref(false);
    const modalOrder = ref(null);

    // Cache for product images (product_id -> url)
    const productImages = ref({});

    // Token helper (same logic as before)
    const getToken = () => {
      try {
        if (window.Auth && typeof window.Auth.getToken === "function") {
          const t = window.Auth.getToken();
          if (t) return t;
        }
        const keys = ["access_token", "token", "jwt", "auth_token"];
        for (const k of keys) {
          const v = localStorage.getItem(k);
          if (v && v !== "null" && v !== "undefined") return v;
        }
        if (window.__ACCESS_TOKEN__) return window.__ACCESS_TOKEN__;
      } catch {}
      return null;
    };

    // fetch product details from /api/products/:id (best-effort)
    const fetchProductImage = async (productId) => {
      if (!productId) return;
      if (productImages.value[productId]) return;

      const placeholder = "/assets/placeholder.png";
      productImages.value[productId] = placeholder;
      try {
        const token = getToken();
        const url = `${window.STATIC_BASE || ""}/api/products/${productId}`;
        const res = await fetch(
          url,
          token ? { headers: { Authorization: `Bearer ${token}` } } : {}
        );
        if (!res.ok) {
          const altUrl = `${window.STATIC_BASE || ""}/api/product/${productId}`;
          const res2 = await fetch(
            altUrl,
            token ? { headers: { Authorization: `Bearer ${token}` } } : {}
          );
          if (res2.ok) {
            const data2 = await res2.json().catch(() => ({}));
            const candidate2 = extractImageFromProductPayload(data2);
            productImages.value[productId] = candidate2 || placeholder;
            return;
          }
          productImages.value[productId] = placeholder;
          return;
        }
        const data = await res.json().catch(() => ({}));
        const candidate = extractImageFromProductPayload(data);
        productImages.value[productId] = candidate || placeholder;
      } catch (e) {
        productImages.value[productId] = "/assets/placeholder.png";
      }
    };

    const extractImageFromProductPayload = (payload) => {
      if (!payload) return null;
      const p = payload.product ?? payload.data ?? payload;
      const candidates = [
        p && p.image,
        p && p.image_url,
        p && p.thumbnail,
        p && p.product_image,
        p && p.media && p.media[0] && p.media[0].url,
        p &&
          p.images &&
          Array.isArray(p.images) &&
          (p.images[0] && (p.images[0].url || p.images[0].src || p.images[0])),
        p && p.img,
        p && p.picture,
      ];
      for (const c of candidates) {
        if (c && typeof c === "string" && c.trim()) return c;
      }
      const fallbacks = ["image", "image_url", "thumbnail", "product_image", "img", "picture"];
      for (const f of fallbacks) {
        if (payload[f] && typeof payload[f] === "string") return payload[f];
      }
      return null;
    };

    const resolveImage = (item) => {
      const placeholder = "/assets/placeholder.png";
      if (!item) return placeholder;

      const itemCandidates = [
        item.image,
        item.image_url,
        item.thumbnail,
        item.product_image,
        item.img,
        item.picture,
        item.media && item.media[0] && item.media[0].url,
        item.product &&
          (item.product.image ||
            item.product.image_url ||
            (item.product.media &&
              item.product.media[0] &&
              item.product.media[0].url)),
      ];
      for (const c of itemCandidates) {
        if (c && typeof c === "string" && c.trim()) return c;
      }

      const pid =
        item.product_id ||
        (item.product && (item.product.id || item.product.product_id));
      if (pid) {
        if (productImages.value[pid]) return productImages.value[pid];
        fetchProductImage(pid);
      }

      return placeholder;
    };

    const clearAuth = (redirect = true) => {
      ["access_token", "token", "jwt", "auth_token"].forEach((k) =>
        localStorage.removeItem(k)
      );
      if (typeof setIsLoggedIn === "function") setIsLoggedIn(false);
      unauthorized.value = true;
      if (redirect) {
        localStorage.setItem("redirect_after_login", window.location.pathname);
        alert("Session expired or unauthorized. Please login again.");
        router.push("/login");
      }
    };

    const normalizeOrder = (o) => {
      const id = o.order_id ?? o.id;
      const created = o.created_at ?? o.order_date ?? o.created;
      const status = (o.order_status ?? o.status ?? "").toString();
      const total = Number(o.total ?? o.total_amount ?? o.amount ?? 0);
      const items = (o.items ?? o.order_items ?? []).map((it) => ({
        product_id: it.product_id ?? it.id,
        name: it.name ?? it.product_name ?? "Item",
        price: Number(it.price ?? it.price_at_purchase ?? 0),
        quantity: Number(it.quantity ?? 1),
        ...(it || {}),
      }));
      const shipments = (o.shipments ?? []).map((s) => ({
        shipment_id: s.shipment_id ?? s.id,
        carrier: s.carrier,
        tracking_number: s.tracking_number,
        status: s.status,
        shipped_at: s.shipped_at,
        delivered_at: s.delivered_at,
        notes: s.notes,
      }));
      const tracking =
        shipments.length > 0 && shipments[0].tracking_number
          ? shipments[0].tracking_number
          : "";
      return { id, created, status, total, items, shipments, tracking };
    };

    const normalizeDetailedOrder = (o) => {
      if (!o) return null;
      const id = o.order_id ?? o.id;
      const created = o.created_at ?? o.order_date ?? o.created;
      const status = (o.order_status ?? o.status ?? "").toString();
      const total = Number(o.total ?? o.total_price ?? o.total_amount ?? 0);
      const items = (o.items ?? []).map((it) => ({
        id: it.id,
        product_id: it.product_id,
        name: it.name,
        price: Number(it.price ?? it.price_at_purchase ?? 0),
        quantity: Number(it.quantity ?? 1),
        total_price: Number(
          it.total_price ?? (it.price * it.quantity) ?? 0
        ),
        ...(it || {}),
      }));
      const shipments = (o.shipments ?? []).map((s) => ({
        shipment_id: s.shipment_id ?? s.id,
        carrier: s.carrier,
        tracking_number: s.tracking_number,
        status: s.status,
        shipped_at: s.shipped_at,
        delivered_at: s.delivered_at,
        notes: s.notes,
      }));
      const payments = (o.payments ?? []).map((p) => ({
        payment_id: p.payment_id,
        method: p.method,
        amount: Number(p.amount ?? 0),
        status: p.status,
        transaction_id: p.transaction_id,
        payment_date: p.payment_date,
      }));
      return {
        id,
        created,
        status,
        total,
        items,
        shipments,
        payments,
        order_number: o.order_number,
        payment_status: o.payment_status,
        notes: o.notes,
      };
    };

    const loadOrders = async () => {
      loading.value = true;
      error.value = "";
      unauthorized.value = false;
      orders.value = [];
      const token = getToken();
      if (!token) return clearAuth(true);

      try {
        const res = await fetch(`${window.STATIC_BASE || ""}/api/orders`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) return clearAuth(true);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || "Failed to fetch orders");
        orders.value = (data.orders ?? []).map(normalizeOrder);

        const seen = new Set();
        for (const o of orders.value) {
          for (const it of o.items || []) {
            const pid = it.product_id;
            if (pid && !productImages.value[pid] && !seen.has(pid)) {
              seen.add(pid);
              fetchProductImage(pid);
            }
          }
        }
      } catch (e) {
        console.error("Order load failed:", e);
        error.value = e.message;
      } finally {
        loading.value = false;
      }
    };

    onMounted(loadOrders);

    const formatCurrency = (n) =>
      new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2,
      }).format(n || 0);

    const formatDate = (d) => (d ? new Date(d).toLocaleString() : "");

    const historyStatuses = [
      "delivered",
      "completed",
      "cancelled",
      "refunded",
      "returned",
      "closed",
    ];
    const cancelableStatuses = ["processing", "pending", "confirmed", "created"];
    const isHistoryStatus = (s) =>
      historyStatuses.includes((s || "").toLowerCase());
    const isCancelableStatus = (s) =>
      cancelableStatuses.includes((s || "").toLowerCase());

    const loadOrderDetails = async (orderId) => {
      const token = getToken();
      if (!token) return clearAuth(true);
      try {
        const res = await fetch(
          `${window.STATIC_BASE || ""}/api/orders/${orderId}`,
          {
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        if (res.status === 401) return clearAuth(true);
        const data = await res.json().catch(() => ({}));
        if (!res.ok)
          throw new Error(data.message || "Failed to load order details");
        return data.order;
      } catch (e) {
        throw e;
      }
    };

    const goToOrderDetail = async (order) => {
      modalVisible.value = true;
      modalOrder.value = null;
      try {
        const orderId = order.id ?? order.order_id;
        const detailed = await loadOrderDetails(orderId);
        modalOrder.value = normalizeDetailedOrder(detailed);

        if (modalOrder.value && modalOrder.value.items) {
          for (const it of modalOrder.value.items) {
            const pid = it.product_id;
            if (pid && !productImages.value[pid]) fetchProductImage(pid);
          }
        }
      } catch (e) {
        alert(e.message || "Failed to load order details");
        modalVisible.value = false;
      }
    };
    const closeModal = () => {
      modalVisible.value = false;
      modalOrder.value = null;
    };

    const cancelOrder = async (order) => {
      if (!confirm(`Cancel order #${order.id}?`)) return;
      const token = getToken();
      try {
        const res = await fetch(
          `${window.STATIC_BASE}/api/orders/${order.id}/cancel`,
          {
            method: "PATCH",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ reason: "User cancelled" }),
          }
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || "Failed to cancel");
        alert("Order cancelled");
        await loadOrders();
        closeModal();
      } catch (e) {
        alert(e.message || "Cancel failed");
      }
    };

    const reorder = async (order) => {
      const token = getToken();
      try {
        const res = await fetch(`${window.STATIC_BASE}/api/cart/bulk`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            items: order.items.map((i) => ({
              product_id: i.product_id,
              quantity: i.quantity,
            })),
          }),
        });
        if (!res.ok) throw new Error("Failed to add items");
        alert("Items added to cart!");
        showCart.value = true;
      } catch (e) {
        alert(e.message);
      }
    };

    const handleReorder = (orderId) => {
      const o = orders.value.find((x) => x.id === orderId);
      if (o) reorder(o);
    };
    const handleCancel = (orderId) => {
      const o = orders.value.find((x) => x.id === orderId);
      if (o) cancelOrder(o);
    };

    return {
      isLoggedIn,
      setIsLoggedIn,
      showCart,
      openCart,
      closeCart,
      orders,
      loading,
      error,
      unauthorized,
      activeTab,
      // ⬇️ PATCHED: pending orders moved to history
      currentOrders: computed(() =>
        orders.value.filter((o) => {
          const s = (o.status || "").toLowerCase();
          // current = non-history AND not pending
          return !isHistoryStatus(s) && s !== "pending";
        })
      ),
      historyOrders: computed(() =>
        orders.value.filter((o) => {
          const s = (o.status || "").toLowerCase();
          // history = history statuses OR pending
          return isHistoryStatus(s) || s === "pending";
        })
      ),
      formatCurrency,
      formatDate,
      handleReorder,
      handleCancel,
      goToOrderDetail,
      closeModal,
      modalVisible,
      modalOrder,
      isHistoryStatus,
      isCancelableStatus,
      loadOrders,
      resolveImage,
      productImages,
    };
  },

  template: `
    <div class="min-h-screen flex flex-col bg-gray-50">
      <Header :isLoggedIn="isLoggedIn" @setIsLoggedIn="setIsLoggedIn" @cartClick="openCart" />
      <CartPanel :isOpen="showCart" :onClose="closeCart" @close="closeCart" />

      <main class="container mx-auto px-4 py-10 flex-1">
        <div class="flex items-center justify-between mb-6">
          <div>
            <h1 class="text-3xl font-extrabold tracking-tight">My Orders</h1>
            <p class="text-sm text-gray-500 mt-1">Manage your recent purchases, track shipments, and reorder favourites.</p>
          </div>
          <div class="flex items-center space-x-3">
            <button @click="loadOrders" class="inline-flex items-center gap-2 px-4 py-2 border rounded-md text-sm hover:shadow h-9">
              <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M21 12a9 9 0 1 1-3.07-6.43" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
              Refresh
            </button>
            <div class="text-sm text-gray-600">Showing <strong>{{ orders.length }}</strong> orders</div>
          </div>
        </div>

        <!-- Tabs -->
        <div class="bg-white rounded-lg shadow p-4 mb-6 flex items-center justify-between">
          <div class="flex items-center gap-2">
            <button @click="activeTab='current'"
                    :class="{'bg-[var(--primary-color)] text-white': activeTab==='current', 'bg-gray-100 text-gray-700': activeTab!=='current'}"
                    class="px-4 py-2 rounded-full text-sm font-semibold transition h-9">
              Current
            </button>
            <button @click="activeTab='history'"
                    :class="{'bg-[var(--primary-color)] text-white': activeTab==='history', 'bg-gray-100 text-gray-700': activeTab!=='history'}"
                    class="px-4 py-2 rounded-full text-sm font-semibold transition h-9">
              History
            </button>
          </div>
          <div class="text-sm text-gray-500">Tip: click an order to view details</div>
        </div>

        <!-- Loading / Error -->
        <div v-if="loading" class="space-y-3">
          <div class="animate-pulse bg-white rounded-lg shadow p-6">
            <div class="h-4 bg-gray-200 rounded w-1/3 mb-4"></div>
            <div class="h-3 bg-gray-200 rounded w-1/4 mb-2"></div>
            <div class="h-3 bg-gray-200 rounded w-full"></div>
          </div>
          <div class="text-center text-gray-500">Loading orders…</div>
        </div>

        <div v-else-if="error" class="bg-white p-6 rounded-lg shadow text-red-600">
          {{ error }}
        </div>

        <!-- Current Orders -->
        <section v-show="activeTab==='current'">
          <div v-if="currentOrders.length===0" class="bg-white rounded-lg p-10 text-center">
            <svg class="mx-auto mb-4" width="96" height="96" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M3 3h18v5H3z"/><path d="M21 8v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8" stroke-width="1.2"/></svg>
            <h3 class="text-lg font-semibold">No active orders</h3>
            <p class="text-sm text-gray-500 mt-2">Your recent orders will appear here. Start shopping to place your first order!</p>
          </div>

          <div class="grid gap-4">
            <div v-for="order in currentOrders" :key="order.id" class="bg-white p-5 rounded-xl shadow hover:shadow-lg transition flex flex-col md:flex-row items-start md:items-center justify-between">
              <div class="flex items-start space-x-4">
                <div class="w-14 h-14 rounded-lg bg-gray-100 overflow-hidden flex items-center justify-center">
                  <!-- show first item's image if available else fallback to id avatar -->
                  <template v-if="order.items && order.items[0]">
                    <img :src="resolveImage(order.items[0])" alt="product" class="w-full h-full object-cover" onerror="this.onerror=null;this.src='/assets/placeholder.png';" />
                  </template>
                  <template v-else>
                    <div class="text-gray-400 text-sm font-medium">#{{ String(order.id).slice(-4) }}</div>
                  </template>
                </div>
                <div>
                  <h3 class="text-lg font-semibold leading-6">Order <span class="text-gray-600">#{{ order.id }}</span></h3>
                  <p class="text-xs text-gray-500 mt-1">{{ formatDate(order.created) }}</p>
                  <p v-if="order.tracking" class="text-xs text-gray-600 mt-2">Tracking: <span class="font-medium">{{ order.tracking }}</span></p>
                </div>
              </div>

              <div class="mt-4 md:mt-0 flex flex-col items-end">
                <div class="flex items-center gap-3">
                  <!-- status badge -->
                  <span
                    class="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium"
                    :class="{
                      'bg-yellow-100 text-yellow-800': order.status && ['pending','processing','confirmed'].includes(order.status.toLowerCase()),
                      'bg-green-100 text-green-800': order.status && ['delivered','completed'].includes(order.status.toLowerCase()),
                      'bg-red-100 text-red-800': order.status && ['cancelled','refunded','returned'].includes(order.status.toLowerCase()),
                      'bg-gray-100 text-gray-800': !order.status
                    }"
                  >
                    {{ order.status || 'unknown' }}
                  </span>

                  <div class="text-right">
                    <div class="text-sm text-gray-500">Total</div>
                    <div class="text-xl font-bold text-[var(--primary-color)]">{{ formatCurrency(order.total) }}</div>
                  </div>
                </div>

                <div class="mt-4 w-full md:w-auto flex items-center gap-2">
                  <button @click="goToOrderDetail(order)" class="px-4 py-2 h-9 min-w-[84px] flex items-center justify-center border rounded-md text-sm">View</button>
                  <button v-if="isCancelableStatus(order.status)" @click="handleCancel(order.id)" class="px-4 py-2 h-9 min-w-[84px] flex items-center justify-center bg-red-600 text-white rounded-md text-sm">Cancel</button>
                </div>
              </div>

              <!-- Items summary (mobile collapsed) -->
              <div class="mt-4 border-t pt-3 md:pt-0 md:border-0 md:mt-0 md:ml-6 w-full">
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-gray-700">
                  <div v-for="it in order.items" :key="it.product_id" class="flex justify-between items-center">
                    <div class="flex items-center gap-2">
                      <img :src="resolveImage(it)" alt="thumb" class="w-6 h-6 rounded object-cover" onerror="this.onerror=null;this.src='/assets/placeholder.png';" />
                      <span class="truncate">{{ it.name }} ×{{ it.quantity }}</span>
                    </div>
                    <span class="font-medium">{{ formatCurrency(it.price * it.quantity) }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- History: Card-style (matches Current) -->
        <section v-show="activeTab==='history'">
          <div v-if="historyOrders.length===0" class="bg-white rounded-lg p-10 text-center">
            <h3 class="text-lg font-semibold">No past orders yet</h3>
            <p class="text-sm text-gray-500 mt-2">Your completed and archived orders will show up here.</p>
          </div>

          <div class="grid gap-4">
            <div v-for="order in historyOrders" :key="order.id" class="bg-white p-5 rounded-xl shadow-sm hover:shadow-md transition flex flex-col md:flex-row items-start md:items-center justify-between">
              <div class="flex items-start space-x-4">
                <div class="w-14 h-14 rounded-lg bg-gray-100 overflow-hidden flex items-center justify-center">
                  <template v-if="order.items && order.items[0]">
                    <img :src="resolveImage(order.items[0])" alt="product" class="w-full h-full object-cover" onerror="this.onerror=null;this.src='/assets/placeholder.png';" />
                  </template>
                  <template v-else>
                    <div class="text-gray-400 text-sm font-medium">#{{ String(order.id).slice(-4) }}</div>
                  </template>
                </div>
                <div>
                  <h3 class="text-lg font-semibold leading-6">Order <span class="text-gray-600">#{{ order.id }}</span></h3>
                  <p class="text-xs text-gray-500 mt-1">{{ formatDate(order.created) }}</p>
                  <p v-if="order.tracking" class="text-xs text-gray-600 mt-2">Tracking: <span class="font-medium">{{ order.tracking }}</span></p>
                </div>
              </div>

              <div class="mt-4 md:mt-0 flex flex-col items-end">
                <div class="flex items-center gap-3">
                  <span
                    class="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium"
                    :class="{
                      'bg-green-100 text-green-800': order.status && ['delivered','completed'].includes(order.status.toLowerCase()),
                      'bg-gray-100 text-gray-800': order.status && !['delivered','completed'].includes(order.status.toLowerCase())
                    }"
                  >
                    {{ order.status || 'unknown' }}
                  </span>

                  <div class="text-right">
                    <div class="text-sm text-gray-500">Total</div>
                    <div class="text-xl font-bold text-[var(--primary-color)]">{{ formatCurrency(order.total) }}</div>
                  </div>
                </div>

                <div class="mt-4 w-full md:w-auto flex items-center gap-2">
                  <button @click="goToOrderDetail(order)" class="px-4 py-2 h-9 min-w-[84px] flex items-center justify-center border rounded-md text-sm">Details</button>
                  <button @click="handleReorder(order.id)" class="px-4 py-2 h-9 min-w-[84px] flex items-center justify-center bg-[var(--primary-color)] text-white rounded-md text-sm">Reorder</button>
                </div>
              </div>

              <!-- Items preview -->
              <div class="mt-4 border-t pt-3 md:pt-0 md:border-0 md:mt-0 md:ml-6 w-full">
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-gray-700">
                  <div v-for="it in order.items" :key="it.product_id" class="flex justify-between items-center">
                    <div class="flex items-center gap-2">
                      <img :src="resolveImage(it)" alt="thumb" class="w-6 h-6 rounded object-cover" onerror="this.onerror=null;this.src='/assets/placeholder.png';" />
                      <span class="truncate">{{ it.name }} ×{{ it.quantity }}</span>
                    </div>
                    <span class="font-medium">{{ formatCurrency(it.price * it.quantity) }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />

      <!-- Modal -->
      <div v-if="modalVisible" class="fixed inset-0 z-50 flex items-center justify-center">
        <div class="absolute inset-0 bg-black/40" @click="closeModal"></div>

        <div class="relative bg-white rounded-xl shadow-2xl w-full max-w-4xl mx-4 overflow-hidden">
          <div class="flex items-center justify-between px-6 py-4 border-b">
            <div>
              <h3 class="text-lg font-semibold">Order #{{ modalOrder?.order_number ?? modalOrder?.id }}</h3>
              <p class="text-xs text-gray-500 mt-1">Placed: {{ formatDate(modalOrder?.created) }}</p>
            </div>
            <button @click="closeModal" class="text-gray-500 hover:text-gray-900 text-lg">✕</button>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-3 gap-6 p-6 max-h-[70vh] overflow-y-auto">
            <!-- Left: Items -->
            <div class="md:col-span-2 space-y-4">
              <div>
                <h4 class="font-semibold">Items</h4>
                <div class="mt-3 border rounded-lg divide-y">
                  <div v-for="it in modalOrder?.items" :key="it.product_id" class="flex items-center justify-between p-3">
                    <div class="flex items-center gap-3">
                      <!-- real image: resolves item or product via API -->
                      <img
                        :src="resolveImage(it)"
                        alt="product"
                        class="w-12 h-12 bg-gray-100 rounded object-cover flex-shrink-0"
                        onerror="this.onerror=null;this.src='/assets/placeholder.png';"
                      />
                      <div>
                        <div class="font-medium">{{ it.name }}</div>
                        <div class="text-xs text-gray-500">Qty: {{ it.quantity }} • Price: {{ formatCurrency(it.price) }}</div>
                      </div>
                    </div>
                    <div class="font-medium">{{ formatCurrency((it.price||0) * (it.quantity||1)) }}</div>
                  </div>
                </div>
              </div>

              <div v-if="modalOrder?.shipments && modalOrder.shipments.length">
                <h4 class="font-semibold mt-4">Shipments</h4>
                <div class="mt-2 space-y-2">
                  <div v-for="s in modalOrder.shipments" :key="s.shipment_id" class="border rounded p-3">
                    <div class="flex justify-between items-start">
                      <div>
                        <div class="text-sm font-medium">{{ s.carrier || 'Carrier' }} <span class="text-xs text-gray-500">• {{ s.status || '—' }}</span></div>
                        <div class="text-xs text-gray-600 mt-1">Tracking: <strong>{{ s.tracking_number || '—' }}</strong></div>
                        <div v-if="s.notes" class="text-xs text-gray-700 mt-2">Notes: {{ s.notes }}</div>
                      </div>
                      <div class="text-xs text-gray-500 text-right">
                        <div>Shipped: {{ formatDate(s.shipped_at) }}</div>
                        <div>Delivered: {{ formatDate(s.delivered_at) }}</div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div v-if="modalOrder?.notes" class="mt-4">
                <h4 class="font-semibold">Notes</h4>
                <div class="mt-2 text-sm text-gray-700 p-3 bg-gray-50 rounded">{{ modalOrder.notes }}</div>
              </div>
            </div>

            <!-- Right: Payments & summary -->
            <aside class="space-y-4">
              <div class="border rounded-lg p-4 bg-gray-50">
                <div class="flex justify-between text-sm text-gray-600">
                  <div>Subtotal</div>
                  <div>{{ formatCurrency(modalOrder?.total) }}</div>
                </div>
                <div class="mt-2 text-sm">
                  <div v-if="modalOrder?.payments && modalOrder.payments.length">
                    <div class="font-medium mb-1">Payments</div>
                    <div v-for="p in modalOrder.payments" :key="p.payment_id" class="text-xs text-gray-700">
                      {{ p.method }} — {{ formatCurrency(p.amount) }} — <span class="font-medium">{{ p.status }}</span>
                    </div>
                  </div>
                </div>
                <div class="mt-4 text-right">
                  <div class="text-sm text-gray-500">Total</div>
                  <div class="text-2xl font-bold text-[var(--primary-color)]">{{ formatCurrency(modalOrder?.total) }}</div>
                </div>
              </div>

              <div class="flex flex-col gap-2">
                <button v-if="isCancelableStatus(modalOrder?.status)" @click="handleCancel(modalOrder?.id)" class="w-full px-4 py-2 h-9 min-w-[84px] bg-red-600 text-white rounded-md">Cancel Order</button>
                <button v-if="isHistoryStatus(modalOrder?.status)" @click="handleReorder(modalOrder?.id)" class="w-full px-4 py-2 h-9 min-w-[84px] bg-[var(--primary-color)] text-white rounded-md">Reorder</button>
                <button @click="closeModal" class="w-full px-4 py-2 h-9 min-w-[84px] border rounded-md">Close</button>
              </div>
            </aside>
          </div>
        </div>
      </div>
    </div>
  `
};

window.OrdersPage = OrdersPage;
