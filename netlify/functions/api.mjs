import { getStore } from "@netlify/blobs";

// ====== PENGATURAN (ubah di sini bila perlu) ======
const ACARA = "Pengajian Daerahan Aceh Gayo";
const DESA = ["Takengon", "BM1", "BM3"];
const DAPUKAN = [
  "Ki daerah", "Wk daerah", "K.U daerah", "Penulis k.u", "Mubalight daerah", "Penerobos daerah",
  "Aghnia daerah", "Ppg daerah", "Ketua muda/i daerah", "LDII Aceh Tengah", "LDII bener meriah",
  "Forsgi Aceh tengah", "Forsgi bener meriah", "Senkom Aceh tengah", "Senkom bener meriah",
  "Asad Aceh tengah", "Asad bener meriah", "Ki kelompok", "Pendamping",
];
const SEMANGAT = { 5: "Sangat semangat", 4: "Semangat", 3: "Cukup semangat", 2: "Kurang semangat", 1: "Lesu" };

const json = (o, s = 200) =>
  new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });
const T = (v, n = 100) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);

export default async (req) => {
  const path = new URL(req.url).pathname.replace(/^\/api\//, "");

  if (path === "opsi" && req.method === "GET")
    return json({ acara: ACARA, desa: DESA, dapukan: DAPUKAN, semangat: SEMANGAT });

  const S = getStore({ name: "absensi-ramadhan", consistency: "strong" });

  // ----- Peserta mengisi absensi (tanpa password) -----
  if (path === "absen" && req.method === "POST") {
    let b;
    try { b = await req.json(); } catch { return json({ error: "Data tidak valid." }, 400); }
    if (b.website) return json({ ok: true }); // jebakan untuk bot
    const nama = T(b.nama, 60), kelompok = T(b.kelompok, 60), desa = T(b.desa), dapukan = T(b.dapukan);
    const jam = String(b.jam ?? ""), sem = Number(b.semangat);
    if (!nama || !kelompok) return json({ error: "Nama dan kelompok wajib diisi." }, 400);
    if (!DESA.includes(desa)) return json({ error: "Pilih desa yang tersedia." }, 400);
    if (!DAPUKAN.includes(dapukan)) return json({ error: "Pilih dapukan yang tersedia." }, 400);
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(jam)) return json({ error: "Jam hadir tidak valid." }, 400);
    if (!SEMANGAT[sem]) return json({ error: "Pilih tingkat kesemangatan." }, 400);
    const wib = new Date(Date.now() + 7 * 3600 * 1000).toISOString().replace("T", " ").slice(0, 19);
    const key = "a:" + new Date().toISOString() + "-" + Math.random().toString(36).slice(2, 7);
    await S.setJSON(key, { w: wib, n: nama, k: kelompok, d: desa, p: dapukan, j: jam, s: sem });
    return json({ ok: true });
  }

  // ----- Pengurus (wajib password) -----
  const pass = Netlify.env.get("ADMIN_PASSWORD");
  if (!pass || req.headers.get("x-admin-password") !== pass) return json({ error: "Password salah." }, 401);
  if (path === "login") return json({ ok: true });

  if (path === "data" && req.method === "GET") {
    const { blobs } = await S.list({ prefix: "a:" });
    const keys = blobs.map((x) => x.key).sort().reverse(); // terbaru di atas
    const rows = [];
    for (let i = 0; i < keys.length; i += 40) {
      const part = await Promise.all(keys.slice(i, i + 40).map(async (k) => {
        const v = await S.get(k, { type: "json" });
        return v ? { id: k, ...v } : null;
      }));
      rows.push(...part.filter(Boolean));
    }
    return json({ rows });
  }
  if (path === "data" && req.method === "DELETE") {
    let b;
    try { b = await req.json(); } catch { return json({ error: "Data tidak valid." }, 400); }
    const ids = (Array.isArray(b.ids) ? b.ids : []).filter((x) => typeof x === "string" && x.startsWith("a:")).slice(0, 300);
    await Promise.all(ids.map((id) => S.delete(id)));
    return json({ ok: true, dihapus: ids.length });
  }
  return json({ error: "Tidak ditemukan." }, 404);
};

export const config = { path: "/api/*" };
