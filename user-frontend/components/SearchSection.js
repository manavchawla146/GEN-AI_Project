/* File: frontend/components/SearchSection.js - COMPLETE FIXED VERSION */
const SearchSection = {
  props: ['onVoiceClick'],
  emits: ['voiceClick', 'searchResults'],
  components: {
    ProductCard: window.ProductCard
  },
  setup(props, { emit }) {
    const { ref, reactive, computed, onMounted, onUnmounted, watch } = Vue;
    const searchQuery = ref('');
    const showFilters = ref(false);
    const isListening = ref(false);
    const isLoading = ref(false);
    const searchResults = ref([]);
    const pagination = ref({});
    
    const showSuggestions = ref(false);
    const suggestedQuery = ref('');
    const isCheckingSuggestions = ref(false);
    
    const priceInputs = reactive({
      minValue: '',
      maxValue: ''
    });
    
    const priceRange = reactive({
      min: 0,
      max: 1000,
      currentMin: 0,
      currentMax: 1000
    });
    
    const defaultFilters = {
      animal: 'All Animals',
      category: 'All Categories',
      rating: 'All Ratings',
      tags: []
    };
    const filters = reactive({ ...defaultFilters });
    
    const filterOptions = reactive({
      animals: ['All Animals', 'Dog', 'Cat'],
      categories: ['All Categories', 'Food', 'Toys', 'Accessories', 'Grooming', 'Health', 'Training'],
      ratings: ['All Ratings', '4★ & Above', '3★ & Above', '2★ & Above'],
      tags: ['Grain-Free', 'Indoor', 'Outdoor', 'Puppy', 'Kitten', 'Senior', 'Dental', 'Organic', 'Sale']
    });

    const API_BASE = 'http://localhost:5000';
    
    let recognition = null;
    const speechSupported = ref(false);
    let recognitionTimeout = null;
    let isInitialized = false;
    
    const initRecognition = () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      
      if (!SpeechRecognition) {
        console.warn('Speech Recognition not supported in this browser');
        speechSupported.value = false;
        return null;
      }
      
      speechSupported.value = true;
      const rec = new SpeechRecognition();
      rec.lang = 'en-US';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.continuous = false;
      
      rec.onstart = () => {
        isListening.value = true;
        console.log('🎤 Voice recognition started - speak now!');
        
        recognitionTimeout = setTimeout(() => {
          if (isListening.value) {
            console.log('Voice recognition timeout - stopping');
            try {
              rec.stop();
            } catch (e) {
              console.error('Error stopping recognition on timeout:', e);
              isListening.value = false;
            }
          }
        }, 10000);
      };
      
      rec.onresult = (event) => {
        clearTimeout(recognitionTimeout);
        recognitionTimeout = null;
        
        const transcript = event.results[0][0].transcript;
        const confidence = event.results[0][0].confidence;
        console.log(`Voice input received: "${transcript}" (confidence: ${(confidence * 100).toFixed(1)}%)`);
        
        searchQuery.value = transcript;
        isListening.value = false;
        
        if (transcript.trim()) {
          console.log('Performing search with voice input...');
          performSearch(1, false);
        }
      };
      
      rec.onerror = (event) => {
        clearTimeout(recognitionTimeout);
        recognitionTimeout = null;
        console.error('Speech recognition error:', event.error);
        isListening.value = false;
        
        let message = '';
        let showAlert = true;
        
        switch(event.error) {
          case 'no-speech':
            message = 'No speech detected.\n\nPlease try again and speak clearly into your microphone.';
            break;
          case 'not-allowed':
          case 'service-not-allowed':
            message = 'Microphone access denied.\n\nPlease allow microphone access in your browser settings:\n1. Click the icon in the address bar\n2. Allow microphone access\n3. Refresh the page';
            break;
          case 'network':
            message = 'Network error.\n\nVoice recognition requires an internet connection. Please check your connection and try again.';
            break;
          case 'aborted':
            console.log('Voice recognition aborted by user');
            showAlert = false;
            break;
          case 'audio-capture':
            message = 'No microphone detected.\n\nPlease connect a microphone and try again.';
            break;
          default:
            message = `Voice search failed.\n\nError: ${event.error}\n\nPlease try typing your search instead.`;
        }
        
        if (showAlert && message) {
          alert(message);
        }
      };
      
      rec.onend = () => {
        clearTimeout(recognitionTimeout);
        recognitionTimeout = null;
        isListening.value = false;
        console.log('Voice recognition ended');
      };
      
      console.log('Speech Recognition initialized successfully');
      isInitialized = true;
      return rec;
    };
    
    const fetchPriceRange = async () => {
      try {
        const response = await fetch(`${API_BASE}/api/filters/price-range`);
        const data = await response.json();
        
        if (data.success) {
          priceRange.min = data.data.min_price;
          priceRange.max = data.data.max_price;
          priceRange.currentMin = data.data.min_price;
          priceRange.currentMax = data.data.max_price;
          
          priceInputs.minValue = String(data.data.min_price);
          priceInputs.maxValue = String(data.data.max_price);
          
          console.log('Price range loaded:', {
            min: data.data.min_price,
            max: data.data.max_price,
            inputMin: priceInputs.minValue,
            inputMax: priceInputs.maxValue
          });
        }
      } catch (error) {
        console.error('Error fetching price range:', error);
        priceInputs.minValue = '0';
        priceInputs.maxValue = '1000';
      }
    };
    
    const fetchFilterOptions = async () => {
      try {
        const response = await fetch(`${API_BASE}/api/filters`);
        const data = await response.json();
        
        if (data.success) {
          filterOptions.animals = data.data.animals;
          filterOptions.categories = data.data.categories;
          filterOptions.tags = data.data.tags;
          filterOptions.ratings = data.data.ratings;
        }
      } catch (error) {
        console.error('Error fetching filter options:', error);
      }
    };

    const updateMinPrice = (event) => {
      const value = parseInt(event.target.value);
      if (value <= priceRange.currentMax) {
        priceRange.currentMin = value;
        priceInputs.minValue = String(value);
      }
    };
    
    const updateMaxPrice = (event) => {
      const value = parseInt(event.target.value);
      if (value >= priceRange.currentMin) {
        priceRange.currentMax = value;
        priceInputs.maxValue = String(value);
      }
    };
    
    const updateMinInput = (event) => {
      const inputVal = event.target.value;
      
      priceInputs.minValue = inputVal;
      
      if (inputVal !== '' && !isNaN(inputVal)) {
        const value = parseInt(inputVal);
        if (value >= priceRange.min && value <= priceRange.max) {
          priceRange.currentMin = value;
        }
      }
    };
    
    const updateMaxInput = (event) => {
      const inputVal = event.target.value;
      
      priceInputs.maxValue = inputVal;
      
      if (inputVal !== '' && !isNaN(inputVal)) {
        const value = parseInt(inputVal);
        if (value >= priceRange.min && value <= priceRange.max) {
          priceRange.currentMax = value;
        }
      }
    };
    
    const handleMinBlur = () => {
      if (priceInputs.minValue === '' || priceInputs.minValue === null) {
        priceInputs.minValue = String(priceRange.min);
        priceRange.currentMin = priceRange.min;
        return;
      }
      
      const value = parseInt(priceInputs.minValue);
      
      if (isNaN(value)) {
        priceInputs.minValue = String(priceRange.min);
        priceRange.currentMin = priceRange.min;
        return;
      }
      
      let constrainedValue = Math.max(priceRange.min, value);
      constrainedValue = Math.min(constrainedValue, priceRange.currentMax);
      
      priceInputs.minValue = String(constrainedValue);
      priceRange.currentMin = constrainedValue;
    };
    
    const handleMaxBlur = () => {
      if (priceInputs.maxValue === '' || priceInputs.maxValue === null) {
        priceInputs.maxValue = String(priceRange.max);
        priceRange.currentMax = priceRange.max;
        return;
      }
      
      const value = parseInt(priceInputs.maxValue);
      
      if (isNaN(value)) {
        priceInputs.maxValue = String(priceRange.max);
        priceRange.currentMax = priceRange.max;
        return;
      }
      
      let constrainedValue = Math.min(priceRange.max, value);
      constrainedValue = Math.max(constrainedValue, priceRange.currentMin);
      
      priceInputs.maxValue = String(constrainedValue);
      priceRange.currentMax = constrainedValue;
    };

    const checkForSuggestions = async (query) => {
      if (!query || query.length < 3) return null;
      
      isCheckingSuggestions.value = true;
      
      try {
        const response = await fetch(`${API_BASE}/api/products/suggestions?q=${encodeURIComponent(query)}&limit=5`);
        const data = await response.json();
        
        if (data.success && data.data.suggestions && data.data.suggestions.length > 0) {
          const bestMatch = data.data.suggestions[0];
          
          if (bestMatch.similarity >= 0.7 && 
              bestMatch.product.name.toLowerCase() !== query.toLowerCase()) {
            return bestMatch.product.name;
          }
        }
        
        return null;
      } catch (error) {
        console.error('Error fetching suggestions:', error);
        return null;
      } finally {
        isCheckingSuggestions.value = false;
      }
    };

    const performSearch = async (page = 1, skipSuggestions = false) => {
      isLoading.value = true;
      showSuggestions.value = false;
      
      try {
        const params = new URLSearchParams();
        
        if (searchQuery.value) {
          params.append('q', searchQuery.value);
        }
        if (filters.animal && filters.animal !== 'All Animals') {
          params.append('animal', filters.animal);
        }
        if (filters.category && filters.category !== 'All Categories') {
          params.append('category', filters.category);
        }
        
        const currentMin = priceInputs.minValue ? parseInt(priceInputs.minValue) : priceRange.min;
        const currentMax = priceInputs.maxValue ? parseInt(priceInputs.maxValue) : priceRange.max;
        
        params.append('min_price', currentMin);
        params.append('max_price', currentMax);
        
        console.log('Price range being sent:', {
          min: currentMin,
          max: currentMax,
          rangeMin: priceRange.min,
          rangeMax: priceRange.max
        });
        
        if (filters.rating && filters.rating !== 'All Ratings') {
          params.append('rating', filters.rating);
        }
        if (filters.tags && filters.tags.length > 0) {
          params.append('tags', filters.tags.join(','));
        }
        params.append('page', page);
        params.append('limit', 20);
        params.append('sort', 'relevance');
        
        const url = `${API_BASE}/api/products/search?${params.toString()}`;
        console.log('Search URL:', url);
        
        const response = await fetch(url);
        const data = await response.json();
        
        if (data.success) {
          searchResults.value = data.data.products || [];
          pagination.value = data.data.pagination || {};
          
          console.log('Search results:', {
            count: searchResults.value.length,
            total: pagination.value.total,
            filters: data.data.filters_applied
          });
          
          if (!skipSuggestions && searchResults.value.length === 0 && searchQuery.value.trim()) {
            console.log('No results found, checking for suggestions...');
            const suggestion = await checkForSuggestions(searchQuery.value);
            
            if (suggestion) {
              suggestedQuery.value = suggestion;
              showSuggestions.value = true;
              console.log('Found suggestion:', suggestion);
            }
          }
          
          emit('searchResults', {
            products: data.data.products || [],
            pagination: data.data.pagination || {},
            filters: data.data.filters_applied
          });
        } else {
          console.error('Search failed:', data.message);
          searchResults.value = [];
          pagination.value = { total: 0 };
        }
      } catch (error) {
        console.error('Error performing search:', error);
        searchResults.value = [];
        pagination.value = { total: 0 };
      } finally {
        isLoading.value = false;
      }
    };

    const applySuggestion = () => {
      searchQuery.value = suggestedQuery.value;
      showSuggestions.value = false;
      performSearch(1, true);
    };
    
    const dismissSuggestion = () => {
      showSuggestions.value = false;
      suggestedQuery.value = '';
    };

    const handleSearch = () => {
      if (!searchQuery.value.trim()) {
        searchResults.value = [];
        pagination.value = {};
        return;
      }
      performSearch(1);
    };
    
    const closeResults = () => {
      searchResults.value = [];
      pagination.value = {};
      searchQuery.value = '';
      showSuggestions.value = false;
      suggestedQuery.value = '';
    };
    
    const handleVoiceSearch = () => {
      if (!recognition) {
        alert('Voice search is not supported in your browser.\n\nSupported browsers:\n• Chrome/Edge (Recommended)\n• Safari\n• Opera\n\nPlease use a supported browser for voice search.');
        return;
      }
      
      if (isListening.value) {
        try {
          clearTimeout(recognitionTimeout);
          recognitionTimeout = null;
          recognition.stop();
          isListening.value = false;
          console.log('Voice recognition stopped by user');
        } catch (e) {
          console.error('Error stopping recognition:', e);
          isListening.value = false;
        }
        return;
      }
      
      try {
        recognition.start();
        console.log('Starting voice recognition...');
      } catch (error) {
        console.error('Failed to start voice recognition:', error);
        isListening.value = false;
        
        if (error.message && error.message.includes('already started')) {
          console.log('Recognition already started, stopping and restarting...');
          try {
            recognition.stop();
            setTimeout(() => {
              try {
                recognition.start();
              } catch (e) {
                console.error('Failed to restart recognition:', e);
                alert('Failed to start voice search. Please try again.');
              }
            }, 100);
          } catch (e) {
            console.error('Failed to stop and restart recognition:', e);
            alert('Failed to start voice search. Please try again.');
          }
        } else {
          alert('Failed to start voice search. Please try again.');
        }
      }
    };
    
    const applyFilters = () => {
      const hasSearchQuery = searchQuery.value.trim();
      const hasFilters = 
        (filters.animal && filters.animal !== 'All Animals') ||
        (filters.category && filters.category !== 'All Categories') ||
        (priceRange.currentMin !== priceRange.min || priceRange.currentMax !== priceRange.max) ||
        (filters.rating && filters.rating !== 'All Ratings') ||
        (filters.tags && filters.tags.length > 0);
      
      if (hasSearchQuery || hasFilters) {
        performSearch(1);
      }
      showFilters.value = false;
    };
    
    const resetFilters = () => {
      Object.assign(filters, defaultFilters);
      priceRange.currentMin = priceRange.min;
      priceRange.currentMax = priceRange.max;
      priceInputs.minValue = String(priceRange.min);
      priceInputs.maxValue = String(priceRange.max);
      searchQuery.value = '';
      searchResults.value = [];
      pagination.value = {};
      showSuggestions.value = false;
      suggestedQuery.value = '';
    };

    onMounted(() => {
      fetchFilterOptions();
      fetchPriceRange();
      recognition = initRecognition();
      
      console.log('Voice Search Status:', {
        supported: speechSupported.value,
        browser: navigator.userAgent.split(' ').pop(),
        https: window.location.protocol === 'https:',
        localhost: window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
      });
    });
    
    onUnmounted(() => {
      if (recognition && isListening.value) {
        try {
          recognition.stop();
          console.log('Voice recognition stopped on component unmount');
        } catch (e) {
          console.error('Error stopping recognition on unmount:', e);
        }
      }
    });
    
    const sliderFillStyle = computed(() => {
      const percentMin = ((priceRange.currentMin - priceRange.min) / (priceRange.max - priceRange.min)) * 100;
      const percentMax = ((priceRange.currentMax - priceRange.min) / (priceRange.max - priceRange.min)) * 100;
      return {
        left: `${percentMin}%`,
        right: `${100 - percentMax}%`
      };
    });
    
    return {
      searchQuery,
      showFilters,
      isListening,
      isLoading,
      searchResults,
      pagination,
      handleSearch,
      handleVoiceSearch,
      filters,
      filterOptions,
      applyFilters,
      resetFilters,
      closeResults,
      speechSupported,
      priceRange,
      priceInputs,
      updateMinPrice,
      updateMaxPrice,
      updateMinInput,
      updateMaxInput,
      handleMinBlur,
      handleMaxBlur,
      sliderFillStyle,
      showSuggestions,
      suggestedQuery,
      isCheckingSuggestions,
      applySuggestion,
      dismissSuggestion
    };
  },
  template: `
    <section class="gradient-bg py-12" data-name="search-section" data-file="components/SearchSection.js">
      <style>
        input[type="range"] {
          -webkit-appearance: none;
          appearance: none;
          width: 100%;
          height: 8px;
          background: transparent;
          outline: none;
          pointer-events: all;
        }

        input[type="range"]::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 20px;
          height: 20px;
          border-radius: 50%;
          background: var(--primary-color, #FF6B6B);
          cursor: pointer;
          border: 3px solid white;
          box-shadow: 0 2px 6px rgba(0, 0, 0, 0.2);
          position: relative;
          z-index: 5;
          pointer-events: all;
          transition: all 0.2s ease;
        }

        input[type="range"]::-webkit-slider-thumb:hover {
          transform: scale(1.2);
          box-shadow: 0 3px 8px rgba(0, 0, 0, 0.3);
        }

        input[type="range"]::-moz-range-thumb {
          width: 20px;
          height: 20px;
          border-radius: 50%;
          background: var(--primary-color, #FF6B6B);
          cursor: pointer;
          border: 3px solid white;
          box-shadow: 0 2px 6px rgba(0, 0, 0, 0.2);
          pointer-events: all;
          transition: all 0.2s ease;
        }

        input[type="number"]::-webkit-inner-spin-button,
        input[type="number"]::-webkit-outer-spin-button {
          -webkit-appearance: none;
          margin: 0;
        }

        input[type="number"] {
          -moz-appearance: textfield;
        }

        @keyframes slideDown {
          from {
            opacity: 0;
            transform: translateY(-10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        .suggestion-banner {
          animation: slideDown 0.3s ease-out;
        }
      </style>
      
      <div class="container mx-auto px-4">
        <h1 class="text-4xl md:text-5xl font-bold text-white text-center mb-8">
          Everything Your Pet Needs
        </h1>
        <div class="max-w-3xl mx-auto">
          <div class="bg-white rounded-full shadow-lg p-2 flex items-center">
            <input
              type="text"
              name="search_query_petry"
              placeholder="Search for products..."
              v-model="searchQuery"
              @keyup.enter="handleSearch"
              autocomplete="off"
              autocorrect="off"
              autocapitalize="off"
              spellcheck="false"
              class="flex-1 px-4 py-2 outline-none rounded-full"
            />
            <button
              @click="handleVoiceSearch"
              :class="[
                'p-3',
                'rounded-full',
                'text-white',
                'mx-2',
                'hover:opacity-90',
                'transition-all',
                'duration-200',
                'relative',
                'flex',
                'items-center',
                'justify-center',
                isListening ? 'bg-red-500 animate-pulse' : 'bg-[var(--secondary-color)]',
                !speechSupported ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
              ]"
              :disabled="!speechSupported"
              :title="!speechSupported ? 'Voice search not supported in this browser' : (isListening ? 'Click to stop listening' : 'Click to start voice search')"
            >
              <svg 
                v-if="!isListening"
                xmlns="http://www.w3.org/2000/svg" 
                class="h-5 w-5" 
                fill="none" 
                viewBox="0 0 24 24" 
                stroke="currentColor"
              >
                <path 
                  stroke-linecap="round" 
                  stroke-linejoin="round" 
                  stroke-width="2" 
                  d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" 
                />
              </svg>
              <svg 
                v-else
                xmlns="http://www.w3.org/2000/svg" 
                class="h-5 w-5" 
                fill="currentColor" 
                viewBox="0 0 24 24"
              >
                <circle cx="12" cy="12" r="3" />
                <circle cx="12" cy="12" r="8" opacity="0.3" stroke="currentColor" stroke-width="2" fill="none"/>
              </svg>
            </button>
            <button 
              @click="handleSearch" 
              class="btn-primary rounded-full"
              :disabled="isLoading"
            >
              {{ isLoading ? 'Searching...' : 'Search' }}
            </button>
          </div>
          
          <!-- Voice Status Indicator -->
          <div v-if="isListening" class="mt-3 text-center">
            <div class="inline-flex items-center space-x-2 bg-red-500 text-white px-4 py-2 rounded-full animate-pulse">
              <svg class="h-4 w-4 animate-pulse" fill="currentColor" viewBox="0 0 20 20">
                <circle cx="10" cy="10" r="3"/>
              </svg>
              <span class="text-sm font-semibold">Listening... Speak now!</span>
            </div>
          </div>
          
          <!-- Suggestion Banner -->
          <div v-if="showSuggestions && suggestedQuery" class="mt-4 bg-yellow-50 border-2 border-yellow-400 rounded-lg p-4 shadow-lg suggestion-banner">
            <div class="flex items-start justify-between">
              <div class="flex-1">
                <div class="flex items-center space-x-2 mb-2">
                  <svg class="h-5 w-5 text-yellow-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span class="font-semibold text-yellow-800">Did you mean:</span>
                </div>
                <p class="text-gray-700 ml-7">
                  <span class="line-through text-gray-500">{{ searchQuery }}</span>
                  <span class="mx-2">→</span>
                  <span class="font-bold text-blue-600">{{ suggestedQuery }}</span>
                </p>
              </div>
              <button 
                @click="dismissSuggestion"
                class="text-gray-400 hover:text-gray-600 ml-2"
                title="Dismiss suggestion"
              >
                <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div class="flex space-x-3 mt-3 ml-7">
              <button 
                @click="applySuggestion"
                class="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-semibold text-sm transition-colors"
              >
                Search "{{ suggestedQuery }}"
              </button>
              <button 
                @click="dismissSuggestion"
                class="bg-gray-200 hover:bg-gray-300 text-gray-700 px-4 py-2 rounded-lg font-semibold text-sm transition-colors"
              >
                Keep "{{ searchQuery }}"
              </button>
            </div>
          </div>
          
          <div class="mt-4 flex items-center justify-start">
            <button
              @click="showFilters = !showFilters"
              class="text-white flex items-center space-x-2 hover:underline"
            >
              <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                <path fill-rule="evenodd" d="M3 3a1 1 0 011-1h12a1 1 0 011 1v3a1 1 0 01-.293.707L12 11.414V15a1 1 0 01-.293.707l-2 2A1 1 0 018 17v-5.586L3.293 6.707A1 1 0 013 6V3z" clip-rule="evenodd" />
              </svg>
              <span>{{ showFilters ? 'Hide' : 'Show' }} Advanced Filters</span>
            </button>
          </div>
          
          <!-- Advanced Filters Panel -->
          <div v-if="showFilters" class="mt-4 bg-white rounded-lg p-6 shadow-lg">
            <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label class="block text-sm font-semibold mb-2">Animal</label>
                <select v-model="filters.animal" class="w-full border rounded-lg p-2">
                  <option v-for="animal in filterOptions.animals" :key="animal" :value="animal">{{ animal }}</option>
                </select>
              </div>
              <div>
                <label class="block text-sm font-semibold mb-2">Category</label>
                <select v-model="filters.category" class="w-full border rounded-lg p-2">
                  <option v-for="cat in filterOptions.categories" :key="cat" :value="cat">{{ cat }}</option>
                </select>
              </div>
              <div>
                <label class="block text-sm font-semibold mb-2">Rating</label>
                <select v-model="filters.rating" class="w-full border rounded-lg p-2">
                  <option v-for="rating in filterOptions.ratings" :key="rating" :value="rating">{{ rating }}</option>
                </select>
              </div>
            </div>
            
            <!-- Price Range Slider -->
            <div class="mt-6">
              <label class="block text-sm font-semibold mb-4">Price Range (₹{{ priceRange.min }} - ₹{{ priceRange.max }})</label>
              <div class="px-2">
                <div class="relative h-2 bg-gray-200 rounded-full mb-6">
                  <div 
                    class="absolute h-full bg-[var(--primary-color)] rounded-full"
                    :style="sliderFillStyle"
                  ></div>
                  
                  <input
                    type="range"
                    :min="priceRange.min"
                    :max="priceRange.max"
                    :value="priceRange.currentMin"
                    @input="updateMinPrice"
                    class="absolute w-full h-2 bg-transparent appearance-none pointer-events-none"
                    style="z-index: 3;"
                  />
                  
                  <input
                    type="range"
                    :min="priceRange.min"
                    :max="priceRange.max"
                    :value="priceRange.currentMax"
                    @input="updateMaxPrice"
                    class="absolute w-full h-2 bg-transparent appearance-none pointer-events-none"
                    style="z-index: 4;"
                  />
                </div>
                
                <div class="flex items-center justify-between gap-4">
                  <div class="flex-1">
                    <label class="block text-xs text-gray-600 mb-1">Min Price</label>
                    <input
                      type="text"
                      v-model="priceInputs.minValue"
                      @blur="handleMinBlur"
                      :placeholder="String(priceRange.min)"
                      class="w-full border rounded-lg p-2 text-center"
                    />
                  </div>
                  <span class="text-gray-400 mt-6">—</span>
                  <div class="flex-1">
                    <label class="block text-xs text-gray-600 mb-1">Max Price</label>
                    <input
                      type="text"
                      v-model="priceInputs.maxValue"
                      @blur="handleMaxBlur"
                      :placeholder="String(priceRange.max)"
                      class="w-full border rounded-lg p-2 text-center"
                    />
                  </div>
                </div>
              </div>
            </div>
            
            <!-- Tags Section -->
            <div class="mt-6">
              <label class="block text-sm font-semibold mb-2">Tags</label>
              <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                <label v-for="tag in filterOptions.tags" :key="tag" class="flex items-center space-x-2 text-sm">
                  <input type="checkbox" :value="tag" v-model="filters.tags" class="rounded text-[var(--primary-color)] focus:ring-[var(--primary-color)]" />
                  <span>{{ tag }}</span>
                </label>
              </div>
            </div>
            
            <!-- Action Buttons -->
            <div class="flex space-x-4 mt-8 border-t pt-4">
              <button @click="applyFilters" class="flex-1 btn-primary" :disabled="isLoading">
                {{ isLoading ? 'Applying...' : 'Apply Filters' }}
              </button>
              <button @click="resetFilters" class="flex-1 bg-gray-200 text-[var(--text-dark)] px-6 py-3 rounded-lg font-semibold hover:bg-gray-300" :disabled="isLoading">
                Reset
              </button>
            </div>
          </div>
        </div>
        
        <!-- Search Results Section -->
        <div v-if="searchResults.length > 0" class="mt-8">
          <div class="flex justify-between items-center mb-4">
            <h2 class="text-2xl font-bold text-white">
              Search Results ({{ pagination.total || 0 }} products found)
            </h2>
            <button 
              @click="closeResults"
              class="bg-white hover:bg-gray-100 text-gray-800 font-semibold py-2 px-4 rounded-lg flex items-center space-x-2 transition-colors"
            >
              <span>✕</span>
              <span>Close Results</span>
            </button>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <ProductCard
              v-for="product in searchResults" 
              :key="product.product_id"
              :product="product"
            />
          </div>
          
          <!-- Pagination -->
          <div v-if="pagination.total_pages > 1" class="flex justify-center items-center mt-6 space-x-4">
            <button 
              @click="performSearch(pagination.page - 1)"
              :disabled="!pagination.has_prev"
              class="px-4 py-2 bg-white rounded-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-100 transition-colors"
            >
              Previous
            </button>
            <span class="text-white">Page {{ pagination.page }} of {{ pagination.total_pages }}</span>
            <button 
              @click="performSearch(pagination.page + 1)"
              :disabled="!pagination.has_next"
              class="px-4 py-2 bg-white rounded-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-100 transition-colors"
            >
              Next
            </button>
          </div>
        </div>
        
        <!-- No Results Message -->
        <div v-else-if="!isLoading && searchQuery.trim() && searchResults.length === 0 && pagination.total === 0 && !showSuggestions" class="mt-8 text-center bg-white rounded-lg p-8">
          <p class="text-gray-800 text-xl mb-2">No products found matching "{{ searchQuery }}"</p>
          <p class="text-gray-600">Try different keywords or clear filters</p>
          <button @click="closeResults" class="mt-4 btn-primary">Clear Search</button>
        </div>
      </div>
    </section>
  `
};