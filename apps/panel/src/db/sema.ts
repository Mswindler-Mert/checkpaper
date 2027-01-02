export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  // Supabase istemcisinin varsayilan PostgREST surumuyle tam uyumu icin
  __InternalSupabase: {
    PostgrestVersion: '12'
  }
  checkpaper: {
    Tables: {
      ayarlar: {
        Row: {
          chess_com_kullanici: string | null
          ders_kapasite_dk: number
          gece_baslangici: string
          gece_tasmasi_baslangic: string | null
          gun_baslangici: string
          guncellendi: string
          hevy_etkin: boolean
          saat_dilimi: string
          user_id: string
          uyanik_baslangic: string
          uyanik_bitis: string
        }
        Insert: {
          chess_com_kullanici?: string | null
          ders_kapasite_dk?: number
          gece_baslangici?: string
          gece_tasmasi_baslangic?: string | null
          gun_baslangici?: string
          guncellendi?: string
          hevy_etkin?: boolean
          saat_dilimi?: string
          user_id?: string
          uyanik_baslangic?: string
          uyanik_bitis?: string
        }
        Update: {
          chess_com_kullanici?: string | null
          ders_kapasite_dk?: number
          gece_baslangici?: string
          gece_tasmasi_baslangic?: string | null
          gun_baslangici?: string
          guncellendi?: string
          hevy_etkin?: boolean
          saat_dilimi?: string
          user_id?: string
          uyanik_baslangic?: string
          uyanik_bitis?: string
        }
        Relationships: []
      }
      daily_metrics: {
        Row: {
          deger: number
          guncellendi: string
          kaynak: string
          metrik: string
          tarih: string
          user_id: string
        }
        Insert: {
          deger: number
          guncellendi?: string
          kaynak: string
          metrik: string
          tarih: string
          user_id?: string
        }
        Update: {
          deger?: number
          guncellendi?: string
          kaynak?: string
          metrik?: string
          tarih?: string
          user_id?: string
        }
        Relationships: []
      }
      ders_konulari: {
        Row: {
          ad: string
          ders_id: string
          durum: string
          guncellendi: string
          id: string
          kod: string
          olusturuldu: string
          sira: number
          tahmini_dk: number | null
          user_id: string
          zayif: boolean
        }
        Insert: {
          ad: string
          ders_id: string
          durum?: string
          guncellendi?: string
          id?: string
          kod: string
          olusturuldu?: string
          sira?: number
          tahmini_dk?: number | null
          user_id?: string
          zayif?: boolean
        }
        Update: {
          ad?: string
          ders_id?: string
          durum?: string
          guncellendi?: string
          id?: string
          kod?: string
          olusturuldu?: string
          sira?: number
          tahmini_dk?: number | null
          user_id?: string
          zayif?: boolean
        }
        Relationships: [
          {
            foreignKeyName: 'ders_konulari_ders_id_user_id_fkey'
            columns: ['ders_id', 'user_id']
            isOneToOne: false
            referencedRelation: 'dersler'
            referencedColumns: ['id', 'user_id']
          },
        ]
      }
      dersler: {
        Row: {
          ad: string
          guncellendi: string
          id: string
          kapsam_belli: boolean
          kod: string
          olusturuldu: string
          tarih: string | null
          tur: string
          user_id: string
        }
        Insert: {
          ad: string
          guncellendi?: string
          id?: string
          kapsam_belli?: boolean
          kod: string
          olusturuldu?: string
          tarih?: string | null
          tur?: string
          user_id?: string
        }
        Update: {
          ad?: string
          guncellendi?: string
          id?: string
          kapsam_belli?: boolean
          kod?: string
          olusturuldu?: string
          tarih?: string | null
          tur?: string
          user_id?: string
        }
        Relationships: []
      }
      devices: {
        Row: {
          ad: string
          anahtar_hash: string | null
          anahtar_onek: string | null
          id: string
          iptal_edildi: string | null
          kapsam: string[]
          olusturuldu: string
          son_gorulme: string | null
          tur: string
          user_id: string
        }
        Insert: {
          ad: string
          anahtar_hash?: string | null
          anahtar_onek?: string | null
          id?: string
          iptal_edildi?: string | null
          kapsam?: string[]
          olusturuldu?: string
          son_gorulme?: string | null
          tur: string
          user_id?: string
        }
        Update: {
          ad?: string
          anahtar_hash?: string | null
          anahtar_onek?: string | null
          id?: string
          iptal_edildi?: string | null
          kapsam?: string[]
          olusturuldu?: string
          son_gorulme?: string | null
          tur?: string
          user_id?: string
        }
        Relationships: []
      }
      goal_versions: {
        Row: {
          aktif_gunler: number[]
          bronz_esik: number | null
          gecerli_baslangic: string
          goal_id: string
          guncellendi: string
          id: string
          tam_esik: number
          user_id: string
        }
        Insert: {
          aktif_gunler?: number[]
          bronz_esik?: number | null
          gecerli_baslangic: string
          goal_id: string
          guncellendi?: string
          id?: string
          tam_esik: number
          user_id?: string
        }
        Update: {
          aktif_gunler?: number[]
          bronz_esik?: number | null
          gecerli_baslangic?: string
          goal_id?: string
          guncellendi?: string
          id?: string
          tam_esik?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'goal_versions_goal_id_user_id_fkey'
            columns: ['goal_id', 'user_id']
            isOneToOne: false
            referencedRelation: 'goals'
            referencedColumns: ['id', 'user_id']
          },
        ]
      }
      goals: {
        Row: {
          arkaplanda_goster: boolean
          baslik: string
          bitis_tarihi: string | null
          guncellendi: string
          id: string
          metrik: string
          olusturuldu: string
          periyot: string
          sira: number
          user_id: string
          yon: string
        }
        Insert: {
          arkaplanda_goster?: boolean
          baslik: string
          bitis_tarihi?: string | null
          guncellendi?: string
          id?: string
          metrik: string
          olusturuldu?: string
          periyot: string
          sira?: number
          user_id?: string
          yon: string
        }
        Update: {
          arkaplanda_goster?: boolean
          baslik?: string
          bitis_tarihi?: string | null
          guncellendi?: string
          id?: string
          metrik?: string
          olusturuldu?: string
          periyot?: string
          sira?: number
          user_id?: string
          yon?: string
        }
        Relationships: []
      }
      gorevler: {
        Row: {
          aciklama: string
          baslik: string
          gun: string | null
          guncellendi: string
          hafta: string | null
          id: string
          is_adi: string
          olusturuldu: string
          son_tarih: string | null
          tahmini_dk: number | null
          tekrar: string | null
          user_id: string
          yapildi: string | null
          zorluk: string | null
        }
        Insert: {
          aciklama?: string
          baslik: string
          gun?: string | null
          guncellendi?: string
          hafta?: string | null
          id?: string
          is_adi?: string
          olusturuldu?: string
          son_tarih?: string | null
          tahmini_dk?: number | null
          tekrar?: string | null
          user_id?: string
          yapildi?: string | null
          zorluk?: string | null
        }
        Update: {
          aciklama?: string
          baslik?: string
          gun?: string | null
          guncellendi?: string
          hafta?: string | null
          id?: string
          is_adi?: string
          olusturuldu?: string
          son_tarih?: string | null
          tahmini_dk?: number | null
          tekrar?: string | null
          user_id?: string
          yapildi?: string | null
          zorluk?: string | null
        }
        Relationships: []
      }
      izinli_uygulamalar: {
        Row: {
          uygulama: string
        }
        Insert: {
          uygulama: string
        }
        Update: {
          uygulama?: string
        }
        Relationships: []
      }
      manual_marks: {
        Row: {
          deger: number
          goal_id: string
          guncellendi: string
          id: string
          not: string
          tarih: string
          user_id: string
        }
        Insert: {
          deger: number
          goal_id: string
          guncellendi?: string
          id?: string
          not?: string
          tarih: string
          user_id?: string
        }
        Update: {
          deger?: number
          goal_id?: string
          guncellendi?: string
          id?: string
          not?: string
          tarih?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'manual_marks_goal_id_user_id_fkey'
            columns: ['goal_id', 'user_id']
            isOneToOne: false
            referencedRelation: 'goals'
            referencedColumns: ['id', 'user_id']
          },
        ]
      }
      sessions: {
        Row: {
          baslangic: string
          bitis: string
          cihaz_id: string
          guncellendi: string
          id: number
          kategori: string
          kaynak_oturum_id: string
          user_id: string
          uygulama: string | null
        }
        Insert: {
          baslangic: string
          bitis: string
          cihaz_id: string
          guncellendi?: string
          id?: never
          kategori: string
          kaynak_oturum_id: string
          user_id?: string
          uygulama?: string | null
        }
        Update: {
          baslangic?: string
          bitis?: string
          cihaz_id?: string
          guncellendi?: string
          id?: never
          kategori?: string
          kaynak_oturum_id?: string
          user_id?: string
          uygulama?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'sessions_cihaz_id_user_id_fkey'
            columns: ['cihaz_id', 'user_id']
            isOneToOne: false
            referencedRelation: 'devices'
            referencedColumns: ['id', 'user_id']
          },
          {
            foreignKeyName: 'sessions_uygulama_fkey'
            columns: ['uygulama']
            isOneToOne: false
            referencedRelation: 'izinli_uygulamalar'
            referencedColumns: ['uygulama']
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      android_metrik_yaz: {
        Args: {
          p_anahtar: string
          p_satirlar: Json
        }
        Returns: number
      }
      android_oturum_yaz: {
        Args: {
          p_anahtar: string
          p_oturumlar: Json
        }
        Returns: number
      }
      cekici_tetikle: {
        Args: never
        Returns: number
      }
      cihaz_okuma_verisi: {
        Args: {
          p_anahtar: string
        }
        Returns: Json
      }
      cihaz_olustur: {
        Args: {
          p_ad: string
          p_tur: string
        }
        Returns: {
          anahtar: string | null
          cihaz_id: string
        }[]
      }
      hedef_olustur: {
        Args: {
          p_aktif_gunler: number[]
          p_arkaplanda_goster?: boolean
          p_baslik: string
          p_bronz_esik: number | null
          p_gecerli_baslangic: string
          p_metrik: string
          p_periyot: string
          p_sira?: number
          p_tam_esik: number
          p_yon: string
        }
        Returns: string
      }
      metrik_esitle: {
        Args: {
          p_bas: string
          p_bit: string
          p_eksikleri_sil?: boolean
          p_kaynak: string
          p_metrikler: string[]
          p_satirlar: Json
          p_user_id: string
        }
        Returns: number
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}
