const ProfilePage = {
  setup() {
    const { ref, reactive, inject, onMounted } = Vue;
    const router = VueRouter.useRouter();

    const isLoggedIn = inject("isLoggedIn");
    const setIsLoggedIn = inject("setIsLoggedIn");
    const showEditModal = ref(false);
    const loading = ref(false);
    const showCart = ref(false);

    const profile = ref({
      user_id: null,
      customer_code: "",
      full_name: "",
      email: "",
      phone: "",
      pincode: "",
      gender: "",
      city: "",
      state: "",
      country: "",
      is_active: true,
      profile_image: "https://www.pngmart.com/files/23/Profile-PNG-Photo.png"
    });

    const editData = reactive({ ...profile.value });
    const fileInputRef = ref(null);

    const rxPhone = /^\+?\d{7,15}$/;
    const rxPincode = /^\d{4,10}$/;
    const rxAlpha = /^[A-Za-z\s\-\&\.]{1,255}$/;

    const genderOptions = ["Male", "Female", "Other"];

    const toFullImageUrl = (relPath) => {
      if (!relPath) return profile.value.profile_image;
      if (relPath.startsWith("http")) return relPath;
      return `http://127.0.0.1:5000${relPath}`;
    };

    onMounted(async () => {
      const token = localStorage.getItem("token");
      if (!token) {
        alert("Please login first");
        router.push("/login");
        return;
      }
      loading.value = true;
      try {
        const res = await fetch("http://127.0.0.1:5000/api/user/profile", {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          alert(`Failed to fetch profile: ${err.error || res.statusText}`);
          loading.value = false;
          return;
        }
        const data = await res.json();
        const timestamp = Date.now();
        profile.value = {
          user_id: data.user_id ?? null,
          customer_code: data.customer_code ?? "",
          full_name: data.full_name ?? "",
          email: data.email ?? "",
          phone: data.phone ?? "",
          pincode: data.pincode ?? "",
          gender: data.gender ?? "",
          city: data.city ?? "",
          state: data.state ?? "",
          country: data.country ?? "",
          is_active: typeof data.is_active === "boolean" ? data.is_active : true,
          profile_image: data.profile_image
            ? toFullImageUrl(`${data.profile_image}?t=${timestamp}`)
            : profile.value.profile_image
        };
        Object.assign(editData, profile.value);
      } catch (err) {
        console.error(err);
        alert("Error connecting to server");
      } finally {
        loading.value = false;
      }
    });

    const openEditModal = () => {
      Object.assign(editData, profile.value);
      showEditModal.value = true;
    };

    const validatePayload = (payload) => {
      const errors = [];
      if (!payload.full_name || typeof payload.full_name !== "string" || !payload.full_name.trim()) {
        errors.push("Full name is required and must be a non-empty string.");
      } else if (/^\d+$/.test(payload.full_name.trim())) {
        errors.push("Full name cannot be numeric.");
      }
      if (!payload.phone || typeof payload.phone !== "string" || !rxPhone.test(payload.phone.trim())) {
        errors.push("Phone must be a valid number with optional + and 7–15 digits.");
      }
      if (payload.pincode && (typeof payload.pincode !== "string" || !rxPincode.test(payload.pincode.trim()))) {
        errors.push("Pincode must be 4–10 digits.");
      }
      if (payload.gender && !genderOptions.includes(payload.gender)) {
        errors.push("Gender must be one of: " + genderOptions.join(", "));
      }
      ["city", "state", "country"].forEach((f) => {
        const val = payload[f];
        if (val && typeof val === "string") {
          if (/^\d+$/.test(val.trim())) errors.push(`${f} cannot be numeric-only.`);
          else if (!rxAlpha.test(val.trim())) errors.push(`${f} has invalid characters.`);
        } else if (val && typeof val !== "string") {
          errors.push(`${f} must be a string.`);
        }
      });
      if (typeof payload.is_active !== "boolean") {
        errors.push("is_active must be boolean.");
      }
      return errors;
    };

    const handleSave = async () => {
      const token = localStorage.getItem("token");
      if (!token) {
        alert("Please login first");
        router.push("/login");
        return;
      }

      const payload = {
        full_name: String(editData.full_name ?? "").trim(),
        phone: String(editData.phone ?? "").trim(),
        pincode: String(editData.pincode ?? "").trim(),
        gender: String(editData.gender ?? "").trim(),
        city: String(editData.city ?? "").trim(),
        state: String(editData.state ?? "").trim(),
        country: String(editData.country ?? "").trim(),
        is_active: typeof editData.is_active === "boolean" ? editData.is_active : true
      };

      const errors = validatePayload(payload);
      if (errors.length) {
        alert("Please fix the following:\n\n" + errors.join("\n"));
        return;
      }

      loading.value = true;
      try {
        const res = await fetch("http://127.0.0.1:5000/api/user/profile", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify(payload)
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          alert(`Update failed: ${err.error || res.statusText}`);
          return;
        }
        profile.value = { ...profile.value, ...payload };
        alert("Profile updated successfully!");
        showEditModal.value = false;
      } catch (err) {
        console.error(err);
        alert("Error updating profile");
      } finally {
        loading.value = false;
      }
    };

    const triggerFileInput = () => fileInputRef.value && fileInputRef.value.click();

    const handleFileChange = async (event) => {
      const file = event.target.files?.[0];
      if (!file) return;

      try {
        if (editData.profile_image && editData.profile_image.startsWith("blob:")) {
          URL.revokeObjectURL(editData.profile_image);
        }
      } catch (_) {}

      editData.profile_image = URL.createObjectURL(file);

      const token = localStorage.getItem("token");
      if (!token) {
        alert("Please login first");
        router.push("/login");
        return;
      }

      const form = new FormData();
      form.append("file", file);

      loading.value = true;
      try {
        const res = await fetch("http://127.0.0.1:5000/api/user/profile/image", {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body: form
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          alert(`Image upload failed: ${err.error || res.statusText}`);
          return;
        }

        const data = await res.json();
        const timestamp = Date.now();
        const freshUrl = toFullImageUrl(`${data.profile_image_url}?t=${timestamp}`);
        profile.value.profile_image = freshUrl;
        editData.profile_image = freshUrl;

        alert("Profile image uploaded successfully!");
      } catch (err) {
        console.error(err);
        alert("Error uploading image");
      } finally {
        loading.value = false;
      }
    };

    return {
      isLoggedIn,
      setIsLoggedIn,
      showEditModal,
      loading,
      profile,
      editData,
      openEditModal,
      handleSave,
      fileInputRef,
      triggerFileInput,
      handleFileChange,
      genderOptions,
      showCart
    };
  },

  template: `
    <div class="min-h-screen flex flex-col bg-gray-50">
      <Header
        :isLoggedIn="isLoggedIn"
        @setIsLoggedIn="setIsLoggedIn"
        @cartClick="showCart = true"
      />

      <CartPanel :isOpen="showCart" @close="showCart = false" />

      <main class="container mx-auto px-4 py-10 flex-1">
        <div class="max-w-4xl mx-auto">
          <div class="bg-gradient-to-r from-white to-slate-50 rounded-xl shadow-lg overflow-hidden border border-gray-200">
            <div class="p-8 lg:p-10">
              <div class="flex items-center gap-6 mb-6">
                <div class="relative">
                  <img :src="profile.profile_image" alt="Profile" loading="lazy"
                    class="w-28 h-28 rounded-full object-cover ring-2 ring-[var(--primary-color)]" />
                </div>
                <div class="flex-1">
                  <h1 class="text-2xl lg:text-3xl font-extrabold leading-tight">{{ profile.full_name || 'Your Name' }}</h1>
                  <p class="mt-1 text-sm text-[var(--text-light)]">{{ profile.email }}</p>
                  <p class="mt-1 text-xs text-gray-500">Customer Code: <span class="font-medium">{{ profile.customer_code }}</span></p>
                </div>
                <div class="flex items-center space-x-3">
                  <button @click="openEditModal" class="inline-flex items-center gap-2 bg-[var(--primary-color)] text-white px-4 py-2 rounded-lg font-semibold shadow">
                    Edit Profile
                  </button>
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-gray-700">
                <div class="p-4 bg-white rounded-lg border border-gray-100">
                  <div class="text-xs text-gray-400">Phone</div>
                  <div class="mt-1 font-medium">{{ profile.phone || '-' }}</div>
                </div>
                <div class="p-4 bg-white rounded-lg border border-gray-100">
                  <div class="text-xs text-gray-400">Pincode</div>
                  <div class="mt-1 font-medium">{{ profile.pincode || '-' }}</div>
                </div>
                <div class="p-4 bg-white rounded-lg border border-gray-100">
                  <div class="text-xs text-gray-400">City</div>
                  <div class="mt-1 font-medium">{{ profile.city || '-' }}</div>
                </div>
                <div class="p-4 bg-white rounded-lg border border-gray-100">
                  <div class="text-xs text-gray-400">State</div>
                  <div class="mt-1 font-medium">{{ profile.state || '-' }}</div>
                </div>
                <div class="p-4 bg-white rounded-lg border border-gray-100">
                  <div class="text-xs text-gray-400">Country</div>
                  <div class="mt-1 font-medium">{{ profile.country || '-' }}</div>
                </div>
                <div class="p-4 bg-white rounded-lg border border-gray-100">
                  <div class="text-xs text-gray-400">Gender</div>
                  <div class="mt-1 font-medium">{{ profile.gender || '-' }}</div>
                </div>
              </div>

              <div class="mt-6 text-sm text-gray-500">Status: <span class="font-medium text-gray-700">{{ profile.is_active ? 'Active' : 'Inactive' }}</span></div>
            </div>
          </div>
        </div>
      </main>

      <transition name="fade">
        <div v-if="showEditModal" class="fixed inset-0 z-50 flex items-center justify-center">
          <div class="absolute inset-0 bg-black/50" @click="showEditModal = false"></div>
          <div class="relative bg-white rounded-xl shadow-2xl max-w-2xl w-full mx-4 p-6 max-h-[90vh] overflow-y-auto">
            <h2 class="text-xl font-bold mb-4">Edit Profile</h2>

            <div class="flex items-center gap-4 mb-6">
              <img :src="editData.profile_image" alt="Preview" class="w-16 h-16 rounded-full object-cover ring-1 ring-gray-200" />
              <div class="space-y-2">
                <button @click.prevent="triggerFileInput" class="px-3 py-2 rounded-lg bg-[var(--secondary-color)] text-white text-sm font-semibold">Change Picture</button>
                <input type="file" ref="fileInputRef" @change="handleFileChange" accept="image/*" class="hidden" />
              </div>
            </div>

            <div class="space-y-3">
              <input type="text" v-model="editData.full_name" placeholder="Full Name" class="w-full border rounded-lg p-3" />
              <input type="text" v-model="editData.phone" placeholder="Phone (+911234567890)" class="w-full border rounded-lg p-3" />
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input type="text" v-model="editData.pincode" placeholder="Pincode" class="w-full border rounded-lg p-3" />
                <select v-model="editData.gender" class="w-full border rounded-lg p-3">
                  <option value="">Select Gender</option>
                  <option v-for="g in genderOptions" :key="g" :value="g">{{ g }}</option>
                </select>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input type="text" v-model="editData.city" placeholder="City" class="w-full border rounded-lg p-3" />
                <input type="text" v-model="editData.state" placeholder="State" class="w-full border rounded-lg p-3" />
              </div>
              <input type="text" v-model="editData.country" placeholder="Country" class="w-full border rounded-lg p-3" />
            </div>

            <div class="mt-5 flex items-center gap-3">
              <button @click="handleSave" class="flex-1 bg-[var(--primary-color)] text-white rounded-lg px-4 py-2 font-semibold">Save</button>
              <button @click="showEditModal = false" class="flex-1 border rounded-lg px-4 py-2">Cancel</button>
            </div>
          </div>
        </div>
      </transition>

      <Footer class="w-full" />
    </div>
  `
};

window.ProfilePage = ProfilePage;
