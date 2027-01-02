import { useOturum } from '../oturum/oturumBaglami.ts'

export function HesapKutusu() {
  const { kullanici, cikisYap } = useOturum()
  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gece-900 p-5">
      <div className="min-w-0">
        <h3 className="font-semibold text-gece-100">Hesap</h3>
        <p className="text-sm break-all text-gece-400">{kullanici.email}</p>
      </div>
      <button
        type="button"
        onClick={() => void cikisYap()}
        className="min-h-11 rounded-lg border border-gece-700 px-4 text-sm text-gece-200 hover:bg-gece-800"
      >
        Çıkış yap
      </button>
    </section>
  )
}
