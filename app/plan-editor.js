/* Original files are immutable. Cloud saving requires a verified persistence adapter. */
var ModernoPlanEditor=(()=>{
 const labels={pen:'Lápiz',highlight:'Resaltador',arrow:'Flecha',rect:'Rectángulo',ellipse:'Círculo',text:'Texto',note:'Comentario',erase:'Borrador',pan:'Desplazar',selector:'Selector',image:'Foto',tag:'Etiqueta de producto'};
 // Annotations stay in original page coordinates at every viewing angle.
 function sourcePoint(p,turns){const t=((turns%4)+4)%4;return t===1?{x:p.y,y:1-p.x}:t===2?{x:1-p.x,y:1-p.y}:t===3?{x:1-p.y,y:p.x}:{x:p.x,y:p.y};}
 function rotateCanvas(source,turns){
  const t=((turns%4)+4)%4;if(!t)return source;
  const target=window.document.createElement('canvas');target.width=t%2?source.height:source.width;target.height=t%2?source.width:source.height;
  const ctx=target.getContext('2d');ctx.translate(t===1||t===2?target.width:0,t===2||t===3?target.height:0);ctx.rotate(t*Math.PI/2);ctx.drawImage(source,0,0);return target;
 }
 function draw(ctx,items,w,h,images=new Map()){
  for(const a of items){const p=a.points.map(p=>({x:p.x*w,y:p.y*h})),first=p[0],last=p[p.length-1];ctx.save();ctx.strokeStyle=a.color;ctx.fillStyle=a.color;ctx.lineWidth=a.width*w/1000;ctx.lineCap='round';ctx.lineJoin='round';
   if(a.type==='highlight'){ctx.globalAlpha=.3;ctx.lineWidth*=5;}
   if(a.type==='image'){const image=images.get(a.imageData);if(image)ctx.drawImage(image,first.x,first.y,last.x-first.x,last.y-first.y);}
   else if(a.type==='rect')ctx.strokeRect(first.x,first.y,last.x-first.x,last.y-first.y);
   else if(a.type==='ellipse'){ctx.beginPath();ctx.ellipse((first.x+last.x)/2,(first.y+last.y)/2,Math.max(.5,Math.abs(last.x-first.x)/2),Math.max(.5,Math.abs(last.y-first.y)/2),0,0,2*Math.PI);ctx.stroke();}
   else if(a.type==='note'){
    const size=Math.max(18,26*w/1000);ctx.beginPath();ctx.arc(first.x,first.y,size/2,0,Math.PI*2);ctx.fill();ctx.fillStyle='#fff';ctx.lineWidth=Math.max(1,size/12);ctx.beginPath();ctx.moveTo(first.x-size*.24,first.y-size*.12);ctx.lineTo(first.x+size*.24,first.y-size*.12);ctx.moveTo(first.x-size*.24,first.y+size*.08);ctx.lineTo(first.x+size*.1,first.y+size*.08);ctx.strokeStyle='#fff';ctx.stroke();
   }
   else if(a.type==='tag'){
    const font=Math.max(10,a.width*w/1000*4),label=(a.product?.reference?a.product.reference+' · ':'')+(a.product?.name||a.text);ctx.font='600 '+font+'px sans-serif';const pad=font*.65,boxW=Math.min(w-first.x,ctx.measureText(label).width+pad*2),boxH=font*2;ctx.fillStyle='#fff';ctx.strokeStyle=a.color;ctx.lineWidth=Math.max(1,a.width*w/1000);ctx.beginPath();ctx.roundRect(first.x,first.y-boxH/2,boxW,boxH,Math.min(7,boxH/3));ctx.fill();ctx.stroke();ctx.fillStyle=a.color;ctx.fillText(label,first.x+pad,first.y+font*.35);
   }
   else if(a.type==='text'){ctx.font=Math.max(10,a.width*w/1000*5)+'px sans-serif';a.text.split('\n').forEach((line,i)=>ctx.fillText(line,first.x,first.y+i*18*w/1000));}
   else{ctx.beginPath();ctx.moveTo(first.x,first.y);for(const q of p.slice(1))ctx.lineTo(q.x,q.y);if(p.length===1)ctx.lineTo(first.x+.1,first.y);ctx.stroke();
    if(a.type==='arrow'){const angle=Math.atan2(last.y-first.y,last.x-first.x),size=14*w/1000;ctx.beginPath();ctx.moveTo(last.x-size*Math.cos(angle-.5),last.y-size*Math.sin(angle-.5));ctx.lineTo(last.x,last.y);ctx.lineTo(last.x-size*Math.cos(angle+.5),last.y-size*Math.sin(angle+.5));ctx.stroke();}
   }ctx.restore();
  }
 }
 function pdfRasterScale(width,height,quality='display'){
  const pixels=width*height;if(!Number.isFinite(pixels)||pixels<=0||pixels>20e6)throw Error('Página demasiado grande');
  const density=quality==='display'?Math.max(1,Math.min(2,Number(globalThis.devicePixelRatio)||1)):1;
  return Math.max(1,Math.min(3*density,Math.sqrt(20e6/pixels)));
 }
 async function openFile(file,{pdfjs,pdfAssets}={}){
  if(!file||file.size>50*1024*1024)throw Error('Límite de archivo: 50 MB');
  if(file.type==='application/pdf'){
   if(!pdfjs)throw Error('Lector PDF no disponible');
   const task=pdfjs.getDocument({data:await file.arrayBuffer(),isEvalSupported:false,...pdfAssets});
   let doc;
   try{doc=await task.promise;}catch(error){await task.destroy?.();throw error;}
   const close=()=>typeof task.destroy==='function'?task.destroy():doc.destroy();
   if(doc.numPages>100){await close();throw Error('Máximo 100 páginas');}
   return {pages:doc.numPages,format:'PDF',async pageSize(page){const p=await doc.getPage(page),v=p.getViewport({scale:1});return {width:v.width,height:v.height};},async render(page,canvas,{quality='display'}={}){const p=await doc.getPage(page),original=p.getViewport({scale:1}),v=p.getViewport({scale:pdfRasterScale(original.width,original.height,quality)});canvas.width=Math.ceil(v.width);canvas.height=Math.ceil(v.height);const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';await p.render({canvas,canvasContext:ctx,viewport:v}).promise;p.cleanup();},close};
  }
  if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Usa PDF, PNG, JPEG o WebP');
  const img=await createImageBitmap(file);if(img.width*img.height>20e6){img.close();throw Error('Imagen demasiado grande');}
  return {pages:1,format:'Imagen',async render(page,canvas){if(page!==1)throw Error('Página no válida');canvas.width=img.width;canvas.height=img.height;const ctx=canvas.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0);},close:()=>img.close()};
 }
 // Flattened JPEG pages in a standards-based PDF. Source bytes are never altered.
 function pdf(pages){
  const enc=new TextEncoder(),parts=[],offsets=[0];let length=0;
  const put=v=>{const b=typeof v==='string'?enc.encode(v):v;parts.push(b);length+=b.length;};
  const obj=(n,v)=>{offsets[n]=length;put(n+' 0 obj\n');put(v);put('\nendobj\n');};
  put('%PDF-1.4\n');obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,'<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>');
  pages.forEach((p,i)=>{const n=3+i*3,w=p.pageWidth||p.width*.75,h=p.pageHeight||p.height*.75;obj(n,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+w+' '+h+'] /Resources << /XObject << /Im '+(n+2)+' 0 R >> >> /Contents '+(n+1)+' 0 R >>');const commands='q '+w+' 0 0 '+h+' 0 0 cm /Im Do Q';obj(n+1,'<< /Length '+enc.encode(commands).length+' >>\nstream\n'+commands+'\nendstream');offsets[n+2]=length;put((n+2)+' 0 obj\n<< /Type /XObject /Subtype /Image /Width '+p.width+' /Height '+p.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+p.jpeg.length+' >>\nstream\n');put(p.jpeg);put('\nendstream\nendobj\n');});
  const start=length;put('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');for(const o of offsets.slice(1))put(String(o).padStart(10,'0')+' 00000 n \n');put('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF');return new Blob(parts,{type:'application/pdf'});
 }
 async function mount(root,{document:doc,model,onError=()=>{},onDetached=()=>{},readOnly=Boolean(doc.readOnly),products=[],author={},workspace=false,initialContext=null,initialVisibility={},mountNavigation,taskPlan}){
  model.check();let page=1,zoom=1,tool=null,draft=null,pointer=null,closed=false,sequence=0,busy=false,pendingTextPoint=null,pendingCommentPoint=null,pendingTagPoint=null,openCommentId=null,dragComment=null,commentsSignature='';const listeners=[],rotations=new Map(),touches=new Map(),images=new Map(),transientTimers=new Set();let fitScale=0;let gesture=null,photoBusy=false,photoSequence=0,thumbnailQueue=Promise.resolve();
  let visibility=initialVisibility;
  const vector=typeof doc.renderVector==='function';
  let vectorImage=null,vectorFrame=null,cadRedrawPending=false,cadRedrawRunning=false;
  const safeAuthor={id:String(author.id||'usuario').slice(0,160),name:String(author.name||'Equipo').trim().slice(0,100)||'Equipo',avatar:typeof author.avatar==='string'&&author.avatar.length<=300000&&(/^https:\/\/[^\s]+$/i.test(author.avatar)||/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(author.avatar))?author.avatar:''};
  root.classList.add('plan-editor');root.classList.toggle('is-readonly',readOnly);root.innerHTML=`<h2>Plano</h2><div class="plan-viewer-bar" aria-label="Herramientas del plano"><div class="plan-toolbox"><div class="plan-tool-group plan-palette" role="group" aria-label="Color y grosor"></div><span class="plan-tool-separator" role="separator" aria-orientation="vertical"></span><div class="plan-tool-group plan-tools-primary" role="group" aria-label="Selección y texto"></div><span class="plan-tool-separator" role="separator" aria-orientation="vertical"></span><div class="plan-tool-group plan-tools-comments" role="group" aria-label="Comentarios y etiquetas"></div><span class="plan-tool-separator" role="separator" aria-orientation="vertical"></span><div class="plan-tool-group plan-tools-history" role="group" aria-label="Historial y borrado"></div><span class="plan-tool-separator" role="separator" aria-orientation="vertical"></span><div class="plan-tool-group plan-navigation" role="group" aria-label="Páginas, zoom y descarga"></div></div></div><textarea class="plan-inline-text" aria-label="Texto en el plano" placeholder="Escribe aquí" maxlength="1000" hidden></textarea><div class="plan-viewport" tabindex="0" aria-label="Área del plano"><div class="plan-paper"><div class="plan-sheet"><canvas></canvas><canvas tabindex="0" aria-label="Lienzo de anotación"></canvas><svg class="plan-pointer-layer" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"></svg></div><div class="plan-comment-layer" aria-label="Comentarios del plano"></div></div></div><aside class="plan-info-panel" id="plan-info-panel" aria-label="Productos del proyecto" aria-hidden="true" inert><header><strong data-panel-title>Elegir producto</strong><button type="button" class="plan-info-close" aria-label="Cerrar panel">×</button></header><div class="plan-products-list" role="listbox" aria-label="Productos del proyecto"></div></aside><p class="plan-status" role="status" aria-live="polite"></p>`;
  const $=s=>root.querySelector(s),bar=$('.plan-viewer-bar'),toolbar=$('.plan-tools-primary'),commentTools=$('.plan-tools-comments'),historyTools=$('.plan-tools-history'),nav=$('.plan-navigation'),base=$('canvas'),overlay=$('canvas+canvas'),paper=$('.plan-paper'),sheet=$('.plan-sheet'),viewport=$('.plan-viewport'),status=$('.plan-status'),text=$('.plan-inline-text'),pointerLayer=$('.plan-pointer-layer'),commentLayer=$('.plan-comment-layer'),infoPanel=$('.plan-info-panel'),productsList=$('.plan-products-list'),panelTitle=$('[data-panel-title]');
  if(vector)base.hidden=true;
  const listen=(el,event,fn,options)=>{el.addEventListener(event,fn,options);listeners.push(()=>el.removeEventListener(event,fn,options));};
  const report=e=>{status.textContent=e.message||String(e);onError(e);};
  const projectDock=window.document.querySelector('.project-dock'),originalDockLeft=projectDock?.style.left||'',originalDockTransition=projectDock?.style.transition||'',dockSurface=window.document.createElement('div');dockSurface.className='plan-dock-unified-surface';dockSurface.hidden=true;window.document.body.append(dockSurface);
  function positionDock(){if(workspace){bar.style.left='';bar.style.width='';bar.style.maxWidth='';return;}const bounds=root.getBoundingClientRect(),dockWidth=projectDock?.offsetWidth||0;bar.style.width='';bar.style.maxWidth=Math.max(0,bounds.width-16)+'px';const barWidth=Math.min(bar.scrollWidth,bounds.width-16),combined=dockWidth+barWidth;if(projectDock&&combined<=bounds.width-16){const start=bounds.left+(bounds.width-combined)/2;projectDock.style.left=start+dockWidth/2+'px';bar.style.left=start+dockWidth-1+'px';bar.classList.remove('is-detached-compact');dockSurface.hidden=false;dockSurface.style.left=start+'px';dockSurface.style.width=combined+'px';window.document.body.classList.add('plan-dock-joined');}else{bar.style.left=bounds.left+8+'px';bar.style.width=Math.max(0,bounds.width-16)+'px';bar.classList.add('is-detached-compact');dockSurface.hidden=true;window.document.body.classList.remove('plan-dock-joined');}positionColorPanel();}
  function enterDock(){window.document.body.classList.add('plan-editor-active');if(projectDock)projectDock.style.transition='left .22s ease';positionDock();requestAnimationFrame(()=>requestAnimationFrame(()=>bar.classList.add('is-mounted')));}
  async function leaveDock(){bar.classList.remove('is-mounted');bar.classList.add('is-leaving');if(projectDock){projectDock.style.left=originalDockLeft;projectDock.style.transition=originalDockTransition;}dockSurface.hidden=true;window.document.body.classList.remove('plan-editor-active','plan-dock-joined');if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)await new Promise(resolve=>setTimeout(resolve,220));}
  const paths={
   'Selector':'<path d="m5 3 14 9-7 2-3 7-4-18Z"/>',
   'Comentarios':'<path d="M4 4h16v12H9l-5 5V4Z M8 8h8 M8 12h5"/>',
   'Etiqueta de producto':'<path d="M4 5h10l6 6-9 9-7-7V5Z"/><circle cx="9" cy="10" r="1.5"/>',
   'Añadir foto':'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1"/><path d="m3 17 5-5 4 4 4-6 5 7"/>',
   'Hacer foto':'<path d="M3 7h4l2-3h6l2 3h4v14H3V7Z"/><circle cx="12" cy="13" r="4"/>',
   'Páginas':'<path d="M4 3h12v16H4V3Z M8 22h12V6 M8 7h4 M8 11h4"/>',
   'Lápiz':'<path d="m4 16 11-11 4 4-11 11H4v-4Z M13 7l4 4"/>',
   'Resaltador':'<path d="m8 16-3-3 10-10 6 6-10 10-3-3Z M5 13l-3 7h7 M3 22h16"/>',
   'Borrador':'<path d="m3 14 9-10a2 2 0 0 1 3 0l6 6-10 11H9l-6-5v-2Z M8 9l8 8 M11 21h10"/>',
   'Texto':'<path d="M4 5h16 M12 5v15 M8 20h8 M4 5v3 M20 5v3"/>',
   'Nota':'<path d="M4 3h16v12l-6 6H4V3Z M14 21v-6h6 M8 7h8 M8 11h5"/>',
   'Flecha':'<path d="M4 20 20 4 M8 4h12v12"/>',
   'Rectángulo':'<rect x="4" y="5" width="16" height="14" rx="2"/>',
   'Círculo':'<ellipse cx="12" cy="12" rx="9" ry="7"/>',
   'Desplazar':'<path d="M7 13V7a2 2 0 0 1 4 0v5-8a2 2 0 0 1 4 0v8-6a2 2 0 0 1 4 0v7-3a2 2 0 0 1 4 0v5c0 5-3 7-8 7-3 0-5-2-7-5l-3-4a2 2 0 0 1 3-2l2 2"/>',
   'Deshacer':'<path d="m9 5-5 5 5 5 M4 10h10a6 6 0 0 1 0 12"/>',
   'Rehacer':'<path d="m15 5 5 5-5 5 M20 10H10a6 6 0 0 0 0 12"/>',
   'Guardar':'<path d="M4 3h13l4 4v14H4V3Z M8 3v6h8V3 M8 21v-7h9v7"/>',
   'Página anterior':'<path d="m15 5-7 7 7 7"/>',
   'Página siguiente':'<path d="m9 5 7 7-7 7"/>',
   'Alejar':'<path d="M5 12h14"/>',
   'Acercar':'<path d="M5 12h14 M12 5v14"/>',
   'Girar 90°':'<path d="M20 8a8 8 0 1 0 0 8 M20 3v5h-5"/>',
   'Ajustar':'<path d="M9 3H3v6 M15 3h6v6 M3 15v6h6 M21 15v6h-6"/>',
   'Exportar PDF':'<path d="M12 3v12 m-5-5 5 5 5-5 M4 16v5h16v-5"/>'
  };
  const iconFiles={'Color':'Selector de Color.svg','Lápiz':'Dibujar.svg','Flecha':'Flecha.svg','Desplazar':'Desplazar.svg','Selector':'Selector.svg','Texto':'Texto.svg','Comentario':'Comentar.svg','Etiqueta de producto':'Etiqueta.svg','Borrador':'Borrar.svg','Girar 90°':'Girar.svg','Alejar':'zoom-out.svg','Acercar':'zoom-in.svg','Exportar PDF':'Descargar.svg'};
  function button(label,fn,parent=toolbar){
   const control=window.document.createElement('button'),asset=iconFiles[label];
   control.type='button';control.setAttribute('aria-label',label);control.title=label;control.className='plan-icon-button';
   if(asset){
    const url='/brand/icons/plan-viewer/'+asset+'?v=203';
    control.innerHTML='<img class="plan-icon-image" src="'+url+'" alt="" aria-hidden="true">';
    control.style.setProperty('--plan-button-icon','url("'+url+'")');
   }else{
    control.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(paths[label]||'')+'</svg>';
   }
   listen(control,'click',async()=>{
    try{
     if(pointer!==null||touches.size||photoBusy)throw Error('Termina el trazo antes de cambiar de herramienta');
     await fn();
    }catch(error){report(error);}
   });
   parent.append(control);
   return control;
  }
  function chooseTool(key){tool=tool===key?null:key;draft=null;pendingTextPoint=null;pendingCommentPoint=null;pendingTagPoint=null;text.hidden=true;redraw();}
  const toolButtons={};(readOnly?['pan','selector']:['pan','selector','arrow','text']).forEach(key=>toolButtons[key]=button(labels[key],()=>chooseTool(key),toolbar));
  if(!readOnly){for(const key of ['note','tag'])toolButtons[key]=button(labels[key],()=>chooseTool(key),commentTools);}
  const comments=toolButtons.note||null,tagButton=toolButtons.tag||null;
  const palette=$('.plan-palette'),colorPanel=window.document.createElement('div'),swatchValues=['#ef4444','#f97316','#eab308','#22c55e','#06b6d4','#3b82f6','#8b5cf6','#ec4899'];let colorButton=null,colorHex='#6366f1',colorHue=0,colorSaturation=0,colorBrightness=14,colorAlpha=100,colorDragging=false;
  colorPanel.className='plan-color-panel';colorPanel.hidden=true;colorPanel.setAttribute('role','dialog');colorPanel.setAttribute('aria-label','Selector de color');colorPanel.innerHTML='<div class="plan-color-picker" data-slot="color-picker"><div class="plan-color-area" data-slot="color-picker-area" role="slider" tabindex="0" aria-label="Saturación y brillo" aria-valuemin="0" aria-valuemax="100"><span class="plan-color-area-thumb"></span></div><label class="plan-color-slider-row"><span>Tono</span><input class="plan-color-hue" type="range" min="0" max="360" step="1" value="0" aria-label="Tono"></label><label class="plan-color-slider-row"><span>Opacidad</span><input class="plan-color-alpha" type="range" min="0" max="100" step="1" value="100" aria-label="Opacidad"></label><div class="plan-color-value-row"><span class="plan-color-preview" aria-hidden="true"></span><label><span>Hex</span><input class="plan-color-hex" value="#6366f1" maxlength="7" spellcheck="false" aria-label="Color personalizado"></label><output class="plan-color-alpha-value">100%</output></div><div class="plan-color-swatches" data-slot="color-picker-swatches" aria-label="Colores predefinidos"></div></div>';
  const colorArea=colorPanel.querySelector('.plan-color-area'),areaThumb=colorPanel.querySelector('.plan-color-area-thumb'),hueInput=colorPanel.querySelector('.plan-color-hue'),alphaInput=colorPanel.querySelector('.plan-color-alpha'),hexInput=colorPanel.querySelector('.plan-color-hex'),alphaValue=colorPanel.querySelector('.plan-color-alpha-value'),colorPreview=colorPanel.querySelector('.plan-color-preview'),swatches=colorPanel.querySelector('.plan-color-swatches');
  function hsvToHex(h,s,v){const c=v*s,x=c*(1-Math.abs((h/60)%2-1)),m=v-c;let r=0,g=0,b=0;if(h<60){r=c;g=x}else if(h<120){r=x;g=c}else if(h<180){g=c;b=x}else if(h<240){g=x;b=c}else if(h<300){r=x;b=c}else{r=c;b=x}return '#'+[r+m,g+m,b+m].map(n=>Math.round(n*255).toString(16).padStart(2,'0')).join('');}
  function hexToHsv(value){const normalized=value.replace('#',''),r=parseInt(normalized.slice(0,2),16)/255,g=parseInt(normalized.slice(2,4),16)/255,b=parseInt(normalized.slice(4,6),16)/255,max=Math.max(r,g,b),min=Math.min(r,g,b),delta=max-min;let h=0;if(delta){if(max===r)h=60*((g-b)/delta%6);else if(max===g)h=60*((b-r)/delta+2);else h=60*((r-g)/delta+4);}return {h:(h+360)%360,s:max?delta/max:0,v:max};}
  function syncColor({fromHex=false}={}){if(fromHex){const hsv=hexToHsv(colorHex);colorHue=hsv.h;colorSaturation=hsv.s*100;colorBrightness=hsv.v*100;hueInput.value=String(Math.round(colorHue));}else colorHex=hsvToHex(colorHue,colorSaturation/100,colorBrightness/100);hexInput.value=colorHex;colorPanel.style.setProperty('--picker-hue','hsl('+colorHue+' 100% 50%)');colorPanel.style.setProperty('--picker-color',colorHex);colorPanel.style.setProperty('--picker-alpha',String(colorAlpha/100));areaThumb.style.left=colorSaturation+'%';areaThumb.style.top=(100-colorBrightness)+'%';colorPreview.style.background=colorHex;alphaInput.value=String(colorAlpha);alphaValue.value=Math.round(colorAlpha)+'%';colorButton?.style.setProperty('--plan-selected-color',colorHex);colorArea.setAttribute('aria-valuetext',Math.round(colorSaturation)+'% saturación, '+Math.round(colorBrightness)+'% brillo');}
  const currentColor=()=>colorHex+(colorAlpha<100?Math.round(colorAlpha*2.55).toString(16).padStart(2,'0'):'');
  function positionColorPanel(){if(!colorButton||colorPanel.hidden||!colorPanel.isConnected)return;const rect=colorButton.getBoundingClientRect(),width=colorPanel.offsetWidth||384,height=colorPanel.offsetHeight||360;colorPanel.style.left=Math.max(8,Math.min(window.innerWidth-width-8,rect.left+rect.width/2-width/2))+'px';colorPanel.style.top=Math.max(8,rect.top-height-10)+'px';}
  function updateArea(event){const rect=colorArea.getBoundingClientRect();colorSaturation=Math.max(0,Math.min(100,(event.clientX-rect.left)/rect.width*100));colorBrightness=100-Math.max(0,Math.min(100,(event.clientY-rect.top)/rect.height*100));syncColor();}
  if(!readOnly){colorButton=button('Color',()=>{colorPanel.hidden=!colorPanel.hidden;colorButton.setAttribute('aria-expanded',String(!colorPanel.hidden));if(!colorPanel.hidden)requestAnimationFrame(positionColorPanel);},palette);colorButton.classList.add('plan-color-trigger');colorButton.setAttribute('aria-haspopup','dialog');colorButton.setAttribute('aria-expanded','false');for(const value of swatchValues){const swatch=window.document.createElement('button');swatch.type='button';swatch.className='plan-color-swatch';swatch.style.setProperty('--swatch',value);swatch.setAttribute('aria-label','Color '+value);listen(swatch,'click',()=>{colorHex=value;syncColor({fromHex:true});});swatches.append(swatch);}window.document.body.append(colorPanel);listen(colorArea,'pointerdown',event=>{colorDragging=true;colorArea.setPointerCapture(event.pointerId);updateArea(event);});listen(colorArea,'pointermove',event=>{if(colorDragging)updateArea(event);});listen(colorArea,'pointerup',event=>{colorDragging=false;colorArea.releasePointerCapture(event.pointerId);});listen(colorArea,'keydown',event=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;event.preventDefault();if(event.key==='ArrowLeft')colorSaturation=Math.max(0,colorSaturation-1);if(event.key==='ArrowRight')colorSaturation=Math.min(100,colorSaturation+1);if(event.key==='ArrowUp')colorBrightness=Math.min(100,colorBrightness+1);if(event.key==='ArrowDown')colorBrightness=Math.max(0,colorBrightness-1);syncColor();});listen(hueInput,'input',()=>{colorHue=Number(hueInput.value);syncColor();});listen(alphaInput,'input',()=>{colorAlpha=Number(alphaInput.value);syncColor();});listen(hexInput,'input',()=>{const value=hexInput.value.trim();if(/^#[0-9a-f]{6}$/i.test(value)){colorHex=value.toLowerCase();hexInput.setAttribute('aria-invalid','false');syncColor({fromHex:true});}else hexInput.setAttribute('aria-invalid','true');});listen(window.document,'pointerdown',event=>{if(!colorPanel.hidden&&!colorPanel.contains(event.target)&&!colorButton.contains(event.target)){colorPanel.hidden=true;colorButton.setAttribute('aria-expanded','false');}});syncColor({fromHex:true});}
  const widthLabel=window.document.createElement('label');widthLabel.className='plan-width-label';const width=window.document.createElement('input');width.type='range';width.min=1;width.max=12;width.value=3;width.step=.5;width.setAttribute('aria-label','Grosor');widthLabel.append(width);if(!readOnly)palette.append(widthLabel);
  const undo=readOnly?null:button('Deshacer',()=>{model.undo();redraw();},historyTools),redo=readOnly?null:button('Rehacer',()=>{model.redo();redraw();},historyTools);if(!readOnly){toolButtons.erase=button(labels.erase,()=>chooseTool('erase'),historyTools);button('Girar 90°',()=>{if(busy)throw Error('Espera a que termine la página');model.check();rotations.set(page,((rotations.get(page)||0)+1)%4);zoom=1;fitScale=0;size();redraw();status.textContent='Página girada · Se incluirá en el PDF exportado';},historyTools);}
  const fit=()=>{zoom=1;fitScale=0;size();viewport.scrollLeft=0;viewport.scrollTop=0;};
  function zoomBy(step,anchor){
   const nextZoom=Math.max(.25,Math.min(4,zoom+step));
   if(nextZoom===zoom)return;
   const before=anchor&&paper.getBoundingClientRect();
   zoom=nextZoom;
   size();
   if(!before?.width||!before.height)return;
   const x=(anchor.x-before.left)/before.width,y=(anchor.y-before.top)/before.height;
   const after=paper.getBoundingClientRect();
   viewport.scrollLeft+=after.left+after.width*x-anchor.x;
   viewport.scrollTop+=after.top+after.height*y-anchor.y;
  }
  const previous=button('Página anterior',()=>changePage(page-1),nav),next=button('Página siguiente',()=>changePage(page+1),nav);
  const fitButton=button('Ajustar',fit,nav),zoomIn=button('Acercar',()=>zoomBy(.25),nav),zoomOut=button('Alejar',()=>zoomBy(-.25),nav);
  let navigation=null,navigationHost=null,zoomTarget=null,reportedPage,reportedZoom,reportedZoomTarget;
  const runNavigation=async action=>{try{if(closed)return;if(pointer!==null||touches.size||photoBusy)throw Error('Termina el trazo antes de navegar');await action();}catch(error){report(error);}};
  function syncNavigation(){
   if(!navigation||page===reportedPage&&zoom===reportedZoom&&zoomTarget===reportedZoomTarget)return;
   reportedPage=page;reportedZoom=zoom;reportedZoomTarget=zoomTarget;
   navigation.update({kind:'plan-navigation',page,pages:doc.pages,zoom,zoomTarget,
    onPage:value=>runNavigation(()=>changePage(value)),onZoom:value=>runNavigation(()=>zoomBy(value)),onFit:()=>runNavigation(fit)});
  }
  function enhanceNavigation(){
   if(!mountNavigation)return;
   navigationHost=window.document.createElement('div');navigationHost.className='studio-plan-navigation';root.append(navigationHost);
   const native=[previous,next,fitButton,zoomIn,zoomOut];
   const restore=()=>queueMicrotask(()=>{if(!navigationHost)return;disposeNavigation();nav.prepend(...native);});
   try{navigation=mountNavigation(navigationHost,restore);syncNavigation();for(const control of native)control.remove();}
   catch{restore();}
  }
  function disposeNavigation(){navigation?.unmount();navigation=null;navigationHost?.remove();navigationHost=null;}
  async function exportPdfBlob(){if(readOnly)throw Error('Este plano es de solo lectura');if(busy)throw Error('Espera a que termine la página');model.check();const record=model.snapshot(),angles=new Map(rotations),pages=[];let pixels=0,bytes=0;busy=true;
   try{for(let i=1;i<=doc.pages;i++){model.check();status.textContent='Preparando página '+i+' de '+doc.pages;const c=window.document.createElement('canvas');await doc.render(i,c,{quality:'export'});pixels+=c.width*c.height;if(pixels>100e6)throw Error('Guarda un documento más pequeño (límite de 100 megapíxeles)');draw(c.getContext('2d'),record.annotations.filter(a=>a.page===i&&a.type!=='note'),c.width,c.height,images);const t=angles.get(i)||0,output=rotateCanvas(c,t);const blob=await new Promise(r=>output.toBlob(r,'image/jpeg',.94));if(!blob)throw Error('No se pudo preparar el plano');bytes+=blob.size;if(bytes>100*1024*1024)throw Error('El plano preparado es demasiado grande');const dimensions=doc.pageSize?await doc.pageSize(i):null;pages.push({width:output.width,height:output.height,pageWidth:t%2?dimensions?.height:dimensions?.width,pageHeight:t%2?dimensions?.width:dimensions?.height,jpeg:new Uint8Array(await blob.arrayBuffer())});c.width=c.height=0;if(output!==c)output.width=output.height=0;}model.check();return pdf(pages);}finally{busy=false;}
  }
  if(!readOnly)button('Exportar PDF',async()=>{const blob=await exportPdfBlob(),url=URL.createObjectURL(blob),a=window.document.createElement('a');a.href=url;a.download='plano-anotado.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status.textContent='PDF exportado';},nav);
  listen(window,'resize',positionDock);enterDock();const lifecycle=new MutationObserver(()=>{if(root.isConnected||closed)return;closed=true;sequence++;void leaveDock();listeners.forEach(fn=>fn());cleanup();onDetached();void doc.close?.();});lifecycle.observe(window.document.body,{childList:true,subtree:true});listeners.push(()=>lifecycle.disconnect());
  function showInfo(open){infoPanel.classList.toggle('is-open',open);infoPanel.inert=!open;infoPanel.setAttribute('aria-hidden',String(!open));panelTitle.textContent='Elegir producto';size();}
  listen($('.plan-info-close'),'click',()=>{pendingTagPoint=null;showInfo(false);});showInfo(false);
  async function loadImages(){for(const a of model.items.filter(a=>a.type==='image')){model.check();if(images.has(a.imageData))continue;const image=new Image();image.src=a.imageData;await image.decode();if(closed)return;model.check();const bitmap=await createImageBitmap(image);if(bitmap.width*bitmap.height>20e6){bitmap.close();throw Error('Foto demasiado grande');}images.set(a.imageData,bitmap);}}
  function touchStart(e){
   touches.set(e.pointerId,{x:e.clientX,y:e.clientY});overlay.setPointerCapture(e.pointerId);startGesture();
  }
  function startGesture(){
   const p=[...touches.values()];if(p.length>=2){const r=paper.getBoundingClientRect(),x=(p[0].x+p[1].x)/2,y=(p[0].y+p[1].y)/2;gesture={zoom,distance:Math.max(1,Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y)),anchor:{x:(x-r.left)/r.width,y:(y-r.top)/r.height}};}else if(p.length)gesture={x:p[0].x,y:p[0].y,left:viewport.scrollLeft,top:viewport.scrollTop};else gesture=null;
  }
  function touchMove(e){
   touches.set(e.pointerId,{x:e.clientX,y:e.clientY});const p=[...touches.values()];if(p.length>=2&&gesture?.anchor){const x=(p[0].x+p[1].x)/2,y=(p[0].y+p[1].y)/2;zoom=Math.max(.25,Math.min(4,gesture.zoom*Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y)/gesture.distance));size();const r=paper.getBoundingClientRect();viewport.scrollLeft+=r.left+gesture.anchor.x*r.width-x;viewport.scrollTop+=r.top+gesture.anchor.y*r.height-y;}else if(gesture){viewport.scrollLeft=gesture.left+gesture.x-e.clientX;viewport.scrollTop=gesture.top+gesture.y-e.clientY;}
  }
  function transient(p){
   const svg=window.document.createElementNS('http://www.w3.org/2000/svg','g'),line=window.document.createElementNS(svg.namespaceURI,'polyline'),dot=window.document.createElementNS(svg.namespaceURI,'circle');line.setAttribute('fill','none');line.setAttribute('stroke','#ed4d3d');line.setAttribute('stroke-width','4');line.setAttribute('vector-effect','non-scaling-stroke');dot.setAttribute('r','.7');dot.setAttribute('fill','#ed4d3d');svg.append(line,dot);pointerLayer.append(svg);return {svg,line,dot,points:[p]};
  }
  function moveTransient(mark,p){if(mark.points.length<10000)mark.points.push(p);mark.line.setAttribute('points',mark.points.map(q=>q.x*100+','+q.y*100).join(' '));mark.dot.setAttribute('cx',p.x*100);mark.dot.setAttribute('cy',p.y*100);}
  function fade(mark){mark.svg.style.transition='opacity 1.5s ease-out';requestAnimationFrame(()=>{mark.svg.style.opacity='0';});const timer=setTimeout(()=>{mark.svg.remove();transientTimers.delete(timer);},1500);transientTimers.add(timer);}
  function clearTransient(){transientTimers.forEach(clearTimeout);transientTimers.clear();pointerLayer.replaceChildren();}
  function cleanup(){releaseVectorImage();photoSequence++;disposeNavigation();taskLayer?.unmount();disposeTaskPlacement();clearTransient();touches.clear();gesture=null;colorPanel.remove();dockSurface.remove();window.document.body.classList.remove('plan-dock-joined');images.forEach(image=>image.close());images.clear();}
  function size(){
   const width=vectorFrame?.width??base.width,height=vectorFrame?.height??base.height;
   if(!width||!height)return;
   const css=window.getComputedStyle(viewport),w=Math.max(1,viewport.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight)),h=Math.max(1,viewport.clientHeight-parseFloat(css.paddingTop)-parseFloat(css.paddingBottom));
   const t=rotations.get(page)||0,rotatedW=t%2?height:width,rotatedH=t%2?width:height,scale=(workspace?(fitScale||(fitScale=Math.min(w/rotatedW,h/rotatedH))):Math.max(w/rotatedW,h/rotatedH))*zoom,pw=rotatedW*scale,ph=rotatedH*scale;
   paper.style.width=pw+'px';paper.style.height=ph+'px';paper.style.marginTop=Math.max(0,(h-ph)/2)+'px';
   sheet.style.width=width*scale+'px';sheet.style.height=height*scale+'px';sheet.style.transform='translate('+(t===1||t===2?pw:0)+'px,'+(t===2||t===3?ph:0)+'px) rotate('+(t*90)+'deg)';
   syncNavigation();
   commentsSignature='';requestAnimationFrame(()=>{if(!closed)syncComments();});
  }
  function pointAt(e){return sourcePoint(ModernoPlanAnnotations.point(e.clientX,e.clientY,overlay.getBoundingClientRect()),rotations.get(page)||0);}
  const message=value=>({id:crypto.randomUUID(),author:{...safeAuthor},text:value,createdAt:new Date().toISOString()});
  const commentVisualPoint=point=>sourcePoint(point,(4-(rotations.get(page)||0))%4);
  let taskLayer,taskHost,placementControl,placementHost,taskSignature='',contextPoint=null,placementStart=null,placing=false;
  const taskPoint=event=>({...taskPlan.ref,page,...pointAt(event)});
  function disposeTaskPlacement(){placementControl?.unmount();placementHost?.remove();placementControl=placementHost=null;}
  function cancelTaskPlacement(){taskPlan.onCancel();refreshTasks();}
  function refreshTasks(){
   if(!taskLayer||closed)return;
   const active=Boolean(taskPlan.placement());
   root.toggleAttribute('data-task-placement',active);
   if(active&&!placing){
    placementHost=window.document.createElement('div');placementHost.className='plan-task-placement';root.append(placementHost);
    placementControl=mountNavigation(placementHost,disposeTaskPlacement);
    placementControl.update({kind:'task-placement',onCancel:cancelTaskPlacement});
   }else if(!active&&placing)disposeTaskPlacement();
   placing=active;
   const markers=visibility.projectLayers?.tareas===false?[]:taskPlan.markers(page).map(marker=>({...marker,...commentVisualPoint(marker)}));
   const signature=JSON.stringify(markers);
   if(signature===taskSignature)return;
   taskSignature=signature;
   taskLayer.update({kind:'task-plan-layer',markers,onOpen:taskPlan.onOpen,onCreate:()=>{
    const point=contextPoint;contextPoint=null;
    if(point)queueMicrotask(()=>{if(!closed)taskPlan.onCreate(point);});
   }});
  }
  async function showTaskPoint(point,id){
   if(closed||point.page>doc.pages)return false;
   if(point.page!==page)await changePage(point.page);
   if(closed||page!==point.page)return false;
   refreshTasks();
   const rect=paper.getBoundingClientRect(),box=viewport.getBoundingClientRect(),visual=commentVisualPoint(point);
   viewport.scrollLeft+=rect.left+visual.x*rect.width-(box.left+box.width/2);
   viewport.scrollTop+=rect.top+visual.y*rect.height-(box.top+box.height/2);
   const marker=[...(taskHost?.shadowRoot?.querySelectorAll('[data-task-marker]')||[])].find(el=>el.dataset.taskMarker===String(id));
   marker?.focus({preventScroll:true});
   return true;
  }
  function openTaskMenu(event,x,y){
   if(closed||busy||placing||!taskPlan?.valid()||!taskPlan.canPlace())return;
   const trigger=taskHost?.shadowRoot?.querySelector('[data-slot=context-menu-trigger]');
   if(!trigger)return;
   contextPoint=taskPoint({clientX:x,clientY:y});
   event.preventDefault();
   trigger.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,composed:true,clientX:x,clientY:y,button:2,view:window}));
  }
  async function placeTask(point){
   if(busy||!taskPlan?.placement()||!taskPlan.valid())return;
   try{await taskPlan.onPlace(point);refreshTasks();}
   catch(error){report(error);}
  }
  if(taskPlan?.ref&&mountNavigation){
   taskHost=window.document.createElement('div');taskHost.className='plan-task-layer';paper.append(taskHost);
   taskLayer=mountNavigation(taskHost,()=>{taskLayer?.unmount();taskLayer=null;taskHost.remove();});
   listen(paper,'contextmenu',event=>{
    if(event.target===overlay)openTaskMenu(event,event.clientX,event.clientY);
   });
   listen(overlay,'pointerdown',event=>{
    placementStart=event.button===0&&event.isPrimary&&taskPlan.placement()?{id:event.pointerId,x:event.clientX,y:event.clientY}:null;
   });
   listen(overlay,'pointerup',event=>{
    const start=placementStart;placementStart=null;
    if(start?.id===event.pointerId&&Math.hypot(event.clientX-start.x,event.clientY-start.y)<6){
     const point=taskPoint(event);
     queueMicrotask(()=>{if(!closed)void placeTask(point);});
    }
   });
   listen(overlay,'pointercancel',()=>{placementStart=null;});
   listen(overlay,'keydown',event=>{
    const rect=overlay.getBoundingClientRect(),x=rect.left+rect.width/2,y=rect.top+rect.height/2;
    if(event.key==='ContextMenu'||event.shiftKey&&event.key==='F10')openTaskMenu(event,x,y);
    if(event.key==='Enter'&&placing){event.preventDefault();void placeTask(taskPoint({clientX:x,clientY:y}));}
   });
   listen(root,'keydown',event=>{
    if(event.key==='Escape'&&placing){event.preventDefault();event.stopPropagation();cancelTaskPlacement();}
   });
  }
  function initials(name){return String(name||'?').trim().split(/\s+/).slice(0,2).map(part=>part[0]||'').join('').toUpperCase()||'?';}
  function avatarNode(person,marker=false){const avatar=window.document.createElement('span');avatar.className='plan-comment-avatar'+(marker?' is-marker':'');if(person?.avatar){const img=window.document.createElement('img');img.src=person.avatar;img.alt='';img.referrerPolicy='no-referrer';avatar.append(img);}else avatar.textContent=initials(person?.name);return avatar;}
  function relativeTime(value){const time=Date.parse(value),seconds=Number.isFinite(time)?Math.max(0,Math.round((Date.now()-time)/1000)):0;if(seconds<60)return 'ahora';if(seconds<3600)return 'hace '+Math.floor(seconds/60)+' min';if(seconds<86400)return 'hace '+Math.floor(seconds/3600)+' h';return new Intl.DateTimeFormat('es',{day:'numeric',month:'short'}).format(new Date(time));}
  function placeCommentElement(element,visual,offset=18){const x=visual.x*paper.clientWidth,y=visual.y*paper.clientHeight,width=element.offsetWidth||280,height=element.offsetHeight||180;let left=x+offset;if(left+width>paper.clientWidth-8)left=x-width-offset;left=Math.max(8,left);let top=Math.max(8,y-18);if(top+height>paper.clientHeight-8)top=Math.max(8,paper.clientHeight-height-8);element.style.left=left+'px';element.style.top=top+'px';}
  function commentDrag(event,note,marker){if(event.button!==0)return;event.stopPropagation();const start={x:event.clientX,y:event.clientY},rect=paper.getBoundingClientRect();let moved=false,last=commentVisualPoint(note.points[0]);marker.setPointerCapture(event.pointerId);marker.classList.add('is-dragging');marker.onpointermove=move=>{if(move.pointerId!==event.pointerId)return;const dx=move.clientX-start.x,dy=move.clientY-start.y;if(Math.hypot(dx,dy)>4)moved=true;if(!moved)return;last={x:Math.max(0,Math.min(1,(move.clientX-rect.left)/rect.width)),y:Math.max(0,Math.min(1,(move.clientY-rect.top)/rect.height))};marker.style.left=last.x*100+'%';marker.style.top=last.y*100+'%';};marker.onpointerup=marker.onpointercancel=end=>{if(end.pointerId!==event.pointerId)return;marker.onpointermove=marker.onpointerup=marker.onpointercancel=null;marker.classList.remove('is-dragging');if(moved&&!readOnly){const source=sourcePoint(last,rotations.get(page)||0);model.update(note.id,{points:[source]});status.textContent='Comentario movido';}openCommentId=moved?null:note.id;commentsSignature='';redraw();};}
  function commentAction(label,className,fn){const button=window.document.createElement('button');button.type='button';button.className=className;button.textContent=label;button.onclick=fn;return button;}
  function renderNewComment(){if(!pendingCommentPoint)return;const visual=commentVisualPoint(pendingCommentPoint),marker=window.document.createElement('span');marker.className='plan-comment-marker is-draft';marker.style.left=visual.x*100+'%';marker.style.top=visual.y*100+'%';marker.append(avatarNode(safeAuthor,true));commentLayer.append(marker);const card=window.document.createElement('form');card.className='plan-comment-card is-composer';card.setAttribute('aria-label','Nuevo comentario');const handle=window.document.createElement('span');handle.className='plan-comment-handle';handle.textContent='⠿';const textarea=window.document.createElement('textarea');textarea.maxLength=1000;textarea.placeholder='Comentario…';textarea.setAttribute('aria-label','Comentario');const footer=window.document.createElement('footer'),cancel=commentAction('Cancelar','plan-comment-secondary',()=>{pendingCommentPoint=null;commentsSignature='';redraw();}),submit=commentAction('Comentar','plan-comment-primary',()=>{});footer.append(cancel,submit);card.append(handle,textarea,footer);card.onsubmit=event=>{event.preventDefault();const value=textarea.value.trim();if(!value)return;const first=message(value);model.add({id:crypto.randomUUID(),page,type:'note',color:currentColor(),width:Number(width.value),points:[pendingCommentPoint],text:value,thread:[first],resolved:false,createdAt:first.createdAt});pendingCommentPoint=null;openCommentId=null;commentsSignature='';redraw();status.textContent='Comentario añadido';};submit.onclick=()=>card.requestSubmit();commentLayer.append(card);placeCommentElement(card,visual);requestAnimationFrame(()=>textarea.focus());}
  function renderThread(note){const visual=commentVisualPoint(note.points[0]),card=window.document.createElement('section');card.className='plan-comment-card is-thread';card.setAttribute('role','dialog');card.setAttribute('aria-label','Conversación del plano');const header=window.document.createElement('header'),handle=window.document.createElement('span');handle.className='plan-comment-handle';handle.textContent='⠿';const actions=window.document.createElement('span'),resolve=commentAction(note.resolved?'Reabrir':'Resolver','plan-comment-resolve',()=>{model.update(note.id,{resolved:!note.resolved});commentsSignature='';redraw();}),close=commentAction('×','plan-comment-close',()=>{openCommentId=null;commentsSignature='';redraw();});resolve.title=note.resolved?'Reabrir conversación':'Resolver conversación';close.setAttribute('aria-label','Cerrar conversación');if(!readOnly)actions.append(resolve);actions.append(close);header.append(handle,actions);card.append(header);const list=window.document.createElement('div');list.className='plan-comment-thread';for(const entry of note.thread){const row=window.document.createElement('article'),meta=window.document.createElement('header'),name=window.document.createElement('strong'),time=window.document.createElement('time'),body=window.document.createElement('p');name.textContent=entry.author.name;time.textContent=relativeTime(entry.createdAt);time.dateTime=entry.createdAt;body.textContent=entry.text;meta.append(avatarNode(entry.author),name,time);row.append(meta,body);list.append(row);}card.append(list);if(!readOnly&&!note.resolved){const form=window.document.createElement('form');form.className='plan-comment-reply';const textarea=window.document.createElement('textarea');textarea.maxLength=1000;textarea.placeholder='Responder…';textarea.setAttribute('aria-label','Responder al comentario');const footer=window.document.createElement('footer'),cancel=commentAction('Cancelar','plan-comment-secondary',()=>{textarea.value='';textarea.focus();}),reply=commentAction('Responder','plan-comment-primary',()=>{});footer.append(cancel,reply);form.append(textarea,footer);form.onsubmit=event=>{event.preventDefault();const value=textarea.value.trim();if(!value)return;model.update(note.id,{thread:[...note.thread,message(value)]});commentsSignature='';redraw();status.textContent='Respuesta añadida';};reply.onclick=()=>form.requestSubmit();card.append(form);}commentLayer.append(card);placeCommentElement(card,visual);}
  function visibleAnnotation(annotation){
   const layer=annotation.layer||(annotation.type==='tag'?'productos':'');
   return !['obra','productos','tareas'].includes(layer)||visibility.projectLayers?.[layer]!==false;
  }
  function syncComments(){const notes=model.items.filter(a=>a.type==='note'&&a.page===page&&visibleAnnotation(a)),signature=JSON.stringify([page,rotations.get(page)||0,pendingCommentPoint,openCommentId,notes.map(a=>[a.id,a.points,a.thread,a.resolved])]);if(signature===commentsSignature)return;commentsSignature=signature;commentLayer.replaceChildren();for(const note of notes){const visual=commentVisualPoint(note.points[0]),person=note.thread[0]?.author||{name:'Equipo'},marker=window.document.createElement('button');marker.type='button';marker.className='plan-comment-marker'+(note.resolved?' is-resolved':'');marker.dataset.commentId=note.id;marker.style.left=visual.x*100+'%';marker.style.top=visual.y*100+'%';marker.setAttribute('aria-label','Comentario de '+person.name);marker.append(avatarNode(person,true));if(readOnly)marker.onclick=()=>{openCommentId=note.id;redraw();};else marker.onpointerdown=event=>commentDrag(event,note,marker);commentLayer.append(marker);}if(pendingCommentPoint)renderNewComment();else if(openCommentId){const selected=notes.find(note=>note.id===openCommentId);if(selected)renderThread(selected);else openCommentId=null;}}
  productsList.replaceChildren();products.forEach(product=>{const b=window.document.createElement('button'),name=window.document.createElement('strong'),meta=window.document.createElement('small');b.type='button';b.setAttribute('role','option');name.textContent=product.name;meta.textContent=[product.room,product.reference].filter(Boolean).join(' · ');b.append(name,meta);listen(b,'click',()=>{if(!pendingTagPoint)return;model.add({id:crypto.randomUUID(),page,type:'tag',color:currentColor(),width:Number(width.value),points:[pendingTagPoint],text:product.name,product:{id:String(product.id),name:product.name,room:product.room||'',reference:product.reference||''},createdAt:new Date().toISOString()});pendingTagPoint=null;tool=null;showInfo(false);redraw();status.textContent='Etiqueta de producto añadida';});productsList.append(b);});
  if(!products.length){const empty=window.document.createElement('p');empty.className='plan-panel-empty';empty.textContent='No hay productos en las listas de la compra de este proyecto.';productsList.append(empty);}
  function placeTextEditor(point,event){pendingTextPoint=point;text.hidden=false;text.value='';const rootRect=root.getBoundingClientRect();text.style.left=Math.max(8,Math.min(rootRect.width-230,event.clientX-rootRect.left+8))+'px';text.style.top=Math.max(58,Math.min(rootRect.height-100,event.clientY-rootRect.top+8))+'px';requestAnimationFrame(()=>text.focus());}
  function commitText(){const value=text.value.trim();if(value&&pendingTextPoint)model.add({id:crypto.randomUUID(),page,type:'text',color:currentColor(),width:Number(width.value),points:[pendingTextPoint],text:value,createdAt:new Date().toISOString()});pendingTextPoint=null;text.value='';text.hidden=true;tool=null;redraw();}
  listen(text,'keydown',event=>{if(event.key==='Escape'){event.preventDefault();pendingTextPoint=null;text.hidden=true;tool=null;redraw();}else if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();commitText();}});listen(text,'blur',()=>{if(pendingTextPoint)commitText();});
  function redraw(){if(closed)return;if(root.dataset.cursorPage!==String(page)||root.dataset.cursorRotation!==String(rotations.get(page)||0)){root.dataset.cursorPage=String(page);root.dataset.cursorRotation=String(rotations.get(page)||0);window.document.dispatchEvent(new Event('moderno:cursor-context'));}overlay.dataset.tool=tool||'';overlay.getContext('2d').clearRect(0,0,overlay.width,overlay.height);draw(overlay.getContext('2d'),model.items.filter(a=>a.page===page&&a.type!=='note'&&visibleAnnotation(a)).concat(draft&&!draft.pan&&!draft.selector?[draft]:[]),overlay.width,overlay.height,images);comments?.setAttribute('aria-pressed',tool==='note');tagButton?.setAttribute('aria-pressed',tool==='tag');Object.entries(toolButtons).forEach(([k,b])=>b.setAttribute('aria-pressed',k===tool));if(undo)undo.disabled=!model.undoStack.length;if(redo)redo.disabled=!model.redoStack.length;previous.disabled=page<=1;next.disabled=page>=doc.pages;syncComments();refreshTasks();}
  function releaseVectorImage(){
   if(!vectorImage)return;
   URL.revokeObjectURL(vectorImage.src);
   vectorImage.remove();
   vectorImage=null;
  }
  async function renderVector(n,isCurrent){
   const frame=await doc.renderVector(n,{cadLayers:visibility.cadLayers});
   if(closed||!isCurrent())return false;
   const image=new Image();
   const url=URL.createObjectURL(new Blob([frame.svg],{type:'image/svg+xml'}));
   let displayed=false;
   try{
    image.src=url;
    await image.decode();
    if(closed||!isCurrent())return false;
    model.check();
    image.className='plan-vector';
    image.alt=doc.metadata.pages[n-1].name;
    image.style.visibility=visibility.base===false?'hidden':'';
    releaseVectorImage();
    sheet.insertBefore(image,base);
    vectorImage=image;
    vectorFrame={width:frame.width,height:frame.height};
    status.textContent=frame.notice;
    displayed=true;
    return true;
   }finally{
    if(!displayed)URL.revokeObjectURL(url);
   }
  }
  async function changePage(n){
   if(n<1||n>doc.pages||busy)return;
   if(pointer!==null||touches.size||photoBusy)throw Error('Termina el trazo antes de cambiar de página');
   model.check();
   busy=true;
   const token=++sequence;
   try{
    if(vector){
     if(!await renderVector(n,()=>token===sequence))return;
     const scale=2000/Math.max(vectorFrame.width,vectorFrame.height);
     overlay.width=Math.max(1,Math.round(vectorFrame.width*scale));
     overlay.height=Math.max(1,Math.round(vectorFrame.height*scale));
    }else{
     const canvas=window.document.createElement('canvas');
     try{
      await doc.render(n,canvas,{quality:'display',cadLayers:visibility.cadLayers});
      model.check();
      if(closed||token!==sequence)return;
      base.width=overlay.width=canvas.width;
      base.height=overlay.height=canvas.height;
      const ctx=base.getContext('2d');
      ctx.imageSmoothingEnabled=true;
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(canvas,0,0);
     }finally{canvas.width=canvas.height=0;}
    }
    if(page!==n)clearTransient();
    page=n;
    fitScale=0;
    size();
    redraw();
   }finally{
    busy=false;
    if(cadRedrawPending)void redrawCad();
   }
  }
  listen(overlay,'pointerdown',e=>{try{
   if(busy||photoBusy)return;if(e.button!==0)return;model.check(tool!==null&&!['pan','selector'].includes(tool));
   if(e.pointerType==='touch'&&(tool===null||tool==='pan')){touchStart(e);e.preventDefault();return;}if(pointer!==null)return;
   pointer=e.pointerId;overlay.setPointerCapture(pointer);const p=pointAt(e);
   if(tool===null||tool==='pan'){draft={pan:true,x:e.clientX,y:e.clientY,left:viewport.scrollLeft,top:viewport.scrollTop};return;}
   if(tool==='selector'){draft={selector:transient(p)};moveTransient(draft.selector,p);return;}
   if(tool==='erase'){const hit=[...model.items].reverse().find(a=>a.page===page&&(a.type==='image'?p.x>=a.points[0].x&&p.x<=a.points[1].x&&p.y>=a.points[0].y&&p.y<=a.points[1].y:a.points.some(q=>Math.hypot(q.x-p.x,q.y-p.y)<.035)));if(hit)model.remove(hit.id);redraw();return;}
   if(tool==='text'){pointer=null;placeTextEditor(p,e);return;}
   if(tool==='note'){pointer=null;pendingCommentPoint=p;openCommentId=null;tool=null;commentsSignature='';redraw();return;}
   if(tool==='tag'){pointer=null;pendingTagPoint=p;showInfo(true);return;}
   draft={id:crypto.randomUUID(),page,type:tool,color:currentColor(),width:Number(width.value),points:[p],text:'',createdAt:new Date().toISOString()};redraw();
  }catch(e){pointer=null;report(e);}});
  listen(overlay,'pointermove',e=>{try{
   if(touches.has(e.pointerId)){model.check();touchMove(e);e.preventDefault();return;}if(e.pointerId!==pointer||!draft)return;
   model.check(tool!==null&&!['pan','selector'].includes(tool));if(draft.pan){viewport.scrollLeft=draft.left+draft.x-e.clientX;viewport.scrollTop=draft.top+draft.y-e.clientY;return;}
   const p=pointAt(e);if(draft.selector){moveTransient(draft.selector,p);return;}if(['pen','highlight'].includes(draft.type)){if(draft.points.length<10000)draft.points.push(p);}else draft.points=[draft.points[0],p];redraw();
  }catch(e){report(e);}});
  function finish(e){
   if(touches.has(e.pointerId)){touches.delete(e.pointerId);startGesture();return;}if(e.pointerId!==pointer)return;
   try{if(draft?.selector){if(e.type==='pointercancel')draft.selector.svg.remove();else fade(draft.selector);}else if(draft&&!draft.pan&&e.type!=='pointercancel')model.add(draft);}catch(error){report(error);}finally{draft=null;pointer=null;redraw();}
  }
  listen(overlay,'pointerup',finish);listen(overlay,'pointercancel',finish);listen(overlay,'lostpointercapture',finish);
  listen(root,'keydown',e=>{if(e.key==='Escape'&&(pendingCommentPoint||openCommentId)){e.preventDefault();e.stopPropagation();pendingCommentPoint=null;openCommentId=null;commentsSignature='';redraw();return;}if(e.key==='Escape'&&infoPanel.classList.contains('is-open')){e.preventDefault();e.stopPropagation();pendingTagPoint=null;showInfo(false);return;}if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;try{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?model.redo():model.undo();redraw();}}catch(error){report(error);}});
  listen(viewport,'wheel',e=>{
   if(!e.deltaY||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
   if(!e.ctrlKey&&!e.metaKey&&e.target.closest?.('.plan-comment-card'))return;
   e.preventDefault();
   if(busy||pointer!==null||touches.size)return;
   zoomBy(e.deltaY<0?.15:-.15,{x:e.clientX,y:e.clientY});
  },{passive:false});
  listen(window,'beforeunload',e=>{if(!readOnly&&(model.dirty||(draft&&!draft.pan&&!draft.selector))){e.preventDefault();e.returnValue='';}});
  const resize=new ResizeObserver(()=>{size();positionDock();});resize.observe(viewport);resize.observe($('.plan-toolbox'));resize.observe(text);
  try{await loadImages();await changePage(Math.max(1,Math.min(doc.pages,initialContext?.page||1)));if(initialContext){fitScale=Number(initialContext.fitScale)||0;zoom=Math.max(.25,Math.min(4,initialContext.zoom||1));size();viewport.scrollLeft=initialContext.left||0;viewport.scrollTop=initialContext.top||0;}}catch(error){closed=true;await leaveDock();listeners.forEach(fn=>fn());resize.disconnect();cleanup();await doc.close?.();throw error;}
  async function redrawCad(){
   if(!cadRedrawPending||cadRedrawRunning||busy||closed)return;
   cadRedrawRunning=true;
   try{
    while(cadRedrawPending&&!busy&&!closed){
     cadRedrawPending=false;
     const token=sequence,layers=visibility.cadLayers;
     const isCurrent=()=>token===sequence&&layers===visibility.cadLayers;
     try{await renderVector(page,isCurrent);}
     catch(error){if(!closed&&isCurrent()&&error.name!=='AbortError')report(error);}
    }
   }finally{cadRedrawRunning=false;}
  }
  function setVisibility(next={}){
   const nativeChanged=vector&&next.cadLayers!==visibility.cadLayers;
   visibility=next;
   const {base:showBase=true,annotations=true}=next;
   (vectorImage??base).style.visibility=showBase?'':'hidden';overlay.style.opacity=annotations?'1':'0';commentLayer.hidden=!annotations;tool=null;
   for(const [key,button] of Object.entries(toolButtons))if(!['pan','selector'].includes(key))button.disabled=!annotations;
   pointerLayer.style.visibility=annotations?'':'hidden';
   redraw();
   if(nativeChanged){cadRedrawPending=true;void redrawCad();}
  }
  enhanceNavigation();
  return {viewContext:()=>({page,zoom,fitScale,left:viewport.scrollLeft,top:viewport.scrollTop}),setVisibility,refreshTasks,showTaskPoint,setZoomTarget(target){zoomTarget=target;syncNavigation();},exportPdf:exportPdfBlob,snapshot(){const record=model.snapshot();return {...record,annotations:record.annotations.filter(item=>item.type==='note')};},hasChanges(){return Boolean(model.dirty||(draft&&!draft.pan&&!draft.selector));},markSaved(){model.dirty=false;model.undoStack=[];model.redoStack=[];redraw();},async close(){if(model.dirty||(draft&&!draft.pan&&!draft.selector))throw Error('Hay anotaciones pendientes: exporta o guarda antes de cerrar');closed=true;sequence++;await leaveDock();listeners.forEach(fn=>fn());resize.disconnect();cleanup();await doc.close?.();root.replaceChildren();},discard:async()=>{closed=true;sequence++;await leaveDock();listeners.forEach(fn=>fn());resize.disconnect();cleanup();await doc.close?.();root.replaceChildren();}};
 }
 return {openFile,mount,draw,pdf,sourcePoint,pdfRasterScale};
})();
if(typeof module!=='undefined')module.exports=ModernoPlanEditor;
