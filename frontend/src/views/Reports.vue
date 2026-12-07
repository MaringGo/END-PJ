<template>
  <div class="min-h-screen bg-base-200 py-8 px-4 sm:px-6 lg:px-8">
    <div class="max-w-7xl mx-auto">
      <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4">
        <div>
          <h1 class="text-3xl font-bold">รายงานรายรับและสถิติการขาย (Reports)</h1>
          <p class="text-base-content/70 mt-1">สรุปรายรับประจำวัน ช่องทางชำระเงิน รายสัปดาห์/เดือน และเมนูยอดนิยม</p>
        </div>
        <button class="btn btn-outline btn-sm" @click="fetchAllReports" :disabled="loading">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
          รีเฟรชข้อมูล
        </button>
      </div>

      <div v-if="loading && dailySales.length === 0" class="flex justify-center py-20">
        <span class="loading loading-spinner loading-lg text-primary"></span>
      </div>

      <div v-else-if="error" class="alert alert-error shadow-lg mb-6">
        <span>{{ error }}</span>
      </div>

      <div v-else class="space-y-8">
        <!-- Today's Summary Cards -->
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div class="stat bg-base-100 rounded-box shadow-sm border-t-4 border-primary">
            <div class="stat-title">รายรับวันนี้</div>
            <div class="stat-value text-primary text-2xl sm:text-3xl">฿{{ formatCurrency(summary.today_revenue) }}</div>
            <div class="stat-desc">{{ summary.today_orders }} บิลที่ชำระแล้ววันนี้</div>
          </div>
          <div class="stat bg-base-100 rounded-box shadow-sm border-t-4 border-info">
            <div class="stat-title">PromptPay วันนี้</div>
            <div class="stat-value text-info text-2xl sm:text-3xl">฿{{ formatCurrency(summary.today_promptpay_revenue) }}</div>
            <div class="stat-desc">โอนสแกน QR Code</div>
          </div>
          <div class="stat bg-base-100 rounded-box shadow-sm border-t-4 border-success">
            <div class="stat-title">เงินสดวันนี้</div>
            <div class="stat-value text-success text-2xl sm:text-3xl">฿{{ formatCurrency(summary.today_cash_revenue) }}</div>
            <div class="stat-desc">รับชำระหน้าร้าน</div>
          </div>
          <div class="stat bg-base-100 rounded-box shadow-sm border-t-4 border-warning">
            <div class="stat-title">รอเช็คบิลวันนี้</div>
            <div class="stat-value text-warning text-2xl sm:text-3xl">฿{{ formatCurrency(summary.today_unpaid_amount) }}</div>
            <div class="stat-desc">{{ summary.today_unpaid_orders }} ออเดอร์กำลังทาน/รอจ่าย</div>
          </div>
        </div>

        <!-- Daily Revenue Report Section -->
        <div class="card bg-base-100 shadow-sm border border-base-200">
          <div class="card-body">
            <div class="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 mb-4">
              <div>
                <h2 class="card-title text-xl">💰 รายรับประจำวัน (Daily Revenue)</h2>
                <p class="text-sm text-base-content/60">ยอดรวมเฉพาะคำสั่งซื้อที่ชำระเงินเรียบร้อยแล้ว แยกตามวัน (เวลาประเทศไทย)</p>
              </div>

              <!-- Quick Preset & Date Filters -->
              <div class="flex flex-wrap items-center gap-2">
                <button
                  class="btn btn-xs sm:btn-sm"
                  :class="activePreset === 'today' ? 'btn-primary' : 'btn-ghost bg-base-200'"
                  @click="applyPreset('today')"
                >วันนี้</button>
                <button
                  class="btn btn-xs sm:btn-sm"
                  :class="activePreset === '7days' ? 'btn-primary' : 'btn-ghost bg-base-200'"
                  @click="applyPreset('7days')"
                >7 วันล่าสุด</button>
                <button
                  class="btn btn-xs sm:btn-sm"
                  :class="activePreset === 'month' ? 'btn-primary' : 'btn-ghost bg-base-200'"
                  @click="applyPreset('month')"
                >เดือนนี้</button>
                <button
                  class="btn btn-xs sm:btn-sm"
                  :class="activePreset === 'all' ? 'btn-primary' : 'btn-ghost bg-base-200'"
                  @click="applyPreset('all')"
                >ทั้งหมด</button>
              </div>
            </div>

            <!-- Custom Date Range Picker -->
            <div class="flex flex-wrap items-end gap-3 bg-base-200/60 p-4 rounded-xl mb-4">
              <div class="form-control">
                <label class="label py-1"><span class="label-text text-xs font-bold">ตั้งแต่วันที่</span></label>
                <input type="date" v-model="startDate" class="input input-bordered input-sm" @change="activePreset = 'custom'" />
              </div>
              <div class="form-control">
                <label class="label py-1"><span class="label-text text-xs font-bold">ถึงวันที่</span></label>
                <input type="date" v-model="endDate" class="input input-bordered input-sm" @change="activePreset = 'custom'" />
              </div>
              <button class="btn btn-primary btn-sm" @click="fetchDailySales" :disabled="salesLoading">
                <span v-if="salesLoading" class="loading loading-spinner loading-xs"></span>
                ค้นหารายรับ
              </button>

              <!-- Period Totals -->
              <div class="ml-auto text-right">
                <div class="text-xs text-base-content/60">รวมรายรับช่วงที่เลือก ({{ filteredOrderTotal }} บิล)</div>
                <div class="text-xl font-extrabold text-primary">฿{{ formatCurrency(filteredRevenueTotal) }}</div>
              </div>
            </div>

            <!-- Daily Revenue Table -->
            <div class="overflow-x-auto">
              <table class="table w-full">
                <thead>
                  <tr class="bg-base-200/60">
                    <th>วันที่</th>
                    <th class="text-center">จำนวนบิล</th>
                    <th class="text-right">PromptPay</th>
                    <th class="text-right">เงินสด</th>
                    <th class="text-right">เฉลี่ย/บิล</th>
                    <th class="text-right">รายรับรวม</th>
                    <th class="text-center">รายละเอียด</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="day in dailySales" :key="day.date" class="hover">
                    <td class="font-semibold">
                      {{ formatDate(day.date) }}
                      <span v-if="day.date === todayBangkokDate" class="badge badge-primary badge-xs ml-2">วันนี้</span>
                    </td>
                    <td class="text-center font-bold">{{ day.order_count }}</td>
                    <td class="text-right text-info font-medium">฿{{ formatCurrency(day.promptpay_revenue) }}</td>
                    <td class="text-right text-success font-medium">฿{{ formatCurrency(day.cash_revenue) }}</td>
                    <td class="text-right text-base-content/70">฿{{ formatCurrency(day.avg_order_value) }}</td>
                    <td class="text-right font-extrabold text-primary text-base">฿{{ formatCurrency(day.total_revenue) }}</td>
                    <td class="text-center">
                      <button class="btn btn-xs btn-outline btn-primary" @click="openDailyDetail(day.date)">
                        ดูบิล ({{ day.order_count }})
                      </button>
                    </td>
                  </tr>
                  <tr v-if="dailySales.length === 0">
                    <td colspan="7" class="text-center py-8 text-base-content/50">ไม่พบข้อมูลรายรับในช่วงวันที่ที่เลือก</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <!-- Top Selling Products -->
        <div class="card bg-base-100 shadow-sm border border-base-200">
          <div class="card-body">
            <h2 class="card-title text-xl mb-4">🏆 เมนูขายดี 10 อันดับแรก</h2>
            <div class="overflow-x-auto">
              <table class="table w-full">
                <thead>
                  <tr>
                    <th>อันดับ</th>
                    <th>ชื่อเมนู</th>
                    <th class="text-right">จำนวนที่ขายได้</th>
                    <th class="text-right">ยอดขายรวม</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(p, idx) in topProducts" :key="p.id" class="hover">
                    <td>
                      <span class="badge" :class="idx === 0 ? 'badge-warning font-bold' : idx < 3 ? 'badge-primary' : 'badge-ghost'">#{{ idx + 1 }}</span>
                    </td>
                    <td class="font-semibold">{{ p.name }}</td>
                    <td class="text-right font-bold">{{ p.total_sold }} จาน</td>
                    <td class="text-right text-primary font-bold">฿{{ formatCurrency(p.total_revenue) }}</td>
                  </tr>
                  <tr v-if="topProducts.length === 0">
                    <td colspan="4" class="text-center py-6 text-base-content/50">ยังไม่มีข้อมูลการขาย</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <!-- Weekly Summary -->
          <div class="card bg-base-100 shadow-sm border border-base-200">
            <div class="card-body">
              <h2 class="card-title text-xl mb-4">📅 สรุปยอดขายรายสัปดาห์</h2>
              <div class="overflow-x-auto">
                <table class="table table-sm w-full">
                  <thead>
                    <tr>
                      <th>สัปดาห์เริ่มต้น</th>
                      <th class="text-center">จำนวนออเดอร์</th>
                      <th class="text-right">ยอดรวม</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="w in weeklyData" :key="w.week_start">
                      <td>{{ formatDate(w.week_start) }}</td>
                      <td class="text-center">{{ w.order_count }}</td>
                      <td class="text-right font-bold text-success">฿{{ formatCurrency(w.total_revenue) }}</td>
                    </tr>
                    <tr v-if="weeklyData.length === 0">
                      <td colspan="3" class="text-center py-6 text-base-content/50">ไม่มีข้อมูล</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <!-- Monthly Summary -->
          <div class="card bg-base-100 shadow-sm border border-base-200">
            <div class="card-body">
              <h2 class="card-title text-xl mb-4">📊 สรุปยอดขายรายเดือน</h2>
              <div class="overflow-x-auto">
                <table class="table table-sm w-full">
                  <thead>
                    <tr>
                      <th>เดือน</th>
                      <th class="text-center">จำนวนออเดอร์</th>
                      <th class="text-right">ยอดรวม</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="m in monthlyData" :key="m.month_start">
                      <td>{{ formatMonth(m.month_start) }}</td>
                      <td class="text-center">{{ m.order_count }}</td>
                      <td class="text-right font-bold text-primary">฿{{ formatCurrency(m.total_revenue) }}</td>
                    </tr>
                    <tr v-if="monthlyData.length === 0">
                      <td colspan="3" class="text-center py-6 text-base-content/50">ไม่มีข้อมูล</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

      </div>
    </div>

    <!-- Daily Bills Detail Modal -->
    <dialog id="daily_detail_modal" class="modal">
      <div class="modal-box max-w-3xl">
        <form method="dialog">
          <button class="btn btn-sm btn-circle btn-ghost absolute right-4 top-4" @click="closeDailyDetail">✕</button>
        </form>

        <h3 class="font-bold text-2xl mb-1">🧾 รายละเอียดรายรับประจำวัน</h3>
        <p class="text-sm text-base-content/70 mb-4 font-semibold">
          วันที่: {{ formatDate(selectedDayDetail?.date) }}
        </p>

        <div v-if="detailLoading" class="flex justify-center py-12">
          <span class="loading loading-spinner loading-lg text-primary"></span>
        </div>

        <div v-else-if="selectedDayDetail">
          <!-- Day Summary -->
          <div class="grid grid-cols-3 gap-3 mb-6">
            <div class="bg-base-200 p-3 rounded-xl text-center">
              <div class="text-xs text-base-content/60">รายรับรวม</div>
              <div class="text-lg font-extrabold text-primary">฿{{ formatCurrency(selectedDayDetail.summary?.total_revenue) }}</div>
            </div>
            <div class="bg-base-200 p-3 rounded-xl text-center">
              <div class="text-xs text-base-content/60">PromptPay</div>
              <div class="text-lg font-bold text-info">฿{{ formatCurrency(selectedDayDetail.summary?.promptpay_revenue) }}</div>
            </div>
            <div class="bg-base-200 p-3 rounded-xl text-center">
              <div class="text-xs text-base-content/60">เงินสด</div>
              <div class="text-lg font-bold text-success">฿{{ formatCurrency(selectedDayDetail.summary?.cash_revenue) }}</div>
            </div>
          </div>

          <!-- Paid Bills List -->
          <div class="space-y-3 max-h-96 overflow-y-auto pr-1">
            <div
              v-for="bill in selectedDayDetail.orders"
              :key="bill.id"
              class="border border-base-300 rounded-xl p-4 bg-base-100"
            >
              <div class="flex flex-wrap justify-between items-center gap-2 border-b border-base-200 pb-2 mb-2">
                <div class="flex items-center gap-2">
                  <span class="badge badge-neutral font-bold">{{ bill.table_no || 'ไม่ระบุโต๊ะ' }}</span>
                  <span class="font-mono font-bold text-sm text-primary">{{ bill.order_code }}</span>
                  <span class="text-xs text-base-content/60">เวลา {{ bill.time_th }} น.</span>
                </div>
                <div class="flex items-center gap-2">
                  <span
                    class="badge badge-sm font-semibold"
                    :class="bill.payment_method === 'cash' ? 'badge-success text-white' : 'badge-info text-white'"
                  >
                    {{ bill.payment_method === 'cash' ? '💵 เงินสด' : '📱 PromptPay' }}
                  </span>
                  <span class="font-extrabold text-primary">฿{{ formatCurrency(bill.total_price) }}</span>
                </div>
              </div>
              <ul class="text-xs space-y-1 text-base-content/80">
                <li v-for="(item, i) in bill.items" :key="i" class="flex justify-between">
                  <span>{{ item.quantity }}x {{ item.product_name }}</span>
                  <span>฿{{ formatCurrency(item.price * item.quantity) }}</span>
                </li>
              </ul>
            </div>
            <div v-if="selectedDayDetail.orders?.length === 0" class="text-center py-6 text-base-content/50">
              ไม่มีรายการบิลในวันนี้
            </div>
          </div>
        </div>

        <div class="modal-action">
          <button class="btn" @click="closeDailyDetail">ปิดหน้าต่าง</button>
        </div>
      </div>
      <form method="dialog" class="modal-backdrop" @click="closeDailyDetail">
        <button>close</button>
      </form>
    </dialog>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import api from '../api/axios';

const loading = ref(true);
const salesLoading = ref(false);
const detailLoading = ref(false);
const error = ref(null);

const summary = ref({
  today_orders: 0,
  today_revenue: 0,
  today_promptpay_revenue: 0,
  today_cash_revenue: 0,
  today_unpaid_orders: 0,
  today_unpaid_amount: 0
});

const dailySales = ref([]);
const topProducts = ref([]);
const weeklyData = ref([]);
const monthlyData = ref([]);
const selectedDayDetail = ref(null);

const getBangkokDateStr = (offsetDays = 0) => {
  const now = new Date();
  const bkkTime = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Bangkok' }));
  bkkTime.setDate(bkkTime.getDate() + offsetDays);
  const y = bkkTime.getFullYear();
  const m = String(bkkTime.getMonth() + 1).padStart(2, '0');
  const d = String(bkkTime.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const todayBangkokDate = getBangkokDateStr(0);
const startDate = ref(getBangkokDateStr(-29));
const endDate = ref(todayBangkokDate);
const activePreset = ref('month');

const filteredRevenueTotal = computed(() => {
  return dailySales.value.reduce((sum, row) => sum + parseFloat(row.total_revenue || 0), 0);
});

const filteredOrderTotal = computed(() => {
  return dailySales.value.reduce((sum, row) => sum + parseInt(row.order_count || 0, 10), 0);
});

const formatCurrency = (val) => {
  return Number(val || 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const formatDate = (dateStr) => {
  if (!dateStr) return '';
  const parts = String(dateStr).slice(0, 10).split('-');
  if (parts.length === 3) {
    const localDate = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return localDate.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  return new Date(dateStr).toLocaleDateString('th-TH');
};

const formatMonth = (dateStr) => {
  if (!dateStr) return '';
  const parts = String(dateStr).slice(0, 10).split('-');
  if (parts.length === 3) {
    const localDate = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return localDate.toLocaleDateString('th-TH', { month: 'long', year: 'numeric' });
  }
  const d = new Date(dateStr);
  return d.toLocaleDateString('th-TH', { month: 'long', year: 'numeric' });
};

const fetchDailySales = async () => {
  salesLoading.value = true;
  try {
    const params = {};
    if (startDate.value) params.startDate = startDate.value;
    if (endDate.value) params.endDate = endDate.value;
    const res = await api.get('/reports/sales', { params });
    dailySales.value = res.data;
  } catch (err) {
    console.error('Failed to fetch daily sales:', err);
  } finally {
    salesLoading.value = false;
  }
};

const applyPreset = (preset) => {
  activePreset.value = preset;
  if (preset === 'today') {
    startDate.value = todayBangkokDate;
    endDate.value = todayBangkokDate;
  } else if (preset === '7days') {
    startDate.value = getBangkokDateStr(-6);
    endDate.value = todayBangkokDate;
  } else if (preset === 'month') {
    startDate.value = `${todayBangkokDate.slice(0, 8)}01`;
    endDate.value = todayBangkokDate;
  } else {
    startDate.value = '';
    endDate.value = '';
  }
  fetchDailySales();
};

const openDailyDetail = async (dateStr) => {
  detailLoading.value = true;
  selectedDayDetail.value = { date: dateStr, summary: {}, orders: [] };
  document.getElementById('daily_detail_modal').showModal();
  try {
    const res = await api.get(`/reports/daily/${dateStr}`);
    selectedDayDetail.value = res.data;
  } catch (err) {
    console.error('Failed to fetch daily detail:', err);
  } finally {
    detailLoading.value = false;
  }
};

const closeDailyDetail = () => {
  document.getElementById('daily_detail_modal').close();
};

const fetchAllReports = async () => {
  loading.value = true;
  error.value = null;
  try {
    const params = {};
    if (startDate.value) params.startDate = startDate.value;
    if (endDate.value) params.endDate = endDate.value;

    const [summaryRes, salesRes, topRes, weeklyRes, monthlyRes] = await Promise.all([
      api.get('/reports/analytics/summary'),
      api.get('/reports/sales', { params }),
      api.get('/reports/products/top'),
      api.get('/reports/summary/weekly'),
      api.get('/reports/summary/monthly')
    ]);
    summary.value = summaryRes.data;
    dailySales.value = salesRes.data;
    topProducts.value = topRes.data;
    weeklyData.value = weeklyRes.data;
    monthlyData.value = monthlyRes.data;
  } catch (err) {
    console.error('Failed to fetch reports:', err);
    error.value = 'ไม่สามารถดึงข้อมูลรายงานได้';
  } finally {
    loading.value = false;
  }
};

onMounted(() => {
  // Initialize preset as current month
  startDate.value = `${todayBangkokDate.slice(0, 8)}01`;
  endDate.value = todayBangkokDate;
  fetchAllReports();
});
</script>
