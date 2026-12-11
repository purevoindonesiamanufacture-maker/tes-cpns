import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";
import { cekStatusAksesPengguna } from "@/lib/kuota";
import { ambilBankSoalByKategori } from "@/lib/bank-soal";
import { siapkanSesiSoal, type SoalTeracak } from "@/lib/acak";
import { JUMLAH_SOAL_PER_SESI } from "@/lib/paket";

export interface SoalUntukKlien {
  id: string;
  materi: string;
  tipe: SoalTeracak["tipe"];
  pertanyaan: string;
  pilihan: string[];
}

function bersihkanUntukKlien(daftarSoal: SoalTeracak[]): SoalUntukKlien[] {
  return daftarSoal.map((soal) => ({
    id: soal.id,
    materi: soal.materi,
    tipe: soal.tipe,
    pertanyaan: soal.pertanyaan,
    pilihan: soal.pilihan.map((opsi) => opsi.teks),
  }));
}

export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get("authorization") ?? "";
    const token = authHeader.startsWith("Bearer ")
      ? authHeader.slice("Bearer ".length).trim()
      : "";

    if (!token) {
      return NextResponse.json(
        { error: "Sesi login tidak ditemukan. Silakan masuk terlebih dahulu." },
        { status: 401 }
      );
    }

    const { data: userData, error: userError } =
      await supabaseServer.auth.getUser(token);

    if (userError || !userData?.user) {
      return NextResponse.json(
        { error: "Token login tidak valid atau sudah kedaluwarsa." },
        { status: 401 }
      );
    }

    const userId = userData.user.id;
    const akses = await cekStatusAksesPengguna(userId);

    if (!akses.bolehLatihan) {
      return NextResponse.json(
        {
          error:
            "Kuota latihan gratis (10 soal) sudah habis. Silakan pilih paket langganan untuk melanjutkan.",
          kode: "KUOTA_HABIS",
          sisaKuotaGratis: akses.sisaKuotaGratis,
          langgananAktif: false,
        },
        { status: 403 }
      );
    }

    let kategori = "semua";
    let jumlahDiminta = JUMLAH_SOAL_PER_SESI;

    try {
      const body = await request.json();
      if (typeof body?.kategori === "string" && body.kategori.trim()) {
        kategori = body.kategori.trim();
      }
      if (typeof body?.jumlah === "number" && Number.isFinite(body.jumlah)) {
        jumlahDiminta = Math.max(1, Math.min(20, Math.floor(body.jumlah)));
      }
    } catch {
      // Body kosong diperbolehkan, gunakan default kategori="semua"
    }

    const jumlahMaksimal = akses.langganan.aktif
      ? jumlahDiminta
      : Math.min(jumlahDiminta, akses.batasSoalSesi);

    const bankSoal = ambilBankSoalByKategori(kategori);
    const soalTeracak = siapkanSesiSoal(bankSoal, jumlahMaksimal);

    return NextResponse.json({
      sesiId: crypto.randomUUID(),
      kategori,
      langgananAktif: akses.langganan.aktif,
      paket: akses.langganan.paket,
      sisaKuotaGratis: akses.sisaKuotaGratis,
      soalTerpakai: akses.soalTerpakai,
      jumlahSoal: soalTeracak.length,
      soal: bersihkanUntukKlien(soalTeracak),
      // Disimpan sementara di state sesi klien/server untuk dicocokkan saat submit jawaban
      kunciSesi: soalTeracak,
    });
  } catch (err) {
    const pesan = err instanceof Error ? err.message : "Terjadi kesalahan server.";
    return NextResponse.json({ error: pesan }, { status: 500 });
  }
        }
    
