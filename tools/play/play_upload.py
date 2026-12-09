#!/usr/bin/env python3
"""رفع حزمة AAB إلى Google Play عبر androidpublisher v3 بحساب خدمة.

بلا تبعيات خارجية: التوقيع (RS256) عبر `openssl` CLI، والطلبات عبر urllib.
هذا مقصود — البيئة قد تخلو من google-auth/googleapiclient، وسكربت يحتاج
`pip install` يفشل في اللحظة الحرجة.

الاستعمال:
    X_PLAY_SA_JSON=/path/sa.json python3 play_upload.py \
        --aab build/app/outputs/bundle/release/app-release.aab \
        --track production --status draft

    # فحص بلا رفع فعلي:
    ... --dry-run

الترتيب (نفس ما وثّقته AGENTS.md ويعمل):
    edits.insert -> bundles.upload (resumable) -> tracks.update
    -> edits.validate -> edits.commit
"""

from __future__ import annotations

import argparse
import base64
import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

PKG = 'com.xapphamza.phonex'
SCOPE = 'https://www.googleapis.com/auth/androidpublisher'
API = 'https://androidpublisher.googleapis.com/androidpublisher/v3'
# رفع الحزمة يحتاج بادئة /upload/ وإلا ردّ Google «Upload file must be provided».
UPLOAD_API = 'https://androidpublisher.googleapis.com/upload/androidpublisher/v3'
TOKEN_URI = 'https://oauth2.googleapis.com/token'


def b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b'=').decode('ascii')


def die(msg: str, code: int = 1):
    print(f'✗ {msg}', file=sys.stderr)
    raise SystemExit(code)


def load_sa(path_or_json: str) -> dict:
    """يقبل مسار ملف أو محتوى JSON مباشر (كما يُمرَّر من سرّ CI)."""
    if os.path.isfile(path_or_json):
        with open(path_or_json, encoding='utf-8') as fh:
            return json.load(fh)
    try:
        return json.loads(path_or_json)
    except json.JSONDecodeError:
        die('تعذّر قراءة حساب الخدمة: ليس مسار ملف صالحاً ولا JSON صالحاً')


def access_token(sa: dict) -> str:
    """JWT مُوقَّع بـRS256 عبر openssl، ثم مقايضته برمز وصول."""
    now = int(time.time())
    header = {'alg': 'RS256', 'typ': 'JWT'}
    claims = {
        'iss': sa['client_email'],
        'scope': SCOPE,
        'aud': sa.get('token_uri', TOKEN_URI),
        'iat': now,
        'exp': now + 3600,
    }
    signing_input = (
        b64url(json.dumps(header, separators=(',', ':')).encode())
        + '.'
        + b64url(json.dumps(claims, separators=(',', ':')).encode())
    ).encode('ascii')

    key = sa.get('private_key', '')
    if 'BEGIN' not in key:
        die('حقل private_key في حساب الخدمة غير صالح')

    with tempfile.NamedTemporaryFile('w', suffix='.pem', delete=False) as fh:
        fh.write(key)
        key_path = fh.name
    os.chmod(key_path, 0o600)
    try:
        sig = subprocess.run(
            ['openssl', 'dgst', '-sha256', '-sign', key_path],
            input=signing_input, capture_output=True, check=True,
        ).stdout
    except FileNotFoundError:
        die('openssl غير مثبّت — لا سبيل لتوقيع JWT بدونه')
    except subprocess.CalledProcessError as exc:
        die(f'فشل توقيع JWT: {exc.stderr.decode(errors="replace")[:200]}')
    finally:
        os.unlink(key_path)

    jwt = signing_input.decode() + '.' + b64url(sig)
    body = urllib.parse.urlencode({
        'grant_type': 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        'assertion': jwt,
    }).encode()

    req = urllib.request.Request(
        sa.get('token_uri', TOKEN_URI), data=body,
        headers={'Content-Type': 'application/x-www-form-urlencoded'},
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            return json.load(resp)['access_token']
    except urllib.error.HTTPError as exc:
        die(f'رفض Google المصادقة ({exc.code}): '
            f'{exc.read().decode(errors="replace")[:300]}')


def api(token: str, method: str, path: str, *, body=None, raw=None, ctype=None):
    """نداء واحد لواجهة androidpublisher. يرفع استثناءً برسالة Google عند الفشل."""
    data = None
    headers = {'Authorization': f'Bearer {token}'}
    if raw is not None:
        data = raw
        headers['Content-Type'] = ctype or 'application/octet-stream'
    elif body is not None:
        data = json.dumps(body).encode()
        headers['Content-Type'] = 'application/json'

    req = urllib.request.Request(f'{API}{path}', data=data, headers=headers,
                                 method=method)
    try:
        with urllib.request.urlopen(req, timeout=600) as resp:
            payload = resp.read()
            return json.loads(payload) if payload else {}
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode(errors='replace')
        try:
            msg = json.loads(detail)['error'].get('message', detail)
        except Exception:
            msg = detail
        raise RuntimeError(f'HTTP {exc.code}: {msg[:400]}') from None


def upload_resumable(token: str, pkg: str, edit_id: str, aab: str) -> dict:
    """bundles.upload بجلسة resumable — يتحمّل الملفات الكبيرة (100MB+)."""
    size = os.path.getsize(aab)
    path = f'/applications/{pkg}/edits/{edit_id}/bundles?uploadType=resumable'
    req = urllib.request.Request(
        f'{UPLOAD_API}{path}', data=b'', method='POST',
        headers={
            'Authorization': f'Bearer {token}',
            'Content-Type': 'application/json',
            'X-Upload-Content-Type': 'application/octet-stream',
            'X-Upload-Content-Length': str(size),
        },
    )
    with urllib.request.urlopen(req, timeout=120) as resp:
        session = resp.headers['Location']

    with open(aab, 'rb') as fh:
        data = fh.read()
    put = urllib.request.Request(
        session, data=data, method='PUT',
        headers={'Content-Type': 'application/octet-stream',
                 'Content-Length': str(size)},
    )
    try:
        with urllib.request.urlopen(put, timeout=1800) as resp:
            return json.loads(resp.read() or b'{}')
    except urllib.error.HTTPError as exc:
        raise RuntimeError(f'فشل رفع الحزمة: HTTP {exc.code} '
                           f'{exc.read().decode(errors="replace")[:300]}') from None


def main():
    ap = argparse.ArgumentParser(description='رفع AAB إلى Google Play')
    ap.add_argument('--aab', required=True, help='مسار ملف .aab')
    ap.add_argument('--track', default='production',
                    choices=['internal', 'alpha', 'beta', 'production'])
    ap.add_argument('--status', default='draft',
                    choices=['draft', 'completed', 'halted', 'inProgress'],
                    help='draft لا يصل للمستخدمين حتى تضغط «بدء الإطلاق»')
    ap.add_argument('--notes', default='', help='ملاحظات الإصدار (عربي)')
    ap.add_argument('--sa', default=os.environ.get('X_PLAY_SA_JSON', ''),
                    help='مسار/محتوى JSON لحساب الخدمة (افتراضياً X_PLAY_SA_JSON)')
    ap.add_argument('--package', default=os.environ.get('X_PLAY_PACKAGE', PKG))
    ap.add_argument('--dry-run', action='store_true',
                    help='يتحقق من الاعتماد والحزمة ثم يتوقف قبل أي كتابة')
    args = ap.parse_args()

    pkg = args.package

    if not args.sa:
        die('لا حساب خدمة: مرّر --sa أو اضبط X_PLAY_SA_JSON')
    if not os.path.isfile(args.aab):
        die(f'ملف الحزمة غير موجود: {args.aab}')

    sa = load_sa(args.sa)
    print(f'• حساب الخدمة: {sa.get("client_email", "?")}')
    print(f'• الحزمة: {pkg} | المسار: {args.track} | الحالة: {args.status}')
    print(f'• الملف: {args.aab} ({os.path.getsize(args.aab)/1e6:.1f} MB)')

    token = access_token(sa)
    print('✓ مُصادَق')

    if args.dry_run:
        print('✓ (تجريبي) المصادقة نجحت — لم يُكتب شيء')
        return

    edit_id = api(token, 'POST', f'/applications/{pkg}/edits', body={})['id']
    print(f'✓ فُتح تعديل: {edit_id}')

    try:
        up = upload_resumable(token, pkg, edit_id, args.aab)
        code = up.get('versionCode')
        print(f'✓ رُفعت الحزمة — versionCode={code}')

        release = {'name': f"{up.get('versionName', '')} ({code})",
                   'versionCodes': [str(code)], 'status': args.status}
        if args.notes:
            release['releaseNotes'] = [{'language': 'ar', 'text': args.notes}]

        api(token, 'PUT', f'/applications/{pkg}/edits/{edit_id}/tracks/{args.track}',
            body={'track': args.track, 'releases': [release]})
        print(f'✓ ضُبط المسار {args.track} على {code}')

        api(token, 'POST', f'/applications/{pkg}/edits/{edit_id}:validate')
        api(token, 'POST', f'/applications/{pkg}/edits/{edit_id}:commit')
        print(f'✅ تم الرفع والالتزام — {args.track} = {code} ({args.status})')
    except RuntimeError as exc:
        try:  # لا نترك تعديلاً معلّقاً عند الفشل
            api(token, 'DELETE', f'/applications/{pkg}/edits/{edit_id}')
        except Exception:
            pass
        msg = str(exc)
        low = msg.lower()
        if any(k in low for k in ('not yet', 'activation', 'upload key',
                                  'does not match', 'not valid')):
            die(f'{msg}\n\n⟵ مفتاح التحميل الجديد لم يُفعَّل بعد. '
                f'انتظر بريد الموافقة من Google وتاريخ التفعيل، ثم أعد التشغيل.')
        die(f'فشل الرفع: {msg}')


if __name__ == '__main__':
    main()
