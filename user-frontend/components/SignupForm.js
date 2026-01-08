const SignupForm = {
  setup() {
    const { reactive, ref, inject, onMounted } = Vue;
    const { useRouter } = VueRouter;

    const router = useRouter();
    const setIsLoggedIn = inject('setIsLoggedIn');

    const formData = reactive({
      fullName: '',
      email: '',
      password: '',
      confirmPassword: ''
    });
    const showPassword = ref(false);
    const agreedToTerms = ref(false);

    async function handleGoogleCallback(response) {
      console.log("Google Sign-Up response:", response);
      try {
        const res = await fetch('http://127.0.0.1:5000/api/auth/google-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ credential: response.credential })
        });
        const data = await res.json();
        if (res.ok) {

          window.Auth.setToken(data.access_token);
          window.Auth.setUser(data.user);
          setIsLoggedIn(true);

          const redirect = localStorage.getItem('redirect_after_login');
          if (redirect) {
            localStorage.removeItem('redirect_after_login');
            router.push(redirect);
          } else {
            router.push('/');
          }
          alert('Google Signup successful!');
        } else {
          alert(data.error || 'Google signup failed.');
        }
      } catch (err) {
        console.error("Google signup fetch error:", err);
        alert('Error connecting to server for Google signup.');
      }
    }

    onMounted(() => {
      try {
        google.accounts.id.initialize({
 
          client_id: '279621053408-5n2nqrsj3jdfuchna1qlhshve193a4vh.apps.googleusercontent.com',
          callback: handleGoogleCallback
        });
        google.accounts.id.renderButton(
          document.getElementById('google-signin-button-signup'),
          { theme: 'outline', size: 'large', type: 'standard', width: '300' }
        );
      } catch (e) {
        console.error("Google GSI client failed to initialize:", e);
      }
    });

    const handleSubmit = async () => {
      if (formData.password !== formData.confirmPassword) {
        alert('Passwords do not match!');
        return;
      }
      if (!agreedToTerms.value) {
        alert('Please agree to terms and conditions');
        return;
      }

      try {
        const response = await fetch('http://127.0.0.1:5000/api/auth/signup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fullName: formData.fullName.trim(),
            email: formData.email.trim(),
            password: formData.password
          })
        });

        const data = await response.json().catch(() => ({}));

        if (response.ok) {
        
          if (data.access_token || data.token) {
            window.Auth.setToken(data.access_token || data.token);
          }
          if (data.user) {
            window.Auth.setUser(data.user);
          }
          setIsLoggedIn(true);

          const redirect = localStorage.getItem('redirect_after_login');
          if (redirect) {
            localStorage.removeItem('redirect_after_login');
            router.push(redirect);
          } else {
            router.push('/');
          }

          alert('Signup successful!');
        } else {
          alert(data.error || data.message || 'Signup failed. Please try again.');
        }
      } catch (error) {
        console.error('Signup error:', error);
        alert('Something went wrong. Please try again.');
      }
    };
    

    return {
      formData,
      showPassword,
      agreedToTerms,
      handleSubmit,
     
    };
  },

  template: `
    <div class="min-h-screen flex items-center justify-center px-4 py-12" data-name="signup-form" data-file="components/SignupForm.js">
      <div class="max-w-md w-full">
        <div class="text-center mb-8">
          <router-link to="/" class="text-4xl font-bold text-[var(--primary-color)]">Pettry 🐾</router-link>
          <h2 class="text-3xl font-bold mt-6 mb-2">Create Account</h2>
          <p class="text-[var(--text-light)]">Join us to get premium pet products</p>
        </div>

        <div class="bg-white rounded-2xl shadow-xl p-8">
          
          <!-- *** MODIFICATION: Replaced button with Google's div *** -->
          <div class="w-full flex items-center justify-center mb-6">
            <div id="google-signin-button-signup"></div>
          </div>
          <!-- ****************************************************** -->

          <div class="flex items-center my-6">
            <div class="flex-1 border-t border-gray-300"></div>
            <span class="px-4 text-[var(--text-light)] text-sm">OR</span>
            <div class="flex-1 border-t border-gray-300"></div>
          </div>

          <form @submit.prevent="handleSubmit" class="space-y-4">
            <div>
              <label class="block text-sm font-semibold mb-2">Full Name</label>
              <input type="text" v-model="formData.fullName" required placeholder="John Doe" class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:border-[var(--primary-color)]"/>
            </div>

            <div>
              <label class="block text-sm font-semibold mb-2">Email Address</label>
              <input type="email" v-model="formData.email" required placeholder="your@email.com" class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:border-[var(--primary-color)]"/>
            </div>

            <div>
              <label class="block text-sm font-semibold mb-2">Password</label>
              <div class="relative">
                <input :type="showPassword ? 'text' : 'password'" v-model="formData.password" required placeholder="Create a password" class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:border-[var(--primary-color)]"/>
                <button type="button" @click="showPassword = !showPassword" class="absolute right-3 top-1/2 -translate-y-1/2">
                  <div :class="['text-xl text-gray-400', showPassword ? 'icon-eye-off' : 'icon-eye']"></div>
                </button>
              </div>
            </div>

            <div>
              <label class="block text-sm font-semibold mb-2">Confirm Password</label>
              <input :type="showPassword ? 'text' : 'password'" v-model="formData.confirmPassword" required placeholder="Confirm your password" class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:border-[var(--primary-color)]"/>
            </div>

            <label class="flex items-start">
              <input type="checkbox" v-model="agreedToTerms" class="mt-1 mr-2"/>
              <span class="text-sm text-[var(--text-light)]">
                I agree to the <router-link to="/terms" class="text-[var(--primary-color)]">Terms and Conditions</router-link>
                and <router-link to="/privacy" class="text-[var(--primary-color)]">Privacy Policy</router-link>
              </span>
            </label>

            <button type="submit" class="w-full btn-primary">Create Account</button>
          </form>

          <p class="text-center mt-6 text-[var(--text-light)]">
            Already have an account? <router-link to="/login" class="text-[var(--primary-color)] font-semibold hover:underline">Login</router-link>
          </p>
        </div>
      </div>
    </div>
  `
};