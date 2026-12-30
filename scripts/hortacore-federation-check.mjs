/** Explicit operator/CI entry point; only localhost by default. No secrets printed,
 * no deployment, no assessment unless an explicit disposable-local proposal is requested.
 */
import { HortaCoreFederatedMesh } from '../src/core/mesh/HortaCoreFederatedMesh.ts';
import { hortaCore } from '../src/core/hortaCore.ts';
const endpoints=Object.fromEntries(['N02','N03','N04','N05','N06','N07'].map(id=>[id,process.env['SOUL_MESH_'+id+'_URL']??'']));
const saraUrl=process.env.SARA_SERVICE_URL??process.env.SARA_BASE_URL??'';
for(const url of [...Object.values(endpoints),saraUrl].filter(Boolean)){
 const parsed=new URL(url);if(parsed.hostname!=='127.0.0.1'||parsed.protocol!=='http:')throw new Error('HORTACORE_PROOF_REQUIRES_DISPOSABLE_LOOPBACK');
}
const secret=process.env.SOUL_MESH_HMAC_SECRET??'';
const federation=new HortaCoreFederatedMesh(hortaCore);
const proposal=process.env.HORTACORE_LOCAL_ASSESSMENT==='true'?{name:'local-hortacore-federation-'+crypto.randomUUID(),description:'autonomia transparência consentimento integridade; circulação local comprovada, não adoção nem persistência',license:'MIT'}:undefined;
const results=await federation.probeAll({endpoints,secret,token:process.env.SOUL_MESH_TOKEN,saraProposal:proposal});
console.log(JSON.stringify({authority:'N01.HortaCore',scope:'PROCESS_LOCAL_PROBE',results},null,2));
if(results.some(r=>r.status==='BLOCKED_OR_FAILED'))process.exitCode=1;
