import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { SoulMeshMessage } from './SoulMeshProtocol';
import { SoulMeshHttpTransport } from './SoulMeshHttpTransport';
function message(capability:string):SoulMeshMessage{return {protocol:'soul-mesh/1',contractVersion:'1.1.0',id:crypto.randomUUID(),correlationId:crypto.randomUUID(),source:'N01',target:'N02',kind:'request',capability,payload:{},timestamp:Date.now()}}
async function withServer(handler:(req:any,res:any,count:number)=>void,run:(url:string, count:()=>number)=>Promise<void>){
 let hits=0;const server=createServer((req,res)=>handler(req,res,++hits));await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{await run('http://127.0.0.1:'+(server.address() as any).port,()=>hits)}finally{await new Promise<void>(resolve=>server.close(()=>resolve()))}
}
test('legacy HTTP transport does not repeat a mutating request after an ambiguous HTTP failure',async()=>{
 await withServer((req,res)=>{req.resume();res.writeHead(503,{'content-type':'application/json'});res.end('{}')},async(url,hits)=>{
   const t=new SoulMeshHttpTransport(url,{retries:3,retryDelayMs:50});
   await assert.rejects(t.send(message('neural.learn')),/503/);assert.equal(hits(),1);
 });
});
test('legacy HTTP read-only ping may retry but only accepts route-matched response',async()=>{
 await withServer(async(req,res,count)=>{
   let raw='';for await(const chunk of req)raw+=chunk;
   if(count===1){res.writeHead(503);res.end();return;}
   const m=JSON.parse(raw);
   res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({...m,id:crypto.randomUUID(),source:m.target,target:m.source,kind:'response',payload:{ok:true},timestamp:Date.now()}));
 },async(url,hits)=>{
   const t=new SoulMeshHttpTransport(url,{retries:2,retryDelayMs:50});let observed=0;t.onMessage(()=>{observed++});
   await t.send(message('mesh.ping'));assert.equal(hits(),2);assert.equal(observed,1);
 });
});
test('legacy HTTP mismatched source cannot synthesize a response or successful send',async()=>{
 await withServer(async(req,res)=>{
   let raw='';for await(const chunk of req)raw+=chunk;const m=JSON.parse(raw);
   res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({...m,id:crypto.randomUUID(),source:'N03',target:m.source,kind:'response',payload:{ok:true},timestamp:Date.now()}));
 },async(url)=>{
   const t=new SoulMeshHttpTransport(url,{retries:0});let observed=0;t.onMessage(()=>{observed++});
   await assert.rejects(t.send(message('mesh.ping')),/ROUTE_OR_CONTRACT/);assert.equal(observed,0);
 });
});
