import { useEffect, useMemo, useState } from 'react';
import { Camera, ChartNoAxesColumn, ChevronLeft, ChevronRight, CircleHelp, FileText, Pencil, Plus, Search, Store, Trash2, Wallet, X } from 'lucide-react';

type Item = { name: string; price: number };
type Receipt = { id: string; store: string; date: string; total: number; category: string; items: Item[] };
type View = 'ringkasan' | 'riwayat';
const key = 'warungscan.receipts.v1';
const categories = ['Bahan pokok', 'Sayur & buah', 'Makanan', 'Minuman', 'Lainnya'];
const money = (n: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n);
const today = () => new Date().toISOString().slice(0, 10);

function readReceipts(): Receipt[] {
  try { const data: unknown = JSON.parse(localStorage.getItem(key) ?? '[]'); return Array.isArray(data) ? data as Receipt[] : []; }
  catch { return []; }
}

export default function App() {
  const [showApp, setShowApp] = useState(location.hash === '#app');
  useEffect(() => { const update = () => setShowApp(location.hash === '#app'); addEventListener('hashchange', update); return () => removeEventListener('hashchange', update); }, []);
  return showApp ? <Dashboard/> : <Landing/>;
}

function Landing() {
  return <div className="landing-shell">
    <header className="landing-nav"><a className="brand" href="#landing"><span className="brand-mark"><Wallet size={21}/></span><span>Warung<span className="brand-accent">Scan</span></span></a><a className="landing-nav-link" href="#fitur">Lihat fitur</a><a className="primary landing-nav-cta" href="#app">Buka aplikasi</a></header>
    <main>
      <section className="landing-hero" id="landing"><div className="landing-copy"><p className="eyebrow">CATATAN BELANJA HARIAN</p><h1>Struk belanja, jadi catatan yang rapi.</h1><p>WarungScan membantu mencatat pengeluaran dari struk. Pindai foto, periksa hasil bacaan, lalu lihat total belanja per bulan.</p><a className="primary landing-main-cta" href="#app"><Camera size={18}/> Coba WarungScan</a><p className="landing-note">Foto diproses di perangkat. Catatan tersimpan lokal.</p></div><div className="landing-receipt" aria-label="Contoh ringkasan transaksi WarungScan"><div className="receipt-paper"><span>CATATAN BELANJA</span><strong>Warung Makmur</strong><small>27 Nov 2026 · Bahan pokok</small><hr/><div><span>Beras 5 kg</span><b>Rp 68.000</b></div><div><span>Minyak goreng</span><b>Rp 34.000</b></div><hr/><div className="receipt-total"><span>Total</span><b>Rp 102.000</b></div><small>Contoh tampilan, bukan transaksi tersimpan</small></div></div></section>
      <section className="landing-features" id="fitur"><div className="landing-section-head"><p className="eyebrow">YANG BISA DILAKUKAN</p><h2>Dari foto struk ke ringkasan bulanan</h2></div><div className="feature-main"><div><Camera size={24}/><h3>Pindai dan periksa</h3><p>Ambil foto atau pilih dari galeri. OCR ML Kit berjalan di Android, lalu toko, tanggal, dan total dapat diperiksa dan dikoreksi sebelum disimpan.</p></div><span className="feature-step">A</span></div><div className="feature-list"><article><FileText/><h3>Catat belanja</h3><p>Tambahkan transaksi dan barang secara manual, atau edit catatan kapan saja.</p></article><article><ChartNoAxesColumn/><h3>Lihat pengeluaran</h3><p>Kelompokkan total berdasarkan kategori dan pilih bulan yang ingin diperiksa.</p></article><article><Search/><h3>Cari riwayat</h3><p>Temukan transaksi berdasarkan toko, barang, atau kategori.</p></article></div></section>
      <section className="landing-privacy"><div><h2>Foto tetap di perangkat.</h2><p>Versi Android membaca foto secara lokal. Data transaksi juga tersimpan di perangkat. Sinkronisasi Cloudflare belum tersedia di aplikasi.</p></div><div className="privacy-mark"><Wallet size={28}/><span>Lokalnya dulu</span></div></section>
      <section className="landing-status" id="unduh"><h2>WarungScan untuk Android</h2><p>APK sudah ditandatangani dan siap dipasang. Berkas unduhan sedang disiapkan untuk hosting publik. Catatan transaksi tersimpan di perangkat; sinkronisasi akun dan cloud belum tersedia.</p></section>
    </main><footer className="landing-footer"><a className="brand" href="#landing"><span className="brand-mark"><Wallet size={18}/></span><span>Warung<span className="brand-accent">Scan</span></span></a><span>Catatan belanja sederhana, data di perangkat.</span></footer>
  </div>;
}

function Dashboard() {
  const [receipts, setReceipts] = useState<Receipt[]>(readReceipts);
  const [scanning, setScanning] = useState(false);
  const [view, setView] = useState<View>('ringkasan');
  const [query, setQuery] = useState('');
  const [month, setMonth] = useState(today().slice(0, 7));
  const [editing, setEditing] = useState<Receipt | null>(null);
  const [cameraError, setCameraError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => { localStorage.setItem(key, JSON.stringify(receipts)); }, [receipts]);

  const visible = useMemo(() => receipts.filter(r => r.date.startsWith(month) && `${r.store} ${r.category} ${r.items.map(i => i.name).join(' ')}`.toLocaleLowerCase('id').includes(query.toLocaleLowerCase('id'))).sort((a, b) => b.date.localeCompare(a.date)), [receipts, month, query]);
  const total = visible.reduce((sum, r) => sum + r.total, 0);
  const categoryTotals = Object.fromEntries(categories.map(c => [c, visible.filter(r => r.category === c).reduce((s, r) => s + r.total, 0)]));
  const maxCategory = Math.max(1, ...Object.values(categoryTotals));

  function save(receipt: Receipt) {
    setReceipts(current => current.some(r => r.id === receipt.id) ? current.map(r => r.id === receipt.id ? receipt : r) : [receipt, ...current]);
    setEditing(null);
    setNotice('Transaksi tersimpan di perangkat ini.');
  }

  async function scan(file?: File) {
    setCameraError('');
    if (!file) return;
    setScanning(true);
    let text = '';
    try {
      const { recognize } = await import('tesseract.js');
      text = (await recognize(file, 'ind+eng')).data.text;
      const lines = text.split('\n').map(x => x.trim()).filter(Boolean);
      const amounts = lines.flatMap(line => [...line.matchAll(/(?:Rp\s*)?([\d.]+)(?:,\d{2})?/gi)].map(m => Number(m[1].replaceAll('.', '')))).filter(n => n > 100);
      const store = lines.find(line => /[a-zA-Z]{3,}/.test(line) && !/total|alamat|telp|kasir|tanggal/i.test(line)) ?? '';
      setEditing({ id: crypto.randomUUID(), store, date: today(), total: amounts.length ? Math.max(...amounts) : 0, category: 'Lainnya', items: [] });
      setNotice(amounts.length ? 'Periksa hasil baca sebelum menyimpan.' : 'Teks terbaca. Isi total secara manual jika belum terdeteksi.');
    } catch { setCameraError('Pemindaian gagal. Pilih foto lain atau isi transaksi secara manual.'); }
    finally { setScanning(false); }
  }

  function remove(id: string) {
    if (window.confirm('Hapus transaksi ini?')) setReceipts(current => current.filter(r => r.id !== id));
  }

  return <div className="app-shell">
    <header className="topbar"><a className="brand" href="#utama" aria-label="WarungScan, beranda"><span className="brand-mark"><Wallet size={21}/></span><span>Warung<span className="brand-accent">Scan</span></span></a><span className="local-tag">Tersimpan di perangkat</span></header>
    <main id="utama" className="content">
      <div className="page-heading"><div><p className="eyebrow">CATATAN BELANJA</p><h1>{view === 'ringkasan' ? 'Belanja bulan ini' : 'Riwayat transaksi'}</h1><p className="subheading">Catat struk, cek kembali pengeluaran.</p></div><button className="primary scan-button" onClick={() => document.getElementById('receipt-file')?.click()}><Camera size={18}/> Pindai struk</button><input id="receipt-file" type="file" accept="image/*" capture="environment" hidden onChange={e => { void scan(e.target.files?.[0]); e.target.value = ''; }}/></div>
      {scanning && <div className="notice" role="status" aria-live="polite">Sedang membaca teks pada foto. Proses berlangsung di perangkat.</div>}{cameraError && <div className="notice error" role="alert">{cameraError}</div>}{notice && <div className="notice" role="status">{notice}<button aria-label="Tutup pemberitahuan" onClick={() => setNotice('')}><X size={16}/></button></div>}
      <div className="month-control"><button aria-label="Bulan sebelumnya" onClick={() => { const d = new Date(`${month}-02`); d.setMonth(d.getMonth() - 1); setMonth(d.toISOString().slice(0, 7)); }}><ChevronLeft/></button><label htmlFor="month">Periode</label><input id="month" type="month" value={month} onChange={e => setMonth(e.target.value)}/><button aria-label="Bulan berikutnya" onClick={() => { const d = new Date(`${month}-02`); d.setMonth(d.getMonth() + 1); setMonth(d.toISOString().slice(0, 7)); }}><ChevronRight/></button></div>
      <nav className="tabs" aria-label="Menu utama"><button className={view === 'ringkasan' ? 'selected' : ''} onClick={() => setView('ringkasan')}><ChartNoAxesColumn size={17}/> Ringkasan</button><button className={view === 'riwayat' ? 'selected' : ''} onClick={() => setView('riwayat')}><FileText size={17}/> Riwayat</button></nav>
      {view === 'ringkasan' ? <>
        <section className="total-panel" aria-label="Total pengeluaran"><div><span className="muted">Total tercatat</span><strong>{money(total)}</strong><span className="muted">{visible.length} transaksi pada periode ini</span></div><div className="panel-icon"><Wallet size={23}/></div></section>
        <section className="section"><div className="section-title"><div><h2>Pengeluaran per kategori</h2><p>Rincian dari transaksi yang tercatat</p></div></div><div className="category-list">{categories.map(category => <div className="category-row" key={category}><div className="category-label"><span>{category}</span><strong>{money(categoryTotals[category])}</strong></div><div className="track"><span style={{ width: `${Math.max(categoryTotals[category] ? 5 : 0, categoryTotals[category] / maxCategory * 100)}%` }}/></div></div>)}</div></section>
        <section className="section recent"><div className="section-title"><div><h2>Transaksi terbaru</h2><p>Belanja terakhir pada periode ini</p></div><button className="text-button" onClick={() => setView('riwayat')}>Lihat riwayat</button></div><ReceiptList rows={visible.slice(0, 4)} onEdit={setEditing} onDelete={remove} onAdd={() => setEditing(blankReceipt())}/></section>
      </> : <section className="section history"><div className="search-box"><Search size={18}/><label className="sr-only" htmlFor="search">Cari toko, barang, atau kategori</label><input id="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Cari toko atau nama barang"/></div><ReceiptList rows={visible} onEdit={setEditing} onDelete={remove} onAdd={() => setEditing(blankReceipt())}/></section>}
      <footer className="privacy"><CircleHelp size={16}/><p>Data tersimpan di browser perangkat ini. Foto struk tidak dikirim ke server.</p></footer>
    </main>
    {editing && <ReceiptForm receipt={editing} onClose={() => setEditing(null)} onSave={save} onScan={scan}/>}
  </div>;
}

function blankReceipt(): Receipt { return { id: crypto.randomUUID(), store: '', date: today(), total: 0, category: 'Lainnya', items: [] }; }
function ReceiptList({ rows, onEdit, onDelete, onAdd }: { rows: Receipt[]; onEdit: (r: Receipt) => void; onDelete: (id: string) => void; onAdd: () => void }) {
  if (!rows.length) return <div className="empty"><span className="empty-icon"><Store size={22}/></span><h3>Belum ada transaksi</h3><p>Tambahkan transaksi atau pindai struk untuk mulai mencatat.</p><button className="secondary" onClick={onAdd}><Plus size={17}/> Tambah transaksi</button></div>;
  return <div className="receipt-list">{rows.map(r => <article className="receipt-row" key={r.id}><div className="store-icon"><Store size={18}/></div><div className="receipt-info"><strong>{r.store || 'Toko belum diisi'}</strong><span>{new Date(`${r.date}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })} · {r.category}{r.items.length ? ` · ${r.items.length} barang` : ''}</span></div><strong className="receipt-price">{money(r.total)}</strong><button className="icon-button" aria-label={`Edit transaksi ${r.store || 'tanpa nama'}`} onClick={() => onEdit(r)}><Pencil size={16}/></button><button className="icon-button danger-icon" aria-label={`Hapus transaksi ${r.store || 'tanpa nama'}`} onClick={() => onDelete(r.id)}><Trash2 size={16}/></button></article>)}</div>;
}
function ReceiptForm({ receipt, onClose, onSave, onScan }: { receipt: Receipt; onClose: () => void; onSave: (r: Receipt) => void; onScan: (file?: File) => Promise<void> }) {
  const [form, setForm] = useState(receipt);
  const [itemName, setItemName] = useState('');
  const [itemPrice, setItemPrice] = useState('');
  const [error, setError] = useState('');
  const patch = (values: Partial<Receipt>) => setForm(current => ({ ...current, ...values }));
  return <div className="scrim" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}><section className="dialog" role="dialog" aria-modal="true" aria-labelledby="form-title"><div className="dialog-head"><div><p className="eyebrow">TRANSAKSI</p><h2 id="form-title">Periksa catatan belanja</h2></div><button className="icon-button" onClick={onClose} aria-label="Tutup formulir"><X/></button></div><form onSubmit={e => { e.preventDefault(); if (!form.store.trim() || !form.date || !Number.isSafeInteger(form.total) || form.total <= 0) { setError('Isi nama toko, tanggal, dan total lebih dari nol.'); return; } onSave({ ...form, store: form.store.trim() }); }}>
    <label>Nama toko<input autoFocus value={form.store} onChange={e => patch({ store: e.target.value })} maxLength={120} required/></label><div className="form-grid"><label>Tanggal<input type="date" value={form.date} onChange={e => patch({ date: e.target.value })} required/></label><label>Total (rupiah)<input type="number" min="1" step="1" value={form.total || ''} onChange={e => patch({ total: Number(e.target.value) })} required/></label></div><label>Kategori<select value={form.category} onChange={e => patch({ category: e.target.value })}>{categories.map(c => <option key={c}>{c}</option>)}</select></label>
    <fieldset className="items-field"><legend>Barang (opsional)</legend>{form.items.map((item, i) => <div className="item-edit" key={`${item.name}-${i}`}><span>{item.name}</span><strong>{money(item.price)}</strong><button type="button" className="icon-button" aria-label={`Hapus ${item.name}`} onClick={() => patch({ items: form.items.filter((_, index) => index !== i) })}><X size={15}/></button></div>)}<div className="add-item"><label>Nama barang<input value={itemName} onChange={e => setItemName(e.target.value)} maxLength={120}/></label><label>Harga<input type="number" min="0" step="1" value={itemPrice} onChange={e => setItemPrice(e.target.value)}/></label><button type="button" className="secondary add-item-button" aria-label="Tambahkan barang" onClick={() => { if (itemName.trim() && Number(itemPrice) > 0) { patch({ items: [...form.items, { name: itemName.trim(), price: Number(itemPrice) }] }); setItemName(''); setItemPrice(''); } }}><Plus size={17}/></button></div></fieldset>
    {error && <p className="form-error" role="alert">{error}</p>}<div className="dialog-actions"><label className="secondary file-action"><Camera size={17}/> Baca foto<input type="file" accept="image/*" capture="environment" onChange={e => { const file = e.target.files?.[0]; if (file) { onClose(); void onScan(file); } }}/></label><button type="button" className="secondary" onClick={onClose}>Batal</button><button type="submit" className="primary">Simpan catatan</button></div>
    </form></section></div>;
}
