(() => {
  const URL = "https://ditihvjkzatqmqbykicw.supabase.co";
  const KEY = "sb_publishable_I_gBzRbR3NhtOIH98_XbBg_BSgjb7gT";
  const { createClient } = window.supabase || {};
  if (!createClient) return console.error("Supabase SDK missing");
  const db = createClient(URL, KEY);
  const $ = id => document.getElementById(id);
  let roomId=null, roomCode=null, channel=null, timer=null, busy=false, state=null, lastPrivateResult="";
  const names={werewolf:"भेड़िया 🐺",villager:"गाँववासी 🧑‍🌾",seer:"द्रष्टा 🔮",witch:"चुड़ैल ⚗️",guardian:"रक्षक 🛡️",hunter:"शिकारी 🏹"};
  const box=document.createElement("section"); box.id="liveGame";
  box.style.cssText="display:none;position:fixed;inset:0;z-index:30;overflow:auto;background:radial-gradient(ellipse at top,#20263a,#080b12 65%);padding:14px;color:#f4f0e9;font-family:Hind,sans-serif";
  box.innerHTML=`
  <div style="max-width:620px;margin:0 auto;padding:12px 0 35px">
   <header style="display:flex;justify-content:space-between;align-items:center;gap:8px"><div><small style="color:#e9bd72;letter-spacing:2px">THE HIDDEN VILLAGE</small><h2 id="gTitle" style="margin:0;font:700 26px Rajdhani">गेम रूम</h2></div><button id="gClose" class="secondary" style="width:auto;padding:8px 12px">छुपाएँ</button></header>
   <div id="gCode" style="display:none;text-align:center;padding:12px;border:1px dashed #92734c;border-radius:12px;margin:12px 0">दोस्तों को यह कोड दें <b id="gCodeValue" style="display:block;font:700 28px Rajdhani;letter-spacing:5px;color:#f2cc8c"></b></div>
   <div id="gPhase" style="margin:14px 0;padding:16px;border:1px solid #44465b;border-radius:14px;background:#151b29"><small style="color:#e9bd72">गेम की स्थिति</small><h2 id="gPhaseTitle" style="margin:3px 0;font:700 27px Rajdhani">खिलाड़ियों की प्रतीक्षा</h2><p id="gPhaseDesc" style="margin:0;color:#aeb4c2;font-size:13px"></p></div>
   <button id="gStart" class="primary" style="display:none;width:100%;margin:12px 0">खेल शुरू करें</button>\n   <div id="gRole" style="display:none;padding:14px;border:1px solid #92734c;border-radius:13px;background:#241e1a;text-align:center;margin:12px 0"><small>आपकी गुप्त भूमिका</small><h2 id="gRoleName" style="margin:4px;font:700 27px Rajdhani"></h2><p id="gRoleHint" style="margin:0;color:#c3b8a5;font-size:12px"></p></div>
   <div id="gActions" style="display:none;padding:15px;background:#111827;border:1px solid #303a50;border-radius:13px;margin:12px 0">
    <h3 id="gActionHeading" style="font:600 20px Rajdhani;margin:0 0 10px">अपनी चाल चुनें</h3>
    <label style="font-size:12px;color:#aeb4c2">खिलाड़ी चुनें</label><select id="gTarget" style="width:100%;padding:12px;margin:6px 0 10px;border-radius:9px;background:#080d18;color:white;border:1px solid #46516a;font:15px Hind"></select>
    <div id="gButtons" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px"></div>
    <p id="gActionResult" style="color:#d9bd78;font-size:13px;min-height:20px"></p>
   </div>
   <div style="padding:14px;background:#111521;border:1px solid #293044;border-radius:13px"><h3 style="font:600 19px Rajdhani;margin:0 0 10px">गाँव के खिलाड़ी <span id="gCount"></span></h3><div id="gRoster" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px"></div></div>
   <p id="gError" style="color:#f08b91;font-size:13px"></p><button id="gLeave" class="secondary" style="margin-top:12px">कमरा छोड़ें</button>
  </div>`;
  document.body.appendChild(box);
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const show=()=>box.style.display="block", err=s=>$("gError").textContent=s||"";
  async function guest(name){const {data:{session}}=await db.auth.getSession();if(session)return session.user;const {data,error}=await db.auth.signInAnonymously({options:{data:{display_name:name}}});if(error)throw new Error(error.message+" — Supabase Auth में Anonymous Sign-Ins चालू करें।");return data.user;}
  function stop(){if(timer)clearInterval(timer);timer=null;if(channel)db.removeChannel(channel);channel=null;roomId=null;state=null;}
  function roleHint(role){return ({werewolf:"रात में किसी गाँववासी को निशाना बनाएँ। दिन में अपनी पहचान छुपाएँ।",seer:"हर रात एक खिलाड़ी की टीम जाँचें।",witch:"रात में हमले से किसी को बचाएँ या एक खिलाड़ी को ज़हर दें। दोनों शक्तियाँ एक-एक बार।",guardian:"हर रात एक खिलाड़ी की रक्षा करें।",villager:"चर्चा करें और दिन में भेड़िये पर वोट दें।",hunter:"दिन में चर्चा और वोटिंग में हिस्सा लें।"})[role]||"";}
  function addButton(label,action,needsTarget=true){const b=document.createElement("button");b.className="primary";b.textContent=label;b.style.cssText="padding:11px 6px;font:600 14px Hind";b.onclick=()=>act(action,needsTarget?$("gTarget").value:null);$("gButtons").appendChild(b);}
  function render(s){
    state=s; $("gStart").style.display=s.status==="waiting"&&s.is_host?"block":"none"; $("gStart").disabled=s.roster.length<5; $("gStart").textContent="खेल शुरू करें ("+s.roster.length+"/"+s.max_players+")"; $("gRole").style.display=s.role?"block":"none"; $("gPhaseTitle").textContent=s.status==="finished"?"खेल समाप्त":s.phase==="night"?"🌙 रात का समय":s.phase==="day"?"☀️ दिन और वोटिंग":"लॉबी";
    $("gPhaseDesc").textContent=s.status==="finished"?(s.winner==="village"?"गाँव की टीम जीत गई!":"भेड़ियों की टीम जीत गई!"):(s.status==="waiting"?"कमरे में खिलाड़ी जुड़ रहे हैं। कम से कम 5 खिलाड़ी होने पर होस्ट खेल शुरू कर सकता है।":"राउंड "+s.round+" · "+(s.phase==="night"?"रात में अपनी भूमिका की शक्ति इस्तेमाल करें।":"सभी जीवित खिलाड़ी वोट दें।"));
    $("gRoleName").textContent=names[s.role]||s.role; $("gRoleHint").textContent=roleHint(s.role);
    $("gCount").textContent="("+s.roster.filter(x=>x.alive).length+" जीवित)";
    $("gRoster").innerHTML=s.roster.map(p=>'<div style="padding:9px;border-radius:9px;background:#0a101b;border:1px solid #293044;font-size:13px;opacity:'+(p.alive?1:.48)+'">'+p.seat+". "+esc(p.name)+(p.alive?"":" · बाहर")+'</div>').join("");
    const alive=s.roster.filter(p=>p.alive), others=alive.filter(p=>p.id!==s.selfId);
    $("gTarget").innerHTML=others.map(p=>'<option value="'+p.id+'">'+esc(p.name)+'</option>').join("");
    $("gActions").style.display=s.status==="in_progress"&&s.alive?"block":"none";
    $("gButtons").innerHTML=""; $("gActionResult").textContent=lastPrivateResult;
    if(s.status==="finished") $("gActions").style.display="none";
    else if(!s.alive){$("gActions").style.display="none";$("gPhaseDesc").textContent+=" आप खेल से बाहर हो चुके हैं; अब दर्शक बने रहें।";}
    else if(s.acted){$("gActionHeading").textContent="आपकी चाल दर्ज हो गई";$("gButtons").innerHTML="";$("gActionResult").textContent="बाकी खिलाड़ियों की चाल का इंतज़ार है…";}
    else if(s.phase==="night"){
      $("gActionHeading").textContent="रात की शक्ति";
      if(s.role==="werewolf")addButton("हमला करें 🐺","kill");
      if(s.role==="seer")addButton("जाँच करें 🔮","inspect");
      if(s.role==="guardian")addButton("रक्षा करें 🛡️","protect");
      if(s.role==="witch"){addButton("बचाएँ ✨","heal");addButton("ज़हर दें ☠️","poison");}
      if(s.role==="villager"||s.role==="hunter")addButton("रात में प्रतीक्षा करें","pass",false);
      if(s.role==="werewolf"||s.role==="seer"||s.role==="guardian")addButton("इस रात कुछ न करें","pass",false);
    } else {
      $("gActionHeading").textContent="गाँव की वोटिंग";
      addButton("इस खिलाड़ी को बाहर करने का वोट दें","vote");
      addButton("वोट छोड़ें","pass",false);
    }
  }
  async function refresh(){
    if(!roomId||busy)return;
    const {data,error:e}=await db.rpc("get_game_state",{p_room_id:roomId});
    if(e){err(e.message);return;} const {data:{user}}=await db.auth.getUser(); data.selfId=user.id;
    render(data);
  }
  async function act(action,target){
    if(busy)return;busy=true;err("");$("gActionResult").textContent="चाल भेजी जा रही है…";
    try{const {data,error:e}=await db.rpc("submit_game_action",{p_room_id:roomId,p_action:action,p_target:target||null});if(e)throw e;
      const pr=data?.private_result;if(pr?.team)$("gActionResult").textContent=pr.target+" की टीम: "+(pr.team==="wolf"?"भेड़िया":"गाँव");
      else $("gActionResult").textContent="आपकी चाल दर्ज हो गई।";
      await refresh();
    }catch(e){$("gActionResult").textContent=e.message||String(e);}finally{busy=false;}
  }
  async function open(id,code){
    roomId=id;roomCode=code||null;lastPrivateResult="";show();err("");$("gCode").style.display=code?"block":"none";$("gCodeValue").textContent=code||"";
    await refresh();if(timer)clearInterval(timer);timer=setInterval(refresh,1800);
    if(channel)await db.removeChannel(channel);
    channel=db.channel("room:"+id,{config:{private:true}}).on("broadcast",{event:"UPDATE"},refresh).subscribe();
  }
  async function askName(){const old=localStorage.getItem("werewolf_display_name")||"";const n=prompt("खेल में आपका नाम लिखें:",old);if(n===null)return null;const clean=n.trim().slice(0,24);if(!clean)throw Error("कृपया नाम लिखें।");localStorage.setItem("werewolf_display_name",clean);return clean;}
  async function create(mode,providedName){try{const n=providedName||await askName();if(!n)return;show();err("Supabase से कनेक्ट हो रहे हैं…");await guest(n);const {data,error:e}=await db.rpc("create_game_room",{p_display_name:n,p_max_players:Number(window.werewolfPlayers||8),p_mode:mode});if(e)throw e;await open(data[0].room_id,data[0].room_code);}catch(e){err(e.message||String(e));}}
  async function join(){try{const n=await askName();if(!n)return;const c=prompt("6 अक्षर का रूम कोड लिखें:");if(!c)return;show();await guest(n);const {data,error:e}=await db.rpc("join_game_room",{p_room_code:c.trim(),p_display_name:n});if(e)throw e;await open(data[0].room_id,null);}catch(e){err(e.message||String(e));}}
  async function quick(){try{const n=await askName();if(!n)return;show();await guest(n);const {data,error:e}=await db.rpc("quick_match_game",{p_display_name:n,p_max_players:Number(window.werewolfPlayers||8)});if(e)throw e;await open(data[0].room_id,data[0].room_code);}catch(e){err(e.message||String(e));}}
  $("gStart").onclick=async()=>{try{$("gStart").disabled=true;const {error:e}=await db.rpc("start_game_room",{p_room_id:roomId});if(e)throw e;await refresh();if(channel)channel.send({type:"broadcast",event:"room_changed",payload:{}});}catch(e){err(e.message||String(e));$("gStart").disabled=false;}};
  $("gClose").onclick=()=>box.style.display="none";$("gLeave").onclick=()=>{stop();box.style.display="none";};
  window.werewolfCreateRoom=(players,name)=>{window.werewolfPlayers=Number(players)||8;return create("private",name);};\n  $("create").onclick=()=>create("private");$("join").onclick=join;$("quick").onclick=quick;
  const observer=new MutationObserver(()=>{const b=document.querySelector(".count button.active");if(b)window.werewolfPlayers=Number(b.textContent);});
  observer.observe($("counts"),{subtree:true,attributes:true,attributeFilter:["class"]});
  window.werewolfPlayers=8;const active=document.querySelector(".count button.active");if(active)window.werewolfPlayers=Number(active.textContent);
})();