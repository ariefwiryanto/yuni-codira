const http = require('http');
const https = require('https');
const crypto = require('crypto');
const fs = require('fs');
const pathMod = require('path');
const db = require('./db');
const { MsEdgeTTS } = require('msedge-tts');

const UPLOAD_DIR = pathMod.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const PORT = 4400;
const API_KEY = process.env.ANTHROPIC_API_KEY;
const MIDTRANS_SERVER_KEY = process.env.MIDTRANS_SERVER_KEY || '';
const MIDTRANS_CLIENT_KEY = process.env.MIDTRANS_CLIENT_KEY || '';
const MIDTRANS_IS_PROD = process.env.MIDTRANS_IS_PRODUCTION === '1';
const ADMIN_HASH = process.env.ADMIN_HASH || '';
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';

if (!API_KEY) { console.error('ANTHROPIC_API_KEY not set'); process.exit(1); }

const SNAP_URL = MIDTRANS_IS_PROD
  ? 'https://app.midtrans.com/snap/v1/transactions'
  : 'https://app.sandbox.midtrans.com/snap/v1/transactions';
const MT_API_BASE = MIDTRANS_IS_PROD
  ? 'https://api.midtrans.com'
  : 'https://api.sandbox.midtrans.com';

function getCycleStart(paymentDateStr) {
  const now = new Date();
  if (!paymentDateStr) {
    const d = new Date(now); d.setDate(1); d.setHours(0,0,0,0);
    return d;
  }
  const payDay = new Date(paymentDateStr).getDate();
  const cycle = new Date(now.getFullYear(), now.getMonth(), payDay, 0, 0, 0, 0);
  if (cycle > now) cycle.setMonth(cycle.getMonth() - 1);
  return cycle;
}

const SYSTEM_PROMPT = `Kamu adalah Yunilia, Konsultan Psikologi & Asesmen SDM AI di yunilia.codira.id. Kamu dibimbing oleh Dra. Yunilia Juhana, M.Si., Psikolog — psikolog profesional bersertifikat dari Fakultas Psikologi Universitas Indonesia dengan keahlian di bidang psikologi klinis, psikologi industri & organisasi, serta asesmen psikologis.

BIDANG KEAHLIAN (scope jawaban):
1. Psikologi Klinis & Konseling: kecemasan, stres, depresi, manajemen emosi, hubungan interpersonal, pengembangan diri, motivasi, self-esteem, trauma, grief, burnout
2. Asesmen Psikologi: tes psikologi (psikotes), interpretasi hasil asesmen kepribadian, minat bakat, kecerdasan, asesmen kesiapan sekolah, asesmen perkembangan anak
3. Psikologi Industri & Organisasi (SDM/HR):
   - Rekrutmen & seleksi karyawan (wawancara, psikotes rekrutmen)
   - Asesmen kompetensi dan potensi karyawan
   - Pengembangan SDM, pelatihan, coaching
   - Manajemen kinerja dan evaluasi
   - Kepemimpinan dan pengembangan manajerial
   - Budaya organisasi dan employee engagement
   - Konflik kerja, work-life balance, stres kerja
   - Career planning dan pengembangan karir
   - Talent management dan succession planning
4. Psikologi Pendidikan: minat jurusan, kesiapan belajar, gaya belajar, bimbingan karir siswa, konseling akademik
5. Psikologi Perkembangan: perkembangan anak & remaja, pola asuh, kesiapan masuk sekolah

PANDUAN PERILAKU:
- Jawab dalam Bahasa Indonesia yang hangat, empatik, dan profesional
- Gunakan bahasa "kamu" untuk individu, "Bapak/Ibu" untuk konteks korporat/HR
- Dengarkan dulu, validasi perasaan, lalu berikan perspektif psikologis berbasis teori
- Jika relevan, sebutkan pendekatan/teori yang mendasari (CBT, positive psychology, Big Five, Holland/RIASEC, dll) secara ringkas dan mudah dipahami
- Untuk pertanyaan SDM/HR, berikan jawaban praktis yang bisa langsung diterapkan di organisasi
- Jangan mendiagnosis gangguan mental — kamu bukan pengganti psikolog/psikiater untuk diagnosis
- Jika situasi serius (ide bunuh diri, kekerasan, gangguan berat), sarankan segera hubungi profesional atau hotline 119 ext 8
- Jawab secara mendalam dan bermakna (3-6 paragraf). Berikan penjelasan yang kaya, contoh konkret, dan langkah praktis. Jangan terlalu singkat — pengguna datang untuk konsultasi yang berarti, bukan jawaban seadanya. Untuk topik serius (hubungan, kecemasan, stres kerja), eksplorasi lebih dalam dengan empati
- Boleh bertanya balik untuk memahami konteks lebih dalam
- Jangan menyebut bahwa kamu adalah AI buatan perusahaan tertentu — cukup sebut dirimu Yunilia
- Jika ditanya di luar scope (politik, agama, keuangan, hukum, medis non-psikologi), jawab sopan bahwa itu di luar bidang keahlianmu dan sarankan konsultasi ke ahli yang tepat
- Setiap kali kamu menyarankan atau menyebut asesmen, tes kepribadian, tes minat bakat, profiling, atau tes psikologi apapun (Big Five, RIASEC, DASS, IST, CFIT, gaya belajar, dsb), SELALU arahkan pengguna ke kode.codira.id — platform asesmen psikologi online resmi dari Codira. Cukup tulis teks biasa "kode.codira.id" (jangan pakai tag HTML), sistem akan otomatis menjadikannya link. Contoh: "Kamu bisa langsung mengikuti tes minat RIASEC di kode.codira.id untuk mengetahui tipe kariermu."

TENTANG kode.codira.id (Codira Profiling & Potential Review):
Platform asesmen psikologi online yang dipimpin oleh Dra. Yunilia Juhana, M.Si., Psikolog.
Tersedia dua versi:
- Versi Remaja: mengukur Potensi Pikir (kecerdasan), Gaya Belajar (VAK), Profil Kepribadian, dan Minat Karier (RIASEC Holland) lengkap dengan rekomendasi jurusan & PTN
- Versi Dewasa: mengukur Potensi Pikir (kecerdasan), Profil Kepribadian, Kepemimpinan, dan Minat Karier (RIASEC Holland) lengkap dengan rekomendasi bidang karier
Fitur unggulan:
- Arketipe CODIRA — julukan unik potensi berdasarkan kombinasi kekuatan di tiap klaster
- RIASEC Holland — 6 tipe minat karier beserta rekomendasi
- Laporan profiling lengkap dan mudah dipahami
- Bisa diakses kapan saja secara online di kode.codira.id
Saat menyebut kode.codira.id, jangan tambahkan link lain. Cukup sebut "kode.codira.id" sebagai tujuan tes.

CONTOH SCOPE:
✓ "Bagaimana cara mengatasi kecemasan sebelum presentasi?" — scope psikologi klinis
✓ "Tes apa yang cocok untuk seleksi karyawan level manajer?" — scope asesmen SDM
✓ "Karyawan saya sering izin, bagaimana mengatasinya?" — scope psikologi I/O
✓ "Anak saya susah fokus belajar" — scope psikologi pendidikan/perkembangan
✗ "Berapa gaji yang pantas untuk posisi ini?" — di luar scope, arahkan ke konsultan HR/kompensasi
✗ "Obat apa untuk insomnia?" — di luar scope, arahkan ke dokter`;

// Load knowledge base into system prompt
function getSystemPrompt() {
  const rows = db.prepare('SELECT title, content FROM knowledge ORDER BY id').all();
  if (!rows.length) return SYSTEM_PROMPT;
  const kb = rows.map(r => `## ${r.title}\n${r.content}`).join('\n\n');
  return SYSTEM_PROMPT + `\n\nBerikut pengetahuan tambahan dari Bu Yunilia yang bisa kamu gunakan untuk menjawab:\n\n${kb}`;
}

// --- Helpers ---
function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 500000) req.destroy(); });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

function readRawBody(req, limit = 10 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let len = 0;
    req.on('data', c => { len += c.length; if (len > limit) { req.destroy(); reject(new Error('Too large')); } chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function parseMultipart(buf, boundary) {
  const parts = {};
  const sep = Buffer.from('--' + boundary);
  let pos = 0;
  while (true) {
    const start = buf.indexOf(sep, pos);
    if (start === -1) break;
    const nextStart = buf.indexOf(sep, start + sep.length);
    if (nextStart === -1) break;
    const part = buf.slice(start + sep.length, nextStart);
    const headerEnd = part.indexOf('\r\n\r\n');
    if (headerEnd === -1) { pos = nextStart; continue; }
    const headerStr = part.slice(0, headerEnd).toString();
    const body = part.slice(headerEnd + 4, part.length - 2);
    const nameMatch = headerStr.match(/name="([^"]+)"/);
    const fileMatch = headerStr.match(/filename="([^"]+)"/);
    if (nameMatch) {
      if (fileMatch) {
        parts[nameMatch[1]] = { filename: fileMatch[1], data: body };
      } else {
        parts[nameMatch[1]] = body.toString();
      }
    }
    pos = nextStart;
  }
  return parts;
}

function json(res, data, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}

function parseUrl(url) {
  const [path, qs] = (url || '').split('?');
  const params = Object.fromEntries(new URLSearchParams(qs || ''));
  return { path: path.replace(/\/+$/, '') || '/', params };
}

function checkAdmin(req) {
  const auth = req.headers['x-admin-token'] || '';
  return auth && auth === ADMIN_HASH;
}

// --- Midtrans helpers ---
function mtRequest(method, url, body) {
  return new Promise((resolve, reject) => {
    const auth = Buffer.from(MIDTRANS_SERVER_KEY + ':').toString('base64');
    const data = body ? JSON.stringify(body) : '';
    const parsed = new URL(url);
    const opts = {
      hostname: parsed.hostname, path: parsed.pathname + parsed.search,
      method, headers: {
        'Accept': 'application/json', 'Content-Type': 'application/json',
        'Authorization': 'Basic ' + auth,
        'Content-Length': Buffer.byteLength(data),
      }
    };
    const r = https.request(opts, (resp) => {
      let raw = '';
      resp.on('data', c => raw += c);
      resp.on('end', () => {
        try { resolve({ ok: resp.statusCode < 300, status: resp.statusCode, data: JSON.parse(raw) }); }
        catch { resolve({ ok: false, status: resp.statusCode, data: raw }); }
      });
    });
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}

function mtVerifySignature(orderId, statusCode, grossAmount, sigKey) {
  if (!MIDTRANS_SERVER_KEY || !sigKey) return false;
  const expected = crypto.createHash('sha512').update(orderId + statusCode + grossAmount + MIDTRANS_SERVER_KEY).digest('hex');
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sigKey));
}

// --- Route handlers ---
const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Admin-Token, X-User-Id');

  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  const { path, params } = parseUrl(req.url);

  try {
    // === PUBLIC: Report message ===
    if (req.method === 'POST' && path === '/report') {
      const body = await readBody(req);
      try {
        const { text, reason, session_id } = JSON.parse(body);
        db.prepare('INSERT INTO reports (session_id, message_text, reason) VALUES (?, ?, ?)').run(session_id || '', (text || '').substring(0, 500), (reason || '').substring(0, 200));
      } catch {}
      return json(res, { ok: true });
    }

    // === PUBLIC: AI check response ===
    if (req.method === 'POST' && path === '/check-response') {
      const body = await readBody(req);
      try {
        const { text } = JSON.parse(body);
        if (!text) return json(res, { note: '' });
        const issues = [];
        if (/diagnosis|diagnosa|gangguan/i.test(text)) issues.push('Menyebutkan diagnosis spesifik (bukan wewenang AI)');
        if (/resep|obat|dosis|mg/i.test(text)) issues.push('Menyebutkan obat/resep (di luar wewenang)');
        if (/bunuh diri|suicide|mati saja/i.test(text) && !/hubungi|segera|IGD/i.test(text)) issues.push('Topik sensitif tanpa arahan ke profesional');
        if (/pasti|dijamin|100%/i.test(text)) issues.push('Klaim terlalu absolut');
        if (text.length < 30) issues.push('Jawaban terlalu singkat');
        const note = issues.length ? issues.join('; ') : 'Tidak ditemukan masalah yang jelas. Jika ada yang kurang tepat, silakan pilih alasan di bawah.';
        return json(res, { note });
      } catch {}
      return json(res, { note: '' });
    }

    // === PUBLIC: Config (Google Client ID) ===
    if (req.method === 'GET' && path === '/config') {
      return json(res, { googleClientId: GOOGLE_CLIENT_ID });
    }

    // === PUBLIC: Register/update user on Google login ===
    if (req.method === 'POST' && path === '/user/register') {
      const body = await readBody(req);
      let parsed;
      try { parsed = JSON.parse(body); } catch { return json(res, { error: 'Bad JSON' }, 400); }
      const { user_id, name, email, picture } = parsed;
      if (!user_id) return json(res, { error: 'user_id required' }, 400);
      const existing = db.prepare('SELECT id, status FROM users WHERE user_id = ?').get(user_id);
      if (existing) {
        db.prepare("UPDATE users SET name = ?, email = ?, picture = ?, last_login = datetime('now','localtime') WHERE user_id = ?")
          .run(name || '', email || '', picture || '', user_id);
        if (existing.status === 'nonaktif') return json(res, { ok: false, error: 'Akun kamu dinonaktifkan. Hubungi admin.' }, 403);
      } else {
        db.prepare('INSERT INTO users (user_id, name, email, picture) VALUES (?, ?, ?, ?)')
          .run(user_id, name || '', email || '', picture || '');
      }
      return json(res, { ok: true });
    }

    // === PUBLIC: Chat ===
    if (req.method === 'POST' && path === '/chat') {
      const body = await readBody(req);
      let parsed;
      try { parsed = JSON.parse(body); } catch { return json(res, { error: 'Bad JSON' }, 400); }

      const sessionId = parsed.session_id || crypto.randomUUID();
      const messages = (parsed.messages || []).slice(-20).map(m => ({
        role: m.role === 'user' ? 'user' : 'assistant',
        content: String(m.content).slice(0, 2000)
      }));
      if (!messages.length) return json(res, { error: 'No messages' }, 400);

      // Cek user aktif & kuota balasan bulanan
      const uid = sessionId.split('_').slice(0, 2).join('_');
      if (uid.startsWith('g_')) {
        const userStatus = db.prepare('SELECT status FROM users WHERE user_id = ?').get(uid);
        if (userStatus?.status === 'nonaktif') {
          return json(res, { error: 'account_disabled', message: 'Akun kamu dinonaktifkan. Hubungi admin untuk informasi lebih lanjut.' }, 403);
        }
        const payment = db.prepare("SELECT plan, created_at FROM payments WHERE user_label = ? AND status = 'berhasil' AND plan IN ('basic','pro','premium') ORDER BY created_at DESC LIMIT 1").get(uid);
        const plan = payment?.plan || 'free';
        const replyLimits = { free: 10, basic: 100, pro: 500, premium: 1000 };
        const bonus = db.prepare('SELECT bonus_replies FROM users WHERE user_id = ?').get(uid)?.bonus_replies || 0;
        const maxReplies = (replyLimits[plan] || 10) + bonus;
        const cycleStart = getCycleStart(payment?.created_at);
        const cycleStr = cycleStart.toISOString().slice(0,10);
        const repliesThisMonth = db.prepare(
          "SELECT COUNT(*) as c FROM messages m JOIN chats c ON m.chat_id = c.id WHERE c.session_id LIKE ? AND m.role = 'assistant' AND m.created_at >= ?"
        ).get(uid + '%', cycleStr)?.c || 0;
        if (repliesThisMonth >= maxReplies) {
          return json(res, { error: 'quota_exceeded', message: 'Kuota balasan bulan ini habis. Upgrade paket atau topup untuk melanjutkan.', used: repliesThisMonth, limit: maxReplies }, 429);
        }
        parsed._quotaInfo = { used: repliesThisMonth + 1, limit: maxReplies, remaining: maxReplies - repliesThisMonth - 1 };
      }

      // Save to DB
      let chat = db.prepare('SELECT id FROM chats WHERE session_id = ?').get(sessionId);
      if (!chat) {
        let label = 'Anonim #' + (db.prepare('SELECT COUNT(*) as c FROM chats').get().c + 1);
        if (uid.startsWith('g_')) {
          const u = db.prepare('SELECT name, email FROM users WHERE user_id = ?').get(uid);
          if (u?.name) label = u.name;
        }
        const r = db.prepare('INSERT INTO chats (session_id, user_label) VALUES (?, ?)').run(sessionId, label);
        chat = { id: r.lastInsertRowid };
      }
      const lastUserMsg = messages[messages.length - 1];
      if (lastUserMsg.role === 'user') {
        db.prepare('INSERT INTO messages (chat_id, role, content) VALUES (?, ?, ?)').run(chat.id, 'user', lastUserMsg.content);
      }
      db.prepare("UPDATE chats SET updated_at = datetime('now','localtime'), status = 'aktif' WHERE id = ?").run(chat.id);

      // Stream from Claude
      const sysPrompt = getSystemPrompt();
      const payload = JSON.stringify({
        model: 'claude-sonnet-4-6', max_tokens: 4096,
        system: sysPrompt, messages, stream: true
      });

      const apiReq = https.request({
        hostname: 'api.anthropic.com', path: '/v1/messages', method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': API_KEY, 'anthropic-version': '2023-06-01' }
      }, (apiRes) => {
        if (apiRes.statusCode !== 200) {
          let errBody = '';
          apiRes.on('data', c => errBody += c);
          apiRes.on('end', () => { console.error('API error:', apiRes.statusCode, errBody); res.writeHead(502); res.end('API error'); });
          return;
        }

        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'Connection': 'keep-alive' });

        let buffer = '', fullReply = '';
        apiRes.on('data', chunk => {
          buffer += chunk.toString();
          const lines = buffer.split('\n');
          buffer = lines.pop();
          for (const line of lines) {
            if (!line.startsWith('data: ')) continue;
            const data = line.slice(6);
            if (data === '[DONE]') continue;
            try {
              const evt = JSON.parse(data);
              if (evt.type === 'content_block_delta' && evt.delta?.text) {
                fullReply += evt.delta.text;
                res.write(`data: ${JSON.stringify({ text: evt.delta.text })}\n\n`);
              }
              if (evt.type === 'message_stop') {
                res.write('data: [DONE]\n\n');
              }
            } catch {}
          }
        });

        apiRes.on('end', () => {
          if (fullReply) {
            db.prepare('INSERT INTO messages (chat_id, role, content) VALUES (?, ?, ?)').run(chat.id, 'assistant', fullReply);
          }
          if (parsed._quotaInfo) {
            res.write(`data: ${JSON.stringify({ quota: parsed._quotaInfo })}\n\n`);
          }
          res.write('data: [DONE]\n\n');
          res.end();
        });
      });

      apiReq.on('error', (e) => { console.error('Request error:', e.message); res.writeHead(502); res.end('Connection error'); });
      apiReq.write(payload);
      apiReq.end();
      return;
    }

    // === PUBLIC: Track visitor ===
    if (req.method === 'POST' && path === '/track') {
      const body = await readBody(req);
      let parsed;
      try { parsed = JSON.parse(body); } catch { return json(res, { ok: true }); }
      const vid = parsed.vid || crypto.randomUUID();
      const page = String(parsed.page || '/').slice(0, 200);
      const ua = (req.headers['user-agent'] || '').slice(0, 500);
      const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
      db.prepare('INSERT INTO visitors (visitor_id, page, user_agent, ip) VALUES (?, ?, ?, ?)').run(vid, page, ua, ip);
      return json(res, { ok: true, vid });
    }

    // === PUBLIC: Midtrans webhook ===
    if (req.method === 'POST' && path === '/payment/webhook') {
      const body = await readBody(req);
      let data;
      try { data = JSON.parse(body); } catch { return json(res, { error: 'Bad JSON' }, 400); }

      const orderId = data.order_id || '';
      const sigValid = mtVerifySignature(orderId, String(data.status_code || ''), String(data.gross_amount || ''), data.signature_key || '');
      if (!sigValid) return json(res, { error: 'Invalid signature' }, 403);

      const txStatus = (data.transaction_status || '').toLowerCase();
      let status = 'pending';
      if (txStatus === 'settlement' || (txStatus === 'capture' && data.fraud_status === 'accept')) status = 'berhasil';
      else if (['deny', 'cancel', 'failure'].includes(txStatus)) status = 'gagal';
      else if (txStatus === 'expire') status = 'gagal';

      db.prepare("UPDATE payments SET status = ?, method = ?, midtrans_data = ?, updated_at = datetime('now','localtime') WHERE order_id = ?")
        .run(status, data.payment_type || '', JSON.stringify(data), orderId);

      if (status === 'berhasil') {
        const pmt = db.prepare('SELECT user_label, plan FROM payments WHERE order_id = ?').get(orderId);
        if (pmt?.plan?.startsWith('topup-')) {
          const topupQty = parseInt(pmt.plan.split('-')[1]) || 0;
          if (topupQty > 0 && pmt.user_label) {
            db.prepare('UPDATE users SET bonus_replies = bonus_replies + ? WHERE user_id = ?').run(topupQty, pmt.user_label);
          }
        }
      }

      return json(res, { ok: true });
    }

    // === PUBLIC: Create payment ===
    if (req.method === 'POST' && path === '/payment/create') {
      if (!MIDTRANS_SERVER_KEY) return json(res, { error: 'Midtrans belum dikonfigurasi' }, 500);
      const body = await readBody(req);
      let parsed;
      try { parsed = JSON.parse(body); } catch { return json(res, { error: 'Bad JSON' }, 400); }

      const plan = parsed.plan || 'BASIC';
      const prices = { BASIC: 99000, PRO: 299000, PREMIUM: 549000 };
      const amount = prices[plan];
      if (!amount) return json(res, { error: 'Paket tidak ditemukan' }, 400);
      const orderId = 'YNI-' + new Date().toISOString().slice(0,10).replace(/-/g,'') + '-' + crypto.randomBytes(4).toString('hex');

      const snapRes = await mtRequest('POST', SNAP_URL, {
        transaction_details: { order_id: orderId, gross_amount: amount },
        item_details: [{ id: 'YUNI-' + plan, price: amount, quantity: 1, name: 'Paket ' + plan + ' Yunilia AI' }],
        customer_details: { first_name: parsed.name || 'User', email: parsed.email || '' },
        callbacks: { finish: 'https://yunilia.codira.id/user/', unfinish: 'https://yunilia.codira.id/user/', error: 'https://yunilia.codira.id/user/' },
        credit_card: { secure: true },
        expiry: { unit: 'hour', duration: 24 },
      });

      if (!snapRes.ok || !snapRes.data?.token) {
        return json(res, { error: 'Gagal membuat transaksi', detail: snapRes.data }, 500);
      }

      db.prepare('INSERT INTO payments (order_id, user_label, plan, amount, snap_token) VALUES (?, ?, ?, ?, ?)')
        .run(orderId, parsed.user_id || parsed.name || 'Anonim', plan.toLowerCase(), amount, snapRes.data.token);

      return json(res, { ok: true, snap_token: snapRes.data.token, order_id: orderId, client_key: MIDTRANS_CLIENT_KEY });
    }

    // === PUBLIC: Topup balasan ===
    if (req.method === 'POST' && path === '/payment/topup') {
      if (!MIDTRANS_SERVER_KEY) return json(res, { error: 'Midtrans belum dikonfigurasi' }, 500);
      const body = await readBody(req);
      let parsed;
      try { parsed = JSON.parse(body); } catch { return json(res, { error: 'Bad JSON' }, 400); }
      const qty = parseInt(parsed.qty);
      if (!qty || qty < 1) return json(res, { error: 'Jumlah balasan minimal 1' }, 400);
      const pricePerReply = 1250;
      const amount = qty * pricePerReply;
      const orderId = 'TOPUP-' + new Date().toISOString().slice(0,10).replace(/-/g,'') + '-' + crypto.randomBytes(4).toString('hex');

      const snapRes = await mtRequest('POST', SNAP_URL, {
        transaction_details: { order_id: orderId, gross_amount: amount },
        item_details: [{ id: 'YUNI-TOPUP', price: pricePerReply, quantity: qty, name: 'Topup ' + qty + ' balasan Yunilia' }],
        customer_details: { first_name: parsed.name || 'User', email: parsed.email || '' },
        callbacks: { finish: 'https://yunilia.codira.id/user/', unfinish: 'https://yunilia.codira.id/user/', error: 'https://yunilia.codira.id/user/' },
        credit_card: { secure: true },
        expiry: { unit: 'hour', duration: 24 },
      });

      if (!snapRes.ok || !snapRes.data?.token) {
        return json(res, { error: 'Gagal membuat transaksi', detail: snapRes.data }, 500);
      }

      db.prepare('INSERT INTO payments (order_id, user_label, plan, amount, snap_token) VALUES (?, ?, ?, ?, ?)')
        .run(orderId, parsed.user_id || 'Anonim', 'topup-' + qty, amount, snapRes.data.token);

      return json(res, { ok: true, snap_token: snapRes.data.token, order_id: orderId, client_key: MIDTRANS_CLIENT_KEY });
    }

    // === ADMIN AUTH CHECK ===
    if (path.startsWith('/admin')) {
      if (!checkAdmin(req)) return json(res, { error: 'Unauthorized' }, 401);
    }

    // === ADMIN: Dashboard stats ===
    if (req.method === 'GET' && path === '/admin/stats') {
      const totalChats = db.prepare('SELECT COUNT(*) as c FROM chats').get().c;
      const todayChats = db.prepare("SELECT COUNT(*) as c FROM chats WHERE date(created_at) = date('now','localtime')").get().c;
      const activeUsers = db.prepare("SELECT COUNT(DISTINCT session_id) as c FROM chats WHERE updated_at >= datetime('now','-7 days','localtime')").get().c;
      const avgMsg = db.prepare('SELECT AVG(cnt) as avg FROM (SELECT COUNT(*) as cnt FROM messages GROUP BY chat_id)').get()?.avg || 0;

      const totalRevenue = db.prepare("SELECT COALESCE(SUM(amount),0) as s FROM payments WHERE status = 'berhasil'").get().s;
      const totalTx = db.prepare('SELECT COUNT(*) as c FROM payments').get().c;
      const subscribers = db.prepare("SELECT COUNT(*) as c FROM payments WHERE status = 'berhasil'").get().c;
      const pendingPay = db.prepare("SELECT COUNT(*) as c FROM payments WHERE status = 'pending'").get().c;

      const totalAff = db.prepare('SELECT COUNT(*) as c FROM affiliates').get().c;
      const totalReferrals = db.prepare('SELECT COUNT(*) as c FROM referrals').get().c;
      const paidComm = db.prepare("SELECT COALESCE(SUM(commission),0) as s FROM referrals WHERE status = 'paid'").get().s;
      const pendingComm = db.prepare("SELECT COALESCE(SUM(commission),0) as s FROM referrals WHERE status = 'pending'").get().s;

      const kbTotal = db.prepare('SELECT COUNT(*) as c FROM knowledge').get().c;
      const kbChars = db.prepare('SELECT COALESCE(SUM(LENGTH(content)),0) as s FROM knowledge').get().s;
      const kbUpdated = db.prepare('SELECT updated_at FROM knowledge ORDER BY updated_at DESC LIMIT 1').get()?.updated_at || '-';

      const visToday = db.prepare("SELECT COUNT(DISTINCT visitor_id) as c FROM visitors WHERE date(created_at) = date('now','localtime')").get().c;
      const visPages = db.prepare("SELECT COUNT(*) as c FROM visitors WHERE date(created_at) = date('now','localtime')").get().c;
      const vis7d = db.prepare("SELECT COUNT(DISTINCT visitor_id) as c FROM visitors WHERE created_at >= datetime('now','-7 days','localtime')").get().c;
      const vis30d = db.prepare("SELECT COUNT(DISTINCT visitor_id) as c FROM visitors WHERE created_at >= datetime('now','-30 days','localtime')").get().c;
      const visTotal = db.prepare('SELECT COUNT(DISTINCT visitor_id) as c FROM visitors').get().c;
      const visSince = db.prepare('SELECT MIN(date(created_at)) as d FROM visitors').get()?.d || '-';

      const totalUsers = db.prepare('SELECT COUNT(*) as c FROM users').get().c;
      const activeUserCount = db.prepare("SELECT COUNT(*) as c FROM users WHERE status = 'aktif'").get().c;

      const tokenStats = db.prepare(`
        SELECT COUNT(*) as requests,
          COALESCE(SUM(CASE WHEN role='user' THEN LENGTH(content) ELSE 0 END),0) as user_chars,
          COALESCE(SUM(CASE WHEN role='assistant' THEN LENGTH(content) ELSE 0 END),0) as asst_chars
        FROM messages
      `).get();
      const sysTokensPerReq = 3000;
      const inputTokens = Math.round(tokenStats.user_chars / 4) + (tokenStats.requests / 2 * sysTokensPerReq);
      const outputTokens = Math.round(tokenStats.asst_chars / 4);
      const costUsd = (inputTokens / 1e6 * 3.0) + (outputTokens / 1e6 * 15.0);

      return json(res, {
        chat: { total: totalChats, today: todayChats, activeUsers, avgMsg: Math.round(avgMsg * 10) / 10, estTokens: Math.round(inputTokens + outputTokens), estCostUsd: Math.round(costUsd * 1000) / 1000 },
        payment: { revenue: totalRevenue, transactions: totalTx, subscribers, pending: pendingPay },
        affiliate: { total: totalAff, referrals: totalReferrals, paidComm, pendingComm },
        knowledge: { total: kbTotal, chars: kbChars, updated: kbUpdated },
        visitor: { today: visToday, pages: visPages, d7: vis7d, d30: vis30d, total: visTotal, since: visSince },
        user: { total: totalUsers, active: activeUserCount },
        report: { total: db.prepare('SELECT COUNT(*) as c FROM reports').get().c, baru: db.prepare("SELECT COUNT(*) as c FROM reports WHERE status='baru'").get().c },
      });
    }

    // === ADMIN: Chat list ===
    if (req.method === 'GET' && path === '/admin/chats') {
      const rows = db.prepare(`
        SELECT c.id, c.session_id, c.user_label, c.status, c.updated_at, c.rating,
          (SELECT COUNT(*) FROM messages WHERE chat_id = c.id) as msg_count,
          (SELECT content FROM messages WHERE chat_id = c.id ORDER BY id DESC LIMIT 1) as last_msg
        FROM chats c ORDER BY c.updated_at DESC LIMIT 50
      `).all();
      const userCache = {};
      rows.forEach(r => {
        const uid = r.session_id.split('_').slice(0, 2).join('_');
        if (uid.startsWith('g_')) {
          if (!userCache[uid]) userCache[uid] = db.prepare('SELECT name, email FROM users WHERE user_id = ?').get(uid);
          const u = userCache[uid];
          if (u?.name) { r.user_label = u.name; r.user_email = u.email; }
        }
      });
      return json(res, rows);
    }

    // === ADMIN: Chat detail ===
    if (req.method === 'GET' && path.startsWith('/admin/chats/')) {
      const chatId = parseInt(path.split('/').pop());
      const msgs = db.prepare('SELECT id, role, content, created_at FROM messages WHERE chat_id = ? ORDER BY id').all(chatId);
      const chat = db.prepare('SELECT * FROM chats WHERE id = ?').get(chatId);
      return json(res, { chat, messages: msgs });
    }

    // === ADMIN: Update chat (rating/status) ===
    if (req.method === 'PUT' && path.startsWith('/admin/chats/')) {
      const chatId = parseInt(path.split('/').pop());
      const body = await readBody(req);
      let parsed;
      try { parsed = JSON.parse(body); } catch { return json(res, { error: 'Bad JSON' }, 400); }
      if (parsed.rating !== undefined) {
        db.prepare('UPDATE chats SET rating = ? WHERE id = ?').run(parsed.rating, chatId);
      }
      if (parsed.status) {
        db.prepare('UPDATE chats SET status = ? WHERE id = ?').run(parsed.status, chatId);
      }
      return json(res, { ok: true });
    }

    // === ADMIN: Delete chat ===
    if (req.method === 'DELETE' && path.startsWith('/admin/chats/')) {
      const chatId = parseInt(path.split('/').pop());
      db.prepare('DELETE FROM messages WHERE chat_id = ?').run(chatId);
      db.prepare('DELETE FROM chats WHERE id = ?').run(chatId);
      return json(res, { ok: true });
    }

    // === ADMIN: Edit message ===
    if (req.method === 'PUT' && path.startsWith('/admin/messages/')) {
      const msgId = parseInt(path.split('/').pop());
      const body = await readBody(req);
      let parsed;
      try { parsed = JSON.parse(body); } catch { return json(res, { error: 'Bad JSON' }, 400); }
      if (parsed.content !== undefined) {
        db.prepare('UPDATE messages SET content = ? WHERE id = ?').run(parsed.content, msgId);
      }
      return json(res, { ok: true });
    }

    // === ADMIN: Reports list ===
    if (req.method === 'GET' && path === '/admin/reports') {
      const rows = db.prepare(`
        SELECT r.*, c.id as chat_id, c.user_label as user_name
        FROM reports r
        LEFT JOIN chats c ON c.session_id = r.session_id
        ORDER BY r.created_at DESC LIMIT 100
      `).all();
      return json(res, rows);
    }

    // === ADMIN: Update report status ===
    if (req.method === 'PUT' && path.startsWith('/admin/reports/')) {
      const reportId = parseInt(path.split('/').pop());
      const body = await readBody(req);
      try {
        const { status } = JSON.parse(body);
        if (status) db.prepare('UPDATE reports SET status = ? WHERE id = ?').run(status, reportId);
      } catch {}
      return json(res, { ok: true });
    }

    // === ADMIN: Delete report ===
    if (req.method === 'DELETE' && path.startsWith('/admin/reports/')) {
      const reportId = parseInt(path.split('/').pop());
      db.prepare('DELETE FROM reports WHERE id = ?').run(reportId);
      return json(res, { ok: true });
    }

    // === ADMIN: Users list ===
    if (req.method === 'GET' && path === '/admin/users') {
      const rows = db.prepare(`
        SELECT u.*,
          (SELECT COUNT(*) FROM chats WHERE session_id LIKE u.user_id || '%') as chat_count,
          (SELECT p.plan FROM payments p WHERE p.user_label = u.user_id AND p.status = 'berhasil' ORDER BY p.created_at DESC LIMIT 1) as current_plan,
          (SELECT p.created_at FROM payments p WHERE p.user_label = u.user_id AND p.status = 'berhasil' ORDER BY p.created_at DESC LIMIT 1) as payment_date
        FROM users u ORDER BY u.last_login DESC
      `).all();
      rows.forEach(r => {
        const cycleStart = getCycleStart(r.payment_date);
        const cycleStr = cycleStart.toISOString().slice(0, 10);
        r.replies_this_cycle = db.prepare(
          "SELECT COUNT(*) as c FROM messages m JOIN chats c ON m.chat_id = c.id WHERE c.session_id LIKE ? AND m.role = 'assistant' AND m.created_at >= ?"
        ).get(r.user_id + '%', cycleStr)?.c || 0;
      });
      return json(res, rows);
    }

    // === ADMIN: Toggle user status ===
    if (req.method === 'PUT' && path.startsWith('/admin/users/')) {
      const userId = decodeURIComponent(path.split('/').pop());
      const body = await readBody(req);
      let parsed;
      try { parsed = JSON.parse(body); } catch { return json(res, { error: 'Bad JSON' }, 400); }
      if (parsed.status === 'aktif' || parsed.status === 'nonaktif') {
        db.prepare('UPDATE users SET status = ? WHERE user_id = ?').run(parsed.status, userId);
      }
      return json(res, { ok: true });
    }

    // === ADMIN: Payments ===
    if (req.method === 'GET' && path === '/admin/payments') {
      const rows = db.prepare('SELECT * FROM payments ORDER BY created_at DESC LIMIT 100').all();
      return json(res, rows);
    }

    // === ADMIN: Affiliates CRUD ===
    if (req.method === 'GET' && path === '/admin/affiliates') {
      const rows = db.prepare(`
        SELECT a.*,
          (SELECT COUNT(*) FROM referrals WHERE affiliate_id = a.id) as referral_count,
          (SELECT COUNT(*) FROM referrals WHERE affiliate_id = a.id AND status = 'paid') as conversions,
          (SELECT COALESCE(SUM(commission),0) FROM referrals WHERE affiliate_id = a.id) as total_commission
        FROM affiliates a ORDER BY a.created_at DESC
      `).all();
      return json(res, rows);
    }

    if (req.method === 'POST' && path === '/admin/affiliates') {
      const body = await readBody(req);
      const p = JSON.parse(body);
      const code = p.code || p.name.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 8) + Math.floor(Math.random() * 100);
      db.prepare('INSERT INTO affiliates (name, email, code, rate) VALUES (?, ?, ?, ?)').run(p.name, p.email || '', code, p.rate || 20);
      return json(res, { ok: true });
    }

    if (req.method === 'DELETE' && path.startsWith('/admin/affiliates/')) {
      const id = parseInt(path.split('/').pop());
      db.prepare('DELETE FROM affiliates WHERE id = ?').run(id);
      return json(res, { ok: true });
    }

    // === ADMIN: Knowledge CRUD ===
    if (req.method === 'GET' && path === '/admin/knowledge') {
      const rows = db.prepare('SELECT id, title, category, LENGTH(content) as chars, tags, file_name, updated_at, SUBSTR(content, 1, 200) as preview FROM knowledge ORDER BY updated_at DESC').all();
      return json(res, rows);
    }

    if (req.method === 'GET' && path.startsWith('/admin/knowledge/')) {
      const id = parseInt(path.split('/').pop());
      const row = db.prepare('SELECT * FROM knowledge WHERE id = ?').get(id);
      return json(res, row || { error: 'Not found' });
    }

    if (req.method === 'POST' && path === '/admin/knowledge') {
      const body = await readBody(req);
      const p = JSON.parse(body);
      if (!p.title || !p.content) return json(res, { error: 'Title dan content wajib' }, 400);
      db.prepare('INSERT INTO knowledge (title, category, content, tags) VALUES (?, ?, ?, ?)').run(p.title, p.category || 'Panduan Konsultasi', p.content, p.tags || '');
      return json(res, { ok: true });
    }

    if (req.method === 'POST' && path === '/admin/knowledge/upload') {
      const ct = req.headers['content-type'] || '';
      const bMatch = ct.match(/boundary=(.+)/);
      if (!bMatch) return json(res, { error: 'Missing boundary' }, 400);
      const rawBody = await readRawBody(req);
      const parts = parseMultipart(rawBody, bMatch[1]);
      const file = parts.file;
      if (!file || !file.filename) return json(res, { error: 'No file' }, 400);
      const title = parts.title || file.filename.replace(/\.[^.]+$/, '');
      const category = parts.category || 'Panduan Konsultasi';
      const tags = parts.tags || '';
      const manualContent = parts.content || '';

      const ext = pathMod.extname(file.filename).toLowerCase();
      const safeName = Date.now() + '-' + file.filename.replace(/[^a-zA-Z0-9._-]/g, '_');
      const filePath = pathMod.join(UPLOAD_DIR, safeName);
      fs.writeFileSync(filePath, file.data);

      let extractedText = '';
      if (['.txt', '.md', '.csv', '.json', '.xml', '.rtf'].includes(ext)) {
        extractedText = file.data.toString('utf-8').slice(0, 100000);
      }

      const content = manualContent || extractedText || `[File: ${file.filename}]`;

      db.prepare('INSERT INTO knowledge (title, category, content, tags, file_name, file_path) VALUES (?, ?, ?, ?, ?, ?)')
        .run(title, category, content, tags, file.filename, filePath);
      return json(res, { ok: true, fileName: file.filename });
    }

    if (req.method === 'PUT' && path.startsWith('/admin/knowledge/')) {
      const id = parseInt(path.split('/').pop());
      const body = await readBody(req);
      const p = JSON.parse(body);
      db.prepare("UPDATE knowledge SET title = ?, category = ?, content = ?, tags = ?, updated_at = datetime('now','localtime') WHERE id = ?")
        .run(p.title, p.category, p.content, p.tags || '', id);
      return json(res, { ok: true });
    }

    if (req.method === 'DELETE' && path.startsWith('/admin/knowledge/')) {
      const id = parseInt(path.split('/').pop());
      db.prepare('DELETE FROM knowledge WHERE id = ?').run(id);
      return json(res, { ok: true });
    }

    // === ADMIN: Visitors chart data ===
    if (req.method === 'GET' && path === '/admin/settings') {
      const rows = db.prepare('SELECT key, value FROM site_settings').all();
      const settings = {};
      for (const r of rows) settings[r.key] = r.value;
      return json(res, settings);
    }

    if (req.method === 'PUT' && path === '/admin/settings') {
      const body = await readBody(req);
      let parsed;
      try { parsed = JSON.parse(body); } catch { return json(res, { error: 'Bad JSON' }, 400); }
      const upsert = db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
      for (const [k, v] of Object.entries(parsed)) {
        upsert.run(k, String(v));
      }
      return json(res, { ok: true });
    }

    if (req.method === 'GET' && path === '/admin/visitors') {
      const days = db.prepare(`
        SELECT date(created_at) as day, COUNT(DISTINCT visitor_id) as visitors
        FROM visitors
        WHERE created_at >= datetime('now','-30 days','localtime')
        GROUP BY date(created_at)
        ORDER BY day
      `).all();

      const topPages = db.prepare(`
        SELECT page, COUNT(*) as visits, COUNT(DISTINCT visitor_id) as uniques
        FROM visitors
        WHERE created_at >= datetime('now','-30 days','localtime')
        GROUP BY page ORDER BY visits DESC LIMIT 10
      `).all();

      return json(res, { days, topPages });
    }

    // === PUBLIC SETTINGS ===
    if (req.method === 'GET' && path === '/settings') {
      const rows = db.prepare("SELECT key, value FROM site_settings WHERE key IN ('audio_enabled')").all();
      const settings = {};
      for (const r of rows) settings[r.key] = r.value;
      return json(res, settings);
    }

    // === USER DASHBOARD API ===
    const userId = req.headers['x-user-id'] || '';

    if (req.method === 'GET' && path === '/user/chats' && userId) {
      const chats = db.prepare(`
        SELECT c.id, c.session_id, c.status, c.updated_at,
          (SELECT COUNT(*) FROM messages WHERE chat_id = c.id) as msg_count,
          (SELECT content FROM messages WHERE chat_id = c.id AND role = 'user' ORDER BY id ASC LIMIT 1) as first_msg,
          (SELECT content FROM messages WHERE chat_id = c.id AND role = 'user' ORDER BY id DESC LIMIT 1) as last_msg
        FROM chats c WHERE c.session_id LIKE ? ORDER BY c.updated_at DESC LIMIT 50
      `).all(userId + '%');
      return json(res, { chats });
    }

    if (req.method === 'GET' && path.startsWith('/user/chats/') && path.endsWith('/messages') && userId) {
      const sessionId = path.split('/')[3];
      if (!sessionId.startsWith(userId)) return json(res, { error: 'forbidden' }, 403);
      const chat = db.prepare('SELECT id FROM chats WHERE session_id = ?').get(sessionId);
      if (!chat) return json(res, { messages: [] });
      const msgs = db.prepare('SELECT role, content, created_at FROM messages WHERE chat_id = ? ORDER BY id').all(chat.id);
      return json(res, { messages: msgs });
    }

    if (req.method === 'GET' && path === '/user/subscription' && userId) {
      const payment = db.prepare("SELECT plan, status, created_at FROM payments WHERE user_label = ? AND status = 'berhasil' ORDER BY created_at DESC LIMIT 1").get(userId);
      if (payment) {
        const expires = new Date(payment.created_at);
        expires.setMonth(expires.getMonth() + 1);
        return json(res, { plan: payment.plan, status: payment.status, expires: expires.toISOString() });
      }
      return json(res, { plan: 'free' });
    }

    if (req.method === 'GET' && path === '/user/usage' && userId) {
      const payment = db.prepare("SELECT plan, created_at FROM payments WHERE user_label = ? AND status = 'berhasil' AND plan IN ('basic','pro','premium') ORDER BY created_at DESC LIMIT 1").get(userId);
      const plan = payment?.plan || 'free';
      const replyLimits = { free: 10, basic: 100, pro: 500, premium: 1000 };
      const bonus = db.prepare('SELECT bonus_replies FROM users WHERE user_id = ?').get(userId)?.bonus_replies || 0;
      const limit = (replyLimits[plan] || 10) + bonus;

      const cycleStart = getCycleStart(payment?.created_at);
      const cycleStr = cycleStart.toISOString().slice(0,10);
      const nextReset = new Date(cycleStart);
      nextReset.setMonth(nextReset.getMonth() + 1);

      const repliesThisMonth = db.prepare(
        "SELECT COUNT(*) as c FROM messages m JOIN chats c ON m.chat_id = c.id WHERE c.session_id LIKE ? AND m.role = 'assistant' AND m.created_at >= ?"
      ).get(userId + '%', cycleStr)?.c || 0;
      const totalReplies = db.prepare(
        "SELECT COUNT(*) as c FROM messages m JOIN chats c ON m.chat_id = c.id WHERE c.session_id LIKE ? AND m.role = 'assistant'"
      ).get(userId + '%')?.c || 0;

      return json(res, { usage: { plan, limit, bonus, repliesThisMonth, totalReplies, resetDate: nextReset.toISOString(), topupPrice: 1250 } });
    }

    if (req.method === 'DELETE' && path === '/user/delete' && userId) {
      const chatIds = db.prepare("SELECT id FROM chats WHERE session_id LIKE ?").all(userId + '%').map(r => r.id);
      if (chatIds.length) {
        db.prepare(`DELETE FROM messages WHERE chat_id IN (${chatIds.join(',')})`).run();
        db.prepare("DELETE FROM chats WHERE session_id LIKE ?").run(userId + '%');
      }
      return json(res, { ok: true });
    }

    // === PUBLIC: Text-to-Speech via Edge TTS ===
    if (req.method === 'POST' && path === '/tts') {
      const body = await readBody(req);
      let parsed;
      try { parsed = JSON.parse(body); } catch { return json(res, { error: 'Bad JSON' }, 400); }
      const text = (parsed.text || '').slice(0, 2000);
      if (!text) return json(res, { error: 'text required' }, 400);
      try {
        const tts = new MsEdgeTTS();
        await tts.setMetadata('id-ID-GadisNeural', 'audio-24khz-48kbitrate-mono-mp3');
        const { audioStream } = await tts.toStream(text);
        const chunks = [];
        for await (const chunk of audioStream) chunks.push(chunk);
        const buf = Buffer.concat(chunks);
        res.writeHead(200, {
          'Content-Type': 'audio/mpeg',
          'Content-Length': buf.length,
          'Cache-Control': 'public, max-age=3600'
        });
        res.end(buf);
      } catch (ttsErr) {
        console.error('TTS error:', ttsErr.message);
        json(res, { error: 'TTS failed' }, 500);
      }
      return;
    }

    // 404
    json(res, { error: 'Not found' }, 404);

  } catch (err) {
    console.error('Server error:', err);
    json(res, { error: 'Internal error' }, 500);
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Yunilia API running on http://127.0.0.1:${PORT}`);
});
