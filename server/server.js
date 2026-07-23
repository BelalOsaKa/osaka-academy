const express = require("express");
const cors = require("cors");
const { TelegramClient } = require("telegram");
const { StringSession } = require("telegram/sessions");
const input = require("input");
require("dotenv").config();

const app = express();
app.use(cors());

const apiId = parseInt(process.env.API_ID);
const apiHash = process.env.API_HASH;
const session = new StringSession(process.env.TG_SESSION || "");

const client = new TelegramClient(session, apiId, apiHash, { connectionRetries: 5 });

app.get("/stream/:channelId/:messageId", async (req, res) => {
    try {
        const channelId = parseInt(req.params.channelId);
        const messageId = parseInt(req.params.messageId);

        const messages = await client.getMessages(channelId, { ids: [messageId] });
        const message = messages[0];

        if (!message || !message.media || !message.media.document) {
            return res.status(404).send("الفيديو غير موجود في قناة تيليجرام");
        }

        const fileSize = Number(message.media.document.size);
        const range = req.headers.range;

        if (range) {
            const parts = range.replace(/bytes=/, "").split("-");
            const start = parseInt(parts[0], 10);
            const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
            const chunksize = (end - start) + 1;

            res.writeHead(206, {
                "Content-Range": `bytes ${start}-${end}/${fileSize}`,
                "Accept-Ranges": "bytes",
                "Content-Length": chunksize,
                "Content-Type": "video/mp4",
            });

            const stream = client.iterDownload({
                file: message.media,
                offset: start,
                limit: chunksize,
                requestSize: 1024 * 1024,
            });

            for await (const chunk of stream) {
                res.write(chunk);
            }
            res.end();
        } else {
            res.writeHead(200, {
                "Content-Length": fileSize,
                "Content-Type": "video/mp4",
            });
            
            const stream = client.iterDownload({
                file: message.media,
                requestSize: 1024 * 1024,
            });
            
            for await (const chunk of stream) {
                res.write(chunk);
            }
            res.end();
        }
    } catch (error) {
        console.error(error);
        res.status(500).send("حدث خطأ أثناء بث الفيديو");
    }
});

app.listen(3001, async () => {
    console.log("جاري الاتصال بحساب تيليجرام...");
    await client.start({
        phoneNumber: async () => await input.text("أدخل رقم هاتفك المسجل في تيليجرام (مع كود الدولة): "),
        password: async () => await input.text("أدخل كلمة مرور التحقق بخطوتين (إن وجدت): "),
        phoneCode: async () => await input.text("أدخل كود التحقق الذي وصلك على تطبيق تيليجرام: "),
        onError: (err) => console.log(err),
    });
    
    console.log("تم الاتصال بتيليجرام بنجاح!");
    console.log("انسخ كود الجلسة (Session) الآتي واحتفظ به في ملف .env الخاص بالسيرفر لتجنب تسجيل الدخول كل مرة:");
    console.log(client.session.save());
    console.log("سيرفر البث يعمل حالياً على المنفذ (Port) 3001");
});