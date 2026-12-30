/** Opt-in isolated N01 gateway proof, using the original process-local HortaCore.
 * Adds no public route and records no user payloads. The process scope is NOT
 * the browser HortaCore's memory/durable store.
 */
import { hortaCore } from '../src/core/hortaCore.ts';
import { HortaCoreMeshBridge } from '../src/core/mesh/HortaCoreMeshBridge.ts';
import { HortaCoreFederatedMesh } from '../src/core/mesh/HortaCoreFederatedMesh.ts';
const bridge=new HortaCoreMeshBridge(hortaCore);
const federation=new HortaCoreFederatedMesh(hortaCore);
export function observeGatewayPing(message,response,res) {
  bridge.onReceive(message);
  const receipt=bridge.beforeSend(response);
  let done=false;
  const complete=(error)=>{
    if(done)return;done=true;
    bridge.afterSend(response,receipt,error);
    console.log(JSON.stringify({event:'hortacore.gateway.initiated_by_peer',peer:message.source,scope:'PROCESS_LOCAL_N01_GATEWAY',
      relation:hortaCore.getRelationCycle(message.source,'N01',message.correlationId)}));
  };
  res.once('finish',()=>complete());
  res.once('close',()=>{if(!res.writableFinished)complete(new Error('GATEWAY_RESPONSE_CLOSED_BEFORE_FINISH'))});
}
export async function probeConfiguredGatewayPeers(){
  const endpoints=Object.fromEntries(['N02','N03','N04','N05','N06','N07'].map(id=>[id,process.env['SOUL_MESH_'+id+'_URL']??'']));
  const saraUrl=process.env.SARA_SERVICE_URL??process.env.SARA_BASE_URL??'';
  for(const url of [...Object.values(endpoints),saraUrl].filter(Boolean)){
    const p=new URL(url);if(p.hostname!=='127.0.0.1'||p.protocol!=='http:')throw new Error('HORTACORE_GATEWAY_PROOF_REQUIRES_LOOPBACK');
  }
  const proposal=process.env.HORTACORE_LOCAL_ASSESSMENT==='true'?{name:'local-gateway-hortacore-'+crypto.randomUUID(),description:'autonomia transparência consentimento integridade; circulação local, não adoção nem durabilidade',license:'MIT'}:undefined;
  const results=await federation.probeAll({endpoints,secret:process.env.SOUL_MESH_SECRET??process.env.SOUL_MESH_HMAC_SECRET??'',token:process.env.SOUL_MESH_TOKEN,saraProposal:proposal});
  console.log(JSON.stringify({event:'hortacore.gateway.initiated_by_n01',authority:'N01.HortaCore',scope:'PROCESS_LOCAL_N01_GATEWAY',results}));
}
