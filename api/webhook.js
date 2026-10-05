import { neon } from '@neondatabase/serverless';

const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
const databaseUrl = process.env.DATABASE_URL;
const adminChatId = process.env.ADMIN_CHAT_ID;

const services = {
  sales: ['فروش و ثبت سفارش', 'معرفی کالا و خدمات، دریافت سفارش، کد پیگیری، وضعیت سفارش، استعلام قیمت و کد تخفیف.'],
  booking: ['رزرو و نوبت‌دهی', 'نمایش خدمات و زمان‌های آزاد، ثبت، لغو یا تغییر نوبت، یادآوری و تأیید اپراتور.'],
  support: ['پشتیبانی و پاسخ‌گویی', 'پرسش‌های پرتکرار، راهنمای مرحله‌ای، ثبت و پیگیری درخواست و ارجاع به اپراتور.'],
  forms: ['فرم‌ها و دریافت اطلاعات', 'ثبت‌نام، مشاوره، پیش‌فاکتور، نظرسنجی و ارسال اطلاعات برای مدیر.'],
  members: ['عضویت و محتوای ویژه', 'مدیریت اعضا و اشتراک، محتوای اختصاصی، یادآوری تمدید و کنترل دسترسی در حد امکانات پلتفرم.'],
  alerts: ['اعلان و اطلاع‌رسانی', 'یادآوری نوبت، سفارش یا پرداخت و اعلان‌های رویدادی برای مشتریان و مدیران.'],
  internal: ['ابزارهای داخلی', 'ثبت وظیفه، جمع‌آوری گزارش، تأیید درخواست و اعلان به تیم.'],
  integrations: ['اتصال به سایت و سرویس‌ها', 'اتصال به وب‌سایت، CRM، صفحه‌گسترده و APIهای قابل دسترس.'],
  ai: ['دستیار هوشمند', 'پاسخ براساس محتوای تأییدشده، جست‌وجو در اسناد، پیشنهاد محصول و ارجاع به انسان.']
};

const commands = [
  ['start', 'شروع و منوی اصلی'], ['services', 'آشنایی با خدمات'],
  ['orderbot', 'ربات سفارش‌گیر'], ['process', 'مراحل همکاری'],
  ['delivery', 'زمان تحویل و پشتیبانی'], ['platforms', 'تلگرام و بله'],
  ['request', 'ثبت درخواست پروژه'], ['help', 'راهنمای ربات'],
  ['cancel', 'لغو درخواست'], ['myid', 'نمایش شناسه چت من']
];

const steps = [
  ['name', 'نام شما یا نام کسب‌وکارتان چیست؟'],
  ['contact', 'شماره تماس یا راه ارتباطی خود را بفرستید.'],
  ['platform', 'ربات را برای تلگرام، بله یا هر دو می‌خواهید؟'],
  ['need', 'به‌طور کوتاه بگویید ربات چه کاری باید برایتان انجام دهد.']
];

const menu = { inline_keyboard: [
  [{ text: '🛍 خدمات ساخت ربات', callback_data: 'services' }, { text: '🤖 ربات سفارش‌گیر', callback_data: 'orderbot' }],
  [{ text: '⏱ زمان تحویل', callback_data: 'delivery' }, { text: '📋 مراحل همکاری', callback_data: 'process' }],
  [{ text: '✍️ ثبت درخواست پروژه', callback_data: 'request' }]
] };

async function telegram(method, payload) {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload)
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error(`Telegram ${method}: ${result.description || response.status}`);
  return result.result;
}

const send = (chatId, text, replyMarkup) => telegram('sendMessage', {
  chat_id: chatId, text, ...(replyMarkup ? { reply_markup: replyMarkup } : {})
});

async function initialize(sql) {
  await sql`CREATE TABLE IF NOT EXISTS inquiries (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    chat_id BIGINT NOT NULL, username TEXT, name TEXT NOT NULL,
    contact TEXT NOT NULL, platform TEXT NOT NULL, need TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
  await sql`CREATE TABLE IF NOT EXISTS conversations (
    chat_id BIGINT PRIMARY KEY, step INTEGER NOT NULL DEFAULT 0,
    fields JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
  await sql`CREATE TABLE IF NOT EXISTS telegram_updates (
    update_id BIGINT PRIMARY KEY, received_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
}

async function show(chatId, action) {
  if (action === 'start') {
    return send(chatId, 'سلام! به OrderBot خوش آمدید 👋\nبرای کسب‌وکار شما ربات تلگرام و بله طراحی می‌کنیم؛ از سفارش‌گیری تا پشتیبانی و اتوماسیون.\nاز منو یک بخش را انتخاب کنید یا /request را بزنید.', menu);
  }
  if (action === 'services') {
    const rows = Object.entries(services).map(([key, [title]]) => [{ text: title, callback_data: `service:${key}` }]);
    rows.push([{ text: '✍️ ثبت درخواست پروژه', callback_data: 'request' }]);
    return send(chatId, 'چه رباتی برای کسب‌وکار شما مناسب است؟ یک دسته را انتخاب کنید:', { inline_keyboard: rows });
  }
  if (action.startsWith('service:')) {
    const service = services[action.slice(8)];
    if (!service) return;
    return send(chatId, `${service[0]}\n\n${service[1]}\n\nامکانات دقیق پس از بررسی فرایند کسب‌وکار تعیین می‌شود.`, {
      inline_keyboard: [[{ text: '✍️ درخواست این خدمت', callback_data: 'request' }], [{ text: '↩️ همه خدمات', callback_data: 'services' }]]
    });
  }
  if (action === 'orderbot') return send(chatId, '🤖 ربات سفارش‌گیر OrderBot\n\nکاتالوگ کالا و خدمات، دریافت اطلاعات سفارش، کد پیگیری، وضعیت سفارش، استعلام قیمت و کد تخفیف را متناسب با فرایند فروش شما طراحی می‌کنیم. اتصال به سایت یا سیستم موجود پس از بررسی دسترسی فنی امکان‌سنجی می‌شود.', {
    inline_keyboard: [[{ text: '✍️ درخواست ربات سفارش‌گیر', callback_data: 'request' }]]
  });
  if (action === 'process') return send(chatId, '📋 روند همکاری\n۱. بررسی نیاز و فرایند کسب‌وکار\n۲. تعیین امکانات و برآورد هزینه\n۳. طراحی مراحل گفت‌وگوی ربات\n۴. پیاده‌سازی و اتصال‌ها\n۵. تحویل و پشتیبانی طبق توافق', menu);
  if (action === 'delivery') return send(chatId, '⏱ زمان اجرا و پشتیبانی\n\nنسخه اولیه ربات در کمتر از ۱۲ ساعت برای بررسی تحویل می‌شود. پس از دریافت بازخورد، نسخه نهاییِ مورد توافق طی حداکثر ۱۰۸ ساعت آماده می‌شود. ماه اول پس از تحویل، پشتیبانی و نگهداری امکانات توافق‌شده رایگان است.\n\nزمان‌بندی از دریافت نیازمندی‌ها، محتوا و دسترسی‌های لازم شروع می‌شود. تغییر دامنه پروژه می‌تواند زمان را تغییر دهد.', menu);
  if (action === 'platforms') return send(chatId, 'ربات‌ها را برای تلگرام و بله توسعه می‌دهیم. امکانات وابسته به پرداخت، مینی‌اپ و API هر پیام‌رسان پس از بررسی پروژه مشخص می‌شوند.', menu);
  if (action === 'help') return send(chatId, 'دستورهای ربات:\n' + commands.map(([name, description]) => `/${name} — ${description}`).join('\n'), menu);
}

async function beginRequest(sql, chatId) {
  await sql`INSERT INTO conversations (chat_id, step, fields) VALUES (${chatId}, 0, '{}'::jsonb)
    ON CONFLICT (chat_id) DO UPDATE SET step = 0, fields = '{}'::jsonb, updated_at = now()`;
  await send(chatId, `برای ثبت درخواست، چند سؤال کوتاه می‌پرسم. هر زمان خواستید /cancel را بزنید.\n\n${steps[0][1]}`);
}

async function continueRequest(sql, chatId, username, text) {
  const value = text.trim();
  if (!value || value.length > 1000) return send(chatId, 'لطفاً پاسخ کوتاه و معتبر بفرستید (حداکثر ۱۰۰۰ نویسه).');
  const rows = await sql`SELECT step, fields FROM conversations WHERE chat_id = ${chatId}`;
  if (!rows.length) return show(chatId, 'start');
  const { step } = rows[0];
  if (step < 0 || step >= steps.length) return beginRequest(sql, chatId);
  const fields = { ...rows[0].fields, [steps[step][0]]: value };
  if (step < steps.length - 1) {
    await sql`UPDATE conversations SET step = ${step + 1}, fields = ${JSON.stringify(fields)}::jsonb, updated_at = now() WHERE chat_id = ${chatId}`;
    return send(chatId, steps[step + 1][1]);
  }
  const saved = await sql`INSERT INTO inquiries (chat_id, username, name, contact, platform, need)
    VALUES (${chatId}, ${username || null}, ${fields.name}, ${fields.contact}, ${fields.platform}, ${fields.need}) RETURNING id`;
  await sql`DELETE FROM conversations WHERE chat_id = ${chatId}`;
  const id = saved[0].id;
  await send(chatId, `درخواست شما با کد ${id} ثبت شد ✅\nبرای بررسی امکانات، زمان و هزینه با شما تماس می‌گیریم.`, menu);
  if (adminChatId) {
    const summary = `📥 درخواست جدید #${id}\nنام: ${fields.name}\nارتباط: ${fields.contact}\nپلتفرم: ${fields.platform}\nنیاز: ${fields.need}\nکاربر: @${username || 'ندارد'}\nChat ID: ${chatId}`;
    try { await send(adminChatId, summary); } catch (error) { console.error('Admin notification failed:', error); }
  }
}

async function handle(sql, update) {
  const callback = update.callback_query;
  if (callback) {
    await telegram('answerCallbackQuery', { callback_query_id: callback.id });
    const chat = callback.message?.chat;
    if (chat?.type !== 'private') return;
    if (callback.data === 'request') return beginRequest(sql, chat.id);
    return show(chat.id, callback.data || 'start');
  }
  const message = update.message;
  if (message?.chat?.type !== 'private') return;
  const chatId = message.chat.id;
  const text = (message.text || '').trim();
  const command = text.startsWith('/') ? text.split(/\s+/)[0].slice(1).split('@')[0] : '';
  if (command === 'cancel') {
    await sql`DELETE FROM conversations WHERE chat_id = ${chatId}`;
    return send(chatId, 'ثبت درخواست لغو شد.', menu);
  }
  if (command === 'request') return beginRequest(sql, chatId);
  if (command === 'myid') return send(chatId, `شناسه چت شما: ${chatId}`);
  if (commands.some(([name]) => name === command)) return show(chatId, command);
  const active = await sql`SELECT 1 FROM conversations WHERE chat_id = ${chatId}`;
  if (active.length) return continueRequest(sql, chatId, message.from?.username, text);
  return show(chatId, 'start');
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!token || !secret || !databaseUrl) return res.status(503).json({ error: 'Server is not configured' });
  if (req.headers['x-telegram-bot-api-secret-token'] !== secret) return res.status(403).json({ error: 'Forbidden' });
  if (!Number.isSafeInteger(req.body?.update_id)) return res.status(400).json({ error: 'Invalid update' });
  const sql = neon(databaseUrl);
  try {
    await initialize(sql);
    const claim = await sql`INSERT INTO telegram_updates (update_id) VALUES (${req.body.update_id}) ON CONFLICT DO NOTHING RETURNING update_id`;
    if (!claim.length) return res.status(200).json({ ok: true, duplicate: true });
    try {
      await handle(sql, req.body);
    } catch (error) {
      await sql`DELETE FROM telegram_updates WHERE update_id = ${req.body.update_id}`;
      throw error;
    }
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error('Webhook failed:', error);
    return res.status(500).json({ error: 'Webhook processing failed' });
  }
}
