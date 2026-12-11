export type TipeSoal = "biasa" | "TKP";

export interface SoalMentah {
  id: string;
  materi: string;
  tipe: TipeSoal;
  pertanyaan: string;
  pilihan: string[];
  jawaban?: number; // indeks 0..3 untuk tipe "biasa"
  skor?: number[]; // array 4 angka untuk tipe "TKP"
  pembahasan: string;
}

export interface OpsiAcak {
  teks: string;
  skorTkp?: number; // hanya untuk tipe "TKP"
  adalahJawabanBenar?: boolean; // hanya untuk tipe "biasa"
}

export interface SoalTeracak {
  id: string;
  materi: string;
  tipe: TipeSoal;
  pertanyaan: string;
  pilihan: OpsiAcak[];
  pembahasan: string;
}

export interface JawabanTersimpan {
  soalId: string;
  materi: string;
  tipe: TipeSoal;
  pilihanIndexAcak: number;
  teksPilihan: string;
  benar?: boolean; // untuk tipe "biasa"
  skorDiperoleh: number; // 1 jika benar pada "biasa", 0 jika salah; atau nilai skor pada "TKP"
}

export interface RingkasanMateri {
  materi: string;
  totalSoal: number;
  jumlahBiasa: number;
  benarBiasa: number;
  jumlahTkp: number;
  totalSkorTkp: number;
}

function acakArray<T>(items: T[]): T[] {
  const salinan = [...items];
  for (let i = salinan.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [salinan[i], salinan[j]] = [salinan[j], salinan[i]];
  }
  return salinan;
}

/**
 * Mengambil hingga `jumlahTarget` soal secara acak dengan distribusi materi seimbang bila memungkinkan.
 * Jika bank soal kurang dari `jumlahTarget`, mengembalikan semua soal yang ada.
 */
export function pilihSoalSeimbangAcak(
  bankSoal: SoalMentah[],
  jumlahTarget = 10
): SoalMentah[] {
  if (!Array.isArray(bankSoal) || bankSoal.length === 0) {
    return [];
  }

  const batas = Math.min(Math.max(0, jumlahTarget), bankSoal.length);
  if (batas === 0) return [];

  // Kelompokkan berdasarkan materi, lalu acak urutan di tiap kelompok
  const grupPerMateri = new Map<string, SoalMentah[]>();
  for (const soal of acakArray(bankSoal)) {
    const kunciMateri = soal.materi.trim() || "Umum";
    const daftar = grupPerMateri.get(kunciMateri) ?? [];
    daftar.push(soal);
    grupPerMateri.set(kunciMateri, daftar);
  }

  const daftarMateriAcak = acakArray(Array.from(grupPerMateri.keys()));
  const terpilih: SoalMentah[] = [];
  const terpakaiId = new Set<string>();

  // Putaran round-robin antar materi agar seimbang
  let adaPenambahan = true;
  while (terpilih.length < batas && adaPenambahan) {
    adaPenambahan = false;
    for (const materi of daftarMateriAcak) {
      if (terpilih.length >= batas) break;
      const antrean = grupPerMateri.get(materi) ?? [];
      while (antrean.length > 0) {
        const kandidat = antrean.shift()!;
        if (!terpakaiId.has(kandidat.id)) {
          terpakaiId.add(kandidat.id);
          terpilih.push(kandidat);
          adaPenambahan = true;
          break;
        }
      }
    }
  }

  // Fallback bila masih kurang dari batas
  if (terpilih.length < batas) {
    for (const soal of acakArray(bankSoal)) {
      if (terpilih.length >= batas) break;
      if (!terpakaiId.has(soal.id)) {
        terpakaiId.add(soal.id);
        terpilih.push(soal);
      }
    }
  }

  return acakArray(terpilih);
}

/**
 * Mengacak urutan pilihan jawaban pada setiap soal dan menyimpan kunci/skor per opsi.
 */
export function siapkanSesiSoal(bankSoal: SoalMentah[], jumlahTarget = 10): SoalTeracak[] {
  const soalTerpilih = pilihSoalSeimbangAcak(bankSoal, jumlahTarget);

  return soalTerpilih.map((soal) => {
    const indeksPasangan = soal.pilihan.map((teks, idx) => ({
      teks,
      idxAsli: idx,
    }));

    const opsiAcak: OpsiAcak[] = acakArray(indeksPasangan).map((item) => {
      if (soal.tipe === "TKP") {
        const nilaiSkor = Array.isArray(soal.skor) ? soal.skor[item.idxAsli] ?? 0 : 0;
        return {
          teks: item.teks,
          skorTkp: nilaiSkor,
        };
      }

      return {
        teks: item.teks,
        adalahJawabanBenar: soal.jawaban === item.idxAsli,
      };
    });

    return {
      id: soal.id,
      materi: soal.materi,
      tipe: soal.tipe,
      pertanyaan: soal.pertanyaan,
      pilihan: opsiAcak,
      pembahasan: soal.pembahasan,
    };
  });
}

/**
 * Mengevaluasi satu jawaban berdasarkan id soal & objek soal teracak.
 */
export function nilaiSatuJawaban(
  soal: SoalTeracak,
  pilihanIndexAcak: number
): JawabanTersimpan {
  const opsiDipilih = soal.pilihan[pilihanIndexAcak];
  const teksPilihan = opsiDipilih?.teks ?? "";

  if (soal.tipe === "TKP") {
    const skorDiperoleh = opsiDipilih?.skorTkp ?? 0;
    return {
      soalId: soal.id,
      materi: soal.materi,
      tipe: "TKP",
      pilihanIndexAcak,
      teksPilihan,
      skorDiperoleh,
    };
  }

  const benar = Boolean(opsiDipilih?.adalahJawabanBenar);
  return {
    soalId: soal.id,
    materi: soal.materi,
    tipe: "biasa",
    pilihanIndexAcak,
    teksPilihan,
    benar,
    skorDiperoleh: benar ? 1 : 0,
  };
}

/**
 * Menghitung rincian per materi, jumlah benar soal biasa, dan total skor TKP terpisah.
 */
export function hitungRingkasanHasil(
  daftarSoal: SoalTeracak[],
  petaJawaban: Record<string, JawabanTersimpan>
): {
  totalSoal: number;
  jumlahBenarBiasa: number;
  totalSoalBiasa: number;
  totalSkorTkp: number;
  totalSoalTkp: number;
  rincianMateri: RingkasanMateri[];
} {
  const mapMateri = new Map<string, RingkasanMateri>();

  for (const soal of daftarSoal) {
    const namaMateri = soal.materi.trim() || "Umum";
    if (!mapMateri.has(namaMateri)) {
      mapMateri.set(namaMateri, {
        materi: namaMateri,
        totalSoal: 0,
        jumlahBiasa: 0,
        benarBiasa: 0,
        jumlahTkp: 0,
        totalSkorTkp: 0,
      });
    }

    const ringkasan = mapMateri.get(namaMateri)!;
    ringkasan.totalSoal += 1;

    const jwb = petaJawaban[soal.id];
    if (soal.tipe === "TKP") {
      ringkasan.jumlahTkp += 1;
      ringkasan.totalSkorTkp += jwb?.skorDiperoleh ?? 0;
    } else {
      ringkasan.jumlahBiasa += 1;
      if (jwb?.benar) {
        ringkasan.benarBiasa += 1;
      }
    }
  }

  const rincianMateri = Array.from(mapMateri.values());
  let jumlahBenarBiasa = 0;
  let totalSoalBiasa = 0;
  let totalSkorTkp = 0;
  let totalSoalTkp = 0;

  for (const item of rincianMateri) {
    jumlahBenarBiasa += item.benarBiasa;
    totalSoalBiasa += item.jumlahBiasa;
    totalSkorTkp += item.totalSkorTkp;
    totalSoalTkp += item.jumlahTkp;
  }

  return {
    totalSoal: daftarSoal.length,
    jumlahBenarBiasa,
    totalSoalBiasa,
    totalSkorTkp,
    totalSoalTkp,
    rincianMateri,
  };
  }
      
