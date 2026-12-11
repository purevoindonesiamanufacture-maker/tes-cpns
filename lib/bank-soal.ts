import soalTwk from "@/data/soal-twk.json";
import soalTiu from "@/data/soal-tiu.json";
import soalTkp from "@/data/soal-tkp.json";
import type { SoalMentah } from "@/lib/acak";

export type KodeKategori = "semua" | "twk" | "tiu" | "tkp";

export interface InfoKategori {
  kode: Exclude<KodeKategori, "semua">;
  nama: string;
  deskripsi: string;
  jumlahSoal: number;
}

const dataTwk = soalTwk as SoalMentah[];
const dataTiu = soalTiu as SoalMentah[];
const dataTkp = soalTkp as SoalMentah[];

export const DAFTAR_KATEGORI: InfoKategori[] = [
  {
    kode: "twk",
    nama: "TWK",
    deskripsi: "Wawasan kebangsaan, Pancasila, UUD 1945, NKRI, dan etika publik",
    jumlahSoal: dataTwk.length,
  },
  {
    kode: "tiu",
    nama: "TIU",
    deskripsi: "Penalaran numerik, deret angka, logika, dan analitis",
    jumlahSoal: dataTiu.length,
  },
  {
    kode: "tkp",
    nama: "TKP",
    deskripsi: "Karakteristik pribadi, pelayanan publik, jejaring kerja, dan adaptasi",
    jumlahSoal: dataTkp.length,
  },
];

export function ambilBankSoalByKategori(kategori?: string): SoalMentah[] {
  const normalisasi = (kategori ?? "semua").toLowerCase().trim();

  switch (normalisasi) {
    case "twk":
      return dataTwk;
    case "tiu":
      return dataTiu;
    case "tkp":
      return dataTkp;
    case "semua":
    default:
      return [...dataTwk, ...dataTiu, ...dataTkp];
  }
}

export function cariSoalMentahById(soalId: string): SoalMentah | undefined {
  const semuaSoal = [...dataTwk, ...dataTiu, ...dataTkp];
  return semuaSoal.find((soal) => soal.id === soalId);
  }
