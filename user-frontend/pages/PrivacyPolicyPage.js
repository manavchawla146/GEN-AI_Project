const PrivacyPolicyPage = {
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
          <h1 class="text-3xl md:text-4xl font-bold text-center text-[var(--primary-color)] mb-6">Privacy Policy</h1>
          
          <p class="text-gray-600 leading-relaxed">Last updated: October 30, 2025</p>

          <p class="text-gray-600 leading-relaxed">
            Pettry 🐾 ("us", "we", or "our") operates this website (the "Service"). This page informs you of our policies regarding the collection, use, and disclosure of personal data when you use our Service and the choices you have associated with that data.
          </p>

          <h2 class="text-2xl font-semibold mb-3 text-gray-800 pt-4">1. Information Collection and Use</h2>
          <p class="text-gray-600 leading-relaxed">
            We collect several different types of information for various purposes to provide and improve our Service to you.
          </p>
          <ul class="list-disc list-inside text-gray-600 space-y-2">
            <li>
              <strong>Personal Data:</strong> While using our Service, we may ask you to provide us with certain personally identifiable information, including but not limited to: Email address, First name and last name, Phone number, Address, State, Province, ZIP/Postal code, City.
            </li>
            <li>
              <strong>Pet Information:</strong> To provide personalized recommendations, we may ask for information about your pets, such as name, breed, age, and health conditions.
            </li>
            <li>
              <strong>Transactional Data:</strong> We collect details of transactions you carry out through our Service and of the fulfillment of your orders.
            </li>
            <li>
              <strong>Usage Data:</strong> We may also collect information on how the Service is accessed and used (e.g., pages visited, time spent on pages).
            </li>
          </ul>

          <h2 class="text-2xl font-semibold mb-3 text-gray-800 pt-4">2. How We Use Your Information</h2>
          <p class="text-gray-600 leading-relaxed">
            Pettry 🐾 uses the collected data for various purposes:
          </p>
          <ul class="list-disc list-inside text-gray-600 space-y-2">
            <li>To provide and maintain our Service</li>
            <li>To notify you about changes to our Service</li>
            <li>To process your orders and manage your account</li>
            <li>To provide personalized product recommendations for your pets</li>
            <li>To provide customer support</li>
            <li>To gather analysis or valuable information so that we can improve our Service</li>
            <li>To monitor the usage of our Service</li>
          </ul>

          <h2 class="text-2xl font-semibold mb-3 text-gray-800 pt-4">3. Data Sharing and Disclosure</h2>
          <p class="text-gray-600 leading-relaxed">
            We do not sell your personal data. We may share your information with third-party service providers to:
          </p>
          <ul class="list-disc list-inside text-gray-600 space-y-2">
            <li>Facilitate our Service (e.g., payment processors, shipping carriers).</li>
            <li>Perform Service-related services or assist us in analyzing how our Service is used.</li>
          </ul>
          <p class="text-gray-600 leading-relaxed">
            These third parties have access to your Personal Data only to perform these tasks on our behalf and are obligated not to disclose or use it for any other purpose.
          </p>

          <h2 class="text-2xl font-semibold mb-3 text-gray-800 pt-4">4. Data Security</h2>
          <p class="text-gray-600 leading-relaxed">
            The security of your data is important to us, but remember that no method of transmission over the Internet or method of electronic storage is 100% secure. While we strive to use commercially acceptable means to protect your Personal Data, we cannot guarantee its absolute security.
          </p>

          <h2 class="text-2xl font-semibold mb-3 text-gray-800 pt-4">5. Cookies</h2>
          <p class="text-gray-600 leading-relaxed">
            We use cookies and similar tracking technologies to track the activity on our Service and hold certain information. Cookies are files with a small amount of data which may include an anonymous unique identifier. You can instruct your browser to refuse all cookies or to indicate when a cookie is being sent.
          </p>
          
          <h2 class="text-2xl font-semibold mb-3 text-gray-800 pt-4">6. Changes to This Privacy Policy</h2>
          <p class="text-gray-600 leading-relaxed">
            We may update our Privacy Policy from time to time. We will notify you of any changes by posting the new Privacy Policy on this page. You are advised to review this Privacy Policy periodically for any changes.
          </p>

          <h2 class="text-2xl font-semibold mb-3 text-gray-800 pt-4">7. Contact Us</h2>
          <p class="text-gray-600 leading-relaxed">
            If you have any questions about this Privacy Policy, please contact us at privacy@pettry.com.
          </p>
        </div>
      </section>
      
      <Footer />
    </div>
  `
};
