// ==== AUTH HELPER (Add at top) ====
window.Auth = {
  getToken() {
    return (
      localStorage.getItem("access_token") ||
      localStorage.getItem("token") ||
      null
    );
  },
  setToken(token) {
  if (!token) return;
  localStorage.setItem("access_token", token);
  localStorage.setItem("token", token);
  window.__IS_USER_LOGGED_IN__ = true;
  window.PETPAL_TOKEN = token; 
},
  clearToken() {
    localStorage.removeItem("access_token");
    localStorage.removeItem("token");
    window.__IS_USER_LOGGED_IN__ = false;
  },
  setUser(userObj) {
    try {
      localStorage.setItem("user", JSON.stringify(userObj));
    } catch {}
  },
  clearUser() {
    localStorage.removeItem("user");
  },
  normalize() {
    // migrate old tokens if needed
    const t = localStorage.getItem("token");
    const a = localStorage.getItem("access_token");
    if (t && !a) localStorage.setItem("access_token", t);
  },
};

// normalize immediately on app start
window.Auth.normalize();

window.PETPAL_TOKEN = window.Auth.getToken() || null; 



// ✅ Imports
import ForgotPassword from "./components/ForgotPassword.js";
import PasswordReset from "./components/PasswordReset.js";

const { createApp, ref, watch } = Vue;
const { createRouter, createWebHashHistory } = VueRouter;

// ✅ Routes
const routes = [
  { path: "/", component: HomePage },
  { path: "/checkout", component: CheckoutPage },
  { path: "/login", component: LoginPage },
  { path: "/signup", component: SignupPage },
  { path: "/forgot-password", component: ForgotPassword },
  { path: "/reset-password", component: PasswordReset },
  { path: "/orders", component: OrdersPage },
  { path: "/pet-profile", component: PetProfilePage },
  { path: "/product-details/:id", component: ProductDetailsPage, props: true },
  { path: "/profile", component: ProfilePage },
  { path: "/help", component: HelpPage },
  { path: "/about", component: AboutPage },
  { path: "/privacy", component: PrivacyPolicyPage },
  { path: "/terms", component: TermsAndConditionsPage },
];

const router = createRouter({
  history: createWebHashHistory(),
  routes,
});

// ✅ Root Wrapper
const App = { template: "<router-view></router-view>" };

const app = createApp(App);

// ✅ Global login state (persistent)
const isLoggedIn = ref(!!window.Auth.getToken()); // auto-detect login

watch(isLoggedIn, (val) => (window.__IS_USER_LOGGED_IN__ = val));
window.__IS_USER_LOGGED_IN__ = isLoggedIn.value;

app.provide("isLoggedIn", isLoggedIn);
app.provide("setIsLoggedIn", (val) => (isLoggedIn.value = val));

// ✅ Register Global Components
app.component("Header", Header);
app.component("Footer", Footer);
app.component("CartPanel", CartPanel);
app.component("SearchSection", SearchSection);
app.component("ProductCard", ProductCard);
app.component("ProductSection", ProductSection);
app.component("ReviewCard", ReviewCard);
app.component("FAQSection", FAQSection);
app.component("VoiceAssistant", VoiceAssistant);
app.component("LoginForm", LoginForm);
app.component("SignupForm", SignupForm);
app.component("ForgotPassword", ForgotPassword);
app.component("PasswordReset", PasswordReset);

// ✅ Ensure Vue Router works even if hash is missing
if (!location.hash) router.replace("/");

// ✅ Mount app
app.use(router);
app.mount("#app");

// ✅ Logout helper (global)
window.logout = function () {
  window.Auth.clearToken();
  window.Auth.clearUser();
  localStorage.removeItem("redirect_after_login");
  isLoggedIn.value = false;
  window.PETPAL_TOKEN = null; 
  router.push("/login");
};

async function waitForAuthToken(maxWaitMs = 2000) {
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    try {
      if (window.Auth && typeof window.Auth.getToken === "function") {
        const tok = window.Auth.getToken();
        if (tok) return tok;
      }
      // Also check localStorage fallback
      const lsTok = localStorage.getItem("access_token") || localStorage.getItem("token");
      if (lsTok) return lsTok;
    } catch (e) {
      // ignore
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  return null;
}

(async function loadChatWidgetAfterAuth() {
  try {
    // wait a short time for Auth to initialize / for login to finish if happening
    const tok = await waitForAuthToken(2000);
    // update global token reference used by widget
    window.PETPAL_TOKEN = tok || window.PETPAL_TOKEN || localStorage.getItem("token") || null;

    // dynamic import ensures ChatWidget runs only now (and only once)
    await import("./integrations/chat-assistant/ChatWidget.js");
    console.log("[app] ChatWidget loaded after auth.");
  } catch (err) {
    console.warn("[app] failed to load ChatWidget:", err);
  }
})();
// -------------------- End ChatWidget loader --------------------


// ✅ Optional: clear session only on manual logout, not on reload
// (Commented out for now, as it logs out every reload)
// window.addEventListener('beforeunload', () => {
//   window.Auth.clearToken();
//   window.Auth.clearUser();
// });
