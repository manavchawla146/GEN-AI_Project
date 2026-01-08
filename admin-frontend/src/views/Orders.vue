<template>
  <div class="flex min-h-screen bg-gray-50 dark:bg-gray-900 text-gray-800 dark:text-gray-100">
    <Sidebar :isOpen="isOpen" @close="isOpen = false" />

    <div class="flex-1 flex flex-col md:ml-64">
      <Navbar @toggle-sidebar="isOpen = !isOpen" />

      <main class="w-full py-8 px-4 sm:px-6 lg:px-8">
        <div class="space-y-8 max-w-6xl ml-4">
          <div class="mb-8">
            <h1 class="text-3xl font-bold text-gray-900 dark:text-white">Orders</h1>
            <p class="mt-2 text-gray-600 dark:text-gray-400">Manage and track customer orders</p>
          </div>

          <div v-if="errorMsg" class="mb-4 rounded-lg border border-red-300 bg-red-50 text-red-700 px-3 py-2 text-sm">
            {{ errorMsg }}
          </div>

          <div class="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700">
            <div class="px-6 py-4 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
              <div class="flex space-x-1 bg-gray-100 dark:bg-gray-700 rounded-lg p-1">
                <button
                  v-for="tab in statusTabs"
                  :key="tab.key"
                  @click="activeTab = tab.key"
                  :class="[
                    'px-4 py-2 text-sm font-medium rounded-md transition-colors',
                    activeTab === tab.key
                      ? 'bg-white dark:bg-gray-600 text-gray-900 dark:text-white shadow-sm'
                      : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
                  ]"
                >
                  {{ tab.label }}
                  <span v-if="tab.count > 0" class="ml-2 px-2 py-0.5 text-xs bg-gray-200 dark:bg-gray-500 rounded-full">
                    {{ tab.count }}
                  </span>
                </button>
              </div>
              <button
                @click="exportToCSV"
                class="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 focus:ring-2 focus:ring-green-500 focus:ring-offset-2 transition-colors flex items-center space-x-2"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path>
                </svg>
                <span>Export CSV</span>
              </button>
            </div>

            <div class="overflow-x-auto">
              <table class="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                <thead class="bg-gray-50 dark:bg-gray-700">
                  <tr>
                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                      Order ID
                    </th>
                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                      Date
                    </th>
                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                      Customer
                    </th>
                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                      Total
                    </th>
                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                      Status
                    </th>
                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                      Payment
                    </th>
                    <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody class="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                  <tr v-for="order in filteredOrders" :key="order.id" class="hover:bg-gray-50 dark:hover:bg-gray-700">
                    <td class="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">
                      #{{ order.orderNumber || order.id }}
                    </td>
                    <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-300">
                      {{ formatDate(order.date) }}
                    </td>
                    <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-white">
                      <div>{{ order.customer }}</div>
                      <div v-if="order.customerEmail" class="text-xs text-gray-500 dark:text-gray-400">{{ order.customerEmail }}</div>
                    </td>
                    <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-white">
                      ₹{{ order.total.toLocaleString() }}
                    </td>
                    <td class="px-6 py-4 whitespace-nowrap">
                      <span :class="[
                        'inline-flex px-2 py-1 text-xs font-semibold rounded-full',
                        getStatusClass(order.status)
                      ]">
                        {{ order.status }}
                      </span>
                    </td>
                    <td class="px-6 py-4 whitespace-nowrap">
                      <span v-if="order.status.toLowerCase() === 'cancelled' && order.paymentStatus.toLowerCase() === 'pending'" class="text-gray-500 dark:text-gray-400">
                        -
                      </span>
                      <span v-else :class="[
                        'inline-flex px-2 py-1 text-xs font-semibold rounded-full',
                        order.paymentStatus === 'paid' ? 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300' : 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-300'
                      ]">
                        {{ order.paymentStatus }}
                      </span>
                    </td>
                    <td class="px-6 py-4 whitespace-nowrap text-sm font-medium">
                      <div class="flex space-x-2">
                        <button
                          @click="viewOrder(order)"
                          class="text-blue-600 dark:text-blue-400 hover:text-blue-900 dark:hover:text-blue-300"
                        >
                          View
                        </button>
                        <button
                            v-if="order.status.toLowerCase() !== 'cancelled'"
                            @click="editOrder(order)"
                            class="text-green-600 dark:text-green-400 hover:text-green-900 dark:hover:text-green-300"
                          >
                            Edit
                          </button>
                        <button
                          v-if="order.status.toLowerCase() !== 'completed' && order.status.toLowerCase() !== 'cancelled'"
                          @click="deleteOrder(order)"
                          class="text-red-600 dark:text-red-400 hover:text-red-900 dark:hover:text-red-300"
                        >
                          Cancel
                        </button>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div v-if="filteredOrders.length === 0" class="text-center py-12">
              <div class="text-gray-400 dark:text-gray-500 mb-4">
                <svg class="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"></path>
                </svg>
              </div>
              <h3 class="text-lg font-medium text-gray-900 dark:text-white mb-2">No orders found</h3>
              <p class="text-gray-500 dark:text-gray-400">No orders match the current filter</p>
            </div>
          </div>
        </div>
      </main>
    </div>

    <div v-if="showViewModal" class="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
      <div class="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto">
        <div class="px-6 py-4 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
          <h3 class="text-lg font-semibold text-gray-900 dark:text-white">Order Details</h3>
          <button @click="closeViewModal" class="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
            </svg>
          </button>
        </div>
        <div class="px-6 py-4">
          <div v-if="selectedOrder" class="space-y-6">
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="text-sm font-medium text-gray-500 dark:text-gray-400">Order Number</label>
                <p class="text-lg font-semibold text-gray-900 dark:text-white">#{{ selectedOrder.orderNumber || selectedOrder.id }}</p>
              </div>
              <div>
                <label class="text-sm font-medium text-gray-500 dark:text-gray-400">Date</label>
                <p class="text-lg text-gray-900 dark:text-white">{{ formatDate(selectedOrder.date) }}</p>
              </div>
              <div>
                <label class="text-sm font-medium text-gray-500 dark:text-gray-400">Customer</label>
                <p class="text-lg text-gray-900 dark:text-white">{{ selectedOrder.customer }}</p>
                <p v-if="selectedOrder.customerEmail" class="text-sm text-gray-500 dark:text-gray-400">{{ selectedOrder.customerEmail }}</p>
              </div>
              <div>
                <label class="text-sm font-medium text-gray-500 dark:text-gray-400">Status</label>
                <span :class="[
                  'inline-flex px-3 py-1 text-sm font-semibold rounded-full',
                  getStatusClass(selectedOrder.status)
                ]">
                  {{ selectedOrder.status }}
                </span>
              </div>
              <div>
                <label class="text-sm font-medium text-gray-500 dark:text-gray-400">Payment Status</label>
                <span v-if="selectedOrder.status.toLowerCase() === 'cancelled' && selectedOrder.paymentStatus.toLowerCase() === 'pending'" class="text-gray-500 dark:text-gray-400">
                  -
                </span>
                <span v-else :class="[
                  'inline-flex px-3 py-1 text-sm font-semibold rounded-full',
                  selectedOrder.paymentStatus === 'paid' ? 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300' : 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-300'
                ]">
                  {{ selectedOrder.paymentStatus }}
                </span>
              </div>
            </div>
            <div v-if="selectedOrder.cancellationReason" class="pt-4 border-t border-gray-200 dark:border-gray-700">
              <label class="text-sm font-medium text-gray-500 dark:text-gray-400">Cancellation Reason</label>
              <p class="text-sm text-gray-900 dark:text-white mt-1">{{ selectedOrder.cancellationReason }}</p>
            </div>
            <div class="pt-4 border-t border-gray-200 dark:border-gray-700">
              <h4 class="text-md font-medium text-gray-900 dark:text-white mb-3">Order Summary</h4>
              <div class="space-y-2">
                <div class="flex justify-between text-sm">
                  <span class="text-gray-600 dark:text-gray-400">Subtotal:</span>
                  <span class="text-gray-900 dark:text-white">₹{{ (selectedOrder.subtotal || selectedOrder.total).toLocaleString() }}</span>
                </div>
                <div v-if="selectedOrder.discountAmount && selectedOrder.discountAmount > 0" class="flex justify-between text-sm">
                  <span class="text-gray-600 dark:text-gray-400">Discount:</span>
                  <span class="text-green-600 dark:text-green-400">-₹{{ selectedOrder.discountAmount.toLocaleString() }}</span>
                </div>
                <div v-if="selectedOrder.shippingCost !== undefined" class="flex justify-between text-sm">
                  <span class="text-gray-600 dark:text-gray-400">Shipping:</span>
                  <span class="text-gray-900 dark:text-white">₹{{ (selectedOrder.shippingCost || 0).toLocaleString() }}</span>
                </div>
                <div v-if="selectedOrder.taxAmount && selectedOrder.taxAmount > 0" class="flex justify-between text-sm">
                  <span class="text-gray-600 dark:text-gray-400">Tax:</span>
                  <span class="text-gray-900 dark:text-white">₹{{ selectedOrder.taxAmount.toLocaleString() }}</span>
                </div>
                <div class="flex justify-between text-base font-semibold pt-2 border-t border-gray-200 dark:border-gray-700">
                  <span class="text-gray-900 dark:text-white">Total:</span>
                  <span class="text-gray-900 dark:text-white">₹{{ selectedOrder.total.toLocaleString() }}</span>
                </div>
              </div>
            </div>
            <div class="pt-4 border-t border-gray-200 dark:border-gray-700">
              <h4 class="text-md font-medium text-gray-900 dark:text-white mb-3">Order Items</h4>
              <div v-if="selectedOrder.items && selectedOrder.items.length > 0" class="space-y-2">
                <div v-for="item in selectedOrder.items" :key="item.order_item_id" class="flex justify-between items-center py-2 border-b border-gray-100 dark:border-gray-700">
                  <div>
                    <span class="text-sm font-medium text-gray-900 dark:text-white">{{ item.product_name }}</span>
                    <span class="text-sm text-gray-600 dark:text-gray-400 ml-2">x{{ item.quantity }}</span>
                  </div>
                  <span class="text-sm font-medium text-gray-900 dark:text-white">₹{{ item.total_price.toLocaleString() }}</span>
                </div>
              </div>
              <div v-else class="text-sm text-gray-500 dark:text-gray-400">No items found</div>
            </div>
            <div class="pt-4 border-t border-gray-200 dark:border-gray-700">
              <div class="flex justify-between items-center mb-3">
                <h4 class="text-md font-medium text-gray-900 dark:text-white">Shipments</h4>
                <button
                  v-if="selectedOrder.status.toLowerCase() !== 'cancelled' && selectedOrder.status.toLowerCase() !== 'completed'"
                  @click="showAddShipmentModal = true"
                  class="px-3 py-1.5 text-sm bg-blue-600 text-white rounded-md hover:bg-blue-700 focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 transition-colors flex items-center"
                >
                  <svg class="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"></path>
                  </svg>
                  Add Shipment
                </button>
              </div>
              <div v-if="selectedOrder.shipments && selectedOrder.shipments.length > 0" class="space-y-3">
                <div v-for="shipment in selectedOrder.shipments" :key="shipment.shipment_id" class="p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
                  <div class="grid grid-cols-2 gap-2 text-sm">
                    <div>
                      <span class="text-gray-500 dark:text-gray-400">Carrier:</span>
                      <span class="ml-2 text-gray-900 dark:text-white">{{ shipment.carrier || 'N/A' }}</span>
                    </div>
                    <div>
                      <span class="text-gray-500 dark:text-gray-400">Status:</span>
                      <span class="ml-2 text-gray-900 dark:text-white">{{ shipment.status }}</span>
                    </div>
                    <div v-if="shipment.tracking_number">
                      <span class="text-gray-500 dark:text-gray-400">Tracking:</span>
                      <span class="ml-2 text-gray-900 dark:text-white">{{ shipment.tracking_number }}</span>
                    </div>
                    <div v-if="shipment.shipped_at">
                      <span class="text-gray-500 dark:text-gray-400">Shipped:</span>
                      <span class="ml-2 text-gray-900 dark:text-white">{{ formatDate(shipment.shipped_at) }}</span>
                    </div>
                  </div>
                  <div class="mt-2">
                    <button
                      @click="openEditShipment(shipment)"
                      class="text-indigo-600 dark:text-indigo-400 hover:text-indigo-900 dark:hover:text-indigo-300 text-sm"
                    >
                      Edit Shipment
                    </button>
                  </div>
                </div>
              </div>
              <div v-else class="text-sm text-gray-500 dark:text-gray-400">No shipments yet</div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-if="showEditModal" class="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
      <div class="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-md w-full">
        <div class="px-6 py-4 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
          <h3 class="text-lg font-semibold text-gray-900 dark:text-white">Edit Order Status</h3>
          <button @click="closeEditModal" class="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
            </svg>
          </button>
        </div>
        <div class="px-6 py-4">
          <div v-if="editingOrder" class="space-y-4">
            <div>
              <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Order Number</label>
              <p class="text-sm text-gray-900 dark:text-white">#{{ editingOrder.orderNumber || editingOrder.id }}</p>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Customer</label>
              <p class="text-sm text-gray-900 dark:text-white">{{ editingOrder.customer }}</p>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Total</label>
              <p class="text-sm text-gray-900 dark:text-white">₹{{ editingOrder.total.toLocaleString() }}</p>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Status *</label>
              <select v-model="editingOrder.status" class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white bg-white text-gray-900">
                <option value="processing">Processing</option>
                <option value="shipped">Shipped</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
            <div class="flex space-x-3 pt-4">
              <button @click="saveOrder" class="flex-1 bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 transition-colors">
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

    <div v-if="showDeleteModal" class="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
      <div class="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-md w-full">
        <div class="px-6 py-4 border-b border-gray-200 dark:border-gray-700">
          <h3 class="text-lg font-semibold text-gray-900 dark:text-white">Cancel Order</h3>
        </div>
        <div class="px-6 py-4">
          <p class="text-gray-600 dark:text-gray-400 mb-4">
            Are you sure you want to cancel order #{{ orderToDelete?.orderNumber || orderToDelete?.id }}? This will mark the order as cancelled.
          </p>
          <div v-if="errorMsg" class="mb-4 rounded-lg border border-red-300 bg-red-50 text-red-700 px-3 py-2 text-sm">
            {{ errorMsg }}
          </div>
          <div class="mb-4">
            <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Cancellation Reason *</label>
            <textarea
              v-model="cancellationReason"
              rows="3"
              placeholder="Enter reason for cancellation..."
              class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white bg-white text-gray-900"
              required
            ></textarea>
          </div>
          <div class="flex space-x-3">
            <button @click="confirmDelete" :disabled="!cancellationReason.trim()" class="flex-1 bg-red-600 text-white py-2 px-4 rounded-md hover:bg-red-700 focus:ring-2 focus:ring-red-500 focus:ring-offset-2 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed">
              Cancel Order
            </button>
            <button @click="closeDeleteModal" class="flex-1 bg-gray-300 dark:bg-gray-600 text-gray-700 dark:text-gray-300 py-2 px-4 rounded-md hover:bg-gray-400 dark:hover:bg-gray-500 transition-colors">
              Close
            </button>
          </div>
        </div>
      </div>
    </div>

    <div v-if="showAddShipmentModal" class="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
      <div class="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-md w-full">
        <div class="px-6 py-4 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
          <h3 class="text-lg font-semibold text-gray-900 dark:text-white">Add Shipment</h3>
          <button @click="closeAddShipmentModal" class="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
            </svg>
          </button>
        </div>
        <div class="px-6 py-4">
          <div v-if="selectedOrder" class="space-y-4">
            <div>
              <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Order Number</label>
              <p class="text-sm text-gray-900 dark:text-white">#{{ selectedOrder.orderNumber || selectedOrder.id }}</p>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Carrier *</label>
              <input
                v-model="newShipment.carrier"
                type="text"
                placeholder="e.g., Delhivery, Bluedart, DTDC, etc."
                class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white bg-white text-gray-900"
              />
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Tracking Number</label>
              <input
                v-model="newShipment.tracking_number"
                type="text"
                placeholder="Enter tracking number"
                class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white bg-white text-gray-900"
              />
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Status</label>
              <select
                v-model="newShipment.status"
                class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white bg-white text-gray-900"
              >
                <option value="shipped">Shipped</option>
              </select>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Notes</label>
              <textarea
                v-model="newShipment.notes"
                rows="3"
                placeholder="Additional notes (optional)"
                class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white bg-white text-gray-900"
              ></textarea>
            </div>
            <div class="flex space-x-3 pt-4">
              <button @click="saveShipment" class="flex-1 bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 transition-colors">
                Create Shipment
              </button>
              <button @click="closeAddShipmentModal" class="flex-1 bg-gray-300 dark:bg-gray-600 text-gray-700 dark:text-gray-300 py-2 px-4 rounded-md hover:bg-gray-400 dark:hover:bg-gray-500 transition-colors">
                Cancel
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

  <div v-if="showEditShipmentModal" class="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
    <div class="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-md w-full">
      <div class="px-6 py-4 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
        <h3 class="text-lg font-semibold text-gray-900 dark:text-white">Edit Shipment</h3>
        <button @click="closeEditShipmentModal" class="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
          <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
          </svg>
        </button>
      </div>
      <div class="px-6 py-4">
        <div v-if="editingShipment" class="space-y-4">
          <div>
            <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Carrier *</label>
            <input
              v-model="editingShipment.carrier"
              type="text"
              class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white bg-white text-gray-900"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Tracking Number</label>
            <input
              v-model="editingShipment.tracking_number"
              type="text"
              class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white bg-white text-gray-900"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Status</label>
            <select
              v-model="editingShipment.status"
              class="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:text-white bg-white text-gray-900"
              disabled
            >
              <option value="shipped">Shipped</option>
            </select>
          </div>
          <div class="flex space-x-3 pt-4">
            <button @click="saveEditedShipment" class="flex-1 bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 transition-colors">
              Save Changes
            </button>
            <button @click="closeEditShipmentModal" class="flex-1 bg-gray-300 dark:bg-gray-600 text-gray-700 dark:text-gray-300 py-2 px-4 rounded-md hover:bg-gray-400 dark:hover:bg-gray-500 transition-colors">
              Cancel
            </button>
          </div>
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
import Sidebar from '@/components/Sidebar.vue'
import Navbar from '@/components/Navbar.vue'

const router = useRouter()
const api = useApi()

interface RawOrderApiItem {
  order_id: number
  order_number: string
  user_id: number
  order_status: string
  payment_status: string
  total_price: number
  order_date: string
}

interface RawUserApiItem {
  user_id: number
  full_name: string
  email: string
}

interface OrderApiResponse {
  result: RawOrderApiItem[]
}

interface UserApiResponse {
  result: RawUserApiItem[]
}

interface Order {
  id: string
  orderNumber: string
  date: string
  customer: string
  customerEmail: string
  userId: number
  total: number
  status: string
  paymentStatus: string
}

interface OrderDetail {
  id: string
  orderNumber: string
  date: string
  customer: string
  customerEmail: string
  userId: number
  total: number
  subtotal?: number
  discountAmount?: number
  shippingCost?: number
  taxAmount?: number
  status: string
  paymentStatus: string
  cancellationReason?: string
  items: Array<{
    order_item_id: number
    product_id: number | null
    product_name: string
    quantity: number
    price_at_purchase: number
    total_price: number
  }>
  shipments: Array<{
    shipment_id: number
    carrier: string | null
    tracking_number: string | null
    status: string
    shipped_at: string | null
    delivered_at: string | null
  }>
}

const isOpen = ref(false)
const activeTab = ref('all')
const errorMsg = ref('')

const showViewModal = ref(false)
const showEditModal = ref(false)
const showDeleteModal = ref(false)
const showAddShipmentModal = ref(false)
const showEditShipmentModal = ref(false)
const selectedOrder = ref<OrderDetail | null>(null)
const editingOrder = ref<Order | null>(null)
const orderToDelete = ref<Order | null>(null)
const cancellationReason = ref('')

const newShipment = ref({
  carrier: '',
  tracking_number: '',
  status: 'shipped',
  notes: ''
})

const userMap = ref<Map<number, { name: string; email: string }>>(new Map())

const statusTabs = ref([
  { key: 'all', label: 'All', count: 0 },
  { key: 'processing', label: 'Processing', count: 0 },
  { key: 'shipped', label: 'Shipped', count: 0 },
  { key: 'completed', label: 'Completed', count: 0 },
  { key: 'cancelled', label: 'Cancelled', count: 0 }
])

const orders = ref<Order[]>([])

const filteredOrders = computed(() => {
  const priority: Record<string, number> = {
    processing: 1,
    shipped: 2,
    cancelled: 3,
    completed: 4,
  }
  const list = activeTab.value === 'all'
    ? orders.value
    : orders.value.filter(order => order.status.toLowerCase() === activeTab.value.toLowerCase())
  return [...list].sort((a, b) => {
    const pa = priority[a.status.toLowerCase()] ?? 99
    const pb = priority[b.status.toLowerCase()] ?? 99
    if (pa !== pb) return pa - pb
    return (new Date(b.date).getTime()) - (new Date(a.date).getTime())
  })
})

const getStatusClass = (status: string) => {
  const statusLower = status.toLowerCase()
  const classes: Record<string, string> = {
    processing: 'bg-gray-100 text-gray-800 dark:bg-gray-900/40 dark:text-gray-300',
    shipped: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300',
    completed: 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300',
    cancelled: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300'
  }
  return classes[statusLower] || 'bg-gray-100 text-gray-800 dark:bg-gray-900/40 dark:text-gray-300'
}

const formatDate = (dateString: string) => {
  if (!dateString) return ""

  const normalized = dateString.endsWith("Z") ? dateString : dateString + "Z"
  const date = new Date(normalized)

  return date
    .toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    })
    .replace(",", " at")
}

async function fetchUsers() {
  try {
    const response: UserApiResponse = await api.get('/users')
    const users = response.result || []
    const map = new Map<number, { name: string; email: string }>()
    users.forEach((u: RawUserApiItem) => {
      map.set(u.user_id, { name: u.full_name, email: u.email })
    })
    userMap.value = map
  } catch (e) {
    console.error('Error fetching users:', e)
  }
}

async function fetchOrders() {
  try {
    errorMsg.value = ''
    const response: OrderApiResponse = await api.get('/orders')
    const data = response.result || []
    
    if (userMap.value.size === 0) {
      await fetchUsers()
    }
    
    orders.value = data.map((o: RawOrderApiItem) => {
      const user = userMap.value.get(o.user_id)
      return {
        id: String(o.order_id),
        orderNumber: o.order_number,
        date: o.order_date,
        customer: user?.name || `User #${o.user_id}`,
        customerEmail: user?.email || '',
        userId: o.user_id,
        total: o.total_price,
        status: o.order_status,
        paymentStatus: o.payment_status
      }
    })
    
    updateTabCounts()
  } catch (e: any) {
    console.error('Error fetching orders:', e)
    errorMsg.value = e?.message || 'Failed to fetch orders'
  }
}

const viewOrder = async (order: Order) => {
  try {
    errorMsg.value = ''
    const response: any = await api.get(`/orders/${order.id}`)
    const orderData = response.result || {}
    
    const user = userMap.value.get(order.userId)
    selectedOrder.value = {
      id: order.id,
      orderNumber: order.orderNumber,
      date: order.date,
      customer: user?.name || order.customer,
      customerEmail: user?.email || order.customerEmail,
      userId: order.userId,
      total: orderData.total_price || order.total,
      subtotal: orderData.subtotal,
      discountAmount: orderData.discount_amount,
      shippingCost: orderData.shipping_cost,
      taxAmount: orderData.tax_amount,
      status: orderData.status || order.status,
      paymentStatus: orderData.payment_status || order.paymentStatus,
      cancellationReason: orderData.cancellation_reason,
      items: orderData.items || [],
      shipments: orderData.shipments || []
    }
    showViewModal.value = true
  } catch (e: any) {
    console.error('Error fetching order details:', e)
    errorMsg.value = e?.message || 'Failed to fetch order details'
  }
}

const closeViewModal = () => {
  showViewModal.value = false
  selectedOrder.value = null
  showAddShipmentModal.value = false
}

const closeAddShipmentModal = () => {
  showAddShipmentModal.value = false
  newShipment.value = {
    carrier: '',
    tracking_number: '',
    status: 'shipped',
    notes: ''
  }
}

const saveShipment = async () => {
  if (!selectedOrder.value) return
  
  if (!newShipment.value.carrier || !newShipment.value.carrier.trim()) {
    errorMsg.value = 'Carrier is required'
    return
  }

  try {
    errorMsg.value = ''
    const body = {
      carrier: newShipment.value.carrier.trim(),
      tracking_number: newShipment.value.tracking_number.trim() || null,
      status: newShipment.value.status,
      notes: newShipment.value.notes.trim() || null
    }
    
    await api.post(`/orders/${selectedOrder.value.id}/shipments`, body)
    
    await viewOrder({
      id: selectedOrder.value.id,
      orderNumber: selectedOrder.value.orderNumber,
      date: selectedOrder.value.date,
      customer: selectedOrder.value.customer,
      customerEmail: selectedOrder.value.customerEmail,
      userId: selectedOrder.value.userId,
      total: selectedOrder.value.total,
      status: selectedOrder.value.status,
      paymentStatus: selectedOrder.value.paymentStatus
    } as Order)
    await fetchOrders()
    
    closeAddShipmentModal()
  } catch (e: any) {
    console.error('Error creating shipment:', e)
    errorMsg.value = e?.message || 'Failed to create shipment'
  }
}

const editingShipment = ref<any | null>(null)
function openEditShipment(shipment: any) {
  editingShipment.value = { ...shipment }
  showEditShipmentModal.value = true
}
function closeEditShipmentModal() {
  showEditShipmentModal.value = false
  editingShipment.value = null
}
async function saveEditedShipment() {
  if (!editingShipment.value) return
  try {
    const payload = {
      carrier: editingShipment.value.carrier,
      tracking_number: editingShipment.value.tracking_number,
      status: 'shipped',
      notes: editingShipment.value.notes || null,
    }
    await api.put(`/shipments/${editingShipment.value.shipment_id}`, payload)
    if (selectedOrder.value) {
      await viewOrder({
        id: selectedOrder.value.id,
        orderNumber: selectedOrder.value.orderNumber,
        date: selectedOrder.value.date,
        customer: selectedOrder.value.customer,
        customerEmail: selectedOrder.value.customerEmail,
        userId: selectedOrder.value.userId,
        total: selectedOrder.value.total,
        status: selectedOrder.value.status,
        paymentStatus: selectedOrder.value.paymentStatus
      } as Order)
    }
    closeEditShipmentModal()
  } catch (e: any) {
    console.error('Error updating shipment:', e)
    errorMsg.value = e?.message || 'Failed to update shipment'
  }
}
const editOrder = (order: Order) => {
  editingOrder.value = { ...order }
  showEditModal.value = true
}

const closeEditModal = () => {
  showEditModal.value = false
  editingOrder.value = null
}

const saveOrder = async () => {
  if (editingOrder.value) {
    try {
      errorMsg.value = ''
      const body = {
        status: editingOrder.value.status,
        description: `Order status updated to ${editingOrder.value.status}`
      }
      await api.post(`/orders/${editingOrder.value.id}/status`, body)
      await fetchOrders()
      closeEditModal()
    } catch (e: any) {
      console.error('Error updating order:', e)
      errorMsg.value = e?.message || 'Failed to update order'
    }
  }
}

const deleteOrder = (order: Order) => {
  orderToDelete.value = order
  showDeleteModal.value = true
}

const closeDeleteModal = () => {
  showDeleteModal.value = false
  orderToDelete.value = null
  cancellationReason.value = ''
  errorMsg.value = ''
}

const confirmDelete = async () => {
  if (orderToDelete.value) {
    if (!cancellationReason.value.trim()) {
      errorMsg.value = 'Cancellation reason is required'
      return
    }
    
    try {
      errorMsg.value = ''
      const body = {
        status: 'cancelled',
        description: `Order cancelled by admin: ${cancellationReason.value}`,
        cancellation_reason: cancellationReason.value.trim(),
        updated_by: 1
      }
      await api.post(`/orders/${orderToDelete.value.id}/status`, body)
      await fetchOrders()
      closeDeleteModal()
    } catch (e: any) {
      console.error('Error cancelling order:', e)
      errorMsg.value = e?.message || 'Failed to cancel order'
    }
  }
}

const exportToCSV = () => {
  const csvContent = [
    ['Order ID', 'Order Number', 'Date', 'Customer', 'Total', 'Status', 'Payment Status'],
    ...filteredOrders.value.map(order => [
      order.id,
      order.orderNumber,
      formatDate(order.date),
      order.customer,
      order.total,
      order.status,
      order.paymentStatus
    ])
  ].map(row => row.join(',')).join('\n')

  const blob = new Blob([csvContent], { type: 'text/csvcharset=utf-8' })
  const link = document.createElement('a')
  const url = URL.createObjectURL(blob)
  link.setAttribute('href', url)
  link.setAttribute('download', `orders_${new Date().toISOString().split('T')[0]}.csv`)
  link.style.visibility = 'hidden'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

const updateTabCounts = () => {
  statusTabs.value.forEach(tab => {
    if (tab.key === 'all') {
      tab.count = orders.value.length
    } else {
      tab.count = orders.value.filter(order => order.status.toLowerCase() === tab.key.toLowerCase()).length
    }
  })
}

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

  await fetchUsers()
  await fetchOrders()
})
</script>