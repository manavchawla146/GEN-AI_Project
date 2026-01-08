const PasswordReset = {
    setup() {
      const { ref, onMounted } = Vue;
      const { useRoute, useRouter } = VueRouter;
  
      const route = useRoute();
      const router = useRouter();
  
      const token = route.query.token || "";
      const loadingValidate = ref(true);
      const valid = ref(false);
      const password = ref("");
      const confirmPassword = ref("");
      const loading = ref(false);
      const message = ref("");
      const error = ref("");
  
      onMounted(async () => {
        if (!token) {
          error.value = "Missing token.";
          loadingValidate.value = false;
          return;
        }
  
        try {
          const res = await fetch(`http://127.0.0.1:5000/api/auth/validate-reset-token?token=${token}`);
          const data = await res.json();
  
          if (data.valid) {
            valid.value = true;
          } else {
            error.value = data.reason || "Invalid or expired link.";
          }
        } catch (err) {
          console.error("Error validating token:", err);
          error.value = "The reset link is invalid or has expired.";
        } finally {
          loadingValidate.value = false;
        }
      });
  
      const handleSubmit = async () => {
        error.value = "";
        message.value = "";
  
        if (password.value.length < 8) {
          error.value = "Password must be at least 8 characters long.";
          return;
        }
  
        if (password.value !== confirmPassword.value) {
          error.value = "Passwords do not match.";
          return;
        }
  
        loading.value = true;
        try {
          const response = await fetch("http://127.0.0.1:5000/api/auth/reset-password", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token, new_password: password.value }),
          });
  
          const data = await response.json();
          if (response.ok && data.success) {
            message.value = "Password updated successfully! Redirecting to login...";
            setTimeout(() => router.push("/login"), 2000);
          } else {
            error.value = data.message || "Failed to reset password.";
          }
        } catch (err) {
          console.error("Error resetting password:", err);
          error.value = "Server error. Please try again.";
        } finally {
          loading.value = false;
        }
      };
  
      return {
        token,
        loadingValidate,
        valid,
        password,
        confirmPassword,
        loading,
        message,
        error,
        handleSubmit,
      };
    },
  
    template: `
      <div class="min-h-screen flex items-center justify-center px-4 bg-gray-50" data-name="password-reset" data-file="components/PasswordReset.js">
        <div class="max-w-md w-full bg-white rounded-2xl shadow-xl p-8">
          <h2 class="text-2xl font-bold mb-4 text-center text-[var(--primary-color)]">Reset Your Password</h2>
  
          <div v-if="loadingValidate" class="text-center text-gray-500">
            Validating link...
          </div>
  
          <div v-else>
            <div v-if="!valid">
              <p class="text-center text-red-500 font-semibold">
                {{ error || 'Invalid or expired password reset link.' }}
              </p>
              <div class="text-center mt-6">
                <router-link to="/forgot-password" class="text-[var(--primary-color)] hover:underline">
                  Request new link
                </router-link>
              </div>
            </div>
  
            <form v-if="valid" @submit.prevent="handleSubmit" class="space-y-4">
              <div>
                <label class="block text-sm font-semibold mb-2">New Password</label>
                <input
                  v-model="password"
                  type="password"
                  required
                  placeholder="Enter new password"
                  class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:border-[var(--primary-color)]"
                />
              </div>
  
              <div>
                <label class="block text-sm font-semibold mb-2">Confirm New Password</label>
                <input
                  v-model="confirmPassword"
                  type="password"
                  required
                  placeholder="Re-enter new password"
                  class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:border-[var(--primary-color)]"
                />
              </div>
  
              <button type="submit" class="w-full btn-primary" :disabled="loading">
                {{ loading ? 'Saving...' : 'Save New Password' }}
              </button>
            </form>
  
            <p v-if="message" class="mt-4 text-green-600 text-center">{{ message }}</p>
            <p v-if="error && valid" class="mt-4 text-red-500 text-center">{{ error }}</p>
          </div>
        </div>
      </div>
    `,
  };
  
  export default PasswordReset;
  