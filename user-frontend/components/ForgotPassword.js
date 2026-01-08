const ForgotPassword = {
  setup() {
    const { ref } = Vue;
    const email = ref("");
    const loading = ref(false);
    const message = ref("");
    const error = ref("");

    const handleSubmit = async () => {
      error.value = "";
      message.value = "";

      if (!email.value) {
        error.value = "Please enter your email address.";
        return;
      }

      loading.value = true;
      try {
        const response = await fetch("http://127.0.0.1:5000/api/auth/forgot-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.value }),
        });

        const data = await response.json();
        if (response.ok && data.success) {
          message.value = data.message;
          error.value = "";
        } else {
          error.value = data.message || "Something went wrong. Please try again.";
          message.value = "";
        }
      } catch (err) {
        console.error("Error sending reset request:", err);
        error.value = "Unable to send request. Please try again later.";
      } finally {
        loading.value = false;
      }
    };

    return { email, loading, message, error, handleSubmit };
  },

  template: `
    <div class="min-h-screen flex items-center justify-center px-4 bg-gray-50" 
         data-name="forgot-password" 
         data-file="components/ForgotPassword.js">
      <div class="max-w-md w-full bg-white rounded-2xl shadow-xl p-8">
        <h2 class="text-2xl font-bold mb-4 text-center text-[var(--primary-color)]">
          Forgot your password?
        </h2>
        <p class="text-gray-500 mb-6 text-center">
          Enter your registered email address below, and we'll send you a link to reset your password.
        </p>

        <form @submit.prevent="handleSubmit" class="space-y-4">
          <div>
            <label class="block text-sm font-semibold mb-2">Email Address</label>
            <input
              v-model="email"
              type="email"
              required
              placeholder="you@example.com"
              class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:border-[var(--primary-color)]"
            />
          </div>

          <button
            type="submit"
            class="w-full btn-primary"
            :disabled="loading"
          >
            {{ loading ? 'Sending...' : 'Send Reset Link' }}
          </button>
        </form>

        <p v-if="message" class="mt-4 text-green-600 text-center">{{ message }}</p>
        <p v-if="error" class="mt-4 text-red-500 text-center">{{ error }}</p>

        <div class="text-center mt-6">
          <router-link to="/login" class="text-[var(--primary-color)] hover:underline">
            Back to Login
          </router-link>
        </div>
      </div>
    </div>
  `,
};

export default ForgotPassword;
