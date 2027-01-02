import {
  saatSayisi,
  sonTarihCoz,
  type DerslerOzeti,
  type DersOzeti,
  type DersTemposu,
  type KonuKalani,
} from '@checkpaper/core'
import { memo, type CSSProperties } from 'react'

/** Büyük kartla gösterilen en yakın sınav sayısı. */
const KART_SAYISI = 2
/** Listede ekrana sığan en çok satır; fazlası "+N ders" olur. */
const SATIR_EN_COK = 8
/** Liste bundan uzunsa yalnız ilk `GENIS_SATIR` ders sıradaki konusunu gösterir; yoksa üstten taşar. */
const GENIS_LISTE_EN_COK = 7
const GENIS_SATIR = 4
const KONU_EN_COK = 3
/** Bu sayıdan çok konuda parçalı çubuk okunmaz; tek çubuk çizilir. */
const PARCA_EN_COK = 24
const YAKIN_GUN = 5

/** Renk değişkenleri CSS tipinde tanımlı değildir. */
type RenkStili = CSSProperties & { '--renk': string; '--parilti': string }

const TEMPO: Record<DersTemposu, { etiket: string; durum: string }> = {
  yetisiyor: { etiket: 'Yetişiyor', durum: '' },
  sikisik: { etiket: 'Sıkışık', durum: 'geride' },
  yetismiyor: { etiket: 'Yetişmiyor', durum: 'yetismez' },
}

function renkStili(palet: readonly string[], sira: number): RenkStili {
  const renk = palet[sira % palet.length]!
  return { '--renk': renk, '--parilti': renk }
}

function gunEtiketi(kalanGun: number | null): string {
  if (kalanGun === null) return 'tarih yok'
  return kalanGun === 0 ? 'bugün' : `${kalanGun} gün`
}

function kisaTarih(ms: number, saatDilimi: string): string {
  return new Date(ms).toLocaleDateString('tr-TR', {
    timeZone: saatDilimi,
    day: 'numeric',
    month: 'short',
  })
}

function tarihEtiketi({ ders }: DersOzeti, saatDilimi: string): string {
  if (ders.tarihMs === null) return ''
  const metin = `${kisaTarih(ders.tarihMs, saatDilimi)} ${sonTarihCoz(ders.tarihMs, saatDilimi).saat}`
  return ders.tur === 'teslim' ? `${metin} teslim` : metin
}

/** Konu listesi olmayan dersin nedeni: kapsam mı bilinmiyor, rapor mu gelmedi. */
function bosMetni({ ders }: DersOzeti): string {
  return ders.kapsamBelli ? 'konu listesi yok, rapor iste' : 'kapsam belli değil, hocaya sor'
}

const konuSimgesi = ({ konu }: KonuKalani) => (konu.durum === 'anlatildi' ? '◐' : '○')

/** Sınav dönemi panosu: saat bloğunun yerinde, derslerin kalan saatini ve sıradaki konuları gösterir. */
export const DersPanosu = memo(function DersPanosu({
  ozet,
  saatDilimi,
  palet,
}: {
  ozet: DerslerOzeti
  saatDilimi: string
  palet: readonly string[]
}) {
  const kartlar = ozet.aktif.slice(0, KART_SAYISI)
  const satirlar = ozet.aktif.slice(KART_SAYISI, KART_SAYISI + SATIR_EN_COK)
  const fazla = ozet.aktif.length - kartlar.length - satirlar.length

  return (
    <div className="ders-pano">
      <div className="ders-ust">
        <SimdiCalis ozet={ozet} stil={renkStili(palet, ozet.simdiCalis?.renkSirasi ?? 3)} />
        <ToplamKutusu ozet={ozet} saatDilimi={saatDilimi} />
      </div>
      <div className="ders-ikili" data-tek={kartlar.length === 1}>
        {kartlar.map((o) => (
          <DersKarti
            key={o.ders.id}
            ozet={o}
            saatDilimi={saatDilimi}
            stil={renkStili(palet, o.renkSirasi)}
          />
        ))}
      </div>
      {satirlar.length > 0 && (
        <section className="cam ders-akis">
          <div className="ders-akis-ust">
            <span>SONRAKİ SINAVLAR</span>
            <em>çubuk: biten kısım</em>
          </div>
          <ul className="ders-liste">
            {satirlar.map((o, i) => (
              <DersSatiri
                key={o.ders.id}
                ozet={o}
                saatDilimi={saatDilimi}
                stil={renkStili(palet, o.renkSirasi)}
                konuGoster={satirlar.length <= GENIS_LISTE_EN_COK || i < GENIS_SATIR}
              />
            ))}
          </ul>
          {fazla > 0 && <p className="ders-fazla">+{fazla} ders daha</p>}
        </section>
      )}
    </div>
  )
})

function SimdiCalis({
  ozet: { simdiCalis, belirsizSayisi },
  stil,
}: {
  ozet: DerslerOzeti
  stil: RenkStili
}) {
  return (
    <section className="cam ders-simdi" style={stil}>
      <p className="ders-etiket">ŞİMDİ ÇALIŞ</p>
      {simdiCalis ? (
        <>
          <p className="ders-konu">{simdiCalis.konu.ad}</p>
          <p className="ders-alt">
            <b>{simdiCalis.ders.ad}</b> · {saatSayisi(simdiCalis.kalanDk)} sa
            {simdiCalis.konu.durum === 'anlatildi' && ' · yarım kaldı'}
          </p>
        </>
      ) : (
        <p className="ders-konu">
          {belirsizSayisi > 0 ? 'Konu listesi bekleniyor' : 'Hepsi tamam'}
        </p>
      )}
    </section>
  )
}

function ToplamKutusu({ ozet, saatDilimi }: { ozet: DerslerOzeti; saatDilimi: string }) {
  const { etiket, durum } = TEMPO[ozet.tempo]
  const pay = ozet.kapasiteDk - ozet.gundeGerekenDk
  const oran = Math.min(1, ozet.gundeGerekenDk / ozet.kapasiteDk)
  return (
    <section className="cam ders-ozet">
      <div>
        <p className="ders-etiket">FİNALLER · KALAN</p>
        <div className="ders-toplam-satir">
          <p className="ders-toplam">
            {saatSayisi(ozet.toplamKalanDk)}
            <span>saat</span>
          </p>
          {ozet.belirsizSayisi > 0 && (
            <span className="ders-belirsiz-hap">+{ozet.belirsizSayisi} belirsiz</span>
          )}
        </div>
      </div>
      <div className="ders-sag">
        <div className="ders-tempo-ust">
          <span>
            Günde <b>{saatSayisi(ozet.gundeGerekenDk)}</b> / {saatSayisi(ozet.kapasiteDk)} sa
          </span>
          <span className="tempo-hap ders-hap" data-durum={durum}>
            {etiket}
          </span>
        </div>
        <div className="ders-kap-ray">
          <div className="ders-kap-dolgu" data-durum={durum} style={{ width: `${oran * 100}%` }} />
        </div>
        <div className="ders-tempo-alt">
          {ozet.ilkGun && (
            <span>
              {kisaTarih(ozet.ilkGun.tarihMs, saatDilimi)} ({ozet.ilkGun.dersSayisi}):{' '}
              <b>{saatSayisi(ozet.ilkGun.kalanDk)} sa</b>
            </span>
          )}
          <span className="ders-pay" data-acik={pay < 0}>
            {pay >= 0 ? `+${saatSayisi(pay)} sa/g pay` : `${saatSayisi(-pay)} sa/g açık`}
          </span>
        </div>
      </div>
    </section>
  )
}

function DersKarti({
  ozet,
  saatDilimi,
  stil,
}: {
  ozet: DersOzeti
  saatDilimi: string
  stil: RenkStili
}) {
  const { ders, kalanDk, ortalamaDk, siradakiler } = ozet
  const meta = [gunEtiketi(ozet.kalanGun), tarihEtiketi(ozet, saatDilimi)].filter(Boolean)
  return (
    <article className="cam ders-kart" style={stil}>
      <div className="ders-k-ust">
        <div className="ders-k-sol">
          <p className="ders-ad">
            <i className="ders-nokta" />
            <span>{ders.ad}</span>
          </p>
          <p className="ders-tarih">{meta.join(' · ')}</p>
        </div>
        <p className="ders-saat">
          {kalanDk === null ? (
            '—'
          ) : (
            <>
              {saatSayisi(kalanDk)}
              <span>sa</span>
            </>
          )}
        </p>
      </div>
      {ortalamaDk === null ? (
        <p className="ders-bos">{bosMetni(ozet)}</p>
      ) : (
        <>
          <KonuCubugu ozet={ozet} />
          <div className="ders-k-meta">
            <span>
              {ozet.bitenKonu}/{ozet.konuSayisi} konu
            </span>
            <span>
              ort. <b>{saatSayisi(ortalamaDk)} sa</b>/konu
            </span>
          </div>
          {siradakiler.length === 0 ? (
            <p className="ders-tamam">Tüm konular tamam</p>
          ) : (
            <ul className="ders-konular">
              {siradakiler.slice(0, KONU_EN_COK).map((k, i) => (
                <li
                  key={k.konu.id}
                  className={
                    k.konu.durum === 'anlatildi' ? 'ders-devam' : i === 0 ? 'ders-ilk' : undefined
                  }
                >
                  <span className="ders-k-ad">
                    {konuSimgesi(k)} {k.konu.ad}
                  </span>
                  <span className="ders-k-sa">{saatSayisi(k.kalanDk)} sa</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </article>
  )
}

function KonuCubugu({ ozet }: { ozet: DersOzeti }) {
  if (ozet.konuSayisi > PARCA_EN_COK) {
    return (
      <div className="ders-seg" data-tek="true">
        <b style={{ width: `${ozet.oran * 100}%` }} />
      </div>
    )
  }
  const yarim = ozet.siradakiler.filter((k) => k.konu.durum === 'anlatildi').length
  return (
    <div className="ders-seg">
      {Array.from({ length: ozet.konuSayisi }, (_, i) => (
        <i
          key={i}
          className={
            i < ozet.bitenKonu ? 'ders-s2' : i < ozet.bitenKonu + yarim ? 'ders-s1' : undefined
          }
        />
      ))}
    </div>
  )
}

/** Alt satıra sığacak kadar konu: satır ikiye bölünüp panoyu uzatmaz. */
function sigacakKonular(konular: readonly KonuKalani[]): KonuKalani[] {
  const secilen: KonuKalani[] = []
  let uzunluk = 0
  for (const k of konular.slice(0, KONU_EN_COK)) {
    uzunluk += k.konu.ad.length + saatSayisi(k.kalanDk).length + 8
    if (secilen.length > 0 && uzunluk > 55) break
    secilen.push(k)
  }
  return secilen
}

function DersSatiri({
  ozet,
  saatDilimi,
  stil,
  konuGoster,
}: {
  ozet: DersOzeti
  saatDilimi: string
  stil: RenkStili
  konuGoster: boolean
}) {
  const { ders, kalanDk, ortalamaDk } = ozet
  const tarih = tarihEtiketi(ozet, saatDilimi)
  const yakin = ozet.kalanGun !== null && ozet.kalanGun <= YAKIN_GUN
  return (
    <li className="ders-satir" style={stil}>
      <span className="ders-gun" data-acil={yakin}>
        {ozet.kalanGun === null ? '—' : ozet.kalanGun === 0 ? 'bugün' : `${ozet.kalanGun}g`}
      </span>
      <div className="ders-govde">
        <div className="ders-satir-ust">
          <span className="ders-l-sol">
            <i className="ders-nokta" />
            <span className="ders-l-ad">{ders.ad}</span>
            {tarih && <span className="ders-l-et">{tarih}</span>}
          </span>
          {kalanDk === null || ortalamaDk === null ? (
            <span className="ders-belirsiz">{bosMetni(ozet)}</span>
          ) : (
            <span className="ders-l-sag">
              <span className="ders-l-meta">
                {ozet.bitenKonu}/{ozet.konuSayisi} · ort {saatSayisi(ortalamaDk)} sa
              </span>
              <span className="ders-bar">
                <i style={{ width: `${ozet.oran * 100}%` }} />
              </span>
              <strong className="ders-l-saat">{saatSayisi(kalanDk)} sa</strong>
            </span>
          )}
        </div>
        {konuGoster && kalanDk !== null && (
          <div className="ders-satir-alt">
            {ozet.siradakiler.length === 0 ? (
              <span className="ders-chip">Tüm konular tamam</span>
            ) : (
              sigacakKonular(ozet.siradakiler).map((k) => (
                <span
                  key={k.konu.id}
                  className="ders-chip"
                  data-devam={k.konu.durum === 'anlatildi'}
                >
                  <i>{konuSimgesi(k)}</i> <b>{k.konu.ad}</b>
                  <em>{saatSayisi(k.kalanDk)} sa</em>
                </span>
              ))
            )}
          </div>
        )}
      </div>
    </li>
  )
}
