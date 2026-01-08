const ProductSection = {
  props: ['title', 'subtitle', 'products'],
  template: `
    <section class="my-12" data-name="product-section" data-file="components/ProductSection.js">
      <div class="mb-6">
        <h2 class="text-3xl font-bold mb-2">{{ title }}</h2>
        <p v-if="subtitle" class="text-[var(--text-light)]">{{ subtitle }}</p>
      </div>
      
      <div class="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-6">
        <ProductCard 
          v-for="product in products" 
          :key="product.id" 
          :product="product" 
        />
      </div>
    </section>
  `
};