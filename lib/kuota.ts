import { supabaseServer } from "@/lib/supabase-server";
import { KUOTA_GRATIS_AWAL, type KodePaket } from "@/lib/paket";

export interface InfoLanggananAktif {
  aktif: boolean;
  paket: KodePaket | null;
  berakhirPada: string | null;
}

export interface StatusAksesPengguna {
  userId: string;
  langganan: InfoLanggananAktif;
  soalTerpakai: number;
  sisaKuotaGratis: number;
  bolehLatihan: boolean;
  batasSoalSesi: number; // -1 jika langganan aktif (tak terbatas), atau sisa kuota gratis
}

/**
 * Mengecek status langganan aktif pengguna di server.
 * Jika berakhir_pada sudah lewat, menandai status menjadi "tidak_aktif".
 */
export async function cekLanggananPengguna(
  userId: string
): Promise<InfoLanggananAktif> {
  const { data, error } = await supabaseServer
    .from("langganan")
    .select("id, paket, status, berakhir_pada")
    .eq("user_id", userId)
    .order("berakhir_pada", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data) {
    return {
      aktif: false,
      paket: null,
      berakhirPada: null,
    };
  }

  const sekarang = new Date();
  const tanggalBerakhir = data.berakhir_pada
    ? new Date(data.berakhir_pada)
    : null;
  const belumKadaluarsa =
    tanggalBerakhir !== null &&
    !Number.isNaN(tanggalBerakhir.getTime()) &&
    tanggalBerakhir.getTime() > sekarang.getTime();

  if (data.status === "aktif" && !belumKadaluarsa) {
    await supabaseServer
      .from("langganan")
      .update({ status: "tidak_aktif" })
      .eq("id", data.id);

    return {
      aktif: false,
      paket: (data.paket as KodePaket) ?? null,
      berakhirPada: data.berakhir_pada ?? null,
    };
  }

  const aktif = data.status === "aktif" && belumKadaluarsa;
  return {
    aktif,
    paket: aktif ? ((data.paket as KodePaket) ?? null) : null,
    berakhirPada: aktif ? data.berakhir_pada : null,
  };
}

/**
 * Menghitung total soal gratis yang sudah dijawab dari tabel `penggunaan`.
 */
export async function hitungSoalTerpakai(userId: string): Promise<number> {
  const { data, error } = await supabaseServer
    .from("penggunaan")
    .select("soal_dijawab")
    .eq("user_id", userId);

  if (error || !data) {
    return 0;
  }

  return data.reduce((total, baris) => total + (Number(baris.soal_dijawab) || 0), 0);
}

/**
 * Mengecek hak akses latihan pengguna secara menyeluruh di server.
 */
export async function cekStatusAksesPengguna(
  userId: string
): Promise<StatusAksesPengguna> {
  const [langganan, soalTerpakai] = await Promise.all([
    cekLanggananPengguna(userId),
    hitungSoalTerpakai(userId),
  ]);

  if (langganan.aktif) {
    return {
      userId,
      langganan,
      soalTerpakai,
      sisaKuotaGratis: Math.max(0, KUOTA_GRATIS_AWAL - soalTerpakai),
      bolehLatihan: true,
      batasSoalSesi: -1,
    };
  }

  const sisaKuotaGratis = Math.max(0, KUOTA_GRATIS_AWAL - soalTerpakai);
  return {
    userId,
    langganan,
    soalTerpakai,
    sisaKuotaGratis,
    bolehLatihan: sisaKuotaGratis > 0,
    batasSoalSesi: sisaKuotaGratis,
  };
}

/**
 * Mencatat 1 soal yang benar-benar dijawab ke tabel `penggunaan`.
 * Dipanggil dari server setelah validasi bahwa pengguna masih punya akses.
 */
export async function catatSatuSoalDijawab(userId: string): Promise<{
  ok: boolean;
  sisaKuotaGratis: number;
  langgananAktif: boolean;
}> {
  const aksesAwal = await cekStatusAksesPengguna(userId);
  if (!aksesAwal.bolehLatihan) {
    return {
      ok: false,
      sisaKuotaGratis: 0,
      langgananAktif: false,
    };
  }

  const { error } = await supabaseServer.from("penggunaan").insert({
    user_id: userId,
    soal_dijawab: 1,
  });

  if (error) {
    throw new Error(`Gagal mencatat penggunaan soal: ${error.message}`);
  }

  const aksesSesudah = await cekStatusAksesPengguna(userId);
  return {
    ok: true,
    sisaKuotaGratis: aksesSesudah.sisaKuotaGratis,
    langgananAktif: aksesSesudah.langganan.aktif,
  };
}
  
