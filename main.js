import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, collection, doc, addDoc, updateDoc, deleteDoc, onSnapshot, query, orderBy, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// ===== 1. FIREBASE QR - KHUSUS PENAMPUNG KODE QR / TRANSAKSI =====
const firebaseConfigQR = {
  apiKey: "AIzaSyA6I1Tvw61wzc6-2MVmcWXfZ17IwDYj7u4",
  authDomain: "rpl25-b6db4.firebaseapp.com",
  projectId: "rpl25-b6db4",
  storageBucket: "rpl25-b6db4.firebasestorage.app",
  messagingSenderId: "643920833293",
  appId: "1:643920833293:web:f5ac7fdc746e4e410d5e44"
};

// ===== 2. FIREBASE DATA - PENAMPUNG DATA SISANYA (MENU, STOK, DLL) =====
const firebaseConfig = {
  apiKey: "AIzaSyDYY9Lf3ykmYbelxDzB3gK3AdMqi1ygyhc",
  authDomain: "insan-cemerlang-1e0d1.firebaseapp.com",
  projectId: "insan-cemerlang-1e0d1",
  storageBucket: "insan-cemerlang-1e0d1.firebasestorage.app",
  messagingSenderId: "408649573711",
  appId: "1:408649573711:web:c58e9fb0d751757102513a",
  measurementId: "G-K96S0SX4VX"
};

// ===== 3. INISIALISASI 2 FIREBASE - WAJIB KASIH NAMA BEDA =====
const appQR = initializeApp(firebaseConfigQR, "qr");
const appData = initializeApp(firebaseConfig, "data");

// dbQR = hanya untuk transaksi / QR
const dbQR = getFirestore(appQR);
// db = untuk menu, stok, messages, dll
const db = getFirestore(appData);

const messagesCollection = collection(db, "messages");

// ===== HELPER - CEK #dummy, BUKAN .hidden =====
const $ = (id) => {
  const semua = document.querySelectorAll("#" + CSS.escape(id));
  if (!semua.length) return null;
  for (const el of semua) {
    if (!el.closest("#dummy")) return el;
  }
  return semua[0];
};
const on = (id, event, fn) => { const el = $(id); if (el) el.addEventListener(event, fn); };
const formatRupiah = (n) => "Rp" + Number(n || 0).toLocaleString("id-ID");
const escapeHtml = (s) => String(s || "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const isAdmin = location.pathname.includes("admin.html");

let semuaMenu = [];
let keranjang = {}; // {id: qty}
let transaksiAktifId = null;
let filterTanggalAktif = "";
let pendapatanPerHari = []; // [{tanggal, total, jumlah}]

function setPesan(teks, id = "pesan-utama") { const el = $(id); if (el) el.textContent = teks || ""; }

function tanggalDariTimestamp(ts) {
  try {
    if (!ts) return "-";
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    return d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" }) + " " + d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  } catch { return "-"; }
}

function tanggalKeyDariTimestamp(ts) {
  try {
    if (!ts) return "";
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  } catch { return ""; }
}

function formatTanggalKey(key) {
  if (!key) return "-";
  const [y, m, d] = key.split("-");
  const namaBulan = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  return d + " " + namaBulan[Number(m) - 1] + " " + y;
}

// ===== RENDER MENU KASIR - PAKAI db DATA =====
function stokBadge(stok) {
  if (stok <= 0) return '<span class="stok-badge stok-habis">HABIS</span>';
  if (stok <= 10) return `<span class="stok-badge stok-menipis">Sisa ${stok} • Menipis</span>`;
  return `<span class="stok-badge stok-aman">Sisa ${stok}</span>`;
}

function renderMenuKasir() {
  const grid = $("menu-grid");
  if (!grid) return;
  if (grid.closest("#dummy")) return;
  if (!semuaMenu.length) {
    grid.innerHTML = '<p class="muted">Belum ada menu. Tambah di Admin dulu.</p>';
    if ($("jumlah-menu")) $("jumlah-menu").textContent = "0 menu";
    return;
  }
  if ($("jumlah-menu")) $("jumlah-menu").textContent = semuaMenu.length + " menu";
  const totalStok = semuaMenu.reduce((a, m) => a + (Number(m.stok) || 0), 0);
  if ($("ringkasan-stok")) $("ringkasan-stok").textContent = `Total stok hari ini: ${totalStok} porsi • ${semuaMenu.length} menu`;

  grid.innerHTML = semuaMenu.map(m => {
    const habis = (Number(m.stok) || 0) <= 0;
    return `<article class="menu-card ${habis ? "habis" : ""}">
      ${m.gambar ? `<img src="${escapeHtml(m.gambar)}" alt="${escapeHtml(m.nama)}" onerror="this.style.display='none'">` : `<img src="background.jpg" alt="${escapeHtml(m.nama)}">`}
      <h3>${escapeHtml(m.nama)}</h3>
      <div class="price">${formatRupiah(m.harga)}</div>
      ${stokBadge(m.stok)}
      <div class="stok-awal-text">Stok awal: ${Number(m.stokAwal) || 0} ${escapeHtml(m.satuan || "Porsi")}</div>
      <div class="card-actions"><button class="btn-add" data-add="${m.id}" ${habis ? "disabled" : ""} type="button">${habis ? "Stok Habis" : "+ Tambah"}</button></div>
    </article>`;
  }).join("");

  grid.querySelectorAll("[data-add]").forEach(b => b.addEventListener("click", () => tambahKeranjang(b.dataset.add)));
}

// ===== RENDER MENU CRUD (ADMIN) - PAKAI db DATA =====
function renderMenuCrud() {
  const grid = $("menu-grid-crud");
  if (!grid) return;
  if (!semuaMenu.length) {
    grid.innerHTML = '<p class="muted">Belum ada menu.</p>';
    if ($("jumlah-menu-crud")) $("jumlah-menu-crud").textContent = "0 menu";
    return;
  }
  if ($("jumlah-menu-crud")) $("jumlah-menu-crud").textContent = semuaMenu.length + " menu";

  grid.innerHTML = semuaMenu.map(m => `
    <article class="menu-card ${(Number(m.stok) || 0) <= 0 ? "habis" : ""}">
      ${m.gambar ? `<img src="${escapeHtml(m.gambar)}" alt="${escapeHtml(m.nama)}" onerror="this.style.display='none'">` : `<img src="background.jpg" alt="${escapeHtml(m.nama)}">`}
      <h3>${escapeHtml(m.nama)}</h3>
      <div class="price">${formatRupiah(m.harga)}</div>
      ${stokBadge(m.stok)}
      <div class="stok-awal-text">Stok awal: ${Number(m.stokAwal) || 0} ${escapeHtml(m.satuan || "Porsi")}</div>
      <div class="stok-controls">
        <button data-stok-min="${m.id}" type="button">- Stok</button>
        <button data-stok-plus="${m.id}" type="button">+ Stok</button>
      </div>
      <div class="card-actions">
        <button class="btn-edit" data-edit="${m.id}" type="button">Edit</button>
        <button class="btn-delete" data-hapus="${m.id}" type="button">Hapus</button>
      </div>
    </article>`).join("");

  grid.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => mulaiEdit(b.dataset.edit)));
  grid.querySelectorAll("[data-hapus]").forEach(b => b.addEventListener("click", () => hapusMenu(b.dataset.hapus)));
  grid.querySelectorAll("[data-stok-plus]").forEach(b => b.addEventListener("click", () => ubahStok(b.dataset.stokPlus, 1)));
  grid.querySelectorAll("[data-stok-min]").forEach(b => b.addEventListener("click", () => ubahStok(b.dataset.stokMin, -1)));
}

// ===== KERANJANG =====
function tambahKeranjang(id) {
  const menu = semuaMenu.find(m => m.id === id);
  if (!menu) return;
  const qtySekarang = keranjang[id] || 0;
  if (qtySekarang + 1 > Number(menu.stok || 0)) {
    setPesan(`Stok ${menu.nama} tinggal ${menu.stok}.`);
    return;
  }
  keranjang[id] = qtySekarang + 1;
  renderKeranjang();
}

function renderKeranjang() {
  const wrap = $("daftar-keranjang");
  if (!wrap) return;
  if (wrap.closest("#dummy")) return;
  const ids = Object.keys(keranjang);
  if (!ids.length) {
    wrap.innerHTML = '<p class="muted">Belum ada menu dipilih.</p>';
    if ($("total-harga")) $("total-harga").textContent = "Rp0";
    if ($("btn-bayar")) $("btn-bayar").disabled = true;
    return;
  }
  let total = 0;
  wrap.innerHTML = ids.map(id => {
    const m = semuaMenu.find(x => x.id === id);
    if (!m) return "";
    const qty = keranjang[id];
    const sub = m.harga * qty;
    total += sub;
    return `<div class="cart-item"><span>${escapeHtml(m.nama)} x ${qty}</span><span>${formatRupiah(sub)} <button data-kurang="${id}" type="button">-</button><button data-tambah="${id}" type="button">+</button><button data-hapus-cart="${id}" type="button">x</button></span></div>`;
  }).join("");

  if ($("total-harga")) $("total-harga").textContent = formatRupiah(total);
  if ($("btn-bayar")) $("btn-bayar").disabled = false;

  wrap.querySelectorAll("[data-kurang]").forEach(b => b.addEventListener("click", () => {
    keranjang[b.dataset.kurang]--;
    if (keranjang[b.dataset.kurang] <= 0) delete keranjang[b.dataset.kurang];
    renderKeranjang();
  }));
  wrap.querySelectorAll("[data-tambah]").forEach(b => b.addEventListener("click", () => tambahKeranjang(b.dataset.tambah)));
  wrap.querySelectorAll("[data-hapus-cart]").forEach(b => b.addEventListener("click", () => {
    delete keranjang[b.dataset.hapusCart];
    renderKeranjang();
  }));
}

function hitungTotal() {
  return Object.keys(keranjang).reduce((t, id) => {
    const m = semuaMenu.find(x => x.id === id);
    return t + (m ? m.harga * keranjang[id] : 0);
  }, 0);
}

// ===== BAYAR / QR - PAKAI dbQR (FIREBASE QR) + FALLBACK API =====
async function buatTransaksi() {
  const total = hitungTotal();
  if (!total) { setPesan("Keranjang masih kosong."); return; }

  // JANGAN GAGAL kalau library QR belum ke-load, pakai fallback API gambar
  const pakaiFallback = (typeof window.QRCode === "undefined") || window.QR_FALLBACK;

  try {
    setPesan(pakaiFallback ? "Membuat QR (mode fallback)..." : "Membuat QR di Firebase QR...");
    const items = Object.keys(keranjang).map(id => {
      const m = semuaMenu.find(x => x.id === id);
      return { id: m.id, nama: m.nama, harga: m.harga, qty: keranjang[id] };
    });

    // SIMPAN TRANSAKSI KE FIREBASE QR (rpl25-b6db4)
    const ref = await addDoc(collection(dbQR, "transaksi"), {
      items,
      total,
      status: "pending",
      dibuatPada: serverTimestamp()
    });

    transaksiAktifId = ref.id;
    if ($("tx-id-display")) $("tx-id-display").textContent = ref.id;
    const qrSection = $("qr-section");
    if (qrSection) qrSection.classList.remove("hidden");

    // GAMBAR QR - 2 JALUR
    const canvas = $("qr-canvas");
    const qrImg = $("qr-img");
    if (!pakaiFallback && canvas) {
      // Jalur normal - pakai library QRCode
      canvas.style.display = "block";
      if (qrImg) qrImg.style.display = "none";
      const ctx = canvas.getContext("2d");
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      await window.QRCode.toCanvas(canvas, ref.id, { width: 180, margin: 1 });
    } else if (qrImg) {
      // Jalur fallback - pakai API gambar, tidak perlu library
      if (canvas) canvas.style.display = "none";
      qrImg.style.display = "block";
      qrImg.src = "https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=10&data=" + encodeURIComponent(ref.id);
      await new Promise((res) => { qrImg.onload = res; qrImg.onerror = res; setTimeout(res, 2000); });
    }

    if ($("status-box")) $("status-box").className = "status-box status-pending";
    if ($("status-teks")) $("status-teks").textContent = "Menunggu pembayaran...";
    setPesan("QR berhasil dibuat di Firebase QR.");

    // Kurangi stok di FIREBASE DATA (insan-cemerlang)
    for (const it of items) {
      const m = semuaMenu.find(x => x.id === it.id);
      if (m) await updateDoc(doc(db, "menu", m.id), { stok: Math.max(0, (Number(m.stok) || 0) - it.qty) });
    }

    keranjang = {};
    renderKeranjang();
    setTimeout(() => { $("qr-section")?.scrollIntoView({ behavior: "smooth" }); }, 100);

  } catch (e) {
    console.error(e);
    setPesan("Gagal buat QR: " + e.message + " - Cek Rules Firebase QR (rpl25-b6db4)!");
  }
}

async function tandaiLunas() {
  if (!transaksiAktifId) { setPesan("Belum ada transaksi aktif."); return; }
  try {
    // UPDATE STATUS DI FIREBASE QR
    await updateDoc(doc(dbQR, "transaksi", transaksiAktifId), { status: "paid" });
    if ($("status-box")) $("status-box").className = "status-box status-success";
    if ($("status-teks")) $("status-teks").textContent = "Pembayaran berhasil! Terima kasih.";
    setPesan("Pembayaran lunas.");
  } catch (e) {
    setPesan("Gagal tandai lunas: " + e.message);
  }
}

// ===== CRUD - PAKAI db DATA =====
async function simpanMenu(e) {
  if (e) e.preventDefault();
  if (!isAdmin) return; // cegah form dummy di index.html ikut jalan

  const nama = $("nama-menu")?.value.trim();
  const harga = Number($("harga-menu")?.value);
  const gambar = $("gambar-menu")?.value.trim() || "";
  const stok = Number($("stok-menu")?.value);
  const stokAwal = Number($("stok-awal-menu")?.value);
  const satuan = $("satuan-menu")?.value || "Porsi";
  const idEdit = $("menu-id")?.value || "";

  if (!nama || !harga || isNaN(stok) || isNaN(stokAwal)) {
    setPesan("Lengkapi semua field.", "pesan-menu");
    return;
  }

  try {
    if (idEdit) {
      await updateDoc(doc(db, "menu", idEdit), { nama, harga, gambar, stok, stokAwal, satuan });
      setPesan("Menu berhasil diupdate.", "pesan-menu");
    } else {
      await addDoc(collection(db, "menu"), { nama, harga, gambar, stok, stokAwal, satuan, dibuatPada: serverTimestamp() });
      setPesan("Menu berhasil ditambah. Sekarang bisa pindah ke Kasir.", "pesan-menu");
    }
    batalEdit();
  } catch (err) {
    console.error(err);
    setPesan("Gagal simpan: " + err.message, "pesan-menu");
  }
}

function mulaiEdit(id) {
  const m = semuaMenu.find(x => x.id === id);
  if (!m) return;
  $("menu-id").value = m.id;
  $("nama-menu").value = m.nama;
  $("harga-menu").value = m.harga;
  $("gambar-menu").value = m.gambar || "";
  $("stok-menu").value = m.stok;
  $("stok-awal-menu").value = m.stokAwal || m.stok;
  $("satuan-menu").value = m.satuan || "Porsi";
  if ($("simpan-menu")) $("simpan-menu").textContent = "Simpan Perubahan";
  if ($("batal-edit")) $("batal-edit").classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function batalEdit() {
  const f = $("form-menu");
  if (f) f.reset();
  if ($("menu-id")) $("menu-id").value = "";
  if ($("simpan-menu")) $("simpan-menu").textContent = "Tambah Menu";
  if ($("batal-edit")) $("batal-edit").classList.add("hidden");
}

async function hapusMenu(id) {
  const m = semuaMenu.find(x => x.id === id);
  if (!confirm(`Hapus menu "${m ? m.nama : id}"?`)) return;
  try {
    await deleteDoc(doc(db, "menu", id));
    setPesan("Menu dihapus.", "pesan-menu");
  } catch (e) {
    setPesan("Gagal hapus: " + e.message, "pesan-menu");
  }
}

async function ubahStok(id, delta) {
  const m = semuaMenu.find(x => x.id === id);
  if (!m) return;
  const baru = Math.max(0, (Number(m.stok) || 0) + delta);
  try { await updateDoc(doc(db, "menu", id), { stok: baru }); } catch (e) { console.error(e); }
}

async function resetStokHarian() {
  if (!confirm("Reset semua stok ke stok awal?")) return;
  try {
    for (const m of semuaMenu) await updateDoc(doc(db, "menu", m.id), { stok: Number(m.stokAwal) || 0 });
    setPesan("Stok berhasil direset ke stok awal.");
  } catch (e) {
    setPesan("Gagal reset stok: " + e.message);
  }
}

// ===== PENDAPATAN - DIBACA DARI dbQR (KARENA TRANSAKSI DI SANA) =====
function hitungPendapatanPerHari(list) {
  const map = {};
  list.forEach(t => {
    if (t.status !== "paid") return;
    const key = tanggalKeyDariTimestamp(t.dibuatPada);
    if (!key) return;
    if (!map[key]) map[key] = { tanggal: key, total: 0, jumlah: 0 };
    map[key].total += Number(t.total) || 0;
    map[key].jumlah++;
  });
  return Object.values(map);
}

function renderPendapatan() {
  const wrap = $("daftar-pendapatan");
  if (!wrap) return;
  let data = [...pendapatanPerHari];
  if (filterTanggalAktif) data = data.filter(d => d.tanggal === filterTanggalAktif);
  const sort = $("sort-pendapatan")?.value || "terbaru";
  if (sort === "terbaru") data.sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  if (sort === "terlama") data.sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  if (sort === "terbesar") data.sort((a, b) => b.total - a.total);
  if (sort === "terkecil") data.sort((a, b) => a.total - b.total);

  const totalSemua = data.reduce((s, d) => s + d.total, 0);
  if ($("total-pendapatan-hari")) $("total-pendapatan-hari").textContent = `Total ditampilkan: ${formatRupiah(totalSemua)} • ${data.length} hari`;
  if (!data.length) { wrap.innerHTML = '<p class="muted">Belum ada pendapatan.</p>'; return; }

  wrap.innerHTML = data.map(d => `<div class="pendapatan-item"><div><div class="pendapatan-tanggal">${formatTanggalKey(d.tanggal)}</div><div class="pendapatan-detail">${d.jumlah} transaksi lunas</div></div><div class="pendapatan-nominal">${formatRupiah(d.total)}</div></div>`).join("");
}

function renderRiwayatPendapatan(list) {
  const wrap = $("riwayat-pendapatan");
  if (!wrap) return;
  const lunas = list.filter(t => t.status === "paid");
  if (!lunas.length) { wrap.innerHTML = '<p class="muted">Belum ada transaksi lunas.</p>'; return; }
  wrap.innerHTML = lunas.slice(0, 20).map(t => `<div class="history-item"><span>${escapeHtml((t.items || []).map(i => i.nama + " x" + i.qty).join(", "))}<br><small class="muted">${tanggalDariTimestamp(t.dibuatPada)}</small></span><span><strong>${formatRupiah(t.total)}</strong> <span class="badge paid">LUNAS</span></span></div>`).join("");
}

function renderRiwayatKasir(list) {
  const wrap = $("riwayat-transaksi");
  if (!wrap) return;
  if (wrap.closest("#dummy")) return;
  if (!list.length) { wrap.innerHTML = '<p class="muted">Belum ada transaksi.</p>'; return; }
  wrap.innerHTML = list.slice(0, 10).map(t => `<div class="history-item"><span>${escapeHtml((t.items || []).map(i => i.nama + " x" + i.qty).join(", "))}<br><small class="muted">${tanggalDariTimestamp(t.dibuatPada)}</small></span><span><strong>${formatRupiah(t.total)}</strong> <span class="badge ${t.status === "paid" ? "paid" : ""}">${t.status === "paid" ? "LUNAS" : "PENDING"}</span></span></div>`).join("");
}

// ===== LISTENER - MENU DARI db DATA =====
onSnapshot(query(collection(db, "menu"), orderBy("dibuatPada", "asc")), (snap) => {
  semuaMenu = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  renderMenuKasir();
  renderMenuCrud();
  renderKeranjang();
}, (err) => {
  console.error(err);
  setPesan("Gagal memuat menu (Firebase DATA): " + err.message);
});

// ===== LISTENER - TRANSAKSI DARI dbQR =====
onSnapshot(query(collection(dbQR, "transaksi"), orderBy("dibuatPada", "desc")), (snap) => {
  const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  const totalLunas = list.filter(t => t.status === "paid").reduce((s, t) => s + (Number(t.total) || 0), 0);
  if ($("saldo-masuk")) $("saldo-masuk").textContent = formatRupiah(totalLunas);
  pendapatanPerHari = hitungPendapatanPerHari(list);
  renderPendapatan();
  renderRiwayatPendapatan(list);
  renderRiwayatKasir(list);

  if (transaksiAktifId) {
    const aktif = list.find(t => t.id === transaksiAktifId);
    if (aktif && aktif.status === "paid") {
      if ($("status-box")) $("status-box").className = "status-box status-success";
      if ($("status-teks")) $("status-teks").textContent = "Pembayaran berhasil! Terima kasih.";
      setPesan("Pembayaran lunas.");
      transaksiAktifId = null;
    }
  }
}, (err) => {
  console.error(err);
  setPesan("Gagal memuat transaksi (Firebase QR): " + err.message);
});

// ===== EVENT LISTENER - SEMUA PAKAI GUARD BIAR TIDAK ERROR =====
on("form-menu", "submit", simpanMenu);
on("batal-edit", "click", batalEdit);
on("btn-bayar", "click", buatTransaksi);
on("btn-tandai-lunas", "click", tandaiLunas);
on("btn-reset", "click", () => { keranjang = {}; renderKeranjang(); setPesan("Keranjang direset."); });
on("btn-reset-stok", "click", resetStokHarian);
on("btn-filter-hari", "click", () => { filterTanggalAktif = $("filter-tanggal")?.value || ""; renderPendapatan(); });
on("btn-reset-filter", "click", () => { filterTanggalAktif = ""; if ($("filter-tanggal")) $("filter-tanggal").value = ""; renderPendapatan(); });
on("sort-pendapatan", "change", renderPendapatan);

// ===== NAVIGASI KASIR <-> ADMIN - TOMBOL PAKSA PINDAH =====
on("btn-ke-kasir", "click", () => { window.location.href = "index.html"; });
on("btn-ke-admin", "click", () => { window.location.href = "admin.html"; });