const TelegramBot = require('node-telegram-bot-api');
const axios = require('axios');
const express = require('express');

// =====================================================================
// 1. WEB SUNUCUSU (Render.com ve UptimeRobot'un botu uyanık tutması için)
// =====================================================================
const app = express();
app.get('/', (req, res) => res.send('🔥 Büyük Hırrolu Beytom Temp Mail Botu Fişek Gibi Aktif!'));
app.listen(process.env.PORT || 3000, () => console.log('✅ Web sunucusu ayakta, bot dinlemede.'));

// =====================================================================
// 2. TELEGRAM BOT TOKEN AYARI
// =====================================================================
// Token'ını direkt buraya tanımladık
const token = '8573699343:AAHKKbaN1cupQTPryS4mJ3L705tKnrN6kvw';

// Botu başlatıyoruz
const bot = new TelegramBot(token, { polling: true });

// Kullanıcıların maillerini hafızada tutacağımız obje
const userMails = {};

// =====================================================================
// 3. /START KOMUTU VE ANA MENÜ
// =====================================================================
bot.onText(/\/start/, (msg) => {
    const chatId = msg.chat.id;
    const kullaniciAdi = msg.from.first_name || "Dostum";

    const mesaj = `👋 Hoş geldin ${kullaniciAdi}!\n\n` +
                  `🛡️ **Sınırsız ve Anonim Temp Mail Botuna Katıldın.**\n` +
                  `Spam maillerden, reklam ordusundan ve gereksiz aboneliklerden kurtulma vakti!\n\n` +
                  `👇 Yeni bir e-posta adresi oluşturmak için aşağıdaki butona tıkla.`;

    // Şık butonlu menü
    bot.sendMessage(chatId, mesaj, {
        parse_mode: "Markdown",
        reply_markup: {
            inline_keyboard: [
                [{ text: "📧 Yeni Mail Adresi Üret", callback_data: "mail_al" }],
                [{ text: "ℹ️ Nasıl Kullanılır?", callback_data: "bilgi_ver" }]
            ]
        }
    });
});

// =====================================================================
// 4. BUTON TIKLAMALARINI YÖNETME 
// =====================================================================
bot.on('callback_query', async (query) => {
    const chatId = query.message.chat.id;
    const data = query.data;

    // --- YENİ MAİL ALMA İŞLEMİ ---
    if (data === 'mail_al') {
        try {
            const bekleMesaji = await bot.sendMessage(chatId, "⏳ Sistemden taze bir mail adresi çekiliyor...");
            
            const response = await axios.get('https://www.1secmail.com/api/v1/?action=genRandomMailbox&count=1');
            const yeniMail = response.data[0];
            
            userMails[chatId] = yeniMail;

            const mesaj = `✅ **Yeni Mail Adresin Başarıyla Oluşturuldu!**\n\n` +
                          `👉 \`${yeniMail}\` 👈\n\n` +
                          `*(Kopyalamak için adresin üzerine dokunman yeterli)*\n\n` +
                          `Kayıt olacağın siteye bu maili gir. Site "onay kodu gönderdik" dediği an aşağıdaki butona basıp kutuyu kontrol et.`;

            bot.deleteMessage(chatId, bekleMesaji.message_id);
            bot.sendMessage(chatId, mesaj, {
                parse_mode: "Markdown",
                reply_markup: {
                    inline_keyboard: [
                        [{ text: "📥 Gelen Kutusunu Kontrol Et", callback_data: "kutu_kontrol" }],
                        [{ text: "🗑️ Çöpe At & Yeni Al", callback_data: "mail_al" }]
                    ]
                }
            });
        } catch (error) {
            bot.sendMessage(chatId, "❌ Sunucuya bağlanırken bir sorun oluştu. Lütfen tekrar dene.");
        }
    }

    // --- GELEN KUTUSUNU KONTROL ETME İŞLEMİ ---
    if (data === 'kutu_kontrol') {
        const aktifMail = userMails[chatId];
        
        if (!aktifMail) {
            return bot.sendMessage(chatId, "⚠️ Hafızada sana ait bir mail bulamadım. Önce 'Yeni Mail Üret' butonuna basmalısın.");
        }

        const [login, domain] = aktifMail.split('@');

        try {
            const response = await axios.get(`https://www.1secmail.com/api/v1/?action=getMessages&login=${login}&domain=${domain}`);
            const mesajlar = response.data;

            if (mesajlar.length === 0) {
                bot.answerCallbackQuery(query.id, { text: "📭 Henüz yeni mesaj yok. Birkaç saniye bekle ve tekrar tıkla...", show_alert: true });
            } else {
                const msgId = mesajlar[0].id;
                const detay = await axios.get(`https://www.1secmail.com/api/v1/?action=readMessage&login=${login}&domain=${domain}&id=${msgId}`);
                
                const kimden = detay.data.from;
                const konu = detay.data.subject;
                const icerik = detay.data.textBody || "Bu mail sadece HTML içeriyor, düz metin bulunamadı.";

                const sonMesaj = `📬 **YENİ MESAJ YAKALANDI!**\n\n` +
                                 `👤 **Kimden:** \`${kimden}\`\n` +
                                 `🏷️ **Konu:** ${konu}\n` +
                                 `━━━━━━━━━━━━━━━━━━━━\n` +
                                 `📝 **İçerik:**\n${icerik}\n` +
                                 `━━━━━━━━━━━━━━━━━━━━`;
                
                bot.sendMessage(chatId, sonMesaj, { parse_mode: "Markdown" });
                bot.answerCallbackQuery(query.id, { text: "Mesaj başarıyla çekildi!" });
            }
        } catch (error) {
            bot.sendMessage(chatId, "❌ Gelen kutusu kontrol edilirken bir hata oluştu.");
        }
    }

    // --- BİLGİ VERME İŞLEMİ ---
    if (data === 'bilgi_ver') {
        const bilgiMesaji = `🤖 **Bu bot ne işe yarar?**\n\nİnternetteki sitelere kayıt olurken kendi şahsi mailinizi vermek istemediğinizde, bu bot size anında tek kullanımlık bir mail sağlar. Gelen onay kodlarını bot üzerinden saniyeler içinde okuyabilirsiniz.\n\nGüvenlidir, anonimdir ve sizi sonsuz spam reklam maillerinden korur!`;
        bot.sendMessage(chatId, bilgiMesaji);
        bot.answerCallbackQuery(query.id);
    }
});
