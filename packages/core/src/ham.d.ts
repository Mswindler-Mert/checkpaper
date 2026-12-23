/** Vite `?raw` içe aktarımı (yalnızca testlerdeki ortak vaka dosyaları için). */
declare module '*?raw' {
  const metin: string
  export default metin
}
