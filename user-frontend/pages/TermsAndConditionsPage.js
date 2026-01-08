const TermsAndConditionsPage = {
  setup() {
    const { ref, inject } = Vue;
    const isLoggedIn = inject('isLoggedIn');
    const setIsLoggedIn = inject('setIsLoggedIn');
    const showCart = ref(false);
    
    return {
      isLoggedIn,
      setIsLoggedIn,
      showCart
    };
  },
  template: `
    <div class="min-h-screen">
      <Header 
        :isLoggedIn="isLoggedIn" 
        @setIsLoggedIn="setIsLoggedIn" 
        @cartClick="showCart = true" 
      />
      <CartPanel :isOpen="showCart" @close="showCart = false" />
      
      <section class="max-w-6xl mx-auto py-12 px-6">
        <div class="bg-white rounded-2xl shadow-lg p-10 border space-y-6">
          <h1 class="text-3xl md:text-4xl font-bold text-center text-[var(--primary-color)] mb-6">Terms and Conditions</h1>
          
          <p class="text-gray-600 leading-relaxed">Last updated: October 30, 2025</p>

          <p class="text-gray-600 leading-relaxed">
            Please read these terms and conditions carefully before using Our Service.
          </p>

          <h2 class="text-2xl font-semibold mb-3 text-gray-800 pt-4">1. Agreement to Terms</h2>
          <p class="text-gray-600 leading-relaxed">
            By accessing or using this website ("Service"), operated by Pettry 🐾, you agree to be bound by these Terms and Conditions ("Terms"). If you disagree with any part of the terms, then you may not access the Service.
          </p>

          <h2 class="text-2xl font-semibold mb-3 text-gray-800 pt-4">2. User Accounts</h2>
          <p class="text-gray-600 leading-relaxed">
            When you create an account with us, you must provide information that is accurate, complete, and current at all times. Failure to do so constitutes a breach of the Terms, which may result in immediate termination of your account on our Service. You are responsible for safeguarding the password that you use to access the Service and for any activities or actions under your password.
          </p>

          <h2 class="text-2xl font-semibold mb-3 text-gray-800 pt-4">3. Orders and Payment</h2>
          <p class="text-gray-600 leading-relaxed">
            All orders placed through the Service are subject to product availability and our acceptance. We reserve the right to refuse or cancel any order for any reason, including limitations on quantities available, inaccuracies in product or pricing information, or problems identified by our credit and fraud avoidance department.
          </p>
          <p class="text-gray-600 leading-relaxed">
            All prices are listed in your local currency and are subject to change without notice. Payment must be received in full before shipment.
          </p>

          <h2 class="text-2xl font-semibold mb-3 text-gray-800 pt-4">4. Shipping and Delivery</h2>
          <p class="text-gray-600 leading-relaxed">
            Shipping and delivery times are estimates only and cannot be guaranteed. We are not liable for any delays in shipments. Risk of loss and title for all products pass to you upon our delivery to the carrier.
          </p>

          <h2 class="text-2xl font-semibold mb-3 text-gray-800 pt-4">5. Returns and Refunds</h2>
          <p class="text-gray-600 leading-relaxed">
            We offer a 30-day return policy for most products. To be eligible for a return, your item must be unused, in the same condition that you received it, and in its original packaging. Please refer to our full Return Policy (which would be a separate page or part of the FAQ) for detailed information.
          </p>

          <h2 class="text-2xl font-semibold mb-3 text-gray-800 pt-4">6. Intellectual Property</h2>
          <p class="text-gray-600 leading-relaxed">
            The Service and its original content, features, and functionality are and will remain the exclusive property of Pettry 🐾 and its licensors. The Service is protected by copyright, trademark, and other laws of both our country and foreign countries.
          </p>

          <h2 class="text-2xl font-semibold mb-3 text-gray-800 pt-4">7. Limitation of Liability</h2>
          <p class="text-gray-600 leading-relaxed">
            In no event shall Pettry 🐾, nor its directors, employees, partners, agents, suppliers, or affiliates, be liable for any indirect, incidental, special, consequential or punitive damages, including without limitation, loss of profits, data, use, goodwill, or other intangible losses, resulting from your access to or use of or inability to access or use the Service.
          </p>
          
          <h2 class="text-2xl font-semibold mb-3 text-gray-800 pt-4">8. Changes to These Terms</h2>
          <p class="text-gray-600 leading-relaxed">
            We reserve the right, at our sole discretion, to modify or replace these Terms at any time. By continuing to access or use our Service after those revisions become effective, you agree to be bound by the revised terms.
          </p>

          <h2 class="text-2xl font-semibold mb-3 text-gray-800 pt-4">9. Contact Us</h2>
          <p class="text-gray-600 leading-relaxed">
            If you have any questions about these Terms, please contact us at support@pettry.com.
          </p>
        </div>
      </section>
      
      <Footer />
    </div>
  `
};