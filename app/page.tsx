"use client";

import React, { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { DAFTAR_PAKET, JUMLAH_SOAL_PER_SESI, type PaketLangganan } from "@/lib/paket";
import type { SoalUntukKlien } from "@/app/api/sesi/route";
import type { JawabanTersimpan, SoalTeracak } from "@/lib/acak";

interface StatusPengguna {
  userId: string;
  email: string | null;
  langgananAktif: boolean;
  paket: string | null;
  berakhirPada: string | null;
  sisaKuotaGratis: number;
  soalTerpakai: number;
  batasGratis: number;
  bolehLatihan: boolean;
}

interface FeedbackSoal {
  jawaban: JawabanTersimpan;
  pembahasan: string;
}

const KATEGORI_LIST = [
  { id: "semua", label: "Campuran SKD", deskripsi: "Gabungan TWK, TIU, dan TKP" },
  { id: "TWK", label: "TWK", deskripsi: "Wawasan Kebangsaan" },
  { id: "TIU", label: "TIU", deskripsi: "Intelegensia Umum" },
  { id: "TKP", label: "TKP", deskripsi: "Karakteristik Pribadi (Skor 1–5)" },
] as const;

export default function HomePage() {
  const [token, setToken] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [emailInput, setEmailInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [authPesan, setAuthPesan] = useState<string | null>(null);

  const [status, setStatus] = useState<StatusPengguna | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);

  const [kategoriDipilih, setKategoriDipilih] = useState<string>("semua");
  const [jumlahSoalInput, setJumlahSoalInput] = useState<number>(JUMLAH_SOAL_PER_SESI);
  const [mulaiLoading, setMulaiLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [paketLoadingId, setPaketLoadingId] = useState<string | null>(null);
  const [paketPesan, setPaketPesan] = useState<string | null>(null);

  // State sesi latihan aktif
  const [sesiId, setSesiId] = useState<string | null>(null);
  const [soalList, setSoalList] = useState<SoalUntukKlien[]>([]);
  const [kunciSesi, setKunciSesi] = useState<SoalTeracak[]>([]);
  const [indeksAktif, setIndeksAktif] = useState<number>(0);
  const [pilihanDipilih, setPilihanDipilih] = useState<number | null>(null);
  const [kirimLoading, setKirimLoading] = useState(false);
  const [feedbackMap, setFeedbackMap] = useState<Record<string, FeedbackSoal>>({});

  const ambilStatusPengguna = useCallback(async (accessToken: string) => {
    setLoadingStatus(true);
    try {
      const res = await fetch("/api/status", {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Gagal memuat status akun.");
      }
      setStatus(data as StatusPengguna);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal memuat status.");
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    let aktif = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!aktif) return;
      const session = data.session;
      if (session?.access_token) {
        setToken(session.access_token);
        setUserEmail(session.user.email ?? null);
        void ambilStatusPengguna(session.access_token);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!aktif) return;
      if (session?.access_token) {
        setToken(session.access_token);
        setUserEmail(session.user.email ?? null);
        void ambilStatusPengguna(session.access_token);
      } else {
        setToken(null);
        setUserEmail(null);
        setStatus(null);
        setSesiId(null);
        setSoalList([]);
        setKunciSesi([]);
        setFeedbackMap({});
      }
    });

    return () => {
      aktif = false;
      listener.subscription.unsubscribe();
    };
  }, [ambilStatusPengguna]);

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthLoading(true);
    setAuthPesan(null);
    setErrorMsg(null);

    try {
      if (authMode === "login") {
        const { error } = await supabase.auth.signInWithPassword({
          email: emailInput.trim(),
          password: passwordInput,
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.signUp({
          email: emailInput.trim(),
          password: passwordInput,
        });
        if (error) throw error;
        setAuthPesan(
          "Pendaftaran berhasil. Jika diminta verifikasi email, cek kotak masuk lalu login."
        );
      }
    } catch (err) {
      setAuthPesan(
        err instanceof Error ? err.message : "Terjadi kesalahan autentikasi."
      );
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
  }

  async function handlePilihPaket(paketId: string) {
    if (!token) {
      setErrorMsg("Silakan login terlebih dahulu sebelum memilih paket.");
      return;
    }

    setPaketLoadingId(paketId);
    setPaketPesan(null);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/paket", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ paketId }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Gagal mengaktifkan paket.");
      }

      setPaketPesan(
        `Paket ${data.namaPaket || paketId} aktif hingga ${new Date(
          data.berakhirPada
        ).toLocaleDateString("id-ID")}.`
      );
      await ambilStatusPengguna(token);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Terjadi kesalahan saat memilih paket."
      );
    } finally {
      setPaketLoadingId(null);
    }
  }

  async function handleMulaiSesi() {
    if (!token) {
      setErrorMsg("Silakan login terlebih dahulu.");
      return;
    }

    setMulaiLoading(true);
    setErrorMsg(null);
    setFeedbackMap({});
    setIndeksAktif(0);
    setPilihanDipilih(null);

    try {
      const res = await fetch("/api/sesi", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          kategori: kategoriDipilih,
          jumlah: jumlahSoalInput,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (data?.kode === "KUOTA_HABIS") {
          await ambilStatusPengguna(token);
        }
        throw new Error(data?.error || "Gagal memulai sesi latihan.");
      }

      setSesiId(data.sesiId);
      setSoalList(Array.isArray(data.soal) ? data.soal : []);
      setKunciSesi(Array.isArray(data.kunciSesi) ? data.kunciSesi : []);
      setStatus((prev) =>
        prev
          ? {
              ...prev,
              langgananAktif: Boolean(data.langgananAktif),
              paket: data.paket ?? prev.paket,
              sisaKuotaGratis:
                typeof data.sisaKuotaGratis === "number"
                  ? data.sisaKuotaGratis
                  : prev.sisaKuotaGratis,
              soalTerpakai:
                typeof data.soalTerpakai === "number"
                  ? data.soalTerpakai
                  : prev.soalTerpakai,
              bolehLatihan:
                Boolean(data.langgananAktif) || Number(data.sisaKuotaGratis ?? 0) > 0,
            }
          : prev
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal memuat soal.");
    } finally {
      setMulaiLoading(false);
    }
  }

  async function handleKirimJawaban() {
    if (!token) return;
    const soalAktif = soalList[indeksAktif];
    if (!soalAktif || pilihanDipilih === null) return;

    setKirimLoading(true);
    setErrorMsg(null);

    try {
      const kunciSoal = kunciSesi.find((item) => item.id === soalAktif.id);
      const res = await fetch("/api/jawab", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          soalId: soalAktif.id,
          pilihanIndexAcak: pilihanDipilih,
          kunciSoal,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (data?.kode === "KUOTA_HABIS") {
          await ambilStatusPengguna(token);
        }
        throw new Error(data?.error || "Gagal mengirim jawaban.");
      }

      setFeedbackMap((prev) => ({
        ...prev,
        [soalAktif.id]: {
          jawaban: data.jawaban as JawabanTersimpan,
          pembahasan: String(data.pembahasan ?? ""),
        },
      }));

      setStatus((prev) =>
        prev
          ? {
              ...prev,
              langgananAktif: Boolean(data.langgananAktif),
              sisaKuotaGratis:
                typeof data.sisaKuotaGratis === "number"
                  ? data.sisaKuotaGratis
                  : prev.sisaKuotaGratis,
              bolehLatihan:
                Boolean(data.langgananAktif) || Number(data.sisaKuotaGratis ?? 0) > 0,
            }
          : prev
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menilai jawaban.");
    } finally {
      setKirimLoading(false);
    }
  }

  function handlePindahSoal(idxBaru: number) {
    if (idxBaru < 0 || idxBaru >= soalList.length) return;
    setIndeksAktif(idxBaru);
    const targetSoal = soalList[idxBaru];
    const fb = targetSoal ? feedbackMap[targetSoal.id] : undefined;
    setPilihanDipilih(fb ? fb.jawaban.pilihanIndexAcak : null);
  }

  const soalAktif = soalList[indeksAktif] ?? null;
  const feedbackAktif = soalAktif ? feedbackMap[soalAktif.id] : undefined;

  const totalPoinTerkumpul = Object.values(feedbackMap).reduce((acc, item) => {
    const skor =
      typeof item.jawaban.skorDiperoleh === "number"
        ? item.jawaban.skorDiperoleh
        : item.jawaban.benar
          ? 5
          : 0;
    return acc + skor;
  }, 0);

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      {/* Header */}
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <span className="inline-block rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
            Latihan SKD CPNS
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            Simulasi &amp; Bank Soal TWK, TIU, TKP
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Soal dan opsi jawaban diacak otomatis setiap sesi beserta pembahasan.
          </p>
        </div>

        {token && (
          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="text-xs text-slate-500">Masuk sebagai</p>
              <p className="text-sm font-medium text-slate-800">{userEmail}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
            >
              Keluar
            </button>
          </div>
        )}
      </header>

      {/* Pesan Error Global */}
      {errorMsg && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {errorMsg}
        </div>
      )}

      {/* Jika belum login */}
      {!token ? (
        <section className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex gap-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setAuthMode("login");
                setAuthPesan(null);
              }}
              className={`flex-1 rounded-lg py-2 text-sm font-semibold transition ${
                authMode === "login"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Masuk
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode("register");
                setAuthPesan(null);
              }}
              className={`flex-1 rounded-lg py-2 text-sm font-semibold transition ${
                authMode === "register"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Daftar Akun
            </button>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Email
              </label>
              <input
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="nama@email.com"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Minimal 6 karakter"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600"
              />
            </div>

            {authPesan && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
                {authPesan}
              </p>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
            >
              {authLoading
                ? "Memproses..."
                : authMode === "login"
                  ? "Masuk ke Latihan"
                  : "Buat Akun Gratis"}
            </button>
          </form>
        </section>
      ) : (
        <div className="space-y-6">
          {/* Status Kuota & Paket */}
          <section className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium text-slate-500">Status Akses</p>
              <p className="mt-1 text-lg font-bold text-slate-900">
                {loadingStatus
                  ? "Memuat..."
                  : status?.langgananAktif
                    ? `Aktif (${status.paket || "Premium"})`
                    : "Gratis"}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium text-slate-500">Sisa Kuota Gratis</p>
              <p className="mt-1 text-lg font-bold text-blue-700">
                {loadingStatus
                  ? "..."
                  : status?.langgananAktif
                    ? "Tanpa Batas"
                    : `${status?.sisaKuotaGratis ?? 0} / ${status?.batasGratis ?? 10} soal`}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium text-slate-500">Skor Sesi Ini</p>
              <p className="mt-1 text-lg font-bold text-emerald-700">
                {totalPoinTerkumpul} poin ({Object.keys(feedbackMap).length}/{soalList.length || 0})
              </p>
            </div>
          </section>

          {/* Pengaturan Sesi Latihan */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">
              Pilih Kategori &amp; Mulai Latihan
            </h2>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {KATEGORI_LIST.map((kat) => {
                const aktif = kategoriDipilih === kat.id;
                return (
                  <button
                    key={kat.id}
                    type="button"
                    onClick={() => setKategoriDipilih(kat.id)}
                    className={`rounded-xl border p-3.5 text-left transition ${
                      aktif
                        ? "border-blue-600 bg-blue-50/70 ring-1 ring-blue-600"
                        : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    <p className="text-sm font-bold text-slate-900">{kat.label}</p>
                    <p className="mt-0.5 text-xs text-slate-600">{kat.deskripsi}</p>
                  </button>
                );
              })}
            </div>

            <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Jumlah Soal per Sesi (1–20)
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={jumlahSoalInput}
                  onChange={(e) =>
                    setJumlahSoalInput(
                      Math.max(1, Math.min(20, Number(e.target.value) || 1))
                    )
                  }
                  className="w-28 rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium text-slate-900 outline-none focus:border-blue-600"
                />
              </div>

              <button
                type="button"
                onClick={handleMulaiSesi}
                disabled={mulaiLoading || (status !== null && !status.bolehLatihan)}
                className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {mulaiLoading ? "Menyiapkan Soal..." : "Mulai Sesi Baru"}
              </button>
            </div>
          </section>

          {/* Area Soal Aktif */}
          {soalAktif && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <span className="rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-bold text-white">
                    Soal {indeksAktif + 1} / {soalList.length}
                  </span>
                  <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                    {soalAktif.tipe} • {soalAktif.materi}
                  </span>
                </div>
                {sesiId && (
                  <span className="text-xs text-slate-400">
                    Sesi: {sesiId.slice(0, 8)}
                  </span>
                )}
              </div>

              <p className="whitespace-pre-line text-base font-medium leading-relaxed text-slate-900">
                {soalAktif.pertanyaan}
              </p>

              <div className="mt-5 space-y-2.5">
                {soalAktif.pilihan.map((teksOpsi, idx) => {
                  const huruf = String.fromCharCode(65 + idx);
                  const terpilih = pilihanDipilih === idx;
                  const sudahDinilai = Boolean(feedbackAktif);

                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={sudahDinilai || kirimLoading}
                      onClick={() => setPilihanDipilih(idx)}
                      className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left text-sm transition ${
                        terpilih
                          ? "border-blue-600 bg-blue-50 text-slate-900 ring-1 ring-blue-600"
                          : "border-slate-200 text-slate-800 hover:border-slate-300 hover:bg-slate-50"
                      } disabled:cursor-default`}
                    >
                      <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 text-xs font-bold text-slate-700">
                        {huruf}
                      </span>
                      <span className="leading-relaxed">{teksOpsi}</span>
                    </button>
                  );
                })}
              </div>

              {/* Tombol Kirim & Navigasi */}
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={indeksAktif === 0}
                    onClick={() => handlePindahSoal(indeksAktif - 1)}
                    className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    Sebelumnya
                  </button>
                  <button
                    type="button"
                    disabled={indeksAktif >= soalList.length - 1}
                    onClick={() => handlePindahSoal(indeksAktif + 1)}
                    className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    Berikutnya
                  </button>
                </div>

                {!feedbackAktif ? (
                  <button
                    type="button"
                    disabled={pilihanDipilih === null || kirimLoading}
                    onClick={handleKirimJawaban}
                    className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {kirimLoading ? "Menilai..." : "Kirim Jawaban"}
                  </button>
                ) : (
                  indeksAktif < soalList.length - 1 && (
                    <button
                      type="button"
                      onClick={() => handlePindahSoal(indeksAktif + 1)}
                      className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
                    >
                      Lanjut ke Soal Berikutnya
                    </button>
                  )
                )}
              </div>

              {/* Hasil & Pembahasan */}
              {feedbackAktif && (
                <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    {soalAktif.tipe === "TKP" ? (
                      <span className="rounded-lg bg-blue-100 px-2.5 py-1 text-xs font-bold text-blue-800">
                        Skor TKP: {feedbackAktif.jawaban.skorDiperoleh ?? 0} poin
                      </span>
                    ) : feedbackAktif.jawaban.benar ? (
                      <span className="rounded-lg bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
                        Jawaban Benar (+{feedbackAktif.jawaban.skorDiperoleh ?? 5} poin)
                      </span>
                    ) : (
                      <span className="rounded-lg bg-red-100 px-2.5 py-1 text-xs font-bold text-red-800">
                        Jawaban Kurang Tepat (0 poin)
                      </span>
                    )}
                  </div>

                  <p className="mt-3 text-xs font-bold uppercase tracking-wide text-slate-500">
                    Pembahasan
                  </p>
                  <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                    {feedbackAktif.pembahasan || "Pembahasan tidak tersedia."}
                  </p>
                </div>
              )}
            </section>
          )}

          {/* Katalog Paket Langganan */}
          {Array.isArray(DAFTAR_PAKET) && DAFTAR_PAKET.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-bold text-slate-900">
                Paket Akses Latihan
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Kuota gratis awal 10 soal. Pilih paket untuk latihan tanpa batas.
              </p>

              {paketPesan && (
                <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
                  {paketPesan}
                </div>
              )}

              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {DAFTAR_PAKET.map((pkt: PaketLangganan) => {
                  const sedangProses = paketLoadingId === pkt.id;
                  return (
                    <div
                      key={pkt.id}
                      className="flex flex-col justify-between rounded-xl border border-slate-200 p-4"
                    >
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">{pkt.nama}</h3>
                        <p className="mt-1 text-lg font-extrabold text-blue-700">
                          {pkt.hargaLabel || `Rp ${pkt.harga.toLocaleString("id-ID")}`}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Durasi: {pkt.durasiHari} hari
                        </p>
                        {pkt.deskripsi && (
                          <p className="mt-2 text-xs leading-relaxed text-slate-600">
                            {pkt.deskripsi}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={sedangProses || Boolean(paketLoadingId)}
                        onClick={() => handlePilihPaket(pkt.id)}
                        className="mt-4 w-full rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {sedangProses ? "Mengaktifkan..." : "Pilih Paket"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}
    </main>
  );
}
