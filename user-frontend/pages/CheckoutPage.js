const CheckoutPage = {
  setup() {
    const { reactive, computed, inject, onMounted, ref, watch, nextTick } = Vue;
    const router = VueRouter.useRouter();

    const isLoggedIn = inject("isLoggedIn");
    const setIsLoggedIn = inject("setIsLoggedIn");

    const items = ref([]);
    const loading = ref(true);
    const error = ref("");

    const getToken = () =>
      localStorage.getItem("access_token") ||
      localStorage.getItem("token");

    const formData = reactive({
      name: "",
      email: "",
      phone: "",
      address: "",
      city: "",
      state: "",
      zip: "",
      country: "",
      paymentMethod: "card"
    });

    const paymentSubtype = ref("credit");

    const currentStep = ref(1);
    const formRoot = ref(null);
    const paymentSectionRef = ref(null);
    const promoCode = ref("");
    const appliedPromo = ref(null);
    const discountAmount = ref(0);

    const FREE_DELIVERY_MIN = 499;
    const shippingFee = ref(49);              
    const exemptedPincodes = ref(new Set());

    const availablePaymentModes = ref(new Set(["card", "upi", "cod"]));

    const showMockPaymentModal = ref(false);
    const mockPaymentInfo = reactive({
      payment_id: null,
      order_id: null,
      amount: 0,
      method: "card_credit",
      loading: false,
      error: ""
    });

    const isCardMethod = () => String(formData.paymentMethod || "").toLowerCase() === "card";
    const isUpiMethod = () => String(formData.paymentMethod || "").toLowerCase() === "upi";
    const isCodMethod = () => String(formData.paymentMethod || "").toLowerCase() === "cod";

    const paymentModeEnabled = (mode) => {
      try {
        return availablePaymentModes.value.has(String(mode || "").toLowerCase());
      } catch (e) {
        return false;
      }
    };

    // When user chooses a payment method, move to payment step and scroll it into view
    watch(() => formData.paymentMethod, async (val) => {
      const m = String(val || "").toLowerCase();

      // if chosen method is not allowed (maybe settings changed), pick fallback
      if (!paymentModeEnabled(m)) {
        // fallback precedence: card -> upi -> cod -> first available
        if (paymentModeEnabled("card")) {
          formData.paymentMethod = "card";
        } else if (paymentModeEnabled("upi")) {
          formData.paymentMethod = "upi";
        } else if (paymentModeEnabled("cod")) {
          formData.paymentMethod = "cod";
        } else {
          const it = availablePaymentModes.value.values().next();
          formData.paymentMethod = it.done ? "card" : it.value;
        }
        return;
      }

      if (m === "card") {
        if (!["credit", "debit"].includes(String(paymentSubtype.value))) paymentSubtype.value = "credit";
      } else if (m === "upi") {
        paymentSubtype.value = "upi";
      } else {
        paymentSubtype.value = null;
      }

      if (m === "card" || m === "upi") {
        currentStep.value = 2;
        await nextTick();
        try {
          const el = paymentSectionRef.value;
          if (el && typeof el.scrollIntoView === "function") {
            el.scrollIntoView({ behavior: "smooth", block: "center" });
          }
        } catch (e) { /* ignore */ }
      } else {
        currentStep.value = 1;
      }
    });

    async function loadUserProfile() {
      const token = getToken();
      if (!token) return;

      try {
        const res = await fetch(`${window.STATIC_BASE || ""}/api/user/profile`, {
          headers: { Authorization: `Bearer ${token}` }
        });

        if (!res.ok) {
          return;
        }

        const data = await res.json();

        formData.name =
          data.full_name ??
          data.name ??
          (data.first_name && data.last_name ? `${data.first_name} ${data.last_name}` : formData.name);

        formData.email = data.email ?? data.user_email ?? formData.email;
        formData.phone = data.phone ?? data.mobile ?? data.contact_number ?? formData.phone;

        formData.address =
          data.address ??
          data.street_address ??
          data.shipping_address ??
          data.address_line1 ??
          formData.address;

        formData.city = data.city ?? data.town ?? formData.city;
        formData.state = data.state ?? data.region ?? formData.state;
        formData.zip = data.pincode ?? data.zip ?? data.postal_code ?? formData.zip;
        formData.country = data.country ?? formData.country;

        if (data.default_payment_method) {
          formData.paymentMethod = data.default_payment_method;
        }
      } catch (err) {
        console.warn("Failed to load user profile:", err);
      }
    }

    const loadSettings = async () => {
      try {
        const res = await fetch(`${window.STATIC_BASE || ""}/api/settings`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return;
        const dc = (data && data.delivery_charges) ? data.delivery_charges : null;
        if (dc) {
          const candidate = (typeof dc === 'object' && dc.normal != null) ? dc.normal : (typeof dc === 'number' ? dc : null);
          if (candidate != null && !isNaN(Number(candidate))) shippingFee.value = Number(candidate);
        }
        const exempt = (data && data.exempted_pincodes) ? data.exempted_pincodes : null;
        if (Array.isArray(exempt)) {
          exemptedPincodes.value = new Set(exempt.map(x => String(x).trim()));
        } else if (exempt && typeof exempt === "string") {
          // single string
          exemptedPincodes.value = new Set([String(exempt).trim()]);
        }

        const pmodes = Array.isArray(data.payment_modes) ? data.payment_modes : [];
        const normalized = new Set();
        for (const m of pmodes) {
          try {
            const mm = String(m || "").trim().toLowerCase();
            if (!mm) continue;
            if (mm === "cards" || mm === "card" || mm === "cc" || mm === "cards_only") {
              normalized.add("card");
            } else if (mm === "upi" || mm === "u") {
              normalized.add("upi");
            } else if (["cod", "cash_on_delivery", "cash-on-delivery", "cash on delivery"].includes(mm)) {
              normalized.add("cod");
            } else {
              normalized.add(mm);
            }
          } catch (e) {
            continue;
          }
        }
        // if no modes returned, keep default full set
        if (normalized.size > 0) {
          availablePaymentModes.value = normalized;
        }

        // ensure current payment method is valid — if not, pick first available
        const cur = String(formData.paymentMethod || "").toLowerCase();
        if (!paymentModeEnabled(cur)) {
          // pick preferred order: card -> upi -> cod -> any
          if (paymentModeEnabled("card")) formData.paymentMethod = "card";
          else if (paymentModeEnabled("upi")) formData.paymentMethod = "upi";
          else if (paymentModeEnabled("cod")) formData.paymentMethod = "cod";
          else {
            const it = availablePaymentModes.value.values().next();
            formData.paymentMethod = it.done ? "card" : it.value;
          }
        }
      } catch (e) {
        console.warn("Failed to load settings (shipping/exemptions/payment modes). Using fallback:", e);
      }
    };

    const loadCart = async () => {
      loading.value = true;
      error.value = "";
      items.value = [];

      const token = getToken();
      if (!token) {
        loading.value = false;
        alert("Please login first");
        router.push("/login");
        return;
      }

      try {
        const res = await fetch(`${window.STATIC_BASE}/api/cart`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || "Failed to load cart");

        const raw = Array.isArray(data) ? data : data.items || [];

        items.value = raw.map(i => {
          const price = Number(i.price ?? i.current_price ?? (i.product && i.product.current_price) ?? 0);
          const qty = Number(i.quantity ?? 1);
          return {
            cartId: i.cartId ?? i.id,
            productId: i.productId ?? i.product_id,
            name: i.name ?? (i.product && i.product.name) ?? i.product_name,
            image: i.image ?? (i.product && i.product.main_image_url) ?? "",
            price,
            quantity: qty,
            subtotal: price * qty
          };
        });

        if (items.value.length === 0) {
          error.value = "Your cart is empty.";
        }
      } catch (e) {
        error.value = e.message;
      } finally {
        loading.value = false;
      }
    };

    onMounted(async () => {
      await Promise.all([loadUserProfile(), loadSettings(), loadCart()]);
      const pm = String(formData.paymentMethod || "").toLowerCase();
      if (pm === "card" || pm === "upi") {
        currentStep.value = 2;
        if (pm === "upi") paymentSubtype.value = "upi";
      }
    });

    const mrp = computed(() => items.value.reduce((sum, i) => sum + i.subtotal, 0));
    const shipping = computed(() => {
      try {
        const zip = (formData.zip || "").toString().trim();
        if (zip && exemptedPincodes.value.has(zip)) return 0;
      } catch (e) { /* ignore */ }

      return mrp.value >= FREE_DELIVERY_MIN ? 0 : shippingFee.value;
    });
    const totalBeforeDiscount = computed(() => mrp.value + shipping.value);
    const total = computed(() => {
      const t = (mrp.value - (discountAmount.value || 0)) + shipping.value;
      return Math.max(0, t);
    });

    const fmt = (n) => {
      try {
        return Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
      } catch {
        return (Math.round((n || 0) * 100) / 100).toFixed(2);
      }
    };

    const applyPromo = async () => {
      appliedPromo.value = null;
      discountAmount.value = 0;

      if (!promoCode.value || promoCode.value.trim() === "") {
        alert("Enter a promo code");
        return;
      }

      const token = getToken();
      if (!token) {
        alert("Please login first");
        router.push("/login");
        return;
      }

      try {
        const res = await fetch(`${window.STATIC_BASE}/api/promos/validate`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ code: promoCode.value.trim().toUpperCase(), cart_total: mrp.value })
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || "Invalid promo code");

        if (data.valid) {
          appliedPromo.value = {
            promo_id: data.promo_id,
            code: data.code,
            name: data.name,
            discount_type: data.discount_type,
            discount_value: data.discount_value
          };
          discountAmount.value = Number(data.discount_amount || 0);
          alert(`Promo applied — you saved ₹${fmt(discountAmount.value)}`);
        } else {
          alert(data.message || "Promo not valid");
        }
      } catch (err) {
        alert(err.message || "Failed to validate promo");
      }
    };

    // Start mock payment: call backend /api/payments/initiate
    const startMockPayment = async (orderId, amount, method = "card_credit") => {
      const token = getToken();
      if (!token) throw new Error("Login required");

      const res = await fetch(`${window.STATIC_BASE}/api/payments/initiate`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ order_id: orderId, amount, method })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || "Failed to initiate payment");
      }

      mockPaymentInfo.payment_id = data.payment_id ?? data.id ?? data.payment?.id ?? null;
      mockPaymentInfo.order_id = orderId;
      mockPaymentInfo.amount = Number(data.amount || amount || 0);
      mockPaymentInfo.method = method;
      mockPaymentInfo.loading = false;
      mockPaymentInfo.error = "";
      showMockPaymentModal.value = true;
    };

    const confirmMockPayment = async (status) => {
      mockPaymentInfo.loading = true;
      mockPaymentInfo.error = "";
      try {
        const token = getToken();
        if (!token) throw new Error("Login required");

        if (!mockPaymentInfo.order_id) {
          mockPaymentInfo.loading = false;
          throw new Error("Missing order id for payment confirmation");
        }

        const res = await fetch(`${window.STATIC_BASE}/api/payments/confirm`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            payment_id: mockPaymentInfo.payment_id,
            order_id: mockPaymentInfo.order_id,
            status,
            transaction_id: `MOCK-${Math.random().toString(36).slice(2, 10).toUpperCase()}`
          })
        });

        const data = await res.json().catch(() => ({}));
        mockPaymentInfo.loading = false;

        if (!res.ok) {
          mockPaymentInfo.error = data.message || "Failed to confirm payment";
          alert(mockPaymentInfo.error);
          return;
        }
        showMockPaymentModal.value = false;

        const orderInfo = data.order ?? data.order_info ?? null;
        const paymentInfo = data.payment ?? null;
        const paid = orderInfo && (orderInfo.payment_status === "paid" || (orderInfo.order_status && String(orderInfo.order_status).toLowerCase().includes("paid")));

        if (paid || (paymentInfo && String(paymentInfo.status).toLowerCase() === "success")) {
          if (typeof window.refreshCartCount === "function") window.refreshCartCount();
          alert("Payment successful! Order confirmed.");
          router.push("/orders");
        } else {
          alert("Payment failed — please try again.");
        }

      } catch (e) {
        mockPaymentInfo.loading = false;
        mockPaymentInfo.error = e.message || "Payment error";
        alert(e.message || "Payment error");
      }
    };

    const composedPaymentMethod = () => {
      const base = String(formData.paymentMethod || "").toLowerCase();
      if (base === "card") {
        const sub = String(paymentSubtype.value || "").toLowerCase() || "credit";
        return `card_${sub}`;
      }
      if (base === "upi") {
        return "upi";
      }
      return base || "unknown";
    };

    const handleSubmit = async () => {
      const token = getToken();
      if (!token) {
        alert("Please login first");
        router.push("/login");
        return;
      }

      if (!items.value.length) {
        alert("Your cart is empty.");
        return;
      }

      if (!formData.name || !formData.address || !formData.phone) {
        alert("Please fill all required fields.");
        return;
      }

      if (isCardMethod() && !["credit", "debit"].includes(String(paymentSubtype.value))) {
        alert("Please choose Credit or Debit card.");
        return;
      }
      if (isUpiMethod() && String(paymentSubtype.value) !== "upi") {
        paymentSubtype.value = "upi";
      }

      if (!paymentModeEnabled(formData.paymentMethod)) {
        alert("Selected payment method is currently unavailable. Please choose another payment method.");
        return;
      }

      try {
        const paymentMethodToSend = composedPaymentMethod();

        const payload = {
          items: items.value.map(i => ({
            product_id: i.productId,
            name: i.name,
            price: i.price,
            quantity: i.quantity
          })),
          shipping: {
            name: formData.name,
            email: formData.email,
            phone: formData.phone,
            address: formData.address,
            city: formData.city,
            state: formData.state,
            zip: formData.zip,
            country: formData.country
          },
          payment: { method: paymentMethodToSend },
          totals: { subtotal: mrp.value, delivery: shipping.value, total: total.value },
          promo_code: appliedPromo.value ? appliedPromo.value.code : null
        };

        // 1) Create order
        const res = await fetch(`${window.STATIC_BASE}/api/orders`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify(payload)
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.message || "Failed to place order");
        }

        const createdOrder = data.order ?? data.data ?? null;
        const orderId = (createdOrder && (createdOrder.order_id ?? createdOrder.id)) || data.order_id || null;

        if (!orderId) {
        
          alert("Order placed but server didn't return an order id. Check your Orders page.");
          router.push("/orders");
          return;
        }

        if (typeof window.refreshCartCount === "function") window.refreshCartCount();

        const baseMethod = String(formData.paymentMethod || "").toLowerCase();
        if (baseMethod === "card" || baseMethod === "upi") {
          const amountToPay = Number(total.value || 0);
          
          await startMockPayment(orderId, amountToPay, paymentMethodToSend);
          return;
        }

        alert("Order placed successfully!");
        router.push("/orders");
      } catch (e) {
        alert(e.message || "Failed to place order");
      }
    };

    return {
      isLoggedIn,
      setIsLoggedIn,
      items,
      loading,
      error,
      formData,
      mrp,
      shipping,
      total,
      fmt,
      promoCode,
      appliedPromo,
      discountAmount,
      applyPromo,
      handleSubmit,
      FREE_DELIVERY_MIN,
      currentStep,
      formRoot,
      paymentSectionRef,
      paymentSubtype,
      composedPaymentMethod,
      // mock payment modal
      showMockPaymentModal,
      mockPaymentInfo,
      confirmMockPayment,
      isCardMethod,
      isUpiMethod,
      paymentModeEnabled
    };
  },

  template: `
    <div class="min-h-screen bg-gray-50">
      <Header :isLoggedIn="isLoggedIn" @setIsLoggedIn="setIsLoggedIn" />

      <main class="container mx-auto px-4 py-10">
        <div class="max-w-7xl mx-auto" ref="formRoot">
          <!-- Page header -->
          <div class="flex items-center justify-between mb-8">
            <div>
              <h1 class="text-3xl font-extrabold text-gray-900">Checkout</h1>
              <p class="text-sm text-gray-500 mt-1">Secure checkout — complete your purchase</p>
            </div>

            <div class="text-right">
              <div class="text-sm text-gray-600">Cart total</div>
              <div class="text-2xl font-bold text-[var(--primary-color)]">₹{{ fmt(total) }}</div>
            </div>
          </div>

          <div v-if="loading" class="rounded-lg bg-white p-8 shadow-sm text-center">
            <div class="text-gray-600">Loading your cart…</div>
          </div>

          <div v-else-if="error" class="rounded-lg bg-white p-8 shadow-sm text-center text-red-500">
            <div>{{ error }}</div>
          </div>

          <div v-else class="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <!-- Left: form -->
            <div class="lg:col-span-2">
              <form @submit.prevent="handleSubmit" class="bg-white rounded-2xl shadow-md p-6 space-y-6">
                <!-- Step indicator -->
                <div class="flex items-center gap-4">
                  <div class="flex items-center gap-2">
                    <div :class="['w-10 h-10 rounded-full flex items-center justify-center font-semibold', currentStep===1 ? 'bg-[var(--primary-color)] text-white' : 'bg-gray-100 text-gray-500']">1</div>
                    <div :class="['text-sm font-medium', currentStep===1 ? 'text-gray-900' : 'text-gray-400']">Delivery</div>
                  </div>
                  <div class="w-px h-6 bg-gray-200"></div>
                  <div class="flex items-center gap-2">
                    <div :class="['w-10 h-10 rounded-full flex items-center justify-center font-medium', currentStep===2 ? 'bg-[var(--primary-color)] text-white' : 'bg-gray-100 text-gray-500']">2</div>
                    <div :class="['text-sm', currentStep===2 ? 'text-gray-900' : 'text-gray-400']">Payment</div>
                  </div>
                </div>

                <h2 class="text-lg font-semibold text-gray-800">Shipping Information</h2>

                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <input type="text" placeholder="Full Name" v-model="formData.name"
                         class="border bg-gray-50 rounded-lg p-3 focus:ring-2 focus:ring-[var(--primary-color)]" required />

                  <input type="email" placeholder="Email" v-model="formData.email"
                         class="border bg-gray-50 rounded-lg p-3 focus:ring-2 focus:ring-[var(--primary-color)]" />

                  <input type="tel" placeholder="Phone" v-model="formData.phone"
                         class="border bg-gray-50 rounded-lg p-3 focus:ring-2 focus:ring-[var(--primary-color)]" required />

                  <input type="text" placeholder="City" v-model="formData.city"
                         class="border bg-gray-50 rounded-lg p-3 focus:ring-2 focus:ring-[var(--primary-color)]" />

                  <input type="text" placeholder="Address" v-model="formData.address" class="md:col-span-2 border bg-gray-50 rounded-lg p-3 focus:ring-2 focus:ring-[var(--primary-color)]" required />

                  <input type="text" placeholder="State" v-model="formData.state"
                         class="border bg-gray-50 rounded-lg p-3 focus:ring-2 focus:ring-[var(--primary-color)]" />

                  <input type="text" placeholder="Pincode / ZIP" v-model="formData.zip"
                         class="border bg-gray-50 rounded-lg p-3 focus:ring-2 focus:ring-[var(--primary-color)]" />

                  <input type="text" placeholder="Country" v-model="formData.country"
                         class="border bg-gray-50 rounded-lg p-3 focus:ring-2 focus:ring-[var(--primary-color)]" />
                </div>

                <div ref="paymentSectionRef">
                  <h3 class="text-lg font-semibold text-gray-800 mt-2 mb-2">Payment Method</h3>
                  <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <label :class="['flex items-center gap-3 p-3 border rounded-lg hover:shadow-sm cursor-pointer', !paymentModeEnabled('card') ? 'opacity-50 cursor-not-allowed' : '']">
                      <input type="radio" name="payment" value="card" v-model="formData.paymentMethod" :disabled="!paymentModeEnabled('card')" />
                      <div>
                        <div class="font-medium">Card</div>
                        <div class="text-sm text-gray-500">Credit or Debit card</div>
                      </div>
                    </label>

                    <label :class="['flex items-center gap-3 p-3 border rounded-lg hover:shadow-sm cursor-pointer', !paymentModeEnabled('upi') ? 'opacity-50 cursor-not-allowed' : '']">
                      <input type="radio" name="payment" value="upi" v-model="formData.paymentMethod" :disabled="!paymentModeEnabled('upi')" />
                      <div>
                        <div class="font-medium">UPI</div>
                        <div class="text-sm text-gray-500">Pay using UPI apps</div>
                      </div>
                    </label>

                    <label :class="['flex items-center gap-3 p-3 border rounded-lg hover:shadow-sm cursor-pointer', !paymentModeEnabled('cod') ? 'opacity-50 cursor-not-allowed' : '']">
                      <input type="radio" name="payment" value="cod" v-model="formData.paymentMethod" :disabled="!paymentModeEnabled('cod')" />
                      <div>
                        <div class="font-medium">Cash on Delivery</div>
                        <div class="text-sm text-gray-500">Pay when you receive</div>
                      </div>
                    </label>
                  </div>

                  <!-- Subtype selector: shown only for the selected method -->
                  <div v-if="paymentModeEnabled(formData.paymentMethod) && (isCardMethod() || isUpiMethod())" class="mt-4 p-4 border rounded-lg bg-gray-50">
                    <div class="text-sm font-medium mb-2">Choose payment type</div>

                    <div class="flex gap-3 items-center">
                      <!-- Credit/Debit only for Card -->
                      <label v-if="isCardMethod()" class="flex items-center gap-2 px-3 py-2 border rounded-lg cursor-pointer"
                             :class="paymentSubtype==='credit' ? 'ring-2 ring-[var(--primary-color)]' : ''">
                        <input type="radio" name="subtype" value="credit" v-model="paymentSubtype" />
                        <div class="text-sm">Credit Card</div>
                      </label>

                      <label v-if="isCardMethod()" class="flex items-center gap-2 px-3 py-2 border rounded-lg cursor-pointer"
                             :class="paymentSubtype==='debit' ? 'ring-2 ring-[var(--primary-color)]' : ''">
                        <input type="radio" name="subtype" value="debit" v-model="paymentSubtype" />
                        <div class="text-sm">Debit Card</div>
                      </label>

                      <!-- UPI only when UPI selected -->
                      <label v-if="isUpiMethod()" class="flex items-center gap-2 px-3 py-2 border rounded-lg cursor-pointer"
                             :class="paymentSubtype==='upi' ? 'ring-2 ring-[var(--primary-color)]' : ''">
                        <input type="radio" name="subtype" value="upi" v-model="paymentSubtype" />
                        <div class="text-sm">UPI</div>
                      </label>
                    </div>

                    <div class="text-xs text-gray-500 mt-2">You will be redirected to a mock payment dialog to simulate success/failure.</div>
                  </div>

                  <div v-if="!paymentModeEnabled('card') || !paymentModeEnabled('upi') || !paymentModeEnabled('cod')" class="mt-3 text-xs text-gray-600">
                    <div v-if="!paymentModeEnabled('card')" class="mb-1">Card payments are currently disabled.</div>
                    <div v-if="!paymentModeEnabled('upi')" class="mb-1">UPI payments are currently disabled.</div>
                    <div v-if="!paymentModeEnabled('cod')" class="mb-1">Cash on Delivery is currently disabled.</div>
                  </div>
                </div>

                <!-- Promo -->
                <div class="bg-gray-50 border border-dashed border-gray-200 rounded-lg p-4">
                  <div class="flex items-center justify-between gap-3">
                    <div class="flex items-center gap-3">
                      <svg class="w-6 h-6 text-[var(--primary-color)]" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M3 7h18M3 12h18M3 17h18" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"/></svg>
                      <div>
                        <div class="text-sm font-medium">Have a promo code?</div>
                        <div class="text-xs text-gray-500">Apply coupon to get instant savings</div>
                      </div>
                    </div>

                    <div class="flex items-center gap-2 w-72">
                      <input v-model="promoCode" type="text" placeholder="Enter code" class="flex-1 border rounded-lg p-2 px-3 bg-white" />
                      <button type="button" @click="applyPromo" class="px-4 py-2 rounded-lg bg-[var(--primary-color)] text-white hover:opacity-90">Apply</button>
                    </div>
                  </div>

                  <div v-if="appliedPromo" class="mt-3 flex items-center gap-3">
                    <div class="px-3 py-1 rounded-full bg-green-50 text-green-700 text-sm font-medium">Applied: {{ appliedPromo.code }}</div>
                    <div class="text-sm text-gray-600">You saved ₹{{ fmt(discountAmount) }}</div>
                  </div>
                </div>

                <div class="flex justify-end">
                  <button type="submit"
                    class="mt-4 inline-flex items-center gap-3 bg-[var(--primary-color)] text-white px-6 py-3 rounded-lg font-semibold hover:opacity-95 transition">
                    <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M3 3h18v4H3zM3 10h18v11H3z" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"/></svg>
                    Place Order — ₹{{ fmt(total) }}
                  </button>
                </div>
              </form>
            </div>

            <!-- Right: order summary -->
            <aside class="sticky top-24">
              <div class="bg-white rounded-2xl shadow-md p-6 w-full">
                <div class="flex items-center justify-between mb-4">
                  <h2 class="text-lg font-semibold text-gray-800">Order Summary</h2>
                  <div class="text-sm text-gray-500"># Items: {{ items.length }}</div>
                </div>

                <div v-if="items.length > 0" class="space-y-3 mb-4 max-h-60 overflow-y-auto pr-2">
                  <div v-for="i in items" :key="i.cartId" class="flex items-center gap-3">
                    <img :src="i.image || '/assets/no-image.png'" class="w-14 h-14 object-cover rounded-lg bg-gray-100" />
                    <div class="flex-1 min-w-0">
                      <div class="text-sm font-medium truncate">{{ i.name }}</div>
                      <div class="text-xs text-gray-500">Qty: {{ i.quantity }}</div>
                    </div>
                    <div class="text-sm font-semibold">₹{{ fmt(i.subtotal) }}</div>
                  </div>
                </div>

                <div v-else class="text-sm text-gray-500 mb-4">No items in cart.</div>

                <div class="border-t pt-4 space-y-3">
                  <div class="flex justify-between items-center">
                    <div class="text-sm text-gray-600">MRP</div>
                    <div class="text-sm font-medium">₹{{ fmt(mrp) }}</div>
                  </div>

                  <div class="flex justify-between items-center">
                    <div>
                      <div class="text-sm text-gray-600">Delivery</div>
                      <div v-if="mrp >= FREE_DELIVERY_MIN" class="text-xs text-green-600 font-medium">You have free delivery 🎉</div>
                      <div v-else-if="(formData.zip && (exemptedPincodes && exemptedPincodes.size && exemptedPincodes.has && exemptedPincodes.has(formData.zip)))" class="text-xs text-green-600 font-medium">Pincode exempted — free delivery</div>
                      <div v-else class="text-xs text-gray-500">(Free delivery above ₹{{ FREE_DELIVERY_MIN }} and Exempted Areas)</div>
                    </div>
                    <div class="text-sm font-medium" v-text="mrp >= FREE_DELIVERY_MIN ? 'FREE' : '₹' + fmt(shipping)"></div>
                  </div>

                  <div v-if="appliedPromo" class="flex justify-between items-center text-green-700">
                    <div class="text-sm">Promo ({{ appliedPromo.code }})</div>
                    <div class="text-sm font-medium">-₹{{ fmt(discountAmount) }}</div>
                  </div>

                  <div class="border-t pt-3 flex justify-between items-center">
                    <div class="text-lg font-bold">Total</div>
                    <div class="text-2xl font-extrabold text-[var(--primary-color)]">₹{{ fmt(total) }}</div>
                  </div>

                  <div class="mt-4 text-xs text-gray-500">Secure payment. No fees on this store.</div>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </main>

      <Footer />

      <!-- Mock Payment Modal -->
      <div v-if="showMockPaymentModal" class="fixed inset-0 z-50 flex items-center justify-center">
        <div class="absolute inset-0 bg-black bg-opacity-40" @click="showMockPaymentModal = false"></div>

        <div class="relative bg-white rounded-xl shadow-xl w-full max-w-md p-6 z-10">
          <h3 class="text-lg font-semibold mb-2">Mock Payment — {{ mockPaymentInfo.method.toUpperCase() }}</h3>
          <p class="text-sm text-gray-600 mb-4">Order: #{{ mockPaymentInfo.order_id }} • Amount: ₹{{ fmt(mockPaymentInfo.amount) }}</p>

          <div v-if="mockPaymentInfo.error" class="text-sm text-red-500 mb-3">{{ mockPaymentInfo.error }}</div>

          <div class="space-y-3">
            <div class="text-sm text-gray-700">Choose simulation result:</div>

            <div class="flex gap-3">
              <button @click="confirmMockPayment('success')"
                      :disabled="mockPaymentInfo.loading"
                      class="flex-1 bg-green-600 text-white py-2 rounded-lg font-medium hover:opacity-90">
                Simulate Success
              </button>

              <button @click="confirmMockPayment('failed')"
                      :disabled="mockPaymentInfo.loading"
                      class="flex-1 bg-red-600 text-white py-2 rounded-lg font-medium hover:opacity-90">
                Simulate Failure
              </button>
            </div>

            <div class="text-xs text-gray-500">This is a development mock gateway — use only in dev/testing.</div>

            <div class="flex justify-end mt-4">
              <button @click="showMockPaymentModal = false" class="px-4 py-2 rounded-lg border">Close</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `
};

window.CheckoutPage = CheckoutPage;
