'use strict';
(() => {
  const home='https://sours1k.github.io/nesral-portal/';
  const cards=[...document.querySelectorAll('[data-lot]')];
  function choose(card,write){
    for(const x of cards)x.setAttribute('aria-pressed',String(x===card));
    document.getElementById('board-title').textContent=card.querySelector('strong').textContent;
    if(write){const u=new URL(location.href);u.hash='lot-'+card.dataset.lot;history.replaceState(null,'',u);}
  }
  for(const card of cards)card.addEventListener('click',()=>choose(card,true));
  const selected=location.hash.match(/^#lot-(wet|late|dry)$/)?.[1];
  if(selected)choose(cards.find(x=>x.dataset.lot===selected),false);
  const el=id=>document.getElementById(id);
  const notice=el('notice'),login=el('sign-in'),editor=el('signed-in'),input=el('nick');
  const ownerTools=el('owner-tools'),inviteCode=el('invite-code'),accessCode=el('access-code'),play=el('play-now');
  const game=el('game-window'),frame=game.querySelector('iframe');
  const show=s=>{notice.textContent=s;};
  const providers=[...login.querySelectorAll('[data-provider]')];
  function config(v){
    return v && /^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(v.url)
      && /^sb_publishable_[A-Za-z0-9_-]{20,}$/.test(v.publishableKey);
  }
  function sdk(){
    return new Promise((resolve,reject)=>{
      const s=document.createElement('script');
      s.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js';
      s.integrity='sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV';
      s.crossOrigin='anonymous';s.referrerPolicy='no-referrer';
      s.onload=()=>window.supabase?.createClient?resolve(window.supabase):reject(Error('SDK'));
      s.onerror=reject;document.head.append(s);
    });
  }
  const clean=(u)=>{
    for(const k of ['code','error','error_code','error_description'])u.searchParams.delete(k);
    if(u.hash.includes('error=')||u.hash.includes('access_token='))u.hash='';
    if(u.href!==location.href)history.replaceState(null,'',u);
  };
  async function main(){
    const settings=window.NESRAL_AUTH_CONFIG;
    if(!config(settings)){show('Онлайн-вход ещё не подключён.');return;}
    try{sessionStorage.setItem('nesral-storage-check','1');sessionStorage.removeItem('nesral-storage-check');}
    catch{show('Для входа разреши хранение данных сайта в этой вкладке.');return;}
    const lib=await sdk();
    const client=lib.createClient(settings.url,settings.publishableKey,{
      auth:{flowType:'pkce',persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storage:sessionStorage,storageKey:'nesral.auth.v1'},
    });
    let myId=null,profileExists=false,loading=false,role=null;
    const url=new URL(location.href),callback=url.searchParams.has('code');
    const interrupted=url.searchParams.has('error')||url.hash.includes('error=');
    async function invites(){
      const list=el('invite-list');
      list.replaceChildren();
      const {data,error}=await client.rpc('nesral_list_invites');
      if(error){show('Список приглашений не загрузился.');return;}
      for(const row of data??[]){
        const li=document.createElement('li'),b=document.createElement('button');
        li.append('До '+new Date(row.expires_at).toLocaleString('ru-RU')+' ');
        b.textContent='Отозвать';
        b.addEventListener('click',async ()=>{
          b.disabled=true;
          try{const r=await client.rpc('nesral_revoke_invite',{p_id:row.id});show(r.data?'Приглашение отозвано.':'Приглашение уже недоступно.');await invites();}
          catch{show('Не получилось отозвать приглашение.');b.disabled=false;}
        });
        li.append(b);list.append(li);
      }
    }
    function ui(){
      login.hidden=!!myId;editor.hidden=!myId;el('claim').hidden=!myId||!!role;
      el('member-profile').hidden=!role;ownerTools.hidden=role!=='owner';play.hidden=!role;
      el('play-state').textContent=role?'Последняя версия загружается при каждом запуске.':'Веб-версия доступна участникам по приглашению.';
    }
    async function refresh(){
      if(loading)return;loading=true;
      try{
        const {data:session,error:sessionError}=await client.auth.getSession();
        clean(new URL(location.href));
        if(!session?.session||sessionError){
          myId=null;role=null;profileExists=false;ui();
          show(callback||interrupted?'Вход не завершён. Попробуй ещё раз.':'');return;
        }
        const {data,error}=await client.auth.getUser();
        if(error||!data?.user?.id){show('Не получилось проверить сессию. Обнови страницу.');return;}
        myId=data.user.id;role=null;
        const member=await client.from('nesral_members').select('role').eq('user_id',myId).maybeSingle();
        if(member.error){show('Не удалось проверить доступ к игре.');return;}
        if(['owner','player'].includes(member.data?.role))role=member.data.role;
        ui();
        if(!role){show('Вход подтверждён. Для игры нужен действующий код.');return;}
        const p=await client.from('player_profiles').select('nickname').eq('user_id',myId).maybeSingle();
        profileExists=!!p.data;input.value=p.data?.nickname||'';
        show(p.error?'Профиль пока не загрузился.':(profileExists?'Ты вошёл.':'Выбери ник для игрового профиля.'));
        if(role==='owner')await invites();
      }finally{loading=false;}
    }
    for(const btn of providers)btn.addEventListener('click',async ()=>{
      const provider=btn.dataset.provider;if(!['twitch','google'].includes(provider))return;
      providers.forEach(x=>x.disabled=true);
      try{
        const {error}=await client.auth.signInWithOAuth({provider,options:{redirectTo:home}});
        if(error)throw error;
      }catch{show('Сервис не открылся. Попробуй ещё раз.');providers.forEach(x=>x.disabled=false);}
    });
    el('redeem').addEventListener('click',async e=>{
      const code=accessCode.value.trim().toLowerCase();
      if(!myId||! /^[0-9a-f]{64}$/.test(code)){show('Проверь код: в нём 64 символа.');return;}
      const b=e.currentTarget;b.disabled=true;
      try{
        const found=await client.rpc('nesral_accept_invite',{p_code:code});
        if(found.error)throw found.error;
        const claimed=found.data?found:await client.rpc('nesral_claim_owner',{p_code:code});
        if(claimed.error)throw claimed.error;
        if(!claimed.data){show('Код неверный, использован или истёк.');return;}
        accessCode.value='';await refresh();
      }catch{show('Не получилось проверить код. Попробуй позже.');}finally{b.disabled=false;}
    });
    el('invite-new').addEventListener('click',async e=>{
      if(role!=='owner')return;
      const b=e.currentTarget;b.disabled=true;inviteCode.hidden=true;inviteCode.value='';
      try{
        const r=await client.rpc('nesral_make_invite');
        const code=r.data?.[0]?.code;
        if(r.error||! /^[0-9a-f]{64}$/.test(code??''))throw Error('invite');
        inviteCode.value=code;inviteCode.hidden=false;inviteCode.select();
        show('Скопируй код и передай одному игроку.');
        await invites();
      }catch{show('Приглашение не создано. Проверь число активных кодов.');}finally{b.disabled=false;}
    });
    el('nickname').addEventListener('submit',async e=>{
      e.preventDefault();if(!myId||!role||loading)return;
      const nickname=input.value.trim().normalize('NFC');
      if(!/^[A-Za-zА-Яа-яЁё0-9_-][A-Za-zА-Яа-яЁё0-9_ -]{1,23}$/.test(nickname)){
        show('Ник: 2–24 символа. Буквы, цифры, пробел, дефис или подчёркивание.');return;
      }
      const b=e.currentTarget.querySelector('button');b.disabled=true;
      try{
        const q=client.from('player_profiles');
        const {error}=await(profileExists?q.update({nickname}).eq('user_id',myId):q.insert({user_id:myId,nickname}));
        if(error){show(error.code==='23505'?'Такой ник уже занят.':'Ник не сохранился. Попробуй ещё раз.');return;}
        profileExists=true;input.value=nickname;show('Игровой ник сохранён.');
      }catch{show('Связь прервалась. Попробуй ещё раз.');}finally{b.disabled=false;}
    });
    game.addEventListener('close',()=>{frame.removeAttribute('src');});
    el('leave-game').addEventListener('click',()=>game.close());
    play.addEventListener('click',async ()=>{
      if(!role||game.open)return;
      play.disabled=true;const note=el('play-state');
      try{
        note.textContent='Проверяем доступ и загружаем версию…';
        const files=client.storage.from('nesral-builds');
        const latest=await files.download('latest.json');
        if(latest.error||!latest.data||latest.data.size>4000)throw Error('manifest');
        const {version}=JSON.parse(await latest.data.text());
        if(typeof version!=='string'||! /^\d+\.\d+\.\d+(?:-[a-z0-9-]{1,28})?$/.test(version))throw Error('version');
        const build=await files.download('releases/'+version+'/index.html');
        if(build.error||!build.data||build.data.size>12000000)throw Error('build');
        frame.addEventListener('load',()=>{
          if(game.open)frame.contentWindow?.postMessage({type:'nesral-launch',build:build.data},location.origin);
        },{once:true});
        game.showModal();frame.src='player.html';
        note.textContent='Открыта версия '+version+'.';
      }catch{note.textContent='Сборка ещё недоступна или срок входа истёк.';}finally{play.disabled=false;}
    });
    el('sign-out').addEventListener('click',async ()=>{
      try{
        const {error}=await client.auth.signOut({scope:'local'});if(error)throw error;
        if(game.open)game.close();
        myId=null;role=null;profileExists=false;input.value='';accessCode.value='';inviteCode.value='';inviteCode.hidden=true;
        ui();show('Ты вышел.');
      }catch{show('Не удалось завершить выход. Попробуй ещё раз.');}
    });
    await refresh();
  }
  main().catch(()=>show('Вход временно недоступен. Попробуй позже.'));
})();
