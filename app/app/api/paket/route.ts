import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";
import { DAFTAR_PAKET, type PaketLangganan } from "@/lib/paket";

function cariPaketById(paketId: string): PaketLangganan | undefined {
  if (!Array.isArray(DAFTAR_PAKET)) return undefined;
  return DAFTAR_PAKET.find((p) => p.id === paketId);
}

export async function GET() {
  return NextResponse.json({
    paket: Array.isArray(DAFTAR_PAKET) ? DAFTAR_PAKET : [],
  });
}

export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get("authorization") ?? "";
    const token = authHeader.startsWith("Bearer ")
      ? authHeader.slice("Bearer ".length).trim()
      : "";

    if (!token) {
      return NextResponse.json(
        { error: "Sesi login tidak ditemukan." },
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

    const body = await request.json().catch(() => null);
    const paketId = typeof body?.paketId === "string" ? body.paketId.trim() : "";

    if (!paketId) {
      return NextResponse.json(
        { error: "Parameter paketId wajib diisi." },
        { status: 400 }
      );
    }

    const paketDipilih = cariPaketById(paketId);
    if (!paketDipilih) {
      return NextResponse.json(
        { error: "Paket langganan tidak ditemukan." },
        { status: 404 }
      );
    }

    const durasiHari = Math.max(1, Number(paketDipilih.durasiHari) || 30);
    const sekarang = new Date();
    const mulaiPada = sekarang.toISOString();
    const berakhirPada = new Date(
      sekarang.getTime() + durasiHari * 24 * 60 * 60 * 1000
    ).toISOString();
    const orderId = `PKT-${Date.now()}`;

    const userId = userData.user.id;

    const { error: upsertError } = await supabaseServer
      .from("langganan")
      .upsert(
        {
          user_id: userId,
          paket: paketDipilih.id,
          status: "aktif",
          mulai_pada: mulaiPada,
          berakhir_pada: berakhirPada,
          order_id: orderId,
        },
        { onConflict: "user_id" }
      );

    if (upsertError) {
      return NextResponse.json(
        { error: `Gagal mengaktifkan paket: ${upsertError.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      sukses: true,
      paket: paketDipilih.id,
      namaPaket: paketDipilih.nama,
      durasiHari,
      mulaiPada,
      berakhirPada,
      orderId,
    });
  } catch (err) {
    const pesan =
      err instanceof Error ? err.message : "Terjadi kesalahan saat aktivasi paket.";
    return NextResponse.json({ error: pesan }, { status: 500 });
  }
}
