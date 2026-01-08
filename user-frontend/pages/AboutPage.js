const AboutPage = {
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
        <div class="bg-white rounded-2xl shadow-lg p-10 border">
          <h1 class="text-3xl md:text-4xl font-bold text-center text-[var(--primary-color)] mb-6">About Pettry 🐾</h1>
          <p class="text-gray-700 text-lg leading-relaxed mb-8 text-center max-w-3xl mx-auto">
            At <span class="font-semibold text-[var(--primary-color)]">Pettry</span>, we believe that pets aren’t just animals — they’re family. 
            Our mission is to make pet care easier, happier, and more accessible for every pet parent.
          </p>

          <!-- Mission Section -->
          <div class="grid md:grid-cols-2 gap-10 mt-10 items-center">
            <img src="https://img.freepik.com/premium-photo/cute-dog-cat-high-quality-photo_839169-1147.jpg" 
                 alt="Happy pets" class="rounded-2xl shadow-md">
            <div>
              <h2 class="text-2xl font-semibold mb-3 text-gray-800">Our Mission</h2>
              <p class="text-gray-600 leading-relaxed">
                We aim to provide high-quality pet products, trusted healthcare guidance, and convenient delivery — 
                all in one place. Whether it’s nutritious food, playful toys, or grooming essentials, 
                Pettry ensures your furry friend gets the best care possible.
              </p>
            </div>
          </div>

          <!-- Vision Section -->
          <div class="grid md:grid-cols-2 gap-10 mt-16 items-center">
            <div class="order-2 md:order-1">
              <h2 class="text-2xl font-semibold mb-3 text-gray-800">Our Vision</h2>
              <p class="text-gray-600 leading-relaxed">
                To build a world where every pet receives love, comfort, and quality care. 
                We’re here to redefine pet parenting by blending technology, empathy, and convenience 
                into one seamless experience.
              </p>
            </div>
            <img src="https://img.freepik.com/premium-photo/group-cute-pets-posing-isolated-white-background_106368-3526.jpg"
                 alt="Pet community" class="rounded-2xl shadow-md order-1 md:order-2">
          </div>

          <!-- Why Choose Us -->
          <div class="mt-16 text-center">
            <h2 class="text-2xl font-semibold mb-6 text-gray-800">Why Choose Pettry?</h2>
            <div class="grid sm:grid-cols-2 md:grid-cols-3 gap-8">
              <div class="bg-gray-100 p-6 rounded-xl shadow-sm hover:shadow-md transition">
                <i class="fas fa-paw text-[var(--primary-color)] text-3xl mb-3"></i>
                <h3 class="font-semibold mb-2 text-gray-800">Premium Quality</h3>
                <p class="text-gray-600 text-sm">Handpicked, vet-approved products for your pets’ health and happiness.</p>
              </div>
              <div class="bg-gray-100 p-6 rounded-xl shadow-sm hover:shadow-md transition">
                <i class="fas fa-truck text-[var(--primary-color)] text-3xl mb-3"></i>
                <h3 class="font-semibold mb-2 text-gray-800">Fast Delivery</h3>
                <p class="text-gray-600 text-sm">Lightning-fast delivery across major cities — because pets can’t wait!</p>
              </div>
              <div class="bg-gray-100 p-6 rounded-xl shadow-sm hover:shadow-md transition">
                <i class="fas fa-heart text-[var(--primary-color)] text-3xl mb-3"></i>
                <h3 class="font-semibold mb-2 text-gray-800">Pet-Loving Support</h3>
                <p class="text-gray-600 text-sm">Our support team loves pets as much as you do — always here to help.</p>
              </div>
            </div>
          </div>

          <!-- Meet Our Team -->
          <div class="mt-20 text-center">
            <h2 class="text-2xl font-semibold mb-8 text-gray-800">Meet Our Team</h2>
            <div class="grid sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-10 justify-center">

              <!-- Member 1 -->
              <div class="bg-gray-50 rounded-xl p-6 shadow-sm hover:shadow-lg transition">
                <img src="http://127.0.0.1:5000/static/team_profile/Arya.jpg" class="w-24 h-24 mx-auto rounded-full mb-4 object-cover ring-4 ring-[var(--primary-color)] ring-opacity-30">
                <h3 class="font-semibold text-gray-800">Arya Dev</h3>
                <p class="text-sm text-gray-600">Founder & CEO</p>
              </div>

              <!-- Member 2 -->
              <div class="bg-gray-50 rounded-xl p-6 shadow-sm hover:shadow-lg transition">
                <img src="http://127.0.0.1:5000/static/team_profile/Ambuja.jpg" class="w-24 h-24 mx-auto rounded-full mb-4 object-cover ring-4 ring-[var(--primary-color)] ring-opacity-30">
                <h3 class="font-semibold text-gray-800">Ambuja K R</h3>
                <p class="text-sm text-gray-600">Marketing Lead</p>
              </div>

              <!-- Member 3 -->
              <div class="bg-gray-50 rounded-xl p-6 shadow-sm hover:shadow-lg transition">
                <img src="http://127.0.0.1:5000/static/team_profile/Sayan.jpg" class="w-24 h-24 mx-auto rounded-full mb-4 object-cover ring-4 ring-[var(--primary-color)] ring-opacity-30">
                <h3 class="font-semibold text-gray-800">Sayan Ganguly</h3>
                <p class="text-sm text-gray-600">Customer Happiness Head</p>
              </div>

              <!-- Member 4 -->
              <div class="bg-gray-50 rounded-xl p-6 shadow-sm hover:shadow-lg transition">
                <img src="http://127.0.0.1:5000/static/team_profile/Manav.jpg" class="w-24 h-24 mx-auto rounded-full mb-4 object-cover ring-4 ring-[var(--primary-color)] ring-opacity-30">
                <h3 class="font-semibold text-gray-800">Manav Chawla</h3>
                <p class="text-sm text-gray-600">Tech Lead</p>
              </div>

              <!-- Member 5 -->
              <div class="bg-gray-50 rounded-xl p-6 shadow-sm hover:shadow-lg transition">
                <img src="http://127.0.0.1:5000/static/team_profile/Anjali.jpg" class="w-24 h-24 mx-auto rounded-full mb-4 object-cover ring-4 ring-[var(--primary-color)] ring-opacity-30">
                <h3 class="font-semibold text-gray-800">Anjali Dogra</h3>
                <p class="text-sm text-gray-600">Operations Manager</p>
              </div>

              <!-- Member 6 -->
              <div class="bg-gray-50 rounded-xl p-6 shadow-sm hover:shadow-lg transition">
                <img src="http://127.0.0.1:5000/static/team_profile/Anubhav.jpg" class="w-24 h-24 mx-auto rounded-full mb-4 object-cover ring-4 ring-[var(--primary-color)] ring-opacity-30">
                <h3 class="font-semibold text-gray-800">Anubhav Agarwal</h3>
                <p class="text-sm text-gray-600">Finance Head</p>
              </div>

              <!-- Member 7 -->
              <div class="bg-gray-50 rounded-xl p-6 shadow-sm hover:shadow-lg transition">
                <img src="http://127.0.0.1:5000/static/team_profile/Prakhar.jpg" class="w-24 h-24 mx-auto rounded-full mb-4 object-cover ring-4 ring-[var(--primary-color)] ring-opacity-30">
                <h3 class="font-semibold text-gray-800">Prakhar </h3>
                <p class="text-sm text-gray-600">HR & Community Manager</p>
              </div>

            </div>
          </div>
        </div>
      </section>
      <Footer />
    </div>
  `
};
    