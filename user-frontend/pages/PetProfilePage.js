
const Notification = {
  props: ['message', 'type'],
  
  emits: ['onClose'],
  
  setup(props, { emit }) {
    const { ref, onMounted, onUnmounted } = Vue;

    const timer = ref(null);
    onMounted(() => {
      timer.value = setTimeout(() => {

        emit('onClose');
      }, 3000); 
    });
    
    onUnmounted(() => {
      clearTimeout(timer.value);
    });

    const bgColor = props.type === 'success' ? 'bg-green-600' : 'bg-red-600';

    const handleCloseClick = () => {
      emit('onClose');
    };

    return {
      bgColor,
      handleCloseClick,
    };
  },
  template: `
    <div 
      :class="['fixed bottom-4 right-4 z-[100] p-4 rounded-lg shadow-lg text-white animate-fade-in-up', bgColor]"
      role="alert"
    >
      <div class="flex items-center">
        <span class="flex-1">{{ message }}</span>
        <button @click="handleCloseClick" class="ml-4 font-bold">&times;</button>
      </div>
    </div>
  `,
};

// --- Page Constants ---
const BACKEND_URL = 'http://localhost:5000';
const DEFAULT_FORM = {
  name: '',
  pet_type: '',
  breed: '',
  date_of_birth: '',
  weight: '',
  gender: '',
  image_url: '',
  medical_conditions: '',
  dietary_restrictions: '',
  notes: '',
};
const DEFAULT_AVATAR = 'https://www.pngmart.com/files/23/Profile-PNG-Photo.png';

/**
 * Main Pet Profile Page Component
 */
const PetProfilePage = {
  components: {
    Notification,
  },
  setup() {
    const { ref, reactive, inject, onMounted, computed } = Vue;
    const { useRouter } = VueRouter;
    const router = useRouter();

    // --- Injected State ---
    const isLoggedIn = inject('isLoggedIn');
    const setIsLoggedIn = inject('setIsLoggedIn');

    // --- Page State ---
    const pets = ref([]);
    const showModal = ref(false);
    const editingPet = ref(null);
    const formData = reactive({ ...DEFAULT_FORM });
    const previewImage = ref(null);
    const petFileInputRef = ref(null);
    
    // --- Cart Panel State (Patch) ---
    const showCart = ref(false);

    // --- Professional State (Loading, Errors) ---
    const isLoadingPets = ref(false);
    const isSaving = ref(false);
    const isUploading = ref(false);
    const isDeletingId = ref(null);
    const notification = reactive({
      show: false,
      message: '',
      type: 'error', // 'success' or 'error'
    });

    // --- Computed Properties ---
    const modalTitle = computed(() => (editingPet.value ? 'Edit Pet Profile' : 'Add New Pet'));

    // --- Notification Helper ---
    const showNotification = (message, type = 'error') => {
      notification.message = message;
      notification.type = type;
      notification.show = true;
    };

    const closeNotification = () => {
      notification.show = false;
    };

    // --- API Logic (Refactored) ---
    const useApi = {
      getAuth() {
        const token = localStorage.getItem('token');
        const userStr = localStorage.getItem('user');
        
        if (!token || !userStr) {
          showNotification('Authentication info missing. Please login again.', 'error');
          router.push('/login');
          return null;
        }

        try {
          const user = JSON.parse(userStr);
          const userId = user.id || user.user_id;
          if (!userId) throw new Error('User ID not found.');
          return { token, userId };
        } catch (e) {
          console.error('Error parsing user from localStorage:', e);
          showNotification('Invalid user session. Please login again.', 'error');
          router.push('/login');
          return null;
        }
      },

      async fetch(endpoint, options = {}) {
        const auth = this.getAuth();
        if (!auth) return { data: null, error: 'Authentication Failed' };

        const defaultHeaders = {
          Authorization: `Bearer ${auth.token}`,
        };

        if (options.body && !(options.body instanceof FormData)) {
          options.body = JSON.stringify(options.body);
          defaultHeaders['Content-Type'] = 'application/json';
        }

        try {
          const res = await fetch(`${BACKEND_URL}${endpoint}`, {
            ...options,
            headers: { ...defaultHeaders, ...options.headers },
          });

          const text = await res.text();
          let data;
          try {
            data = text ? JSON.parse(text) : {};
          } catch (e) {
            // Handle cases like 204 No Content which might have no body
            if (res.ok) return { data: {}, error: null };
            console.error('Invalid JSON response:', text);
            return { data: null, error: 'Invalid server response.' };
          }

          if (!res.ok) {
            return { data: null, error: data.error || data.message || 'An unknown error occurred.' };
          }

          return { data, error: null };
        } catch (err) {
          console.error('Network or fetch error:', err);
          return { data: null, error: err.message || 'Network error.' };
        }
      },
    };

    // --- Helper Functions ---
    const fullImageUrl = (url) => {
      if (!url) return DEFAULT_AVATAR;
      if (url.startsWith('http')) return url;
      // Add cache-busting query param
      const separator = url.includes('?') ? '&' : '?';
      return `${BACKEND_URL}${url}${separator}t=${Date.now()}`;
    };

    const resetForm = () => {
      Object.assign(formData, DEFAULT_FORM);
      editingPet.value = null;
      previewImage.value = null;
    };

    // --- Core Logic Functions ---
    const fetchPets = async () => {
      isLoadingPets.value = true;
      const auth = useApi.getAuth();
      if (!auth) return;

      const { data, error } = await useApi.fetch(`/api/users/${auth.userId}/pets`);

      if (error) {
        showNotification(error);
      } else {
        pets.value = (data.pets || []).map((pet) => ({
          ...pet,
          date_of_birth: pet.date_of_birth || '',
          weight: pet.weight || '',
          image_url: pet.image_url || DEFAULT_AVATAR,
        }));
      }
      isLoadingPets.value = false;
    };

    onMounted(() => {
      if (isLoggedIn.value) {
        fetchPets();
      } else {
        // This check can be useful if the token is stale but isLoggedIn is true
        const token = localStorage.getItem('token');
        if (!token) {
          showNotification('Please login first.', 'error');
          router.push('/login');
        } else {
           fetchPets();
        }
      }
    });

    const handleAddNew = () => {
      resetForm();
      showModal.value = true;
    };

    const handleEdit = (pet) => {
      resetForm();
      editingPet.value = { ...pet };
      Object.assign(formData, { ...pet });
      showModal.value = true;
    };

    const handleDelete = async (pet) => {
      if (!confirm(`Are you sure you want to delete ${pet.name}?`)) return;

      isDeletingId.value = pet.pet_id;
      const auth = useApi.getAuth();
      if (!auth) return;
      
      const { data, error } = await useApi.fetch(
        `/api/users/${auth.userId}/pets/${pet.pet_id}`, 
        { method: 'DELETE' }
      );

      if (error) {
        showNotification(error);
      } else {
        pets.value = pets.value.filter((p) => p.pet_id !== pet.pet_id);
        showNotification(data.message || 'Pet deleted successfully.', 'success');
      }
      isDeletingId.value = null;
    };

    const handleSave = async () => {
      isSaving.value = true;
      const auth = useApi.getAuth();
      if (!auth) return;

      const method = editingPet.value ? 'PUT' : 'POST';
      const endpoint = editingPet.value
        ? `/api/users/${auth.userId}/pets/${editingPet.value.pet_id}`
        : `/api/users/${auth.userId}/pets`;

      const payload = {
        ...formData,
        date_of_birth: formData.date_of_birth || null,
        weight: formData.weight ? parseFloat(formData.weight) : null,
      };

      const { data, error } = await useApi.fetch(endpoint, {
        method,
        body: payload,
      });

      if (error) {
        showNotification(error);
      } else {
        showNotification(
          data.message || (editingPet.value ? 'Pet updated!' : 'Pet created!'),
          'success'
        );
        
        // Refresh pet list
        await fetchPets();
        
        // Always close and reset the form on a successful save
        showModal.value = false;
        resetForm();
      }
      isSaving.value = false;
    };

    const triggerPetFileInput = () => {
      petFileInputRef.value.value = null; // Clear previous selection
      petFileInputRef.value.click();
    };

    const handlePetFileChange = async (event) => {
      const file = event.target.files[0];
      if (!file || !editingPet.value) return;

      previewImage.value = URL.createObjectURL(file);
      isUploading.value = true;

      const auth = useApi.getAuth();
      if (!auth) return;

      const body = new FormData();
      body.append('file', file);

      const { data, error } = await useApi.fetch(
        `/api/users/${auth.userId}/pets/${editingPet.value.pet_id}/image`,
        {
          method: 'POST',
          body: body,
        }
      );

      if (error) {
        showNotification(error);
        previewImage.value = null; // Reset preview on error
      } else {
        const newImageUrl = data.image_url;
        formData.image_url = newImageUrl;
        
        // Find and update the pet in the main list
        const index = pets.value.findIndex(p => p.pet_id === editingPet.value.pet_id);
        if (index !== -1) {
          pets.value[index].image_url = newImageUrl;
        }
        editingPet.value.image_url = newImageUrl;

        showNotification('Pet image uploaded!', 'success');
        previewImage.value = null; // Clear preview on success
      }
      isUploading.value = false;
    };

    return {
      // State
      isLoggedIn,
      setIsLoggedIn,
      showModal,
      editingPet,
      pets,
      formData,
      previewImage,
      petFileInputRef,
      showCart,

      // Load/Error State
      isLoadingPets,
      isSaving,
      isUploading,
      isDeletingId,
      notification,
      
      // Computed
      modalTitle,

      // Handlers
      handleAddNew,
      handleEdit,
      handleDelete,
      handleSave,
      triggerPetFileInput,
      handlePetFileChange,
      closeNotification,

      // Helpers
      fullImageUrl,
    };
  },

  template: `
    <Notification 
      v-if="notification.show"
      :message="notification.message"
      :type="notification.type"
      @onClose="closeNotification"
    />

    <div class="flex flex-col min-h-screen bg-gray-50">
      <Header 
        :isLoggedIn="isLoggedIn" 
        @setIsLoggedIn="setIsLoggedIn" 
        @cartClick="showCart = true"
      />

      <CartPanel :isOpen="showCart" :onClose="() => (showCart = false)" @close="showCart = false" />

      <main class="container mx-auto px-4 py-8 max-w-6xl flex-1">
        <div class="flex flex-col md:flex-row justify-between items-center mb-8 gap-4">
          <h1 class="text-3xl font-bold text-[var(--text-dark)]">Your Pets</h1>
          <button 
            @click="handleAddNew" 
            class="bg-[var(--primary-color)] text-white px-6 py-3 rounded-lg font-semibold shadow-md hover:bg-[var(--primary-dark)] transition-all duration-300"
            :disabled="isLoadingPets"
          >
            <i class="fas fa-plus mr-2"></i> Add New Pet
          </button>
        </div>

        <div v-if="isLoadingPets" class="text-center py-20">
          <i class="fas fa-paw fa-spin fa-3x text-[var(--primary-color)]"></i>
          <p class="text-[var(--text-light)] mt-4">Loading your furry friends...</p>
        </div>

        <div v-else-if="!isLoadingPets && pets.length === 0" class="text-center py-20 bg-white rounded-lg shadow">
          <i class="fas fa-cat fa-3x text-[var(--text-light)] mb-4"></i>
          <h3 class="text-xl font-semibold text-[var(--text-dark)]">No pets added yet</h3>
          <p class="text-[var(--text-light)] my-4">Get started by adding your first pet profile.</p>
          <button @click="handleAddNew" class="bg-[var(--secondary-color)] text-white px-6 py-3 rounded-lg font-semibold hover:bg-[var(--secondary-dark)] transition-all">
            Add Your First Pet
          </button>
        </div>

        <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <div 
            v-for="pet in pets" 
            :key="pet.pet_id" 
            class="bg-white rounded-lg shadow-lg overflow-hidden transition-all duration-300 hover:shadow-xl"
          >
            <img 
              :src="fullImageUrl(pet.image_url)" 
              alt="Pet Picture" 
              class="w-full h-56 object-cover" 
            />
            <div class="p-6">
              <h3 class="text-2xl font-bold text-[var(--primary-color)] mb-4">{{ pet.name }}</h3>
              <div class="space-y-2 text-sm text-[var(--text-dark)] mb-6">
                <p><strong class="w-28 inline-block">Type:</strong> {{ pet.pet_type }}</p>
                <p><strong class="w-28 inline-block">Breed:</strong> {{ pet.breed }}</p>
                <p><strong class="w-28 inline-block">Gender:</strong> {{ pet.gender }}</p>
                <p><strong class="w-28 inline-block">DOB:</strong> {{ pet.date_of_birth || 'N/A' }}</p>
                <p><strong class="w-28 inline-block">Weight:</strong> {{ pet.weight ? pet.weight + ' kg' : 'N/A' }}</g></p>
                
                <details class="group">
                  <summary class="font-semibold cursor-pointer text-[var(--secondary-color)]">More Info</summary>
                  <div class="mt-2 pl-2 border-l-2 border-[var(--secondary-color)] space-y-2">
                    <p><strong class="w-32 inline-block">Medical:</strong> {{ pet.medical_conditions || 'None' }}</p>
                    <p><strong class="w-32 inline-block">Diet:</strong> {{ pet.dietary_restrictions || 'None' }}</p>
                    <p><strong class="w-32 inline-block">Notes:</strong> {{ pet.notes || 'None' }}</p>
                  </div>
                </details>

              </div>
              <div class="flex space-x-2">
                <button 
                  @click="handleEdit(pet)" 
                  class="flex-1 bg-[var(--secondary-color)] text-white px-4 py-2 rounded-lg font-semibold hover:bg-[var(--secondary-dark)] transition-all"
                  :disabled="isDeletingId"
                >
                  <i class="fas fa-pen mr-1"></i> Edit
                </button>
                <button 
                  @click="handleDelete(pet)" 
                  class="flex-1 bg-red-500 text-white px-4 py-2 rounded-lg font-semibold hover:bg-red-600 transition-all flex justify-center items-center"
                  :disabled="isDeletingId"
                >
                  <span v-if="isDeletingId === pet.pet_id">
                    <i class="fas fa-spinner fa-spin"></i>
                  </span>
                  <span v-else>
                    <i class="fas fa-trash mr-1"></i> Delete
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>

      <div v-if="showModal" class="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4 backdrop-blur-sm">
        <div class="bg-white rounded-lg shadow-2xl p-6 md:p-8 max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto" @click.stop>
          <div class="flex justify-between items-center mb-6">
            <h2 class="text-2xl font-bold text-[var(--text-dark)]">{{ modalTitle }}</h2>
            <button @click="showModal = false" class="text-gray-400 hover:text-gray-600 text-2xl">&times;</button>
          </div>

          <div class="flex items-center space-x-4 mb-6">
            <div class="relative">
              <img 
                :src="previewImage || fullImageUrl(formData.image_url)" 
                alt="Pet Preview" 
                class="w-24 h-24 rounded-full object-cover border-4 border-gray-200" 
              />
              <div v-if="isUploading" class="absolute inset-0 bg-black bg-opacity-50 rounded-full flex items-center justify-center">
                <i class="fas fa-spinner fa-spin text-white fa-2x"></i>
              </div>
            </div>
            <div>
              <button 
                @click.prevent="triggerPetFileInput" 
                class="bg-[var(--secondary-color)] text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-[var(--secondary-dark)] transition-all"
                :disabled="!editingPet || isUploading"
                :title="!editingPet ? 'Save pet info before uploading image' : 'Upload a picture'"
              >
                {{ isUploading ? 'Uploading...' : (editingPet ? 'Change Picture' : 'Add Picture') }}
              </button>
              <input 
                type="file" 
                ref="petFileInputRef" 
                @change="handlePetFileChange" 
                accept="image/*" 
                class="hidden" 
              />
              <p v-if="!editingPet" class="text-red-500 text-xs mt-1">
                Save pet info first to enable image uploads.
              </p>
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input type="text" v-model="formData.name" placeholder="Pet Name" class="w-full border rounded-lg p-3" required />
            <input type="text" v-model="formData.pet_type" placeholder="Animal Type (Dog/Cat)" class="w-full border rounded-lg p-3" />
            <input type="text" v-model="formData.breed" placeholder="Breed" class="w-full border rounded-lg p-3" />
            <input type="date" v-model="formData.date_of_birth" placeholder="Date of Birth" class="w-full border rounded-lg p-3" />
            <input type="number" step="0.01" v-model="formData.weight" placeholder="Weight (kg)" class="w-full border rounded-lg p-3" />
            <select v-model="formData.gender" class="w-full border rounded-lg p-3 bg-white">
              <option value="">Select Gender</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
            </select>
            <textarea v-model="formData.medical_conditions" placeholder="Medical Conditions" class="w-full border rounded-lg p-3 md:col-span-2" rows="2"></textarea>
            <textarea v-model="formData.dietary_restrictions" placeholder="Dietary Restrictions" class="w-full border rounded-lg p-3 md:col-span-2" rows="2"></textarea>
            <textarea v-model="formData.notes" placeholder="Additional Notes" class="w-full border rounded-lg p-3 md:col-span-2" rows="3"></textarea>
          </div>

          <div class="flex flex-col md:flex-row space-y-2 md:space-y-0 md:space-x-4 mt-6">
            <button 
              @click="handleSave" 
              class="flex-1 bg-[var(--primary-color)] text-white px-6 py-3 rounded-lg font-semibold hover:bg-[var(--primary-dark)] transition-all flex justify-center items-center"
              :disabled="isSaving"
            >
              <span v-if="isSaving">
                <i class="fas fa-spinner fa-spin mr-2"></i> Saving...
              </span>
              <span v-else>
                <i class="fas fa-save mr-2"></i> Save
              </span>
            </button>
            <button 
              @click="showModal = false" 
              class="flex-1 bg-gray-200 text-[var(--text-dark)] px-6 py-3 rounded-lg font-semibold hover:bg-gray-300 transition-all"
              :disabled="isSaving"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>

      <Footer />
    </div>
  `,
};

window.PetProfilePage = PetProfilePage;