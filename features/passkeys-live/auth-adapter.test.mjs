import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canonicalOrigin, livePasskeyHandler } from './auth-adapter.mjs';
const challengeId='01234567-0123-4567-89ab-012345678901';
const id='1d15d543-3911-45dc-814a-998521954d87';
const name='__Host-water-passkey-register';
const request=(body,cookie)=>new Request(canonicalOrigin+'/api/auth/login',{
 method:'POST', headers:{'content-type':'application/json', origin:canonicalOrigin,...(cookie?{cookie}:{})},body:JSON.stringify(body),
});
test('production adapter sets one host-only challenge cookie and accepts only the active account',async()=>{
 const deps={trusted:()=>true,currentAccount:async()=>({id,token:'session'}),
  rateLimit:async()=>{}, audit:async()=>{},
  provider:async (route,body,token)=>{assert.equal(token,'session');return route.endsWith('/options')?{challenge_id:challengeId,options:{challenge:'AQ'}}:{id};},
 };
 const start=await livePasskeyHandler(request({action:'register-start'}),deps);
 const cookie=start.headers.getSetCookie()[0];
 assert.equal(cookie,`${name}=${challengeId}:${id}; Path=/; Max-Age=300; Secure; HttpOnly; SameSite=Strict`);
 const finish={action:'register-finish',challengeId,credential:{type:'public-key',id:'key',response:{clientDataJSON:'AQ'}}};
 const cookieValue=cookie.split(';')[0];
 assert.equal((await livePasskeyHandler(request(finish,cookieValue+'; '+cookieValue),deps)).status,400);
 assert.equal((await livePasskeyHandler(request(finish,`${name}=${challengeId}:another`),deps)).status,400);
 const done=await livePasskeyHandler(request(finish,cookieValue),deps);
 assert.deepEqual(await done.json(),{registered:true});
 assert.match(done.headers.getSetCookie()[0],/Max-Age=0; Secure; HttpOnly; SameSite=Strict/);
});
