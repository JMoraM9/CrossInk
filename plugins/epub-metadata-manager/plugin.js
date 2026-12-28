/* CrossInk browser plugin: EPUB metadata and cover manager.
 * All archive work happens in the connected browser. The reader only receives
 * the finished EPUB through its existing upload endpoint.
 */
CrossPoint.registerPlugin(async (container, api) => {
  const state = { files: [], selected: "", zip: null, opfPath: "", opf: null, coverPath: "", coverMime: "", busy: false };
  const el = (tag, attrs = {}, text = "") => {
    const node = document.createElement(tag);
    Object.entries(attrs).forEach(([key, value]) => {
      if (key === "className") node.className = value;
      else if (key === "type") node.type = value;
      else if (key === "value") node.value = value;
      else node.setAttribute(key, value);
    });
    if (text) node.textContent = text;
    return node;
  };
  const style = el("style");
  style.textContent = `
    .epubmm{color:var(--text-color,inherit);max-width:900px}
    .epubmm .row{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:10px 0}
    .epubmm label{display:block;font-weight:600;margin:12px 0 5px}
    .epubmm input,.epubmm select,.epubmm textarea{box-sizing:border-box;width:100%;padding:9px;border:1px solid var(--border-color,#888);border-radius:6px;background:var(--card-bg,transparent);color:inherit}
    .epubmm .field{margin:10px 0}
    .epubmm button{padding:9px 13px;border:1px solid var(--border-color,#888);border-radius:6px;cursor:pointer}
    .epubmm button.primary{background:var(--primary-color,#315f9b);color:white;border-color:transparent}
    .epubmm button:disabled{opacity:.55;cursor:wait}
    .epubmm .muted{opacity:.75;font-size:.9em}
    .epubmm .status{padding:10px;border-radius:6px;background:var(--card-bg,#eee);margin:12px 0;white-space:pre-wrap}
    .epubmm .cover{max-width:160px;max-height:220px;object-fit:contain;border:1px solid #888}
    .epubmm .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
  `;
  const root = el("section", {className:"epubmm"});
  const heading = el("h3", {}, "EPUB Metadata & Cover Manager");
  const intro = el("p", {className:"muted"}, "Select a book on the reader, edit its metadata or cover, then save the updated EPUB.");
  const pickerLabel = el("label", {}, "EPUB file on reader");
  const picker = el("select");
  picker.append(el("option",{value:""},"Choose an EPUB…"));
  const reload = el("button", {}, "Refresh list");
  const load = el("button", {className:"primary"}, "Open book");
  const status = el("div", {className:"status",role:"status"}, "Loading EPUB list…");
  const form = el("div");
  form.hidden = true;
  const fields = {};
  const fieldDefs = [
    ["title","Title"],["creator","Author"],["publisher","Publisher"],["language","Language (BCP 47)"],["identifier","Identifier"]
  ];
  const grid = el("div",{className:"grid"});
  fieldDefs.forEach(([key,label])=>{
    const wrap=el("div",{className:"field"}); wrap.append(el("label",{},label));
    const input=el("input",{type:"text",autocomplete:"off"}); wrap.append(input); fields[key]=input; grid.append(wrap);
  });
  const descWrap=el("div",{className:"field"}); descWrap.append(el("label",{},"Description"));
  fields.description=el("textarea",{rows:"4"}); descWrap.append(fields.description);
  const coverWrap=el("div",{className:"field"});
  coverWrap.append(el("label",{},"Current cover"));
  const coverPreview=el("img",{className:"cover",alt:"Current EPUB cover"}); coverPreview.hidden=true;
  const coverNone=el("p",{className:"muted"},"No cover image detected.");
  coverWrap.append(coverPreview,coverNone);
  coverWrap.append(el("label",{},"Replace cover image"));
  const coverInput=el("input",{type:"file",accept:"image/jpeg,image/png,image/webp,image/gif"});
  coverWrap.append(coverInput,el("p",{className:"muted"},"The image is stored inside the EPUB. JPEG, PNG, WebP and GIF are supported."));
  const actions=el("div",{className:"row"});
  const save=el("button",{className:"primary"},"Save changes to reader");
  const reset=el("button",{},"Reload original");
  actions.append(save,reset);
  form.append(grid,descWrap,coverWrap,actions);
  root.append(heading,intro,pickerLabel,picker,el("div",{className:"row"}));
  root.lastChild.append(reload,load);
  root.append(status,form);
  container.append(style,root);

  const setStatus=(message)=>{status.textContent=message;};
  const setBusy=(busy)=>{state.busy=busy;[picker,reload,load,save,reset,coverInput,...Object.values(fields)].forEach(x=>x.disabled=busy);};
  const apiCall=async(url,options={})=>{
    const response=await fetch(url,options);
    if(!response.ok) throw new Error((await response.text()).slice(0,300)||("HTTP "+response.status));
    return response;
  };
  async function ensureZip(){
    if(window.JSZip) return;
    await new Promise((resolve,reject)=>{
      const script=el("script",{src:"/js/jszip.min.js"});
      script.onload=resolve; script.onerror=()=>reject(new Error("Could not load the built-in ZIP library."));
      document.head.append(script);
    });
    if(!window.JSZip) throw new Error("ZIP library unavailable.");
  }
  async function refresh(){
    const response=await apiCall("/api/files?path=%2F");
    const entries=await response.json();
    state.files=[];
    async function walk(path,depth){
      if(depth>8) return;
      const r=await apiCall("/api/files?path="+encodeURIComponent(path));
      const items=await r.json();
      for(const item of items){
        const full=(path==="/"?"":path)+"/"+item.name;
        if(item.isDirectory) await walk(full,depth+1);
        else if(item.isEpub) state.files.push(full);
      }
    }
    for(const item of entries){
      const full="/"+item.name;
      if(item.isDirectory) await walk(full,1);
      else if(item.isEpub) state.files.push(full);
    }
    picker.replaceChildren(el("option",{value:""},"Choose an EPUB…"));
    state.files.sort((a,b)=>a.localeCompare(b)).forEach(path=>picker.append(el("option",{value:path},path)));
    setStatus(state.files.length?state.files.length+" EPUB file(s) found.":"No EPUB files found on the reader.");
  }
  const localName=(node)=>node && (node.localName || node.nodeName.split(":").pop());
  const children=(node,name)=>Array.from(node ? node.children : []).filter(n=>localName(n)===name);
  const textOf=(node)=>node?node.textContent.trim():"";
  function setDc(name,value){
    const dc=state.opf.getElementsByTagNameNS("*",name);
    let node=dc.length?dc[0]:null;
    if(!node){
      const metadata=state.opf.getElementsByTagNameNS("*","metadata")[0];
      if(!metadata) throw new Error("OPF metadata element not found.");
      const ns=metadata.lookupNamespaceURI("dc")||"http://purl.org/dc/elements/1.1/";
      node=state.opf.createElementNS(ns,"dc:"+name); metadata.append(node);
    }
    node.textContent=value;
  }
  function getDc(name){
    const nodes=state.opf.getElementsByTagNameNS("*",name);
    return nodes.length?nodes[0].textContent.trim():"";
  }
  function resolvePath(base,href){
    const stack=(base?base.split("/"):[]);
    href.split("/").forEach(part=>{if(!part||part===".")return;if(part==="..")stack.pop();else stack.push(part);});
    return stack.join("/");
  }
  function getCoverItem(){
    const manifest=state.opf.getElementsByTagNameNS("*","manifest")[0];
    const items=Array.from(manifest.children).filter(n=>localName(n)==="item");
    let id="";
    const meta=Array.from(state.opf.getElementsByTagNameNS("*","meta")).find(n=>n.getAttribute("name")==="cover");
    if(meta) id=meta.getAttribute("content");
    let item=items.find(n=>n.getAttribute("id")===id);
    if(!item) item=items.find(n=>(n.getAttribute("properties")||"").split(/\s+/).includes("cover-image"));
    return item;
  }
  async function loadBook(path){
    setBusy(true); form.hidden=true;
    try{
      await ensureZip();
      const response=await apiCall("/download?path="+encodeURIComponent(path));
      const bytes=await response.arrayBuffer();
      state.zip=await JSZip.loadAsync(bytes);
      const containerFile=state.zip.file("META-INF/container.xml");
      if(!containerFile) throw new Error("Invalid EPUB: META-INF/container.xml is missing.");
      const containerDoc=new DOMParser().parseFromString(await containerFile.async("text"),"application/xml");
      if(containerDoc.querySelector("parsererror")) throw new Error("Invalid EPUB container.xml.");
      const rootfile=containerDoc.getElementsByTagNameNS("*","rootfile")[0];
      const opfPath=rootfile&&rootfile.getAttribute("full-path");
      if(!opfPath||!state.zip.file(opfPath)) throw new Error("Could not locate the package document.");
      state.opfPath=opfPath;
      state.opf=new DOMParser().parseFromString(await state.zip.file(opfPath).async("text"),"application/xml");
      if(state.opf.querySelector("parsererror")) throw new Error("Invalid OPF package document.");
      ["title","creator","publisher","language","identifier","description"].forEach(k=>fields[k].value=getDc(k));
      const cover=getCoverItem();
      state.coverPath=cover?resolvePath(opfPath.split("/").slice(0,-1).join("/"),decodeURIComponent(cover.getAttribute("href"))):"";
      state.coverMime=cover?cover.getAttribute("media-type")||"":"";
      if(state.coverPath&&state.zip.file(state.coverPath)){
        const blob=await state.zip.file(state.coverPath).async("blob");
        coverPreview.src=URL.createObjectURL(blob); coverPreview.hidden=false; coverNone.hidden=true;
      }else{coverPreview.hidden=true;coverNone.hidden=false;}
      form.hidden=false; setStatus("Opened "+path+" ("+(bytes.byteLength/1024/1024).toFixed(2)+" MiB).");
      state.selected=path;
    }finally{setBusy(false);}
  }
  async function saveBook(){
    if(!state.zip||!state.opf||!state.selected) return;
    setBusy(true);
    try{
      ["title","creator","publisher","language","identifier","description"].forEach(k=>setDc(k,fields[k].value.trim()));
      if(coverInput.files&&coverInput.files[0]){
        const file=coverInput.files[0];
        const mime=file.type;
        const ext=({ "image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif"})[mime];
        if(!ext) throw new Error("Unsupported cover image type.");
        const manifest=state.opf.getElementsByTagNameNS("*","manifest")[0];
        let item=getCoverItem();
        if(item){
          const oldPath=resolvePath(state.opfPath.split("/").slice(0,-1).join("/"),decodeURIComponent(item.getAttribute("href")));
          if(oldPath!==state.coverPath) state.zip.remove(oldPath);
          state.coverPath=oldPath;
          item.setAttribute("media-type",mime);
        }else{
          const base=state.opfPath.split("/").slice(0,-1).join("/");
          const newPath=(base?base+"/":"")+"Images/crossink-cover."+ext;
          item=state.opf.createElementNS(manifest.namespaceURI, "item");
          item.setAttribute("id","crossink-cover");
          item.setAttribute("href",base?"Images/crossink-cover."+ext:"Images/crossink-cover."+ext);
          item.setAttribute("media-type",mime);
          item.setAttribute("properties","cover-image");
          manifest.append(item);
          state.coverPath=newPath;
          const metadata=state.opf.getElementsByTagNameNS("*","metadata")[0];
          const legacy=state.opf.createElementNS(metadata.namespaceURI,"meta");
          legacy.setAttribute("name","cover");legacy.setAttribute("content","crossink-cover");metadata.append(legacy);
        }
        state.zip.file(state.coverPath,file);
      }
      const serializer=new XMLSerializer();
      state.zip.file(state.opfPath,serializer.serializeToString(state.opf));
      const blob=await state.zip.generateAsync({type:"blob",compression:"DEFLATE",compressionOptions:{level:6}});
      const fileName=state.selected.split("/").pop();
      const parent=state.selected.slice(0,state.selected.lastIndexOf("/"))||"/";
      const data=new FormData(); data.append("file",blob,fileName);
      const response=await fetch("/upload?path="+encodeURIComponent(parent),{method:"POST",body:data});
      if(!response.ok) throw new Error((await response.text()).slice(0,300)||("Upload failed: HTTP "+response.status));
      setStatus("Saved "+fileName+". CrossInk clears the cached EPUB layout after replacement; reading progress and preferences are stored separately and should remain available.");
      coverInput.value="";
      await loadBook(state.selected);
    }catch(error){setStatus("Could not save EPUB: "+(error.message||error));}
    finally{setBusy(false);}
  }
  reload.addEventListener("click",()=>refresh().catch(e=>setStatus("Could not list EPUBs: "+e.message)));
  load.addEventListener("click",()=>picker.value?loadBook(picker.value).catch(e=>setStatus("Could not open EPUB: "+e.message)):setStatus("Choose an EPUB first."));
  save.addEventListener("click",saveBook);
  reset.addEventListener("click",()=>state.selected?loadBook(state.selected).catch(e=>setStatus(e.message)):null);
  try{await refresh();}catch(error){setStatus("Could not list EPUBs: "+(error.message||error));}
});
