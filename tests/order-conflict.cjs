const assert=require('node:assert/strict');
const src=require('node:fs').readFileSync('assets/common.js','utf8');
const make=Function('api',src.slice(src.indexOf('  function chooseDelivery'),src.indexOf('  // The cabinet endpoint'))+';return saveOrder');
const base={id:'a',rev:1,key:'a',phone:'111',recipient:'A',address:'B',pvz:'WB',status:'open'};
async function run(remote,local={},own=false,choice='',shown=base,again=false){
 const calls=[],stale={ok:false,error:{code:'STALE'}};
 const save=make({post:async(name,body)=>{
  calls.push([name,{...body}]);
  if(calls.length===1)return stale;
  if(calls.length===2)return {ok:true,[own?'orders':'items']:[{...base,rev:2,...remote}]};
  return again?stale:{ok:true,rev:3};
 }});
 const data={...shown,...local};
 const result=await save(base,shown,data,own,()=>true,async()=>{assert.ok(choice);return choice});
 assert.ok(calls.length<=3);
 if(result.ok)assert.equal(calls[2][1].rev,2);
 else if(!again)assert.equal(calls.length,2);
 return result.ok?data:null;
}
(async()=>{
 const a=await run({phone:'222'},{notes:'new'});
 assert.equal(a.phone,'222');assert.equal(a.notes,'new');
 assert.equal((await run({status:'work'},{address:'D'},true)).address,'D');
 assert.equal((await run({phone:'222'},{phone:'333'},true,'remote')).phone,'222');
 assert.equal((await run({phone:'222'},{phone:'333'},false,'local')).phone,'333');
 assert.equal(await run({phone:'222'},{phone:'333'},false,'cancel'),null);
 assert.equal((await run({phone:'222'},{},false,'',{...base,phone:'auto'})).phone,'222');
 for(const r of [{key:'b'},{notes:'x'},{refunded:1},{id:'b'},{rev:1}])assert.equal(await run(r),null);
 assert.equal(await run({status:'Отправлен'},{},true),null);
 assert.equal(await run({phone:'222'},{},false,'',base,true),null);
 console.log('Order concurrency tests passed');
})()
