import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../workers/contact/index.mjs';
const input = {name:'Test Person',email:'test@example.org',category:'General Inquiry',message:'Controlled test',token:'valid',website:''};
const env = () => ({CONTACT_STATE:'open',ALLOWED_ORIGIN:'https://buildingyourownwealth.com',EXPECTED_HOSTNAME:'buildingyourownwealth.com',TURNSTILE_SECRET:'test-secret',CONTACT_DESTINATION:'recipient@example.org',RATE_LIMITER:{limit:async()=>({success:true})},EMAIL:{send:async()=>{}}});
const req = (data=input,headers={}) => new Request('https://buildingyourownwealth.com/api/contact',{method:'POST',headers:{origin:'https://buildingyourownwealth.com','content-type':'application/json','CF-Connecting-IP':'192.0.2.1',...headers},body:JSON.stringify(data)});
test('rejects invalid fields, origin and oversized requests before sending',async()=>{let sent=0;const e=env();e.EMAIL.send=async()=>sent++;assert.equal((await worker.fetch(req({...input,email:'invalid'}),e)).status,400);assert.equal((await worker.fetch(req(input,{origin:'https://other.test'}),e)).status,403);assert.equal((await worker.fetch(req({...input,message:'x'.repeat(9000)}),e)).status,400);assert.equal(sent,0)});
test('requires rate limiting and verifies hostname and action',async()=>{const e=env();const original=globalThis.fetch;try{globalThis.fetch=async()=>Response.json({success:true,hostname:'other.test',action:'contact'});assert.equal((await worker.fetch(req(),e)).status,403);globalThis.fetch=async()=>Response.json({success:true,hostname:'buildingyourownwealth.com',action:'wrong'});assert.equal((await worker.fetch(req(),e)).status,403);e.RATE_LIMITER.limit=async()=>({success:false});assert.equal((await worker.fetch(req(),e)).status,429)}finally{globalThis.fetch=original}});
test('delivers only to fixed recipient after successful verification',async()=>{const e=env();let sent;e.EMAIL.send=async value=>{sent=value};const original=globalThis.fetch;try{globalThis.fetch=async()=>Response.json({success:true,hostname:'buildingyourownwealth.com',action:'contact'});assert.equal((await worker.fetch(req(),e)).status,200);assert.equal(sent.to,'recipient@example.org');assert.equal(sent.from.email,'website@contact-notify.buildingyourownwealth.com');assert.equal(sent.replyTo,input.email)}finally{globalThis.fetch=original}});
test('fails closed when verification, rate limiting or delivery fails',async()=>{const e=env();const original=globalThis.fetch;try{e.RATE_LIMITER.limit=async()=>{throw Error('unavailable')};assert.equal((await worker.fetch(req(),e)).status,503);e.RATE_LIMITER.limit=async()=>({success:true});globalThis.fetch=async()=>{throw Error('unavailable')};assert.equal((await worker.fetch(req(),e)).status,503);globalThis.fetch=async()=>Response.json({success:false});assert.equal((await worker.fetch(req(),e)).status,403);globalThis.fetch=async()=>Response.json({success:true,hostname:'buildingyourownwealth.com',action:'contact'});e.EMAIL.send=async()=>{throw Error('unavailable')};const result=await worker.fetch(req(),e);assert.equal(result.status,503);assert.match((await result.json()).message,/try again later/i)}finally{globalThis.fetch=original}});
test('fails closed without a configured destination',async()=>{const e=env();delete e.CONTACT_DESTINATION;let sent=false;e.EMAIL.send=async()=>{sent=true};assert.equal((await worker.fetch(req(),e)).status,403);assert.equal(sent,false)});
test('rejects malformed requests and header injection before verification or delivery',async()=>{const e=env();let sends=0,verifications=0;e.EMAIL.send=async()=>sends++;const original=globalThis.fetch;globalThis.fetch=async()=>{verifications++;throw Error('unexpected')};try{for(const data of [{...input,name:'Bad\r\nBcc: victim@example.org'},{...input,email:'x@example.org\r\nBcc: victim@example.org'},{...input,category:'Invalid'},{...input,token:''},{...input,website:'spam'},{...input,message:''}])assert.equal((await worker.fetch(req(data),e)).status,400);let bad=new Request('https://buildingyourownwealth.com/api/contact',{method:'POST',headers:{origin:'https://buildingyourownwealth.com','content-type':'application/json','CF-Connecting-IP':'192.0.2.1'},body:'{bad'});assert.equal((await worker.fetch(bad,e)).status,400);assert.equal((await worker.fetch(req(input,{'content-type':'text/plain'}),e)).status,415);assert.equal(sends,0);assert.equal(verifications,0)}finally{globalThis.fetch=original}});
test('rejects an invalid or replayed token when Siteverify reports failure',async()=>{const e=env();let sent=0;e.EMAIL.send=async()=>sent++;const original=globalThis.fetch;let calls=0;globalThis.fetch=async()=>Response.json(++calls===1?{success:true,hostname:'buildingyourownwealth.com',action:'contact'}:{success:false,'error-codes':['timeout-or-duplicate']});try{assert.equal((await worker.fetch(req(),e)).status,200);assert.equal((await worker.fetch(req(),e)).status,403);assert.equal(sent,1)}finally{globalThis.fetch=original}});

const closedValues = [undefined, null, '', 'closed', 'CLOSED', 'Open', 'OPEN', ' open', 'open ', 'true', '1', 'enabled', true, 1, {}, ['open']];
test('fails closed for a missing, invalid or explicitly closed state without touching any downstream control',async()=>{
  const original=globalThis.fetch;
  try{
    for(const value of closedValues){
      let sends=0,limits=0,verifications=0;
      const e=env();e.EMAIL.send=async()=>sends++;e.RATE_LIMITER.limit=async()=>{limits++;return{success:true}};
      if(value===undefined)delete e.CONTACT_STATE;else e.CONTACT_STATE=value;
      globalThis.fetch=async()=>{verifications++;return Response.json({success:true,hostname:'buildingyourownwealth.com',action:'contact'})};
      const r=req();
      const result=await worker.fetch(r,e);
      assert.equal(result.status,503,`state ${JSON.stringify(value)}`);
      assert.equal(result.headers.get('cache-control'),'no-store');
      assert.equal(result.headers.get('retry-after'),'300');
      assert.match((await result.json()).message,/temporarily unavailable/i);
      assert.deepEqual([sends,limits,verifications,r.body.locked||r.bodyUsed],[0,0,0,false],`state ${JSON.stringify(value)}`);
    }
  }finally{globalThis.fetch=original}
});
test('is closed for every method and an absent environment',async()=>{
  const e=env();e.CONTACT_STATE='closed';
  for(const method of ['GET','HEAD','OPTIONS','PUT','DELETE']){assert.equal((await worker.fetch(new Request('https://buildingyourownwealth.com/api/contact',{method}),e)).status,503,method)}
  assert.equal((await worker.fetch(req(),{})).status,503);
  assert.equal((await worker.fetch(req(),undefined)).status,503);
});
test('closed state does not weaken the open-state controls and reopens only with the exact value',async()=>{
  const e=env();let sent=0;e.EMAIL.send=async()=>sent++;const original=globalThis.fetch;
  try{
    globalThis.fetch=async()=>Response.json({success:true,hostname:'buildingyourownwealth.com',action:'contact'});
    e.CONTACT_STATE='closed';assert.equal((await worker.fetch(req(),e)).status,503);
    e.CONTACT_STATE='open';assert.equal((await worker.fetch(req(),e)).status,200);assert.equal(sent,1);
    e.CONTACT_STATE='closed';assert.equal((await worker.fetch(req(),e)).status,503);assert.equal(sent,1);
    e.CONTACT_STATE='open';
    assert.equal((await worker.fetch(req(input,{origin:'https://other.test'}),e)).status,403);
    assert.equal((await worker.fetch(req({...input,email:'invalid'}),e)).status,400);
    e.RATE_LIMITER.limit=async()=>({success:false});assert.equal((await worker.fetch(req(),e)).status,429);
    delete e.EMAIL;e.RATE_LIMITER.limit=async()=>({success:true});assert.equal((await worker.fetch(req(),e)).status,403);
    assert.equal(sent,1);
  }finally{globalThis.fetch=original}
});
test('an invalid payload distinguishes open (400) from closed (503) without verification or delivery, for release probes',async()=>{
  const e=env();let sent=0,verifications=0;e.EMAIL.send=async()=>sent++;const original=globalThis.fetch;globalThis.fetch=async()=>{verifications++;throw Error('unexpected')};
  try{
    const probe={...input,message:''};
    assert.equal((await worker.fetch(req(probe),e)).status,400);
    e.CONTACT_STATE='closed';assert.equal((await worker.fetch(req(probe),e)).status,503);
    assert.deepEqual([sent,verifications],[0,0]);
  }finally{globalThis.fetch=original}
});
