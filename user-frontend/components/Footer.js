// components/Footer.js
const Footer = {
  setup() {
    const { ref } = Vue;

    const API_BASE = window.__API_BASE__ || "http://127.0.0.1:5000";

    const email = ref("");
    const loading = ref(false);
    const msg = ref("");
    const err = ref("");

    const isValidEmail = (e) => /\S+@\S+\.\S+/.test(e);

    const callApi = async (path, payload) => {
      const res = await fetch(`${API_BASE}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Request failed");
      return data;
    };

    const handleSubscribe = async () => {
      msg.value = ""; err.value = "";
      const v = email.value.trim().toLowerCase();
      if (!isValidEmail(v)) { err.value = "Please enter a valid email."; return; }
      loading.value = true;
      try {
        const res = await callApi("/api/subscribe", { email: v });
        msg.value = res.message || "Subscribed successfully.";
        email.value = "";
      } catch (e) { err.value = e.message; }
      finally { loading.value = false; }
    };

    const handleUnsubscribe = async () => {
      msg.value = ""; err.value = "";
      const v = email.value.trim().toLowerCase();
      if (!isValidEmail(v)) { err.value = "Please enter the same email."; return; }
      loading.value = true;
      try {
        const res = await callApi("/api/unsubscribe", { email: v });
        msg.value = res.message || "You've been unsubscribed.";
        email.value = "";
      } catch (e) { err.value = e.message; }
      finally { loading.value = false; }
    };

    return { email, loading, msg, err, handleSubscribe, handleUnsubscribe };
  },

  template: `
    <footer class="bg-[var(--text-dark)] text-white py-12" data-name="footer" data-file="components/Footer.js">
      <div class="container mx-auto px-4">
        <div class="grid grid-cols-1 md:grid-cols-4 gap-8 mb-8">
          <div>
            <h3 class="text-2xl font-bold mb-4">Pettry 🐾</h3>
            <p class="text-gray-400">Your trusted partner for premium pet products.</p>
          </div>
          
          <div>
            <h4 class="font-semibold mb-4">Quick Links</h4>
            <ul class="space-y-2">
              <li><router-link to="/" class="text-gray-400 hover:text-white">Home</router-link></li>
              <li><router-link to="/help" class="text-gray-400 hover:text-white">Help</router-link></li>
              <li><router-link to="/about" class="text-gray-400 hover:text-white">About</router-link></li>
            </ul>
          </div>
          
          <div>
            <h4 class="font-semibold mb-4">Legal</h4>
            <ul class="space-y-2">
              <li><router-link to="/privacy" class="text-gray-400 hover:text-white">Privacy Policy</router-link></li>
              <li><router-link to="/terms" class="text-gray-400 hover:text-white">Terms & Conditions</router-link></li>
              <li><router-link to="/help" class="text-gray-400 hover:text-white">Contact Us</router-link></li>
            </ul>
          </div>
          
          <div>
            <h4 class="font-semibold mb-4">Get updates on new offers & stock</h4>

            <form @submit.prevent="handleSubscribe">
              <input 
                type="email"
                placeholder="Enter your email"
                v-model="email"
                class="w-full px-4 py-2 rounded-lg text-[var(--text-dark)] mb-2"
                :disabled="loading"
                required
              />
              
              <button type="submit" class="btn-primary w-full" :disabled="loading">
                <span v-if="!loading">Subscribe</span>
                <span v-else>Processing…</span>
              </button>
            </form>

            <div class="text-center mt-2">
              <button 
                @click="handleUnsubscribe"
                class="text-xs text-gray-400 hover:text-gray-300 underline disabled:opacity-50"
                :disabled="loading"
              >
                Unsubscribe
              </button>
            </div>

            <p v-if="msg" class="text-xs mt-3 text-green-400">{{ msg }}</p>
            <p v-if="err" class="text-xs mt-3 text-red-400">{{ err }}</p>
          </div>
        </div>
        
        <div class="border-t border-gray-700 pt-8 text-center text-gray-400">
          <p>&copy; 2025 Pettry. All rights reserved.</p>
        </div>
      </div>
    </footer>
  `
};
