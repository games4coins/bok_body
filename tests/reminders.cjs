const assert=require('node:assert/strict');
const src=require('node:fs').readFileSync('assets/admin.js','utf8');
const format=new Function(src.slice(src.indexOf('  function reminderText'),src.indexOf('  async function showReminders'))+'return reminderText;')();
const result=format([{vkId:123,name:'Анна'},{vkId:'123',name:'Аня'},{vkId:'456',name:'Алла] [id9|x]\n'},{vkId:'bad',name:'Test'}],253);
assert.equal(result.list,'[id123|Анна], [id456|Алла id9 x]');
assert.equal(result.missing.length,1);
assert(result.post.includes('№253')&&result.post.includes(result.list));
assert.equal(format([],253).post,'');
const filter=new Function(src.slice(src.indexOf('  function reminderRows'),src.indexOf('  function reminderText'))+'return reminderRows;')();
const rows=[{numbers:[2,3],claimed:[3],vkId:1},{numbers:[7],claimed:[7],vkId:2}];
assert.deepEqual(filter(rows,'pending').map(r=>r.numbers),[[2]]);
assert.deepEqual(filter(rows,'claimed').map(r=>r.numbers),[[3],[7]]);
assert.deepEqual(filter(rows,'all'),rows);
assert(format(rows,253,'claimed').post.includes('скриншот'));
(async()=>{
  let body,copied;
  const h=(tag,attrs,...kids)=>({tag,...attrs,kids:kids.flat(Infinity)}),fill=(el,...kids)=>el.kids=kids.flat(Infinity);
  const show=new Function('h','fill','openModal','api','copyText','toast','const A={pw:true},modal={};'+src.slice(src.indexOf('  function reminderRows'),src.indexOf('  function queueView'))+'return showReminders;')(
    h,fill,arr=>body=arr[1],{post:async()=>({ok:true,event:253,rows})},async text=>{copied=text;return true},()=>{});
  await show();
  const [select,out]=body.kids;
  for(const [mode,count] of [['pending',1],['claimed',2],['all',2]]){
    select.value=mode;select.onchange();
    const [,preview,buttons]=out.kids;
    const post=preview.value;
    await buttons.kids[0].onclick();
    assert.equal(copied,preview.value);
    assert.equal(copied.split('[id').length-1,count);
    await buttons.kids[1].onclick();
    assert.equal(copied,post);
  }
})().catch(err=>{console.error(err);process.exitCode=1});
