import { createRouter, createWebHistory, NavigationGuardNext, RouteLocationNormalized } from 'vue-router'
import Login from '@/views/Login.vue'
import Dashboard from '@/views/Dashboard.vue'
import Settings from '@/views/Settings.vue'
import Orders from '@/views/Orders.vue'
import Products from '@/views/Products.vue'
import Inventory from '@/views/Inventory.vue'
import Promo from '@/views/Promo.vue'
import Customers from '@/views/Customers.vue'
import Analysis from '@/views/Analysis.vue'
import FAQ from '@/views/FAQ.vue'
import SearchResults from '@/views/SearchResults.vue'

export const isAuthenticated = (): boolean => {
	return localStorage.getItem('token') !== null
}

const routes = [
	{ path: '/', redirect: '/dashboard' },
	{ path: '/login', name: 'login', component: Login, meta: { public: true } },
	{ path: '/dashboard', name: 'dashboard', component: Dashboard, meta: { requiresAuth: true, adminOnly: true } },
	{ path: '/settings', name: 'settings', component: Settings, meta: { requiresAuth: true, adminOnly: true } },
	{ path: '/orders', name: 'orders', component: Orders, meta: { requiresAuth: true, adminOnly: true } },
	{ path: '/products', name: 'products', component: Products, meta: { requiresAuth: true, adminOnly: true } },
	{ path: '/inventory', name: 'inventory', component: Inventory, meta: { requiresAuth: true, adminOnly: true } },
	{ path: '/promo', name: 'promo', component: Promo, meta: { requiresAuth: true, adminOnly: true } },
	{ path: '/customers', name: 'customers', component: Customers, meta: { requiresAuth: true, adminOnly: true } },
	{ path: '/analysis', name: 'analysis', component: Analysis, meta: { requiresAuth: true, adminOnly: true } },
	{ path: '/faq', name: 'faq', component: FAQ, meta: { requiresAuth: true, adminOnly: true } },
	{ path: '/search', name: 'SearchResults', component: SearchResults, meta: { requiresAuth: true, adminOnly: true } },
]

const router = createRouter({
	history: createWebHistory(),
	routes,
})

router.beforeEach((to: RouteLocationNormalized, _from: RouteLocationNormalized, next: NavigationGuardNext) => {
	const token = localStorage.getItem('token')
	const user = JSON.parse(localStorage.getItem('user') || 'null')

	if (to.meta.public) return next()

	if (to.meta.requiresAuth && !token) {
		return next({ name: 'login' })
	}

	if (to.meta.adminOnly && (!user || !user.is_admin)) {
		alert('Access denied! Admins only.')
		return next({ name: 'login' })
	}
	next()
})

export default router