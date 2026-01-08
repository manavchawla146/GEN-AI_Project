const HomePage = {
  setup() {
    const { ref, inject, onMounted, computed } = Vue;
    const isLoggedIn = inject("isLoggedIn");
    const setIsLoggedIn = inject("setIsLoggedIn");

    const loggedIn = computed(() => {
      try {
        if (isLoggedIn && typeof isLoggedIn === "object" && "value" in isLoggedIn) {
          return Boolean(isLoggedIn.value);
        }
        if (typeof isLoggedIn === "function") {
          return Boolean(isLoggedIn());
        }
        return Boolean(isLoggedIn);
      } catch (e) {
        return false;
      }
    });

    const API_BASE = (window && (window.STATIC_BASE || window.API_BASE)) || "http://127.0.0.1:5000";

    const showVoiceAssistant = ref(false);
    const showCart = ref(false);

    const products = ref([]);
    const loading = ref(true);
    const error = ref("");

    const personalized = ref([]);
    const deals = ref([]);
    const vetRecommended = ref([]);
    const others = ref([]);

    // full buckets (shuffled so initial view is random)
    const personalizedAll = ref([]);
    const dealsAll = ref([]);
    const vetRecommendedAll = ref([]);
    const othersAll = ref([]);

    // user pet profiles (when logged in)
    const userPets = ref([]); // normalized array of pets (or [] if none)
    const petsLoading = ref(true);
    const petsError = ref("");

    // --- Reviews state ---
    const reviews = ref([]);
    const reviewsLoading = ref(true);
    const reviewsError = ref("");

    // ---------- Utilities ----------
    function parseTags(tagField) {
      if (!tagField && tagField !== 0) return [];
      try {
        if (Array.isArray(tagField)) {
          return tagField.map((t) => String(t).trim().toLowerCase()).filter(Boolean);
        }
        if (typeof tagField === "string") {
          const s = tagField.trim();
          if (s.startsWith("[") && s.endsWith("]")) {
            try {
              const parsed = JSON.parse(s);
              if (Array.isArray(parsed)) {
                return parsed.map((t) => String(t).trim().toLowerCase()).filter(Boolean);
              }
            } catch (e) { /* fallthrough */ }
          }
          return s.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean);
        }
        return String(tagField).split(",").map((t) => t.trim().toLowerCase()).filter(Boolean);
      } catch (e) {
        return [];
      }
    }

    function escapeRegExp(string) {
      return String(string).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }

    function buildTokensFromPet(pet) {
      if (!pet) return [];
      const tokens = [];

      if (pet.pet_type) tokens.push(String(pet.pet_type).trim());
      if (pet.petType) tokens.push(String(pet.petType).trim());

      if (pet.breed) tokens.push(String(pet.breed).trim());
      if (pet.name) tokens.push(String(pet.name).trim());
      if (pet.gender) tokens.push(String(pet.gender).trim());

      if (pet.medical_conditions) {
        if (Array.isArray(pet.medical_conditions)) {
          pet.medical_conditions.forEach((m) => m && tokens.push(String(m).trim()));
        } else {
          String(pet.medical_conditions)
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
            .forEach((s) => tokens.push(s));
        }
      }

      if (pet.dietary_restrictions) {
        if (Array.isArray(pet.dietary_restrictions)) {
          pet.dietary_restrictions.forEach((m) => m && tokens.push(String(m).trim()));
        } else {
          String(pet.dietary_restrictions)
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
            .forEach((s) => tokens.push(s));
        }
      }

      if (pet.notes) {
        String(pet.notes)
          .split(/[,\n.;|]/)
          .map((s) => s.trim())
          .filter(Boolean)
          .forEach((s) => tokens.push(s));
      }

      if (pet.weight || pet.weight === 0) {
        const w = Number(pet.weight);
        if (!Number.isNaN(w) && isFinite(w)) {
          tokens.push(String(w));
          tokens.push(`${w}kg`);
          tokens.push(`${w} kg`);
          if (w < 5) tokens.push("small");
          else if (w < 20) tokens.push("medium");
          else tokens.push("large");
        }
      }

      if (pet.date_of_birth) {
        try {
          const dob = new Date(pet.date_of_birth);
          if (!isNaN(dob.getTime())) {
            const now = new Date();
            let ageYears = now.getFullYear() - dob.getFullYear();
            const m = now.getMonth() - dob.getMonth();
            if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) ageYears--;
            if (ageYears < 0) ageYears = 0;
            tokens.push(String(ageYears));
            tokens.push(`${ageYears} year`);
            tokens.push(`${ageYears} years`);
            tokens.push(`${ageYears}-year`);
            if (ageYears < 1) {
              tokens.push("puppy");
              tokens.push("kitten");
              tokens.push("young");
            } else if (ageYears <= 2) {
              tokens.push("young");
            } else if (ageYears <= 7) {
              tokens.push("adult");
            } else {
              tokens.push("senior");
            }
          }
        } catch (e) { /* ignore */ }
      }

      return Array.from(new Set(tokens.map((t) => String(t).trim().toLowerCase()).filter(Boolean)));
    }

    function productMatchesTokens(product, tokens = []) {
      if (!product || !tokens || tokens.length === 0) return false;

      const tags = parseTags(product.tag_list || product.tags || product.tags_list || product.taglist || product.tagList);
      const textFields = [
        ...(tags || []),
        product.petType ? String(product.petType).toLowerCase() : (product.pet_type ? String(product.pet_type).toLowerCase() : ""),
        product.name ? String(product.name).toLowerCase() : "",
        product.title ? String(product.title).toLowerCase() : "",
        product.product_name ? String(product.product_name).toLowerCase() : "",
        product.productName ? String(product.productName).toLowerCase() : "",
        product.short_description ? String(product.short_description).toLowerCase() : (product.shortDescription ? String(product.shortDescription).toLowerCase() : ""),
        product.description ? String(product.description).toLowerCase() : "",
        product.category ? String(product.category).toLowerCase() : (product.category_name ? String(product.category_name).toLowerCase() : "")
      ];

      for (const tok of tokens) {
        if (!tok) continue;
        const lowerTok = String(tok).toLowerCase();

        if (tags.includes(lowerTok)) return true;
        if (textFields.some((f) => f && f.includes(lowerTok))) return true;

        try {
          const re = new RegExp(`\\b${escapeRegExp(lowerTok)}\\b`, "i");
          if (textFields.some((f) => f && re.test(f))) return true;
        } catch (e) {
          if (textFields.some((f) => f && f.includes(lowerTok))) return true;
        }

        if (/^\d+$/.test(lowerTok)) {
          if (textFields.some((f) => f && f.match(new RegExp(`\\b${lowerTok}\\b`)))) return true;
        }
      }

      return false;
    }

    function isDealProduct(prod) {
      try {
        const tags = parseTags(prod.tag_list || prod.tags || prod.tags_list || prod.taglist || prod.tagList);
        const dealCandidates = ["deal", "offer", "sale", "discount", "bestdeal", "bestoffer", "clearance", "% off", "off", "10%"];
        if (tags.some((t) => dealCandidates.some((c) => t.includes(c)))) return true;
        if (prod.is_on_sale === true || prod.discount === true) return true;
        if (typeof prod.discount === "number" && prod.discount > 0) return true;
        if (typeof prod.discount_price === "number" && (typeof prod.price === "number" ? prod.discount_price < prod.price : prod.discount_price < (prod.price_raw || 0))) return true;
        if (prod.discount && !isNaN(parseFloat(prod.discount)) && parseFloat(prod.discount) > 0) return true;
      } catch (e) { /* ignore */ }
      return false;
    }

    function isVetProduct(prod) {
      try {
        const tags = parseTags(prod.tag_list || prod.tags || prod.tags_list || prod.taglist || prod.tagList);
        const vetCandidates = ["vet", "veterin", "veterinary", "veterinarian", "vetrecommended", "recommended-by-vet"];
        if (tags.some((t) => vetCandidates.some((c) => t.includes(c)))) return true;
        if (prod.vet_recommended === true || prod.recommended_by_vet === true || prod.veterinary === true) return true;
      } catch (e) { /* ignore */ }
      return false;
    }

    // shuffle helper (Fisher-Yates)
    function shuffle(arr) {
      if (!Array.isArray(arr)) return [];
      const a = [...arr];
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    }

    function randomSubset(arr, size = 4) {
      if (!Array.isArray(arr)) return [];
      if (arr.length <= size) return arr;
      const shuffled = shuffle(arr);
      return shuffled.slice(0, size);
    }

    // categorizeProducts: fills both "All" buckets (shuffled) and the displayed limited buckets
    function categorizeProducts(allProducts = []) {
      const p = [];
      const d = [];
      const v = [];
      const o = [];

      const allTokens = [];
      const petTypesFromPets = new Set();
      for (const pet of userPets.value || []) {
        if (!pet) continue;
        const tokens = buildTokensFromPet(pet);
        tokens.forEach((t) => allTokens.push(t));
        if (pet.pet_type) petTypesFromPets.add(String(pet.pet_type).trim().toLowerCase());
        if (pet.petType) petTypesFromPets.add(String(pet.petType).trim().toLowerCase());
      }
      const normalizedTokens = Array.from(new Set(allTokens.filter(Boolean)));

      for (const prod of allProducts || []) {
        const prodPetTypeRaw = (prod.petType || prod.pet_type || "").toString().trim();
        const prodPetType = prodPetTypeRaw ? prodPetTypeRaw.toLowerCase() : "";

        let isPersonalized = false;

        if (prodPetType && petTypesFromPets.size > 0 && petTypesFromPets.has(prodPetType)) {
          isPersonalized = true;
        } else {
          if (!prodPetType) {
            if (normalizedTokens.length > 0 && productMatchesTokens(prod, normalizedTokens)) {
              isPersonalized = true;
            }
          } else {
            isPersonalized = false;
          }
        }

        if (!isPersonalized && (prod.personalized === true || prod.matches_pet === true)) {
          if (!prodPetType || (petTypesFromPets.size > 0 && petTypesFromPets.has(prodPetType))) {
            isPersonalized = true;
          }
        }

        const deal = isDealProduct(prod);
        const vet = isVetProduct(prod);

        if (isPersonalized) p.push(prod);
        else if (deal) d.push(prod);
        else if (vet) v.push(prod);
        else o.push(prod);
      }

      // set full (shuffled) buckets to be rendered — shuffle so initial visible 4 are random
      personalizedAll.value = shuffle(p);
      dealsAll.value = shuffle(d);
      vetRecommendedAll.value = shuffle(v);
      othersAll.value = shuffle(o);

      // preserve displayed slices if some code depends on them
      personalized.value = randomSubset(personalizedAll.value, 4);
      deals.value = randomSubset(dealsAll.value, 4);
      vetRecommended.value = randomSubset(vetRecommendedAll.value, 4);
      others.value = randomSubset(othersAll.value, 4);

      console.debug("[HomePage] categorizeProducts ->", {
        total: (allProducts && allProducts.length) || 0,
        personalized: p.length,
        deals: d.length,
        vetRecommended: v.length,
        others: o.length,
        shown: {
          personalized: personalized.value.length,
          deals: deals.value.length,
          vetRecommended: vetRecommended.value.length,
          others: others.value.length,
        }
      });
    }

    function normalizePetsResponse(respBody) {
      if (!respBody) return [];
      if (Array.isArray(respBody)) return respBody;
      if (Array.isArray(respBody.items)) return respBody.items;
      if (Array.isArray(respBody.pets)) return respBody.pets;
      if (Array.isArray(respBody.data)) return respBody.data;
      if (respBody.items && Array.isArray(respBody.items.data)) return respBody.items.data;
      if (respBody.data && Array.isArray(respBody.data.items)) return respBody.data.items;
      for (const k of Object.keys(respBody || {})) {
        if (Array.isArray(respBody[k])) return respBody[k];
      }
      return [];
    }

    function getStoredToken() {
      const keys = ["access_token", "accessToken", "token", "auth_token", "jwt"];
      for (const k of keys) {
        try {
          const v = localStorage.getItem(k);
          if (v) return v;
        } catch (e) { /* ignore */ }
      }
      return null;
    }

    async function fetchUserPetsRobust() {
      const base = API_BASE;

      const tryAuthHeader = async (token) => {
        try {
          const res = await fetch(`${base}/api/user/pets`, {
            headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
          });
          const body = await res.json().catch(() => null);
          console.debug("[HomePage] /api/user/pets (auth header) status:", res.status, "body:", body);
          if (res.ok) return normalizePetsResponse(body);
        } catch (e) {
          console.warn("[HomePage] auth-header fetch failed:", e);
        }
        return null;
      };

      try {
        const res = await fetch(`${base}/api/user/pets`, { credentials: "include", headers: { Accept: "application/json" } });
        const body = await res.json().catch(() => null);
        console.debug("[HomePage] /api/user/pets (credentials) status:", res.status, "body:", body);

        const normalizedFromCookie = normalizePetsResponse(body || {});
        if (res.ok && Array.isArray(normalizedFromCookie) && normalizedFromCookie.length > 0) {
          return normalizedFromCookie;
        }

        const token = getStoredToken();
        if (token) {
          const headerResult = await tryAuthHeader(token);
          if (Array.isArray(headerResult) && headerResult.length > 0) return headerResult;
        }

        if (Array.isArray(normalizedFromCookie)) return normalizedFromCookie;
        return [];
      } catch (err) {
        console.warn("[HomePage] fetchUserPetsRobust unexpected error:", err);
        const tokenAgain = getStoredToken();
        if (tokenAgain) {
          try {
            const r = await fetch(`${API_BASE}/api/user/pets`, { headers: { Authorization: `Bearer ${tokenAgain}`, Accept: "application/json" } });
            const b = await r.json().catch(() => null);
            console.debug("[HomePage] fallback auth-header status:", r.status, "body:", b);
            if (r.ok) return normalizePetsResponse(b);
          } catch (e2) { /* ignore */ }
        }
        return [];
      }
    }

    function hasAuthToken() {
      try {
        const keys = ["access_token","accessToken","token","auth_token","jwt"];
        for (const k of keys) {
          const v = localStorage.getItem(k);
          if (v) return true;
        }
      } catch (e) { /* ignore */ }
      try {
        if (document && document.cookie && document.cookie.length) return true;
      } catch (e) { /* ignore */ }
      return false;
    }

    const effectiveLoggedIn = computed(() => {
      try {
        if (loggedIn && typeof loggedIn === "object" && "value" in loggedIn && Boolean(loggedIn.value)) return true;
        if (typeof loggedIn === "function" && Boolean(loggedIn())) return true;
        if (Boolean(loggedIn)) return true;
      } catch (e) { /* ignore */ }
      return hasAuthToken();
    });

    const hasPets = computed(() => Array.isArray(userPets.value) && userPets.value.length > 0);

    function openCart() { showCart.value = true; }
    function closeCart() { showCart.value = false; }
    function openVoiceAssistant() { showVoiceAssistant.value = true; }
    function closeVoiceAssistant() { showVoiceAssistant.value = false; }

    onMounted(async () => {
      loading.value = true;
      petsLoading.value = true;

      let usedServerBuckets = false;

      // 1) Try server-side home_sections first (preferred)
      try {
        const hsRes = await fetch(`${API_BASE}/api/products/home_sections?limit=12`, { credentials: "include" });
        if (hsRes.ok) {
          const hsJson = await hsRes.json().catch(() => ({}));
          // Normalize keys from server response - keep arrays or empty arrays
          const persAll = Array.isArray(hsJson.personalized) ? hsJson.personalized : (Array.isArray(hsJson.personal) ? hsJson.personal : (Array.isArray(hsJson.personalized_products) ? hsJson.personalized_products : []));
          const dealsAllArr = Array.isArray(hsJson.deals) ? hsJson.deals : (Array.isArray(hsJson.deal) ? hsJson.deal : (Array.isArray(hsJson.offers) ? hsJson.offers : []));
          const vetAllArr = Array.isArray(hsJson.vetRecommended) ? hsJson.vetRecommended : (Array.isArray(hsJson.vet_recommended) ? hsJson.vet_recommended : (Array.isArray(hsJson.vet) ? hsJson.vet : []));
          const othersAllArr = Array.isArray(hsJson.others) ? hsJson.others : (Array.isArray(hsJson.other) ? hsJson.other : (Array.isArray(hsJson.other_products) ? hsJson.other_products : []));

          // shuffle server-side buckets so initial visible items are random
          personalizedAll.value = shuffle(persAll || []);
          dealsAll.value = shuffle(dealsAllArr || []);
          vetRecommendedAll.value = shuffle(vetAllArr || []);
          othersAll.value = shuffle(othersAllArr || []);

          // keep displayed slices too
          personalized.value = randomSubset(personalizedAll.value, 4);
          deals.value = randomSubset(dealsAll.value, 4);
          vetRecommended.value = randomSubset(vetRecommendedAll.value, 4);
          others.value = randomSubset(othersAll.value, 4);

          usedServerBuckets = true;

          if (effectiveLoggedIn.value) {
            try {
              const petsArr = await fetchUserPetsRobust();
              userPets.value = petsArr || [];
              // re-run categorize in case server buckets insufficient
              try { categorizeProducts(products.value || []); } catch (e) { /* ignore */ }
            } catch (e) {
              userPets.value = [];
              petsError.value = String(e);
            } finally {
              petsLoading.value = false;
            }
          } else {
            userPets.value = [];
            petsLoading.value = false;
          }
        }
      } catch (e) {
        usedServerBuckets = false;
      }

      // 2) If server buckets weren't used, fall back to client-side fetching and categorizing
      if (!usedServerBuckets) {
        try {
          if (effectiveLoggedIn.value) {
            const petsArr = await fetchUserPetsRobust();
            userPets.value = petsArr || [];
          } else {
            userPets.value = [];
          }
        } catch (e) {
          petsError.value = e.message || String(e);
          userPets.value = [];
        } finally {
          petsLoading.value = false;
        }

        try {
          const res = await fetch(`${API_BASE}/api/products`);
          const data = await res.json().catch(() => null);
          if (!res.ok) throw new Error((data && data.message) || "Failed to load products");
          const items = data && (data.items || data.products) ? (data.items || data.products) : (Array.isArray(data) ? data : []);
          products.value = items;
          categorizeProducts(products.value);
        } catch (e) {
          error.value = e.message || String(e);
        } finally {
          loading.value = false;
        }
      } else {
        try {
          const res2 = await fetch(`${API_BASE}/api/products`);
          const data2 = await res2.json().catch(() => null);
          const items2 = data2 && (data2.items || data2.products) ? (data2.items || data2.products) : (Array.isArray(data2) ? data2 : []);
          products.value = items2;
          try { categorizeProducts(products.value || []); } catch (e) { /* ignore */ }
        } catch (e) { /* ignore */ }
        loading.value = false;
      }

      // 3) fetch featured reviews (always run)
      try {
        reviewsLoading.value = true;
        const r = await fetch(`${API_BASE}/api/reviews/featured`);
        if (r.ok) {
          const json = await r.json().catch(() => null);
          if (json && Array.isArray(json.items)) reviews.value = json.items.slice(0, 6);
          else if (Array.isArray(json)) reviews.value = json.slice(0, 6);
          else reviews.value = [];
        } else {
          const j = await r.json().catch(() => ({}));
          throw new Error(j.message || "Failed to load reviews");
        }
      } catch (e) {
        reviewsError.value = e.message || String(e);
        reviews.value = [];
      } finally {
        reviewsLoading.value = false;
      }
    });

    const counts = computed(() => ({
      personalized: personalizedAll.value.length,
      deals: dealsAll.value.length,
      vetRecommended: vetRecommendedAll.value.length,
      others: othersAll.value.length,
    }));

    // Scroll helpers: scroll by visible container width (one viewport)
    function scrollLeft(sectionId) {
      const el = document.getElementById(sectionId);
      if (!el) return;
      const step = el.clientWidth || 320;
      el.scrollBy({ left: -step, behavior: "smooth" });
    }
    function scrollRight(sectionId) {
      const el = document.getElementById(sectionId);
      if (!el) return;
      const step = el.clientWidth || 320;
      el.scrollBy({ left: step, behavior: "smooth" });
    }

    return {
      // auth
      isLoggedIn,
      loggedIn,
      effectiveLoggedIn,
      setIsLoggedIn,
      // UI control
      showVoiceAssistant,
      showCart,
      openCart,
      closeCart,
      openVoiceAssistant,
      closeVoiceAssistant,
      // data + state
      loading,
      error,
      products,
      // displayed slices (kept)
      personalized,
      deals,
      vetRecommended,
      others,
      // full buckets (rendered)
      personalizedAll,
      dealsAll,
      vetRecommendedAll,
      othersAll,
      counts,
      reviews,
      reviewsLoading,
      reviewsError,
      userPets,
      petsLoading,
      petsError,
      hasPets,
      // scroll actions
      scrollLeft,
      scrollRight,
    };
  },

  template: `
    <div class="min-h-screen">
      <Header
        :isLoggedIn="isLoggedIn"
        @setIsLoggedIn="setIsLoggedIn"
        @cartClick="openCart"
      />

      <CartPanel :isOpen="showCart" @close="closeCart" />
      <SearchSection @voiceClick="openVoiceAssistant" />

      <main class="container mx-auto px-4 py-8">
        <div v-if="loading" class="text-center py-8">Loading products...</div>
        <div v-else-if="error" class="text-red-500 text-center">{{ error }}</div>

        <!-- 1) Personalized for your pet -->
        <section class="mb-10 relative">
          <div class="flex items-center justify-between mb-4">
            <h2 class="text-2xl font-semibold">Personalized For Your Pets</h2>
            <div class="text-sm text-gray-500" v-if="counts.personalized">Showing {{ counts.personalized }} results</div>
          </div>

          <div v-if="!loggedIn" class="rounded-lg border p-6 bg-gray-50 text-center">
            <p class="text-gray-700 mb-3">
              Please <router-link to="/login" class="text-blue-600 underline">Login</router-link> or
              <router-link to="/signup" class="text-blue-600 underline">Signup</router-link> to get personalised product recommendations for your pets.
            </p>
          </div>

          <div v-else-if="petsLoading" class="text-center py-4 text-gray-600">Checking your pets...</div>

          <div v-else-if="loggedIn && !hasPets" class="rounded-lg border p-6 bg-yellow-50 text-center">
            <p class="text-gray-700 mb-3">
              You haven't added any pets yet. <router-link to="/pet-profile" class="text-blue-600 underline">Add your pet profiles</router-link> to get the best product recommendations tailored to them.
            </p>
          </div>

          <div v-else-if="hasPets && personalizedAll.length === 0" class="rounded-lg border p-6 bg-gray-50 text-center">
            <p class="text-gray-700">Sorry, No products found based on your pets.</p>
          </div>

          <div v-else class="relative">
            <!-- arrows only shown when more than 4 items -->
            <button
              v-if="personalizedAll.length > 4"
              @click="scrollLeft('personalized-row')"
              class="absolute left-2 top-1/2 -translate-y-1/2 z-20 p-3 rounded-full bg-white shadow hover:bg-gray-100"
              aria-label="Scroll left"
            >
              <i class="fas fa-chevron-left"></i>
            </button>

            <button
              v-if="personalizedAll.length > 4"
              @click="scrollRight('personalized-row')"
              class="absolute right-2 top-1/2 -translate-y-1/2 z-20 p-3 rounded-full bg-white shadow hover:bg-gray-100"
              aria-label="Scroll right"
            >
              <i class="fas fa-chevron-right"></i>
            </button>

            <!-- Render the full (shuffled) bucket so swiping reveals 5th+ items -->
            <div id="personalized-row" class="flex overflow-x-auto scroll-smooth space-x-4 pb-4 py-2">
              <ProductCard
                v-for="(product, idx) in personalizedAll"
                :key="product.id || idx"
                :product="product"
                class="flex-shrink-0 w-1/2 sm:w-1/3 md:w-1/4"
              />
            </div>
          </div>
        </section>

        <!-- 2) Best deals and offers -->
        <section v-if="dealsAll.length" class="mb-10 relative">
          <div class="flex items-center justify-between mb-4">
            <h2 class="text-2xl font-semibold">Best Deals and Offers</h2>
            <div class="text-sm text-gray-500" v-if="counts.deals">Showing {{ counts.deals }} results</div>
          </div>

          <button
            v-if="dealsAll.length > 4"
            @click="scrollLeft('deals-row')"
            class="absolute left-2 top-1/2 -translate-y-1/2 z-20 p-3 rounded-full bg-white shadow hover:bg-gray-100"
            aria-label="Scroll left"
          >
            <i class="fas fa-chevron-left"></i>
          </button>
          <button
            v-if="dealsAll.length > 4"
            @click="scrollRight('deals-row')"
            class="absolute right-2 top-1/2 -translate-y-1/2 z-20 p-3 rounded-full bg-white shadow hover:bg-gray-100"
            aria-label="Scroll right"
          >
            <i class="fas fa-chevron-right"></i>
          </button>

          <div id="deals-row" class="flex overflow-x-auto scroll-smooth space-x-4 pb-4 py-2">
            <ProductCard
              v-for="(product, idx) in dealsAll"
              :key="product.id || idx"
              :product="product"
              class="flex-shrink-0 w-1/2 sm:w-1/3 md:w-1/4"
            />
          </div>
        </section>

        <!-- 3) Veterinary recommended products -->
        <section v-if="vetRecommendedAll.length" class="mb-10 relative">
          <div class="flex items-center justify-between mb-4">
            <h2 class="text-2xl font-semibold">Veterinary Recommended Products</h2>
            <div class="text-sm text-gray-500" v-if="counts.vetRecommended">Showing {{ counts.vetRecommended }} results</div>
          </div>

          <button
            v-if="vetRecommendedAll.length > 4"
            @click="scrollLeft('vet-row')"
            class="absolute left-2 top-1/2 -translate-y-1/2 z-20 p-3 rounded-full bg-white shadow hover:bg-gray-100"
            aria-label="Scroll left"
          >
            <i class="fas fa-chevron-left"></i>
          </button>
          <button
            v-if="vetRecommendedAll.length > 4"
            @click="scrollRight('vet-row')"
            class="absolute right-2 top-1/2 -translate-y-1/2 z-20 p-3 rounded-full bg-white shadow hover:bg-gray-100"
            aria-label="Scroll right"
          >
            <i class="fas fa-chevron-right"></i>
          </button>

          <div id="vet-row" class="flex overflow-x-auto scroll-smooth space-x-4 pb-4 py-2">
            <ProductCard
              v-for="(product, idx) in vetRecommendedAll"
              :key="product.id || idx"
              :product="product"
              class="flex-shrink-0 w-1/2 sm:w-1/3 md:w-1/4"
            />
          </div>
        </section>

        <!-- 4) Other pet products -->
        <section v-if="othersAll.length" class="mb-10 relative">
          <div class="flex items-center justify-between mb-4">
            <h2 class="text-2xl font-semibold">Other Featured Pet Products</h2>
            <div class="text-sm text-gray-500" v-if="counts.others">Showing {{ counts.others }} results</div>
          </div>

          <button
            v-if="othersAll.length > 4"
            @click="scrollLeft('others-row')"
            class="absolute left-2 top-1/2 -translate-y-1/2 z-20 p-3 rounded-full bg-white shadow hover:bg-gray-100"
            aria-label="Scroll left"
          >
            <i class="fas fa-chevron-left"></i>
          </button>
          <button
            v-if="othersAll.length > 4"
            @click="scrollRight('others-row')"
            class="absolute right-2 top-1/2 -translate-y-1/2 z-20 p-3 rounded-full bg-white shadow hover:bg-gray-100"
            aria-label="Scroll right"
          >
            <i class="fas fa-chevron-right"></i>
          </button>

          <div id="others-row" class="flex overflow-x-auto scroll-smooth space-x-4 pb-4 py-2">
            <ProductCard
              v-for="(product, idx) in othersAll"
              :key="product.id || idx"
              :product="product"
              class="flex-shrink-0 w-1/2 sm:w-1/3 md:w-1/4"
            />
          </div>
        </section>

        <!-- Reviews Section -->
        <section class="mt-16">
          <h2 class="text-3xl font-bold text-center mb-8">
            What Our Customers Says
          </h2>

          <div v-if="reviewsLoading" class="text-center text-gray-600">
            Loading reviews...
          </div>
          <div v-else-if="reviewsError" class="text-center text-red-500">
            {{ reviewsError }}
          </div>
          <div v-else>
            <div v-if="reviews.length === 0" class="text-gray-500 text-center">
              No reviews yet.
            </div>

            <div
              v-else
              class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
            >
              <ReviewCard
                v-for="(r, idx) in reviews"
                :key="r.id || idx"
                :review="r"
              />
            </div>
          </div>
        </section>

        <!-- FAQ Section -->
        <FAQSection />
      </main>

      <Footer />

      <VoiceAssistant
        v-if="showVoiceAssistant"
        @close="closeVoiceAssistant"
      />
    </div>
  `,
};
