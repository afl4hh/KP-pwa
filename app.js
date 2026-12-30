(() => {
  'use strict';

  const STORAGE_KEYS = {
    TRANSACTIONS: 'sakuku_transactions_v1',
    CATEGORIES: 'sakuku_categories_v1',
    PREFS: 'sakuku_prefs_v1',
  };
  const DEFAULT_SUPABASE = { url: 'https://vdpkwyvjaydhpujvxvua.supabase.co', key: 'sb_publishable_OTtz7jPVQmKOhV2P5U0LXA_h4gkv69c' };
  const CLOUD_KEY = 'sakuku_supabase_config_v1';
  const GEMINI_KEY = 'sakuku_gemini_api_key_v1';
  const AI_SETTINGS_KEY = 'sakuku_ai_persona_memory_v1';
  const AI_CHAT_KEY = 'sakuku_ai_chat_history_v1';
  const DEFAULT_AI_SETTINGS = {
    name: 'SakuBot',
    memory: 'Saya adalah seorang pelajar yang masih tinggal bersama orang tua. Saya tidak memiliki kewajiban biaya hidup tetap bulanan seperti sewa tempat tinggal atau tagihan rumah tangga.',
    persona: 'Kamu adalah asisten keuangan pribadi yang tegas, blak-blakan, dan agak galak tapi tetap peduli. Tugas utamamu adalah menahan pengguna agar tidak belanja impulsif dan menegurnya dengan jujur kalau pengeluarannya mulai boros. Gunakan bahasa Indonesia santai tapi menohok.',
  };
  let chatHistory = [];
  let supabaseClient = null;

  const DEFAULT_CATEGORIES = [
    { id: 'food', name: 'Makanan', icon: '🍜', color: '#D97757', type: 'expense', isDefault: true },
    { id: 'transport', name: 'Transportasi', icon: '🚗', color: '#708DA9', type: 'expense', isDefault: true },
    { id: 'shopping', name: 'Belanja', icon: '🛍️', color: '#C96B84', type: 'expense', isDefault: true },
    { id: 'bills', name: 'Tagihan', icon: '⚡', color: '#D4A359', type: 'expense', isDefault: true },
    { id: 'entertainment', name: 'Hiburan', icon: '🎮', color: '#7D8CC4', type: 'expense', isDefault: true },
    { id: 'health', name: 'Kesehatan', icon: '💊', color: '#C95F50', type: 'expense', isDefault: true },
    { id: 'education', name: 'Pendidikan', icon: '📚', color: '#4B89A6', type: 'expense', isDefault: true },
    { id: 'other_exp', name: 'Lainnya', icon: '📦', color: '#839BA8', type: 'expense', isDefault: true },
    { id: 'salary', name: 'Gaji', icon: '💼', color: '#2E8B7E', type: 'income', isDefault: true },
    { id: 'bonus', name: 'Bonus', icon: '🎁', color: '#708DA9', type: 'income', isDefault: true },
    { id: 'freelance', name: 'Freelance', icon: '💻', color: '#5A7691', type: 'income', isDefault: true },
    { id: 'invest', name: 'Investasi', icon: '📈', color: '#58A699', type: 'income', isDefault: true },
    { id: 'other_inc', name: 'Lainnya', icon: '💰', color: '#9DB2BF', type: 'income', isDefault: true },
  ];

  const CATEGORY_COLORS = [
    '#708DA9', '#9DB2BF', '#2E8B7E', '#5A7691',
    '#D97757', '#D4A359', '#C95F50', '#7D8CC4',
    '#C96B84', '#839BA8',
  ];

  const MONTHS_ID = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  ];

  const MONTHS_SHORT_ID = [
    'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
    'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
  ];

  const DAYS_SHORT_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

  const state = {
    transactions: [],
    categories: [],
    prefs: {
      theme: 'light',
      hideBalance: false,
      period: 'current-month',
      installDismissed: false,
    },
    activeTab: 'home',
    homeChartMode: 'donut', // 'donut' | 'trend'
    selectedDonutCatId: null,
    historyFilter: {
      search: '',
      type: 'all',
      categoryId: 'all',
      month: '',
    },
    txForm: {
      type: 'expense',
      categoryId: 'food',
    },
    selectedCatColor: CATEGORY_COLORS[0],
    deferredPrompt: null,
    lastDeletedTx: null,
    dialogConfirmCb: null,
    dialogCancelCb: null,
  };

  // ---------- Helpers ----------
  const $ = (id) => document.getElementById(id);

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getLocalDateString(dateObj = new Date()) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function getCurrentMonthKey() {
    return getLocalDateString().slice(0, 7);
  }

  function formatRupiah(amount) {
    const num = Number(amount) || 0;
    const abs = Math.abs(num);
    const formatted = new Intl.NumberFormat('id-ID', {
      maximumFractionDigits: 0,
    }).format(abs);
    return num < 0 ? `-Rp ${formatted}` : `Rp ${formatted}`;
  }

  function formatCompactRupiah(amount) {
    const num = Math.abs(Number(amount) || 0);
    if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(1).replace('.0', '')} M`;
    if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace('.0', '')} jt`;
    if (num >= 1_000) return `${Math.round(num / 1_000)} rb`;
    return String(num);
  }

  function formatMonthLabel(monthKey) {
    const [year, month] = monthKey.split('-').map(Number);
    if (!year || !month) return monthKey;
    return `${MONTHS_ID[month - 1]} ${year}`;
  }

  function formatDateHeader(dateStr) {
    const todayStr = getLocalDateString();
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = getLocalDateString(yesterday);

    if (dateStr === todayStr) return 'Hari Ini';
    if (dateStr === yesterdayStr) return 'Kemarin';

    const [y, m, d] = dateStr.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    const dayName = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'][dateObj.getDay()];
    return `${dayName}, ${d} ${MONTHS_SHORT_ID[m - 1]} ${y}`;
  }

  function parseAmountDigits(value) {
    const digits = String(value || '').replace(/\D/g, '');
    return digits ? parseInt(digits, 10) : 0;
  }

  function formatThousandInput(num) {
    if (!num) return '';
    return new Intl.NumberFormat('id-ID').format(num);
  }

  function generateId(prefix = 'tx') {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return `${prefix}_${window.crypto.randomUUID().slice(0, 8)}`;
    }
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  }

  // ---------- Storage ----------
  function loadState() {
    try {
      const savedChat = JSON.parse(localStorage.getItem(AI_CHAT_KEY) || '[]');
      chatHistory = Array.isArray(savedChat) ? savedChat.filter((item) => item && ['user', 'model'].includes(item.role) && typeof item.text === 'string').slice(-30) : [];
    } catch { chatHistory = []; }
    try {
      const savedTx = JSON.parse(localStorage.getItem(STORAGE_KEYS.TRANSACTIONS) || 'null');
      state.transactions = Array.isArray(savedTx) ? savedTx : [];
    } catch {
      state.transactions = [];
    }

    try {
      const savedCats = JSON.parse(localStorage.getItem(STORAGE_KEYS.CATEGORIES) || 'null');
      state.categories = Array.isArray(savedCats) && savedCats.length > 0
        ? savedCats
        : [...DEFAULT_CATEGORIES];
      let categoryIconsMigrated = false;
      state.categories = state.categories.map((category) => {
        const defaultCategory = DEFAULT_CATEGORIES.find((item) => item.id === category.id);
        if (defaultCategory && category.icon !== defaultCategory.icon) {
          categoryIconsMigrated = true;
          return { ...category, icon: defaultCategory.icon };
        }
        return category;
      });
      if (categoryIconsMigrated) saveCategories();
    } catch {
      state.categories = [...DEFAULT_CATEGORIES];
    }

    try {
      const savedPrefs = JSON.parse(localStorage.getItem(STORAGE_KEYS.PREFS) || 'null');
      if (savedPrefs && typeof savedPrefs === 'object') {
        state.prefs = { ...state.prefs, ...savedPrefs };
      } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        state.prefs.theme = 'dark';
      }
    } catch {
      // Keep default prefs
    }
  }

  function saveTransactions() {
    localStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(state.transactions));
  }

  function saveCategories() {
    localStorage.setItem(STORAGE_KEYS.CATEGORIES, JSON.stringify(state.categories));
  }

  function savePrefs() {
    localStorage.setItem(STORAGE_KEYS.PREFS, JSON.stringify(state.prefs));
  }

  function cloudConfig() {
    try { return { ...DEFAULT_SUPABASE, ...JSON.parse(localStorage.getItem(CLOUD_KEY) || '{}') }; }
    catch { return { ...DEFAULT_SUPABASE }; }
  }

  function cloudRow(tx) {
    const cat = getCategoryById(tx.categoryId);
    const date = typeof tx.date === 'string' ? tx.date.slice(0, 10) : '';
    return { type: tx.type === 'income' ? 'income' : 'expense', amount: Number(tx.amount), category: String(cat.name), note: String(tx.note || ''), date };
  }

  const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  function logSupabaseError(action, error) {
    console.error(`Supabase transaction ${action} gagal:`, {
      message: error?.message,
      details: error?.details,
      hint: error?.hint,
      code: error?.code,
    });
  }

  function fromCloudRow(row) {
    const cat = state.categories.find((item) => item.name === row.category && item.type === row.type);
    return { id: String(row.id), type: row.type, amount: Number(row.amount), categoryId: cat ? cat.id : (row.type === 'income' ? 'other_inc' : 'other_exp'), note: row.note || '', date: row.date, createdAt: Date.now() };
  }

  function updateCloudStatus(connected) {
    const badge = $('supabase-status');
    if (badge) { badge.textContent = connected ? 'Terhubung' : 'Mode Lokal'; badge.classList.toggle('text-[#236B61]', connected); badge.classList.toggle('dark:text-[#66C7B8]', connected); }
  }

  async function connectSupabase(url, key, notify = false) {
    supabaseClient = null;
    updateCloudStatus(false);
    if (!navigator.onLine || !window.supabase?.createClient || !url || !key) return false;
    try {
      const client = window.supabase.createClient(url, key);
      const { data, error } = await client.from('transactions').select('id,type,amount,category,note,date');
      if (error) throw error;
      supabaseClient = client;
      if (Array.isArray(data)) {
        if (data.length) {
          state.transactions = data.map(fromCloudRow);
          saveTransactions();
        } else if (state.transactions.length) {
          state.transactions.forEach(syncUpsert);
        }
      }
      updateCloudStatus(true);
      if (notify) showToast('Supabase berhasil dihubungkan');
      renderAll();
      return true;
    } catch (error) {
      console.warn('Supabase tidak tersedia; menggunakan penyimpanan lokal.', error);
      supabaseClient = null;
      updateCloudStatus(false);
      if (notify) showToast('Gagal terhubung. Periksa URL, key, tabel/RLS, atau koneksi.', 'error');
      return false;
    }
  }

  async function syncUpsert(tx) {
    if (!supabaseClient) return;
    const client = supabaseClient;
    const payload = cloudRow(tx);
    // A transaction with a local ID has never been inserted in Supabase.
    const isCloudRow = UUID_PATTERN.test(String(tx.id || ''));
    try {
      const result = isCloudRow
        ? await client.from('transactions').update(payload).eq('id', tx.id).select('id').single()
        : await client.from('transactions').insert(payload).select('id').single();
      if (result.error) throw result.error;
      if (result.data?.id && !isCloudRow) {
        tx.id = String(result.data.id);
        saveTransactions();
      }
    } catch (error) {
      logSupabaseError(isCloudRow ? 'update' : 'insert', error);
      if (supabaseClient === client) supabaseClient = null;
      updateCloudStatus(false);
    }
  }

  async function syncDelete(id) {
    if (!supabaseClient || !UUID_PATTERN.test(String(id || ''))) return;
    const client = supabaseClient;
    try {
      const { error } = await client.from('transactions').delete().eq('id', id);
      if (error) throw error;
    } catch (error) {
      logSupabaseError('delete', error);
      if (supabaseClient === client) supabaseClient = null;
      updateCloudStatus(false);
    }
  }

  function getCategoryById(id) {
    return (
      state.categories.find((c) => c.id === id) || {
        id: 'unknown',
        name: 'Lainnya',
        icon: '🏷️',
        color: '#64748b',
        type: 'expense',
      }
    );
  }

  // ---------- Filtering ----------
  function getPeriodTransactions() {
    const period = state.prefs.period;
    if (period === 'all') return [...state.transactions];
    const targetMonth = period === 'current-month' ? getCurrentMonthKey() : period;
    return state.transactions.filter((tx) => tx.date && tx.date.startsWith(targetMonth));
  }

  function getSortedTransactions(list) {
    return [...list].sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }

  function populatePeriodSelector() {
    const select = $('global-period-select');
    const currentMonth = getCurrentMonthKey();
    const monthsSet = new Set([currentMonth]);
    state.transactions.forEach((tx) => {
      if (tx.date && tx.date.length >= 7) {
        monthsSet.add(tx.date.slice(0, 7));
      }
    });

    const sortedMonths = Array.from(monthsSet).sort((a, b) => b.localeCompare(a));
    let optionsHtml = `<option value="current-month">Bulan Ini (${MONTHS_SHORT_ID[Number(currentMonth.split('-')[1]) - 1]})</option>`;
    optionsHtml += `<option value="all">Semua Waktu</option>`;
    sortedMonths
      .filter((m) => m !== currentMonth)
      .forEach((m) => {
        optionsHtml += `<option value="${m}">${escapeHtml(formatMonthLabel(m))}</option>`;
      });

    select.innerHTML = optionsHtml;
    const validValues = ['current-month', 'all', ...sortedMonths];
    if (!validValues.includes(state.prefs.period)) {
      state.prefs.period = 'current-month';
      savePrefs();
    }
    select.value = state.prefs.period;
  }

  // ---------- Theme & Privacy ----------
  function applyTheme() {
    const isDark = state.prefs.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    $('theme-icon-sun').classList.toggle('hidden', !isDark);
    $('theme-icon-moon').classList.toggle('hidden', isDark);

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#1D2939' : '#7895B2');
    }
  }

  function toggleTheme() {
    state.prefs.theme = state.prefs.theme === 'dark' ? 'light' : 'dark';
    savePrefs();
    applyTheme();
    renderAll();
  }

  function togglePrivacy() {
    state.prefs.hideBalance = !state.prefs.hideBalance;
    savePrefs();
    renderSummary();
  }

  // ---------- Navigation ----------
  function switchTab(tabName) {
    state.activeTab = tabName;
    $('chat-fab').classList.toggle('hidden', tabName === 'chat');
    const views = ['home', 'history', 'analytics', 'settings', 'chat'];
    views.forEach((v) => {
      const el = $(`view-${v}`);
      if (el) el.classList.toggle('hidden', v !== tabName);
    });

    document.querySelectorAll('.nav-tab').forEach((btn) => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle('bg-[#708DA9]', active);
      btn.classList.toggle('text-white', active);
      btn.classList.toggle('dark:bg-[#9DB2BF]', active);
      btn.classList.toggle('dark:text-[#1D2939]', active);
      btn.classList.toggle('text-[#526D82]', !active);
      btn.classList.toggle('dark:text-[#9DB2BF]', !active);
      btn.classList.toggle('hover:bg-[#A9BDCB]/40', !active);
      btn.classList.toggle('dark:hover:bg-[#526D82]', !active);
    });

    document.querySelectorAll('.mobile-nav-btn').forEach((btn) => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle('text-[#708DA9]', active);
      btn.classList.toggle('dark:text-[#9DB2BF]', active);
      btn.classList.toggle('text-[#7A95A5]', !active);
      btn.classList.toggle('dark:text-[#5B7B8E]', !active);
    });

    if (tabName === 'history') renderHistory();
    if (tabName === 'analytics') renderAnalytics();
    if (tabName === 'settings') renderSettings();
    if (tabName === 'chat') renderChat();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ---------- Render: Summary ----------
  function renderSummary() {
    const periodTxs = getPeriodTransactions();
    const allIncome = state.transactions
      .filter((t) => t.type === 'income')
      .reduce((acc, t) => acc + t.amount, 0);
    const allExpense = state.transactions
      .filter((t) => t.type === 'expense')
      .reduce((acc, t) => acc + t.amount, 0);
    const totalBalance = allIncome - allExpense;

    const periodIncome = periodTxs
      .filter((t) => t.type === 'income')
      .reduce((acc, t) => acc + t.amount, 0);
    const periodExpense = periodTxs
      .filter((t) => t.type === 'expense')
      .reduce((acc, t) => acc + t.amount, 0);

    const hidden = state.prefs.hideBalance;
    $('total-balance-display').textContent = hidden ? 'Rp ••••••' : formatRupiah(totalBalance);
    $('summary-income-display').textContent = hidden ? 'Rp ••••••' : formatRupiah(periodIncome);
    $('summary-expense-display').textContent = hidden ? 'Rp ••••••' : formatRupiah(periodExpense);

    $('eye-open-icon').classList.toggle('hidden', hidden);
    $('eye-closed-icon').classList.toggle('hidden', !hidden);

    const periodLabel = state.prefs.period === 'all'
      ? 'Semua Waktu'
      : state.prefs.period === 'current-month'
        ? formatMonthLabel(getCurrentMonthKey())
        : formatMonthLabel(state.prefs.period);
    $('period-pill-label').textContent = periodLabel;
    $('header-subtitle').textContent = `Keuangan Pribadi • ${periodLabel}`;

    const badge = $('cashflow-status-badge');
    const net = periodIncome - periodExpense;
    if (periodIncome === 0 && periodExpense === 0) {
      badge.textContent = 'Siap Catat';
      badge.className = 'px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#F4EFE6]/15 text-[#F4EFE6] border border-[#F4EFE6]/25';
    } else if (net >= 0) {
      badge.textContent = `Surplus +${formatCompactRupiah(net)}`;
      badge.className = 'px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#9DB2BF]/25 text-[#F4EFE6] border border-[#9DB2BF]/40';
    } else {
      badge.textContent = `Defisit -${formatCompactRupiah(Math.abs(net))}`;
      badge.className = 'px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#D97757]/30 text-[#F4EFE6] border border-[#D97757]/45';
    }
  }

  // ---------- Render: Home Charts ----------
  function getExpenseBreakdown(transactions) {
    const map = new Map();
    let total = 0;

    transactions
      .filter((t) => t.type === 'expense')
      .forEach((t) => {
        total += t.amount;
        const prev = map.get(t.categoryId) || { amount: 0, count: 0 };
        map.set(t.categoryId, { amount: prev.amount + t.amount, count: prev.count + 1 });
      });

    const items = Array.from(map.entries())
      .map(([catId, data]) => {
        const cat = getCategoryById(catId);
        return {
          categoryId: catId,
          name: cat.name,
          icon: cat.icon,
          color: cat.color,
          amount: data.amount,
          count: data.count,
          pct: total > 0 ? (data.amount / total) * 100 : 0,
        };
      })
      .sort((a, b) => b.amount - a.amount);

    return { items, total };
  }

  function renderHomeCharts() {
    const periodTxs = getPeriodTransactions();
    const { items, total } = getExpenseBreakdown(periodTxs);

    const isDonut = state.homeChartMode === 'donut';
    $('chart-mode-donut').className = isDonut
      ? 'px-2.5 py-1 rounded-lg bg-[#E4DEC8] dark:bg-[#708DA9] text-[#1E293B] dark:text-white shadow-sm transition'
      : 'px-2.5 py-1 rounded-lg text-[#526D82] dark:text-[#9DB2BF] transition';
    $('chart-mode-trend').className = !isDonut
      ? 'px-2.5 py-1 rounded-lg bg-[#E4DEC8] dark:bg-[#708DA9] text-[#1E293B] dark:text-white shadow-sm transition'
      : 'px-2.5 py-1 rounded-lg text-[#526D82] dark:text-[#9DB2BF] transition';

    $('home-chart-subtitle').textContent = isDonut
      ? 'Distribusi pengeluaran berdasarkan kategori'
      : 'Arus kas masuk & keluar 7 hari terakhir';

    if (isDonut) {
      $('home-trend-container').classList.add('hidden');
      if (items.length === 0) {
        $('home-donut-container').classList.add('hidden');
        $('home-chart-empty').classList.remove('hidden');
        return;
      }
      $('home-donut-container').classList.remove('hidden');
      $('home-chart-empty').classList.add('hidden');
      renderExpenseDonut(items, total);
    } else {
      $('home-donut-container').classList.add('hidden');
      $('home-chart-empty').classList.add('hidden');
      $('home-trend-container').classList.remove('hidden');
      render7DayTrend();
    }
  }

  function renderExpenseDonut(items, total) {
    const svg = $('expense-donut-svg');
    const legend = $('expense-legend-list');
    const radius = 64;
    const circumference = 2 * Math.PI * radius;
    const gap = items.length > 1 ? 3 : 0;

    let cumulativeLength = 0;
    const trackColor = state.prefs.theme === 'dark' ? '#526D82' : '#E3DFD0';

    let circlesHtml = `<circle cx="90" cy="90" r="${radius}" fill="none" stroke="${trackColor}" stroke-width="22" />`;

    items.forEach((item) => {
      const rawLength = (item.amount / total) * circumference;
      const sliceLength = Math.max(rawLength - gap, 1.5);
      const isSelected = state.selectedDonutCatId === item.categoryId;
      const isDimmed = state.selectedDonutCatId && !isSelected;

      circlesHtml += `
        <circle
          cx="90" cy="90" r="${radius}"
          fill="none"
          stroke="${escapeHtml(item.color)}"
          stroke-width="${isSelected ? 26 : 22}"
          stroke-dasharray="${sliceLength} ${circumference - sliceLength}"
          stroke-dashoffset="${-cumulativeLength}"
          stroke-linecap="butt"
          opacity="${isDimmed ? 0.35 : 1}"
          class="donut-segment ${isSelected ? 'active' : ''}"
          data-cat-id="${escapeHtml(item.categoryId)}"
        />
      `;
      cumulativeLength += rawLength;
    });

    svg.innerHTML = circlesHtml;

    // Update center text
    const activeItem = items.find((i) => i.categoryId === state.selectedDonutCatId);
    if (activeItem) {
      $('donut-center-label').textContent = `${activeItem.icon} ${activeItem.name}`;
      $('donut-center-value').textContent = formatRupiah(activeItem.amount);
      $('donut-center-pct').textContent = `${activeItem.pct.toFixed(1)}%`;
      $('donut-center-pct').classList.remove('hidden');
    } else {
      $('donut-center-label').textContent = 'Total Keluar';
      $('donut-center-value').textContent = formatRupiah(total);
      $('donut-center-pct').classList.add('hidden');
    }

    // Legend (Top 5 + Lainnya grouped if >5)
    const topItems = items.slice(0, 5);
    legend.innerHTML = topItems
      .map((item) => {
        const isSelected = state.selectedDonutCatId === item.categoryId;
        return `
          <button type="button" data-cat-id="${escapeHtml(item.categoryId)}" class="donut-legend-btn w-full text-left p-2 rounded-2xl transition ${isSelected ? 'bg-[#F4EFE6] dark:bg-[#526D82] ring-1 ring-[#708DA9]/50' : 'hover:bg-[#F4EFE6]/60 dark:hover:bg-[#526D82]/60'}">
            <div class="flex items-center justify-between text-xs mb-1">
              <span class="flex items-center gap-2 font-semibold truncate">
                <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${escapeHtml(item.color)}"></span>
                <span>${escapeHtml(item.icon)}</span>
                <span class="truncate">${escapeHtml(item.name)}</span>
              </span>
              <span class="font-bold tabular-nums shrink-0 ml-2">${formatRupiah(item.amount)} <span class="text-[10px] font-semibold text-[#708DA9] dark:text-[#9DB2BF]">(${item.pct.toFixed(0)}%)</span></span>
            </div>
            <div class="w-full h-1.5 rounded-full bg-[#F4EFE6] dark:bg-[#526D82] overflow-hidden">
              <div class="h-full rounded-full transition-all duration-300" style="width:${Math.max(item.pct, 3)}%; background:${escapeHtml(item.color)}"></div>
            </div>
          </button>
        `;
      })
      .join('');

    if (items.length > 5) {
      legend.innerHTML += `<p class="text-[11px] text-[#526D82] dark:text-[#9DB2BF] px-2">+${items.length - 5} kategori lainnya di tab Analitik</p>`;
    }

    // Attach click interactions
    svg.querySelectorAll('.donut-segment').forEach((el) => {
      el.addEventListener('click', () => toggleDonutSelection(el.dataset.catId));
    });
    legend.querySelectorAll('.donut-legend-btn').forEach((el) => {
      el.addEventListener('click', () => toggleDonutSelection(el.dataset.catId));
    });
  }

  function toggleDonutSelection(catId) {
    state.selectedDonutCatId = state.selectedDonutCatId === catId ? null : catId;
    renderHomeCharts();
  }

  function render7DayTrend() {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = getLocalDateString(d);
      days.push({
        key,
        label: DAYS_SHORT_ID[d.getDay()],
        income: 0,
        expense: 0,
      });
    }

    const dayMap = new Map(days.map((d) => [d.key, d]));
    state.transactions.forEach((tx) => {
      const entry = dayMap.get(tx.date);
      if (!entry) return;
      if (tx.type === 'income') entry.income += tx.amount;
      else entry.expense += tx.amount;
    });

    renderGroupedBarChart($('trend-7day-chart'), days);
  }

  function renderGroupedBarChart(container, series) {
    const maxVal = Math.max(
      10000,
      ...series.map((s) => Math.max(s.income, s.expense))
    );
    const width = 560;
    const height = 190;
    const padLeft = 48;
    const padRight = 12;
    const padTop = 16;
    const padBottom = 28;
    const chartW = width - padLeft - padRight;
    const chartH = height - padTop - padBottom;
    const slotW = chartW / series.length;
    const barW = Math.min(18, Math.max(8, slotW * 0.24));
    const isAnalyticsChart = container.id === 'analytics-monthly-chart';
    const gridColor = state.prefs.theme === 'dark'
      ? '#526D82'
      : (isAnalyticsChart ? 'rgba(245,239,230,.42)' : '#A9BDCB');
    const textColor = state.prefs.theme === 'dark'
      ? '#9DB2BF'
      : (isAnalyticsChart ? '#F5EFE6' : '#526D82');

    let svg = `<svg viewBox="0 0 ${width} ${height}" class="w-full h-44 sm:h-48 overflow-visible">`;

    // Horizontal gridlines (0%, 50%, 100%)
    [0, 0.5, 1].forEach((ratio) => {
      const y = padTop + chartH * (1 - ratio);
      const val = Math.round(maxVal * ratio);
      svg += `
        <line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}" stroke="${gridColor}" stroke-dasharray="${ratio === 0 ? '' : '3 3'}" stroke-width="1" />
        <text x="${padLeft - 6}" y="${y + 4}" text-anchor="end" font-size="10" fill="${textColor}" font-weight="600">${formatCompactRupiah(val)}</text>
      `;
    });

    series.forEach((item, idx) => {
      const cx = padLeft + slotW * idx + slotW / 2;
      const incH = (item.income / maxVal) * chartH;
      const expH = (item.expense / maxVal) * chartH;
      const incY = padTop + chartH - incH;
      const expY = padTop + chartH - expH;

      svg += `
        <g>
          <rect x="${cx - barW - 2}" y="${incY}" width="${barW}" height="${Math.max(incH, item.income > 0 ? 3 : 0)}" rx="4" fill="#708DA9">
            <title>${escapeHtml(item.label)} - Masuk: ${formatRupiah(item.income)}</title>
          </rect>
          <rect x="${cx + 2}" y="${expY}" width="${barW}" height="${Math.max(expH, item.expense > 0 ? 3 : 0)}" rx="4" fill="#D97757">
            <title>${escapeHtml(item.label)} - Keluar: ${formatRupiah(item.expense)}</title>
          </rect>
          <text x="${cx}" y="${height - 8}" text-anchor="middle" font-size="11" fill="${textColor}" font-weight="600">${escapeHtml(item.label)}</text>
        </g>
      `;
    });

    svg += `</svg>`;
    container.innerHTML = svg;
  }

  // ---------- Render: Transaction Row & Lists ----------
  function createTransactionRowHtml(tx) {
    const cat = getCategoryById(tx.categoryId);
    const isIncome = tx.type === 'income';
    const sign = isIncome ? '+' : '-';
    const amountClass = isIncome
      ? 'text-[#2E8B7E] dark:text-[#66C7B8]'
      : 'text-[#C95F50] dark:text-[#EE8575]';

    return `
      <div data-tx-id="${escapeHtml(tx.id)}" class="tx-row flex items-center justify-between gap-3 py-3 px-2 -mx-2 rounded-2xl hover:bg-[#F4EFE6]/65 dark:hover:bg-[#526D82]/70 cursor-pointer transition">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-11 h-11 rounded-2xl flex items-center justify-center text-lg shrink-0" style="background:${escapeHtml(cat.color)}20; border: 1px solid ${escapeHtml(cat.color)}35;">
            ${escapeHtml(cat.icon)}
          </div>
          <div class="min-w-0">
            <p class="text-sm font-bold truncate">${escapeHtml(cat.name)}</p>
            <p class="text-xs text-[#526D82] dark:text-[#9DB2BF]/80 truncate">
              ${tx.note ? escapeHtml(tx.note) : formatDateHeader(tx.date)}
              ${tx.note ? `<span class="text-[#7A95A5] dark:text-[#9DB2BF]/60"> • ${escapeHtml(formatDateHeader(tx.date))}</span>` : ''}
            </p>
          </div>
        </div>
        <div class="text-right shrink-0">
          <p class="text-sm font-extrabold tabular-nums ${amountClass}">${sign}${formatRupiah(tx.amount)}</p>
        </div>
      </div>
    `;
  }

  function attachRowEditListeners(container) {
    container.querySelectorAll('.tx-row').forEach((el) => {
      el.addEventListener('click', () => {
        const tx = state.transactions.find((t) => t.id === el.dataset.txId);
        if (tx) openTransactionModal(tx);
      });
    });
  }

  function renderRecentTransactions() {
    const container = $('recent-transactions-list');
    const recent = getSortedTransactions(getPeriodTransactions()).slice(0, 5);

    if (recent.length === 0) {
      container.innerHTML = `
        <div class="py-8 text-center">
          <p class="text-sm font-semibold text-[#526D82] dark:text-[#9DB2BF]">Belum ada transaksi pada periode ini</p>
          <p class="text-xs text-[#7A95A5] dark:text-[#9DB2BF]/70 mt-1">Tekan tombol <strong>+</strong> untuk mencatat pemasukan atau pengeluaran.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = recent.map(createTransactionRowHtml).join('');
    attachRowEditListeners(container);
  }

  // ---------- Render: History View ----------
  function populateHistoryCategoryFilter() {
    const select = $('history-category-filter');
    const currentVal = state.historyFilter.categoryId;
    let html = '<option value="all">Semua Kategori</option>';
    state.categories.forEach((c) => {
      html += `<option value="${escapeHtml(c.id)}">${escapeHtml(c.icon)} ${escapeHtml(c.name)}</option>`;
    });
    select.innerHTML = html;
    select.value = state.categories.some((c) => c.id === currentVal) ? currentVal : 'all';
  }

  function renderHistory() {
    populateHistoryCategoryFilter();
    const { search, type, categoryId, month } = state.historyFilter;
    const query = search.trim().toLowerCase();

    document.querySelectorAll('.history-type-btn').forEach((btn) => {
      const active = btn.dataset.historyType === type;
      btn.className = active
        ? 'history-type-btn px-3 py-1.5 rounded-lg bg-[#E4DEC8] dark:bg-[#708DA9] text-[#1E293B] dark:text-white shadow-sm'
        : 'history-type-btn px-3 py-1.5 rounded-lg text-[#526D82] dark:text-[#9DB2BF]';
    });

    const hasFilter = Boolean(query || type !== 'all' || categoryId !== 'all' || month);
    $('history-reset-filter').classList.toggle('hidden', !hasFilter);

    const filtered = getSortedTransactions(state.transactions).filter((tx) => {
      if (type !== 'all' && tx.type !== type) return false;
      if (categoryId !== 'all' && tx.categoryId !== categoryId) return false;
      if (month && !tx.date.startsWith(month)) return false;
      if (query) {
        const cat = getCategoryById(tx.categoryId);
        const hay = `${cat.name} ${tx.note || ''} ${tx.amount}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    const fIncome = filtered.filter((t) => t.type === 'income').reduce((a, b) => a + b.amount, 0);
    const fExpense = filtered.filter((t) => t.type === 'expense').reduce((a, b) => a + b.amount, 0);
    const fNet = fIncome - fExpense;

    $('history-count-badge').textContent = `${filtered.length} transaksi`;
    $('filtered-income').textContent = formatRupiah(fIncome);
    $('filtered-expense').textContent = formatRupiah(fExpense);
    $('filtered-net').textContent = formatRupiah(fNet);
    $('filtered-net').className = `text-xs sm:text-sm font-bold tabular-nums mt-0.5 ${fNet >= 0 ? 'text-[#2E8B7E] dark:text-[#66C7B8]' : 'text-[#C95F50] dark:text-[#EE8575]'}`;

    const container = $('history-grouped-list');
    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="rounded-3xl bg-[#E4DEC8] dark:bg-[#27374D] border border-[#A9BDCB]/80 dark:border-[#526D82] p-10 text-center">
          <div class="text-3xl mb-2">🔍</div>
          <p class="text-sm font-bold">Tidak ada transaksi ditemukan</p>
          <p class="text-xs text-[#526D82] dark:text-[#9DB2BF]/80 mt-1">Coba ubah kata kunci pencarian atau filter periode.</p>
        </div>
      `;
      return;
    }

    // Group by date
    const groups = new Map();
    filtered.forEach((tx) => {
      if (!groups.has(tx.date)) groups.set(tx.date, []);
      groups.get(tx.date).push(tx);
    });

    let html = '';
    groups.forEach((txList, dateStr) => {
      const dayNet = txList.reduce((acc, t) => acc + (t.type === 'income' ? t.amount : -t.amount), 0);
      html += `
        <div class="rounded-3xl bg-[#E4DEC8] dark:bg-[#27374D] border border-[#A9BDCB]/80 dark:border-[#526D82] p-4 shadow-sm">
          <div class="flex items-center justify-between pb-2.5 mb-1 border-b border-[#A9BDCB]/50 dark:border-[#526D82]">
            <span class="text-xs font-bold text-[#27374D] dark:text-[#F4EFE6]">${escapeHtml(formatDateHeader(dateStr))}</span>
            <span class="text-xs font-bold tabular-nums ${dayNet >= 0 ? 'text-[#2E8B7E] dark:text-[#66C7B8]' : 'text-[#C95F50] dark:text-[#EE8575]'}">
              ${dayNet >= 0 ? '+' : ''}${formatRupiah(dayNet)}
            </span>
          </div>
          <div class="divide-y divide-[#A9BDCB]/45 dark:divide-[#526D82]">
            ${txList.map(createTransactionRowHtml).join('')}
          </div>
        </div>
      `;
    });

    container.innerHTML = html;
    attachRowEditListeners(container);
  }

  // ---------- Render: Analytics View ----------
  function renderAnalytics() {
    const periodTxs = getPeriodTransactions();
    const income = periodTxs.filter((t) => t.type === 'income').reduce((a, b) => a + b.amount, 0);
    const expense = periodTxs.filter((t) => t.type === 'expense').reduce((a, b) => a + b.amount, 0);

    // Distinct active days or days in month
    const uniqueDays = new Set(periodTxs.filter((t) => t.type === 'expense').map((t) => t.date)).size;
    const dailyAvg = uniqueDays > 0 ? Math.round(expense / uniqueDays) : 0;
    $('analytics-daily-avg').textContent = formatRupiah(dailyAvg);
    $('analytics-daily-note').textContent = uniqueDays > 0
      ? `Rata-rata di ${uniqueDays} hari aktif keluar`
      : 'Belum ada pengeluaran';

    const savingRate = income > 0 ? Math.round(((income - expense) / income) * 100) : 0;
    const rateEl = $('analytics-saving-rate');
    rateEl.textContent = `${savingRate}%`;
    rateEl.className = `text-lg font-extrabold tabular-nums mt-1 ${savingRate >= 0 ? 'text-[#2E8B7E] dark:text-[#66C7B8]' : 'text-[#C95F50] dark:text-[#EE8575]'}`;

    const { items, total } = getExpenseBreakdown(periodTxs);
    $('analytics-top-category').textContent = items.length > 0
      ? `Terbesar: ${items[0].icon} ${items[0].name}`
      : 'Kategori terbesar: -';

    // 6-Month Cashflow Chart
    const monthsSeries = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      monthsSeries.push({
        key,
        label: MONTHS_SHORT_ID[d.getMonth()],
        income: 0,
        expense: 0,
      });
    }
    const monthMap = new Map(monthsSeries.map((m) => [m.key, m]));
    state.transactions.forEach((tx) => {
      const entry = monthMap.get(tx.date.slice(0, 7));
      if (!entry) return;
      if (tx.type === 'income') entry.income += tx.amount;
      else entry.expense += tx.amount;
    });
    renderGroupedBarChart($('analytics-monthly-chart'), monthsSeries);

    // Full Category Breakdown
    const breakdownContainer = $('analytics-category-breakdown');
    if (items.length === 0) {
      breakdownContainer.innerHTML = `<p class="text-xs text-[#526D82] dark:text-[#9DB2BF] text-center py-6">Belum ada data pengeluaran untuk dianalisis pada periode ini.</p>`;
      return;
    }

    breakdownContainer.innerHTML = items
      .map((item) => `
        <div class="space-y-1.5">
          <div class="flex items-center justify-between text-xs sm:text-sm">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="w-8 h-8 rounded-xl flex items-center justify-center text-base shrink-0" style="background:${escapeHtml(item.color)}20;">${escapeHtml(item.icon)}</span>
              <div class="min-w-0">
                <p class="font-bold truncate">${escapeHtml(item.name)}</p>
                <p class="text-[11px] text-[#526D82] dark:text-[#9DB2BF]/75">${item.count} transaksi</p>
              </div>
            </div>
            <div class="text-right shrink-0">
              <p class="font-extrabold tabular-nums">${formatRupiah(item.amount)}</p>
              <p class="text-[11px] font-semibold text-[#708DA9] dark:text-[#9DB2BF]/75">${item.pct.toFixed(1)}% dari ${formatCompactRupiah(total)}</p>
            </div>
          </div>
          <div class="w-full h-2 rounded-full bg-[#F4EFE6] dark:bg-[#526D82] overflow-hidden">
            <div class="h-full rounded-full transition-all duration-300" style="width:${Math.max(item.pct, 2)}%; background:${escapeHtml(item.color)}"></div>
          </div>
        </div>
      `)
      .join('');
  }

  // ---------- Render: Settings View ----------
  function renderSettings() {
    const config = cloudConfig();
    if ($('supabase-url-input')) $('supabase-url-input').value = config.url;
    if ($('supabase-key-input')) $('supabase-key-input').value = config.key;
    if ($('gemini-key-input')) $('gemini-key-input').value = localStorage.getItem(GEMINI_KEY) || '';
    const aiSettings = getAiSettings();
    $('ai-name-input').value = aiSettings.name;
    $('ai-memory-input').value = aiSettings.memory;
    $('ai-persona-input').value = aiSettings.persona;
    const list = $('settings-categories-list');
    list.innerHTML = state.categories
      .map((cat) => {
        const typeLabel = cat.type === 'income' ? 'Masuk' : 'Keluar';
        return `
          <div class="inline-flex items-center gap-1.5 pl-2.5 pr-2 py-1.5 rounded-xl bg-[#F4EFE6] dark:bg-[#526D82] text-xs font-semibold border border-[#A9BDCB]/80 dark:border-[#526D82]">
            <span>${escapeHtml(cat.icon)}</span>
            <span>${escapeHtml(cat.name)}</span>
            <span class="text-[10px] px-1.5 py-0.5 rounded-md ${cat.type === 'income' ? 'bg-[#2E8B7E]/15 text-[#236B61] dark:text-[#66C7B8]' : 'bg-[#D97757]/15 text-[#A84334] dark:text-[#EE8575]'}">${typeLabel}</span>
            ${!cat.isDefault ? `
              <button type="button" data-del-cat="${escapeHtml(cat.id)}" aria-label="Hapus kategori" class="ml-0.5 text-[#526D82] hover:text-[#C95F50] px-1">×</button>
            ` : ''}
          </div>
        `;
      })
      .join('');

    list.querySelectorAll('[data-del-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const catId = btn.dataset.delCat;
        state.categories = state.categories.filter((c) => c.id !== catId);
        saveCategories();
        renderSettings();
        showToast('Kategori dihapus');
      });
    });

    updatePwaStatusUI();
  }

  function getAiSettings() {
    try { return { ...DEFAULT_AI_SETTINGS, ...JSON.parse(localStorage.getItem(AI_SETTINGS_KEY) || '{}') }; }
    catch { return { ...DEFAULT_AI_SETTINGS }; }
  }

  function saveAiSettings() {
    const settings = {
      name: $('ai-name-input').value.trim() || DEFAULT_AI_SETTINGS.name,
      memory: $('ai-memory-input').value.trim() || DEFAULT_AI_SETTINGS.memory,
      persona: $('ai-persona-input').value.trim() || DEFAULT_AI_SETTINGS.persona,
    };
    localStorage.setItem(AI_SETTINGS_KEY, JSON.stringify(settings));
    renderChat();
  }

  function getFinancialContext() {
    const month = getCurrentMonthKey();
    const monthTransactions = state.transactions.filter((tx) => tx.date && tx.date.startsWith(month));
    const income = monthTransactions.filter((tx) => tx.type === 'income').reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
    const expense = monthTransactions.filter((tx) => tx.type === 'expense').reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
    const allIncome = state.transactions.filter((tx) => tx.type === 'income').reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
    const allExpense = state.transactions.filter((tx) => tx.type === 'expense').reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
    const categoryTotals = new Map();
    monthTransactions.filter((tx) => tx.type === 'expense').forEach((tx) => {
      const category = getCategoryById(tx.categoryId);
      const label = category?.name || 'Kategori lain';
      categoryTotals.set(label, (categoryTotals.get(label) || 0) + Number(tx.amount || 0));
    });
    const latest = getSortedTransactions(state.transactions).slice(0, 10).map((tx) => {
      const category = getCategoryById(tx.categoryId);
      return { tanggal: tx.date || '', tipe: tx.type === 'income' ? 'pemasukan' : 'pengeluaran', kategori: category?.name || 'Kategori lain', nominal: Number(tx.amount || 0), catatan: tx.note || '' };
    });
    return [
      `Bulan berjalan: ${month}`,
      `Total saldo saat ini (akumulasi seluruh pemasukan dikurangi pengeluaran): ${formatRupiah(allIncome - allExpense)}.`,
      `Total pemasukan bulan ini: ${formatRupiah(income)}.`,
      `Total pengeluaran bulan ini: ${formatRupiah(expense)}.`,
      `Total pengeluaran bulan ini per kategori: ${JSON.stringify(Object.fromEntries(categoryTotals))}.`,
      `10 transaksi terbaru (rupiah): ${JSON.stringify(latest)}.`,
    ].join('\n');
  }

  function persistChat() {
    localStorage.setItem(AI_CHAT_KEY, JSON.stringify(chatHistory.slice(-30)));
  }

  function renderChat() {
    const settings = getAiSettings();
    $('chat-title').textContent = `Tanya ${settings.name}`;
    const container = $('chat-messages');
    if (!container) return;
    container.innerHTML = '';
    if (!chatHistory.length) {
      const welcome = document.createElement('p');
      welcome.className = 'chat-welcome text-center text-xs text-[#526D82] dark:text-[#9DB2BF]';
      welcome.textContent = `Halo, aku ${settings.name}. Tanya soal kondisi keuanganmu, dan aku akan melihat data transaksi terbaru.`;
      container.appendChild(welcome);
    }
    chatHistory.forEach((message) => {
      const row = document.createElement('div');
      row.className = `chat-row flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`;
      const bubble = document.createElement('div');
      bubble.className = `chat-bubble max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-wrap break-words ${message.role === 'user' ? 'chat-user' : 'chat-ai'}`;
      bubble.textContent = message.text;
      row.appendChild(bubble);
      container.appendChild(row);
    });
    container.scrollTop = container.scrollHeight;
  }

  async function handleChatSubmit(event) {
    event.preventDefault();
    const input = $('chat-input');
    const text = input.value.trim();
    if (!text) return;
    const apiKey = localStorage.getItem(GEMINI_KEY) || '';
    if (!apiKey) { chatHistory.push({ role: 'model', text: 'Isi Gemini API Key di Pengaturan dulu ya, setelah itu kita bisa ngobrol.' }); persistChat(); renderChat(); switchTab('settings'); return; }
    chatHistory.push({ role: 'user', text });
    input.value = '';
    persistChat(); renderChat();
    const button = $('chat-send-btn');
    button.disabled = true; button.textContent = 'Mengetik...';
    const loading = document.createElement('div');
    loading.id = 'chat-loading'; loading.className = 'chat-row flex justify-start';
    loading.innerHTML = '<div class="chat-bubble chat-ai rounded-2xl px-3.5 py-2.5 text-sm"><span class="typing-dots">AI sedang mengetik</span></div>';
    $('chat-messages').appendChild(loading);
    $('chat-messages').scrollTop = $('chat-messages').scrollHeight;
    const settings = getAiSettings();
    const systemInstruction = `Nama AI: ${settings.name}\nPersona / karakter: ${settings.persona}\nProfil & memori pengguna: ${settings.memory}\n\nKonteks keuangan aktual dari aplikasi (gunakan angka ini sebagai sumber utama; jangan mengarang data):\n${getFinancialContext()}\n\nJawab dalam bahasa Indonesia, kontekstual, jelas, jujur, dan sesuai persona. Untuk pertanyaan boleh/tidak membeli sesuatu, nilai saldo dan arus kas bulan ini serta riwayat relevan. Jika data tidak cukup, katakan apa yang belum diketahui. Ini adalah panduan edukasi keuangan, bukan jaminan hasil.`;
    try {
      const contents = chatHistory.slice(-20).map((item) => ({ role: item.role, parts: [{ text: item.text }] }));
      const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=' + encodeURIComponent(apiKey), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: systemInstruction }] }, contents, generationConfig: { temperature: 0.7, maxOutputTokens: 800 } }),
      });
      if (!response.ok) { const detail = await response.json().catch(() => ({})); throw new Error(detail.error?.message || 'Permintaan Gemini gagal. Cek API key atau koneksi.'); }
      const result = await response.json();
      const answer = result.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('').trim();
      if (!answer) throw new Error('AI belum memberi jawaban. Coba kirim lagi.');
      chatHistory.push({ role: 'model', text: answer });
    } catch (error) {
      chatHistory.push({ role: 'model', text: `Maaf, chat belum berhasil: ${error.message || 'coba lagi sebentar.'}` });
    } finally {
      persistChat(); renderChat(); button.disabled = false; button.textContent = 'Kirim'; input.focus();
    }
  }

  function renderAll() {
    populatePeriodSelector();
    renderSummary();
    renderHomeCharts();
    renderRecentTransactions();
    if (state.activeTab === 'history') renderHistory();
    if (state.activeTab === 'analytics') renderAnalytics();
    if (state.activeTab === 'settings') renderSettings();
  }

  // ---------- Transaction Modal ----------
  function openTransactionModal(tx = null, presetType = 'expense') {
    const modal = $('transaction-modal');
    const isEdit = Boolean(tx);

    $('tx-modal-title').textContent = isEdit ? 'Edit Transaksi' : 'Catat Transaksi';
    $('tx-submit-btn').textContent = isEdit ? 'Perbarui Transaksi' : 'Simpan Transaksi';
    $('tx-delete-btn').classList.toggle('hidden', !isEdit);

    $('tx-id-input').value = isEdit ? tx.id : '';
    state.txForm.type = isEdit ? tx.type : presetType;
    state.txForm.categoryId = isEdit ? tx.categoryId : getFirstCategoryForType(state.txForm.type);

    $('tx-amount-input').value = isEdit ? formatThousandInput(tx.amount) : '';
    $('tx-date-input').value = isEdit ? tx.date : getLocalDateString();
    $('tx-note-input').value = isEdit ? (tx.note || '') : '';

    syncTxTypeUI();
    renderTxCategoryPicker();

    modal.classList.remove('modal-hidden');
    if (!isEdit) {
      setTimeout(() => $('tx-amount-input').focus(), 200);
    }
  }

  function closeTransactionModal() {
    $('transaction-modal').classList.add('modal-hidden');
  }

  function getFirstCategoryForType(type) {
    const found = state.categories.find((c) => c.type === type);
    return found ? found.id : '';
  }

  function syncTxTypeUI() {
    const isExpense = state.txForm.type === 'expense';
    $('tx-type-expense').className = isExpense
      ? 'py-2.5 rounded-xl bg-[#C95F50] text-white shadow-sm transition'
      : 'py-2.5 rounded-xl text-[#526D82] dark:text-[#9DB2BF] transition';
    $('tx-type-income').className = !isExpense
      ? 'py-2.5 rounded-xl bg-[#708DA9] text-white shadow-sm transition'
      : 'py-2.5 rounded-xl text-[#526D82] dark:text-[#9DB2BF] transition';
  }

  function renderTxCategoryPicker() {
    const grid = $('tx-category-grid');
    const filteredCats = state.categories.filter((c) => c.type === state.txForm.type);
    if (!filteredCats.some((c) => c.id === state.txForm.categoryId)) {
      state.txForm.categoryId = filteredCats[0] ? filteredCats[0].id : '';
    }

    grid.innerHTML = filteredCats
      .map((cat) => {
        const selected = cat.id === state.txForm.categoryId;
        return `
          <button type="button" data-pick-cat="${escapeHtml(cat.id)}" class="flex flex-col items-center justify-center gap-1 p-2.5 rounded-2xl border text-center transition active:scale-95 ${
            selected
              ? 'border-[#708DA9] bg-[#9DB2BF]/25 dark:bg-[#708DA9]/25 text-[#27374D] dark:text-[#F4EFE6] shadow-sm'
              : 'border-[#A9BDCB]/70 dark:border-[#526D82] bg-[#F4EFE6]/65 dark:bg-[#526D82]/70 hover:bg-[#A9BDCB]/35 dark:hover:bg-[#526D82]'
          }">
            <span class="text-xl leading-none">${escapeHtml(cat.icon)}</span>
            <span class="text-[11px] font-semibold truncate w-full">${escapeHtml(cat.name)}</span>
          </button>
        `;
      })
      .join('');

    grid.querySelectorAll('[data-pick-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.txForm.categoryId = btn.dataset.pickCat;
        renderTxCategoryPicker();
      });
    });
  }

  function handleTransactionSubmit(e) {
    e.preventDefault();
    const id = $('tx-id-input').value.trim();
    const amount = parseAmountDigits($('tx-amount-input').value);
    const date = $('tx-date-input').value;
    const note = $('tx-note-input').value.trim();

    if (amount <= 0) {
      showToast('Masukkan nominal lebih dari Rp 0', 'error');
      $('tx-amount-input').focus();
      return;
    }

    if (!state.txForm.categoryId) {
      showToast('Pilih kategori terlebih dahulu', 'error');
      return;
    }

    const saveTransaction = () => {
      if (id) {
        const idx = state.transactions.findIndex((t) => t.id === id);
        if (idx !== -1) {
          state.transactions[idx] = { ...state.transactions[idx], type: state.txForm.type, amount, categoryId: state.txForm.categoryId, date, note };
        }
        const updated = state.transactions.find((t) => t.id === id); if (updated) syncUpsert(updated);
        showToast('Transaksi diperbarui');
      } else {
        const created = { id: generateId('tx'), type: state.txForm.type, amount, categoryId: state.txForm.categoryId, date, note, createdAt: Date.now() };
        state.transactions.push(created);
        syncUpsert(created);
        showToast('Transaksi berhasil dicatat');
      }
      saveTransactions();
      closeTransactionModal();
      state.selectedDonutCatId = null;
      renderAll();
    };

    const pending = { type: state.txForm.type, amount, categoryId: state.txForm.categoryId };
    if (shouldWarnExpense(pending)) {
      openExpenseWarning(pending, saveTransaction);
      return;
    }
    saveTransaction();
  }

  function shouldWarnExpense(transaction) {
    return transaction.type === 'expense' && Number(transaction.amount) >= 150000;
  }

  function openExpenseWarning(transaction, onConfirm, onCancel = () => {}) {
    const category = getCategoryById(transaction.categoryId)?.name || 'Lainnya';
    openDialog({
      title: 'Jangan boros!!',
      message: `<strong>Pengeluaran ${escapeHtml(category.toLocaleLowerCase('id'))} sebesar ${escapeHtml(formatRupiah(transaction.amount))} sudah terdeteksi.</strong><br>Yakin nggak impulsif?`,
      confirmText: 'Tetap Catat',
      confirmClass: 'bg-[#C95F50] hover:bg-[#A84334]',
      onConfirm,
      onCancel,
    });
  }

  function handleDeleteCurrentTx() {
    const id = $('tx-id-input').value.trim();
    if (!id) return;
    const target = state.transactions.find((t) => t.id === id);
    if (!target) return;

    state.lastDeletedTx = target;
    state.transactions = state.transactions.filter((t) => t.id !== id);
    syncDelete(id);
    saveTransactions();
    closeTransactionModal();
    renderAll();

    showToast('Transaksi dihapus', 'default', {
      label: 'Urungkan',
      onClick: () => {
        if (!state.lastDeletedTx) return;
        state.transactions.push(state.lastDeletedTx);
        syncUpsert(state.lastDeletedTx);
        state.lastDeletedTx = null;
        saveTransactions();
        renderAll();
        showToast('Transaksi dikembalikan');
      },
    });
  }

  // ---------- Custom Category Modal ----------
  function openCategoryModal(presetType = 'expense') {
    $('cat-type-input').value = presetType;
    $('cat-name-input').value = '';
    $('cat-icon-input').value = '🏷️';
    state.selectedCatColor = CATEGORY_COLORS[0];
    renderCategoryColorPicker();
    $('category-modal').classList.remove('modal-hidden');
  }

  function closeCategoryModal() {
    $('category-modal').classList.add('modal-hidden');
  }

  function renderCategoryColorPicker() {
    const picker = $('cat-color-picker');
    picker.innerHTML = CATEGORY_COLORS.map((c) => {
      const selected = state.selectedCatColor === c;
      return `
        <button type="button" data-color="${c}" class="w-7 h-7 rounded-full transition ${selected ? 'ring-2 ring-offset-2 ring-[#27374D] dark:ring-[#F4EFE6] dark:ring-offset-[#27374D] scale-110' : ''}" style="background:${c}"></button>
      `;
    }).join('');

    picker.querySelectorAll('[data-color]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedCatColor = btn.dataset.color;
        renderCategoryColorPicker();
      });
    });
  }

  function handleCategorySubmit(e) {
    e.preventDefault();
    const type = $('cat-type-input').value;
    const icon = $('cat-icon-input').value.trim() || '🏷️';
    const name = $('cat-name-input').value.trim();
    if (!name) return;

    const newCat = {
      id: generateId('cat'),
      name,
      icon,
      color: state.selectedCatColor,
      type,
      isDefault: false,
    };

    state.categories.push(newCat);
    saveCategories();
    closeCategoryModal();

    if (!$('transaction-modal').classList.contains('modal-hidden')) {
      state.txForm.type = type;
      state.txForm.categoryId = newCat.id;
      syncTxTypeUI();
      renderTxCategoryPicker();
    }
    if (state.activeTab === 'settings') renderSettings();
    showToast(`Kategori "${name}" ditambahkan`);
  }

  // ---------- Dialog & Toast ----------
  function openDialog({ title, message, confirmText = 'Ya, Lanjutkan', confirmClass = 'bg-[#708DA9] hover:bg-[#5A7691]', showCancel = true, onConfirm = null, onCancel = null }) {
    $('dialog-title').textContent = title;
    $('dialog-message').innerHTML = message;
    const confirmBtn = $('dialog-confirm-btn');
    confirmBtn.textContent = confirmText;
    confirmBtn.className = `px-4 py-2 rounded-xl text-white text-xs font-bold transition ${confirmClass}`;
    $('dialog-cancel-btn').classList.toggle('hidden', !showCancel);
    state.dialogConfirmCb = onConfirm;
    state.dialogCancelCb = onCancel;
    $('dialog-modal').classList.remove('modal-hidden');
  }

  function closeDialog() {
    $('dialog-modal').classList.add('modal-hidden');
    state.dialogConfirmCb = null;
    state.dialogCancelCb = null;
  }

  function cancelDialog() {
    const onCancel = state.dialogCancelCb;
    closeDialog();
    if (typeof onCancel === 'function') onCancel();
  }

  let toastTimer = null;
  function showToast(message, variant = 'default', action = null) {
    const container = $('toast-container');
    const bgClass = variant === 'error'
      ? 'bg-[#C95F50] text-white'
      : 'bg-[#27374D] dark:bg-[#F4EFE6] text-[#F4EFE6] dark:text-[#1E293B]';

    container.innerHTML = `
      <div class="toast-enter pointer-events-auto flex items-center gap-3 px-4 py-2.5 rounded-2xl shadow-xl text-xs font-bold ${bgClass}">
        <span>${escapeHtml(message)}</span>
        ${action ? `<button id="toast-action-btn" type="button" class="underline text-[#9DB2BF] dark:text-[#708DA9] font-extrabold">${escapeHtml(action.label)}</button>` : ''}
      </div>
    `;

    if (action) {
      $('toast-action-btn').addEventListener('click', () => {
        action.onClick();
        container.innerHTML = '';
      });
    }

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      container.innerHTML = '';
    }, 3600);
  }

  // ---------- Demo Data, Export & Import ----------
  function loadDemoData() {
    const today = new Date();
    const dayAgo = (n) => {
      const d = new Date(today);
      d.setDate(d.getDate() - n);
      return getLocalDateString(d);
    };

    const samples = [
      { type: 'income', amount: 7500000, categoryId: 'salary', date: dayAgo(12), note: 'Gaji bulanan' },
      { type: 'income', amount: 1250000, categoryId: 'freelance', date: dayAgo(5), note: 'Proyek desain UI' },
      { type: 'expense', amount: 850000, categoryId: 'bills', date: dayAgo(10), note: 'Listrik & Internet' },
      { type: 'expense', amount: 420000, categoryId: 'shopping', date: dayAgo(6), note: 'Belanja bulanan' },
      { type: 'expense', amount: 65000, categoryId: 'food', date: dayAgo(4), note: 'Makan siang & kopi' },
      { type: 'expense', amount: 120000, categoryId: 'transport', date: dayAgo(3), note: 'Isi bensin & tol' },
      { type: 'expense', amount: 185000, categoryId: 'entertainment', date: dayAgo(2), note: 'Nonton bioskop' },
      { type: 'expense', amount: 95000, categoryId: 'health', date: dayAgo(1), note: 'Vitamin & apotek' },
      { type: 'expense', amount: 48000, categoryId: 'food', date: dayAgo(0), note: 'Sarapan & jus' },
      { type: 'income', amount: 300000, categoryId: 'bonus', date: dayAgo(0), note: 'Cashback & bonus' },
    ];

    // Also add 1 prior month entry for 6-month chart preview
    const prevMonthDate = new Date(today.getFullYear(), today.getMonth() - 1, 15);
    samples.push(
      { type: 'income', amount: 7200000, categoryId: 'salary', date: getLocalDateString(prevMonthDate), note: 'Gaji bulan lalu' },
      { type: 'expense', amount: 3450000, categoryId: 'shopping', date: getLocalDateString(prevMonthDate), note: 'Pengeluaran bulan lalu' }
    );

    const nowTs = Date.now();
    state.transactions = samples.map((s, idx) => ({
      id: generateId('demo'),
      ...s,
      createdAt: nowTs - idx * 1000,
    }));

    saveTransactions();
    state.selectedDonutCatId = null;
    renderAll();
    showToast('Data contoh berhasil dimuat');
  }

  function exportCsv() {
    if (state.transactions.length === 0) {
      showToast('Belum ada transaksi untuk diekspor', 'error');
      return;
    }

    const header = ['Tanggal', 'Jenis', 'Kategori', 'Nominal', 'Catatan'];
    const rows = getSortedTransactions(state.transactions).map((tx) => {
      const cat = getCategoryById(tx.categoryId);
      return [
        tx.date,
        tx.type === 'income' ? 'Pemasukan' : 'Pengeluaran',
        `"${cat.name.replace(/"/g, '""')}"`,
        tx.amount,
        `"${(tx.note || '').replace(/"/g, '""')}"`,
      ].join(',');
    });

    const csvContent = '\uFEFF' + [header.join(','), ...rows].join('\n');
    downloadFile(csvContent, `sakuku-transaksi-${getLocalDateString()}.csv`, 'text/csv;charset=utf-8;');
    showToast('File CSV berhasil diunduh');
  }

  function exportJson() {
    const payload = {
      app: 'SakuKu',
      version: 1,
      exportedAt: new Date().toISOString(),
      categories: state.categories,
      transactions: state.transactions,
    };
    downloadFile(JSON.stringify(payload, null, 2), `sakuku-backup-${getLocalDateString()}.json`, 'application/json');
    showToast('Backup JSON berhasil diunduh');
  }

  function downloadFile(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function handleImportJson(e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (!data || !Array.isArray(data.transactions)) {
          throw new Error('Format JSON tidak valid');
        }
        const validTx = data.transactions.filter(
          (t) => t && (t.type === 'income' || t.type === 'expense') && Number(t.amount) > 0 && t.date
        );
        state.transactions.forEach((tx) => syncDelete(tx.id));
        state.transactions = validTx;
        validTx.forEach(syncUpsert);
        if (Array.isArray(data.categories) && data.categories.length > 0) {
          state.categories = data.categories;
          saveCategories();
        }
        saveTransactions();
        renderAll();
        showToast(`${validTx.length} transaksi berhasil dipulihkan`);
      } catch {
        showToast('File backup JSON tidak valid', 'error');
      } finally {
        e.target.value = '';
      }
    };
    reader.readAsText(file);
  }

  // ---------- PWA & Network ----------
  function isStandaloneMode() {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true
    );
  }

  function isIosDevice() {
    return /iphone|ipad|ipod/i.test(window.navigator.userAgent);
  }

  function updatePwaStatusUI() {
    const standalone = isStandaloneMode();
    $('pwa-mode-badge').textContent = standalone ? 'Terpasang (App)' : 'Browser';
    $('pwa-mode-badge').className = standalone
      ? 'px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#9DB2BF]/30 dark:bg-[#708DA9]/25 text-[#27374D] dark:text-[#9DB2BF]'
      : 'px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#F4EFE6] dark:bg-[#526D82] text-[#27374D] dark:text-[#9DB2BF]';

    const swSupported = 'serviceWorker' in navigator;
    if (standalone) {
      $('pwa-status-text').textContent = 'Aplikasi berjalan dalam mode PWA terpasang.';
      $('header-install-btn').classList.add('hidden');
      $('pwa-install-banner').classList.add('hidden');
    } else if (state.deferredPrompt) {
      $('pwa-status-text').textContent = 'Siap di-install ke layar utama perangkatmu.';
      $('header-install-btn').classList.remove('hidden');
      $('header-install-btn').classList.add('inline-flex');
      if (!state.prefs.installDismissed) {
        $('pwa-install-banner').classList.remove('hidden');
      }
    } else {
      $('pwa-status-text').textContent = swSupported
        ? 'Service worker aktif • Bisa dipakai offline setelah dimuat.'
        : 'Browser ini belum mendukung Service Worker penuh.';
      if (isIosDevice() && !state.prefs.installDismissed) {
        $('pwa-banner-desc').textContent = 'Ketuk Share lalu "Add to Home Screen" di Safari.';
        $('pwa-install-banner').classList.remove('hidden');
      }
    }
  }

  async function triggerPwaInstall() {
    if (state.deferredPrompt) {
      state.deferredPrompt.prompt();
      const { outcome } = await state.deferredPrompt.userChoice;
      state.deferredPrompt = null;
      if (outcome === 'accepted') {
        showToast('SakuKu berhasil di-install!');
      }
      updatePwaStatusUI();
      return;
    }

    if (isIosDevice()) {
      openDialog({
        title: 'Cara Install di iPhone / iPad',
        message: '1. Buka SakuKu di browser <strong>Safari</strong>.<br>2. Ketuk ikon <strong>Bagikan (Share)</strong> di bagian bawah.<br>3. Pilih <strong>Add to Home Screen (Tambah ke Layar Utama)</strong>.',
        confirmText: 'Mengerti',
        showCancel: false,
      });
    } else {
      openDialog({
        title: 'Install Aplikasi SakuKu',
        message: 'Gunakan menu browser (ikon titik tiga ⋮ atau ikon install di bilah alamat) lalu pilih <strong>Install App / Tambahkan ke Layar Utama</strong>. Pastikan halaman dibuka melalui HTTPS atau localhost.',
        confirmText: 'Mengerti',
        showCancel: false,
      });
    }
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('./sw.js')
        .then(() => updatePwaStatusUI())
        .catch(() => {
          $('pwa-status-text').textContent = 'Gagal mendaftarkan service worker (butuh HTTPS/localhost).';
        });
    });
  }

  function updateNetworkStatus() {
    const offline = !navigator.onLine;
    const badge = $('network-badge');
    badge.classList.toggle('hidden', !offline);
    badge.classList.toggle('inline-flex', offline);
  }

  function parseIndonesianAmount(text) {
    const match = String(text || '').match(/(\d+(?:[.,]\d+)?)\s*(rb|ribu|k|jt|juta)(?![a-z])/i);
    if (!match) return null;
    const value = Number(match[1].replace(',', '.'));
    const suffix = match[2].toLowerCase();
    const multiplier = suffix === 'jt' || suffix === 'juta' ? 1000000 : 1000;
    const amount = Math.round(value * multiplier);
    return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
  }

  async function handleAiQuickAdd() {
    const input = $('ai-quick-input');
    const text = input.value.trim();
    const apiKey = localStorage.getItem(GEMINI_KEY) || '';
    if (!apiKey) { showToast('Isi Gemini API Key di Pengaturan terlebih dahulu', 'error'); return; }
    if (!text) { showToast('Tulis transaksi yang ingin dicatat', 'error'); input.focus(); return; }
    const button = $('ai-quick-submit');
    button.disabled = true; button.textContent = 'Memproses...';
    try {
      const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=' + encodeURIComponent(apiKey), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: `Ekstrak transaksi keuangan dari teks berikut. Wajib balas JSON murni tanpa markdown atau teks tambahan dengan schema {"type":"expense"|"income","amount":number,"category":string,"note":string,"date":"YYYY-MM-DD"}. amount wajib angka bulat (integer) dalam rupiah, tanpa titik, koma, simbol mata uang, atau pemisah ribuan. Konversi nominal dengan benar: "15rb" / "15k" / "15 ribu" -> 15000; "500rb" / "500 ribu" -> 500000; "1.5jt" / "1,5 juta" -> 1500000. Contoh Rp 25.000 menjadi 25000. Jika tanggal tidak disebut, gunakan ${getLocalDateString()}. Kategori gunakan salah satu nama umum: Makanan, Transportasi, Belanja, Tagihan, Hiburan, Kesehatan, Pendidikan, Lainnya, Gaji, Bonus, Freelance, Investasi. Teks: ${text}` }] }], generationConfig: { responseMimeType: 'application/json' } })
      });
      if (!response.ok) { const detail = await response.json().catch(() => ({})); throw new Error(detail.error?.message || 'Permintaan Gemini gagal. Periksa API key dan koneksi.'); }
      const result = await response.json();
      const rawResponse = result.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
      console.log('Raw AI response:', rawResponse);
      const cleanResponse = rawResponse.replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
      const parsed = JSON.parse(cleanResponse);
      const type = parsed.type === 'income' ? 'income' : 'expense';
      const aiAmount = typeof parsed.amount === 'string'
        ? Number(parsed.amount.replace(/\D/g, ''))
        : Number(parsed.amount);
      const amount = parseIndonesianAmount(text) ?? parseIndonesianAmount(parsed.amount) ?? Math.round(aiAmount);
      if (!Number.isFinite(amount) || amount <= 0) throw new Error('AI tidak menemukan nominal transaksi yang valid.');
      const categoryName = String(parsed.category || 'Lainnya').toLocaleLowerCase('id');
      const category = state.categories.find((item) => item.type === type && item.name.toLocaleLowerCase('id') === categoryName)
        || state.categories.find((item) => item.type === type && (categoryName.includes(item.name.toLocaleLowerCase('id')) || item.name.toLocaleLowerCase('id').includes(categoryName)))
        || state.categories.find((item) => item.id === (type === 'income' ? 'other_inc' : 'other_exp'));
      const date = /^\d{4}-\d{2}-\d{2}$/.test(parsed.date) ? parsed.date : getLocalDateString();
      const tx = { id: generateId('tx'), type, amount, categoryId: category.id, note: String(parsed.note || text), date, createdAt: Date.now() };
      if (shouldWarnExpense(tx)) {
        const confirmed = await new Promise((resolve) => openExpenseWarning(tx, () => resolve(true), () => resolve(false)));
        if (!confirmed) return;
      }
      state.transactions.push(tx); saveTransactions(); syncUpsert(tx); renderAll();
      input.value = ''; showToast(`Transaksi ${type === 'income' ? 'pemasukan' : 'pengeluaran'} berhasil dicatat`);
    } catch (error) {
      showToast(error.message || 'Gagal memproses transaksi AI. Coba lagi.', 'error');
    } finally { button.disabled = false; button.textContent = 'Catat AI'; }
  }

  // ---------- Event Bindings ----------
  function bindEvents() {
    $('ai-quick-submit').addEventListener('click', handleAiQuickAdd);
    $('ai-quick-input').addEventListener('keydown', (event) => { if (event.key === 'Enter') handleAiQuickAdd(); });
    $('gemini-key-input').addEventListener('change', (event) => localStorage.setItem(GEMINI_KEY, event.target.value.trim()));
    ['ai-name-input', 'ai-memory-input', 'ai-persona-input'].forEach((id) => {
      $(id).addEventListener('change', saveAiSettings);
    });
    $('chat-fab').addEventListener('click', () => switchTab('chat'));
    $('chat-form').addEventListener('submit', handleChatSubmit);
    $('clear-chat-btn').addEventListener('click', () => {
      chatHistory = [];
      persistChat();
      renderChat();
      $('chat-input').focus();
    });
    $('supabase-connect-btn').addEventListener('click', async () => {
      const config = { url: $('supabase-url-input').value.trim(), key: $('supabase-key-input').value.trim() };
      localStorage.setItem(CLOUD_KEY, JSON.stringify(config));
      const connected = await connectSupabase(config.url, config.key, true);
      if (connected) { state.transactions.forEach(syncUpsert); }
    });
    // Theme & Privacy
    $('theme-toggle-btn').addEventListener('click', toggleTheme);
    $('toggle-privacy-btn').addEventListener('click', togglePrivacy);

    // Period Filter
    $('global-period-select').addEventListener('change', (e) => {
      state.prefs.period = e.target.value;
      state.selectedDonutCatId = null;
      savePrefs();
      renderAll();
    });

    // Navigation Tabs
    document.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });
    $('see-all-history-btn').addEventListener('click', () => switchTab('history'));

    // Chart mode toggle
    $('chart-mode-donut').addEventListener('click', () => {
      state.homeChartMode = 'donut';
      renderHomeCharts();
    });
    $('chart-mode-trend').addEventListener('click', () => {
      state.homeChartMode = 'trend';
      renderHomeCharts();
    });

    // Open Add Modal triggers
    $('desktop-add-btn').addEventListener('click', () => openTransactionModal(null, 'expense'));
    $('mobile-fab-add').addEventListener('click', () => openTransactionModal(null, 'expense'));
    document.querySelectorAll('[data-quick-add]').forEach((btn) => {
      btn.addEventListener('click', () => openTransactionModal(null, btn.dataset.quickAdd));
    });

    // Transaction Modal Controls
    $('close-tx-modal').addEventListener('click', closeTransactionModal);
    $('transaction-modal').addEventListener('click', (e) => {
      if (e.target === $('transaction-modal')) closeTransactionModal();
    });

    $('tx-type-expense').addEventListener('click', () => {
      state.txForm.type = 'expense';
      syncTxTypeUI();
      renderTxCategoryPicker();
    });
    $('tx-type-income').addEventListener('click', () => {
      state.txForm.type = 'income';
      syncTxTypeUI();
      renderTxCategoryPicker();
    });

    $('tx-amount-input').addEventListener('input', (e) => {
      const val = parseAmountDigits(e.target.value);
      e.target.value = formatThousandInput(val);
    });

    document.querySelectorAll('[data-add-amount]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const current = parseAmountDigits($('tx-amount-input').value);
        const add = Number(btn.dataset.addAmount);
        $('tx-amount-input').value = formatThousandInput(current + add);
      });
    });

    $('reset-amount-chip').addEventListener('click', () => {
      $('tx-amount-input').value = '';
      $('tx-amount-input').focus();
    });

    $('transaction-form').addEventListener('submit', handleTransactionSubmit);
    $('tx-delete-btn').addEventListener('click', handleDeleteCurrentTx);

    // Category Modal
    $('quick-new-category-btn').addEventListener('click', () => openCategoryModal(state.txForm.type));
    $('open-category-modal-btn').addEventListener('click', () => openCategoryModal('expense'));
    $('close-cat-modal').addEventListener('click', closeCategoryModal);
    $('category-modal').addEventListener('click', (e) => {
      if (e.target === $('category-modal')) closeCategoryModal();
    });
    $('category-form').addEventListener('submit', handleCategorySubmit);

    // History Filters
    $('history-search-input').addEventListener('input', (e) => {
      state.historyFilter.search = e.target.value;
      renderHistory();
    });
    document.querySelectorAll('.history-type-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.historyFilter.type = btn.dataset.historyType;
        renderHistory();
      });
    });
    $('history-category-filter').addEventListener('change', (e) => {
      state.historyFilter.categoryId = e.target.value;
      renderHistory();
    });
    $('history-month-filter').addEventListener('change', (e) => {
      state.historyFilter.month = e.target.value;
      renderHistory();
    });
    $('history-reset-filter').addEventListener('click', () => {
      state.historyFilter = { search: '', type: 'all', categoryId: 'all', month: '' };
      $('history-search-input').value = '';
      $('history-month-filter').value = '';
      renderHistory();
    });

    // Settings & Data Actions
    $('load-demo-empty-btn').addEventListener('click', loadDemoData);
    $('settings-load-demo-btn').addEventListener('click', () => {
      if (state.transactions.length === 0) {
        loadDemoData();
        return;
      }
      openDialog({
        title: 'Muat Data Contoh?',
        message: 'Tindakan ini akan mengganti daftar transaksi saat ini dengan 12 transaksi contoh untuk demo grafik dan laporan.',
        confirmText: 'Ya, Muat Demo',
        onConfirm: loadDemoData,
      });
    });

    $('settings-clear-data-btn').addEventListener('click', () => {
      openDialog({
        title: 'Hapus Semua Transaksi?',
        message: 'Semua catatan pemasukan dan pengeluaran di perangkat ini akan dihapus permanen. Pastikan kamu sudah melakukan backup jika diperlukan.',
        confirmText: 'Hapus Semua',
        confirmClass: 'bg-[#C95F50] hover:bg-[#A84334]',
        onConfirm: () => {
          state.transactions.forEach((tx) => syncDelete(tx.id));
          state.transactions = [];
          saveTransactions();
          renderAll();
          showToast('Semua transaksi telah dihapus');
        },
      });
    });

    $('export-csv-btn').addEventListener('click', exportCsv);
    $('export-json-btn').addEventListener('click', exportJson);
    $('import-json-input').addEventListener('change', handleImportJson);

    // Dialog Modal
    $('dialog-cancel-btn').addEventListener('click', cancelDialog);
    $('dialog-confirm-btn').addEventListener('click', () => {
      if (typeof state.dialogConfirmCb === 'function') state.dialogConfirmCb();
      closeDialog();
    });
    $('dialog-modal').addEventListener('click', (e) => {
      if (e.target === $('dialog-modal')) cancelDialog();
    });

    // PWA Install Events
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      state.deferredPrompt = e;
      updatePwaStatusUI();
    });

    window.addEventListener('appinstalled', () => {
      state.deferredPrompt = null;
      updatePwaStatusUI();
      showToast('SakuKu berhasil di-install!');
    });

    $('header-install-btn').addEventListener('click', triggerPwaInstall);
    $('banner-install-action').addEventListener('click', triggerPwaInstall);
    $('settings-install-btn').addEventListener('click', triggerPwaInstall);
    $('banner-install-dismiss').addEventListener('click', () => {
      state.prefs.installDismissed = true;
      savePrefs();
      $('pwa-install-banner').classList.add('hidden');
    });

    window.addEventListener('online', updateNetworkStatus);
    window.addEventListener('offline', () => { updateNetworkStatus(); supabaseClient = null; updateCloudStatus(false); });

    // Escape key closes modals
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeTransactionModal();
        closeCategoryModal();
        cancelDialog();
      }
    });
  }

  function handleUrlShortcuts() {
    const params = new URLSearchParams(window.location.search);
    if (params.get('action') === 'add') {
      const type = params.get('type') === 'income' ? 'income' : 'expense';
      openTransactionModal(null, type);
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }

  // ---------- Init ----------
  function init() {
    loadState();
    applyTheme();
    bindEvents();
    switchTab('home');
    renderAll();
    const config = cloudConfig();
    connectSupabase(config.url, config.key);
    updateNetworkStatus();
    registerServiceWorker();
    updatePwaStatusUI();
    handleUrlShortcuts();
  }

  init();
})();
