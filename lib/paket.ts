export type KodePaket = "1_bulan" | "3_bulan" | "6_bulan" | "1_tahun";

export interface InfoPaket {
  kode: KodePaket;
  nama: string;
  harga: number;
  durasiHari: number;
  keteranganHemat: string;
  palingHemat?: boolean;
}

const HARGA_BULANAN_DASAR = 20000;

export const DAFTAR_PAKET: InfoPaket[] = [
  {
    kode: "1_bulan",
    nama: "1 Bulan",
    harga: 20000,
    durasiHari: 30,
    keteranganHemat: "Akses penuh 30 hari semua kategori",
  },
  {
    kode: "3_bulan",
    nama: "3 Bulan",
    harga: 50000,
    durasiHari: 90,
    keteranganHemat: `Hemat Rp${(HARGA_BULANAN_DASAR * 3 - 50000).toLocaleString("id-ID")} dibanding bayar bulanan`,
  },
  {
    kode: "6_bulan",
    nama: "6 Bulan",
    harga: 90000,
    durasiHari: 180,
    keteranganHemat: `Hemat Rp${(HARGA_BULANAN_DASAR * 6 - 90000).toLocaleString("id-ID")} dibanding bayar bulanan`,
  },
  {
    kode: "1_tahun",
    nama: "1 Tahun",
    harga: 150000,
    durasiHari: 365,
    keteranganHemat: `Hemat Rp${(HARGA_BULANAN_DASAR * 12 - 150000).toLocaleString("id-ID")} dibanding bayar bulanan (365 hari)`,
    palingHemat: true,
  },
];

export const KUOTA_GRATIS_AWAL = 10;
export const JUMLAH_SOAL_PER_SESI = 10;

export function cariPaket(kode: string): InfoPaket | undefined {
  return DAFTAR_PAKET.find((item) => item.kode === kode);
}

export function formatRupiah(nominal: number): string {
  return `Rp${nominal.toLocaleString("id-ID")}`;
    }
