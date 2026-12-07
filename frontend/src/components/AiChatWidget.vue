<template>
  <div class="fixed bottom-5 right-5 z-50 flex flex-col items-end">
    <!-- Chat Window -->
    <div
      v-if="isOpen"
      class="mb-3 w-[92vw] sm:w-96 h-[520px] max-h-[78vh] bg-base-100 rounded-2xl shadow-2xl border border-base-300 flex flex-col overflow-hidden"
    >
      <!-- Header -->
      <div class="bg-primary text-primary-content px-4 py-3 flex items-center justify-between shrink-0">
        <div class="flex items-center gap-2.5">
          <div class="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center text-xl">👨‍🍳</div>
          <div>
            <div class="font-bold text-sm leading-tight">น้องเชฟ AI ผู้ช่วยร้าน</div>
            <div class="text-[11px] opacity-85">แนะนำเมนู • เช็คออเดอร์ • ตอบคำถาม</div>
          </div>
        </div>
        <div class="flex items-center gap-1">
          <button
            class="btn btn-ghost btn-xs text-primary-content"
            @click="resetChat"
            title="ล้างแชท"
          >รีเซ็ต</button>
          <button
            class="btn btn-ghost btn-xs btn-circle text-primary-content"
            @click="isOpen = false"
            title="ปิดหน้าต่าง"
          >✕</button>
        </div>
      </div>

      <!-- Messages List -->
      <div ref="messagesContainer" class="flex-1 overflow-y-auto p-3 space-y-3 bg-base-200/40">
        <div
          v-for="(msg, idx) in messages"
          :key="idx"
          class="flex flex-col"
          :class="msg.role === 'user' ? 'items-end' : 'items-start'"
        >
          <div
            class="max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm shadow-sm whitespace-pre-line leading-relaxed"
            :class="msg.role === 'user'
              ? 'bg-primary text-primary-content rounded-br-sm'
              : 'bg-base-100 text-base-content border border-base-300 rounded-bl-sm'"
          >
            {{ msg.text }}
          </div>

          <!-- Recommended Products inside AI response -->
          <div
            v-if="msg.products && msg.products.length > 0"
            class="w-[90%] mt-2 space-y-2"
          >
            <div
              v-for="prod in msg.products"
              :key="prod.id"
              class="bg-base-100 border border-base-300 rounded-xl p-2 flex items-center gap-2.5 shadow-sm"
            >
              <img
                v-if="prod.image_url"
                :src="prod.image_url"
                :alt="prod.name"
                class="w-12 h-12 rounded-lg object-cover shrink-0"
              />
              <div v-else class="w-12 h-12 rounded-lg bg-base-200 flex items-center justify-center text-lg shrink-0">🍲</div>
              <div class="flex-1 min-w-0">
                <div class="font-bold text-xs truncate">{{ prod.name }}</div>
                <div class="text-primary font-extrabold text-xs">฿{{ Number(prod.price).toFixed(2) }}</div>
              </div>
              <button
                class="btn btn-primary btn-xs shrink-0"
                @click="addProductFromChat(prod)"
              >
                {{ addedId === prod.id ? '✓ เพิ่มแล้ว' : '+ ใส่ตะกร้า' }}
              </button>
            </div>
          </div>
        </div>

        <!-- Typing Indicator -->
        <div v-if="isSending" class="flex items-start">
          <div class="bg-base-100 border border-base-300 rounded-2xl rounded-bl-sm px-4 py-2.5 shadow-sm">
            <span class="loading loading-dots loading-sm text-primary"></span>
          </div>
        </div>
      </div>

      <!-- Quick Suggestions -->
      <div class="px-3 py-2 bg-base-100 border-t border-base-200 flex gap-1.5 overflow-x-auto shrink-0">
        <button
          v-for="chip in quickChips"
          :key="chip"
          class="btn btn-xs btn-outline rounded-full whitespace-nowrap"
          @click="sendQuickPrompt(chip)"
          :disabled="isSending"
        >
          {{ chip }}
        </button>
      </div>

      <!-- Input Box -->
      <form @submit.prevent="sendMessage" class="p-2.5 bg-base-100 border-t border-base-300 flex gap-2 shrink-0">
        <input
          v-model="inputText"
          type="text"
          placeholder="พิมพ์ถามน้องเชฟ AI ได้เลย..."
          class="input input-bordered input-sm flex-1 focus:input-primary"
          :disabled="isSending"
        />
        <button
          type="submit"
          class="btn btn-primary btn-sm px-4"
          :disabled="isSending || !inputText.trim()"
        >
          ส่ง
        </button>
      </form>
    </div>

    <!-- Floating Toggle Button -->
    <button
      @click="isOpen = !isOpen"
      class="btn btn-primary rounded-full shadow-xl gap-2 px-5 h-12 hover:scale-105 transition-transform"
    >
      <span class="text-xl">{{ isOpen ? '💬' : '🤖' }}</span>
      <span class="font-bold">{{ isOpen ? 'ซ่อนแชท AI' : 'ถามน้องเชฟ AI' }}</span>
    </button>
  </div>
</template>

<script setup>
import { ref, computed, nextTick } from 'vue';
import api from '../api/axios';
import { useAuthStore } from '../stores/auth';
import { useCartStore } from '../stores/cart';

const authStore = useAuthStore();
const cartStore = useCartStore();

const isOpen = ref(false);
const inputText = ref('');
const isSending = ref(false);
const addedId = ref(null);
const messagesContainer = ref(null);

const initialWelcome = () => ({
  role: 'assistant',
  text: 'สวัสดีครับ! ผมคือ "น้องเชฟ AI" 👨‍🍳\nถามเมนูแนะนำ จัดอาหารตามงบ เช็คสถานะออเดอร์ หรือสอบถามวิธีจ่ายเงินได้เลยครับ!',
  products: []
});

const messages = ref([initialWelcome()]);

const quickChips = computed(() => {
  const chips = ['แนะนำเมนูขายดี', 'งบ 80 กินอะไรดี', 'มีเครื่องดื่มอะไรบ้าง', 'วิธีจ่ายเงิน'];
  if (authStore.isAdmin || authStore.isManager) {
    chips.unshift('รายรับวันนี้เท่าไหร่', 'วัตถุดิบใกล้หมด');
  } else if (['chef', 'staff'].includes(authStore.user?.role)) {
    chips.unshift('คิวครัวตอนนี้');
  }
  return chips;
});

const scrollToBottom = async () => {
  await nextTick();
  if (messagesContainer.value) {
    messagesContainer.value.scrollTop = messagesContainer.value.scrollHeight;
  }
};

const resetChat = () => {
  messages.value = [initialWelcome()];
};

const addProductFromChat = (product) => {
  cartStore.addToCart(product);
  addedId.value = product.id;
  setTimeout(() => {
    if (addedId.value === product.id) addedId.value = null;
  }, 1500);
};

const sendQuickPrompt = (text) => {
  inputText.value = text;
  sendMessage();
};

const sendMessage = async () => {
  const text = inputText.value.trim();
  if (!text || isSending.value) return;

  messages.value.push({ role: 'user', text, products: [] });
  inputText.value = '';
  isSending.value = true;
  await scrollToBottom();

  try {
    const historyPayload = messages.value.slice(-7, -1).map(m => ({
      role: m.role,
      text: m.text
    }));
    const res = await api.post('/ai/chat', {
      message: text,
      history: historyPayload
    });
    messages.value.push({
      role: 'assistant',
      text: res.data.reply,
      products: res.data.recommended_products || []
    });
  } catch (err) {
    console.error('AI Chat failed:', err);
    messages.value.push({
      role: 'assistant',
      text: 'ขออภัยครับ ตอนนี้ไม่สามารถติดต่อเซิร์ฟเวอร์ AI ได้ กรุณาลองใหม่อีกครั้ง',
      products: []
    });
  } finally {
    isSending.value = false;
    await scrollToBottom();
  }
};
</script>
