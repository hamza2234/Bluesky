# story-api — خادم Story/Phone X المستقل

خادم Cloudflare **مستقل تمامًا** لميزتي «التوافقات» و«المخططات» في تطبيق Story.
لا يقرأ ولا يكتب أي مورد من تطبيق «فون إكس» (`x-app-*`). كل الموارد جديدة باسم `story-*`.

## الهوية والأمان
- الهوية = جلسة AT Protocol الحقيقية للمستخدم: العميل يرسل `did` + `accessJwt`،
  والخادم يتحقّق منهما عبر PDS الخاص بالمستخدم (`com.atproto.server.getSession`).
- **لا يثق بالعميل**: لا يقبل `did` وحده؛ يجب أن يصادق عليه توكن صالح.
- الاشتراك يُخزَّن مفتاحه **DID** في `story-db` (اشتراك لكل حساب).
- **البوابة على مسارات المحتوى فقط** (`/v1/schematics`, `/v1/file/*`, `/v1/compat`).
  تسجيل الدخول وبقية التطبيق لا تمرّ بها ⇒ عند انتهاء الاشتراك تُقفل الشاشتان فقط.

## المسارات
| Method | Path | الوصف |
|---|---|---|
| GET  | `/health` | فحص حياة |
| POST | `/v1/xapp/session` | تحقق الجلسة + إرجاع الاشتراك |
| GET  | `/v1/xapp/subscription` | حالة اشتراك الحساب الحالي |
| GET  | `/v1/schematics` | قائمة المخططات (اشتراك فعّال) |
| GET  | `/v1/file/:id` | تنزيل مخطط (اشتراك فعّال) |
| GET  | `/v1/compat?q=` | بحث التوافقات (اشتراك فعّال) — المصدر يُربَط لاحقًا |
| POST | `/v1/owner/grant` | منح/تمديد اشتراك (مفتاح المالك) |

## الإعداد (حساب Cloudflare **منفصل** — عزل تام)
```bash
cd story-api
npm install

# 1) D1 جديد
npx wrangler d1 create story-db
#    انسخ database_id إلى wrangler.toml

# 2) R2 جديد
npx wrangler r2 bucket create story-schematics
npx wrangler r2 bucket create story-media

# 3) KV جديد
npx wrangler kv namespace create STORY_QUOTA
#    انسخ id إلى wrangler.toml

# 4) المخطط
npx wrangler d1 execute story-db --file=schema.sql --remote

# 5) مفتاح المالك (سرّ مستقل — لا تستخدم مفاتيح فون إكس)
npx wrangler secret put STORY_OWNER_KEY

# 6) النشر
npx wrangler deploy
```

بعد النشر، اضبط في تطبيق Story:
```
EXPO_PUBLIC_PHONEX_API=https://story-api.<your-subdomain>.workers.dev
```

## منح اشتراك لحساب
```bash
curl -X POST "$STORY_API/v1/owner/grant" \
  -H "x-owner-key: $STORY_OWNER_KEY" -H "content-type: application/json" \
  -d '{"did":"did:plc:xxxx","plan":"monthly","days":30}'
```

## عزل (مهم)
- لا تستخدم `x-app-api` / `x-app-db` / `x-app-quota` / `s-finder` أو أي مورد فون إكس.
- حساب Cloudflare منفصل يمنح عزلًا حتى على مستوى حصص الخطة والفواتير.
