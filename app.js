const API = "https://api.alquran.cloud/v1";
const EDITION = "en.transliteration";
const $ = (s) => document.querySelector(s);
let surahs = [], allAyahs = [], activeTab = "surah", activeMode = null, activeNumber = null;
let showBookmarksOnly = false, verseSize = 18;
let bookmarks = new Set(JSON.parse(localStorage.getItem("quranBookmarks") || "[]"));
let lastRead = JSON.parse(localStorage.getItem("quranLastRead") || "null");

function toast(message){const el=$("#toast");el.textContent=message;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2200)}
async function getJSON(url){const r=await fetch(url);if(!r.ok)throw new Error("Request failed ("+r.status+")");const j=await r.json();if(j.code && j.code!==200)throw new Error(j.status||"Quran data unavailable");return j.data}
function cacheData(){try{localStorage.setItem("quranAyahs",JSON.stringify(allAyahs));localStorage.setItem("quranSurahs",JSON.stringify(surahs));localStorage.setItem("quranCacheAt",String(Date.now()));localStorage.setItem("quranCacheVersion","2")}catch(e){}}
async function init(){
  try{
    const cachedAt=Number(localStorage.getItem("quranCacheAt")||0);
    const cacheVersion=localStorage.getItem("quranCacheVersion");
    if(cachedAt && cacheVersion==="2" && Date.now()-cachedAt<86400000){allAyahs=JSON.parse(localStorage.getItem("quranAyahs")||"[]");surahs=JSON.parse(localStorage.getItem("quranSurahs")||"[]")}
    if(!surahs.length)surahs=await getJSON(API+"/surah");
    if(!allAyahs.length){
      const q=await getJSON(API+"/quran/"+EDITION);
      if(q.surahs){
        const groups=Array.isArray(q.surahs)?q.surahs:Object.values(q.surahs);
        allAyahs=groups.flatMap(group=>(group.ayahs||[]).map(a=>({
          ...a,
          surahNumber: a.surah?.number || group.number,
          surah: a.surah || surahs.find(s=>s.number===group.number) || {number:group.number,englishName:group.englishName}
        })));
      } else if(q.ayahs) {
        allAyahs=q.ayahs.map(a=>({...a,surahNumber:a.surah?.number||a.surahNumber}));
      }
      if(!allAyahs.length)throw new Error("The transliteration edition did not return verse data.");
      cacheData();
    }
    renderList(); updateProgress();
    if(lastRead) openReader(lastRead.mode,lastRead.number,false);
  }catch(err){
    $("#browseList").innerHTML='<div class="error">Unable to load the Quran data right now. Please check your internet connection and refresh this page.<br><br>'+escapeHTML(err.message)+'</div>';
    $("#verses").innerHTML='<div class="error">Quran transliteration could not be loaded. The reader needs an internet connection to retrieve the verified text.</div>';
  }
}
function escapeHTML(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function renderList(){
  const term=($("#listSearch").value||"").trim().toLowerCase();
  let items=activeTab==="para"?Array.from({length:30},(_,i)=>({num:i+1,title:"Para "+(i+1),sub:"Juz "+(i+1),type:"para"})):surahs.map(s=>({num:s.number,title:s.englishName,sub:s.englishNameTranslation+" · "+s.numberOfAyahs+" Ayahs",type:"surah"}));
  if(term)items=items.filter(x=>(x.title+" "+x.sub+" "+x.num).toLowerCase().includes(term));
  $("#browseList").innerHTML=items.map(x=>`<button class="list-item ${activeMode===x.type&&activeNumber===x.num?"selected":""}" data-type="${x.type}" data-num="${x.num}"><span class="list-num"><span>${x.num}</span></span><span class="list-info"><b>${escapeHTML(x.title)}</b><small>${escapeHTML(x.sub)}</small></span><span class="list-end">›</span></button>`).join("")||'<div class="loading">No matching results.</div>';
  document.querySelectorAll(".list-item").forEach(b=>b.addEventListener("click",()=>openReader(b.dataset.type,Number(b.dataset.num))));
}
function getSurahForAyah(a){return a.surah||surahs.find(s=>s.number===a.surahNumber)||{}}
function openReader(mode,num,save=true){
  activeMode=mode;activeNumber=num;showBookmarksOnly=false;$("#bookmarkFilter").classList.remove("active");
  const selected=mode==="para"?allAyahs.filter(a=>Number(a.juz)===num):allAyahs.filter(a=>Number(a.surah?.number||a.surahNumber)===num);
  const info=mode==="para"?{name:"Para "+num,meaning:"Juz "+num,meta:selected.length+" Ayahs"}:surahs.find(s=>s.number===num);
  if(!selected.length){$("#verses").innerHTML='<div class="error">No verses were returned for this selection. Please try again.</div>';return}
  $("#readingKicker").textContent=mode==="para"?"PARA "+num:"SURAH "+num;
  $("#readingTitle").textContent=mode==="para"?"Para "+num:(info?.englishName||"Surah "+num);
  $("#readingMeta").textContent=mode==="para"?"Juz "+num+" · "+selected.length+" Ayahs":(info?.englishNameTranslation||"")+" · "+(info?.revelationType||"")+" · "+selected.length+" Ayahs";
  renderVerses(selected);
  const firstIndex=mode==="para"?num===1?0:allAyahs.findIndex(a=>Number(a.juz)===num):allAyahs.findIndex(a=>Number(a.surah?.number||a.surahNumber)===num);
  const lastIndex=firstIndex+selected.length-1;
  $("#prevBtn").disabled=num===1;$("#bottomPrev").disabled=num===1;
  $("#nextBtn").disabled=mode==="para"?num===30:num===114;$("#bottomNext").disabled=$("#nextBtn").disabled;
  $("#prevBtn").onclick=()=>openReader(mode,num-1);$("#bottomPrev").onclick=()=>openReader(mode,num-1);
  $("#nextBtn").onclick=()=>openReader(mode,num+1);$("#bottomNext").onclick=()=>openReader(mode,num+1);
  renderList();updateProgress();
  if(save){lastRead={mode,number:num};localStorage.setItem("quranLastRead",JSON.stringify(lastRead))}
  if(save)document.querySelector("#reader").scrollIntoView({behavior:"smooth",block:"start"});
}
function renderVerses(verses){
  const view=showBookmarksOnly?verses.filter(a=>bookmarks.has(a.number)):verses;
  if(!view.length){$("#verses").innerHTML='<div class="welcome-card"><div class="welcome-star">☆</div><h4>No saved Ayahs here</h4><p>Tap the star beside an Ayah to add it to your bookmarks.</p></div>';return}
  $("#verses").innerHTML=view.map(a=>{
    const key=String(a.number), saved=bookmarks.has(key), s=getSurahForAyah(a);
    const label=(s.englishName||"Quran")+" · Ayah "+(a.numberInSurah||"");
    return `<article class="verse" id="ayah-${key}"><div class="verse-head"><span class="verse-number">${escapeHTML(label)}</span><div class="verse-actions"><button class="save-verse ${saved?"saved":""}" data-key="${key}" title="Bookmark Ayah" aria-label="Bookmark Ayah">${saved?"★":"☆"}</button></div></div><div class="verse-text" style="--verse-size:${verseSize}px">${escapeHTML(a.text||"")}</div></article>`;
  }).join("");
  document.querySelectorAll(".save-verse").forEach(b=>b.addEventListener("click",()=>toggleBookmark(b.dataset.key)));
}
function toggleBookmark(key){
  if(bookmarks.has(key))bookmarks.delete(key);else bookmarks.add(key);
  localStorage.setItem("quranBookmarks",JSON.stringify([...bookmarks]));
  const current=activeMode==="para"?allAyahs.filter(a=>Number(a.juz)===activeNumber):allAyahs.filter(a=>Number(a.surah?.number||a.surahNumber)===activeNumber);
  renderVerses(current);toast(bookmarks.has(key)?"Ayah bookmarked":"Bookmark removed");
}
function updateProgress(){
  const total=allAyahs.length||6236, read=lastRead?allAyahs.filter(a=>lastRead.mode==="para"?Number(a.juz)<lastRead.number:Number(a.surah?.number||a.surahNumber)<lastRead.number).length:0;
  const pct=Math.round(read/total*100);$("#progressBar").style.width=pct+"%";$("#progressLabel").textContent="Reading progress · "+pct+"% (based on your last opened section)";
}
function showSaved(){
  if(!allAyahs.length)return;
  activeMode="saved";activeNumber=0;showBookmarksOnly=true;
  $("#readingKicker").textContent="YOUR COLLECTION";$("#readingTitle").textContent="Saved Ayahs";$("#readingMeta").textContent=bookmarks.size+" bookmarked Ayahs";
  renderVerses(allAyahs);$("#prevBtn").disabled=true;$("#nextBtn").disabled=true;$("#bottomPrev").disabled=true;$("#bottomNext").disabled=true;
  $("#verses").scrollIntoView({behavior:"smooth",block:"nearest"});
}
function switchTab(tab){activeTab=tab;document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("active",b.dataset.tab===tab));$("#listSearch").value="";renderList()}
document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>switchTab(b.dataset.tab)));
$("#listSearch").addEventListener("input",renderList);
$("#startReading").onclick=()=>{if(surahs.length)openReader("para",1)};
$("#openFirst").onclick=()=>openReader("para",1);
$("#continueReading").onclick=()=>{if(lastRead)openReader(lastRead.mode,lastRead.number);else openReader("para",1)};
$("#homeLink").onclick=e=>{e.preventDefault();window.scrollTo({top:0,behavior:"smooth"})};
$("#bookmarkFilter").onclick=showSaved;
$("#browseSaved").onclick=()=>{showSaved();$("#reader").scrollIntoView({behavior:"smooth"})};
$("#browsePara").onclick=()=>{switchTab("para");$("#reader").scrollIntoView({behavior:"smooth"})};
$("#browseSurah").onclick=()=>{switchTab("surah");$("#reader").scrollIntoView({behavior:"smooth"})};
$("#fontMinus").onclick=()=>{verseSize=Math.max(14,verseSize-1);document.querySelectorAll(".verse-text").forEach(x=>x.style.setProperty("--verse-size",verseSize+"px"))};
$("#fontPlus").onclick=()=>{verseSize=Math.min(28,verseSize+1);document.querySelectorAll(".verse-text").forEach(x=>x.style.setProperty("--verse-size",verseSize+"px"))};
$("#themeToggle").onclick=()=>{document.body.classList.toggle("dark-reading");localStorage.setItem("quranDark",document.body.classList.contains("dark-reading")?"1":"0")};
if(localStorage.getItem("quranDark")==="1")document.body.classList.add("dark-reading");
init();

function searchQuran(){
  const term=($("#ayahSearch").value||"").trim().toLowerCase();
  if(!term){toast("Enter a word or phrase to search");return}
  const matches=allAyahs.filter(a=>(a.text||"").toLowerCase().includes(term)).slice(0,100);
  activeMode="search";activeNumber=0;showBookmarksOnly=false;
  $("#readingKicker").textContent="QURAN SEARCH";
  $("#readingTitle").textContent="Search results";
  $("#readingMeta").textContent=matches.length+" matching Ayahs shown (maximum 100)";
  renderVerses(matches);
  $("#prevBtn").disabled=true;$("#nextBtn").disabled=true;$("#bottomPrev").disabled=true;$("#bottomNext").disabled=true;
  $("#reader").scrollIntoView({behavior:"smooth",block:"start"});
  if(!matches.length)toast("No matching transliteration found");
}
$("#searchAyahs").addEventListener("click",searchQuran);
$("#ayahSearch").addEventListener("keydown",e=>{if(e.key==="Enter")searchQuran()});
