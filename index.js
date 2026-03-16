const TelegramBot = require('node-telegram-bot-api');
const axios = require('axios');
const express = require('express');

const app = express();
app.get('/', (req, res) => res.send('🔥 Büyük Hırrolu Beytom Temp Mail Botu Fişek Gibi Aktif!'));
app.listen(process.env.PORT || 3000, () => console.log('✅ Web sunucusu ayakta.'));

const token = '8573699343:AAHKKbaN1cupQTPryS4mJ3L705tKnrN6kvw';
const bot = new TelegramBot(token, { polling: true });

// Kullanıcı verilerini (mail adresi ve güvenlik tokeni) tutacağımız obje
const userAccounts = {};

// Rastgele şifre ve isim üretici (Mail.tm altyapısı için gerekli)
const generateRandomString = (length) => Math.random().toString(36).substring(2, 2 + length);

bot.onText(/\/start/, (msg) => {
    const chatId = msg.chat.id;
    const mesaj = `👋 Hoş geldin!\n\n🛡️ **Sınırsız ve Anonim Temp Mail Botuna Katıldın.**\n👇 Yeni bir e-posta adresi oluşturmak için aşağıdaki butona tıkla.`;
    bot.sendMessage(chatId, mesaj, {
        parse_mode: "Markdown",
        reply_markup: {
            inline_keyboard: [[{ text: "📧 Yeni Mail Adresi Üret", callback_data: "mail_al" }]]
        }
    });
});

bot.on('callback_query', async (query) => {
    const chatId = query.message.chat.id;
    const data = query.data;

    if (data === 'mail_al') {
        try {
            bot.answerCallbackQuery(query.id, { text: "⏳ Güvenli altyapıdan mail çekiliyor..." });

            // 1. Güncel ve çalışan bir mail uzantısı (domain) çekiyoruz
            const domainRes = await axios.get('https://api.mail.tm/domains');
            const domain = domainRes.data['hydra:member'][0].domain;

            // 2. Arka planda o domain ile rastgele bir hesap oluşturuyoruz
            const username = generateRandomString(10);
            const password = generateRandomString(8);
            const address = `${username}@${domain}`;

            await axios.post('https://api.mail.tm/accounts', {
                address: address,
                password: password
            });

            // 3. O hesaba giriş yapıp güvenlik anahtarını (Token) alıyoruz
            const tokenRes = await axios.post('https://api.mail.tm/token', {
                address: address,
                password: password
            });
            const jwtToken = tokenRes.data.token;

            // Kullanıcının Telegram ID'si ile bu bilgileri eşleştiriyoruz
            userAccounts[chatId] = { address, jwtToken };

            const mesaj = `✅ **Yeni Mail Adresin Başarıyla Oluşturuldu!**\n\n👉 \`${address}\` 👈\n\nKayıt olacağın siteye bu maili gir ve ardından kutuyu kontrol et.`;
            bot.sendMessage(chatId, mesaj, {
                parse_mode: "Markdown",
                reply_markup: {
                    inline_keyboard: [
                        [{ text: "📥 Gelen Kutusunu Kontrol Et", callback_data: "kutu_kontrol" }],
                        [{ text: "🗑️ Çöp & Yeni Al", callback_data: "mail_al" }]
                    ]
                }
            });
        } catch (error) {
            console.log("Mail üretme hatası:", error.message);
            bot.sendMessage(chatId, "❌ Mail üretirken hata oluştu. Lütfen tekrar dene.");
        }
    }

    if (data === 'kutu_kontrol') {
        const account = userAccounts[chatId];
        if (!account) return bot.sendMessage(chatId, "⚠️ Önce bir mail üretmelisin.");

        try {
            // Güvenlik anahtarıyla gelen kutusuna bakıyoruz
            const response = await axios.get('https://api.mail.tm/messages', {
                headers: { Authorization: `Bearer ${account.jwtToken}` }
            });
            
            const mesajlar = response.data['hydra:member'];

            if (mesajlar.length === 0) {
                bot.answerCallbackQuery(query.id, { text: "📭 Henüz mesaj yok. Bekle ve tekrar bas...", show_alert: true });
            } else {
                // Mesaj varsa en son gelenin (ilk sıradakinin) detayını çekiyoruz
                const msgId = mesajlar[0].id;
                const detayRes = await axios.get(`https://api.mail.tm/messages/${msgId}`, {
                    headers: { Authorization: `Bearer ${account.jwtToken}` }
                });
                
                const detay = detayRes.data;
                const kimden = detay.from.address;
                const konu = detay.subject;
                const icerik = detay.text || detay.intro || "Bu mesaj sadece HTML içeriyor.";

                const sonMesaj = `📬 **YENİ MESAJ YAKALANDI!**\n\n👤 **Kimden:** \`${kimden}\`\n🏷️ **Konu:** ${konu}\n📝 **İçerik:**\n${icerik}`;
                bot.sendMessage(chatId, sonMesaj, { parse_mode: "Markdown" });
            }
        } catch (error) {
            console.log("Kutu kontrol hatası:", error.message);
            bot.sendMessage(chatId, "❌ Gelen kutusu kontrolünde sunucu bazlı bir hata oluştu.");
        }
    }
});
