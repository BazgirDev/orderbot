import { neon } from '@neondatabase/serverless';

const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
const databaseUrl = process.env.DATABASE_URL;
const adminChatId = String(process.env.ADMIN_CHAT_ID || '2011517182');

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

const keys = {
  services: '🛍 خدمات ساخت ربات', orderbot: '🤖 ربات سفارش‌گیر',
  delivery: '⏱ زمان تحویل', process: '📋 مراحل همکاری',
  platforms: '📱 پیام‌رسان‌ها', request: '✍️ ثبت درخواست پروژه',
  support: '💬 گفت‌وگو با پشتیبانی', back: '↩️ بازگشت به منو',
  endSupport: '🔚 پایان گفت‌وگو', requests: '📥 درخواست‌ها',
  chats: '💬 گفت‌وگوهای کاربران', endAdmin: '🔚 پایان پاسخ‌گویی'
};

const commands = [
  ['start', 'شروع و منوی اصلی'], ['services', 'آشنایی با خدمات'],
  ['orderbot', 'ربات سفارش‌گیر'], ['process', 'مراحل همکاری'],
  ['delivery', 'زمان تحویل و پشتیبانی'], ['platforms', 'تلگرام و بله'],
  ['request', 'ثبت درخواست پروژه'], ['support', 'گفت‌وگو با پشتیبانی'],
  ['help', 'راهنمای ربات'], ['cancel', 'لغو درخواست'], ['myid', 'شناسه چت من']
];

const steps = [
  ['name', 'نام شما یا نام کسب‌وکارتان چیست؟'],
  ['contact', 'شماره تماس یا راه ارتباطی خود را بفرستید.'],
  ['platform', 'ربات را برای تلگرام، بله یا هر دو می‌خواهید؟'],
  ['need', 'به‌طور کوتاه بگویید ربات چه کاری باید برایتان انجام دهد.']
];

const keyboard = (rows) => ({ keyboard: rows.map(row => row.map(text => ({ text }))), resize_keyboard: true, is_persistent: true });
const userMenu = keyboard([
  [keys.services, keys.orderbot], [keys.delivery, keys.process],
  [keys.platforms, keys.request], [keys.support]
]);
const adminMenu = keyboard([
  [keys.requests, keys.chats], [keys.services, keys.orderbot],
  [keys.delivery, keys.process], [keys.platforms, keys.support]
]);
const supportMenu = keyboard([[keys.endSupport, keys.back]]);
const adminChatMenu = keyboard([[keys.chats, keys.requests], [keys.endAdmin]]);
const serviceMenu = keyboard([
  ['فروش و ثبت سفارش', 'رزرو و نوبت‌دهی'],
  ['پشتیبانی و پاسخ‌گویی', 'فرم‌ها و دریافت اطلاعات'],
  ['عضویت و محتوای ویژه', 'اعلان و اطلاع‌رسانی'],
  ['ابزارهای داخلی', 'اتصال به سایت و سرویس‌ها'],
  ['دستیار هوشمند', keys.back]
]);

const isAdmin = chatId => String(chatId) === adminChatId;
const mainMenu = chatId => isAdmin(chatId) ? adminMenu : userMenu;
const short = (value, length = 110) => {
  const clean = String(value || '').replace(/\s+/g, ' ').trim();
  return clean.length > length ? `${clean.slice(0, length - 1)}…` : clean;
};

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
  await sql`CREATE TABLE IF NOT EXISTS support_threads (
    chat_id BIGINT PRIMARY KEY, username TEXT, display_name TEXT,
    is_open BOOLEAN NOT NULL DEFAULT true,
    last_user_at TIMESTAMPTZ, last_admin_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
  await sql`CREATE TABLE IF NOT EXISTS support_messages (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    chat_id BIGINT NOT NULL, sender TEXT NOT NULL,
    content TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
  await sql`CREATE INDEX IF NOT EXISTS support_messages_chat_id_id_idx
    ON support_messages (chat_id, id DESC)`;
  await sql`CREATE TABLE IF NOT EXISTS admin_relay_messages (
    admin_message_id BIGINT PRIMARY KEY, chat_id BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
  await sql`CREATE TABLE IF NOT EXISTS admin_state (
    admin_chat_id BIGINT PRIMARY KEY, target_chat_id BIGINT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
}

async function show(chatId, action) {
  if (action === 'start') return send(chatId,
    'سلام! به OrderBot خوش آمدید 👋\nبرای کسب‌وکار شما ربات تلگرام و بله طراحی می‌کنیم؛ از سفارش‌گیری تا پشتیبانی و اتوماسیون.\nاز منوی پایین یک بخش را انتخاب کنید.', mainMenu(chatId));
  if (action === 'services') return send(chatId, 'چه رباتی برای کسب‌وکار شما مناسب است؟ یک دسته را از منوی پایین انتخاب کنید:', serviceMenu);
  if (action.startsWith('service:')) {
    const service = services[action.slice(8)];
    if (service) return send(chatId, `${service[0]}\n\n${service[1]}\n\nامکانات دقیق پس از بررسی فرایند کسب‌وکار تعیین می‌شود.`, serviceMenu);
    return;
  }
  if (action === 'orderbot') return send(chatId,
    '🤖 ربات سفارش‌گیر OrderBot\n\nکاتالوگ کالا و خدمات، دریافت اطلاعات سفارش، کد پیگیری، وضعیت سفارش، استعلام قیمت و کد تخفیف را متناسب با فرایند فروش شما طراحی می‌کنیم. اتصال به سایت یا سیستم موجود پس از بررسی دسترسی فنی امکان‌سنجی می‌شود.', mainMenu(chatId));
  if (action === 'process') return send(chatId,
    '📋 روند همکاری\n۱. بررسی نیاز و فرایند کسب‌وکار\n۲. تعیین امکانات و برآورد هزینه\n۳. طراحی مراحل گفت‌وگوی ربات\n۴. پیاده‌سازی و اتصال‌ها\n۵. تحویل و پشتیبانی طبق توافق', mainMenu(chatId));
  if (action === 'delivery') return send(chatId,
    '⏱ زمان اجرا و پشتیبانی\n\nنسخه اولیه ربات در کمتر از ۱۲ ساعت برای بررسی تحویل می‌شود. پس از دریافت بازخورد، نسخه نهاییِ مورد توافق طی حداکثر ۱۰۸ ساعت آماده می‌شود. ماه اول پس از تحویل، پشتیبانی و نگهداری امکانات توافق‌شده رایگان است.\n\nزمان‌بندی از دریافت نیازمندی‌ها، محتوا و دسترسی‌های لازم شروع می‌شود. تغییر دامنه پروژه می‌تواند زمان را تغییر دهد.', mainMenu(chatId));
  if (action === 'platforms') return send(chatId,
    'ربات‌ها را برای تلگرام و بله توسعه می‌دهیم. امکانات وابسته به پرداخت، مینی‌اپ و API هر پیام‌رسان پس از بررسی پروژه مشخص می‌شوند.', mainMenu(chatId));
  if (action === 'help') return send(chatId,
    'دستورهای ربات:\n' + commands.map(([name, description]) => `/${name} — ${description}`).join('\n') +
    (isAdmin(chatId) ? '\n/requests — فهرست درخواست‌ها\n/chats — گفت‌وگوهای کاربران\n/chat ID — انتخاب کاربر برای پاسخ\n/endchat — پایان پاسخ‌گویی' : ''), mainMenu(chatId));
}

async function beginRequest(sql, chatId) {
  await sql`INSERT INTO conversations (chat_id, step, fields) VALUES (${chatId}, 0, '{}'::jsonb)
    ON CONFLICT (chat_id) DO UPDATE SET step = 0, fields = '{}'::jsonb, updated_at = now()`;
  await send(chatId, `برای ثبت درخواست، چند سؤال کوتاه می‌پرسم. برای لغو /cancel را بزنید.\n\n${steps[0][1]}`, keyboard([[keys.back]]));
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
  await send(chatId, `درخواست شما با کد ${id} ثبت شد ✅\nبرای بررسی امکانات، زمان و هزینه با شما تماس می‌گیریم.`, mainMenu(chatId));
  const summary = `📥 درخواست جدید #${id}\nنام: ${fields.name}\nارتباط: ${fields.contact}\nپلتفرم: ${fields.platform}\nنیاز: ${fields.need}\nکاربر: @${username || 'ندارد'}\nChat ID: ${chatId}`;
  try { await send(adminChatId, summary); } catch (error) { console.error('Admin inquiry notification failed:', error); }
}

async function listRequests(sql, chatId, page = 1) {
  if (!isAdmin(chatId)) return;
  const currentPage = Math.min(Math.max(Number(page) || 1, 1), 1000);
  const offset = (currentPage - 1) * 10;
  const rows = await sql`SELECT id, name, username, platform, need, contact, source,
    to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS created_on
    FROM (
      SELECT id, name, username, platform, need, contact, 'ربات'::text AS source, created_at FROM inquiries
      UNION ALL
      SELECT id, name, NULL::text AS username, platform, description AS need,
        contact, 'سایت'::text AS source, created_at FROM website_inquiries
    ) AS all_inquiries
    ORDER BY created_at DESC LIMIT 10 OFFSET ${offset}`;
  if (!rows.length) return send(chatId, 'در این صفحه درخواستی ثبت نشده است.', adminMenu);
  const lines = rows.map(row =>
    `${row.source} #${row.id} | ${short(row.name, 35)} | ${short(row.platform, 25)}\n${short(row.need, 140)}\nارتباط: ${short(row.contact, 55)}${row.username ? ` · @${row.username}` : ''} · ${row.created_on}`);
  return send(chatId, `📥 درخواست‌ها — صفحه ${currentPage}\n\n${lines.join('\n\n')}\n\nبرای صفحه بعد: /requests ${currentPage + 1}`, adminMenu);
}

async function listChats(sql, chatId) {
  if (!isAdmin(chatId)) return;
  const rows = await sql`SELECT t.chat_id, t.username, t.display_name, t.is_open,
    m.content AS last_content
    FROM support_threads t
    LEFT JOIN LATERAL (
      SELECT content FROM support_messages WHERE chat_id = t.chat_id ORDER BY id DESC LIMIT 1
    ) m ON true
    ORDER BY t.last_user_at DESC NULLS LAST LIMIT 15`;
  if (!rows.length) return send(chatId, 'هنوز گفت‌وگویی ثبت نشده است.', adminMenu);
  const lines = rows.map(row =>
    `${row.is_open ? '🟢' : '⚪️'} ${short(row.display_name || row.username || 'کاربر', 30)} (@${row.username || 'ندارد'})\n${short(row.last_content || 'هنوز پیامی ندارد', 90)}\nشناسه: ${row.chat_id} · /chat ${row.chat_id}`);
  return send(chatId, `💬 گفت‌وگوهای اخیر\n\n${lines.join('\n\n')}\n\nبرای پاسخ، روی پیام کاربر Reply بزنید یا /chat ID را انتخاب کنید.`, adminMenu);
}

async function openSupport(sql, message) {
  const chatId = message.chat.id;
  const user = message.from || {};
  const displayName = [user.first_name, user.last_name].filter(Boolean).join(' ') || 'کاربر';
  await sql`DELETE FROM conversations WHERE chat_id = ${chatId}`;
  await sql`INSERT INTO support_threads (chat_id, username, display_name, is_open, last_user_at)
    VALUES (${chatId}, ${user.username || null}, ${displayName}, true, now())
    ON CONFLICT (chat_id) DO UPDATE SET username = EXCLUDED.username,
      display_name = EXCLUDED.display_name, is_open = true, last_user_at = now()`;
  await send(chatId, 'گفت‌وگو با پشتیبانی فعال شد 💬\nپیام‌تان را همین‌جا بنویسید. پاسخ مدیر در همین ربات برایتان می‌آید. برای پایان، دکمه «پایان گفت‌وگو» را بزنید.', supportMenu);
  try { await send(adminChatId, `💬 گفت‌وگوی پشتیبانی باز شد\nکاربر: ${displayName}\nشناسه: ${chatId}\nنام‌کاربری: @${user.username || 'ندارد'}\nبرای پاسخ، پیام بعدی او را Reply کنید یا /chat ${chatId} را بزنید.`); }
  catch (error) { console.error('Admin support opening notification failed:', error); }
}

async function closeSupport(sql, chatId) {
  await sql`UPDATE support_threads SET is_open = false WHERE chat_id = ${chatId}`;
  await send(chatId, 'گفت‌وگو پایان یافت. هر زمان خواستید دوباره از منو با پشتیبانی صحبت کنید.', mainMenu(chatId));
  try { await send(adminChatId, `🔚 کاربر ${chatId} گفت‌وگو را پایان داد.`); }
  catch (error) { console.error('Admin support closing notification failed:', error); }
}

async function relayUserMessage(sql, message) {
  const chatId = message.chat.id;
  const user = message.from || {};
  const displayName = [user.first_name, user.last_name].filter(Boolean).join(' ') || 'کاربر';
  const content = message.text || message.caption || `[${Object.keys(message).find(key => ['photo', 'document', 'voice', 'video', 'audio', 'sticker'].includes(key)) || 'پیام غیرمتنی'}]`;
  await sql`INSERT INTO support_messages (chat_id, sender, content) VALUES (${chatId}, 'user', ${content})`;
  await sql`UPDATE support_threads SET username = ${user.username || null}, display_name = ${displayName}, last_user_at = now() WHERE chat_id = ${chatId}`;
  try {
    let sent;
    if (message.text && message.text.length < 3500) {
      sent = await send(adminChatId, `💬 ${displayName} | @${user.username || 'ندارد'} | ID: ${chatId}\n\n${message.text}\n\n↩️ برای پاسخ روی این پیام Reply بزنید.`);
    } else {
      await send(adminChatId, `💬 پیام از ${displayName} | @${user.username || 'ندارد'} | ID: ${chatId}`);
      sent = await telegram('copyMessage', { chat_id: adminChatId, from_chat_id: chatId, message_id: message.message_id });
    }
    await sql`INSERT INTO admin_relay_messages (admin_message_id, chat_id)
      VALUES (${sent.message_id}, ${chatId}) ON CONFLICT (admin_message_id) DO NOTHING`;
  } catch (error) {
    console.error('Support relay to admin failed:', error);
    await send(chatId, 'پیام شما ذخیره شد، اما فعلاً ارسال فوری به مدیر ممکن نبود. لطفاً کمی بعد دوباره تلاش کنید.');
  }
}

async function selectAdminChat(sql, chatId, target) {
  if (!isAdmin(chatId) || !Number.isSafeInteger(target) || target <= 0) return send(chatId, 'شناسه کاربر معتبر نیست.', adminMenu);
  const rows = await sql`SELECT chat_id, display_name FROM support_threads WHERE chat_id = ${target}`;
  if (!rows.length) return send(chatId, 'گفت‌وگویی برای این شناسه پیدا نشد.', adminMenu);
  await sql`INSERT INTO admin_state (admin_chat_id, target_chat_id) VALUES (${chatId}, ${target})
    ON CONFLICT (admin_chat_id) DO UPDATE SET target_chat_id = EXCLUDED.target_chat_id, updated_at = now()`;
  const recent = await sql`SELECT sender, content FROM support_messages
    WHERE chat_id = ${target} ORDER BY id DESC LIMIT 5`;
  const history = recent.reverse().map(row => `${row.sender === 'admin' ? 'شما' : 'کاربر'}: ${short(row.content, 180)}`).join('\n');
  return send(chatId, `اکنون به ${rows[0].display_name || target} (ID: ${target}) پاسخ می‌دهید.\n\n${history || 'هنوز پیامی ثبت نشده است.'}\n\nپیام بعدی شما برای او ارسال می‌شود. برای خروج، «پایان پاسخ‌گویی» را بزنید.`, adminChatMenu);
}

async function relayAdminMessage(sql, message, target) {
  const chatId = message.chat.id;
  const rows = await sql`SELECT chat_id FROM support_threads WHERE chat_id = ${target}`;
  if (!rows.length) return send(chatId, 'کاربر پیدا نشد. از «گفت‌وگوهای کاربران» دوباره انتخاب کنید.', adminMenu);
  if (message.text) await send(target, `💬 پاسخ پشتیبانی OrderBot:\n\n${message.text}`, supportMenu);
  else await telegram('copyMessage', { chat_id: target, from_chat_id: chatId, message_id: message.message_id });
  await sql`INSERT INTO support_messages (chat_id, sender, content)
    VALUES (${target}, 'admin', ${message.text || message.caption || '[فایل یا رسانه]'})`;
  await sql`UPDATE support_threads SET is_open = true, last_admin_at = now() WHERE chat_id = ${target}`;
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
  const [rawCommand, argument] = text.startsWith('/') ? text.split(/\s+/, 2) : ['', ''];
  const command = rawCommand.slice(1).split('@')[0];

  if (command === 'start') {
    if (isAdmin(chatId)) await sql`DELETE FROM admin_state WHERE admin_chat_id = ${chatId}`;
    const user = message.from || {};
    const name = [user.first_name, user.last_name].filter(Boolean).join(' ') || 'نامشخص';
    try { await send(adminChatId, `🚀 شروع ربات\nنام: ${name}\nشناسه: ${chatId}\nنام‌کاربری: @${user.username || 'ندارد'}`); }
    catch (error) { console.error('Start notification failed:', error); }
    return show(chatId, 'start');
  }
  if (command === 'myid') return send(chatId, `شناسه چت شما: ${chatId}`, mainMenu(chatId));
  if (text === keys.back || command === 'cancel') {
    await sql`DELETE FROM conversations WHERE chat_id = ${chatId}`;
    if (isAdmin(chatId)) await sql`DELETE FROM admin_state WHERE admin_chat_id = ${chatId}`;
    if (!isAdmin(chatId)) await sql`UPDATE support_threads SET is_open = false WHERE chat_id = ${chatId}`;
    return show(chatId, 'start');
  }

  if (isAdmin(chatId)) {
    if (text === keys.requests || command === 'requests') return listRequests(sql, chatId, argument);
    if (text === keys.chats || command === 'chats') return listChats(sql, chatId);
    if (text === keys.endAdmin || command === 'endchat') {
      await sql`DELETE FROM admin_state WHERE admin_chat_id = ${chatId}`;
      return send(chatId, 'حالت پاسخ‌گویی پایان یافت.', adminMenu);
    }
    if (command === 'chat') return selectAdminChat(sql, chatId, Number(argument));
    const replyId = message.reply_to_message?.message_id;
    if (replyId) {
      const mapped = await sql`SELECT chat_id FROM admin_relay_messages WHERE admin_message_id = ${replyId}`;
      if (mapped.length) return relayAdminMessage(sql, message, Number(mapped[0].chat_id));
    }
  }

  const menuActions = {
    [keys.services]: 'services', [keys.orderbot]: 'orderbot',
    [keys.delivery]: 'delivery', [keys.process]: 'process',
    [keys.platforms]: 'platforms'
  };
  if (text === keys.request || command === 'request') return beginRequest(sql, chatId);
  if (text === keys.support || command === 'support') return openSupport(sql, message);
  if (text === keys.endSupport && !isAdmin(chatId)) return closeSupport(sql, chatId);
  if (menuActions[text]) return show(chatId, menuActions[text]);
  const selectedService = Object.entries(services).find(([, [title]]) => title === text);
  if (selectedService) return show(chatId, `service:${selectedService[0]}`);
  if (commands.some(([name]) => name === command)) return show(chatId, command);

  if (isAdmin(chatId)) {
    const state = await sql`SELECT target_chat_id FROM admin_state WHERE admin_chat_id = ${chatId}`;
    if (state[0]?.target_chat_id) return relayAdminMessage(sql, message, Number(state[0].target_chat_id));
  }
  const form = await sql`SELECT 1 FROM conversations WHERE chat_id = ${chatId}`;
  if (form.length) return continueRequest(sql, chatId, message.from?.username, text);
  const support = await sql`SELECT is_open FROM support_threads WHERE chat_id = ${chatId}`;
  if (support[0]?.is_open && !isAdmin(chatId)) return relayUserMessage(sql, message);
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
    try { await handle(sql, req.body); }
    catch (error) {
      await sql`DELETE FROM telegram_updates WHERE update_id = ${req.body.update_id}`;
      throw error;
    }
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error('Webhook failed:', error);
    return res.status(500).json({ error: 'Webhook processing failed' });
  }
}
