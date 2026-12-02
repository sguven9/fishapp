# Derin Dalış

Nadir cevapların kazandırdığı, günlük bir bilgi oyunu (Expo SDK 56 / React Native).

- Her gün herkese aynı 7 soru gelir ("Bir meyve söyle", "Afrika'da bir ülke söyle" gibi).
- Her soru için 20 saniyen var.
- Doğru cevap ne kadar az bilinirse o kadar derine inersin. 6 katman var: Sığlık (100 m) → Dipsiz Çukur (1.000 m).
- En derin dalış 7.000 metre. Seri, rekor ve paylaşılabilir sonuç kartı var.
- Serbest dalış modunda rastgele sorularla istediğin kadar oynayabilirsin.

## Çalıştırma

```bash
npm install
npx expo start        # Expo Go ile telefonda aç
npx expo start --web  # tarayıcıda aç
```

## Dosyalar

- `App.js`: ekranlar (ana ekran, oyun, sonuç) ve okyanus arka planı
- `src/game.js`: puanlama, cevap eşleştirme (Türkçe karakter ve küçük yazım hatası toleransı), günlük soru seçimi
- `src/prompts.js`: soru bankası ve her sorunun nadirlik katmanlarına göre cevapları
