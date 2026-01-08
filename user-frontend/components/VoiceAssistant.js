const VoiceAssistant = {
  props: ['onClose'],
  emits: ['close'],
  setup(props, { emit }) {
    const { ref } = Vue;
    const isListening = ref(false);
    const messages = ref([
      { type: 'bot', text: 'Hi! How can I help you today?' }
    ]);
    const inputText = ref('');
    const handleSend = () => {
      if (!inputText.value.trim()) return;
      
      messages.value.push({ type: 'user', text: inputText.value });
      
      const userText = inputText.value;
      inputText.value = '';

      setTimeout(() => {
        messages.value.push({ 
          type: 'bot', 
          text: 'I can help you find products, answer questions, or navigate the site. What would you like to know?' 
        });
      }, 1000);
    };

    const handleVoiceInput = () => {
      isListening.value = true;
      setTimeout(() => {
        isListening.value = false;
        inputText.value = 'Show me dog food options';
      }, 2000);
    };

    return {
      isListening,
      messages,
      inputText,
      handleSend,
      handleVoiceInput
    };
  },
  template: `
    <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50" data-name="voice-assistant" data-file="components/VoiceAssistant.js">
      <div class="bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4">
        <div class="gradient-bg text-white p-4 rounded-t-2xl flex items-center justify-between">
          <div class="flex items-center space-x-3">
            <div class="w-10 h-10 bg-white bg-opacity-20 rounded-full flex items-center justify-center">
              <div class="icon-bot text-xl"></div>
            </div>
            <div>
              <h3 class="font-semibold">AI Assistant</h3>
              <p class="text-xs opacity-80">Always here to help</p>
            </div>
          </div>
          <button @click="onClose" class="p-2 hover:bg-white hover:bg-opacity-20 rounded-full">
            <div class="icon-x text-xl"></div>
          </button>
        </div>
        
        <div class="h-96 overflow-y-auto p-4 space-y-4">
          <div v-for="(msg, index) in messages" :key="index" :class="['flex', msg.type === 'user' ? 'justify-end' : 'justify-start']">
            <div :class="['max-w-xs', 'px-4', 'py-2', 'rounded-lg', 
              msg.type === 'user' 
                ? 'bg-[var(--primary-color)] text-white' 
                : 'bg-gray-100 text-[var(--text-dark)]'
            ]">
              {{ msg.text }}
            </div>
          </div>
        </div>
        
        <div class="p-4 border-t">
          <div class="flex items-center space-x-2">
            <input 
              type="text"
              placeholder="Type your message..."
              v-model="inputText"
              @keypress.enter="handleSend"
              class="flex-1 px-4 py-2 border rounded-lg outline-none"
            />
            <button 
              @click="handleVoiceInput"
              :class="['p-3', 'rounded-full', isListening ? 'bg-red-500' : 'bg-[var(--secondary-color)]', 'text-white']"
            >
              <div class="icon-mic"></div>
            </button>
            <button @click="handleSend" class="p-3 bg-[var(--primary-color)] text-white rounded-full">
              <div class="icon-send"></div>
            </button>
          </div>
        </div>
      </div>
    </div>
  `
};