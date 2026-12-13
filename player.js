'use strict';
let gameURL;
addEventListener('message',e=>{
 if(e.source!==parent||e.origin!==location.origin||gameURL||e.data?.type!=='nesral-launch'||!(e.data.build instanceof Blob)||e.data.build.size>12000000)return;
 gameURL=URL.createObjectURL(new Blob([e.data.build],{type:'text/html;charset=utf-8'}));
 document.querySelector('iframe').src=gameURL;
});
addEventListener('pagehide',()=>{if(gameURL)URL.revokeObjectURL(gameURL);},{once:true});
