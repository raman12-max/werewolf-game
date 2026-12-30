(() => {
  const SUPABASE_URL = "https://ditihvjkzatqmqbykicw.supabase.co";
  const SUPABASE_KEY = "sb_publishable_I_gBzRbR3NhtOIH98_XbBg_BSgjb7gT";
  const { createClient } = window.supabase || {};
  if (!createClient) { console.error("Supabase SDK not loaded"); return; }
  const db = createClient(SUPABASE_URL, SUPABASE_KEY);
  const $ = (id) => document.getElementById(id);
  let currentRoom = null, currentRoomCode = null, currentChannel = null, refreshTimer = null;
  const overlay = document.createElement("div");
  overlay.id = "liveGame";
  overlay.style.cssText = "display:none;position:fixed;inset:0;z-index:20;background:#080b12f5;overflow:auto;padding:22px 14px;color:#f4f0e9;font-family:Hind,sans-serif";
  overlay.innerHTML = `
    <div style="max-width:560px;margin:4vh auto;background:#151b29;border:1px solid #3b4357;border-radius:18px;padding:22px;box-shadow:0 25px 90px #000b">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px">
        <div><div style="font:600 11px Rajdhani;letter-spacing:2px;color:#e9bd72">THE HIDDEN VILLAGE</div><h2 id="liveTitle" style="font:700 27px Rajdhani;margin:3px 0">कमरा</h2></div>
        <button id="liveClose" class="secondary" style="width:auto;padding:7px 12px">बंद करें</button>
      </div>
      <p id="liveStatus" style="color:#adb4c4;font-size:13px">सर्वर से जुड़ रहे हैं…</p>
      <div id="liveCode" style="display:none;margin:14px 0;padding:13px;border:1px dashed #8f7049;border-radius:10px;text-align:center">
        <small style="color:#b6a17f">दोस्तों को यह कोड दें</small><div id="codeValue" style="font:700 30px Rajdhani;letter-spacing:5px;color:#f2cc8c"></div>
      </div>
      <div style="border-top:1px solid #ffffff18;margin:17px 0"></div>
      <h3 style="font:600 18px Rajdhani">खिलाड़ी <span id="liveCount"></span></h3>
      <div id="liveRoster" style="display:grid;gap:8px;margin:12px 0"></div>
      <div id="myRole" style="display:none;padding:15px;border:1px solid #a27a48;border-radius:12px;background:#241e1a;text-align:center;margin:14px 0"></div>
      <button id="liveStart" class="primary" style="display:none;margin-top:12px">खेल शुरू करें</button>
      <button id="liveLeave" class="secondary" style="margin-top:9px">कमरा छोड़ें</button>
      <p id="liveError" style="color:#f08b91;font-size:13px;min-height:20px;margin:10px 0 0"></p>
    </div>`;
  document.body.appendChild(overlay);
  const setStatus = (s) => $("liveStatus").textContent = s;
  const error = (s) => $("liveError").textContent = s || "";
  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  async function ensureGuest(name) {
    const { data: { session } } = await db.auth.getSession();
    if (session) return session.user;
    const { data, error: e } = await db.auth.signInAnonymously({ options: { data: { display_name: name } } });
    if (e) throw new Error(e.message + " — Supabase Dashboard में Auth → Sign In / Providers → Anonymous Sign-Ins चालू करें।");
    return data.user;
  }
  function showLive() { overlay.style.display = "block"; }
  function roleHindi(role) { return ({werewolf:"भेड़िया 🐺",villager:"गाँववासी 🧑‍🌾",seer:"द्रष्टा 🔮",witch:"चुड़ैल ⚗️",guardian:"रक्षक 🛡️",hunter:"शिकारी 🏹"})[role] || role; }
  async function refreshRoom() {
    if (!currentRoom) return;
    const [{ data: room, error: re }, { data: roster, error: pe }, { data: me, error: meErr }] = await Promise.all([
      db.from("game_rooms").select("id,status,phase,round_number,max_players,host_id,mode").eq("id",currentRoom).single(),
      db.from("room_roster").select("id,display_name,seat_number,is_alive").eq("room_id",currentRoom).order("seat_number"),
      db.rpc("get_my_role",{p_room_id:currentRoom})
    ]);
    if (re || pe) { error((re || pe).message); return; }
    $("liveTitle").textContent = room.mode === "public" ? "पब्लिक मैच" : "निजी गेम रूम";
    $("liveCount").textContent = "(" + roster.length + "/" + room.max_players + ")";
    const { data: authData } = await db.auth.getUser();
    $("liveRoster").innerHTML = roster.map(p => `<div style="display:flex;justify-content:space-between;padding:10px 12px;border-radius:9px;background:#0d121e;border:1px solid #283146"><span>${p.seat_number}. ${escapeHtml(p.display_name)} ${p.is_alive ? "" : "— बाहर"}</span><small style="color:#9ca8bb"></small></div>`).join("");
    const isHost = authData.user && authData.user.id === room.host_id;
    $("liveStart").style.display = isHost && room.status === "waiting" ? "block" : "none";
    $("liveStart").disabled = roster.length < 5;
    if (room.status === "waiting") setStatus("कमरा तैयार है। होस्ट के खेल शुरू करने की प्रतीक्षा करें।");
    else setStatus("राउंड " + room.round_number + " · " + (room.phase === "night" ? "रात" : room.phase));
    if (me && me[0] && me[0].role) {
      $("myRole").style.display = "block";
      $("myRole").innerHTML = '<small style="color:#d0b98f">आपकी गुप्त भूमिका</small><div style="font:700 25px Rajdhani;margin-top:5px">' + roleHindi(me[0].role) + '</div><small style="color:#aeb4c2">अपनी भूमिका किसी और को न दिखाएँ।</small>';
    }
  }
  async function openRoom(roomId, roomCode) {
    currentRoom = roomId; currentRoomCode = roomCode || null;
    $("liveCode").style.display = roomCode ? "block" : "none";
    $("codeValue").textContent = roomCode || "";
    $("liveTitle").textContent = "गेम रूम";
    $("myRole").style.display = "none";
    showLive(); error(""); await refreshRoom();
    if (refreshTimer) clearInterval(refreshTimer);
    refreshTimer = setInterval(refreshRoom, 2500);
    if (currentChannel) await db.removeChannel(currentChannel);
    currentChannel = db.channel("room:" + roomId, { config: { private: true } })
      .on("broadcast", { event: "room_changed" }, () => refreshRoom()).subscribe();
  }
  async function getName() {
    const saved = localStorage.getItem("werewolf_display_name") || "";
    const name = prompt("खेल में आपका नाम लिखें:", saved);
    if (name === null) return null;
    const clean = name.trim().slice(0,24);
    if (!clean) throw new Error("कृपया अपना नाम लिखें।");
    localStorage.setItem("werewolf_display_name", clean);
    return clean;
  }
  async function createRoom(mode) {
    try {
      const name = await getName(); if (!name) return;
      setStatus("Supabase से जुड़ रहे हैं…"); showLive();
      await ensureGuest(name);
      const { data, error: e } = await db.rpc("create_game_room", {p_display_name:name,p_max_players:Number(window.werewolfPlayers || 8),p_mode:mode});
      if (e) throw e;
      await openRoom(data[0].room_id,data[0].room_code);
    } catch(e) { showLive(); error(e.message || String(e)); }
  }
  async function joinRoom() {
    try {
      const name = await getName(); if (!name) return;
      const code = prompt("दोस्त का 6 अक्षर वाला रूम कोड लिखें:");
      if (!code) return;
      showLive(); error(""); setStatus("कमरे से जुड़ रहे हैं…");
      await ensureGuest(name);
      const { data, error: e } = await db.rpc("join_game_room", {p_room_code:code.trim(),p_display_name:name});
      if (e) throw e;
      await openRoom(data[0].room_id,null);
    } catch(e) { showLive(); error(e.message || String(e)); }
  }
  async function quickMatch() {
    try {
      const name = await getName(); if (!name) return;
      showLive(); error(""); setStatus("पब्लिक मैच खोज रहे हैं…");
      await ensureGuest(name);
      const { data, error: e } = await db.rpc("quick_match_game", {p_display_name:name,p_max_players:Number(window.werewolfPlayers || 8)});
      if (e) throw e;
      await openRoom(data[0].room_id,data[0].room_code);
    } catch(e) { showLive(); error(e.message || String(e)); }
  }
  $("liveStart").onclick = async () => {
    error("");
    const { error: e } = await db.rpc("start_game_room",{p_room_id:currentRoom});
    if (e) error(e.message); else { await refreshRoom(); if (currentChannel) currentChannel.send({type:"broadcast",event:"room_changed",payload:{}}); }
  };
  $("liveLeave").onclick = async () => {
    if (refreshTimer) clearInterval(refreshTimer);
    if (currentChannel) await db.removeChannel(currentChannel);
    currentRoom=null; currentChannel=null; overlay.style.display="none";
  };
  $("liveClose").onclick = () => overlay.style.display="none";
  const oldShow = window.show;
  $("create").onclick = () => createRoom("private");
  $("join").onclick = joinRoom;
  $("quick").onclick = quickMatch;
  const countObserver = new MutationObserver(() => {
    const active = document.querySelector(".count button.active");
    if (active) window.werewolfPlayers = Number(active.textContent);
  });
  countObserver.observe($("counts"),{subtree:true,attributes:true,attributeFilter:["class"]});
  window.werewolfPlayers = 8;
  const active = document.querySelector(".count button.active");
  if (active) window.werewolfPlayers = Number(active.textContent);
})();