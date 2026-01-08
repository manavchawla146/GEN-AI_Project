const Header = {
  props: ['isLoggedIn', 'onCartClick'],
  emits: ['setIsLoggedIn', 'cartClick'],
  setup(props, { emit }) {
    const { ref, onMounted, onBeforeUnmount } = Vue;
    const { useRouter } = VueRouter;
    const router = useRouter();

    const showProfileMenu = ref(false);
    const profileMenuRef = ref(null);

    const cartCount = ref(window.__CART_COUNT__ || 0);

    const handleClickOutside = (event) => {
      if (profileMenuRef.value && !profileMenuRef.value.contains(event.target)) {
        showProfileMenu.value = false;
      }
    };

    const onCartUpdated = (e) => {
      try {
        const c = e && e.detail && typeof e.detail.count === 'number' ? e.detail.count : 0;
        cartCount.value = c;
      } catch {
        cartCount.value = 0;
      }
    };

    onMounted(() => {
      document.addEventListener('mousedown', handleClickOutside);
      window.addEventListener('cart-updated', onCartUpdated);
    });

    onBeforeUnmount(() => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('cart-updated', onCartUpdated);
    });

    const handleLogout = () => {
      try {
        if (window.Auth && typeof window.Auth.clearToken === 'function') {
          window.Auth.clearToken();
        } else {
          localStorage.removeItem('access_token');
          localStorage.removeItem('token');
        }
        if (window.Auth && typeof window.Auth.clearUser === 'function') {
          window.Auth.clearUser();
        } else {
          localStorage.removeItem('user');
        }

        localStorage.removeItem('redirect_after_login');

        emit('setIsLoggedIn', false);

        showProfileMenu.value = false;

        if (typeof window.refreshCartCount === 'function') window.refreshCartCount();

        alert('You have been logged out.');
        router.push('/');
      } catch (err) {
        console.error('Logout error', err);
        localStorage.removeItem('access_token');
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        emit('setIsLoggedIn', false);
        showProfileMenu.value = false;
        if (typeof window.refreshCartCount === 'function') window.refreshCartCount();
        router.push('/');
      }
    };

    return {
      showProfileMenu,
      profileMenuRef,
      handleLogout,
      cartCount
    };
  },

  template: `
    <header class="bg-white shadow-md sticky top-0 z-50" data-name="header" data-file="components/Header.js">
      <div class="container mx-auto px-4">
        <div class="flex items-center justify-between h-16">
          <div class="flex items-center space-x-8">
            <router-link to="/" class="text-2xl font-bold text-[var(--primary-color)]">
              Pettry 🐾
            </router-link>
            <nav class="hidden md:flex space-x-6">
              <router-link to="/" class="text-[var(--text-dark)] hover:text-[var(--primary-color)] transition-colors">
                Home
              </router-link>
              <router-link to="/help" class="text-[var(--text-dark)] hover:text-[var(--primary-color)] transition-colors">
                Help
              </router-link>
              <router-link to="/about" class="text-[var(--text-dark)] hover:text-[var(--primary-color)] transition-colors">
                About
              </router-link>
            </nav>
          </div>
          
          <div class="flex items-center space-x-4">
            <button @click="$emit('cartClick')" class="relative p-2 hover:bg-gray-100 rounded-full transition-colors">
              <div class="icon-shopping-cart text-xl text-[var(--text-dark)]"></div>
              <span v-if="cartCount > 0" class="absolute top-0 right-0 bg-[var(--primary-color)] text-white text-xs rounded-full w-5 h-5 flex items-center justify-center">
                {{ cartCount }}
              </span>
            </button>
            
            <div class="relative" ref="profileMenuRef">
              <button 
                @click="showProfileMenu = !showProfileMenu"
                class="p-2 hover:bg-gray-100 rounded-full transition-colors"
              >
                <div class="icon-user text-xl text-[var(--text-dark)]"></div>
              </button>
              
              <div v-if="showProfileMenu" class="absolute right-0 mt-2 w-48 bg-white rounded-lg shadow-lg py-2">
                <template v-if="!isLoggedIn">
                  <router-link to="/login" class="block px-4 py-2 hover:bg-gray-100">Login</router-link>
                  <router-link to="/signup" class="block px-4 py-2 hover:bg-gray-100">Signup</router-link>
                </template>
                <template v-else>
                  <router-link to="/profile" class="block px-4 py-2 hover:bg-gray-100">User Profile</router-link>
                  <router-link to="/pet-profile" class="block px-4 py-2 hover:bg-gray-100">Pet Profile</router-link>
                  <router-link to="/orders" class="block px-4 py-2 hover:bg-gray-100">My Orders</router-link>
                  <button 
                    @click="handleLogout"
                    class="block w-full text-left px-4 py-2 hover:bg-gray-100 text-red-600"
                  >
                    Logout
                  </button>
                </template>
              </div>
            </div>
          </div>
        </div>
      </div>
    </header>
  `
};

window.Header = Header;
