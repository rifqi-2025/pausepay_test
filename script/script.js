  /**
         * ==========================================
         * DOMAIN CLASSES (OOP)
         * Mengimplementasikan Encapsulation & Blueprint
         * ==========================================
         */

        // Class untuk blueprint sebuah Transaksi
        class Transaction {
            constructor(id, desc, amount, type, category = 'none', method = 'wallet') {
                this.id = id;
                this.desc = desc;
                this.amount = parseFloat(amount);
                this.type = type; // 'income' atau 'expense'
                this.category = category; // 'need' atau 'want'
                this.method = method; // 'wallet' atau 'paylater'
                this.date = new Date();
            }

            // Method format tanggal
            getFormattedDate() {
                return this.date.toLocaleDateString('id-ID', { 
                    day: 'numeric', month: 'short', year: 'numeric', 
                    hour: '2-digit', minute: '2-digit'
                });
            }
        }

        // Class utama untuk dompet/saldo (Encapsulation contoh: properties dimanipulasi via method)
        class Wallet {
            constructor(initialBalance = 0) {
                this.balance = initialBalance;
                this.transactions = [];
            }

            addIncome(amount, desc) {
                this.balance += amount;
                const tx = new Transaction(Date.now(), desc, amount, 'income', 'none', 'wallet');
                this.transactions.unshift(tx); // Simpan di awal array
                return tx;
            }

            addExpense(amount, desc, category) {
                if (this.balance < amount) {
                    throw new Error("Saldo Utama tidak mencukupi!");
                }
                this.balance -= amount;
                const tx = new Transaction(Date.now(), desc, amount, 'expense', category, 'wallet');
                this.transactions.unshift(tx);
                return tx;
            }
        }

        // Class untuk Paylater (Inheritance bisa digunakan, tapi Composition lebih pas disini karena Paylater punya logic limit sendiri)
        class Paylater {
            constructor(limit = 1000000, dueDateDay = 25) {
                this.limit = limit;
                this.debt = 0; // Hutang saat ini
                this.dueDateDay = dueDateDay; // Tanggal jatuh tempo bulanan (misal tanggal 25)
            }

            setLimit(newLimit) {
                if (newLimit < this.debt) {
                    throw new Error("Limit baru tidak boleh lebih kecil dari hutang saat ini!");
                }
                this.limit = newLimit;
            }

            setDueDateDay(day) {
                const parsedDay = parseInt(day);
                if (isNaN(parsedDay) || parsedDay < 1 || parsedDay > 31) {
                    throw new Error("Tanggal jatuh tempo harus antara tanggal 1 hingga 31!");
                }
                this.dueDateDay = parsedDay;
            }

            // Menghitung sisa hari hingga jatuh tempo berikutnya
            getDaysUntilDue() {
                const today = new Date();
                const currentYear = today.getFullYear();
                const currentMonth = today.getMonth();

                let due = new Date(currentYear, currentMonth, this.dueDateDay);
                
                // Jika tanggal jatuh tempo bulan ini sudah lewat, hitung untuk bulan depan
                if (today.getDate() > this.dueDateDay) {
                    due = new Date(currentYear, currentMonth + 1, this.dueDateDay);
                }

                const diffTime = due.getTime() - today.getTime();
                return Math.ceil(diffTime / (1000 * 3600 * 24));
            }

            // Mengecek apakah jatuh tempo sudah dekat (<= 3 hari) dan ada tagihan
            isDueSoon(thresholdDays = 3) {
                if (this.debt <= 0) return false;
                const daysLeft = this.getDaysUntilDue();
                return daysLeft >= 0 && daysLeft <= thresholdDays;
            }

            use(amount) {
                if (this.debt + amount > this.limit) {
                    throw new Error(`Limit Paylater tidak mencukupi! Sisa limit: ${AppHelper.formatRupiah(this.getAvailableLimit())}`);
                }
                this.debt += amount;
            }

            pay(amount) {
                if (amount <= 0) throw new Error("Nominal pembayaran tidak valid.");
                if (amount > this.debt) {
                    throw new Error("Nominal pembayaran melebihi total tagihan.");
                }
                this.debt -= amount;
            }

            getAvailableLimit() {
                return this.limit - this.debt;
            }
        }

        // Class Inti: Rem Belanja Impulsif (Impulse Brake)
        class ImpulseBrake {
            constructor(dailyBudget = 100000) {
                this.dailyBudget = dailyBudget; // Batas belanja "Keinginan" harian
                this.spentToday = 0;
            }

            // Encapsulation: Setter dengan validasi
            setDailyBudget(newBudget) {
                if (isNaN(newBudget) || newBudget < 0) {
                    throw new Error("Kuota harian harus berupa angka positif!");
                }
                this.dailyBudget = newBudget;
            }

            // Record belanja "Keinginan"
            recordWant(amount) {
                this.spentToday += amount;
            }

            // Mengecek apakah transaksi melewati batas (trigger rem)
            isImpulsive(amount) {
                return (this.spentToday + amount > this.dailyBudget);
            }

            getRemainingBudget() {
                const sisa = this.dailyBudget - this.spentToday;
                return sisa > 0 ? sisa : 0;
            }
        }

        /**
         * ==========================================
         * HELPER CLASS (Static methods)
         * ==========================================
         */
        class AppHelper {
            static formatRupiah(angka) {
                return new Intl.NumberFormat('id-ID', {
                    style: 'currency',
                    currency: 'IDR',
                    minimumFractionDigits: 0
                }).format(angka);
            }

            // Method Getaran Perangkat (Web Vibration API)
            static vibrateAlert(pattern = [300, 100, 300, 100, 500]) {
                if ("vibrate" in navigator) {
                    try {
                        navigator.vibrate(pattern);
                    } catch (e) {
                        console.log("Vibration failed or blocked:", e);
                    }
                }
            }
        }

        /**
         * ==========================================
         * CONTROLLER CLASS (Menghubungkan UI dengan Domain Logic)
         * ==========================================
         */
        class FinanceAppController {
            constructor() {
                // Instansiasi Object (Penerapan PBO)
                this.wallet = new Wallet(0);
                this.paylater = new Paylater(500000, 25); // Limit awal 500rb, Jatuh tempo tgl 25
                this.impulseBrake = new ImpulseBrake(100000); // Jatah "jajan/keinginan" 100rb per hari

                // State untuk menahan transaksi impulsif sementara sebelum konfirmasi
                this.pendingImpulsiveTx = null;

                this.initEvents();
                this.updateDashboard();
                this.checkPaylaterDueAlert();
            }

            initEvents() {
                document.getElementById('form-transaction').addEventListener('submit', (e) => {
                    e.preventDefault();
                    this.processTransactionForm();
                });
                document.getElementById('input-type').addEventListener('change', () => this.toggleCategoryField());
                document.getElementById('open-paylater-modal').addEventListener('click', () => this.openPaylaterModal());
                document.getElementById('open-impulse-modal').addEventListener('click', () => this.openImpulseModal());
                document.getElementById('update-paylater-limit').addEventListener('click', () => this.updatePaylaterLimit());
                document.getElementById('update-paylater-due').addEventListener('click', () => this.updatePaylaterDueDate());
                document.getElementById('pay-paylater-debt').addEventListener('click', () => this.payPaylaterDebt());
                document.getElementById('update-impulse-budget').addEventListener('click', () => this.updateImpulseBudget());
                document.getElementById('cancel-impulsive-transaction').addEventListener('click', () => this.cancelImpulsiveTransaction());
                document.getElementById('force-impulsive-transaction').addEventListener('click', () => this.forceImpulsiveTransaction());
                document.getElementById('pay-due-now').addEventListener('click', () => {
                    this.closeModals();
                    this.openPaylaterModal();
                });
                document.querySelectorAll('[data-close-modal]').forEach((button) => {
                    button.addEventListener('click', () => this.closeModals());
                });
            }

            // --- UI Updaters ---
            updateDashboard() {
                document.getElementById('ui-balance').textContent = AppHelper.formatRupiah(this.wallet.balance);
                document.getElementById('ui-paylater-debt').textContent = AppHelper.formatRupiah(this.paylater.debt);
                document.getElementById('ui-paylater-limit').textContent = `Limit: ${AppHelper.formatRupiah(this.paylater.limit)}`;
                
                // Update Paylater Due Info
                const daysLeft = this.paylater.getDaysUntilDue();
                const dueInfoEl = document.getElementById('ui-paylater-due-info');
                const dueBadgeEl = document.getElementById('ui-paylater-due-badge');
                
                dueInfoEl.textContent = `Jatuh Tempo: Setiap Tgl ${this.paylater.dueDateDay} (${daysLeft} hari lagi)`;

                if (this.paylater.isDueSoon()) {
                    dueBadgeEl.classList.remove('hidden');
                    dueBadgeEl.className = "text-[10px] px-2 py-0.5 rounded-full font-medium bg-red-100 text-red-600 animate-pulse";
                    dueBadgeEl.textContent = `⚠️ Tenggat ${daysLeft} Hari Lagi!`;
                } else {
                    dueBadgeEl.classList.add('hidden');
                }

                document.getElementById('ui-impulse-budget').textContent = AppHelper.formatRupiah(this.impulseBrake.getRemainingBudget());
                document.getElementById('ui-impulse-total').textContent = AppHelper.formatRupiah(this.impulseBrake.dailyBudget);
                this.renderHistory();
            }

            // Memeriksa tenggat paylater & menyalakan getaran + popup jika dekat
            checkPaylaterDueAlert() {
                if (this.paylater.isDueSoon()) {
                    const days = this.paylater.getDaysUntilDue();
                    document.getElementById('due-modal-debt').textContent = AppHelper.formatRupiah(this.paylater.debt);
                    document.getElementById('due-modal-days').textContent = days === 0 ? "Hari Ini!" : `${days} Hari Lagi`;
                    
                    // Tampilkan modal peringatan
                    document.getElementById('modal-due-reminder').classList.remove('hidden');
                    
                    // Picu Getaran Perangkat (Pola: bip-bip-biiiiip)
                    AppHelper.vibrateAlert([200, 100, 200, 100, 400]);
                }
            }

            renderHistory() {
                const listEl = document.getElementById('transaction-list');
                const emptyEl = document.getElementById('empty-state');
                listEl.innerHTML = '';

                if (this.wallet.transactions.length === 0) {
                    emptyEl.classList.remove('hidden');
                    return;
                }
                
                emptyEl.classList.add('hidden');
                
                this.wallet.transactions.forEach(tx => {
                    const li = document.createElement('li');
                    li.className = 'p-3 rounded-lg flex justify-between items-center border border-gray-100 bg-white shadow-sm';
                    
                    let icon, color, amountPrefix, badge;
                    
                    if (tx.type === 'income') {
                        icon = '↑'; color = 'text-emerald-500'; amountPrefix = '+'; badge = 'Pemasukan';
                    } else if (tx.method === 'paylater') {
                        icon = '💳'; color = 'text-red-500'; amountPrefix = '-'; badge = 'Paylater';
                    } else {
                        icon = '↓'; color = 'text-gray-700'; amountPrefix = '-'; 
                        badge = tx.category === 'want' ? 'Keinginan' : 'Kebutuhan';
                    }

                    const isImpulsiveForce = (tx.category === 'want' && tx.amount > this.impulseBrake.dailyBudget);

                    li.innerHTML = `
                        <div class="flex items-center gap-3">
                            <div class="w-10 h-10 rounded-full flex items-center justify-center bg-gray-50 text-xl">
                                ${icon}
                            </div>
                            <div>
                                <p class="font-medium text-gray-800 ${isImpulsiveForce ? 'text-red-600' : ''}">${tx.desc}</p>
                                <div class="flex items-center gap-2 mt-1">
                                    <span class="text-xs text-gray-400">${tx.getFormattedDate()}</span>
                                    <span class="text-[10px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">${badge}</span>
                                </div>
                            </div>
                        </div>
                        <span class="font-bold ${color}">${amountPrefix} ${AppHelper.formatRupiah(tx.amount)}</span>
                    `;
                    listEl.appendChild(li);
                });
            }

            // --- Form Handlers ---
            toggleCategoryField() {
                const type = document.getElementById('input-type').value;
                const catContainer = document.getElementById('category-container');
                // Tampilkan field kategori HANYA jika pengeluaran pakai saldo dompet
                if (type === 'expense') {
                    catContainer.classList.remove('hidden');
                } else {
                    catContainer.classList.add('hidden');
                }
            }

            processTransactionForm() {
                const type = document.getElementById('input-type').value;
                const desc = document.getElementById('input-desc').value;
                const amount = parseFloat(document.getElementById('input-amount').value);
                const category = type === 'expense' ? document.getElementById('input-category').value : 'none';

                if (isNaN(amount) || amount <= 0) {
                    this.showMessage("Error", "Nominal harus lebih dari 0.");
                    return;
                }

                try {
                    if (type === 'income') {
                        this.wallet.addIncome(amount, desc);
                        this.finishTransaction();
                        
                    } else if (type === 'paylater') {
                        // Paylater logic
                        this.paylater.use(amount);
                        // Record as transaction but marked as paylater method
                        const tx = new Transaction(Date.now(), desc, amount, 'expense', 'want', 'paylater');
                        this.wallet.transactions.unshift(tx);
                        this.finishTransaction();

                    } else if (type === 'expense') {
                        // FITUR UTAMA: REM IMPULSIF
                        if (category === 'want') {
                            if (this.impulseBrake.isImpulsive(amount)) {
                                // Tahan eksekusi, simpan state sementara, tampilkan Modal Rem
                                this.pendingImpulsiveTx = { amount, desc, category };
                                document.getElementById('modal-impulse').classList.remove('hidden');
                                return; // Keluar dari fungsi, tunggu response modal
                            } else {
                                this.impulseBrake.recordWant(amount);
                            }
                        }
                        
                        this.wallet.addExpense(amount, desc, category);
                        this.finishTransaction();
                    }
                } catch (error) {
                    this.showMessage("Gagal", error.message);
                }
            }

            finishTransaction() {
                this.updateDashboard();
                document.getElementById('form-transaction').reset();
                this.toggleCategoryField(); // Reset display
                this.showMessage("Sukses", "Transaksi berhasil dicatat!");
            }

            // --- Fitur Rem Impulsif (Callbacks dari Modal) ---
            cancelImpulsiveTransaction() {
                this.pendingImpulsiveTx = null; // Buang transaksi
                document.getElementById('modal-impulse').classList.add('hidden');
                document.getElementById('form-transaction').reset();
                this.showMessage("Bagus!", "Anda berhasil menahan diri dari belanja impulsif hari ini. Dompet Anda berterima kasih!");
            }

            forceImpulsiveTransaction() {
                const tx = this.pendingImpulsiveTx;
                document.getElementById('modal-impulse').classList.add('hidden');
                
                try {
                    this.wallet.addExpense(tx.amount, tx.desc, tx.category);
                    this.impulseBrake.recordWant(tx.amount); // Rekam meskipun minus
                    this.pendingImpulsiveTx = null;
                    this.finishTransaction();
                } catch (error) {
                    this.showMessage("Gagal", error.message);
                }
            }

            // --- Paylater Management ---
            openPaylaterModal() {
                document.getElementById('modal-paylater-debt').textContent = AppHelper.formatRupiah(this.paylater.debt);
                document.getElementById('input-set-due-day').value = this.paylater.dueDateDay;
                document.getElementById('modal-paylater').classList.remove('hidden');
            }

            openImpulseModal() {
                document.getElementById('input-set-impulse').value = this.impulseBrake.dailyBudget;
                document.getElementById('modal-impulse-setting').classList.remove('hidden');
            }

            updatePaylaterDueDate() {
                const dayVal = document.getElementById('input-set-due-day').value;
                try {
                    this.paylater.setDueDateDay(dayVal);
                    this.closeModals();
                    this.updateDashboard();
                    this.checkPaylaterDueAlert();
                    this.showMessage("Sukses", `Tanggal jatuh tempo Paylater berhasil diubah ke tanggal ${this.paylater.dueDateDay} setiap bulannya.`);
                } catch (error) {
                    this.showMessage("Gagal", error.message);
                }
            }

            updateImpulseBudget() {
                const budgetStr = document.getElementById('input-set-impulse').value;
                const newBudget = parseFloat(budgetStr);
                try {
                    this.impulseBrake.setDailyBudget(newBudget);
                    document.getElementById('input-set-impulse').value = '';
                    this.closeModals();
                    this.updateDashboard();
                    this.showMessage("Sukses", `Kuota harian "Keinginan" berhasil diubah menjadi ${AppHelper.formatRupiah(newBudget)}`);
                } catch (error) {
                    this.showMessage("Gagal", error.message);
                }
            }

            updatePaylaterLimit() {
                const limitStr = document.getElementById('input-set-limit').value;
                const newLimit = parseFloat(limitStr);
                if (isNaN(newLimit) || newLimit <= 0) {
                    this.showMessage("Error", "Limit tidak valid."); return;
                }
                try {
                    this.paylater.setLimit(newLimit);
                    document.getElementById('input-set-limit').value = '';
                    this.closeModals();
                    this.updateDashboard();
                    this.showMessage("Sukses", `Limit Paylater berhasil diubah menjadi ${AppHelper.formatRupiah(newLimit)}`);
                } catch (error) {
                    this.showMessage("Gagal", error.message);
                }
            }

            payPaylaterDebt() {
                const amount = parseFloat(document.getElementById('input-pay-debt').value);
                if (isNaN(amount) || amount <= 0) {
                    this.showMessage("Error", "Nominal bayar tidak valid."); return;
                }
                try {
                    // Pembayaran memotong saldo dompet utama
                    if (this.wallet.balance < amount) {
                        throw new Error("Saldo Utama tidak mencukupi untuk membayar tagihan ini.");
                    }
                    
                    this.paylater.pay(amount);
                    
                    // Rekam pengeluaran untuk bayar paylater di dompet
                    const tx = new Transaction(Date.now(), "Bayar Tagihan Paylater", amount, 'expense', 'need', 'wallet');
                    this.wallet.balance -= amount;
                    this.wallet.transactions.unshift(tx);

                    document.getElementById('input-pay-debt').value = '';
                    this.closeModals();
                    this.updateDashboard();
                    this.showMessage("Sukses", "Pembayaran Paylater berhasil.");
                } catch (error) {
                    this.showMessage("Gagal", error.message);
                }
            }

            // --- Modals UI ---
            showMessage(title, text) {
                document.getElementById('msg-title').textContent = title;
                document.getElementById('msg-body').textContent = text;
                document.getElementById('modal-message').classList.remove('hidden');
            }

            closeModals() {
                document.getElementById('modal-paylater').classList.add('hidden');
                document.getElementById('modal-impulse-setting').classList.add('hidden');
                document.getElementById('modal-message').classList.add('hidden');
                document.getElementById('modal-impulse').classList.add('hidden');
                document.getElementById('modal-due-reminder').classList.add('hidden');
            }
        }

        // Inisialisasi Aplikasi (EntryPoint)
        const uiController = new FinanceAppController();

