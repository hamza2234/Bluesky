import {useEffect, useState} from 'react'
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native'
import {useSafeAreaInsets} from 'react-native-safe-area-context'
import {WebView} from 'react-native-webview'

import {PX, palette} from './theme'

function jsString(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r?\n/g, ' ')
}

const IMAGE_EXT = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif'])

function buildImageHtml(url: string, watermark: string): string {
  const src = jsString(url)
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=5, user-scalable=yes"/>
<style>
  html,body{margin:0;padding:0;background:#0b0b0f;color:#fff;font-family:-apple-system,system-ui,sans-serif}
  #bar{position:fixed;top:0;left:0;right:0;height:48px;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:0 12px;background:#15151c;z-index:20}
  #bar .btn{background:#1083FE;border:0;color:#fff;font-weight:800;border-radius:9px;padding:7px 14px;font-size:17px}
  #bar #info{font-size:12px;opacity:.75}
  #wrap{padding:56px 8px 24px;text-align:center}
  #img{display:inline-block;background:#fff;box-shadow:0 3px 16px #0009;max-width:none}
  #err{display:none;padding:90px 24px;text-align:center;color:#FF5470;font-size:15px}
</style>
</head>
<body>
<div id="bar"><button class="btn" id="out">−</button><span id="info">جارٍ التحميل…</span><button class="btn" id="in">+</button></div>
<div id="err"></div>
<div id="wrap"><img id="img" src="${src}" alt=""/></div>
<script>
(function(){
  var img=document.getElementById('img'), info=document.getElementById('info'), err=document.getElementById('err');
  var zoom=1, base=0;
  function apply(){ if(!base) return; img.style.width=Math.round(base*zoom)+'px'; info.textContent=Math.round(zoom*100)+'%'; }
  function fit(){ base=Math.min(window.innerWidth-16, img.naturalWidth||window.innerWidth-16); zoom=1; apply(); }
  img.addEventListener('load',fit);
  img.addEventListener('error',function(){ err.style.display='block'; err.textContent='تعذّر فتح المخطط. تحقق من الاتصال.'; info.textContent='خطأ'; });
  document.getElementById('in').onclick=function(){ zoom=Math.min(8, zoom*1.25); apply(); };
  document.getElementById('out').onclick=function(){ zoom=Math.max(0.2, zoom/1.25); apply(); };
  window.addEventListener('resize',function(){ if(img.complete&&img.naturalWidth) fit(); });
})();
</script>
</body>
</html>`
}

function buildHtml(url: string, watermark: string, kind = ''): string {
  if (IMAGE_EXT.has(String(kind).toLowerCase())) return buildImageHtml(url, watermark)
  const pdfUrl = jsString(url)
  const wm = jsString(watermark)
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=5, user-scalable=yes"/>
<style>
  html,body{margin:0;padding:0;background:#0b0b0f;color:#fff;font-family:-apple-system,system-ui,sans-serif}
  #bar{position:fixed;top:0;left:0;right:0;height:48px;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:0 12px;background:#15151c;z-index:20}
  #bar .btn{background:#1083FE;border:0;color:#fff;font-weight:800;border-radius:9px;padding:7px 14px;font-size:17px}
  #bar #info{font-size:12px;opacity:.75}
  #pages{padding:58px 8px 30px;overflow-x:auto}
  .page{position:relative;margin:0 auto 14px;background:#fff;box-shadow:0 3px 16px #0009;width:max-content}
  .page canvas{display:block}
  .wm{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;overflow:hidden}
  .wm span{color:rgba(0,0,0,.09);font-size:22px;font-weight:900;transform:rotate(-28deg);white-space:nowrap;letter-spacing:1px}
  #err{display:none;padding:90px 24px;text-align:center;color:#FF5470;font-size:15px;line-height:24px}
  #load{position:fixed;top:48px;left:0;right:0;padding:16px;text-align:center;font-size:13px;opacity:.75}
</style>
</head>
<body>
<div id="bar">
  <button class="btn" id="out">−</button>
  <span id="info">جارٍ التحميل…</span>
  <button class="btn" id="in">+</button>
</div>
<div id="err"></div>
<div id="load">جارٍ تجهيز المخطط…</div>
<div id="pages"></div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
<script>
(function(){
  var PDF_URL = "${pdfUrl}";
  var WATERMARK = "${wm}";
  var pagesEl = document.getElementById('pages');
  var errEl = document.getElementById('err');
  var infoEl = document.getElementById('info');
  var loadEl = document.getElementById('load');
  function fail(msg){ loadEl.style.display='none'; errEl.style.display='block'; errEl.textContent=msg; pagesEl.innerHTML=''; infoEl.textContent=''; }
  if(!window.pdfjsLib){ fail('تعذّر تحميل عارض المخططات. تحقق من الاتصال بالإنترنت.'); return; }
  var pdfDoc=null, zoom=1, baseScale=1, busy=false;
  function renderAll(){
    if(!pdfDoc || busy) return;
    busy=true;
    pagesEl.innerHTML='';
    var tasks=[];
    for(var n=1;n<=pdfDoc.numPages;n++){
      tasks.push((function(num){
        return pdfDoc.getPage(num).then(function(page){
          var vp1=page.getViewport({scale:1});
          var scale=baseScale*zoom;
          var vp=page.getViewport({scale:scale});
          var wrap=document.createElement('div'); wrap.className='page';
          var canvas=document.createElement('canvas');
          var ctx=canvas.getContext('2d');
          var ratio=Math.min(window.devicePixelRatio||1, 2);
          canvas.width=Math.floor(vp.width*ratio);
          canvas.height=Math.floor(vp.height*ratio);
          canvas.style.width=vp.width+'px';
          canvas.style.height=vp.height+'px';
          ctx.scale(ratio, ratio);
          wrap.appendChild(canvas);
          var wmEl=document.createElement('div'); wmEl.className='wm';
          var wmText=document.createElement('span'); wmText.textContent=WATERMARK; wmEl.appendChild(wmText);
          wrap.appendChild(wmEl);
          pagesEl.appendChild(wrap);
          return page.render({canvasContext:ctx, viewport:vp}).promise;
        });
      })(n));
    }
    Promise.all(tasks).then(function(){
      loadEl.style.display='none';
      infoEl.textContent = pdfDoc.numPages + ' صفحة · تكبير ' + Math.round(zoom*100) + '%';
      busy=false;
    }).catch(function(e){ fail('تعذّر عرض المخطط: ' + (e && e.message ? e.message : 'خطأ غير معروف')); busy=false; });
  }
  document.getElementById('in').onclick=function(){ zoom=Math.min(zoom+0.5,16); renderAll(); };
  document.getElementById('out').onclick=function(){ zoom=Math.max(zoom-0.5,0.5); renderAll(); };
  function start(){
    pdfjsLib.getDocument({url: PDF_URL, withCredentials: false}).promise.then(function(doc){
      pdfDoc=doc;
      return doc.getPage(1).then(function(p){
        var vp=p.getViewport({scale:1});
        baseScale=Math.max(0.3, (window.innerWidth - 16) / vp.width);
        renderAll();
      });
    }).catch(function(e){
      fail('تعذّر فتح المخطط. ' + (e && e.message ? e.message : ''));
    });
  }
  var WORKER_URL='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  fetch(WORKER_URL).then(function(r){return r.text()}).then(function(t){
    var blob=new Blob([t],{type:'application/javascript'});
    pdfjsLib.GlobalWorkerOptions.workerSrc=URL.createObjectURL(blob);
    start();
  }).catch(function(){
    pdfjsLib.GlobalWorkerOptions.workerSrc=WORKER_URL;
    start();
  });
})();
</script>
</body>
</html>`
}

export function SchematicViewer({
  visible,
  url,
  title,
  watermark,
  kind = '',
  onClose,
}: {
  visible: boolean
  url: string
  title?: string
  watermark: string
  kind?: string
  onClose: () => void
}) {
  const c = palette(useColorScheme())
  const insets = useSafeAreaInsets()
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setError(null)
  }, [url])

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}>
      <View
        style={[
          styles.root,
          {
            backgroundColor: c.bg,
            paddingTop: insets.top,
            paddingBottom: insets.bottom,
          },
        ]}>
        <View style={[styles.bar, {borderBottomColor: c.surface2}]}>
          <Text style={[styles.title, {color: c.text}]} numberOfLines={1}>
            {title || 'المخطط'}
          </Text>
          <Pressable
            onPress={onClose}
            style={[styles.close, {borderColor: c.surface2}]}>
            <Text style={[styles.closeText, {color: c.text}]}>إغلاق</Text>
          </Pressable>
        </View>
        {error ? (
          <View style={styles.center}>
            <Text style={[styles.error, {color: PX.danger}]}>{error}</Text>
          </View>
        ) : visible && url ? (
          <WebView
            originWhitelist={['*']}
            source={{html: buildHtml(url, watermark, kind)}}
            style={styles.web}
            javaScriptEnabled
            domStorageEnabled
            allowsInlineMediaPlayback
            setBuiltInZoomControls
            setDisplayZoomControls={false}
            onError={() => setError('تعذّر فتح المخطط. تحقق من الاتصال.')}
          />
        ) : null}
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  root: {flex: 1},
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: {fontSize: 16, fontWeight: '900'},
  close: {
    borderWidth: 1.2,
    borderRadius: PX.r.sm,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  closeText: {fontSize: 13, fontWeight: '800'},
  web: {flex: 1, backgroundColor: '#0b0b0f'},
  center: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24},
  error: {fontSize: 14, textAlign: 'center', lineHeight: 22},
})
