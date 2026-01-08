<template>
  <div class="flex min-h-screen bg-gray-50 dark:bg-gray-900 text-gray-800 dark:text-gray-100">
    <Sidebar :isOpen="isOpen" @close="isOpen = false" />

    <div class="flex-1 flex flex-col md:ml-64">
      <Navbar @toggle-sidebar="isOpen = !isOpen" />

      <main class="w-full py-8 px-4 sm:px-6 lg:px-8">
        <div class="space-y-8 max-w-6xl ml-4">
          <div class="mb-8">
            <h1 class="text-3xl font-bold text-gray-900 dark:text-white">Search Results</h1>
            <p class="mt-2 text-gray-600 dark:text-gray-400">
              {{ searchQuery ? `Results for "${searchQuery}"` : 'Search across all entities' }}
            </p>
          </div>

          <div class="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 p-6">
            <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Search Query</label>
                <input
                  v-model="searchQuery"
                  @keyup.enter="performSearch"
                  type="text"
                  placeholder="Search products, customers, orders..."
                  class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white bg-white text-gray-900"
                />
              </div>

              <div>
                <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Entity Type</label>
                <select
                  v-model="selectedEntity"
                  @change="performSearch"
                  class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white bg-white text-gray-900"
                >
                  <option value="all">All Entities</option>
                  <option value="products">Products</option>
                  <option value="customers">Customers</option>
                  <option value="orders">Orders</option>
                </select>
              </div>

              <div class="flex items-end">
                <button
                  @click="performSearch"
                  class="w-full bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 transition-colors flex items-center justify-center"
                >
                  <svg class="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path>
                  </svg>
                  Search
                </button>
              </div>
            </div>
          </div>

          <div v-if="hasSearched" class="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 p-4">
            <div class="flex items-center justify-between">
              <div class="flex items-center space-x-4">
                <span class="text-sm text-gray-600 dark:text-gray-400">
                  Found {{ totalResults }} results
                </span>
                <div class="flex space-x-2">
                  <span v-if="productResults.length > 0" class="px-2 py-1 bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-300 text-xs rounded-full">
                    {{ productResults.length }} Products
                  </span>
                  <span v-if="customerResults.length > 0" class="px-2 py-1 bg-green-100 dark:bg-green-900/40 text-green-800 dark:text-green-300 text-xs rounded-full">
                    {{ customerResults.length }} Customers
                  </span>
                  <span v-if="orderResults.length > 0" class="px-2 py-1 bg-purple-100 dark:bg-purple-900/40 text-purple-800 dark:text-purple-300 text-xs rounded-full">
                    {{ orderResults.length }} Orders
                  </span>
                </div>
              </div>
              <button
                @click="clearSearch"
                class="text-sm text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"
              >
                Clear Search
              </button>
            </div>
          </div>

          <div v-if="hasSearched" class="space-y-6">
            <div v-if="productResults.length > 0 && (selectedEntity === 'all' || selectedEntity === 'products')" class="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700">
              <div class="px-6 py-4 border-b border-gray-200 dark:border-gray-700">
                <h3 class="text-lg font-semibold text-gray-900 dark:text-white flex items-center">
                  <svg class="w-5 h-5 mr-2 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10l8 4"></path>
                  </svg>
                  Products ({{ productResults.length }})
                </h3>
              </div>
              <div class="overflow-x-auto">
                <table class="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                  <thead class="bg-gray-50 dark:bg-gray-700">
                    <tr>
                      <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Image</th>
                      <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Name</th>
                      <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">SKU</th>
                      <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Price</th>
                      <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Stock</th>
                      <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Status</th>
                      <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Actions</th>
                    </tr>
                  </thead>
                  <tbody class="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                    <tr v-for="product in productResults" :key="product.id" class="hover:bg-gray-50 dark:hover:bg-gray-700">
                      <td class="px-6 py-4 whitespace-nowrap">
                        <img :src="product.image" :alt="product.name" class="h-12 w-12 rounded-lg object-cover" />
                      </td>
                      <td class="px-6 py-4 whitespace-nowrap">
                        <div class="text-sm font-medium text-gray-900 dark:text-white">{{ product.name }}</div>
                        <div class="text-sm text-gray-500 dark:text-gray-400">{{ product.description }}</div>
                      </td>
                      <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-white">{{ product.sku }}</td>
                      <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-white">₹{{ product.price.toLocaleString() }}</td>
                      <td class="px-6 py-4 whitespace-nowrap">
                        <span :class="[
                          'inline-flex px-2 py-1 text-xs font-semibold rounded-full',
                          getStockClass(product.stock)
                        ]">
                          {{ product.stock }}
                        </span>
                      </td>
                      <td class="px-6 py-4 whitespace-nowrap">
                        <span :class="[
                          'inline-flex px-2 py-1 text-xs font-semibold rounded-full',
                          getStatusClass(product.status)
                        ]">
                          {{ product.status }}
                        </span>
                      </td>
                      <td class="px-6 py-4 whitespace-nowrap text-sm font-medium">
                        <div class="flex space-x-2">
                          <button @click="viewProduct(product)" class="text-blue-600 dark:text-blue-400 hover:text-blue-900 dark:hover:text-blue-300">View</button>
                          <button @click="editProduct(product)" class="text-green-600 dark:text-green-400 hover:text-green-900 dark:hover:text-green-300">Edit</button>
                          <button @click="deleteProduct(product)" class="text-red-600 dark:text-red-400 hover:text-red-900 dark:hover:text-red-300">Delete</button>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div v-if="customerResults.length > 0 && (selectedEntity === 'all' || selectedEntity === 'customers')" class="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700">
              <div class="px-6 py-4 border-b border-gray-200 dark:border-gray-700">
                <h3 class="text-lg font-semibold text-gray-900 dark:text-white flex items-center">
                  <svg class="w-5 h-5 mr-2 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"></path>
                  </svg>
                  Customers ({{ customerResults.length }})
                </h3>
              </div>
              <div class="overflow-x-auto">
                <table class="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                  <thead class="bg-gray-50 dark:bg-gray-700">
                    <tr>
                      <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Name</th>
                      <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Email</th>
                      <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Location</th>
                      <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Total Spends</th>
                      <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Orders</th>
                      <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Status</th>
                      <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Actions</th>
                    </tr>
                  </thead>
                  <tbody class="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                    <tr v-for="customer in customerResults" :key="customer.id" class="hover:bg-gray-50 dark:hover:bg-gray-700">
                      <td class="px-6 py-4 whitespace-nowrap">
                        <div class="flex items-center">
                          <div class="flex-shrink-0 h-10 w-10">
                            <div class="h-10 w-10 rounded-full bg-gray-300 dark:bg-gray-600 flex items-center justify-center">
                              <span class="text-sm font-medium text-gray-700 dark:text-gray-300">
                                {{ customer.name.charAt(0).toUpperCase() }}
                              </span>
                            </div>
                          </div>
                          <div class="ml-4">
                            <div class="text-sm font-medium text-gray-900 dark:text-white">{{ customer.name }}</div>
                            <div class="text-sm text-gray-500 dark:text-gray-400">{{ customer.userId }}</div>
                          </div>
                        </div>
                      </td>
                      <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-white">{{ customer.email }}</td>
                      <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-white">{{ customer.location }}</td>
                      <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-white">₹{{ customer.totalSpends.toLocaleString() }}</td>
                      <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-white">{{ customer.totalOrders }}</td>
                      <td class="px-6 py-4 whitespace-nowrap">
                        <span :class="[
                          'inline-flex px-2 py-1 text-xs font-semibold rounded-full',
                          getCustomerStatusClass(customer.status)
                        ]">
                          {{ customer.status }}
                        </span>
                      </td>
                      <td class="px-6 py-4 whitespace-nowrap text-sm font-medium">
                        <div class="flex space-x-2">
                          <button @click="viewCustomer(customer)" class="text-blue-600 dark:text-blue-400 hover:text-blue-900 dark:hover:text-blue-300">View</button>
                          <button @click="toggleBlockCustomer(customer)" :class="[
                            'px-2 py-1 text-xs font-medium rounded-md transition-colors',
                            customer.status === 'active' 
                              ? 'bg-red-100 text-red-800 hover:bg-red-200 dark:bg-red-900/40 dark:text-red-300 dark:hover:bg-red-900/60'
                              : 'bg-green-100 text-green-800 hover:bg-green-200 dark:bg-green-900/40 dark:text-green-300 dark:hover:bg-green-900/60'
                          ]">
                            {{ customer.status === 'active' ? 'Block' : 'Unblock' }}
                          </button>
                          <button @click="deleteCustomer(customer)" class="text-red-600 dark:text-red-400 hover:text-red-900 dark:hover:text-red-300">Delete</button>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div v-if="orderResults.length > 0 && (selectedEntity === 'all' || selectedEntity === 'orders')" class="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700">
              <div class="px-6 py-4 border-b border-gray-200 dark:border-gray-700">
                <h3 class="text-lg font-semibold text-gray-900 dark:text-white flex items-center">
                  <svg class="w-5 h-5 mr-2 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"></path>
                  </svg>
                  Orders ({{ orderResults.length }})
                </h3>
              </div>
              <div class="overflow-x-auto">
                <table class="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                  <thead class="bg-gray-50 dark:bg-gray-700">
                    <tr>
                      <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">S. No</th>
                      <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Date</th>
                      <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Customer</th>
                      <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Total</th>
                      <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Status</th>
                      <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Actions</th>
                    </tr>
                  </thead>
                  <tbody class="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                    <tr v-for="order in orderResults" :key="order.id" class="hover:bg-gray-50 dark:hover:bg-gray-700">
                    <td class="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">{{ order.orderNumber || order.id }}</td>                   
                    <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-300">{{ order.date }}</td>
                      <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-white">{{ order.customer }}</td>
                      <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-white">₹{{ order.total.toLocaleString() }}</td>
                      <td class="px-6 py-4 whitespace-nowrap">
                        <span :class="[
                          'inline-flex px-2 py-1 text-xs font-semibold rounded-full',
                          getOrderStatusClass(order.status)
                        ]">
                          {{ order.status }}
                        </span>
                      </td>
                      <td class="px-6 py-4 whitespace-nowrap text-sm font-medium">
                        <div class="flex space-x-2">
                          <button @click="viewOrder(order)" class="text-blue-600 dark:text-blue-400 hover:text-blue-900 dark:hover:text-blue-300">View</button>
                          
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div v-if="hasSearched && totalResults === 0" class="text-center py-12">
              <div class="text-gray-400 dark:text-gray-500 mb-4">
                <svg class="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path>
                </svg>
              </div>
              <h3 class="text-lg font-medium text-gray-900 dark:text-white mb-2">No results found</h3>
              <p class="text-gray-500 dark:text-gray-400">Try adjusting your search terms or filters</p>
            </div>
          </div>

          <div v-else class="text-center py-12">
            <div class="text-gray-400 dark:text-gray-500 mb-4">
              <svg class="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path>
              </svg>
            </div>
            <h3 class="text-lg font-medium text-gray-900 dark:text-white mb-2">Start your search</h3>
            <p class="text-gray-500 dark:text-gray-400">Search across products, customers, and orders</p>
          </div>
        </div>
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Sidebar from '@/components/Sidebar.vue'
import Navbar from '@/components/Navbar.vue'
import api from '@/api'
interface Product {
  id: string
  name: string
  description: string
  image: string
  sku: string
  price: number
  stock: number
  category: string
  petType: string
  status: string
  tags: string[]
}

interface Customer {
  id: string
  userId: string
  name: string
  email: string
  dateJoined: string
  location: string
  totalSpends: number
  totalOrders: number
  status: 'active' | 'blocked'
}

interface Order {
  id: string
  order_id: number
  orderNumber: string
  date: string
  customer: string
  total: number
  status: string
}

const isOpen = ref(false)
const searchQuery = ref('')
const selectedEntity = ref('all')
const hasSearched = ref(false)


const productResults = ref<Product[]>([])
const customerResults = ref<Customer[]>([])
const orderResults = ref<Order[]>([])

const totalResults = computed(() => {
  return productResults.value.length + customerResults.value.length + orderResults.value.length
})

const performSearch = async () => {
  if (!searchQuery.value.trim()) {
    hasSearched.value = false
    productResults.value = []
    customerResults.value = []
    orderResults.value = []
    return
  }

  hasSearched.value = true

  try {
    const response = await api.get('/search', {
      params: {
        q: searchQuery.value,
        entity: selectedEntity.value
      }
    })

    const payload = (response.data && response.data.result) ? response.data.result : response.data

    productResults.value  = payload.products  || []
    customerResults.value = payload.customers || []
    orderResults.value    = (payload.orders || []).map((order: Order) => ({
      ...order,
      orderNumber: order.orderNumber || order.id,
      id: order.order_id || order.id
    }))
  } catch (error) {
    console.error('Error performing search:', error)
    productResults.value = []
    customerResults.value = []
    orderResults.value = []
  }
  updateURL()
}

const updateURL = () => {
  const queryParams: any = {}
  if (searchQuery.value.trim()) {
    queryParams.q = searchQuery.value
  }
  if (selectedEntity.value !== 'all') {
    queryParams.entity = selectedEntity.value
  }
  
  router.replace({ 
    name: 'SearchResults', 
    query: queryParams 
  })
}

const clearSearch = () => {
  searchQuery.value = ''
  selectedEntity.value = 'all'
  hasSearched.value = false
  productResults.value = []
  customerResults.value = []
  orderResults.value = []
  updateURL()
}

const getStockClass = (stock: number) => {
  if (stock === 0) return 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300'
  if (stock <= 10) return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-300'
  return 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300'
}

const getStatusClass = (status: string) => {
  const classes = {
    active: 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300',
    inactive: 'bg-gray-100 text-gray-800 dark:bg-gray-900/40 dark:text-gray-300',
    discontinued: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300'
  }
  return classes[status as keyof typeof classes] || 'bg-gray-100 text-gray-800 dark:bg-gray-900/40 dark:text-gray-300'
}

const getCustomerStatusClass = (status: string) => {
  const classes = {
    active: 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300',
    blocked: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300'
  }
  return classes[status as keyof typeof classes] || 'bg-gray-100 text-gray-800 dark:bg-gray-900/40 dark:text-gray-300'
}

const getOrderStatusClass = (status: string) => {
  const classes = {
    processing: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-300',
    shipped: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300',
    completed: 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300',
    cancelled: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300'
  }
  return classes[status as keyof typeof classes] || 'bg-gray-100 text-gray-800 dark:bg-gray-900/40 dark:text-gray-300'
}

const viewProduct = (product: Product) => {
  router.push({ name: 'products', query: { view: product.id } })
}

const editProduct = (product: Product) => {
  router.push({ name: 'products', query: { edit: product.id } })
}

const deleteProduct = (product: Product) => {
  if (confirm(`Are you sure you want to delete "${product.name}"?`)) {
    const index = productResults.value.findIndex(p => p.id === product.id)
    if (index !== -1) {
      productResults.value.splice(index, 1)
      performSearch() 
    }
  }
}

const viewCustomer = (customer: Customer) => {
  router.push({ name: 'customers', query: { view: customer.id } })
}

const toggleBlockCustomer = (customer: Customer) => {
  customer.status = customer.status === 'active' ? 'blocked' : 'active'
  performSearch()
}

const deleteCustomer = (customer: Customer) => {
  if (confirm(`Are you sure you want to delete customer "${customer.name}"?`)) {
    const index = customerResults.value.findIndex(c => c.id === customer.id)
    if (index !== -1) {
      customerResults.value.splice(index, 1)
      performSearch()
    }
  }
}

const viewOrder = (order: Order) => {
  router.push({ name: 'orders', query: { view: order.id } })
}

const editOrder = (order: Order) => {
  router.push({ name: 'orders', query: { edit: order.id } })
}

const deleteOrder = (order: Order) => {
  if (confirm(`Are you sure you want to delete order #${order.id}?`)) {
    const index = orderResults.value.findIndex(o => o.id === order.id)
    if (index !== -1) {
      orderResults.value.splice(index, 1)
      performSearch() 
    }
  }
}

const route = useRoute()
const router = useRouter()

watch(() => route.query, (newQuery) => {
  if (newQuery.q) {
    searchQuery.value = newQuery.q as string
  } else {
    searchQuery.value = ''
  }
  
  if (newQuery.entity) {
    selectedEntity.value = newQuery.entity as string
  } else {
    selectedEntity.value = 'all'
  }
  
  if (searchQuery.value) {
    performSearch()
  } else {
    hasSearched.value = false
    productResults.value = []
    customerResults.value = []
    orderResults.value = []
  }
}, { immediate: true })

onMounted(() => {
  const token = localStorage.getItem('token')
  const userString = localStorage.getItem('user')
  const user = userString ? JSON.parse(userString) : null

  if (!token) {
    alert('Please login first')
    router.push('/login')
    return
  } else if (!user?.is_admin) {
    alert('Access denied! Admins only.')
    router.push('/')
    return
  }
 
  if (route.query.q) {
    searchQuery.value = route.query.q as string
  }
  if (route.query.entity) {
    selectedEntity.value = route.query.entity as string
  }
  if (searchQuery.value) {
    performSearch()
  }
})
</script>