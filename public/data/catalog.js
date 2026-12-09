(function () {
  "use strict";

  const WHATSAPP_BOT_NUMBER = "628170100776";

  const REGION_CONFIGS = {
    ID: {
      code: "ID",
      flag: "🇮🇩",
      name: "Indonesia",
      currency: "IDR",
      symbol: "Rp",
      decimals: 0,
      lang: "id",
      qrisSupported: true,
      qrNetwork: "QRIS Nasional (GoPay, OVO, DANA, ShopeePay, Mobile Banking)",
    },
    MY: {
      code: "MY",
      flag: "🇲🇾",
      name: "Malaysia",
      currency: "MYR",
      symbol: "RM ",
      decimals: 2,
      lang: "en",
      qrisSupported: true,
      qrNetwork: "DuitNow QR (Touch n Go, Maybank MAE, CIMB, Public Bank)",
    },
    SG: {
      code: "SG",
      flag: "🇸🇬",
      name: "Singapore",
      currency: "SGD",
      symbol: "S$",
      decimals: 2,
      lang: "en",
      qrisSupported: true,
      qrNetwork: "NETS QR (DBS PayLah!, OCBC, UOB)",
    },
    TH: {
      code: "TH",
      flag: "🇹🇭",
      name: "Thailand",
      currency: "THB",
      symbol: "฿",
      decimals: 0,
      lang: "en",
      qrisSupported: true,
      qrNetwork: "PromptPay QR (K PLUS, SCB EASY, Krungthai NEXT, TrueMoney)",
    },
    CN: {
      code: "CN",
      flag: "🇨🇳",
      name: "China",
      currency: "CNY",
      symbol: "¥",
      decimals: 2,
      lang: "en",
      qrisSupported: true,
      qrNetwork: "Alipay / UnionPay QR (Alipay, China UnionPay, ICBC, Bank of Shanghai)",
    },
    KR: {
      code: "KR",
      flag: "🇰🇷",
      name: "South Korea",
      currency: "KRW",
      symbol: "₩",
      decimals: 0,
      lang: "en",
      qrisSupported: true,
      qrNetwork: "KR Cross-Border QR (KB Kookmin Bank, Woori Card)",
    },
    JP: {
      code: "JP",
      flag: "🇯🇵",
      name: "Japan",
      currency: "JPY",
      symbol: "¥",
      decimals: 0,
      lang: "en",
      qrisSupported: true,
      qrNetwork: "JPQR Global (Cross-Border)",
    },
    US: {
      code: "US",
      flag: "🌐",
      name: "Global / Non-QRIS",
      currency: "USD",
      symbol: "$",
      decimals: 2,
      lang: "en",
      qrisSupported: false,
      qrNetwork: "Not Supported",
    },
  };

  const CATEGORIES = [
    { id: "all", labelId: "Semua", labelEn: "All" },
    { id: "rank", labelId: "Ranks", labelEn: "Ranks" },
    { id: "bundle", labelId: "Bundles", labelEn: "Bundles" },
    { id: "pass", labelId: "Passes & Tickets", labelEn: "Passes & Tickets" },
    { id: "extra", labelId: "Boosts & Lainnya", labelEn: "Boosts & Extras" },
    { id: "pet", labelId: "Pets", labelEn: "Pets" },
    { id: "mount", labelId: "Mounts", labelEn: "Mounts" },
    { id: "hat", labelId: "Hats", labelEn: "Hats" },
    { id: "backbling", labelId: "Backblings", labelEn: "Backblings" },
    { id: "mm", labelId: "Murder Mystery", labelEn: "Murder Mystery" },
    { id: "costume", labelId: "Costumes", labelEn: "Costumes" },
  ];

  const LEGAL_CONTENT = {
    terms: {
      titleId: "Syarat & Ketentuan Layanan Zwush Store",
      titleEn: "Terms of Service — Zwush Store",
      htmlId: `
        <p><strong>1. Metode Pengiriman:</strong> Seluruh item (Rank, Bundle, Pet, Mount, Hat, Backbling, dan Costume) dikirim otomatis melalui fitur resmi <em>in-game Gift</em> pada server The Hive Minecraft Bedrock Edition setelah pembayaran terkonfirmasi.</p>
        <p><strong>2. Ketepatan Gamertag:</strong> Pembeli wajib memastikan Gamertag Bedrock diisi 100% sesuai (termasuk huruf besar/kecil dan spasi). Sistem tidak memvalidasi nama akun sebelum pengiriman dijalankan; hasil akhir ditentukan oleh sistem gifting The Hive (<em>success</em>, <em>player not found</em>, atau <em>already owned</em>).</p>
        <p><strong>3. Pembayaran QRIS &amp; Kode Unik:</strong> Tagihan QRIS wajib dibayar persis hingga 3 digit kode unik sebelum batas waktu 15 menit berakhir agar verifikasi berjalan otomatis. Untuk pembayaran lintas negara (QRIS Cross-Border), harga dikonversi ke IDR secara <em>real-time</em> dan kurs akhir mengikuti bank/e-wallet pembeli.</p>
        <p><strong>4. Ketersediaan &amp; Kemandirian Layanan:</strong> Ketersediaan item mengikuti store aktif The Hive (item event/musiman dapat tutup sewaktu-waktu). Zwush Store adalah layanan pihak ketiga independen dan tidak berafiliasi dengan Mojang Studios, Microsoft, maupun The Hive Games Ltd.</p>
      `,
      htmlEn: `
        <p><strong>1. Delivery Method:</strong> All items (Ranks, Bundles, Pets, Mounts, Hats, Backblings, and Costumes) are delivered automatically via the official <em>in-game Gift</em> feature on The Hive Minecraft Bedrock Edition once payment is confirmed.</p>
        <p><strong>2. Gamertag Accuracy:</strong> Buyers must enter an exact Bedrock Gamertag (including capitalization and spaces). The system does not pre-validate account names before gifting; final outcomes depend on The Hive gifting system (<em>success</em>, <em>player not found</em>, or <em>already owned</em>).</p>
        <p><strong>3. QRIS Payment &amp; Expiry:</strong> QRIS invoices must be paid with the exact unique nominal within the 15-minute window for automatic confirmation. Cross-Border QRIS invoices are converted to IDR in real time, and final exchange charges depend on your bank or e-wallet provider.</p>
        <p><strong>4. Catalog &amp; Independence:</strong> Item availability follows The Hive active in-game store (seasonal/event items may close anytime). Zwush Store is an independent third-party service and is not affiliated with Mojang Studios, Microsoft, or The Hive Games Ltd.</p>
      `,
    },
    privacy: {
      titleId: "Kebijakan Privasi",
      titleEn: "Privacy Policy",
      htmlId: `
        <p><strong>1. Tanpa Password Akun:</strong> Zwush Store tidak pernah meminta kata sandi, PIN, ataupun akses login akun Microsoft/Minecraft Anda.</p>
        <p><strong>2. Data yang Diproses:</strong> Kami hanya menyimpan Gamertag tujuan, Order ID, rincian item, nominal pembayaran transaksi berhasil, serta nomor WhatsApp opsional bila Anda ingin menerima struk otomatis. Preferensi tema, wilayah, dan riwayat singkat juga disimpan secara lokal di <code>localStorage</code> browser Anda.</p>
        <p><strong>3. Penghapusan Otomatis &amp; Anonimisasi:</strong> Pesanan yang dibatalkan atau kedaluwarsa tanpa pembayaran otomatis dihapus dari database kami. Pada tampilan <em>Live Ticker</em>, Gamertag ditampilkan tersamar (misal <code>Nay***26</code>) dan nomor WhatsApp tidak pernah dipublikasikan.</p>
      `,
      htmlEn: `
        <p><strong>1. No Account Credentials:</strong> Zwush Store never asks for your Microsoft or Minecraft account password, PIN, or login access.</p>
        <p><strong>2. Data Processed:</strong> We only store your target Gamertag, Order ID, item details, successful payment nominal, and an optional WhatsApp number if you request an automated receipt. Theme, region preferences, and local order history are stored in your browser's <code>localStorage</code>.</p>
        <p><strong>3. Auto-Deletion &amp; Masking:</strong> Cancelled or expired unpaid orders are automatically deleted from our database. Public Live Ticker entries show masked Gamertags (e.g., <code>Nay***26</code>), and WhatsApp numbers are never exposed publicly.</p>
      `,
    },
    refund: {
      titleId: "Kebijakan Refund & Garansi Pengiriman",
      titleEn: "Refund Policy & Delivery Guarantee",
      htmlId: `
        <p><strong>1. Transaksi Terkirim (SUCCESS):</strong> Pesanan yang sudah berstatus terkirim di The Hive bersifat final dan tidak dapat di-refund, termasuk jika terjadi salah ketik Gamertag yang ternyata dimiliki akun pemain lain.</p>
        <p><strong>2. Gagal Kirim (<em>Player Not Found</em> / <em>Already Owned</em>):</strong> Jika pengiriman gagal dengan status <em>player not found</em> atau <em>already owned</em> (token tidak terpakai), pembeli dapat memilih <strong>kirim ulang</strong> ke Gamertag/item pengganti yang benar atau mengajukan <strong>refund</strong> melalui admin WhatsApp.</p>
        <p><strong>3. Kendala Teknis Sistem:</strong> Jika pembayaran QRIS sudah terkonfirmasi namun sistem kami mengalami gangguan teknis yang menyebabkan gift gagal diproses, dana dikembalikan 100% atau dikirim ulang sesuai kesepakatan.</p>
        <p><strong>4. Salah Nominal / Bayar Lewat Batas Waktu:</strong> Klaim pembayaran manual akibat nominal tidak sesuai atau transfer setelah QRIS kedaluwarsa wajib menghubungi WhatsApp Support maksimal 1×24 jam dengan melampirkan Order ID dan bukti transfer QRIS.</p>
      `,
      htmlEn: `
        <p><strong>1. Delivered Orders (SUCCESS):</strong> Orders successfully delivered on The Hive are final and non-refundable, including typos where the gift was delivered to another existing player's account.</p>
        <p><strong>2. Delivery Rejected (<em>Player Not Found</em> / <em>Already Owned</em>):</strong> If gifting fails because the Gamertag was not found or the item is already owned (no gift token consumed), you may request either a <strong>resend</strong> to the corrected Gamertag/item or a <strong>full refund</strong> via WhatsApp support.</p>
        <p><strong>3. System Technical Error:</strong> If your QRIS payment is confirmed but our system fails to dispatch the gift due to a technical issue, you will receive a full refund or priority redelivery.</p>
        <p><strong>4. Wrong Amount / Expired Transfer:</strong> Claims for incorrect transfer amounts or payments sent after QRIS expiry must be reported via WhatsApp Support within 24 hours with your Order ID and QRIS payment receipt.</p>
      `,
    },
  };

  window.ZWUSH_DATA = {
    WHATSAPP_BOT_NUMBER,
    REGION_CONFIGS,
    CATEGORIES,
    LEGAL_CONTENT,
  };
})();
