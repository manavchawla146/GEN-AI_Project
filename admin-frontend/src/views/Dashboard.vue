<template>
	
	<div class="flex min-h-screen bg-gray-50 dark:bg-gray-900 text-gray-800 dark:text-gray-100">
    	<Sidebar :isOpen="isOpen" @close="isOpen = false" />

    	<div class="flex-1 flex flex-col md:ml-64">
      		<Navbar @toggle-sidebar="isOpen = !isOpen" />

      <main class="w-full py-8 px-4 sm:px-6 lg:px-8">
        <div class="space-y-8 max-w-6xl ml-4">
			<div class="mb-8">
            <h1 class="text-3xl font-bold text-gray-900 dark:text-white">Dashboard</h1>
            <p class="mt-2 text-gray-600 dark:text-gray-400">Your application dashboard</p>
          </div>

					<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
						<div v-for="card in cards" :key="card.title" class="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-soft">
							<div class="flex items-center justify-between">
								<h3 :class="['inline-flex', 'items-center', 'px-3', 'py-1', 'rounded-full', 'text-xs', 'font-medium', getClass(card.title)]">{{ card.title }}</h3>
								<span :class="[card.badgeClass]">{{ card.badge }}</span>
							</div>
							<p class="mt-3 ml-2 text-3xl font-semibold text-gray-900 dark:text-gray-100">{{ card.value }}</p>
							<p class="mt-1  ml-2 text-xs text-gray-500" v-if="card.delta">{{ card.delta }}</p>
						</div>
					</div>

					<div class="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-6">
						<section class="lg:col-span-2 bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-soft">
							<h2 class="text-sm font-medium text-gray-700 dark:text-gray-200">Recent Orders</h2>
							<ul class="mt-4 divide-y divide-gray-100 dark:divide-gray-700">
								<li v-for="order in recentOrders" :key="order.id" class="flex items-center justify-between py-3">
									<span class="text-sm text-gray-700 dark:text-gray-200">Order ID   -  {{ order.orderNumber || order.id }}</span>
									<span class="text-xs text-gray-500">₹{{ order.total_price.toFixed(2) }}</span>
								</li>
							</ul>
						</section>
						<section class="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-soft">
							<h2 class="text-sm font-medium text-gray-700 dark:text-gray-200">Top Products</h2>
							<ul class="mt-4 space-y-3">
								<li v-for="product in topProducts" :key="product.id" class="flex items-center justify-between">
									<span class="text-sm text-gray-700 dark:text-gray-200">{{ product.name }} </span>
									<span class="text-xs text-gray-500">{{ product.sku }}</span>
								</li>
							</ul>
						</section>
					</div>
        </div>
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { onMounted } from 'vue'
import api from '@/api'


interface Card {
  title: string
  value: string
  delta?: string
  badge: string
  badgeClass: string
}

interface RecentOrder {
  id: number
  orderNumber?: string 
  total_price: number
}

interface TopProduct {
  id: number
  name: string
  sku: string
  sold: number
}

const router = useRouter()

onMounted(() => {
  const token = localStorage.getItem('token')
  const userString = localStorage.getItem('user')
  const user = userString ? JSON.parse(userString) : null

  if (!token) {
    alert('Please login first')
    router.push('/login')
  } else if (!user?.is_admin) {
    alert('Access denied! Admins only.')
    router.push('/')
  }

  fetchDashboardData()
  fetchRecentOrders()
  fetchTopProducts()
})

const getClass = (title: string) => {
  const classes: Record<string, string> = {
    Revenue: 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300',
    Orders: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300',
    Customers: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
    Inventory: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-300'
  }
  return classes[title] || 'bg-gray-100 text-gray-800 dark:bg-gray-900/40 dark:text-gray-300'
}

async function fetchDashboardData() {
  try {
    const response = await api.get('/dashboard/summary')
    cards.value = response.data.result
  } catch (error) {
    console.error('Error fetching dashboard data:', error)
  }
}

async function fetchRecentOrders() {
  try {
    const response = await api.get('/orders')
    recentOrders.value = response.data.result.slice(0, 5).map((order: any) => ({
      id: order.order_id,
      orderNumber: order.order_number,
      total_price: order.total_price,
    }))
  } catch (error) {
    console.error('Error fetching recent orders:', error)
  }
}

async function fetchTopProducts() {
  try {
    const response = await api.get('/products')
    topProducts.value = response.data.result.map((p: any) => ({
      id: p.product_id,
      name: p.name,
      sku: p.sku
    })).sort((a: any, b: any) => b.sold - a.sold).slice(0, 4)
  } catch (error) {
    console.error('Error fetching top products:', error)
  }
}

import Sidebar from '@/components/Sidebar.vue'
import Navbar from '@/components/Navbar.vue'

const isOpen = ref(false)
const cards = ref<Card[]>([])
const recentOrders = ref<RecentOrder[]>([])
const topProducts = ref<TopProduct[]>([])

</script>

<style scoped>
</style>