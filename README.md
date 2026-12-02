# Derin Dalış

Nadir cevapların kazandırdığı günlük bilgi oyunu. Düz HTML, CSS ve JavaScript ile yazıldı; derleme ya da kurulum gerekmez.

- 114 soruluk bankadan her gün herkese aynı 7 soru gelir ("Bir meyve söyle", "Afrika'da bir ülke söyle" gibi). Bir tur bitene kadar hiçbir soru tekrar etmez.
- Her soru için 20 saniye ve tek cevap hakkı var. Listede olmayan cevap "Böyle bir şey yok" der ve 0 metre sayılır.
- Doğru cevap ne kadar az bilinirse o kadar derine inilir: Sığlık 100 m, Dipsiz çukur 1.000 m. En derin dalış 7.000 m.
- Seri ve rekor tarayıcıda saklanır. Sonuç emoji şeridi olarak paylaşılabilir.
- Sonuç ekranında dalış kaydı grafiği, seyir defteri (seri, oynanan, ortalama, en iyi) ve sonraki dalışa geri sayım var.
- Geçmiş dalışlar arşivden oynanabilir; serbest dalış modunda rastgele sorularla sınırsız oynanır.

## Çalıştırma

Bir statik sunucu yeterli:

```bash
python3 -m http.server 8000
# http://localhost:8000
```

GitHub Pages, Netlify ya da Vercel'e klasörü olduğu gibi yükleyerek yayınlayabilirsin.

## Dosyalar

- `index.html`: sayfa iskeleti, okyanus canlıları ve batiskaf çizimleri
- `styles.css`: tasarım
- `js/app.js`: ekranlar, süre, derinlik animasyonu, kayıt ve paylaşma
- `js/game.js`: puanlama, cevap eşleştirme (Türkçe karakter ve küçük yazım hatası toleransı), günlük soru seçimi
- `js/prompts.js`, `js/prompts2.js`, `js/prompts3.js`: soru bankası ve her sorunun nadirlik katmanlarına göre cevapları
