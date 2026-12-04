# Dokumentasi API Paket & Program Pelatihan SIMPEL-BPVP (Untuk Aplikasi Pendaftaran Ulang)

Dokumen ini menjelaskan kontrak API publik dari aplikasi **SIMPEL-BPVP** yang digunakan oleh aplikasi **Pendaftaran Ulang** (terpisah) untuk mengambil data paket pelatihan dan program pelatihan yang aktif.

---

## 1. Base URL & Autentikasi

- **Base URL Lokal**: `http://localhost:8085` (sesuaikan dengan domain/port server SIMPEL-BPVP saat deploy).
- **Autentikasi (Opsional via `.env`)**:
  - Jika variabel `EXTERNAL_API_KEY` diisi di `.env` SIMPEL-BPVP, setiap request wajib menyertakan salah satu header berikut:
    - `x-api-key: <EXTERNAL_API_KEY>`
    - `Authorization: Bearer <EXTERNAL_API_KEY>`
  - Jika `EXTERNAL_API_KEY` dikosongkan, endpoint dapat diakses tanpa API Key (cocok untuk pengujian lokal).
- **CORS**: Endpoint sudah mendukung `GET` dan `OPTIONS` dengan header `Access-Control-Allow-Origin` (default `*`, atau sesuai `EXTERNAL_API_ALLOWED_ORIGIN`).

---

## 2. Daftar Endpoint

### A. Ambil Daftar Paket Pelatihan & Program Aktif

```http
GET /api/public/paket-pelatihan
```

#### Query Parameters (Opsional)

| Parameter | Tipe | Keterangan | Contoh |
| --- | --- | --- | --- |
| `aktifDaftarUlang` | `boolean` (`"true"`) | Jika `"true"`, hanya mengembalikan paket yang sedang berada dalam rentang tanggal daftar ulang (`tglMulaiDaftarUlang` s.d. `tglAkhirDaftarUlang`). | `?aktifDaftarUlang=true` |
| `tahun` | `number` | Filter berdasarkan tahun pelaksanaan paket. | `?tahun=2026` |
| `jenisPelatihanId` | `string` | Filter berdasarkan ID jenis pelatihan (`PBK`, dll.). | `?jenisPelatihanId=cm...` |

#### Contoh Request

```bash
curl -X GET "http://localhost:8085/api/public/paket-pelatihan?aktifDaftarUlang=true" \
  -H "x-api-key: YOUR_API_KEY"
```

#### Contoh Response Sukses (`200 OK`)

```json
{
  "success": true,
  "total": 1,
  "data": [
    {
      "id": "cm8abc123paket",
      "tahun": 2026,
      "batch": 1,
      "batchRomawi": "I",
      "namaPaket": "PBK - Batch I (2026)",
      "jenisPelatihan": {
        "id": "cm8jenis123",
        "jenisPelatihan": "PBK"
      },
      "tglMulaiPendaftaran": "2026-11-01",
      "tglAkhirPendaftaran": "2026-11-15",
      "jenisTes": "SEKALIGUS",
      "tesSekaligus": true,
      "tglMulaiTesTulis": "2026-11-18",
      "tglAkhirTesTulis": "2026-11-18",
      "tglMulaiTesWawancara": null,
      "tglAkhirTesWawancara": null,
      "tglPengumuman": "2026-11-20",
      "tglMulaiDaftarUlang": "2026-12-01",
      "tglAkhirDaftarUlang": "2026-12-10",
      "statusDaftarUlang": "DIBUKA",
      "isDaftarUlangAktif": true,
      "tglMulaiPelatihan": "2026-12-15",
      "jamPelatihanPerHari": 8,
      "sabtuMasuk": false,
      "membutuhkanAssesment": true,
      "assesmentWajib": true,
      "formatFileAssesment": "PDF",
      "totalProgram": 1,
      "programs": [
        {
          "id": "cm8linkprog123",
          "programId": "uuid-program-proglat",
          "kelas": 1,
          "kelasRomawi": "I",
          "namaProgramLengkap": "Pembuatan Roti dan Kue I",
          "tglMulaiPelatihan": "2026-12-15",
          "sabtuMasuk": false,
          "lokasi": {
            "id": null,
            "namaLokasi": "BPVP Banda Aceh",
            "provinsiNama": "Aceh",
            "kabupatenNama": "Kota Banda Aceh",
            "alamatLengkap": null
          },
          "program": {
            "id": "uuid-program-proglat",
            "code": "C.107100.01",
            "title": "Pembuatan Roti dan Kue",
            "version": 1,
            "totalModules": 10,
            "totalDuration": 240,
            "type": "SKKNI",
            "vocationalName": "Pariwisata",
            "subVocationalName": "Tata Boga"
          }
        }
      ]
    }
  ]
}
```

---

### B. Ambil Detail 1 Paket Pelatihan & Programnya

```http
GET /api/public/paket-pelatihan/{id}
```

#### Path Parameter

| Parameter | Tipe | Keterangan |
| --- | --- | --- |
| `id` | `string` | ID Paket Pelatihan (`paket.id`). |

#### Contoh Response Sukses (`200 OK`)

```json
{
  "success": true,
  "data": {
    "id": "cm8abc123paket",
    "tahun": 2026,
    "batch": 1,
    "batchRomawi": "I",
    "namaPaket": "PBK - Batch I (2026)",
    "statusDaftarUlang": "DIBUKA",
    "isDaftarUlangAktif": true,
    "membutuhkanAssesment": true,
    "assesmentWajib": true,
    "formatFileAssesment": "PDF",
    "programs": [ ... ]
  }
}
```

---

## 3. Penjelasan Field Penting & Aturan Integrasi

1. **Hanya Data Aktif**: API otomatis memfilter paket, jenis pelatihan, dan program yang tidak dihapus (`deletedAt: null`).
2. **Status Daftar Ulang**:
   - `statusDaftarUlang`: bernilai `"BELUM_DIBUKA"`, `"DIBUKA"`, atau `"DITUTUP"` berdasarkan perbandingan tanggal hari ini (UTC `YYYY-MM-DD`) terhadap `tglMulaiDaftarUlang` dan `tglAkhirDaftarUlang`.
   - `isDaftarUlangAktif`: `true` jika `statusDaftarUlang === "DIBUKA"`.
3. **Identitas Program yang Dipilih Peserta**:
   - Gunakan `programs[i].id` sebagai referensi unik kelas/program pada paket tersebut (`paketPelatihanProgramId`), karena satu `programId` yang sama dapat dibuka beberapa kelas (`kelas: 1`, `kelas: 2`, dst.) di dalam paket atau batch yang berbeda.
   - `namaProgramLengkap` sudah menggabungkan judul program dan indeks kelas dalam angka romawi (contoh: `"Pembuatan Roti dan Kue I"`, `"Pembuatan Roti dan Kue II"`).
4. **Jadwal & Lokasi Efektif**:
   - `programs[i].tglMulaiPelatihan` dan `programs[i].sabtuMasuk` sudah merupakan nilai efektif per program (otomatis fallback ke pengaturan paket jika program tidak memiliki jadwal khusus).
   - `programs[i].lokasi` otomatis bernilai `"BPVP Banda Aceh"` apabila program tidak dipindahkan ke lokasi khusus lain.
5. **Ketentuan Upload Assesment (PDF)**:
   - `membutuhkanAssesment` (`boolean`): jika `true`, aplikasi Pendaftaran Ulang **harus menampilkan form upload file assesment** dengan format khusus **PDF** (`accept="application/pdf,.pdf"`, lihat `formatFileAssesment: "PDF"`). Jika `false`, form upload assesment tidak perlu ditampilkan.
   - `assesmentWajib` (`boolean`): berlaku saat `membutuhkanAssesment === true`:
     - `true` -> Upload file PDF assesment **wajib diisi** sebelum peserta dapat submit pendaftaran ulang.
     - `false` -> Upload file PDF assesment bersifat **opsional** (tidak diwajibkan).

---

## 4. Respons Error

| HTTP Status | Kondisi | Contoh Body |
| --- | --- | --- |
| `401 Unauthorized` | `EXTERNAL_API_KEY` aktif dan header API key tidak dikirim / salah | `{ "success": false, "message": "API Key tidak valid atau tidak ditemukan." }` |
| `404 Not Found` | ID paket tidak ditemukan atau sudah dihapus (`GET /api/public/paket-pelatihan/{id}`) | `{ "success": false, "message": "Paket pelatihan tidak ditemukan atau sudah tidak aktif." }` |
| `500 Internal Server Error` | Terjadi kesalahan pada server/database | `{ "success": false, "message": "Gagal mengambil data paket pelatihan dan program." }` |
