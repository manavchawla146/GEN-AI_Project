const CartPanel = {
  props: ['isOpen', 'onClose'],
  emits: ['close'],

  setup(props, { emit }) {
    const { ref, computed, onMounted, watch } = Vue;
    const router = VueRouter.useRouter();

    const items = ref([]);
    const loading = ref(false);
    const error = ref("");

    const FREE_DELIVERY_MIN = 499;
    const shippingFee = ref(49);
    const exemptedPincodes = ref(new Set());

    const userPincode = ref("");

    const getToken = () =>
      localStorage.getItem("access_token") || localStorage.getItem("token");

    const isAuthenticated = () => {
      const t = getToken();
      return !!(t && t !== "null" && t !== "undefined") || !!window.__IS_USER_LOGGED_IN__;
    };

    const normalizeToken = () => {
      const a = localStorage.getItem("access_token");
      const t = localStorage.getItem("token");
      if (!a && t) localStorage.setItem("access_token", t);
    };

    const safeClose = () => {
      if (typeof props.onClose === "function") props.onClose();
      emit("close");
    };

    const fmt = (n) => {
      try {
        return Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
      } catch {
        return (Math.round((n || 0) * 100) / 100).toFixed(2);
      }
    };

    const loadSettings = async () => {
      try {
        const tries = [
          `${window.STATIC_BASE || ""}/api/settings`,
          `/api/settings`,
          `${window.STATIC_BASE || ""}/settings`,
          `/settings`
        ];
        let data = null;
        for (const url of tries) {
          try {
            const res = await fetch(url, { cache: "no-cache" });
            if (!res || !res.ok) continue;
            data = await res.json().catch(() => null);
            if (data) break;
          } catch (e) {
          }
        }
        if (!data) return;

        const dc_raw = data.delivery_charges ?? data.delivery_charge ?? data.shipping ?? null;
        let dc = null;
        if (dc_raw == null) {
          dc = null;
        } else if (typeof dc_raw === "string") {
          try { dc = JSON.parse(dc_raw); } catch (e) { dc = isNaN(Number(dc_raw)) ? null : Number(dc_raw); }
        } else {
          dc = dc_raw;
        }

        let candidate = null;
        if (dc != null) {
          if (typeof dc === "object") {
            if (dc.normal != null && !isNaN(Number(dc.normal))) candidate = Number(dc.normal);
            else if (dc.shipping_fee != null && !isNaN(Number(dc.shipping_fee))) candidate = Number(dc.shipping_fee);
            else {
              for (const k in dc) {
                const v = dc[k];
                if (v != null && !isNaN(Number(v))) { candidate = Number(v); break; }
              }
            }
          } else if (!isNaN(Number(dc))) candidate = Number(dc);
        }
        if (candidate != null) shippingFee.value = candidate;

        const ex_raw = data.exempted_pincodes ?? data.exempt_pincodes ?? data.exempted_areas ?? null;
        if (ex_raw) {
          let arr = null;
          if (typeof ex_raw === "string") {
            try { arr = JSON.parse(ex_raw); } catch(e){ arr = [ex_raw]; }
          } else if (Array.isArray(ex_raw)) {
            arr = ex_raw;
          }
          if (Array.isArray(arr)) {
            exemptedPincodes.value = new Set(arr.map(x => String(x || "").trim()));
          }
        }
      } catch (e) {
        console.warn("CartPanel: failed to load settings, using fallback shipping fee", e);
      }
    };

    const loadUserProfile = async () => {
      try {
        normalizeToken();
        const token = getToken();
        if (!token) return;

        const res = await fetch(`${window.STATIC_BASE || ""}/api/user/profile`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (!res || !res.ok) return;
        const data = await res.json().catch(() => null);
        if (!data) return;
        const pin = data.pincode ?? data.zip ?? data.postal_code ?? data.postal ?? data.postalCode ?? data.address_pincode ?? null;
        if (pin) userPincode.value = String(pin).trim();
      } catch (e) {
      }
    };

    const loadCart = async () => {
      error.value = "";
      items.value = [];

      normalizeToken();
      const token = getToken();
      if (!token) return; 

      loading.value = true;
      try {
        await fetch(`${window.STATIC_BASE}/api/cart/reconcile`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` }
        }).catch(()=>{});

        const res = await fetch(`${window.STATIC_BASE}/api/cart`, {
          headers: { Authorization: `Bearer ${token}` }
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || "Failed to load cart");

        const raw =
          Array.isArray(data) ? data :
          data.items || data.cart || data.cart_items || [];

        items.value = raw.map(i => {
          const price = i.price ?? i.current_price ?? i.product?.current_price ?? 0;
          const qty = i.quantity ?? i.qty ?? i.cart_quantity ?? 1;

          const stockCandidate = i.stock ?? (i.product && (i.product.stock ?? i.product?.stock)) ?? null;
          const stock = stockCandidate == null ? Number.POSITIVE_INFINITY : Math.max(0, Number(stockCandidate));

          return {
            cartId: i.cartId ?? i.cart_id ?? i.id,
            productId: i.productId ?? i.product_id ?? (i.product && (i.product.product_id ?? i.product.id)),
            name: i.name ?? i.product_name ?? (i.product && i.product.name) ?? "Product",
            image: i.image ?? i.main_image_url ?? (i.product && i.product.main_image_url) ?? "/assets/no-image.png",
            price: Number(price),
            quantity: Number(qty),
            subtotal: Number(price) * Number(qty),
            stock
          };
        });

      } catch (e) {
        error.value = e.message || "Could not load cart";
      } finally {
        loading.value = false;
      }
    };

    watch(() => props.isOpen, (open) => {
      if (open) {
        loadSettings().catch(()=>{});
        loadUserProfile().catch(()=>{});
        loadCart().catch(()=>{});
      }
    });
    onMounted(() => {
      if (props.isOpen) {
        loadSettings().catch(()=>{});
        loadUserProfile().catch(()=>{});
        loadCart().catch(()=>{});
      }
    });

    const ensureLogin = () => {
      normalizeToken();
      if (isAuthenticated()) return true;
      localStorage.setItem("redirect_after_login", "/checkout");
      alert("Please login first!");
      router.push("/login");
      return false;
    };

    const updateQuantity = async (cartId, newQty) => {
      if (!ensureLogin()) return;
      newQty = Math.max(1, parseInt(newQty || 1, 10));

      const item = items.value.find(x => x.cartId === cartId);
      if (item) {
        const stock = item.stock == null ? Number.POSITIVE_INFINITY : Number(item.stock);
        if (newQty > stock) {
          newQty = stock;
          alert(`Only ${stock} available for "${item.name}". Quantity adjusted to ${stock}.`);
        }
      }

      try {
        const res = await fetch(`${window.STATIC_BASE}/api/cart/${cartId}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${getToken()}`
          },
          body: JSON.stringify({ quantity: newQty })
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || "Failed to update quantity");

        const serverQty = data.quantity ?? data.qty ?? data.updated_quantity ?? null;
        const finalQty = serverQty != null ? Number(serverQty) : newQty;

        items.value = items.value.map(x =>
          x.cartId === cartId ? { ...x, quantity: finalQty, subtotal: x.price * finalQty } : x
        );

      } catch (e) {
        alert(e.message || "Could not update quantity");
      }
    };

    const changeQty = (cartId, delta) => {
      const it = items.value.find(x => x.cartId === cartId);
      if (!it) return;
      const proposed = Math.max(1, it.quantity + delta);

      const stock = it.stock == null ? Number.POSITIVE_INFINITY : Number(it.stock);
      if (proposed > stock) {
        alert(`Only ${stock} available for "${it.name}".`);
        updateQuantity(cartId, stock);
        return;
      }
      updateQuantity(cartId, proposed);
    };

    const setQtyDirect = (cartId, value) => {
      const v = Math.max(1, parseInt(value || 1, 10));
      updateQuantity(cartId, v);
    };

    const removeItem = async (cartId) => {
      if (!ensureLogin()) return;

      if (!confirm("Remove this item from cart?")) return;
      try {
        const res = await fetch(`${window.STATIC_BASE}/api/cart/${cartId}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${getToken()}` }
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || "Failed to remove item");

        items.value = items.value.filter(i => i.cartId !== cartId);

      } catch (e) {
        alert(e.message || "Could not remove item");
      }
    };

    const goToCheckout = () => {
      normalizeToken();
      if (isAuthenticated()) {
        safeClose();
        router.push("/checkout");
      } else {
        localStorage.setItem("redirect_after_login", "/checkout");
        alert("Please login first");
        router.push("/login");
      }
    };

    const mrp = computed(() => items.value.reduce((sum, i) => sum + (Number(i.subtotal) || 0), 0));

    const shipping = computed(() => {
      try {
        const zip = (userPincode.value || "").toString().trim();
        if (zip && exemptedPincodes.value && typeof exemptedPincodes.value.has === "function" && exemptedPincodes.value.has(zip)) {
          return 0;
        }
      } catch (e) {}

      const fee = Number(shippingFee.value || 0);
      return mrp.value >= FREE_DELIVERY_MIN ? 0 : (isNaN(fee) ? 49 : fee);
    });

    const qualifiesFreeDelivery = computed(() => {
      try {
        if (Number(shipping.value) === 0) return true;
      } catch (e) {}
      return mrp.value >= FREE_DELIVERY_MIN;
    });

    const total = computed(() => mrp.value + shipping.value);

    const itemCount = computed(() => items.value.reduce((s, i) => s + (i.quantity || 0), 0));

    return {
      items, loading, error,
      changeQty, removeItem, updateQuantity, setQtyDirect,
      mrp, shipping, total, itemCount, qualifiesFreeDelivery,
      resolveImage: window.resolveImage,
      safeClose, goToCheckout, fmt, FREE_DELIVERY_MIN, shippingFee, userPincode, exemptedPincodes
    };
  },

  template: `
    <div v-if="isOpen" class="fixed inset-0 z-50">
      <div class="absolute inset-0 bg-black bg-opacity-40 backdrop-blur-sm" @click="safeClose"></div>

      <div class="absolute right-0 top-0 h-full w-full md:w-[440px] bg-white shadow-2xl overflow-y-auto">
        <div class="p-6 border-b">
          <div class="flex items-start justify-between gap-4">
            <div>
              <h2 class="text-2xl font-semibold text-gray-900">Your Cart</h2>
              <p class="text-sm text-gray-500 mt-1">{{ itemCount }} item(s)</p>
            </div>
            <div class="flex items-center gap-2">
              <button @click="safeClose" class="p-2 rounded-full hover:bg-gray-100">
                <svg class="w-5 h-5 text-gray-700" viewBox="0 0 24 24" fill="none">
                  <path d="M6 18L18 6M6 6l12 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                </svg>
              </button>
            </div>
          </div>
        </div>

        <div class="p-6">
          <div v-if="loading" class="py-12 text-center">
            <div class="inline-flex items-center space-x-3">
              <svg class="animate-spin w-6 h-6 text-gray-600" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" class="opacity-25"></circle>
                <path d="M4 12a8 8 0 018-8" stroke="currentColor" stroke-width="4" stroke-linecap="round" class="opacity-75"></path>
              </svg>
              <span class="text-gray-600">Loading cart…</span>
            </div>
          </div>

          <div v-else-if="error" class="text-center py-12 text-red-500">
            {{ error }}
          </div>

          <div v-else-if="items.length === 0" class="text-center py-20 text-gray-500">
            <svg class="mx-auto mb-4 w-12 h-12 text-gray-300" viewBox="0 0 24 24" fill="none">
              <path d="M3 3h18v2H3zM6 7h12l-1.5 9H7.5L6 7z" fill="currentColor" />
            </svg>
            <div class="font-medium">Your cart is empty</div>
            <div class="mt-2 text-sm text-gray-400">Add products to get started</div>
          </div>

          <div v-else class="space-y-4">
            <!-- items -->
            <div v-for="item in items" :key="item.cartId" class="flex gap-4 p-4 rounded-lg border hover:shadow-sm transition">
              <img :src="resolveImage(item.image)" :alt="item.name" class="w-20 h-20 object-cover rounded-lg bg-gray-100 flex-shrink-0"/>

              <div class="flex-1 min-w-0">
                <div class="flex justify-between items-start gap-2">
                  <div class="min-w-0">
                    <div class="font-medium text-gray-900 truncate">{{ item.name }}</div>
                    <div class="text-xs text-gray-500 mt-1">₹{{ fmt(item.price) }} • <span class="font-semibold text-gray-700">₹{{ fmt(item.subtotal) }}</span></div>
                  </div>

                  <div class="flex items-start gap-2">
                    <button @click="removeItem(item.cartId)" class="text-red-500 hover:text-red-600 p-1 rounded" title="Remove">
                      <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none">
                        <path d="M6 7h12M10 11v6M14 11v6M9 7l1-3h4l1 3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
                      </svg>
                    </button>
                  </div>
                </div>

                <div class="mt-3 flex items-center justify-between gap-4">
                  <!-- quantity control -->
                  <div class="flex items-center gap-2">
                    <button @click="changeQty(item.cartId, -1)" class="w-8 h-8 flex items-center justify-center rounded border hover:bg-gray-50">-</button>
                    <input
                      type="number"
                      class="w-14 text-center border rounded px-2 py-1"
                      :value="item.quantity"
                      @change="e => setQtyDirect(item.cartId, e.target.value)"
                      min="1"
                      :max="item.stock === Infinity ? null : item.stock"
                    />
                    <button @click="changeQty(item.cartId, 1)" class="w-8 h-8 flex items-center justify-center rounded border hover:bg-gray-50">+</button>
                  </div>

                  <!-- stock badge -->
                  <div>
                    <span v-if="item.stock === Infinity" class="text-xs text-gray-500">Stock: ∞</span>
                    <span v-else-if="item.stock === 0" class="text-xs text-red-600 font-medium">Out of stock</span>
                    <span v-else-if="item.stock < 10" class="text-xs text-orange-600 font-medium">Only {{ item.stock }} left</span>
                    <span v-else-if="item.stock < 20" class="text-xs text-yellow-600 font-medium">Limited stock</span>
                    <span v-else class="text-xs text-green-600 font-medium">In stock</span>
                  </div>
                </div>
              </div>
            </div>

            <!-- summary -->
            <div class="p-4 rounded-lg border bg-gray-50">
              <div class="flex items-center justify-between mb-3">
                <div class="text-sm text-gray-600">MRP</div>
                <div class="text-sm font-medium">₹{{ fmt(mrp) }}</div>
              </div>

              <div class="flex items-center justify-between mb-3">
                <div class="text-sm text-gray-600">Delivery</div>
                <div class="text-sm font-medium">
                  <span v-if="shipping === 0" class="text-green-600">FREE</span>
                  <span v-else>₹{{ fmt(shipping) }}</span>
                </div>
              </div>

              <div class="border-t pt-3 mt-3 flex items-center justify-between">
                <div>
                  <div class="text-sm text-gray-500">Total</div>
                  <div class="text-lg font-semibold text-gray-900">₹{{ fmt(total) }}</div>
                </div>
                <div class="text-right text-xs text-gray-500">
                  <div v-if="shipping === 0" class="mb-1">
                    <span v-if="mrp >= FREE_DELIVERY_MIN" class="text-green-600">You have free delivery (cart ≥ ₹{{ FREE_DELIVERY_MIN }})</span>
                    <span v-else-if="userPincode && exemptedPincodes && typeof exemptedPincodes.has === 'function' && exemptedPincodes.has(userPincode)" class="text-green-600">
                      Delivery waived for pincode {{ userPincode }}
                    </span>
                    <span v-else class="text-green-600">Delivery free</span>
                  </div>

                  <div v-else-if="!qualifiesFreeDelivery" class="mb-1">
                    Add ₹{{ fmt(Math.max(0, FREE_DELIVERY_MIN - mrp)) }} more for free delivery
                  </div>

                  <div v-else class="text-green-600">You have free delivery</div>
                </div>
              </div>
            </div>

            <div class="flex flex-col gap-3">
              <button
                @click="goToCheckout"
                class="w-full inline-flex items-center justify-center gap-2 py-3 rounded-lg text-white font-semibold"
                :class="{'bg-black hover:bg-gray-900': items.length>0, 'bg-gray-300 cursor-not-allowed': items.length===0 }"
                :disabled="items.length===0"
              >
                <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none">
                  <path d="M3 3h2l.4 2M7 13h10l4-8H5.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
                  <path d="M16 21a1 1 0 100-2 1 1 0 000 2zM8 21a1 1 0 100-2 1 1 0 000 2z" fill="currentColor"/>
                </svg>
                Checkout (₹{{ fmt(total) }})
              </button>

              <button @click="safeClose" class="w-full py-3 rounded-lg border text-sm font-medium hover:bg-gray-50">
                Continue Shopping
              </button>
            </div>
          </div>
        </div>

        <div class="p-4 text-center text-xs text-gray-400 border-t">
          <div>Secure payment • 24/7 support</div>
        </div>
      </div>
    </div>
  `
};

window.CartPanel = CartPanel;
