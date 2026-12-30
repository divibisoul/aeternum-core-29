import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import net from 'node:net';
import { test } from 'node:test';

async function freePort() {
  const server=net.createServer(); server.listen(0,'127.0.0.1'); await once(server,'listening');
  const {port}=server.address(); await new Promise(resolve=>server.close(resolve)); return port;
}
test('N01 signing relay rejects missing, wrong and shared credentials and duplicate dispatch', async () => {
  const port=await freePort();
  const secret='fixture-hmac-secret-not-a-production-key-123';
  const relay='fixture-distinct-relay-credential-123456789';
  const child=spawn(process.execPath,['scripts/soul-mesh-server-entry.mjs'],{
    env:{...process.env,SOUL_MESH_N01_HOST:'127.0.0.1',SOUL_MESH_N01_PORT:String(port),SOUL_MESH_SECRET:secret,
      SOUL_MESH_HMAC_SECRET:secret,SOUL_MESH_TOKEN:'fixture-shared-mesh-token',SOUL_MESH_N01_RELAY_TOKEN:relay,
      SOUL_MESH_N07_URL:'http://127.0.0.1:1',SOUL_HORTACORE_GATEWAY_OBSERVE:'false',SOUL_HORTACORE_GATEWAY_PROBE_ON_START:'false'},
    stdio:'ignore',
  });
  try {
    const url='http://127.0.0.1:'+port;
    let ready=false;
    for(let i=0;i<100;i++){try{if((await fetch(url+'/mesh/health')).ok){ready=true;break;}}catch{} await new Promise(r=>setTimeout(r,50));}
    assert.equal(ready,true);
    const message={protocol:'soul-mesh/1',contractVersion:'1.1.0',id:randomUUID(),correlationId:randomUUID(),
      source:'N01',target:'N07',kind:'request',capability:'mesh.ping',payload:{},timestamp:Date.now(),meta:{transport:'HTTP'}};
    async function dispatch(token){const headers={'content-type':'application/json'};if(token)headers.authorization='Bearer '+token;
      const response=await fetch(url+'/api/soul-mesh/n07',{method:'POST',headers,body:JSON.stringify(message)});return [response.status,await response.json()];}
    for(const token of [null,'wrong','fixture-shared-mesh-token',secret])assert.deepEqual(await dispatch(token),[403,{error:'N01_RELAY_APP_AUTH_REQUIRED'}]);
    const [status,first]=await dispatch(relay);assert.equal(status,502);assert.notEqual(first.error,'N01_RELAY_EFFECT_ALREADY_OBSERVED');
    assert.deepEqual(await dispatch(relay),[502,{error:'N01_RELAY_EFFECT_ALREADY_OBSERVED'}]);
  } finally {if(child.exitCode===null){child.kill('SIGTERM');await once(child,'exit');}}
});
