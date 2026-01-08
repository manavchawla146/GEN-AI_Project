//components/ProductCard.js (stock-safe version)
const ProductCard = {
  props: ['product'],
  setup(props) {
    const router = VueRouter.useRouter();
    const quantity = Vue.ref(1);
    const hover = Vue.ref(false);

    const getToken = () =>
      localStorage.getItem("access_token") || localStorage.getItem("token");

    function resolveImage(url) {
      if (!url) return "/assets/no-image.png";
      if (url.startsWith("http")) return url;
      if (url.startsWith("/static")) return `${window.STATIC_BASE}${url}`;
      return `${window.STATIC_BASE}/static/admin/uploads/${url}`;
    }

    function cssVar(name, fallback) {
      try {
        const v = getComputedStyle(document.documentElement).getPropertyValue(name);
        return (v && v.trim()) || fallback;
      } catch {
        return fallback;
      }
    }

    const primaryColor = cssVar('--primary-color', '#000000');
    const primaryDark  = cssVar('--primary-dark', '#1a1a1a');
    const accentColor  = cssVar('--accent-color', '#f59e0b');

    const goToDetails = () => {
      const id = props.product?.product_id || props.product?.id;
      if (!id) return alert("Product has no ID!");
      router.push(`/product-details/${id}`);
    };

    const getStock = () => {
      const s = props.product?.stock;
      const n = Number.isFinite(Number(s)) ? parseInt(s, 10) : 0;
      return Math.max(0, n);
    };

    const decQty = (e) => {
      e.stopPropagation();
      quantity.value = Math.max(1, quantity.value - 1);
    };
    const incQty = (e) => {
      e.stopPropagation();
      const stock = getStock();
      if (quantity.value < stock) {
        quantity.value++;
      } else {
        quantity.value = stock;
        if (stock === 0) {
          alert("Product is out of stock.");
        } else {
          alert(`Only ${stock} available.`);
        }
      }
    };

    const fetchCurrentCartQty = async (productId, token) => {
      try {
        const res = await fetch(`${window.STATIC_BASE}/api/cart`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (!res.ok) return 0;
        const data = await res.json().catch(()=>({}));
        const raw = Array.isArray(data) ? data : (data.items || data.cart || data.cart_items || []);
        for (const i of raw) {
          const pid = i.productId ?? i.product_id ?? i.id ?? (i.product && (i.product.product_id ?? i.product.id));
          const qty = i.quantity ?? i.qty ?? i.cart_quantity ?? 0;
          if (String(pid) === String(productId)) return Number(qty) || 0;
        }
        return 0;
      } catch {
        return 0;
      }
    };

    const addToCart = async (e) => {
      e.stopPropagation();
      const id = props.product?.product_id || props.product?.id;
      if (!id) {
        alert("Product not valid!");
        return;
      }

      const stock = getStock();
      if (stock <= 0) {
        alert("This product is out of stock.");
        return;
      }

      const token = getToken();
      if (!token) {
        alert("Login required!");
        localStorage.setItem("redirect_after_login", `/product-details/${id}`);
        router.push("/login");
        return;
      }

      try {
        const currentQty = await fetchCurrentCartQty(id, token);
        const requested = Math.max(1, Math.floor(quantity.value || 1));
        const allowedToAdd = Math.max(0, stock - currentQty);
        if (allowedToAdd <= 0) {
          alert(`You already have ${currentQty} in cart and only ${stock} available. Cannot add more.`);
          return;
        }

        const qtyToAdd = Math.min(requested, allowedToAdd);

        if (qtyToAdd !== requested) {
          alert(`Only ${allowedToAdd} more can be added. Adding ${qtyToAdd} instead.`);
        }

        try {
          await fetch(`${window.STATIC_BASE}/api/cart/reconcile`, {
            method: "POST",
            headers: { Authorization: `Bearer ${token}` }
          }).catch(()=>{});
        } catch {}

        const res = await fetch(`${window.STATIC_BASE}/api/cart/add`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ product_id: id, quantity: qtyToAdd }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || "Failed to add to cart");

        if (typeof window.refreshCartCount === "function") window.refreshCartCount();
        alert("Added to cart!");
      } catch (err) {
        alert(err.message || "Cart update failed");
      }
    };

    const avgRating = Vue.computed(() => Number(props.product?.avg_rating ?? props.product?.rating ?? 0));
    const filledStars = Vue.computed(() => Math.round(avgRating.value));
    const category = Vue.computed(() =>
      props.product?.category_name || props.product?.category || "Uncategorized"
    );
    const petType = Vue.computed(() =>
      props.product?.pet_type || props.product?.petType || "General"
    );

    const stockMessage = Vue.computed(() => props.product?.stock_message || "");
    const stockKey = Vue.computed(() => props.product?.stock_status || "");
    const isAvailable = Vue.computed(() => !!props.product?.available && Number(props.product?.stock || 0) > 0);
    const displayPrice = Vue.computed(() => props.product?.current_price ?? props.product?.price ?? props.product?.discount_price ?? 0);

    const initStock = getStock();
    if (quantity.value > initStock) quantity.value = Math.max(1, initStock);

    return {
      resolveImage,
      goToDetails,
      addToCart,
      avgRating,
      filledStars,
      category,
      petType,
      quantity,
      hover,
      primaryColor,
      primaryDark,
      accentColor,
      stockMessage,
      stockKey,
      isAvailable,
      displayPrice,
      decQty,
      incQty
    };
  },

  template: `
    <div
      class="card bg-white rounded-xl shadow-sm hover:shadow-xl overflow-hidden cursor-pointer group transition-all duration-300 border border-gray-100 flex flex-col"
      @click="goToDetails"
    >
      <!-- Product Image -->
      <div class="relative overflow-hidden">
        <img
          :src="resolveImage(product.main_image_url || product.image)"
          :alt="product.name"
          class="w-full h-48 object-cover group-hover:scale-105 transition-transform duration-300"
        />
        <div
          v-if="product.discount"
          class="absolute top-3 left-3 bg-red-500 text-white text-xs font-bold px-2.5 py-1 rounded-full shadow-md"
        >
          -{{ product.discount }}%
        </div>
      </div>

      <!-- Product Details -->
      <div class="p-4 flex flex-col flex-grow space-y-3">
        
        <!-- Pet type & category -->
        <div class="flex justify-between text-xs text-gray-500 font-medium uppercase tracking-wide">
          <span>🐾 {{ petType }}</span>
          <span>📦 {{ category }}</span>
        </div>

        <!-- Product name -->
        <h3 class="font-bold text-lg text-gray-800 line-clamp-2 min-h-[3rem]">
          {{ product.name }}
        </h3>

        <!-- Stock message -->
        <div v-if="stockMessage" class="text-sm font-medium" :class="{
            'text-green-600': stockKey==='in_stock',
            'text-yellow-600': stockKey==='limited',
            'text-orange-600': stockKey==='low',
            'text-red-600': stockKey==='out_of_stock'
          }">
          {{ stockMessage }}
        </div>

        <!-- Rating -->
        <div class="flex items-center mt-1">
          <div class="flex items-center space-x-0.5">
            <svg
              v-for="i in 5"
              :key="i"
              class="w-4 h-4"
              :style="{ color: i <= filledStars ? accentColor : '#d1d5db' }"
              fill="currentColor"
              viewBox="0 0 24 24"
            >
              <path d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l2.073 6.367c.09.278.348.48.643.518l6.632.964c.969.14 1.36 1.33.66 1.993l-4.8 4.678c-.237.23-.346.56-.29.88l1.133 6.606c.166.965-.843 1.7-1.705 1.258l-5.93-3.118c-.266-.14-.58-.14-.846 0l-5.93 3.118c-.862.442-1.87-.293-1.705-1.258l1.133-6.606c.056-.32-.053-.65-.29-.88l-4.8-4.678c-.7-.663-.308-1.853.66-1.993l6.632-.964c.295-.038.553-.24.643-.518l2.073-6.367z"></path>
            </svg>
          </div>
          <span class="text-xs text-gray-500 ml-2">
            {{ avgRating.toFixed(1) }}
            <span v-if="product.review_count">({{ product.review_count }})</span>
          </span>
        </div>

        <!-- Price & Quantity -->
        <div class="flex items-center justify-between mt-auto pt-3">
          <div>
            <div v-if="product.originalPrice" class="text-sm text-gray-400 line-through">
              ₹{{ product.originalPrice }}
            </div>
            <div class="text-2xl font-bold" style="color: #000000;">
              ₹{{ displayPrice }}
            </div>
          </div>

          <div class="flex items-center border border-gray-200 rounded-lg overflow-hidden">
            <button
              @click.stop="decQty"
              class="px-3 py-2 text-gray-600 hover:bg-gray-100 transition-colors"
            >
              <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 12H4"></path>
              </svg>
            </button>
            <span class="px-4 py-1.5 border-x border-gray-200 text-sm font-medium text-gray-700">
              {{ quantity }}
            </span>
            <button
              @click.stop="incQty"
              class="px-3 py-2 text-gray-600 hover:bg-gray-100 transition-colors"
            >
              <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"></path>
              </svg>
            </button>
          </div>
        </div>

        <!-- Add to Cart -->
        <button
          @click.stop="addToCart"
          @mouseenter="hover = true"
          @mouseleave="hover = false"
          :disabled="!isAvailable"
          class="w-full mt-4 text-sm font-medium py-2.5 rounded-lg flex items-center justify-center space-x-2 shadow-sm hover:shadow-md transition-all duration-200 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed"
          :style="{
            backgroundColor: hover ? primaryDark : primaryColor,
            color: '#ffffff'
          }"
        >
          <svg class="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
            <path d="M3 1a1 1 0 000 2h1.22l.305 1.222a.997.997 0 00.01.042l1.358 5.43-.893.892C3.74 11.846 4.632 14 6.414 14H15a1 1 0 000-2H6.414l.21-2H15a1 1 0 00.993-.86l.666-3.333A1 1 0 0015 5H4.23l-.38-1.522A1 1 0 002.896 2H3zM16 16.5a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0zM6.5 18a1.5 1.5 0 100-3 1.5 1.5 0 000 3z"></path>
          </svg>
          <span>{{ isAvailable ? 'Add to Cart' : 'Out of Stock' }}</span>
        </button>
      </div>
    </div>
  `
};

window.ProductCard = ProductCard;
