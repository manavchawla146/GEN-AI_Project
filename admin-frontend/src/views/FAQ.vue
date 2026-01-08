<template>
  <div class="flex min-h-screen bg-gray-50 dark:bg-gray-900 text-gray-800 dark:text-gray-100">
    <Sidebar :isOpen="isOpen" @close="isOpen = false" />

    <div class="flex-1 flex flex-col md:ml-64">
      <Navbar @toggle-sidebar="isOpen = !isOpen" />

      <main class="w-full py-8 px-4 sm:px-6 lg:px-8">
        <div class="space-y-8 max-w-6xl ml-4">
          <div class="mb-8 flex justify-between items-center">
            <div>
              <h1 class="text-3xl font-bold text-gray-900 dark:text-white">FAQ</h1>
              <p class="mt-2 text-gray-600 dark:text-gray-400">Frequently asked questions and help center</p>
            </div>
            <div>
              <button
                v-if="!showAddFAQPage"
                @click="showAddFAQPage = true"
                class="bg-blue-600 text-white py-2 px-4 rounded-md shadow-sm hover:bg-blue-700 focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 dark:focus:ring-offset-gray-900 transition-colors flex items-center"
              >
                <svg class="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"></path>
                </svg>
                Add New Question
              </button>
            </div>
          </div>

          <AddFAQ
            v-if="showAddFAQPage"
            @close="showAddFAQPage = false"
            @faq-saved="handleFAQSaved"
          />

          <div v-else>
            <div class="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700">
              <div class="px-6 py-4 border-b border-gray-200 dark:border-gray-700">
                <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
                  <div>
                    <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Search FAQ</label>
                    <input
                      v-model="searchQuery"
                      type="text"
                      placeholder="Search..."
                      class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white bg-white text-gray-900"
                    />
                  </div>

                  <div>
                    <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Category</label>
                    <select
                      v-model="selectedCategory"
                      class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white bg-white text-gray-900"
                    >
                      <option value="">Question Category</option>
                      <option v-for="category in categories" :key="category" :value="category">{{ category }}</option>
                    </select>
                  </div>
                </div>

                <div class="flex justify-end">
                  <button
                    @click="clearFilters"
                    class="px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 transition-colors"
                  >
                    Clear Filters
                  </button>
                </div>
              </div>

              <div class="overflow-x-auto">
                <table class="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                  <thead class="bg-gray-50 dark:bg-gray-700">
                    <tr>
                      <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                        No.
                      </th>
                      <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                        Question
                      </th>
                      <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                        Answer
                      </th>
                      <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                        Category
                      </th>
                      <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody class="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                    <tr v-for="(faq, index) in filteredFAQ" :key="faq.id" class="hover:bg-gray-50 dark:hover:bg-gray-700">
                      <td class="px-6 py-4 whitespace-nowrap">
                        {{ index + 1 }}
                      </td>
                      <td class="px-6 py-4 whitespace-nowrap">
                        <div class="text-sm font-medium text-gray-900 dark:text-white">{{ faq.question }}</div>
                      </td>
                      <td class="px-6 py-4 whitespace-nowrap">
                        <div class="text-sm text-gray-500 dark:text-gray-400">{{ faq.answer }}</div>
                      </td>
                      <td class="px-6 py-4 whitespace-nowrap">
                        <div class="flex flex-wrap gap-1">
                          <span
                            v-for="c in faq.category"
                            :key="c"
                            class="inline-flex px-2 py-1 text-xs font-medium bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-200 rounded-full"
                          >
                            {{ c }}
                          </span>
                        </div>
                      </td>
                      <td class="px-6 py-4 whitespace-nowrap text-sm font-medium">
                        <div class="flex space-x-2">
                          <button
                            @click="viewFAQ(faq)"
                            class="text-blue-600 dark:text-blue-400 hover:text-blue-900 dark:hover:text-blue-300"
                          >
                            View
                          </button>
                          <button
                            @click="editFAQ(faq)"
                            class="text-green-600 dark:text-green-400 hover:text-green-900 dark:hover:text-green-300"
                          >
                            Edit
                          </button>
                          <button
                            @click="deleteFAQ(faq)"
                            class="text-red-600 dark:text-red-400 hover:text-red-900 dark:hover:text-red-300"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div v-if="filteredFAQ.length === 0" class="text-center py-12">
                <div class="text-gray-400 dark:text-gray-500 mb-4">
                  <svg class="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"></path>
                  </svg>
                </div>
                <h3 class="text-lg font-medium text-gray-900 dark:text-white mb-2">No FAQ found</h3>
                <p class="text-gray-500 dark:text-gray-400">No Questions match the current filters</p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>

    <div v-if="showEditModal" class="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
      <div class="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-2xl w-full max-h-screen overflow-y-auto">
        <div class="px-6 py-4 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
          <h3 class="text-lg font-semibold text-gray-900 dark:text-white">Edit FAQ</h3>
          <button @click="closeEditModal" class="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
            </svg>
          </button>
        </div>
        <div class="px-6 py-4">
          <div v-if="editingFAQ" class="space-y-4">
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Question</label>
                <textarea v-model="editingFAQ.question" rows="3" class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white resize-none bg-white text-gray-900"></textarea>
              </div>
              <div>
                <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Answer</label>
                <textarea v-model="editingFAQ.answer" rows="3" class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white resize-none bg-white text-gray-900"></textarea>
              </div>
              <div>
                <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Category</label>
                <input v-model="categoriesInput" type="text" placeholder="General" class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white bg-white text-gray-900">
              </div>
            </div>
            <div class="flex space-x-3 pt-4">
              <button @click="saveFAQ" class="flex-1 bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 transition-colors">
                Save Changes
              </button>
              <button @click="closeEditModal" class="flex-1 bg-gray-300 dark:bg-gray-600 text-gray-700 dark:text-gray-300 py-2 px-4 rounded-md hover:bg-gray-400 dark:hover:bg-gray-500 transition-colors">
                Cancel
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-if="showViewModal" class="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
      <div class="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-2xl w-full max-h-96 overflow-y-auto">
        <div class="px-6 py-4 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
          <h3 class="text-lg font-semibold text-gray-900 dark:text-white">FAQ</h3>
          <button @click="closeViewModal" class="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
            </svg>
          </button>
        </div>
        <div class="px-6 py-4">
          <div v-if="selectedFAQ" class="space-y-4">
            <div class="flex items-start space-x-4">
              <div class="flex-1">
                <h4 class="text-gray-900 dark:text-gray-100 mt-1 font-semibold">Question: {{ selectedFAQ.question }}</h4>
                <div class="flex items-center space-x-4 mt-2">
                  <h4 class="text-gray-900 dark:text-gray-100 mt-1 font-semibold">Answer: {{ selectedFAQ.answer }}</h4>
                </div>
              </div>
            </div>
            
            <div class="pt-4 border-t border-gray-200 dark:border-gray-700">
              <label class="text-sm font-medium text-gray-900 dark:text-gray-100 font-semibold">Category</label>
              <div class="flex flex-wrap gap-2 mt-2">
                <span
                  v-for="c in selectedFAQ.category"
                  :key="c"
                  class="inline-flex px-2 py-1 text-xs font-medium bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-200 rounded-full"
                >
                  {{ c }}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-if="showDeleteModal" class="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
      <div class="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-md w-full">
        <div class="px-6 py-4 border-b border-gray-200 dark:border-gray-700">
          <h3 class="text-lg font-semibold text-gray-900 dark:text-white">Delete FAQ</h3>
        </div>
        <div class="px-6 py-4">
          <p class="text-gray-600 dark:text-gray-400 mb-4">
            Are you sure you want to delete "{{ FAQToDelete ? FAQToDelete.question : '' }}"? This action cannot be undone.
          </p>
          <div class="flex space-x-3">
            <button @click="confirmDeleteFAQ" class="flex-1 bg-red-600 text-white py-2 px-4 rounded-md hover:bg-red-700 focus:ring-2 focus:ring-red-500 focus:ring-offset-2 transition-colors">
              Delete
            </button>
            <button @click="closeDeleteModal" class="flex-1 bg-gray-300 dark:bg-gray-600 text-gray-700 dark:text-gray-300 py-2 px-4 rounded-md hover:bg-gray-400 dark:hover:bg-gray-500 transition-colors">
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useApi } from '@/composables/useApi'

const router = useRouter()
const api = useApi()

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
})

import Sidebar from '@/components/Sidebar.vue'
import Navbar from '@/components/Navbar.vue'
import AddFAQ from '@/views/AddFAQ.vue'

interface RawFaqApiItem {
  faq_id: number
  question: string
  answer: string
  category: string | string[]
}

interface FaqApiResponse {
  result: RawFaqApiItem[]
}

interface FAQ {
  id: number
  question: string
  answer: string
  category: string[]
}

const isOpen = ref(false)
const showAddFAQPage = ref(false)
const searchQuery = ref('')
const selectedCategory = ref('')

const showEditModal = ref(false)
const showViewModal = ref(false)
const showDeleteModal = ref(false)
const editingFAQ = ref<FAQ | null>(null)
const selectedFAQ = ref<FAQ | null>(null)
const FAQToDelete = ref<FAQ | null>(null)
const categoriesInput = ref('')

const categories = computed(() => {
  const uniqueCategories = new Set<string>()
  faqs.value.forEach(faq => {
      const cats = Array.isArray(faq.category) ? faq.category : [faq.category]
      cats.forEach(c => uniqueCategories.add(c))
  })
  return Array.from(uniqueCategories)
})

const faqs = ref<FAQ[]>([])

onMounted(fetchFAQs)

async function fetchFAQs() {
  try {
    const response: FaqApiResponse = await api.get('/faqs')
    console.log('API Response:', response)
    faqs.value = response.result.map((f: RawFaqApiItem) => ({
      id: f.faq_id,
      question: f.question,
      answer: f.answer,
      category: f.category ? String(f.category).split(',').map((fc: string) => fc.trim()) : []
    }))
  } catch (error: any) {
    console.error('Error fetching FAQs:', error)
    alert(error?.message || 'Failed to fetch FAQs')
  }
}

const filteredFAQ = computed(() => {
  let filtered = faqs.value

  if (searchQuery.value) {
    const query = searchQuery.value.toLowerCase()
    filtered = filtered.filter(faq => 
      faq.question.toLowerCase().includes(query) ||
      faq.answer.toLowerCase().includes(query)
    )
  }

  if (selectedCategory.value) {
    filtered = filtered.filter(faq => faq.category.includes(selectedCategory.value))
  }

  return filtered
})

const clearFilters = () => {
  searchQuery.value = ''
  selectedCategory.value = ''
}

const editFAQ = (faq: FAQ) => {
  editingFAQ.value = {
    id: faq.id,
    question: faq.question,
    answer: faq.answer,
    category: [...faq.category]
  }
  categoriesInput.value = faq.category.join(', ')
  showEditModal.value = true
}

const closeEditModal = () => {
  showEditModal.value = false
  editingFAQ.value = null
  categoriesInput.value = ''
}

const viewFAQ = (faq: FAQ) => {
  selectedFAQ.value = faq
  showViewModal.value = true
}

const closeViewModal = () => {
  showViewModal.value = false
  selectedFAQ.value = null
}

const deleteFAQ = (faq: FAQ) => {
  FAQToDelete.value = faq
  showDeleteModal.value = true
}

const closeDeleteModal = () => {
  showDeleteModal.value = false
  FAQToDelete.value = null
}

const confirmDeleteFAQ = async () => {
  if (FAQToDelete.value) {
    try {
      await api.del(`/faqs/${FAQToDelete.value.id}`)
      faqs.value = faqs.value.filter(faq => faq.id !== FAQToDelete.value!.id)
      closeDeleteModal()
    } catch (error: any) {
      console.error('Error deleting FAQ:', error)
      alert(error?.message || 'Failed to delete FAQ')
    }
  }
}

const saveFAQ = async () => {
  if (editingFAQ.value) {
    const category = categoriesInput.value.trim()
    const body = {
      question: editingFAQ.value.question,
      answer: editingFAQ.value.answer,
      category: categoriesInput.value
    }
    try {
      await api.put(`/faqs/${editingFAQ.value.id}`, body)
      await fetchFAQs()
      closeEditModal()
    } catch (error: any) {
      console.error('Error updating FAQ:', error)
      alert(error?.message || 'Failed to update FAQ')
    }
  }
}

type NewFAQ = Omit<FAQ, 'id'>

const handleFAQSaved = (newFAQ: NewFAQ) => {
  fetchFAQs()
  showAddFAQPage.value = false
}

</script>