import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";
import { cekStatusAksesPengguna, catatSatuSoalDijawab } from "@/lib/kuota";
import { cariSoalMentahById } from "@/lib/bank-soal";
import {
  nilaiSatuJawaban,
  type JawabanTersimpan,
  type SoalTeracak,
} from "@/lib/acak";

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
          sisaKuotaGratis: 0,
          langgananAktif: false,
        },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    const soalId = typeof body?.soalId === "string" ? body.soalId.trim() : "";
    const pilihanIndexAcak =
      typeof body?.pilihanIndexAcak === "number" ? body.pilihanIndexAcak : -1;
    const kunciSoal = body?.kunciSoal as SoalTeracak | undefined;

    if (!soalId || pilihanIndexAcak < 0) {
      return NextResponse.json(
        { error: "Data jawaban tidak lengkap (soalId atau pilihanIndexAcak)." },
        { status: 400 }
      );
    }

    const soalMentah = cariSoalMentahById(soalId);
    if (!soalMentah) {
      return NextResponse.json(
        { error: "Soal tidak ditemukan di bank soal." },
        { status: 404 }
      );
    }

    let soalEvaluasi: SoalTeracak;
    if (
      kunciSoal &&
      kunciSoal.id === soalMentah.id &&
      Array.isArray(kunciSoal.pilihan) &&
      kunciSoal.pilihan.length > pilihanIndexAcak
    ) {
      soalEvaluasi = kunciSoal;
    } else {
      soalEvaluasi = {
        id: soalMentah.id,
        materi: soalMentah.materi,
        tipe: soalMentah.tipe,
        pertanyaan: soalMentah.pertanyaan,
        pembahasan: soalMentah.pembahasan,
        pilihan: soalMentah.pilihan.map((teks, idx) =>
          soalMentah.tipe === "TKP"
            ? { teks, skorTkp: soalMentah.skor?.[idx] ?? 0 }
            : { teks, adalahJawabanBenar: soalMentah.jawaban === idx }
        ),
      };
    }

    const hasilJawaban: JawabanTersimpan = nilaiSatuJawaban(
      soalEvaluasi,
      pilihanIndexAcak
    );

    const statusKuota = await catatSatuSoalDijawab(userId);

    return NextResponse.json({
      jawaban: hasilJawaban,
      pembahasan: soalMentah.pembahasan,
      sisaKuotaGratis: statusKuota.sisaKuotaGratis,
      langgananAktif: statusKuota.langgananAktif,
    });
  } catch (err) {
    const pesan = err instanceof Error ? err.message : "Terjadi kesalahan server.";
    return NextResponse.json({ error: pesan }, { status: 500 });
  }
        }
      
