'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync('assets/vk-auth.js','utf8');
const PROFILE='bok_vkid_profile_54907336_v1',SESSION='bok_vkid_persistent_session_54907336_v2';
function boot(stored){
 const entries=new Map(stored||[]);
 const localStorage={getItem:k=>entries.get(k)||null,setItem:(k,v)=>entries.set(k,v),removeItem:k=>entries.delete(k)};
 const sessionStorage={removeItem(){}};
 let refreshCalls=0,resolveRefresh;
 const sdk={OneTap:function(){},Config:{init:()=>{}},
  ConfigResponseMode:{Callback:'callback'},ConfigSource:{LOWCODE:'lowcode'},
  Auth:{refreshToken(){refreshCalls++;return new Promise(resolve=>{resolveRefresh=resolve})},logout:()=>Promise.resolve()}};
 const window={VKIDSDK:sdk};
 new Function('window','localStorage','sessionStorage','document',source)(
  window,localStorage,sessionStorage,{});
 return{window,entries,sdk,refresh:result=>resolveRefresh(result),calls:()=>refreshCalls};
}
(async()=>{
 // A profile may be evicted separately from the token (iOS browser storage).
 const stale=boot([[SESSION,JSON.stringify({userId:'1234',accessToken:'expired',
  refreshToken:'r',deviceId:'d',expiresAt:Date.now()-40000})]]);
 assert.equal(stale.window.BokVK.profile().id,'1234','restore numeric identity from verified session');
 const a=stale.window.BokVK.ensureToken(),b=stale.window.BokVK.ensureToken();
 await Promise.resolve();
 assert.equal(stale.calls(),1,'Concurrent refresh must be single flight');
 stale.refresh({access_token:'renewed',refresh_token:'new-refresh',expires_in:3600});
 assert.equal(await a,'renewed');
 assert.equal(await b,'renewed');
 assert.equal(await stale.window.BokVK.ensureToken(),'renewed');
 assert.equal(stale.calls(),1,'valid token avoids more SDK calls');
 assert.equal(stale.entries.get(SESSION).includes('new-refresh'),true);
 const newProfile=boot([[PROFILE,JSON.stringify({id:'55',name:'A',url:'https://vk.com/id55'})],
 [SESSION,JSON.stringify({userId:'55',accessToken:'token',refreshToken:'r',deviceId:'d',expiresAt:Date.now()+3600e3})]]);
 assert.equal(await newProfile.window.BokVK.ensureToken(),'token','valid session bypasses SDK loading');
 newProfile.window.BokVK.logout();
 assert.equal(newProfile.window.BokVK.token(),'','logout blocks all token reuse');
 assert.equal(newProfile.entries.has(SESSION),false);
 const wrong=boot([[PROFILE,JSON.stringify({id:'66',url:'https://vk.com/id66'})],
 [SESSION,JSON.stringify({userId:'55',accessToken:'wrong',expiresAt:Date.now()+3600e3})]]);
 assert.equal(await wrong.window.BokVK.ensureToken(),'','a mismatched identity must not grant access');

 // A mobile callback may use camelCase deviceId and carry a PKCE verifier.
 let successHandler=null,exchangeArgs=null,savedProfile=null;
 const mobileStorage=new Map();
 const mobileLocal={
  getItem:k=>mobileStorage.get(k)||null,setItem:(k,v)=>mobileStorage.set(k,v),
  removeItem:k=>mobileStorage.delete(k)};
 class OneTap{
  render(){return this;}
  on(event,handler){if(event==='LOGIN_SUCCESS')successHandler=handler;return this;}
 }
 const mobileWin={VKIDSDK:{OneTap,WidgetEvents:{ERROR:'ERROR'},
  OneTapInternalEvents:{LOGIN_SUCCESS:'LOGIN_SUCCESS'},
  Config:{init(){}},ConfigResponseMode:{Callback:'callback'},ConfigSource:{LOWCODE:'lowcode'},
  Auth:{exchangeCode:async(...a)=>{exchangeArgs=a;return{access_token:'mobile-token',refresh_token:'r',expires_in:3600}},
   userInfo:async()=>({user:{user_id:'98765',first_name:'Елена',last_name:'П.',avatar:''}})}}};
 new Function('window','localStorage','sessionStorage','document',source)(
  mobileWin,mobileLocal,{removeItem(){}},{});
 await mobileWin.BokVK.mount({isConnected:true,replaceChildren(){}},p=>{savedProfile=p},e=>{throw e});
 assert.equal(typeof successHandler,'function');
 await successHandler({code:'oauth-code',deviceId:'mobile-device',codeVerifier:'pkce-secret'});
 assert.deepEqual(exchangeArgs,['oauth-code','mobile-device','pkce-secret']);
 assert.equal(savedProfile.id,'98765');
 assert.equal(mobileWin.BokVK.token(),'mobile-token');
 assert.equal(JSON.parse(mobileStorage.get(SESSION)).deviceId,'mobile-device');
 console.log('VK ID: single-flight refresh, iOS storage restore, logout and identity isolation PASS');
})().catch(err=>{console.error(err);process.exitCode=1});
