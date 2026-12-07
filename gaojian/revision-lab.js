/* GAOJIAN 2.4 / local revision engine. Original manuscript is immutable. */
(function(root){'use strict';
function evaluate(paper,rows){
  const candidates=[],items=rows.map((r,i)=>{
    const it=r.it,edit=it.revisionEdit;let state='未起草',reason='',patch=null;
    if(it.decision!=='采纳建议'){state='未采纳';reason='仅教师已采纳的意见可进入修订稿。';}
    else if(edit&&typeof edit==='object'){
      const h=(r.hits||[]).find(h=>h.start===edit.start&&h.end===edit.end);
      if(!h||!Number.isInteger(h.start)||!Number.isInteger(h.end)||h.start<0||h.end>paper.length||h.end<=h.start||paper.slice(h.start,h.end)!==edit.before){state='定位失效';reason='原文区间已变化，请重新选择。';}
      else if(typeof edit.after!=='string'||edit.after===edit.before){state='未起草';reason='请填写不同于原文的替换文字。';}
      else if(!edit.confirmed){state='待确认';reason='请核对替换内容，再确认应用。';}
      else{state='可应用';patch={index:i,start:h.start,end:h.end,before:edit.before,after:edit.after};candidates.push(patch);}
    }else if(!(r.hits||[]).length){state='定位缺失';reason='无法定位的引文不可直接替换。';}
    return {index:i,state,reason,patch};
  });
  candidates.sort((a,b)=>a.start-b.start||a.end-b.end);
  // Every member of an overlapping group is blocked. No implicit winner.
  const conflicts=new Set();let max=null;
  for(const p of candidates){if(max&&p.start<max.end){conflicts.add(p.index);conflicts.add(max.index);}if(!max||p.end>max.end)max=p;}
  for(const i of conflicts){items[i].state='冲突';items[i].reason='与另一条已确认修改重叠，请撤销其中一条。';}
  const patches=candidates.filter(p=>!conflicts.has(p.index));let text='',cursor=0;
  for(const p of patches){text+=paper.slice(cursor,p.start)+p.after;cursor=p.end;}text+=paper.slice(cursor);
  return {items,patches,text,conflicts:conflicts.size};
}
const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;};
const btn=(label,fn,cls='rev-btn')=>{const b=el('button',cls,label);b.type='button';b.onclick=fn;return b;};
function saveFile(name,blob){const u=URL.createObjectURL(blob),a=el('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000);}
const safeName=name=>String(name||'稿见').replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').slice(0,48);
// Native OOXML DOCX, uncompressed ZIP entries, UTF-8 XML. No network and no third-party libraries.
function docx(paragraphs){
  const enc=new TextEncoder(),xml=s=>String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const head='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const body=paragraphs.map(p=>{let t=typeof p==='string'?p:p.text;let style=typeof p==='object'&&p.heading;return '<w:p><w:pPr><w:spacing w:after="140" w:line="360" w:lineRule="auto"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:eastAsia="宋体"/>'+(style?'<w:b/><w:sz w:val="30"/>':'<w:sz w:val="24"/>')+'</w:rPr><w:t xml:space="preserve">'+xml(t)+'</w:t></w:r></w:p>';}).join('');
  const files={'[Content_Types].xml':head+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>', '_rels/.rels':head+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>', 'word/document.xml':head+'<w:document xmlns:w="'+ns+'"><w:body>'+body+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>'};
  const table=Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
  const crc=a=>{let c=0xffffffff;for(const x of a)c=table[(c^x)&255]^(c>>>8);return (c^0xffffffff)>>>0;};
  const chunks=[],central=[];let offset=0,size=0;
  for(const [name,txt] of Object.entries(files)){
    const n=enc.encode(name),d=enc.encode(txt),sum=crc(d),h=new Uint8Array(30),v=new DataView(h.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint16(12,33,true);v.setUint32(14,sum,true);v.setUint32(18,d.length,true);v.setUint32(22,d.length,true);v.setUint16(26,n.length,true);chunks.push(h,n,d);
    const c=new Uint8Array(46),w=new DataView(c.buffer);w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint16(8,0x800,true);w.setUint16(14,33,true);w.setUint32(16,sum,true);w.setUint32(20,d.length,true);w.setUint32(24,d.length,true);w.setUint16(28,n.length,true);w.setUint32(42,offset,true);central.push(c,n);size+=c.length+n.length;offset+=h.length+n.length+d.length;
  }
  const end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,Object.keys(files).length,true);e.setUint16(10,Object.keys(files).length,true);e.setUint32(12,size,true);e.setUint32(16,offset,true);return new Blob([...chunks,...central,end],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}
function openLab(opts){
  const {paper,rows,name,demo,readonly}=opts;const save=()=>opts.save?.();
  const dlg=el('dialog','rev-dialog');dlg.setAttribute('aria-label','修订实验室');const shell=el('div','rev-shell');dlg.append(shell);
  const header=el('header','rev-header');const heading=el('div','rev-heading');heading.append(el('span','rev-kicker','GAOJIAN / REVISION LAB'),el('h2','','修订实验室'),el('p','',name+' · '+(demo?'虚构示例，离线体验':readonly?'只读收藏快照':'原始稿件保持不变')));header.append(heading,btn('关闭 ×',()=>dlg.close(),'rev-close'));shell.append(header);
  const strip=el('div','rev-strip');const metricNodes=[];for(const label of ['已采纳','已确认可应用','待处理 / 冲突']){const m=el('div','rev-metric'),v=el('b','','0');m.append(el('span','',label),v);strip.append(m);metricNodes.push(v);}const note=el('div','rev-process');note.append(el('span','','01 审定采纳'),el('span','','02 核对并起草'),el('span','','03 对照并交付'));strip.append(note);shell.append(strip);
  const grid=el('div','rev-grid');const rail=el('aside','rev-rail'),center=el('section','rev-editor'),preview=el('section','rev-preview');grid.append(rail,center,preview);shell.append(grid);
  const railHead=el('div','rev-section-head');railHead.append(el('small','','REVISIONS'),el('h3','','修改任务'));rail.append(railHead);const queue=el('div','rev-queue');rail.append(queue);
  const editorHead=el('div','rev-section-head');editorHead.append(el('small','','EDIT & APPROVE'),el('h3','','拟定替换文字'));center.append(editorHead);const editorBody=el('div','rev-editor-body');center.append(editorBody);
  const previewHead=el('div','rev-section-head');previewHead.append(el('small','','VERSION DIFF'),el('h3','','版本对照'));preview.append(previewHead);const tabs=el('div','rev-tabs');let view='diff',selected=Number.isInteger(opts.selectedIndex)&&opts.selectedIndex>=0&&opts.selectedIndex<rows.length?opts.selectedIndex:rows.findIndex(r=>r.it.decision==='采纳建议');if(selected<0)selected=0;const previewBody=el('div','rev-preview-body');const views=[['diff','变更标记'],['clean','修订净稿'],['original','原稿']];for(const [id,label] of views){const b=btn(label,()=>{view=id;refresh();});b.dataset.view=id;tabs.append(b);}preview.append(tabs,previewBody);
  const footer=el('footer','rev-footer'),status=el('span','rev-status');status.setAttribute('aria-live','polite');const exportBtn=btn('下载修订稿 DOCX',()=>{const r=evaluate(paper,rows);if(!r.patches.length||r.conflicts)return;saveFile(safeName(name)+(demo?'-示例':'')+'-修订稿.docx',docx(r.text.split(/\r\n|\r|\n/)));},'rev-btn rev-primary');const txtBtn=btn('下载净稿 TXT',()=>{const r=evaluate(paper,rows);if(r.patches.length&&!r.conflicts)saveFile(safeName(name)+(demo?'-示例':'')+'-修订稿.txt',new Blob([r.text],{type:'text/plain;charset=utf-8'}));});footer.append(status,txtBtn,exportBtn);shell.append(footer);
  const previewParagraph=(text,cls)=>el('span',cls,text);
  function refresh(){const r=evaluate(paper,rows);const adopted=rows.filter(r=>r.it.decision==='采纳建议').length;metricNodes[0].textContent=adopted;metricNodes[1].textContent=r.patches.length;metricNodes[2].textContent=adopted-r.patches.length;status.textContent=r.conflicts?'检测到 '+r.conflicts+' 项重叠修改，解除冲突后才能导出。':r.patches.length?'已应用 '+r.patches.length+' 项修改 · 仍有 '+(adopted-r.patches.length)+' 项已采纳意见未应用。':'确认至少一项替换后生成净稿。';exportBtn.disabled=txtBtn.disabled=!r.patches.length||!!r.conflicts;
    queue.replaceChildren();rows.forEach((row,i)=>{const item=r.items[i],b=btn('',()=>{selected=i;renderEditor();refresh();},'rev-task');b.dataset.state=item.state;b.setAttribute('aria-current',String(i===selected));const no=el('span','rev-task-no',String(i+1).padStart(2,'0')),copy=el('div','rev-task-copy');copy.append(el('strong','',row.it.problem||'修改意见'),el('small','',item.state+' · '+row.priority+'优先级'));b.append(no,copy);queue.append(b);});
    tabs.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)));previewBody.replaceChildren();if(view==='original'||view==='clean'){previewBody.textContent=view==='original'?paper:r.text;}else{let cursor=0;for(const p of r.patches){previewBody.append(document.createTextNode(paper.slice(cursor,p.start)),previewParagraph(p.before,'rev-del'),previewParagraph(p.after,'rev-add'));cursor=p.end;}previewBody.append(document.createTextNode(paper.slice(cursor)));}}
  function renderEditor(){editorBody.replaceChildren();const row=rows[selected];if(!row){editorBody.append(el('p','','暂无修改意见。'));return;}const it=row.it,hits=row.hits||[];editorBody.append(el('div','rev-priority',row.priority+'优先级 · '+it.decision),el('h4','',it.problem||'修改意见'),el('p','rev-suggestion',it.suggestion||'无具体建议'));
    if(it.decision!=='采纳建议'||!hits.length){editorBody.append(el('p','rev-callout',it.decision!=='采纳建议'?'请先回审稿台采纳该意见。':'该引文无有效位置，禁止自动修改原稿。'));return;}
    const saved=it.revisionEdit;let chosen=saved?hits.findIndex(h=>h.start===saved.start&&h.end===saved.end):-1;if(chosen<0&&hits.length===1)chosen=0;
    const label=el('label','rev-label','原文位置');const pick=el('select','rev-location');pick.setAttribute('aria-label','原文位置');if(hits.length>1){const o=el('option','','请选择正确的匹配位置');o.value='-1';pick.append(o);}hits.forEach((h,i)=>{const o=el('option','',`第 ${h.paragraph} 段 · ${h.start}–${h.end}`);o.value=String(i);pick.append(o);});pick.value=String(chosen);pick.disabled=readonly;label.append(pick);editorBody.append(label);
    const before=el('blockquote','rev-before',chosen>=0?paper.slice(hits[chosen].start,hits[chosen].end):'尚未选择原文位置');editorBody.append(before);const field=el('label','rev-label','替换文字（教师拟定）');const input=el('textarea','rev-input');input.setAttribute('aria-label','替换文字');input.rows=3;input.maxLength=20000;input.placeholder='请输入可直接替换上述引文的文字；不要补造数据或文献。';input.value=saved?.after||'';input.readOnly=readonly;field.append(input);editorBody.append(field);
    if(demo&&selected===0&&chosen>=0&&!readonly){editorBody.append(btn('填入示例改法',()=>{input.value='课堂互评期间观察到写作成绩提高，但尚不能排除其他因素的影响';store(false);refresh();},'rev-btn rev-example'));}
    const warning=el('p','rev-callout',row.reasons?.length?'此意见需额外核实：'+row.reasons.join('；')+'。请确认所写内容有真实依据。':'教师确认前不会改动净稿；本工具不验证新文字的学术事实。');editorBody.append(warning);
    const checkLabel=el('label','rev-check');const check=el('input');check.type='checkbox';check.checked=!!saved?.confirmed&&chosen>=0;check.disabled=readonly;checkLabel.append(check,el('span','','我已核对原文位置与拟替换内容，允许生成修订副本。'));editorBody.append(checkLabel);
    const actions=el('div','rev-actions');const apply=btn('确认应用',()=>{store(true);renderEditor();refresh();},'rev-btn rev-primary'),revoke=btn('撤销本条修订',()=>{delete it.revisionEdit;save();renderEditor();refresh();});actions.append(apply,revoke);editorBody.append(actions);
    function valid(){return chosen>=0&&input.value!==before.textContent&&(input.value.length>0||confirmDelete.checked);}
    const deleteLabel=el('label','rev-check rev-delete-check');const confirmDelete=el('input');confirmDelete.type='checkbox';confirmDelete.checked=!!saved?.confirmed&&saved.after==='';confirmDelete.disabled=readonly;deleteLabel.append(confirmDelete,el('span','','明确删除此处原文（留空时才生效）'));editorBody.insertBefore(deleteLabel,checkLabel);
    function updateControls(){apply.disabled=readonly||!check.checked||!valid();revoke.disabled=readonly||!it.revisionEdit;input.disabled=chosen<0;}
    function store(confirmed){if(chosen<0)return;const h=hits[chosen];it.revisionEdit={start:h.start,end:h.end,before:paper.slice(h.start,h.end),after:input.value,confirmed:!!confirmed,updatedAt:new Date().toISOString()};save();check.checked=!!confirmed;updateControls();}
    pick.onchange=()=>{chosen=Number(pick.value);before.textContent=chosen<0?'尚未选择原文位置':paper.slice(hits[chosen].start,hits[chosen].end);check.checked=false;confirmDelete.checked=false;if(chosen>=0)store(false);else{delete it.revisionEdit;save();}updateControls();refresh();};input.oninput=()=>{store(false);refresh();};check.onchange=()=>{if(!check.checked&&it.revisionEdit?.confirmed){store(false);refresh();}updateControls();};confirmDelete.onchange=()=>{check.checked=false;store(false);refresh();};updateControls();
  }
  renderEditor();refresh();document.body.append(dlg);dlg.addEventListener('close',()=>dlg.remove(),{once:true});dlg.showModal();
}
const api={evaluate,docx,openLab,saveFile,safeName};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.GJRevision=api;
})(typeof window==='undefined'?globalThis:window);
