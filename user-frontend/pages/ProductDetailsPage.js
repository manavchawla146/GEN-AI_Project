const ProductDetailsPage = {
  setup() {
    const { ref, reactive, inject, onMounted, computed } = Vue;
    const route = VueRouter.useRoute();
    const router = VueRouter.useRouter();

    // --- Auth helpers ---
    const getToken = () =>
      (window.Auth && typeof window.Auth.getToken === "function")
        ? window.Auth.getToken()
        : (localStorage.getItem("access_token") || localStorage.getItem("token") || null);

    const getCurrentUser = () => {
      try {
        return JSON.parse(localStorage.getItem("user") || "null");
      } catch {
        return null;
      }
    };

    const isLoggedIn = inject("isLoggedIn");
    const setIsLoggedIn = inject("setIsLoggedIn");

    // --- State ---
    const product = ref(null);
    const loadingProduct = ref(true);
    const productError = ref("");
    const quantity = ref(1);
    const showCart = ref(false);

    // --- Reviews state ---
    const reviews = ref([]);
    const reviewsLoading = ref(false);
    const reviewsError = ref("");
    const avgRating = ref(0);
    const reviewCount = ref(0);

    const reviewForm = reactive({ rating: 5, comment: "" });
    const submittingReview = ref(false);
    const editingReviewId = ref(null);
    const userExistingReview = ref(null);

    const currentUser = computed(() => getCurrentUser());
    const userId = computed(() => currentUser.value?.user_id ?? currentUser.value?.id ?? null);

    const resolveImage = window.resolveImage || ((u) => u || "/assets/no-image.png");

    async function fetchProduct() {
      loadingProduct.value = true;
      productError.value = "";
      try {
        const id = route.params.id;
        if (!id) throw new Error("Missing product id.");
        const res = await fetch(`${window.STATIC_BASE}/api/products/${id}`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || "Product not found");
        product.value = data.product ?? data;

        if (product.value?.avg_rating != null) avgRating.value = Number(product.value.avg_rating) || 0;
        if (product.value?.review_count != null) reviewCount.value = Number(product.value.review_count) || 0;

        // ensure quantity does not exceed stock
        const s = Number.isFinite(Number(product.value?.stock)) ? Math.max(0, parseInt(product.value.stock, 10)) : 0;
        if (quantity.value > s) quantity.value = Math.max(1, s);
      } catch (err) {
        productError.value = err.message || "Failed to load product";
      } finally {
        loadingProduct.value = false;
      }
    }

    async function fetchReviews() {
      reviewsLoading.value = true;
      reviewsError.value = "";
      try {
        const id = route.params.id;
        if (!id) throw new Error("Missing product id.");
        const res = await fetch(`${window.STATIC_BASE}/api/products/${id}/reviews`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          reviews.value = [];
          return;
        }

        const raw = Array.isArray(data) ? data : data.reviews ?? data.items ?? [];
        reviews.value = raw.map(r => ({
          id: r.id ?? r.review_id ?? r.reviewId,
          user_id: r.user_id ?? r.userId ?? (r.user && (r.user.user_id ?? r.user.id)) ?? null,
          user_name: r.user_name ?? r.user?.full_name ?? r.user?.name ?? r.user?.email ?? "Anonymous",
          rating: Number(r.rating ?? r.stars ?? 0),
          comment: r.comment ?? r.content ?? r.body ?? "",
          created_at: r.created_at ?? r.createdAt ?? r.date ?? "",
          is_verified_purchase: !!(r.is_verified_purchase ?? r.is_verified ?? r.verified)
        }));

        avgRating.value = Number(data.avg_rating ?? data.avgRating ?? (
          reviews.value.length ? (reviews.value.reduce((s, r) => s + (r.rating || 0), 0) / reviews.value.length) : 0
        )) || 0;

        reviewCount.value = Number(data.count ?? data.total ?? reviews.value.length) || reviews.value.length;

        const uid = userId.value;
        userExistingReview.value = uid ? reviews.value.find(r => String(r.user_id) === String(uid)) ?? null : null;

        if (editingReviewId.value && !reviews.value.find(r => String(r.id) === String(editingReviewId.value))) {
          editingReviewId.value = null;
          reviewForm.rating = 5;
          reviewForm.comment = "";
        }
      } catch (err) {
        reviewsError.value = err.message || "Error loading reviews";
      } finally {
        reviewsLoading.value = false;
      }
    }

    async function submitReview() {
      const token = getToken();
      if (!token) {
        alert("Please login to submit a review");
        localStorage.setItem("redirect_after_login", `#/product-details/${route.params.id}`);
        router.push("/login");
        return;
      }

      if (!reviewForm.comment || reviewForm.comment.trim().length < 5) {
        alert("Please write a short comment (at least 5 characters).");
        return;
      }

      submittingReview.value = true;
      try {
        const id = route.params.id;
        const res = await fetch(`${window.STATIC_BASE}/api/products/${id}/reviews`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            rating: reviewForm.rating,
            comment: reviewForm.comment,
          }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || "Failed to submit review");

        await fetchReviews();
        reviewForm.rating = 5;
        reviewForm.comment = "";
        editingReviewId.value = null;
        alert("Review submitted successfully!");
      } catch (e) {
        alert(e.message || "Failed to submit review");
      } finally {
        submittingReview.value = false;
      }
    }

    function startEditReview(r) {
      if (!userId.value || String(r.user_id) !== String(userId.value)) {
        alert("You can only edit your own review.");
        return;
      }
      editingReviewId.value = r.id;
      reviewForm.rating = r.rating ?? 5;
      reviewForm.comment = r.comment ?? "";
    }

    async function deleteReview() {
      if (!confirm("Are you sure you want to delete your review?")) return;
      const token = getToken();
      if (!token) {
        alert("Please login to perform this action");
        router.push("/login");
        return;
      }

      try {
        const id = route.params.id;
        const res = await fetch(`${window.STATIC_BASE}/api/products/${id}/reviews/me`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || "Failed to delete review");

        await fetchReviews();
        alert("Review deleted!");
      } catch (err) {
        alert(err.message || "Error deleting review");
      }
    }

    // get current qty of this product in cart (best-effort)
    const getCurrentCartQty = async (productId, token) => {
      try {
        const res = await fetch(`${window.STATIC_BASE}/api/cart`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (!res.ok) return 0;
        const data = await res.json().catch(()=>({}));
        const raw = Array.isArray(data) ? data : (data.items || data.cart || data.cart_items || []);
        for (const i of raw) {
          const pid = i.productId ?? i.product_id ?? i.id ?? (i.product && (i.product.product_id ?? i.product.id));
          const qty = i.quantity ?? i.qty ?? 0;
          if (String(pid) === String(productId)) return Number(qty) || 0;
        }
        return 0;
      } catch {
        return 0;
      }
    };

    async function handleAddToCart() {
      const token = getToken();
      if (!token) {
        alert("Login required");
        localStorage.setItem("redirect_after_login", `#/product-details/${route.params.id}`);
        router.push("/login");
        return;
      }

      // refresh latest product to get latest stock
      try {
        const id = route.params.id;
        const res = await fetch(`${window.STATIC_BASE}/api/products/${id}`);
        const data = await res.json().catch(() => ({}));
        if (res.ok) product.value = data.product ?? data;
      } catch {}

      const stock = Number.isFinite(Number(product.value?.stock)) ? Math.max(0, parseInt(product.value.stock, 10)) : 0;
      if (stock <= 0) {
        alert("This product is out of stock.");
        return;
      }

      const desired = Math.max(1, Math.floor(quantity.value || 1));
      // get existing qty in cart and cap
      const existing = await getCurrentCartQty(product.value?.product_id ?? product.value?.id, token);
      const allowed = Math.max(0, stock - existing);
      if (allowed <= 0) {
        alert(`You already have ${existing} in cart and only ${stock} available.`);
        return;
      }
      const toAdd = Math.min(desired, allowed);
      if (toAdd !== desired) alert(`Only ${allowed} more can be added. Adding ${toAdd} instead.`);

      // reconcile first
      try {
        await fetch(`${window.STATIC_BASE}/api/cart/reconcile`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        }).catch(()=>{});
      } catch {}

      try {
        const res = await fetch(`${window.STATIC_BASE}/api/cart/add`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            product_id: product.value?.product_id ?? product.value?.id,
            quantity: toAdd,
          }),
        });
        const data = await res.json().catch(()=>({}));
        if (!res.ok) throw new Error(data.message || "Failed to add to cart");

        alert("Added to cart!");
        if (typeof window.refreshCartCount === "function") window.refreshCartCount();
        showCart.value = true;
      } catch (err) {
        if (err.message?.toLowerCase().includes("unauthor")) {
          window.Auth?.clearToken?.();
          setIsLoggedIn(false);
        }
        alert(err.message || "Failed to add to cart");
      }
    }

    const decQty = () => { quantity.value = Math.max(1, quantity.value - 1); };
    const incQty = () => {
      const stock = Number.isFinite(Number(product.value?.stock)) ? Math.max(0, parseInt(product.value.stock, 10)) : 0;
      if (quantity.value < stock) {
        quantity.value++;
      } else {
        quantity.value = stock;
        if (stock === 0) alert("Product is out of stock.");
        else alert(`Only ${stock} available.`);
      }
    };

    onMounted(async () => {
      await fetchProduct();
      await fetchReviews();
    });

    const displayCategory = () =>
      product.value?.category_name ?? product.value?.category ?? "Uncategorized";
    const displayPetType = () =>
      product.value?.pet_type ?? product.value?.petType ?? "General";
    const displayPrice = () =>
      product.value?.current_price ?? product.value?.price ?? 0;

    const stockMessage = computed(() => product.value?.stock_message ?? "");
    const stockKey = computed(() => product.value?.stock_status ?? "");
    const isAvailable = computed(() => !!product.value && Number(product.value?.stock ?? 0) > 0);

    const displayAvg = computed(() => {
      if (avgRating.value && avgRating.value > 0) return avgRating.value;
      if (product.value?.avg_rating != null) return Number(product.value.avg_rating) || 0;
      if (product.value?.rating != null) return Number(product.value.rating) || 0;
      return 0;
    });

    const filledAvgStars = computed(() => Math.round(displayAvg.value || 0));

    return {
      isLoggedIn,
      setIsLoggedIn,
      currentUser,
      userId,
      product,
      loadingProduct,
      productError,
      resolveImage,
      displayCategory,
      displayPetType,
      displayPrice,
      displayAvg,
      filledAvgStars,
      quantity,
      handleAddToCart,
      showCart,
      reviews,
      reviewsLoading,
      reviewsError,
      avgRating,
      reviewCount,
      reviewForm,
      submittingReview,
      editingReviewId,
      userExistingReview,
      submitReview,
      startEditReview,
      deleteReview,
      fetchReviews,
      stockMessage,
      stockKey,
      isAvailable,
      decQty,
      incQty
    };
  },

  template: `
    <div class="min-h-screen">
      <Header 
        :isLoggedIn="isLoggedIn" 
        @setIsLoggedIn="setIsLoggedIn" 
        @cartClick="showCart = true"
      />

      <CartPanel :isOpen="showCart" :onClose="() => (showCart = false)" @close="showCart = false" />

      <main class="container mx-auto px-4 py-8">
        <div v-if="loadingProduct" class="text-center py-10">Loading product…</div>
        <div v-else-if="productError" class="text-center text-red-500">{{ productError }}</div>

        <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-10">
          <div class="flex justify-center">
            <img :src="resolveImage(product.main_image_url || product.image)"
                 :alt="product.name"
                 class="rounded-lg bg-gray-200 w-full max-w-md object-cover" />
          </div>

          <div class="space-y-4">
            <h1 class="text-3xl font-semibold">{{ product.name }}</h1>

            <div class="flex items-center justify-between flex-wrap">
              <div>
                <h3 class="text-sm text-[var(--text-light)]">Category</h3>
                <div class="text-lg font-medium">{{ displayCategory() }}</div>
              </div>

              <div>
                <h3 class="text-sm text-[var(--text-light)]">Pet Type</h3>
                <div class="text-lg font-medium">{{ displayPetType() }}</div>
              </div>

              <div class="flex items-center mt-2">
                <div class="flex mr-2">
                  <div v-for="i in 5" :key="i"
                       :class="['icon-star', i <= filledAvgStars ? 'text-[var(--accent-color)]' : 'text-gray-300']"></div>
                </div>
                <div class="text-sm text-gray-500">
                  {{ displayAvg.toFixed ? displayAvg.toFixed(1) : displayAvg }} 
                  <span v-if="(product.review_count ?? reviewCount) !== undefined">
                    ({{ product.review_count ?? reviewCount }})
                  </span>
                </div>
              </div>
            </div>

            <div>
              <h2 class="text-base font-semibold mb-2">Description</h2>
              <p class="text-gray-700">{{ product.description || 'No description available.' }}</p>
            </div>

            <div class="flex items-center gap-4">
              <div>
                <div v-if="product.originalPrice" class="text-sm text-gray-400 line-through">₹{{ product.originalPrice }}</div>
                <div class="text-3xl font-bold text-[var(--primary-color)]">₹{{ displayPrice() }}</div>
              </div>
              <div v-if="product.discount" class="text-xs font-semibold text-red-500">-{{ product.discount }}%</div>

              <div v-if="stockMessage" class="ml-4 text-sm font-medium" :class="{
                'text-green-600': stockKey==='in_stock',
                'text-yellow-600': stockKey==='limited',
                'text-orange-600': stockKey==='low',
                'text-red-600': stockKey==='out_of_stock'
              }">
                {{ stockMessage }}
              </div>
            </div>

            <div class="flex items-center gap-4 mt-4">
              <div class="border rounded-lg flex items-center">
                <button @click="decQty" class="px-4 py-2">-</button>
                <span class="px-4 py-2 border-x">{{ quantity }}</span>
                <button @click="incQty" class="px-4 py-2">+</button>
              </div>

              <button @click="handleAddToCart" :disabled="!isAvailable" class="flex-1 bg-[var(--primary-color)] text-white px-6 py-3 rounded-lg font-semibold disabled:opacity-50 disabled:cursor-not-allowed">
                {{ isAvailable ? 'Add to Cart' : 'Out of Stock' }}
              </button>
            </div>
          </div>
        </div>

        <!-- Reviews -->
        <section class="mt-10">
          <h2 class="text-2xl font-bold mb-4">Customer Reviews</h2>

          <!-- not logged in note -->
          <div v-if="!isLoggedIn" class="text-gray-600 mb-6">
            <p>Login to write a review.</p>
          </div>

          <!-- logged-in: if user already reviewed & not editing -> show their review with edit/delete -->
          <div v-else-if="userExistingReview && !editingReviewId" class="bg-white p-4 rounded-lg shadow-sm mb-6">
            <div class="mb-2 text-sm text-gray-700">You have already reviewed this product. You can edit or delete your review.</div>

            <div class="mb-3">
              <div class="flex items-center mb-2">
                <div v-for="i in 5" :key="i" :class="['icon-star text-sm', i <= (userExistingReview.rating ?? 0) ? 'text-[var(--accent-color)]' : 'text-gray-300']"></div>
                <span class="ml-2 text-sm text-gray-500">({{ userExistingReview.rating }})</span>
                <span v-if="userExistingReview.is_verified_purchase" class="ml-2 text-xs text-green-600 font-semibold">⭐ Verified Purchase</span>
              </div>
              <p class="text-gray-700 mb-2">{{ userExistingReview.comment }}</p>
              <div class="text-sm text-gray-500 mb-1">{{ userExistingReview.created_at ? (new Date(userExistingReview.created_at)).toLocaleDateString() : '' }}</div>
            </div>

            <div class="flex items-center space-x-3">
              <button @click="startEditReview(userExistingReview)" class="px-4 py-2 border rounded text-sm">Edit</button>
              <button @click="deleteReview" class="px-4 py-2 border rounded text-sm text-red-500">Delete</button>
            </div>
          </div>

          <!-- show form only if user hasn't reviewed OR is editing -->
          <div v-else class="bg-white p-4 rounded-lg shadow-sm mb-6">
            <form @submit.prevent="submitReview" class="space-y-3">
              <div>
                <label class="block mb-1 font-semibold">Rating</label>
                <div class="flex space-x-2">
                  <button v-for="star in [1,2,3,4,5]" :key="star" type="button"
                          @click="reviewForm.rating = star"
                          :class="['text-2xl', star <= reviewForm.rating ? 'text-[var(--accent-color)]' : 'text-gray-300']">
                    ★
                  </button>
                </div>
              </div>

              <div>
                <label class="block mb-1 font-semibold">Review</label>
                <textarea v-model="reviewForm.comment" rows="4" class="w-full border rounded-lg p-3" required></textarea>
              </div>

              <div class="flex items-center space-x-3">
                <button type="submit" :disabled="submittingReview" class="bg-[var(--primary-color)] text-white px-4 py-2 rounded">
                  {{ submittingReview ? 'Submitting…' : (editingReviewId ? 'Update Review' : 'Submit Review') }}
                </button>

                <button v-if="editingReviewId" type="button" @click="() => { editingReviewId = null; reviewForm.rating = 5; reviewForm.comment = ''; }" class="px-4 py-2 border rounded">
                  Cancel
                </button>
              </div>
            </form>
          </div>

          <!-- Reviews list (exclude current user's review) -->
          <div v-if="reviewsLoading" class="text-gray-500">Loading reviews…</div>
          <div v-else-if="reviewsError" class="text-red-500">{{ reviewsError }}</div>

          <div v-else class="space-y-4">
            <div v-if="reviews.length === 0" class="text-gray-500">No reviews yet.</div>

            <div v-for="r in reviews.filter(rv => !userId || String(rv.user_id) !== String(userId))" :key="r.id" class="bg-white p-4 rounded-lg">
              <div class="flex items-center justify-between mb-2">
                <div class="font-semibold flex items-center">
                  {{ r.user_name }}
                  <span v-if="r.is_verified_purchase" class="ml-2 text-xs text-green-600 font-semibold">⭐ Verified Purchase</span>
                </div>
                <div class="text-sm text-gray-500">{{ r.created_at ? (new Date(r.created_at)).toLocaleDateString() : '' }}</div>
              </div>

              <div class="flex items-center mb-2">
                <div v-for="i in 5" :key="i" :class="['icon-star text-sm', i <= (r.rating ?? 0) ? 'text-[var(--accent-color)]' : 'text-gray-300']"></div>
              </div>

              <p class="text-gray-700 mb-3">{{ r.comment }}</p>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  `,
};

window.ProductDetailsPage = ProductDetailsPage;
