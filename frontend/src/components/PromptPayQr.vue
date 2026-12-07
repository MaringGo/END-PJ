<template>
  <div class="inline-flex flex-col items-center">
    <div class="bg-white p-3 rounded-2xl border-4 border-primary shadow-sm inline-block">
      <div class="bg-[#003d6a] text-white text-[11px] font-bold px-3 py-1 rounded-t-lg -mx-1 -mt-1 mb-2 tracking-wide">
        THAI QR PAYMENT • PromptPay
      </div>
      <img
        v-if="qrDataUrl"
        :src="qrDataUrl"
        alt="Dynamic PromptPay QR Code"
        class="w-48 h-48 object-contain mx-auto"
      />
      <img
        v-else
        src="/qr-payment.png"
        alt="PromptPay QR Code"
        class="w-48 h-48 object-contain mx-auto"
      />
      <div v-if="amount !== null && amount !== undefined" class="text-xs font-bold text-slate-700 mt-1">
        ยอดชำระ ฿{{ Number(amount).toFixed(2) }}
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, watch } from 'vue';
import QRCode from 'qrcode';

const props = defineProps({
  payload: {
    type: String,
    default: ''
  },
  amount: {
    type: [Number, String],
    default: null
  }
});

const qrDataUrl = ref('');

const generateQrImage = async (text) => {
  if (!text) {
    qrDataUrl.value = '';
    return;
  }
  try {
    qrDataUrl.value = await QRCode.toDataURL(text, {
      width: 240,
      margin: 1,
      errorCorrectionLevel: 'M'
    });
  } catch (err) {
    console.error('Failed to render QR code:', err);
    qrDataUrl.value = '';
  }
};

watch(() => props.payload, (newVal) => {
  generateQrImage(newVal);
}, { immediate: true });
</script>
