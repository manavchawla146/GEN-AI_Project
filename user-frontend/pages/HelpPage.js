// pages/HelpPage.js
const HelpPage = {
  setup() {
    const { ref, inject, onMounted, computed } = Vue;

    const isLoggedIn = inject('isLoggedIn');
    const setIsLoggedIn = inject('setIsLoggedIn');

    const showCart = ref(false);
    const faqs = ref([]);
    const categories = ref([]);
    const selectedCategory = ref(null);
    const searchText = ref('');
    
    // Form State
    const messageText = ref('');
    const userEmail = ref('');
    const userName = ref('');
    const isSending = ref(false);

    const openFaq = ref(null);

    // Dummy FAQs fallback
    const dummyFaqs = [
      {
        category: "Orders & Delivery",
        faqs: [
          { id: 1, question: "How can I track my order?", answer: "You can easily track your order by navigating to the 'Orders' section in your account dashboard. We provide real-time updates." },
          { id: 2, question: "Do you offer same-day delivery?", answer: "Yes, we offer same-day delivery in select metro cities for orders placed before 2 PM." },
          { id: 3, question: "Can I cancel my order?", answer: "Yes, cancellations are allowed within 24 hours of placement, provided the item hasn't been shipped yet." }
        ]
      },
      {
        category: "Returns & Payments",
        faqs: [
          { id: 4, question: "What is your return policy?", answer: "We offer a hassle-free 7-day return policy for unused products in their original packaging." },
          { id: 5, question: "What payment methods do you accept?", answer: "We accept all major Debit/Credit cards, UPI (GPay, PhonePe), and Net Banking." }
        ]
      },
      {
        category: "Pets & Profiles",
        faqs: [
          { id: 6, question: "How can I update my pet’s profile?", answer: "Go to the 'Pet Profile' section in your account settings to update age, breed, or preferences." },
          { id: 7, question: "Can I add multiple pets?", answer: "Absolutely! You can add as many pets as you like to get personalized recommendations for each." }
        ]
      }
    ];

    async function fetchFaqs() {
      try {
        const res = await axios.get('http://localhost:5000/api/help/faqs');
        faqs.value = Array.isArray(res.data) && res.data.length > 0
          ? res.data.map(category => ({
              ...category,
              faqs: category.faqs.map(f => ({
                id: f.faq_id,
                question: f.question,
                answer: f.answer,
                view_count: f.view_count,
                display_order: f.display_order,
              }))
            }))
          : dummyFaqs;
      } catch (error) {
        console.warn('Backend not reachable, using dummy data.', error);
        faqs.value = dummyFaqs;
      } finally {
        categories.value = faqs.value.map(c => c.category);
        if (!selectedCategory.value && categories.value.length > 0) {
          selectedCategory.value = categories.value[0];
        }
      }
    }
    async function sendMessage() {
      const name = userName.value.trim();
      const email = userEmail.value.trim();
      const message = messageText.value.trim();

      if (!name) return alert('⚠️ Please enter your name');
      if (!email) return alert('⚠️ Please enter your email');
      const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailPattern.test(email)) return alert('⚠️ Please enter a valid email address');
      if (!message) return alert('⚠️ Please enter your message');

      isSending.value = true;

      try {
        await axios.post('http://localhost:5000/api/help/contact-support', {
          name, email, message,
        });
        alert('✅ Message sent successfully!');
        // Reset form
        messageText.value = '';
        userEmail.value = '';
        userName.value = '';
      } catch (error) {
        console.error('Failed to send message', error);
        alert('❌ Failed to send message. Please try again later.');
      } finally {
        isSending.value = false;
      }
    }

    const filteredFaqs = computed(() => {
      const group = faqs.value.find(f => f.category === selectedCategory.value);
      if (!group) return [];
      return group.faqs.filter(f =>
        f.question.toLowerCase().includes(searchText.value.trim().toLowerCase())
      );
    });

    function selectCategory(cat) {
      selectedCategory.value = cat;
      openFaq.value = null;
    }

    function toggleFaq(id) {
      openFaq.value = openFaq.value === id ? null : id;
    }

    onMounted(fetchFaqs);

    return {
      isLoggedIn, setIsLoggedIn, showCart,
      faqs, categories, selectedCategory, searchText,
      messageText, userEmail, userName, isSending,
      openFaq, filteredFaqs,
      fetchFaqs, sendMessage, selectCategory, toggleFaq
    };
  },

  template: `
    <div class="min-h-screen bg-gray-50 font-sans text-gray-800">
      <Header 
        :isLoggedIn="isLoggedIn" 
        @setIsLoggedIn="setIsLoggedIn" 
        @cartClick="showCart = true" 
      />
      <CartPanel :isOpen="showCart" @close="showCart = false" />

      <div class="bg-white py-4 px-4 text-center border-b border-gray-100">
        <div class="max-w-3xl mx-auto">
          <span class="inline-block py-1 px-3 rounded-full bg-blue-50 text-[var(--primary-color)] text-xs font-bold tracking-widest mb-6 uppercase">
            Support Center
          </span>
          <h1 class="text-4xl md:text-5xl font-extrabold text-gray-900 tracking-tight mb-4">
            How can we help?
          </h1>
          <p class="text-lg text-gray-500">
            Search FAQs or get in touch with our team.
          </p>
        </div>
      </div>

      <section class="max-w-6xl mx-auto py-10 px-4 -mt-8 relative z-20">
        <div class="bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden flex flex-col md:flex-row min-h-[600px]">
          
          <div class="md:w-1/4 bg-gray-50 border-r border-gray-200 p-6">
            <h3 class="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">FAQ Categories</h3>
            <div class="space-y-2">
              <button
                v-for="cat in categories"
                :key="cat"
                @click="selectCategory(cat)"
                class="w-full text-left px-4 py-3 rounded-xl text-sm font-medium transition-all duration-200 flex justify-between items-center group"
                :class="selectedCategory === cat 
                  ? 'bg-[var(--primary-color)] text-white shadow-md shadow-blue-200 transform scale-105' 
                  : 'text-gray-600 hover:bg-white hover:text-[var(--primary-color)] hover:shadow-sm'"
              >
                {{ cat }}
                <svg v-if="selectedCategory === cat" xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 opacity-80" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>

            <div class="hidden md:block mt-10 pt-6 border-t border-gray-200">
              <h4 class="text-sm font-semibold text-gray-800 mb-3">Contact Support Team</h4>
              <div class="space-y-3">
                 <div class="flex items-center gap-3 text-sm text-gray-600">
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-[var(--primary-color)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                    <span>support@pettry.com</span>
                 </div>
                 <div class="flex items-center gap-3 text-sm text-gray-600">
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-[var(--primary-color)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                    </svg>
                    <span>+91 7988314310</span>
                 </div>
              </div>
            </div>
          </div>

          <div class="flex-1 p-6 md:p-8 bg-white">
            
            <div class="relative mb-8">
              <span class="absolute inset-y-0 left-0 flex items-center pl-3">
                <svg class="h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path>
                </svg>
              </span>
              <input
                type="text"
                v-model="searchText"
                placeholder="Search for questions..."
                class="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl bg-gray-50 text-sm focus:bg-white focus:ring-2 focus:ring-[var(--primary-color)] focus:ring-opacity-30 focus:border-[var(--primary-color)] outline-none transition-all"
              />
            </div>

            <div class="space-y-4 mb-10">
              <h2 class="text-xl font-bold text-gray-800 flex items-center gap-2">
                <span class="text-[var(--primary-color)]">{{ selectedCategory }}</span> 
                <span class="text-gray-400 text-sm font-normal">({{ filteredFaqs.length }} articles)</span>
              </h2>

              <div v-if="filteredFaqs.length === 0" class="p-6 text-center border-2 border-dashed border-gray-200 rounded-xl">
                <p class="text-gray-500">No articles found matching your search.</p>
                <button @click="searchText=''" class="mt-2 text-[var(--primary-color)] text-sm hover:underline">Clear Search</button>
              </div>

              <div 
                v-for="faq in filteredFaqs" 
                :key="faq.id" 
                class="border border-gray-200 rounded-xl overflow-hidden transition-all duration-300 hover:shadow-md"
                :class="openFaq === faq.id ? 'bg-blue-50 border-blue-100' : 'bg-white'"
              >
                <button 
                  class="w-full text-left px-5 py-4 flex justify-between items-center focus:outline-none" 
                  @click="toggleFaq(faq.id)"
                >
                  <span class="font-medium text-gray-800" :class="{'text-[var(--primary-color)]': openFaq === faq.id}">{{ faq.question }}</span>
                  <svg 
                    xmlns="http://www.w3.org/2000/svg" 
                    class="h-5 w-5 text-gray-400 transform transition-transform duration-300"
                    :class="{'rotate-180 text-[var(--primary-color)]': openFaq === faq.id}" 
                    fill="none" viewBox="0 0 24 24" stroke="currentColor"
                  >
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
                <div v-show="openFaq === faq.id" class="px-5 pb-5 text-sm text-gray-600 leading-relaxed animate-fade-in">
                  {{ faq.answer }}
                </div>
              </div>
            </div>

            <hr class="border-gray-100 my-8">

            <div>
              <div class="mb-6">
                <h2 class="text-xl font-bold text-gray-800">Ask Quries</h2>
                <p class="text-gray-500 text-sm mt-1">Send Us Your Questions.</p>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div class="col-span-1">
                  <label class="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Name</label>
                  <input v-model="userName" type="text" class="w-full px-4 py-3 border border-gray-200 rounded-lg bg-gray-50 focus:bg-white focus:ring-2 focus:ring-[var(--primary-color)] focus:border-transparent outline-none text-sm transition-all" placeholder="John Doe" />
                </div>
                <div class="col-span-1">
                  <label class="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Email</label>
                  <input v-model="userEmail" type="email" class="w-full px-4 py-3 border border-gray-200 rounded-lg bg-gray-50 focus:bg-white focus:ring-2 focus:ring-[var(--primary-color)] focus:border-transparent outline-none text-sm transition-all" placeholder="john@example.com" />
                </div>
                <div class="col-span-1 md:col-span-2">
                  <label class="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Message</label>
                  <textarea v-model="messageText" class="w-full px-4 py-3 border border-gray-200 rounded-lg bg-gray-50 focus:bg-white focus:ring-2 focus:ring-[var(--primary-color)] focus:border-transparent outline-none text-sm transition-all h-32 resize-none" placeholder="Describe your issue..."></textarea>
                </div>
              </div>

              <div class="mt-4 flex justify-end">
                 <button 
                   @click="sendMessage" 
                   :disabled="isSending"
                   class="px-8 py-3 bg-[var(--primary-color)] hover:bg-blue-700 text-white rounded-lg text-sm font-bold shadow-lg shadow-blue-200 transition-all transform active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                 >
                    <span v-if="isSending">Sending...</span>
                    <span v-else>Send Message</span>
                    <svg v-if="!isSending" xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3" />
                    </svg>
                 </button>
              </div>
            </div>

          </div>
        </div>
      </section>

      <Footer />
    </div>
  `
};

window.HelpPage = HelpPage;