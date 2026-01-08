<template>
  <div class="flex min-h-screen bg-gray-50 dark:bg-gray-900 text-gray-800 dark:text-gray-100">
    <Sidebar :isOpen="isOpen" @close="isOpen = false" />

    <div class="flex-1 flex flex-col md:ml-64">
      <Navbar @toggle-sidebar="isOpen = !isOpen" />

      <main class="w-full py-8 px-4 sm:px-6 lg:px-8">
        <div class="space-y-8 max-w-6xl ml-4">
          <div class="mb-8">
            <h1 class="text-3xl font-bold text-gray-900 dark:text-white">Product Analysis</h1>
            <p class="mt-2 text-gray-600 dark:text-gray-400">Analyze product performance and trends</p>
          </div>

          <div class="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700">
            <div class="p-6">
              <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div class="flex flex-col gap-6">
                  <div class="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow">
                    <h3 class="text-lg font-semibold mb-4">Revenue vs Orders</h3>
                    <canvas id="totalSalesChart"></canvas>
                  </div>
                  <div class="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow">
                    <h3 class="text-lg font-semibold mb-4">No. of Orders (Yearly)</h3>
                    <canvas id="ordersChart"></canvas>
                  </div>
                </div>

                <div class="flex flex-col gap-6">
                  <div class="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow">
                    <h3 class="text-lg font-semibold mb-4">Product-wise Sales (in ₹) </h3>
                    <canvas id="productSalesChart"></canvas>
                  </div>
                  <div class="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow">
                    <h3 class="text-lg font-semibold mb-4">Monthly Revenue</h3>
                    <canvas id="monthlyGrowthChart"></canvas>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { Chart, registerables } from "chart.js"
import { useRouter } from 'vue-router'
import Sidebar from '@/components/Sidebar.vue'
import Navbar from '@/components/Navbar.vue'
import { useApi } from '@/composables/useApi'

const router = useRouter()
const api = useApi()
Chart.register(...registerables)

onMounted(async () => {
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

  await new Promise(resolve => setTimeout(resolve, 100))
  await fetchAnalysisData()
})

interface SalesByYear {
  [year: number]: {
    year: number
    revenue: number
    orders: number
  }
}

interface SalesByYearResponse {
  result: SalesByYear
}

interface MonthlyData {
  month: string
  revenue: number
  orders: number
}

interface MonthlyResponse {
  result: MonthlyData[]
}

interface ProductWiseData {
  product_id: number
  product_name: string
  total_revenue: number
  total_quantity: number
}

interface ProductWiseResponse {
  result: ProductWiseData[]
}

const isOpen = ref(false)
const currentYear = new Date().getFullYear()

let totalSalesChart: Chart | null = null
let productSalesChart: Chart | null = null
let monthlyGrowthChart: Chart | null = null
let ordersChart: Chart | null = null

const fetchAnalysisData = async () => {
  try {
    const salesResponse: SalesByYearResponse = await api.get('/analysis/sales')
    const salesData = salesResponse.result || {}
    
    const monthlyResponse: MonthlyResponse = await api.get('/analysis/monthly')
    const monthlyData = monthlyResponse.result || []
    
    const productWiseResponse: ProductWiseResponse = await api.get('/analysis/product-wise')
    const productWiseData = productWiseResponse.result || []
    
    createCharts(salesData, monthlyData, productWiseData)
  } catch (error: any) {
    console.error('Error fetching analysis data:', error)
    alert(error?.message || 'Failed to fetch analysis data')
    createCharts({}, [], [])
  }
}

const createCharts = (
  salesData: SalesByYear,
  monthlyData: MonthlyData[],
  productWiseData: ProductWiseData[]
) => {
  const years = Object.keys(salesData).map(y => parseInt(y)).sort()
  const revenues = years.map(year => {
    const revenue = salesData[year]?.revenue || 0
    return revenue / 100
  })
  
  const ctx1 = document.getElementById("totalSalesChart") as HTMLCanvasElement
  if (ctx1) {
    if (totalSalesChart) {
      totalSalesChart.destroy()
    }
    const points = years.map(year => ({
      x: salesData[year]?.orders || 0,
      y: revenues[years.indexOf(year)]
    }))
    totalSalesChart = new Chart(ctx1, {
      type: "scatter",
      data: {
        labels: years.map(y => y.toString()),
        datasets: [
          {
            label: "Revenue vs Orders",
            data: points,
            borderColor: "#2563eb",
            backgroundColor: "rgba(37,99,235,0.4)",
            pointRadius: 4,
            pointHoverRadius: 6
          }
        ]
      },
      options: {
        responsive: true,
        plugins: {
          tooltip: {
            callbacks: {
              label: function (context: any) {
                const x = context.raw?.x ?? 0
                const yHundreds = context.raw?.y ?? 0
                const yActual = Math.round(yHundreds * 100)
                return `Orders: ${Math.round(x)}, Revenue: ₹${yActual.toLocaleString()} `
              }
            }
          },
          legend: { position: "top" }
        },
        scales: {
          x: {
            beginAtZero: true,
            ticks: {
              precision: 0,
              callback: function (value: any) { return Math.round(value as number) }
            },
            title: { display: true, text: "Orders (Yearly)" }
          },
          y: {
            beginAtZero: true,
            ticks: {
              precision: 0,
              callback: function (value: any) { return Math.round(value as number) }
            },
            title: { display: true, text: "Revenue (Hundreds of ₹)" }
          }
        }
      }
    })
  }

  const ctx2 = document.getElementById("ordersChart") as HTMLCanvasElement
  if (ctx2) {
    if (ordersChart) {
      ordersChart.destroy()
    }
    
    const orders = years.map(year => {
      const orderCount = salesData[year]?.orders || 0
      return orderCount / 10
    })
    
    ordersChart = new Chart(ctx2, {
    type: "bar",
    data: {
      labels: years.map(y => y.toString()),
      datasets: [
        {
          label: "No. of Orders (Yearly)",
          data: orders,
          backgroundColor: "#f59e0b",
          borderRadius: 6
        }
      ]
    },
    options: {
      responsive: true,
      plugins: {
        legend: { position: "top" },
        tooltip: {
          callbacks: {
            label: function (context: any) {
              const scaled = context.parsed?.y ?? 0
              const actual = Math.round(scaled * 10)
              return `${actual} Orders`
            }
          }
        }
      },
      scales: {
        y: {
          beginAtZero: true,
          ticks: {
            callback: function (value: any) { return Number(value) * 10 },
            stepSize: 1
          }
        }
      }
    }})
  }

  const ctx3 = document.getElementById("productSalesChart") as HTMLCanvasElement
  if (ctx3) {
    if (productSalesChart) {
      productSalesChart.destroy()
    }
    
    const productNames = productWiseData.map(p => p.product_name)
    const productRevenues = productWiseData.map(p => p.total_revenue)
    
    productSalesChart = new Chart(ctx3, {
    type: "bar",
    data: {
      labels: productNames,
      datasets: [
        {
          label: "Sales (₹)",
          data: productRevenues,
          backgroundColor: [
            "#3b82f6",
            "#10b981",
            "#f59e0b",
            "#ef4444",
            "#8b5cf6",
            "#ec4899",
            "#06b6d4",
            "#84cc16",
            "#f97316",
            "#6366f1"
          ]
        }
      ]
    },
    options: {
      responsive: true,
      plugins: {
        legend: { display: true, position: "top" },
        tooltip: { 
          enabled: true,
          callbacks: {
            label: function (context: any) {
              const val = context.parsed?.y ?? 0
              return `₹${val.toLocaleString()}`
            }
          }
        }
      },
      scales: {
        y: { beginAtZero: true }
      }
    }})
  }

  const ctx4 = document.getElementById("monthlyGrowthChart") as HTMLCanvasElement
  if (ctx4) {
    if (monthlyGrowthChart) {
      monthlyGrowthChart.destroy()
    }
    
    const monthlyRevenues = monthlyData.map(m => m.revenue)
    const monthlyLabels = monthlyData.map(m => m.month)

    monthlyGrowthChart = new Chart(ctx4, {
    type: "line",
    data: {
      labels: monthlyLabels,
      datasets: [
        {
          label: "Monthly Revenue (₹)",
          data: monthlyRevenues,
          borderColor: "#10b981",
          backgroundColor: "rgba(16,185,129,0.2)",
          fill: true,
          tension: 0.4
        }
      ]
    },
    options: {
      responsive: true,
      plugins: {
        tooltip: {
          callbacks: {
            label: function (context: any) {
              const yValue = context.parsed?.y ?? 0
              return `₹${yValue.toLocaleString()}`
            }
          }
        },
        legend: { position: "top" }
      },
      scales: {
        y: { beginAtZero: true }
      }
    }})
  }
}

onBeforeUnmount(() => {
  totalSalesChart?.destroy()
  ordersChart?.destroy()
  productSalesChart?.destroy()
  monthlyGrowthChart?.destroy()
})
</script>