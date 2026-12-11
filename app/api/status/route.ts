import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";
import { cekStatusAksesPengguna } from "@/lib/kuota";

export async function GET(request: NextRequest) {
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

    const akses = await cekStatusAksesPengguna(userData.user.id);

    return NextResponse.json({
      userId: userData.user.id,
      email: userData.user.email ?? null,
      langgananAktif: akses.langganan.aktif,
      paket: akses.langganan.paket,
      berakhirPada: akses.langganan.berakhirPada,
      sisaKuotaGratis: akses.sisaKuotaGratis,
      soalTerpakai: akses.soalTerpakai,
      batasGratis: akses.batasGratis,
      bolehLatihan: akses.bolehLatihan,
    });
  } catch (err) {
    const pesan =
      err instanceof Error ? err.message : "Gagal memuat status pengguna.";
    return NextResponse.json({ error: pesan }, { status: 500 });
  }
                                               }
