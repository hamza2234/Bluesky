import {useTheme} from '#/alf'
import {useEffect, useState} from 'react'
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import {useSafeAreaInsets} from 'react-native-safe-area-context'
import {WebView} from 'react-native-webview'

import {PX, palette} from './theme'
import {phoneXText} from './i18n'

function jsString(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r?\n/g, ' ')
}

const IMAGE_EXT = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif'])

/**
 * محرّك العرض: تكبير بإصبعين، سحب حر، تكبير لا نهائي (حتى 64×)، نقر مزدوج،
 * وإعادة رسم صفحات PDF بدقة أعلى عند التكبير حتى تبقى المسارات حادة.
 */
const ENGINE = `
<style>
  html,body{margin:0;height:100%;background:#000;overflow:hidden;font-family:-apple-system,system-ui,sans-serif;
    -webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
  #stage{position:fixed;inset:0;overflow:hidden;touch-action:none;background:#000}
  #content{position:absolute;left:0;top:0;width:max-content;transform-origin:0 0;will-change:transform}
  #content img{display:block;max-width:none;image-rendering:auto}
  .page{position:relative;background:#fff;margin:0 auto 12px;box-shadow:0 2px 14px #000a;width:max-content}
  .page canvas{display:block}
  .wm{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;overflow:hidden}
  .wm span{color:rgba(0,0,0,.06);font-size:22px;font-weight:900;transform:rotate(-28deg);white-space:nowrap}
  #hud{position:fixed;left:0;right:0;bottom:0;display:flex;align-items:center;justify-content:center;gap:10px;
    padding:12px 12px 18px;background:linear-gradient(to top,#000e,#0000);z-index:30}
  .btn{background:#1b1b23;color:#fff;border:1px solid #2e2e3a;border-radius:14px;min-width:52px;height:48px;
    font-size:20px;font-weight:800;display:flex;align-items:center;justify-content:center}
  .btn:active{background:#FF7A18;border-color:#FF7A18}
  #pct{color:#fff;font-size:13px;font-weight:800;min-width:62px;text-align:center;background:#1b1b23;
    border:1px solid #2e2e3a;border-radius:14px;height:48px;display:flex;align-items:center;justify-content:center}
  #msg{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;color:#8a8a96;font-size:14px;
    text-align:center;padding:28px;line-height:24px;z-index:10}
</style>
<div id="stage"><div id="content"></div></div>
<div id="msg">جارٍ التحميل…</div>
<div id="hud">
  <button class="btn" id="out">−</button>
  <button class="btn" id="fit">⤢</button>
  <div id="pct">100%</div>
  <button class="btn" id="in">+</button>
</div>
<script>
(function(){
  var stage=document.getElementById('stage'), content=document.getElementById('content'),
      pct=document.getElementById('pct'), msg=document.getElementById('msg');
  var s=1, tx=0, ty=0, W=0, H=0, cw=0, ch=0, MIN=0.05, MAX=64, fitScale=1;
  function apply(){ content.style.transform='translate3d('+tx+'px,'+ty+'px,0) scale('+s+')';
    pct.textContent=Math.round(s*100)+'%'; }
  function measure(){ W=stage.clientWidth; H=stage.clientHeight; cw=content.offsetWidth; ch=content.offsetHeight; }
  var fitMode='contain';
  function fit(){ measure(); if(!cw||!ch) return; s=Math.min(W/cw,H/ch); fitScale=s;
    tx=(W-cw*s)/2; ty=(H-ch*s)/2; apply(); }
  function fitWidth(){ measure(); if(!cw) return; s=W/cw; fitScale=s; tx=0; ty=0; apply(); }
  function doFit(){ if(fitMode==='width') fitWidth(); else fit(); }
  function zoomAt(f,cx,cy){ var minS=Math.max(MIN,fitScale*0.85);
    var ns=Math.max(minS,Math.min(MAX,s*f)); var k=ns/s;
    tx=cx-(cx-tx)*k; ty=cy-(cy-ty)*k; s=ns; apply(); }
  var pts={}, lastDist=0, lastMid=null, panning=false, last=null;
  function dist(a,b){var dx=a.x-b.x,dy=a.y-b.y;return Math.sqrt(dx*dx+dy*dy);}
  function mid(a,b){return {x:(a.x+b.x)/2,y:(a.y+b.y)/2};}
  stage.addEventListener('touchstart',function(e){
    for(var i=0;i<e.changedTouches.length;i++){var t=e.changedTouches[i];pts[t.identifier]={x:t.clientX,y:t.clientY};}
    var ids=Object.keys(pts);
    if(ids.length===1){panning=true;last=pts[ids[0]];}
    else if(ids.length>=2){panning=false;lastDist=dist(pts[ids[0]],pts[ids[1]]);lastMid=mid(pts[ids[0]],pts[ids[1]]);}
  },{passive:false});
  stage.addEventListener('touchmove',function(e){
    e.preventDefault();
    for(var i=0;i<e.changedTouches.length;i++){var t=e.changedTouches[i];if(pts[t.identifier])pts[t.identifier]={x:t.clientX,y:t.clientY};}
    var ids=Object.keys(pts);
    if(ids.length>=2){
      var a=pts[ids[0]],b=pts[ids[1]],d=dist(a,b),m=mid(a,b);
      if(lastDist>0) zoomAt(d/lastDist,m.x,m.y);
      if(lastMid){tx+=m.x-lastMid.x;ty+=m.y-lastMid.y;apply();}
      lastDist=d;lastMid=m;
    } else if(ids.length===1&&panning){
      var p=pts[ids[0]];if(last){tx+=p.x-last.x;ty+=p.y-last.y;apply();}last=p;
    }
  },{passive:false});
  function endTouch(e){
    for(var i=0;i<e.changedTouches.length;i++) delete pts[e.changedTouches[i].identifier];
    var n=Object.keys(pts).length;
    if(n<2){lastDist=0;lastMid=null;}
    if(n===1){panning=true;last=pts[Object.keys(pts)[0]];}
    if(n===0){panning=false;last=null;onZoomEnd();}
  }
  stage.addEventListener('touchend',endTouch);
  stage.addEventListener('touchcancel',endTouch);
  var lastTap=0,lx=0,ly=0;
  stage.addEventListener('click',function(e){
    var now=Date.now();
    if(now-lastTap<300&&Math.abs(e.clientX-lx)<40&&Math.abs(e.clientY-ly)<40){
      zoomAt(s>1.2?1/s:2.6,e.clientX,e.clientY);onZoomEnd();lastTap=0;
    } else {lastTap=now;lx=e.clientX;ly=e.clientY;}
  });
  document.getElementById('in').onclick=function(){zoomAt(1.4,W/2,H/2);onZoomEnd();};
  document.getElementById('out').onclick=function(){zoomAt(1/1.4,W/2,H/2);onZoomEnd();};
  document.getElementById('fit').onclick=function(){doFit();onZoomEnd();};
  function fail(t){msg.style.display='flex';msg.textContent=t;}
  var onZoomEnd=function(){};
  window.__engine={stage:stage,content:content,msg:msg,fit:doFit,zoomAt:zoomAt,
    setFitMode:function(m){fitMode=m;},setZoomEnd:function(f){onZoomEnd=f;},fail:fail,
    getScale:function(){return s;}};
})();
</script>
`

function imageHtml(url: string, watermark: string): string {
  const src = jsString(url)
  const wm = jsString(watermark)
  return `<!doctype html>
<html><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"/>
</head><body>
${ENGINE}
<script>
(function(){
  var E=window.__engine;
  var img=new Image();
  img.onload=function(){
    var wrap=document.createElement('div');
    wrap.style.position='relative';wrap.style.display='inline-block';
    wrap.appendChild(img);
    if("${wm}"){var w=document.createElement('div');w.className='wm';
      var sp=document.createElement('span');sp.textContent="${wm}";w.appendChild(sp);wrap.appendChild(w);}
    E.content.appendChild(wrap);
    E.msg.style.display='none';
    E.fit();
  };
  img.onerror=function(){E.fail('تعذّر فتح المخطط. تحقق من الاتصال.');};
  img.src="${src}";
  window.addEventListener('resize',function(){E.fit();});
})();
</script>
</body></html>`
}

function pdfHtml(url: string, watermark: string): string {
  const pdfUrl = jsString(url)
  const wm = jsString(watermark)
  return `<!doctype html>
<html><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"/>
</head><body>
${ENGINE}
<script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
<script>
(function(){
  var E=window.__engine, doc=null, base=1, pages=[], timer=null;
  var DPR=Math.min(window.devicePixelRatio||1,3);
  var MAXW=4096;
  function renderPage(i,quality){
    var p=pages[i]; if(!p||p.rendering) return;
    var vpCss=p.page.getViewport({scale:base});
    var target=base*quality;
    if(vpCss.width*target*DPR>MAXW) target=MAXW/(vpCss.width*DPR);
    if(p.renderedQuality&&p.renderedQuality>=target*0.98) return;
    p.rendering=true;
    var vp=p.page.getViewport({scale:target});
    var off=document.createElement('canvas');
    off.width=Math.floor(vp.width*DPR);
    off.height=Math.floor(vp.height*DPR);
    var octx=off.getContext('2d');
    octx.setTransform(1,0,0,1,0,0);
    octx.scale(DPR,DPR);
    p.page.render({canvasContext:octx,viewport:vp}).promise.then(function(){
      var canvas=p.canvas, ctx=canvas.getContext('2d');
      canvas.width=off.width;
      canvas.height=off.height;
      canvas.style.width=Math.floor(vpCss.width)+'px';
      canvas.style.height=Math.floor(vpCss.height)+'px';
      ctx.setTransform(1,0,0,1,0,0);
      ctx.drawImage(off,0,0);
      p.renderedQuality=target;p.rendering=false;
    }).catch(function(){p.rendering=false;});
  }
  function renderAll(q){ for(var i=0;i<pages.length;i++) renderPage(i,q); }
  function visiblePages(){
    var st=E.stage.getBoundingClientRect(), out=[];
    for(var i=0;i<pages.length;i++){
      var r=pages[i].canvas.getBoundingClientRect();
      if(r.bottom>st.top-80&&r.top<st.bottom+80) out.push(i);
    }
    return out;
  }
  function sharpNow(){
    if(!doc) return;
    var q=Math.min(8,Math.max(2,E.getScale()));
    var vis=visiblePages();
    for(var i=0;i<vis.length;i++) renderPage(vis[i],q);
  }
  E.setZoomEnd(function(){ if(timer) clearTimeout(timer); timer=setTimeout(sharpNow,220); });
  function start(){
    var W=window.innerWidth;
    doc.getPage(1).then(function(first){
      base=W/first.getViewport({scale:1}).width;
      var jobs=[];
      for(var n=1;n<=doc.numPages;n++){
        jobs.push((function(num){
          return doc.getPage(num).then(function(pg){
            var wrap=document.createElement('div');wrap.className='page';
            var canvas=document.createElement('canvas');
            wrap.appendChild(canvas);
            if("${wm}"){var w=document.createElement('div');w.className='wm';
              var sp=document.createElement('span');sp.textContent="${wm}";w.appendChild(sp);wrap.appendChild(w);}
            E.content.appendChild(wrap);
            pages.push({page:pg,canvas:canvas,renderedQuality:0,rendering:false});
          });
        })(n));
      }
      return Promise.all(jobs);
    }).then(function(){
      E.msg.style.display='none';
      E.setFitMode('width');
      renderAll(2);
      E.fit();
      setTimeout(function(){renderAll(2);E.fit();},80);
    }).catch(function(e){E.fail('تعذّر عرض المخطط: '+(e&&e.message?e.message:'خطأ'));});
  }
  var WORKER='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  function boot(){
    pdfjsLib.getDocument({url:"${pdfUrl}",withCredentials:false}).promise
      .then(function(d){doc=d;start();})
      .catch(function(e){E.fail('تعذّر فتح المخطط. '+(e&&e.message?e.message:''));});
  }
  if(!window.pdfjsLib){E.fail('تعذّر تحميل العارض. تحقق من الاتصال.');return;}
  fetch(WORKER).then(function(r){return r.text();}).then(function(t){
    pdfjsLib.GlobalWorkerOptions.workerSrc=URL.createObjectURL(new Blob([t],{type:'application/javascript'}));
    boot();
  }).catch(function(){pdfjsLib.GlobalWorkerOptions.workerSrc=WORKER;boot();});
})();
</script>
</body></html>`
}

function buildHtml(url: string, watermark: string, kind = ''): string {
  if (IMAGE_EXT.has(String(kind).toLowerCase())) return imageHtml(url, watermark)
  return pdfHtml(url, watermark)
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
  const c = palette(useTheme().name)
  const T = phoneXText()
  const insets = useSafeAreaInsets()
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setError(null)
  }, [url])

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View
        style={[
          styles.root,
          {backgroundColor: '#000', paddingTop: insets.top},
        ]}>
        <View style={[styles.bar, {borderBottomColor: '#22222c'}]}>
          <Text style={[styles.title, {color: '#fff'}]} numberOfLines={1}>
            {title || T.schematic}
          </Text>
          <Pressable onPress={onClose} style={styles.close}>
            <Text style={styles.closeText}>{T.close}</Text>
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
            setBuiltInZoomControls={false}
            setDisplayZoomControls={false}
            scalesPageToFit={false}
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
    backgroundColor: '#111118',
  },
  title: {fontSize: 15, fontWeight: '900', flex: 1, textAlign: 'left'},
  close: {
    borderWidth: 1.2,
    borderColor: '#33333f',
    borderRadius: PX.r.sm,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  closeText: {fontSize: 13, fontWeight: '800', color: '#fff'},
  web: {flex: 1, backgroundColor: '#000'},
  center: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24},
  error: {fontSize: 14, textAlign: 'center', lineHeight: 22},
})
