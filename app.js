'use strict';
/* PhotoStudio - Studio management (Customers, Bookings, Billing)
   Pure HTML/CSS/JS, data persisted in LocalStorage. */

const KEY = 'photoStudio_v2';
const STATUSES = ['قيد الانتظار', 'مؤكد', 'مكتمل', 'ملغى'];
const STATUS_CLASS = { 'قيد الانتظار': 's-pending', 'مؤكد': 's-confirmed', 'مكتمل': 's-done', 'ملغى': 's-cancel' };
const PAY_CLASS = { 'مدفوع': 'p-paid', 'مدفوع جزئياً': 'p-part', 'غير مدفوع': 'p-unpaid' };
const CONFLICT_MINUTES = 120;

/* ---------- Helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => Number(n || 0).toLocaleString('fr-FR') + ' د.ج';
const fmtDate = d => new Date(d).toLocaleString('ar-DZ', { numberingSystem: 'latn', dateStyle: 'medium', timeStyle: 'short' });
const fmtDay = d => new Date(d).toLocaleDateString('ar-DZ', { numberingSystem: 'latn', dateStyle: 'medium' });
const toInput = d => { const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };

/* ---------- Data ---------- */
function defaults() {
    return {
        seq: 200,
        customers: [
            { id: 1, name:' حديدان دلال', phone: '0550123456', email: 'dalel@example.com' },
            { id: 2, name: 'مباركية كوثر ', phone: '0550987654', email: 'kaouthar@example.com' },
            { id: 3, name: 'لعبيدي آية ', phone: '0550112233', email: 'aya@example.com' },
            { id: 4, name: ' زيتوني صفاء ', phone: '0661445566', email: 'safa@example.com ' }
        ],
        sessionTypes: [
            { type: 'Wedding', price: 15000, description: 'تصوير حفلات الزفاف' },
            { type: 'Portrait', price: 5000, description: 'تصوير بورتريه' },
            { type: 'Commercial', price: 25000, description: 'تصوير تجاري' },
            { type: 'Event', price: 8000, description: 'تصوير فعاليات' }
        ],
        bookings: [
            { id: 101, customerId: 1, type: 'Wedding', date: '2026-12-15T14:00', price: 15000, paid: 5000, status: 'مؤكد', notes: 'قاعة الأفراح - وهران' },
            { id: 102, customerId: 2, type: 'Portrait', date: '2026-12-05T10:00', price: 5000, paid: 0, status: 'قيد الانتظار', notes: '' },
            { id: 103, customerId: 3, type: 'Commercial', date: '2026-11-20T09:00', price: 25000, paid: 25000, status: 'مكتمل', notes: 'كتالوج منتجات' },
            { id: 104, customerId: 1, type: 'Event', date: '2026-10-12T18:00', price: 8000, paid: 8000, status: 'مكتمل', notes: '' },
            { id: 105, customerId: 4, type: 'Portrait', date: '2026-09-03T11:00', price: 5000, paid: 5000, status: 'مكتمل', notes: '' },
            { id: 106, customerId: 3, type: 'Wedding', date: '2026-08-22T16:00', price: 15000, paid: 15000, status: 'مكتمل', notes: '' },
            { id: 107, customerId: 2, type: 'Event', date: '2026-07-18T20:00', price: 8000, paid: 0, status: 'ملغى', notes: 'ألغاه الزبون' },
            { id: 108, customerId: 4, type: 'Commercial', date: '2026-12-28T10:00', price: 25000, paid: 10000, status: 'مؤكد', notes: '' }
        ]
    };
}

function validShape(d) {
    return d && Array.isArray(d.customers) && Array.isArray(d.bookings) && Array.isArray(d.sessionTypes);
}

function load() {
    try {
        const d = JSON.parse(localStorage.getItem(KEY));
        if (validShape(d)) { d.seq = d.seq || 1000; return d; }
    } catch (e) { /* corrupted or unavailable storage */ }
    return defaults();
}

let data = load();
const ui = { bSearch: '', bStatus: '', cSearch: '', invFilter: '' };

function save() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); }
    catch (e) { toast('تعذّر حفظ البيانات في المتصفح', true); }
}
const nextId = () => ++data.seq;

/* ---------- Domain helpers ---------- */
const customerOf = id => data.customers.find(c => c.id === id);
const bookingOf = id => data.bookings.find(b => b.id === id);
const active = () => data.bookings.filter(b => b.status !== 'ملغى');
const payStatus = b => b.paid >= b.price ? 'مدفوع' : b.paid > 0 ? 'مدفوع جزئياً' : 'غير مدفوع';
const invoiceNo = b => 'INV-' + b.id;
const customerBookings = id => data.bookings.filter(b => b.customerId === id);
const spent = id => customerBookings(id).filter(b => b.status !== 'ملغى').reduce((s, b) => s + b.price, 0);

/* ---------- UI utilities ---------- */
function toast(msg, isError = false) {
    const t = document.createElement('div');
    t.className = 'toast' + (isError ? ' err' : '');
    t.textContent = msg;
    $('#toasts').appendChild(t);
    setTimeout(() => t.remove(), 3200);
}
const openModal = id => { $('#' + id).classList.add('active'); const f = $('input:not([type=hidden]), select', $('#' + id)); if (f) setTimeout(() => f.focus(), 50); };
const closeModals = () => $$('.modal.active').forEach(m => m.classList.remove('active'));
const setError = (id, msg) => { $('#' + id).textContent = msg || ''; return !msg; };

function showTab(name) {
    if (!$('#' + name)) name = 'dashboard';
    $$('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
    $$('.tab-content').forEach(s => s.classList.toggle('active', s.id === name));
    history.replaceState(null, '', '#' + name);
}

function applyTheme(t) {
    document.documentElement.dataset.theme = t;
    $('#themeBtn').textContent = t === 'dark' ? '☀️' : '🌙';
    try { localStorage.setItem('ps_theme', t); } catch (e) { }
}

/* ---------- Rendering ---------- */
function renderAll() {
    renderDashboard(); renderBookings(); renderCustomers(); renderBilling();
}

function renderDashboard() {
    const act = active();
    $('#statBookings').textContent = act.length;
    $('#statCustomers').textContent = data.customers.length;
    $('#statRevenue').textContent = money(act.reduce((s, b) => s + b.paid, 0));
    $('#statDue').textContent = money(act.reduce((s, b) => s + Math.max(0, b.price - b.paid), 0));

    // Revenue per month (last 6 months)
    const now = new Date(), months = [];
    for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        months.push({ y: d.getFullYear(), m: d.getMonth(), label: d.toLocaleDateString('ar-DZ', { month: 'short', numberingSystem: 'latn' }), total: 0 });
    }
    act.forEach(b => {
        const d = new Date(b.date), slot = months.find(x => x.y === d.getFullYear() && x.m === d.getMonth());
        if (slot) slot.total += b.paid;
    });
    const max = Math.max(...months.map(m => m.total), 1);
    $('#revenueChart').innerHTML = months.map(m => `
        <div class="bar-col" title="${esc(m.label)}: ${money(m.total)}">
            <span class="bar-val">${m.total ? Math.round(m.total / 1000) + 'k' : ''}</span>
            <div class="bar" style="height:${(m.total / max) * 80}%"></div>
            <span>${esc(m.label)}</span>
        </div>`).join('');

    // Session type distribution
    const counts = data.sessionTypes.map(t => ({ t: t.type, n: act.filter(b => b.type === t.type).length }));
    const top = Math.max(...counts.map(c => c.n), 1);
    $('#typeChart').innerHTML = counts.map(c => `
        <div class="hbar"><div class="hbar-head"><span>${esc(c.t)}</span><strong>${c.n}</strong></div>
        <div class="hbar-track"><div class="hbar-fill" style="width:${(c.n / top) * 100}%"></div></div></div>`).join('') || '<p class="empty">لا توجد بيانات</p>';

    // Upcoming sessions
    const up = act.filter(b => b.status !== 'مكتمل' && new Date(b.date) >= now).sort((a, b) => new Date(a.date) - new Date(b.date)).slice(0, 5);
    $('#upcomingList').innerHTML = up.length ? `<ul>${up.map(b => `
        <li><span><strong>${esc(customerOf(b.customerId)?.name || 'غير معروف')}</strong> - ${esc(b.type)}</span>
        <span class="muted">${fmtDate(b.date)}</span></li>`).join('')}</ul>` : '<p class="empty">لا توجد جلسات قادمة 🎉</p>';
}

function renderBookings() {
    const q = ui.bSearch.trim().toLowerCase();
    const rows = data.bookings
        .filter(b => !ui.bStatus || b.status === ui.bStatus)
        .filter(b => !q || [customerOf(b.customerId)?.name, b.type, b.notes].join(' ').toLowerCase().includes(q))
        .sort((a, b) => new Date(b.date) - new Date(a.date));
    $('#bookingsBody').innerHTML = rows.length ? rows.map(b => `
        <tr>
            <td>${fmtDate(b.date)}</td>
            <td>${esc(b.type)}${b.notes ? `<br><small class="muted">${esc(b.notes)}</small>` : ''}</td>
            <td>${esc(customerOf(b.customerId)?.name || 'غير معروف')}</td>
            <td>${money(b.price)}</td>
            <td><select data-action="status" data-id="${b.id}" aria-label="الحالة">
                ${STATUSES.map(s => `<option ${s === b.status ? 'selected' : ''}>${s}</option>`).join('')}</select></td>
            <td><div class="row-actions">
                <button class="primary-btn" data-action="editBooking" data-id="${b.id}">تعديل</button>
                <button class="danger-btn" data-action="delBooking" data-id="${b.id}">حذف</button>
            </div></td>
        </tr>`).join('') : '<tr><td colspan="6" class="empty">لا توجد حجوزات مطابقة</td></tr>';
}

function renderCustomers() {
    const q = ui.cSearch.trim().toLowerCase();
    const rows = data.customers.filter(c => !q || [c.name, c.phone, c.email].join(' ').toLowerCase().includes(q));
    $('#customersBody').innerHTML = rows.length ? rows.map(c => `
        <tr>
            <td>${esc(c.name)}</td>
            <td dir="ltr" style="text-align:right">${esc(c.phone)}</td>
            <td>${esc(c.email) || '<span class="muted">—</span>'}</td>
            <td>${customerBookings(c.id).length}</td>
            <td>${money(spent(c.id))}</td>
            <td><div class="row-actions">
                <button class="primary-btn" data-action="bookFor" data-id="${c.id}">+ حجز</button>
                <button class="cancel-btn" data-action="editCustomer" data-id="${c.id}">تعديل</button>
                <button class="danger-btn" data-action="delCustomer" data-id="${c.id}">حذف</button>
            </div></td>
        </tr>`).join('') : '<tr><td colspan="6" class="empty">لا يوجد زبائن مطابقون</td></tr>';
}

function renderBilling() {
    $('#sessionTypesList').innerHTML = data.sessionTypes.map(t => `
        <li><span><strong>${esc(t.type)}</strong><br><small class="muted">${esc(t.description)}</small></span>
        <span>${money(t.price)}
            <button class="cancel-btn small" data-action="editType" data-id="${esc(t.type)}">تعديل</button>
            <button class="danger-btn small" data-action="delType" data-id="${esc(t.type)}">✕</button></span></li>`).join('');

    const inv = active();
    const total = inv.reduce((s, b) => s + b.price, 0), paid = inv.reduce((s, b) => s + b.paid, 0);
    $('#invoiceSummary').innerHTML = `
        <p><span>عدد الفواتير</span><span>${inv.length}</span></p>
        <p><span>إجمالي الفواتير</span><span>${money(total)}</span></p>
        <p><span>المحصّل</span><span style="color:var(--ok)">${money(paid)}</span></p>
        <p><span>المتبقي</span><span style="color:var(--warn)">${money(Math.max(0, total - paid))}</span></p>`;

    const rows = inv.filter(b => !ui.invFilter || payStatus(b) === ui.invFilter).sort((a, b) => new Date(b.date) - new Date(a.date));
    $('#invoiceBody').innerHTML = rows.length ? rows.map(b => {
        const ps = payStatus(b);
        return `<tr>
            <td>${invoiceNo(b)}</td>
            <td>${esc(customerOf(b.customerId)?.name || 'غير معروف')}</td>
            <td>${fmtDay(b.date)}</td>
            <td>${money(b.price)}</td><td>${money(b.paid)}</td><td>${money(Math.max(0, b.price - b.paid))}</td>
            <td><span class="badge ${PAY_CLASS[ps]}">${ps}</span></td>
            <td><div class="row-actions">
                ${ps !== 'مدفوع' ? `<button class="primary-btn" data-action="pay" data-id="${b.id}">💰 دفعة</button>` : ''}
                <button class="cancel-btn" data-action="print" data-id="${b.id}">🖨 فاتورة</button>
            </div></td></tr>`;
    }).join('') : '<tr><td colspan="8" class="empty">لا توجد فواتير</td></tr>';
}

/* ---------- Bookings ---------- */
function fillSelects(selCustomer) {
    $('#customerId').innerHTML = '<option value="">-- اختر زبون --</option>' +
        data.customers.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
    $('#customerId').value = selCustomer || '';
    $('#sessionType').innerHTML = data.sessionTypes.map(t => `<option value="${esc(t.type)}">${esc(t.type)}</option>`).join('');
    $('#bookingStatus').innerHTML = STATUSES.map(s => `<option>${s}</option>`).join('');
}

function openBooking(id, customerId) {
    if (!data.customers.length) { toast('أضف زبوناً أولاً', true); showTab('customers'); return; }
    if (!data.sessionTypes.length) { toast('أضف نوع جلسة أولاً', true); showTab('billing'); return; }
    const b = id ? bookingOf(id) : null;
    fillSelects(b ? b.customerId : customerId);
    setError('bookingError');
    $('#bookingTitle').textContent = b ? 'تعديل الحجز' : 'إضافة حجز جديد';
    $('#bookingId').value = b ? b.id : '';
    if (b) {
        $('#sessionType').value = b.type; $('#bookingStatus').value = b.status;
        $('#bookingDate').value = b.date; $('#bookingPrice').value = b.price; $('#bookingNotes').value = b.notes || '';
    } else {
        const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(10, 0, 0, 0);
        $('#bookingDate').value = toInput(d); $('#bookingNotes').value = '';
        $('#bookingStatus').value = 'قيد الانتظار';
        $('#bookingPrice').value = data.sessionTypes[0].price;
    }
    openModal('bookingModal');
}

function hasConflict(date, ignoreId) {
    const t = new Date(date).getTime();
    return data.bookings.find(b => b.id !== ignoreId && b.status !== 'ملغى' && Math.abs(new Date(b.date).getTime() - t) < CONFLICT_MINUTES * 60000);
}

function submitBooking(e) {
    e.preventDefault();
    const id = Number($('#bookingId').value) || null;
    const rec = {
        customerId: Number($('#customerId').value), type: $('#sessionType').value, status: $('#bookingStatus').value,
        date: $('#bookingDate').value, price: Number($('#bookingPrice').value), notes: $('#bookingNotes').value.trim()
    };
    if (!rec.customerId) return setError('bookingError', 'يرجى اختيار الزبون');
    if (!rec.date || isNaN(new Date(rec.date))) return setError('bookingError', 'يرجى إدخال تاريخ صحيح');
    if (!(rec.price > 0)) return setError('bookingError', 'السعر يجب أن يكون أكبر من صفر');
    const clash = hasConflict(rec.date, id);
    if (clash && rec.status !== 'ملغى' &&
        !confirm(`⚠ يوجد حجز آخر قريب من هذا الموعد (${fmtDate(clash.date)}). هل تريد المتابعة؟`)) return;
    if (id) { Object.assign(bookingOf(id), rec); }
    else data.bookings.push({ id: nextId(), paid: 0, ...rec });
    save(); renderAll(); closeModals();
    toast(id ? 'تم تحديث الحجز' : 'تمت إضافة الحجز بنجاح');
}

/* ---------- Customers ---------- */
const PHONE_RE = /^(?:\+213|0)[1-9]\d{7,8}$/;
function openCustomer(id) {
    const c = id ? customerOf(id) : null;
    setError('customerError');
    $('#customerTitle').textContent = c ? 'تعديل بيانات الزبون' : 'إضافة زبون جديد';
    $('#customerEditId').value = c ? c.id : '';
    $('#customerName').value = c ? c.name : '';
    $('#customerPhone').value = c ? c.phone : '';
    $('#customerEmail').value = c ? c.email : '';
    openModal('customerModal');
}

function submitCustomer(e) {
    e.preventDefault();
    const id = Number($('#customerEditId').value) || null;
    const rec = { name: $('#customerName').value.trim(), phone: $('#customerPhone').value.replace(/[\s.-]/g, ''), email: $('#customerEmail').value.trim() };
    if (rec.name.length < 3) return setError('customerError', 'الاسم قصير جداً');
    if (!PHONE_RE.test(rec.phone)) return setError('customerError', 'رقم الهاتف غير صالح (مثال: 0550123456)');
    if (rec.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rec.email)) return setError('customerError', 'البريد الإلكتروني غير صالح');
    if (data.customers.some(c => c.id !== id && c.phone === rec.phone)) return setError('customerError', 'رقم الهاتف مسجّل لزبون آخر');
    let newId = id;
    if (id) Object.assign(customerOf(id), rec);
    else { newId = nextId(); data.customers.push({ id: newId, ...rec }); }
    save(); renderAll(); closeModals();
    toast(id ? 'تم تحديث بيانات الزبون' : 'تمت إضافة الزبون بنجاح');
    if (openCustomer.thenBook) { openCustomer.thenBook = false; openBooking(null, newId); }
}

function deleteCustomer(id) {
    const n = customerBookings(id).length;
    if (!confirm(n ? `سيتم حذف الزبون و ${n} حجز/حجوزات مرتبطة به. هل أنت متأكد؟` : 'هل أنت متأكد من حذف الزبون؟')) return;
    data.customers = data.customers.filter(c => c.id !== id);
    data.bookings = data.bookings.filter(b => b.customerId !== id);
    save(); renderAll(); toast('تم حذف الزبون');
}

/* ---------- Payments & invoices ---------- */
function openPayment(id) {
    const b = bookingOf(id), left = b.price - b.paid;
    setError('paymentError');
    $('#paymentBookingId').value = id;
    $('#paymentInfo').textContent = `${invoiceNo(b)} - ${customerOf(b.customerId)?.name || ''} | المتبقي: ${money(left)}`;
    $('#paymentAmount').value = left; $('#paymentAmount').max = left;
    openModal('paymentModal');
}

function submitPayment(e) {
    e.preventDefault();
    const b = bookingOf(Number($('#paymentBookingId').value)), amt = Number($('#paymentAmount').value);
    if (!(amt > 0)) return setError('paymentError', 'أدخل مبلغاً صحيحاً');
    if (amt > b.price - b.paid) return setError('paymentError', 'المبلغ أكبر من المتبقي');
    b.paid += amt; save(); renderAll(); closeModals(); toast('تم تسجيل الدفعة');
}

function showInvoice(id) {
    const b = bookingOf(id), c = customerOf(b.customerId) || {}, ps = payStatus(b);
    $('#invoiceSheet').innerHTML = `
        <div class="inv-head">
            <div><h2>📷 PhotoStudio</h2><p>استوديو التصوير الاحترافي</p></div>
            <div><strong>فاتورة رقم:</strong> ${invoiceNo(b)}<br><strong>التاريخ:</strong> ${fmtDay(new Date())}</div>
        </div>
        <p><strong>الزبون:</strong> ${esc(c.name || 'غير معروف')}<br><strong>الهاتف:</strong> <span dir="ltr">${esc(c.phone || '')}</span></p>
        <table><thead><tr><th>الخدمة</th><th>موعد الجلسة</th><th>السعر</th></tr></thead>
        <tbody><tr><td>${esc(b.type)}${b.notes ? ' - ' + esc(b.notes) : ''}</td><td>${fmtDate(b.date)}</td><td>${money(b.price)}</td></tr></tbody></table>
        <div class="inv-total">الإجمالي: <strong>${money(b.price)}</strong><br>المدفوع: ${money(b.paid)}<br>
        المتبقي: <strong>${money(Math.max(0, b.price - b.paid))}</strong></div>
        <p><span class="stamp ${ps === 'مدفوع' ? '' : 'due'}">${ps}</span></p>`;
    openModal('invoiceModal');
}

/* ---------- Session types ---------- */
function openType(key) {
    const t = key ? data.sessionTypes.find(x => x.type === key) : null;
    setError('typeError');
    $('#typeOldKey').value = t ? t.type : '';
    $('#typeKey').value = t ? t.type : ''; $('#typeKey').disabled = !!t;
    $('#typePrice').value = t ? t.price : ''; $('#typeDesc').value = t ? t.description : '';
    openModal('typeModal');
}

function submitType(e) {
    e.preventDefault();
    const old = $('#typeOldKey').value, name = $('#typeKey').value.trim(), price = Number($('#typePrice').value);
    if (!name) return setError('typeError', 'الاسم مطلوب');
    if (!(price > 0)) return setError('typeError', 'السعر يجب أن يكون أكبر من صفر');
    if (!old && data.sessionTypes.some(t => t.type.toLowerCase() === name.toLowerCase())) return setError('typeError', 'هذا النوع موجود مسبقاً');
    if (old) Object.assign(data.sessionTypes.find(t => t.type === old), { price, description: $('#typeDesc').value.trim() });
    else data.sessionTypes.push({ type: name, price, description: $('#typeDesc').value.trim() });
    save(); renderAll(); closeModals(); toast('تم حفظ نوع الجلسة');
}

function deleteType(key) {
    if (data.bookings.some(b => b.type === key)) return toast('لا يمكن حذف نوع مستخدم في حجوزات', true);
    if (!confirm('حذف نوع الجلسة؟')) return;
    data.sessionTypes = data.sessionTypes.filter(t => t.type !== key); save(); renderAll();
}

/* ---------- Export / Import ---------- */
function download(name, content, mime) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type: mime }));
    a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 500);
}

function exportCsv() {
    const cell = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [['رقم', 'الزبون', 'الهاتف', 'النوع', 'التاريخ', 'السعر', 'المدفوع', 'الحالة', 'ملاحظات']]
        .concat(data.bookings.map(b => { const c = customerOf(b.customerId) || {}; return [b.id, c.name, c.phone, b.type, b.date, b.price, b.paid, b.status, b.notes]; }));
    download('bookings.csv', '\uFEFF' + rows.map(r => r.map(cell).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
}

function importJson(file) {
    const r = new FileReader();
    r.onload = () => {
        try {
            const d = JSON.parse(r.result);
            if (!validShape(d)) throw new Error('bad shape');
            if (!confirm('سيتم استبدال كل البيانات الحالية. هل تريد المتابعة؟')) return;
            d.seq = d.seq || 1000; data = d; save(); renderAll(); toast('تم استيراد البيانات');
        } catch (err) { toast('ملف غير صالح', true); }
    };
    r.readAsText(file);
}

/* ---------- Events ---------- */
const actions = {
    addBooking: () => openBooking(),
    editBooking: id => openBooking(+id),
    delBooking: id => { if (confirm('هل أنت متأكد من حذف الحجز؟')) { data.bookings = data.bookings.filter(b => b.id !== +id); save(); renderAll(); toast('تم حذف الحجز'); } },
    addCustomer: () => openCustomer(),
    addCustomerFromBooking: () => { closeModals(); openCustomer.thenBook = true; openCustomer(); },
    editCustomer: id => openCustomer(+id),
    delCustomer: id => deleteCustomer(+id),
    bookFor: id => openBooking(null, +id),
    pay: id => openPayment(+id),
    print: id => showInvoice(+id),
    doPrint: () => window.print(),
    addType: () => openType(),
    editType: key => openType(key),
    delType: key => deleteType(key),
    close: () => { openCustomer.thenBook = false; closeModals(); },
    theme: () => applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'),
    exportJson: () => download('photostudio-backup.json', JSON.stringify(data, null, 2), 'application/json'),
    exportCsv,
    importJson: () => $('#importFile').click(),
    reset: () => { if (confirm('سيتم حذف كل بياناتك واستبدالها ببيانات تجريبية. متأكد؟')) { data = defaults(); save(); renderAll(); toast('تمت إعادة البيانات'); } }
};

document.addEventListener('DOMContentLoaded', () => {
    let theme = 'light';
    try { theme = localStorage.getItem('ps_theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); } catch (e) { }
    applyTheme(theme);
    $('#bookingStatusFilter').innerHTML += STATUSES.map(s => `<option>${s}</option>`).join('');

    $$('.nav-btn').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));
    document.addEventListener('click', e => {
        if (e.target.classList.contains('modal')) return closeModals(); // backdrop click
        const el = e.target.closest('[data-action]');
        if (el && el.tagName !== 'SELECT' && actions[el.dataset.action]) actions[el.dataset.action](el.dataset.id);
    });
    document.addEventListener('change', e => {
        if (e.target.dataset.action === 'status') {
            bookingOf(+e.target.dataset.id).status = e.target.value; save(); renderAll(); toast('تم تحديث الحالة');
        }
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModals(); });

    $('#bookingForm').addEventListener('submit', submitBooking);
    $('#customerForm').addEventListener('submit', submitCustomer);
    $('#paymentForm').addEventListener('submit', submitPayment);
    $('#typeForm').addEventListener('submit', submitType);
    $('#sessionType').addEventListener('change', e => {
        const t = data.sessionTypes.find(x => x.type === e.target.value);
        if (t) $('#bookingPrice').value = t.price; // auto-fill price
    });
    $('#bookingSearch').addEventListener('input', e => { ui.bSearch = e.target.value; renderBookings(); });
    $('#bookingStatusFilter').addEventListener('change', e => { ui.bStatus = e.target.value; renderBookings(); });
    $('#customerSearch').addEventListener('input', e => { ui.cSearch = e.target.value; renderCustomers(); });
    $('#invoiceFilter').addEventListener('change', e => { ui.invFilter = e.target.value; renderBilling(); });
    $('#importFile').addEventListener('change', e => { if (e.target.files[0]) importJson(e.target.files[0]); e.target.value = ''; });

    renderAll();
    showTab(location.hash.slice(1) || 'dashboard');
});
