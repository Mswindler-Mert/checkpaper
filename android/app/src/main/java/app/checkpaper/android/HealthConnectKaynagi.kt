package app.checkpaper.android

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.time.TimeRangeFilter
import java.time.Instant
import java.time.Period
import java.time.ZoneId
import kotlinx.coroutines.runBlocking

/**
 * Health Connect aggregate okuması (kayıtlar tek tek toplanmaz: örtüşen kaynakları HC kendi
 * kaynak önceliğine göre ayıklar). Günler cihazın yerel takvim günüdür (CLAUDE.md: adım ve uyku
 * takvim gününe göre alınır).
 */
class HealthConnectKaynagi(private val context: Context) : SaglikKaynagi {
    override fun oku(gunSayisi: Int, simdiMs: Long, arkaPlan: Boolean): SaglikOkuma {
        when (HealthConnectClient.getSdkStatus(context)) {
            HealthConnectClient.SDK_UNAVAILABLE ->
                return SaglikOkuma.Atlandi("Health Connect bu cihazda yok")
            HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED ->
                return SaglikOkuma.Atlandi("Health Connect uygulaması güncellenmeli")
        }
        val istemci = HealthConnectClient.getOrCreate(context)

        return runBlocking {
            val verilen = istemci.permissionController.getGrantedPermissions()
            if (!verilen.containsAll(OKUMA_IZINLERI)) {
                return@runBlocking SaglikOkuma.Atlandi("Health Connect adım/uyku okuma izni verilmemiş")
            }
            if (arkaPlan && ARKA_PLAN_IZNI !in verilen) {
                return@runBlocking SaglikOkuma.Atlandi(
                    "Arka planda okuma izni yok; uygulama açıkken eşitlenir",
                )
            }

            val bugun = Instant.ofEpochMilli(simdiMs).atZone(ZoneId.systemDefault()).toLocalDate()
            val baslangic = bugun.minusDays((gunSayisi - 1).toLong()).atStartOfDay()
            val bitis = bugun.plusDays(1).atStartOfDay()
            val dilimler = istemci.aggregateGroupByPeriod(
                AggregateGroupByPeriodRequest(
                    metrics = setOf(StepsRecord.COUNT_TOTAL, SleepSessionRecord.SLEEP_DURATION_TOTAL),
                    timeRangeFilter = TimeRangeFilter.between(baslangic, bitis),
                    timeRangeSlicer = Period.ofDays(1),
                ),
            )
            SaglikOkuma.Tamam(
                dilimler.map { dilim ->
                    SaglikGunu(
                        tarih = dilim.startTime.toLocalDate().toString(),
                        adim = dilim.result[StepsRecord.COUNT_TOTAL],
                        uykuDk = dilim.result[SleepSessionRecord.SLEEP_DURATION_TOTAL]?.toMinutes(),
                    )
                },
            )
        }
    }

    companion object {
        val OKUMA_IZINLERI: Set<String> = setOf(
            HealthPermission.getReadPermission(StepsRecord::class),
            HealthPermission.getReadPermission(SleepSessionRecord::class),
        )

        /** Arka planda okuma (Health Connect 1.1+ ve destekleyen cihaz): `READ_HEALTH_DATA_IN_BACKGROUND`. */
        const val ARKA_PLAN_IZNI = "android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND"

        /** Okunan izinlerin durumu; Health Connect yoksa ya da hata olursa `null`. Ağ çağrısı değil ama IPC: ana iş parçacığında çağırma. */
        fun verilenIzinler(context: Context): Set<String>? = try {
            when (HealthConnectClient.getSdkStatus(context)) {
                HealthConnectClient.SDK_AVAILABLE ->
                    runBlocking { HealthConnectClient.getOrCreate(context).permissionController.getGrantedPermissions() }
                else -> null
            }
        } catch (e: Exception) {
            null
        }

        fun kullanilabilirMi(context: Context): Boolean =
            HealthConnectClient.getSdkStatus(context) == HealthConnectClient.SDK_AVAILABLE
    }
}
