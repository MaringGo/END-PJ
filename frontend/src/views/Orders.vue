<template>
  <div class="min-h-screen bg-base-200 py-12 px-4 sm:px-6 lg:px-8">
    <div class="max-w-5xl mx-auto">
      
      <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4">
        <div>
          <h1 class="text-3xl font-bold">ประวัติและการติดตามคำสั่งซื้อ</h1>
          <p class="text-base-content/70 mt-1">ติดตามสถานะอาหารตั้งแต่รับออเดอร์จนถึงการชำระเงินเมื่อทานเสร็จ</p>
        </div>
        <button class="btn btn-outline btn-sm" @click="fetchOrders" :disabled="loading">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
          รีเฟรชสถานะ
        </button>
      </div>
      
      <!-- Guest Search Box -->
      <div v-if="!authStore.isAuthenticated" class="mb-8 p-6 bg-base-100 rounded-2xl shadow-sm border border-base-200 flex flex-col md:flex-row gap-4 items-end">
        <div class="form-control w-full md:w-auto md:flex-1">
          <label class="label">
            <span class="label-text font-bold">🔍 ค้นหาด้วยหมายเลขคำสั่งซื้อ (Order Code)</span>
          </label>
          <input type="text" v-model="searchQuery" placeholder="เช่น ORD-1724065600000" class="input input-bordered w-full" @keyup.enter="searchOrder" />
        </div>
        <button class="btn btn-primary w-full md:w-auto" @click="searchOrder" :disabled="!searchQuery">ติดตามสถานะ</button>
      </div>

      <div v-if="loading" class="flex justify-center items-center py-20">
        <span class="loading loading-spinner loading-lg text-primary"></span>
      </div>

      <div v-else-if="error" class="alert alert-error shadow-lg">
        <svg xmlns="http://www.w3.org/2000/svg" class="stroke-current shrink-0 h-6 w-6" fill="none" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
        <span>{{ error }}</span>
        <button class="btn btn-sm" @click="fetchOrders">ลองใหม่</button>
      </div>

      <div v-else-if="orders.length === 0" class="text-center py-20 bg-base-100 rounded-3xl shadow-sm border border-base-200">
        <div class="text-6xl mb-4">🧾</div>
        <h2 class="text-2xl font-semibold mb-2">ไม่พบรายการสั่งซื้อ</h2>
        <p class="text-base-content/70 mb-6" v-if="authStore.isAuthenticated">คุณยังไม่มีรายการสั่งซื้ออาหารในระบบ</p>
        <p class="text-base-content/70 mb-6" v-else>กรุณากรอกหมายเลขคำสั่งซื้อด้านบนเพื่อติดตามสถานะ</p>
        <router-link to="/products" class="btn btn-primary">เริ่มสั่งอาหารได้เลย</router-link>
      </div>

      <div v-else class="space-y-8">
        <div 
          v-for="order in orders" 
          :key="order.id"
          class="card bg-base-100 shadow-sm border border-base-200 overflow-hidden"
        >
          <!-- Order Header Bar -->
          <div class="bg-base-200 p-4 sm:p-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <div class="flex items-center gap-2 mb-1">
                <span class="badge badge-primary font-bold px-3 py-2 text-sm">📍 {{ order.table_no || 'ไม่ระบุโต๊ะ' }}</span>
                <span class="text-xs text-base-content/60 font-mono">{{ order.order_code }}</span>
              </div>
              <p class="text-xs text-base-content/70">
                สั่งเมื่อ: {{ new Date(order.created_at).toLocaleDateString('th-TH') }} {{ new Date(order.created_at).toLocaleTimeString('th-TH') }}
              </p>
            </div>
            
            <div class="flex items-center gap-4">
              <div class="text-right">
                <p class="text-xs text-base-content/70">ยอดรวมทั้งสิ้น</p>
                <p class="font-extrabold text-2xl text-primary">฿{{ Number(order.total_price).toFixed(2) }}</p>
              </div>
              <div class="badge font-bold p-3" :class="getStatusBadgeClass(order.status)">
                {{ translateStatus(order.status) }}
              </div>
            </div>
          </div>
          
          <div class="p-5 sm:p-6 space-y-6">
            
            <!-- 6-Step Workflow Stepper / Progress Bar -->
            <div>
              <div class="text-xs font-bold text-base-content/60 uppercase mb-3">ขั้นตอนสถานะอาหาร:</div>
              <ul class="steps steps-vertical sm:steps-horizontal w-full text-xs font-semibold">
                <li class="step" :class="getStepClass(order.status, 1)">1. รับออเดอร์</li>
                <li class="step" :class="getStepClass(order.status, 2)">2. ยืนยันแล้ว</li>
                <li class="step" :class="getStepClass(order.status, 3)">3. กำลังลงมือทำ</li>
                <li class="step" :class="getStepClass(order.status, 4)">4. รอเสิร์ฟ</li>
                <li class="step" :class="getStepClass(order.status, 5)">5. เสิร์ฟสำเร็จ</li>
                <li class="step" :class="getStepClass(order.status, 6)">6. จ่ายตังแล้ว</li>
              </ul>
            </div>

            <!-- Items Table -->
            <div class="border-t border-base-200 pt-4">
              <h4 class="font-bold mb-3 text-sm">รายการอาหารที่สั่ง:</h4>
              <ul class="space-y-2">
                <li v-for="item in order.items" :key="item.id" class="flex justify-between text-sm sm:text-base py-1 border-b border-base-200/50">
                  <div class="flex items-center gap-2">
                    <span class="badge badge-ghost font-bold">{{ item.quantity }}x</span>
                    <span class="font-medium">{{ item.product_name || `รายการอาหาร #${item.product_id}` }}</span>
                  </div>
                  <span class="font-bold text-base-content/80">฿{{ (item.price * item.quantity).toFixed(2) }}</span>
                </li>
              </ul>
            </div>

            <!-- Payment Action Box: Only allow paying after food is served -->
            <div v-if="order.payment_status !== 'paid' && order.status !== 'cancelled'">
              <!-- Pre-served info banner (steps 1-4) -->
              <div v-if="order.status !== 'served'" class="bg-base-200/60 p-4 rounded-2xl flex items-center gap-3">
                <span class="text-2xl">🕒</span>
                <div>
                  <p class="font-bold text-sm">รอรับประทานอาหารให้เสร็จก่อนชำระเงิน</p>
                  <p class="text-xs text-base-content/70">เมื่อพนักงานเสิร์ฟอาหารครบแล้ว ปุ่มสแกนชำระเงิน PromptPay จะเปิดให้ใช้งานที่นี่</p>
                </div>
              </div>

              <!-- Awaiting staff verification banner -->
              <div
                v-else-if="order.payment_record_status === 'awaiting_verification'"
                class="alert alert-info shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3"
              >
                <div>
                  <p class="font-bold text-sm">
                    ⏳ แจ้งชำระเงินแล้ว ({{ order.payment_method === 'cash' ? 'เงินสด' : 'PromptPay' }})
                  </p>
                  <p class="text-xs opacity-90">กรุณารอพนักงานตรวจสอบยอดและปิดบิลสักครู่ (อัปเดตอัตโนมัติ)</p>
                </div>
                <button class="btn btn-sm btn-outline" @click="openCustomerPayModal(order)">
                  ดู QR / เปลี่ยนวิธีชำระ
                </button>
              </div>

              <!-- Served & ready to pay -->
              <div v-else class="bg-primary/10 border border-primary/25 p-4 rounded-2xl flex flex-col sm:flex-row justify-between items-center gap-4">
                <div>
                  <p class="font-bold text-base text-primary">
                    🍽️ เสิร์ฟสำเร็จแล้ว — พร้อมชำระเงิน
                  </p>
                  <p class="text-xs text-base-content/70">
                    สแกนจ่าย PromptPay (ล็อกยอด ฿{{ Number(order.total_price).toFixed(2) }} อัตโนมัติ) หรือแจ้งชำระเงินสด
                  </p>
                </div>

                <button 
                  class="btn btn-primary w-full sm:w-auto px-6 shadow-md animate-pulse"
                  @click="openCustomerPayModal(order)"
                >
                  💳 สแกนชำระเงิน / เรียกเช็คบิล
                </button>
              </div>
            </div>

            <!-- Paid Confirmation Banner -->
            <div v-else-if="order.payment_status === 'paid'" class="alert alert-success text-white py-3">
              <svg xmlns="http://www.w3.org/2000/svg" class="stroke-current shrink-0 h-6 w-6" fill="none" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
              <span>✓ ชำระเงินเรียบร้อยแล้ว ขอบคุณที่ใช้บริการ!</span>
            </div>

          </div>
        </div>
      </div>
    </div>

    <!-- Customer Payment Modal (Dynamic PromptPay QR) -->
    <dialog id="customer_pay_modal" class="modal">
      <div class="modal-box text-center max-w-md">
        <form method="dialog">
          <button class="btn btn-sm btn-circle btn-ghost absolute right-4 top-4" @click="closeCustomerPayModal">✕</button>
        </form>

        <h3 class="font-bold text-2xl mb-1">สแกนชำระเงินค่าอาหาร</h3>
        <p class="text-sm text-base-content/70 mb-4 font-semibold">
          {{ selectedOrder?.table_no }} • {{ selectedOrder?.order_code }}
        </p>

        <!-- Dynamic QR Display -->
        <div class="my-2">
          <PromptPayQr :payload="qrPayload" :amount="selectedOrder?.total_price" />
        </div>

        <div v-if="paymentConfig" class="text-xs text-base-content/70 bg-base-200/70 rounded-xl p-2.5 mb-2">
          <div>บัญชีรับเงิน: <strong class="text-base-content">{{ paymentConfig.account_name }}</strong></div>
          <div>PromptPay: <span class="font-mono font-semibold">{{ paymentConfig.promptpay_masked }}</span></div>
        </div>

        <p class="font-extrabold text-3xl text-primary my-2">
          ฿{{ Number(selectedOrder?.total_price || 0).toFixed(2) }}
        </p>

        <!-- Slip Upload Box -->
        <div class="bg-base-200/60 border border-base-300 rounded-xl p-3 text-left mb-4">
          <label class="label py-1">
            <span class="label-text text-xs font-bold">
              📎 แนบรูปสลิปโอนเงิน {{ paymentConfig?.auto_slip_verify_enabled ? '(ตรวจสลิปและปิดบิลอัตโนมัติ)' : '(ส่งให้พนักงานตรวจสอบ)' }}
            </span>
          </label>
          <input
            ref="slipFileInput"
            type="file"
            accept="image/*"
            class="file-input file-input-bordered file-input-sm w-full"
            @change="handleSlipSelect"
          />
          <div v-if="slipPreview" class="mt-3 relative inline-block">
            <img :src="slipPreview" alt="Slip Preview" class="max-h-40 rounded-lg border border-base-300 shadow-sm" />
            <button
              type="button"
              class="btn btn-xs btn-circle btn-error absolute -top-2 -right-2"
              @click="clearSlip"
              title="ลบรูปสลิป"
            >✕</button>
          </div>
          <p v-if="payError" class="text-xs text-error font-semibold mt-2">{{ payError }}</p>
        </div>

        <div class="modal-action flex-col gap-2 mt-0">
          <button 
            class="btn btn-primary w-full shadow-md text-base"
            @click="notifyCustomerPayment('promptpay')"
            :disabled="isPaying"
          >
            <span v-if="isPaying" class="loading loading-spinner loading-sm"></span>
            {{ slipPreview ? '📤 ส่งสลิป & ยืนยันการโอน (PromptPay)' : '🔔 แจ้งพนักงานว่าโอน PromptPay แล้ว' }}
          </button>
          <button 
            class="btn btn-outline btn-success w-full"
            @click="notifyCustomerPayment('cash')"
            :disabled="isPaying"
          >
            💵 ขอชำระด้วยเงินสดที่โต๊ะ / เคาน์เตอร์
          </button>
          <button class="btn btn-ghost w-full" @click="closeCustomerPayModal">
            ไว้ชำระภายหลัง
          </button>
        </div>
      </div>
      <form method="dialog" class="modal-backdrop" @click="closeCustomerPayModal">
        <button>close</button>
      </form>
    </dialog>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue';
import api from '../api/axios';
import { useAuthStore } from '../stores/auth';
import PromptPayQr from '../components/PromptPayQr.vue';

const authStore = useAuthStore();
const orders = ref([]);
const loading = ref(false);
const error = ref(null);
const searchQuery = ref('');
const selectedOrder = ref(null);
const qrPayload = ref('');
const paymentConfig = ref(null);
const slipPreview = ref('');
const slipFileInput = ref(null);
const payError = ref('');
const isPaying = ref(false);
let pollingInterval = null;

const fetchOrders = async () => {
  if (authStore.isAuthenticated) {
    loading.value = true;
    error.value = null;
    try {
      const res = await api.get('/orders');
      orders.value = res.data;
    } catch (err) {
      console.error('Failed to fetch orders:', err);
      error.value = 'ไม่สามารถโหลดข้อมูลคำสั่งซื้อได้ กรุณาลองใหม่อีกครั้ง';
    } finally {
      loading.value = false;
    }
  } else {
    // Guest tracking
    const guestOrders = JSON.parse(localStorage.getItem('guest_orders') || '[]');
    if (guestOrders.length > 0) {
      loading.value = true;
      try {
        const fetchPromises = guestOrders.map(code => api.get(`/orders/track/${code}`).catch(() => null));
        const responses = await Promise.all(fetchPromises);
        orders.value = responses.map(res => res ? res.data : null).filter(Boolean).reverse();
      } catch (err) {
        console.error('Failed to fetch guest orders', err);
      } finally {
        loading.value = false;
      }
    }
  }
};

const searchOrder = async () => {
  if (!searchQuery.value) return;
  loading.value = true;
  error.value = null;
  try {
    const res = await api.get(`/orders/track/${searchQuery.value}`);
    orders.value = [res.data];
  } catch (err) {
    error.value = 'ไม่พบคำสั่งซื้อหมายเลขนี้';
    orders.value = [];
  } finally {
    loading.value = false;
  }
};

const translateStatus = (status) => {
  const map = {
    'pending': 'รับออเดอร์แล้ว (รอยืนยัน)',
    'confirmed': 'ยืนยันออเดอร์แล้ว',
    'preparing': 'กำลังลงมือทำอาหาร',
    'ready': 'อาหารเสร็จ รอเสิร์ฟ',
    'served': 'เสิร์ฟแล้ว (กำลังรับประทาน)',
    'completed': 'ชำระเงินแล้ว (เสร็จสิ้น)',
    'cancelled': 'ยกเลิกออเดอร์'
  };
  return map[status] || status;
};

const getStatusBadgeClass = (status) => {
  const map = {
    'pending': 'badge-warning text-white',
    'confirmed': 'badge-info text-white',
    'preparing': 'badge-primary text-white',
    'ready': 'badge-secondary text-white',
    'served': 'badge-accent text-white',
    'completed': 'badge-success text-white',
    'cancelled': 'badge-error text-white'
  };
  return map[status] || 'badge-ghost';
};

const getStepNumber = (status) => {
  switch (status) {
    case 'pending': return 1;
    case 'confirmed': return 2;
    case 'preparing': return 3;
    case 'ready': return 4;
    case 'served': return 5;
    case 'completed': return 6;
    default: return 1;
  }
};

const getStepClass = (status, stepIndex) => {
  const currentStep = getStepNumber(status);
  return stepIndex <= currentStep ? 'step-primary font-bold' : '';
};

const fetchPaymentConfig = async () => {
  try {
    const res = await api.get('/payments/config');
    paymentConfig.value = res.data;
  } catch (err) {
    console.warn('Could not load payment config:', err);
  }
};

const clearSlip = () => {
  slipPreview.value = '';
  payError.value = '';
  if (slipFileInput.value) {
    slipFileInput.value.value = '';
  }
};

const handleSlipSelect = (event) => {
  const file = event.target.files?.[0];
  payError.value = '';
  if (!file) {
    slipPreview.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      const maxWidth = 800;
      const scale = img.width > maxWidth ? maxWidth / img.width : 1;
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      slipPreview.value = canvas.toDataURL('image/jpeg', 0.8);
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
};

const openCustomerPayModal = async (order) => {
  selectedOrder.value = order;
  qrPayload.value = '';
  clearSlip();
  try {
    const res = await api.post(`/payments/create/${order.id}`);
    qrPayload.value = res.data?.payment?.qr_code || '';
  } catch (err) {
    console.warn('Payment prep:', err);
  }
  document.getElementById('customer_pay_modal').showModal();
};

const closeCustomerPayModal = () => {
  document.getElementById('customer_pay_modal').close();
  selectedOrder.value = null;
  qrPayload.value = '';
  clearSlip();
};

const notifyCustomerPayment = async (method) => {
  if (!selectedOrder.value) return;
  isPaying.value = true;
  payError.value = '';
  try {
    const res = await api.post(`/payments/${selectedOrder.value.id}/notify`, {
      payment_method: method,
      slip_image: method === 'promptpay' ? (slipPreview.value || null) : null
    });
    closeCustomerPayModal();
    await fetchOrders();
    if (res.data?.auto_verified) {
      alert('✅ ตรวจสลิปอัตโนมัติสำเร็จ! ชำระเงินและปิดบิลเรียบร้อยแล้ว ขอบคุณที่ใช้บริการครับ/ค่ะ');
    } else {
      alert(
        method === 'cash'
          ? 'แจ้งขอชำระด้วยเงินสดเรียบร้อยแล้ว พนักงานจะมาเก็บเงินที่โต๊ะ/เคาน์เตอร์ครับ/ค่ะ'
          : 'ส่งข้อมูลแจ้งโอนเรียบร้อยแล้ว! กรุณารอพนักงานตรวจสอบยอดและปิดบิลสักครู่ครับ/ค่ะ'
      );
    }
  } catch (err) {
    console.error('Payment notification failed:', err);
    payError.value = err.response?.data?.error || 'ไม่สามารถส่งแจ้งเตือนชำระเงินได้';
  } finally {
    isPaying.value = false;
  }
};

onMounted(() => {
  fetchPaymentConfig();
  fetchOrders();
  pollingInterval = setInterval(fetchOrders, 15000); // refresh every 15s
});

onUnmounted(() => {
  if (pollingInterval) clearInterval(pollingInterval);
});
</script>
