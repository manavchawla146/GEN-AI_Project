const FAQSection = {
  setup() {
    const { ref, onMounted } = Vue;
    const openIndex = ref(null);
    const faqs = ref([]);
    const loading = ref(true);
    const error = ref("");

    const toggle = (index) => {
      openIndex.value = openIndex.value === index ? null : index;
    };

    onMounted(async () => {
      try {
        const res = await fetch(`${window.STATIC_BASE}/api/faqs/home`);
        const data = await res.json();

        if (!res.ok) throw new Error(data.message || "Failed to load FAQs");

 
        faqs.value = Array.isArray(data.items) ? data.items : [];
      } catch (err) {
        error.value = err.message || "Error loading FAQs";
      } finally {
        loading.value = false;
      }
    });

    return {
      openIndex,
      faqs,
      loading,
      error,
      toggle
    };
  },
  template: `
    <section class="my-16" data-name="faq-section" data-file="components/FAQSection.js">
      <h2 class="text-3xl font-bold text-center mb-8">Frequently Asked Questions</h2>

      <div v-if="loading" class="text-center text-gray-500">Loading FAQs...</div>
      <div v-else-if="error" class="text-center text-red-500">{{ error }}</div>
      <div v-else-if="faqs.length === 0" class="text-center text-gray-500">No FAQs available.</div>

      <div v-else class="max-w-3xl mx-auto space-y-4">
        <div 
          v-for="(faq, index) in faqs" 
          :key="faq.faq_id" 
          class="card overflow-hidden"
        >
          <button
            @click="toggle(index)"
            class="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-gray-50"
          >
            <span class="font-semibold">{{ faq.question }}</span>
            <div 
              :class="['icon-chevron-down', 'text-lg', 'transition-transform', openIndex === index ? 'rotate-180' : '']"
            ></div>
          </button>
          <div v-if="openIndex === index" class="px-6 pb-4 text-[var(--text-light)]">
            {{ faq.answer }}
          </div>
        </div>
      </div>
    </section>
  `
};
